// Accounts: names, scrambled passwords, sessions, and one private journal per person.
import { randomBytes, createHash, timingSafeEqual, scrypt } from 'node:crypto';
import { openDatabase } from './database.js';

const DAY = 864e5, STAY = 60 * DAY, NAME = /^[A-Za-z0-9_]{3,24}$/;
// Vercel turns away anything over 4.5 MB, in either direction.
const LIMIT = { journal: 4e6, small: 4e3 };
const TAKEN = 'That username is taken. Try another, or log in if it’s yours.';
const hashOf = (password, salt) => new Promise((ok, no) => scrypt(password, salt, 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 64e6 }, (e, k) => e ? no(e) : ok(k)));
const idOf = token => createHash('sha256').update(token).digest('hex');
class Refusal extends Error { constructor(code, error, more) { super(error); Object.assign(this, { code, error, more }); } }

async function readBody(req, limit) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Refusal(415, 'Send JSON.');
  const parts = []; let size = 0, b;
  if (!req.readableEnded) for await (const c of req) { size += c.length; if (size > limit) throw new Refusal(413, 'That is too big to save.'); parts.push(c); }
  // Some hosts read the request first and leave the result in req.body.
  try { b = size ? JSON.parse(Buffer.concat(parts).toString('utf8')) : req.body; if (Buffer.isBuffer(b) || typeof b === 'string') b = JSON.parse(b); } catch {}
  if (b && typeof b === 'object') return b;
  throw new Refusal(400, 'That request made no sense.');
}
const isJournal = j => j && typeof j === 'object' && typeof j.id === 'string' && typeof j.name === 'string' && Array.isArray(j.entries);

const SQL = {
  add: 'INSERT INTO users(name,salt,hash,made) VALUES(?,?,?,?) RETURNING id',
  secret: 'UPDATE users SET salt=?, hash=? WHERE id=?', remove: 'DELETE FROM users WHERE id=?',
  who: 'SELECT users.*, sessions.until FROM sessions JOIN users ON users.id=sessions."user" WHERE sessions.id=? AND sessions.until>?',
  enter: 'INSERT INTO sessions(id,"user",until) VALUES(?,?,?)', leave: 'DELETE FROM sessions WHERE id=?', leaveAll: 'DELETE FROM sessions WHERE "user"=?',
  sweep: 'DELETE FROM sessions WHERE until<?', forget: 'DELETE FROM tries WHERE until<?', stretch: 'UPDATE sessions SET until=? WHERE id=?',
  journal: 'SELECT rev, body FROM journals WHERE "user"=?',
  // Saves only when nobody else has saved since this copy was read.
  write: 'INSERT INTO journals("user",rev,body) VALUES(?,1,?) ON CONFLICT("user") DO UPDATE SET rev=journals.rev+1, body=excluded.body WHERE journals.rev=? RETURNING rev',
  take: 'INSERT INTO tries(id,n,until) VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=CASE WHEN tries.until<? THEN 1 ELSE tries.n+1 END, until=CASE WHEN tries.until<? THEN excluded.until ELSE tries.until END RETURNING n',
  clear: 'DELETE FROM tries WHERE id=?',
};

export function openAccounts(where, { proxy = false } = {}) {
  let opening = null;
  const db = async () => { try { return await (opening ||= openDatabase(where)); } catch (e) { opening = null; throw e; } };
  const all = async (q, ...args) => (await db()).query(q, args), one = async (...a) => (await all(...a))[0];
  const find = async name => one((await db()).find, name);

  // Counts tries per key, so passwords can't be guessed at speed. Kept in the database because a
  // host may run several copies of the server. Only a hash of the name and address is stored.
  const gate = (kind, max, ms) => {
    const id = key => idOf(kind + '|' + key);
    return {
      async take(key) { const now = Date.now(); if ((await one(SQL.take, id(key), now + ms, now, now)).n > max) throw new Refusal(429, 'Too many tries. Wait a few minutes and try again.'); },
      clear: key => all(SQL.clear, id(key)),
    };
  };
  const tries = gate('try', 10, 15 * 6e4), crowd = gate('crowd', 60, 15 * 6e4), joins = gate('join', 20, 60 * 6e4);
  const nobody = randomBytes(16);

  const from = req => (proxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket?.remoteAddress || '';
  const tokenOf = req => (req.headers.cookie || '').match(/(?:^|;\s*)stillz=([\w-]{43})(?:;|$)/)?.[1] || '';
  const cookie = (req, token, ms) => `stillz=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${proxy && req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
  const userOf = async req => { const t = tokenOf(req); return t ? one(SQL.who, idOf(t), Date.now()) : undefined; };
  const need = async req => { const u = await userOf(req); if (!u) throw new Refusal(401, 'You are logged out.'); return u; };
  const start = async (req, res, user) => {
    const old = tokenOf(req), token = randomBytes(32).toString('base64url'), now = Date.now();
    if (old) await all(SQL.leave, idOf(old));
    if (Math.random() < .05) { await all(SQL.sweep, now); await all(SQL.forget, now); }
    await all(SQL.enter, idOf(token), user.id, now + STAY); res.setHeader('set-cookie', cookie(req, token, STAY));
  };
  const everything = async user => { const j = await one(SQL.journal, user.id); return { user: { name: user.name }, rev: j?.rev || 0, journal: j?.body ? JSON.parse(j.body) : null }; };
  const goodPassword = p => { if (typeof p !== 'string' || p.length < 8) throw new Refusal(400, 'Use at least 8 characters for the password.'); if (p.length > 200) throw new Refusal(400, 'That password is too long.'); };
  const check = async (req, user, name, password) => {
    const ip = from(req), key = `${String(name).toLowerCase().slice(0, 40)}|${ip}`; await crowd.take(ip); await tries.take(key);
    // An unknown name costs the same time as a wrong password.
    const h = await hashOf(typeof password === 'string' ? password.slice(0, 200) : '', user ? Buffer.from(user.salt, 'hex') : nobody);
    if (!user || !timingSafeEqual(h, Buffer.from(user.hash, 'hex'))) return false;
    await tries.clear(key); return true;
  };
  const scramble = async password => { const salt = randomBytes(16); return [salt.toString('hex'), (await hashOf(password, salt)).toString('hex')]; };
  const setPassword = async (id, password) => { const s = await scramble(password); await all(SQL.leaveAll, id); await all(SQL.secret, ...s, id); await all(SQL.leaveAll, id); };

  const routes = {
    async 'GET me'(req, res) {
      const u = await userOf(req); if (!u) return { user: null };
      if (u.until - Date.now() < STAY / 2) { const t = tokenOf(req); await all(SQL.stretch, Date.now() + STAY, idOf(t)); res.setHeader('set-cookie', cookie(req, t, STAY)); }
      return everything(u);
    },
    async 'POST signup'(req, res) {
      const { name, password } = await readBody(req, LIMIT.small);
      if (typeof name !== 'string' || !NAME.test(name)) throw new Refusal(400, 'Pick a username of 3 to 24 letters, numbers or _.');
      goodPassword(password);
      if (await find(name)) throw new Refusal(409, TAKEN);
      await joins.take(from(req));
      let id; const secret = await scramble(password);
      try { ({ id } = await one(SQL.add, name, ...secret, new Date().toISOString())); }
      catch (e) { if (/unique/i.test(e.message)) throw new Refusal(409, TAKEN); throw e; }
      await start(req, res, { id }); return { user: { name }, rev: 0, journal: null };
    },
    async 'POST login'(req, res) {
      const { name, password } = await readBody(req, LIMIT.small), user = typeof name === 'string' && NAME.test(name) ? await find(name) : undefined;
      if (!await check(req, user, name, password)) throw new Refusal(401, 'That username and password don’t match.');
      await start(req, res, user); return everything(user);
    },
    async 'POST logout'(req, res) {
      await readBody(req, LIMIT.small); const t = tokenOf(req); if (t) await all(SQL.leave, idOf(t));
      res.setHeader('set-cookie', cookie(req, '', 0)); return { user: null };
    },
    async 'PUT journal'(req) {
      await need(req);
      const { as, rev, journal } = await readBody(req, LIMIT.journal), u = await need(req);
      // Another tab may have logged in as someone else since this page was opened.
      if (as !== u.name) throw new Refusal(401, 'You are logged out.');
      if (!isJournal(journal) || !Number.isInteger(rev)) throw new Refusal(400, 'That isn’t a journal.');
      const done = await one(SQL.write, u.id, JSON.stringify(journal), rev);
      if (!done) { const { user, ...now } = await everything(u); throw new Refusal(409, 'changed', now); }
      return { rev: done.rev };
    },
    async 'POST password'(req, res) {
      const { password, next } = await readBody(req, LIMIT.small), u = await need(req); goodPassword(next);
      if (!await check(req, u, u.name, password)) throw new Refusal(403, 'That isn’t your current password.');
      await setPassword(u.id, next); await start(req, res, u); return { ok: true };
    },
    async 'POST delete'(req, res) {
      const { password } = await readBody(req, LIMIT.small), u = await need(req);
      if (!await check(req, u, u.name, password)) throw new Refusal(403, 'That isn’t your password.');
      await all(SQL.remove, u.id); res.setHeader('set-cookie', cookie(req, '', 0)); return { user: null };
    },
  };

  // Answers an account request. Returns false when the path belongs to someone else.
  async function handle(req, res, path) {
    const run = path.startsWith('/api/') && routes[`${req.method} ${path.slice(5)}`]; if (!run) return false;
    let code = 200, body;
    try {
      const origin = req.headers.origin;
      if (origin && req.method !== 'GET' && URL.parse(origin)?.host !== req.headers.host) throw new Refusal(403, 'That request came from another site.');
      if (!where) throw new Refusal(503, 'Accounts aren’t switched on yet: this site still needs its database connected.');
      body = await run(req, res);
    } catch (e) {
      if (!(e instanceof Refusal)) console.error(path, e.message);
      code = e instanceof Refusal ? e.code : 500; body = { error: e instanceof Refusal ? e.error : 'Something broke on our side. Try again.', ...e.more };
    }
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(code === 413 && { connection: 'close' }) });
    res.end(JSON.stringify(body)); return true;
  }

  return {
    handle, close: async () => { if (opening) await (await opening).close(); },
    async reset(name) { const u = await find(name); if (!u) return null; const p = randomBytes(9).toString('base64url'); await setPassword(u.id, p); return p; },
    backup: async () => ({ stillz: 1, made: new Date().toISOString(), people: await all('SELECT name, salt, hash, made, rev, body FROM users LEFT JOIN journals ON journals."user"=users.id ORDER BY users.id') }),
    async restore(b) {
      if (b?.stillz !== 1 || !Array.isArray(b.people)) throw new Error('That file isn’t a Stillz backup.');
      const skipped = [];
      for (const p of b.people) {
        if (await find(p.name)) { skipped.push(p.name); continue; }
        const { id } = await one(SQL.add, p.name, p.salt, p.hash, p.made);
        if (p.body) await all(SQL.write, id, p.body, 0);
      }
      return { added: b.people.length - skipped.length, skipped };
    },
  };
}
