// Accounts: names, scrambled passwords, sessions, and one private journal per person, in one SQLite file.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, timingSafeEqual, scrypt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = 864e5, STAY = 60 * DAY, NAME = /^[A-Za-z0-9_]{3,24}$/;
const LIMIT = { journal: 6e6, small: 4e3 };
const hashOf = (password, salt) => new Promise((ok, no) => scrypt(password, salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 64e6 }, (e, k) => e ? no(e) : ok(k)));
const idOf = token => createHash('sha256').update(token).digest('hex');
class Refusal extends Error { constructor(code, error, more) { super(error); Object.assign(this, { code, error, more }); } }

// Counts tries per key, so passwords can't be guessed at speed.
function gate(max, ms) {
  const seen = new Map();
  return {
    take(key) {
      const now = Date.now(); if (seen.size > 5000) for (const [k, v] of seen) if (v.until < now) seen.delete(k);
      const v = seen.get(key); if (!v || v.until < now) return void seen.set(key, { n: 1, until: now + ms });
      if (++v.n > max) throw new Refusal(429, 'Too many tries. Wait a few minutes and try again.');
    },
    clear: key => seen.delete(key),
  };
}

async function readBody(req, limit) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Refusal(415, 'Send JSON.');
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new Refusal(413, 'That is too big to save.'); parts.push(c); }
  try { const b = JSON.parse(Buffer.concat(parts).toString('utf8')); if (b && typeof b === 'object') return b; } catch {}
  throw new Refusal(400, 'That request made no sense.');
}
const isJournal = j => j && typeof j === 'object' && typeof j.id === 'string' && typeof j.name === 'string' && Array.isArray(j.entries);

export function openAccounts(file, { proxy = false } = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB NOT NULL, hash BLOB NOT NULL, made TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, until INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
    CREATE TABLE IF NOT EXISTS journals(user INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, rev INTEGER NOT NULL, body TEXT);`);
  const sql = Object.fromEntries(Object.entries({
    find: 'SELECT * FROM users WHERE name=?', add: 'INSERT INTO users(name,salt,hash,made) VALUES(?,?,?,?)',
    secret: 'UPDATE users SET salt=?,hash=? WHERE id=?', remove: 'DELETE FROM users WHERE id=?',
    who: 'SELECT users.*, sessions.until FROM sessions JOIN users ON users.id=sessions.user WHERE sessions.id=? AND sessions.until>?',
    enter: 'INSERT INTO sessions(id,user,until) VALUES(?,?,?)', leave: 'DELETE FROM sessions WHERE id=?', leaveAll: 'DELETE FROM sessions WHERE user=?',
    sweep: 'DELETE FROM sessions WHERE until<?', stretch: 'UPDATE sessions SET until=? WHERE id=?',
    first: 'INSERT INTO journals(user,rev,body) VALUES(?,0,NULL)', journal: 'SELECT rev,body FROM journals WHERE user=?',
    write: 'UPDATE journals SET rev=rev+1, body=? WHERE user=? AND rev=?',
  }).map(([k, q]) => [k, db.prepare(q)]));
  const tries = gate(10, 15 * 6e4), crowd = gate(60, 15 * 6e4), joins = gate(20, 60 * 6e4);
  const nobody = randomBytes(16);

  const from = req => (proxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress || '';
  const tokenOf = req => (req.headers.cookie || '').match(/(?:^|;\s*)stillz=([\w-]{43})(?:;|$)/)?.[1] || '';
  const cookie = (req, token, ms) => `stillz=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${proxy && req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
  const userOf = req => { const t = tokenOf(req); return t ? sql.who.get(idOf(t), Date.now()) : undefined; };
  const need = req => { const u = userOf(req); if (!u) throw new Refusal(401, 'You are logged out.'); return u; };
  const start = (req, res, user) => {
    const old = tokenOf(req), token = randomBytes(32).toString('base64url');
    if (old) sql.leave.run(idOf(old)); sql.sweep.run(Date.now());
    sql.enter.run(idOf(token), user.id, Date.now() + STAY); res.setHeader('set-cookie', cookie(req, token, STAY));
  };
  const all = user => { const j = sql.journal.get(user.id); return { user: { name: user.name }, rev: j.rev, journal: j.body ? JSON.parse(j.body) : null }; };
  const goodPassword = p => { if (typeof p !== 'string' || p.length < 8) throw new Refusal(400, 'Use at least 8 characters for the password.'); if (p.length > 200) throw new Refusal(400, 'That password is too long.'); };
  const check = async (req, user, name, password) => {
    const ip = from(req), key = `${String(name).toLowerCase().slice(0, 40)}|${ip}`; crowd.take(ip); tries.take(key);
    // An unknown name costs the same time as a wrong password.
    const h = await hashOf(typeof password === 'string' ? password.slice(0, 200) : '', user?.salt || nobody);
    if (!user || !timingSafeEqual(h, user.hash)) return false;
    tries.clear(key); return true;
  };
  const setPassword = async (id, password) => { const salt = randomBytes(16); sql.secret.run(salt, await hashOf(password, salt), id); sql.leaveAll.run(id); };

  const routes = {
    async 'GET me'(req, res) {
      const u = userOf(req); if (!u) return { user: null };
      if (u.until - Date.now() < STAY / 2) { const t = tokenOf(req); sql.stretch.run(Date.now() + STAY, idOf(t)); res.setHeader('set-cookie', cookie(req, t, STAY)); }
      return all(u);
    },
    async 'POST signup'(req, res) {
      const { name, password } = await readBody(req, LIMIT.small);
      if (typeof name !== 'string' || !NAME.test(name)) throw new Refusal(400, 'Pick a username of 3 to 24 letters, numbers or _.');
      goodPassword(password);
      if (sql.find.get(name)) throw new Refusal(409, 'That username is taken. Try another, or log in if it’s yours.');
      joins.take(from(req));
      const salt = randomBytes(16), hash = await hashOf(password, salt);
      let id;
      try { id = sql.add.run(name, salt, hash, new Date().toISOString()).lastInsertRowid; sql.first.run(id); }
      catch (e) { if (/UNIQUE/.test(e.message)) throw new Refusal(409, 'That username is taken. Try another, or log in if it’s yours.'); throw e; }
      const user = { id, name }; start(req, res, user); return all(user);
    },
    async 'POST login'(req, res) {
      const { name, password } = await readBody(req, LIMIT.small), user = typeof name === 'string' ? sql.find.get(name) : undefined;
      if (!await check(req, user, name, password)) throw new Refusal(401, 'That username and password don’t match.');
      start(req, res, user); return all(user);
    },
    async 'POST logout'(req, res) {
      await readBody(req, LIMIT.small); const t = tokenOf(req); if (t) sql.leave.run(idOf(t));
      res.setHeader('set-cookie', cookie(req, '', 0)); return { user: null };
    },
    async 'PUT journal'(req) {
      need(req);
      const { as, rev, journal } = await readBody(req, LIMIT.journal), u = need(req);
      // Another tab may have logged in as someone else since this page was opened.
      if (as !== u.name) throw new Refusal(401, 'You are logged out.');
      if (!isJournal(journal) || !Number.isInteger(rev)) throw new Refusal(400, 'That isn’t a journal.');
      if (!sql.write.run(JSON.stringify(journal), u.id, rev).changes) { const { user, ...now } = all(u); throw new Refusal(409, 'changed', now); }
      return { rev: rev + 1 };
    },
    async 'POST password'(req, res) {
      const { password, next } = await readBody(req, LIMIT.small), u = need(req); goodPassword(next);
      if (!await check(req, u, u.name, password)) throw new Refusal(403, 'That isn’t your current password.');
      await setPassword(u.id, next); start(req, res, u); return { ok: true };
    },
    async 'POST delete'(req, res) {
      const { password } = await readBody(req, LIMIT.small), u = need(req);
      if (!await check(req, u, u.name, password)) throw new Refusal(403, 'That isn’t your password.');
      sql.remove.run(u.id); res.setHeader('set-cookie', cookie(req, '', 0)); return { user: null };
    },
  };

  // Answers an account request. Returns false when the path belongs to someone else.
  async function handle(req, res, path) {
    const run = path.startsWith('/api/') && routes[`${req.method} ${path.slice(5)}`]; if (!run) return false;
    let code = 200, body;
    try {
      const origin = req.headers.origin;
      if (origin && req.method !== 'GET' && URL.parse(origin)?.host !== req.headers.host) throw new Refusal(403, 'That request came from another site.');
      body = await run(req, res);
    } catch (e) {
      if (!(e instanceof Refusal)) console.error(path, e.message);
      code = e.code > 0 ? e.code : 500; body = { error: e instanceof Refusal ? e.error : 'Something broke on our side. Try again.', ...e.more };
    }
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(code === 413 && { connection: 'close' }) });
    res.end(JSON.stringify(body)); return true;
  }
  return { handle, close: () => db.close(), async reset(name) { const u = sql.find.get(name); if (!u) return null; const p = randomBytes(9).toString('base64url'); await setPassword(u.id, p); return p; } };
}
export const DATA = process.env.DATA || fileURLToPath(new URL('./data/stillz.db', import.meta.url));

// npm run reset-password -- name
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === 'reset') {
  const a = openAccounts(DATA), p = await a.reset(process.argv[3] || ''); a.close();
  console.log(p ? `New password for ${process.argv[3]}: ${p}\nThey should change it after logging in.` : 'There is no account with that name.');
}
