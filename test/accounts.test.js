import nodeTest, { after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openAccounts } from '../accounts.js';
import { fakeNeon } from '../tools/fake-neon.js';

// Every check runs twice: on the local file database, and on Postgres as it is online.
const neon = await fakeNeon(); after(() => neon.close());
const PLACES = { 'on this computer': ':memory:', online: neon.url };
const checks = [], test = (name, run) => checks.push([name, run]);

async function site(t, where, options) {
  const a = openAccounts(where, options), s = http.createServer(async (q, r) => { if (!await a.handle(q, r, new URL(q.url, 'http://x').pathname)) r.writeHead(404).end(); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close(); return a.close(); });
  const base = 'http://127.0.0.1:' + s.address().port;
  const person = () => { let jar = ''; return async (method, path, body, headers) => {
    const r = await fetch(base + '/api/' + path, { method, headers: { ...(jar && { cookie: jar }), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0]; return { code: r.status, set, jar, ...await r.json() }; }; };
  return { a, person };
}
const J = title => ({ id: 'my-x', name: 'X', entries: [{ title, year: 2000, date: '2026-01-01' }] });

test('accounts: two people never see each other’s journal, and logging out ends it', async (t, where) => {
  const { person } = await site(t, where), ann = person(), bo = person();
  const up = await ann('POST', 'signup', { name: 'Ann_1', password: 'correct horse' }); assert.equal(up.code, 200); assert.equal(up.journal, null); assert.match(up.set, /HttpOnly; SameSite=Lax/);
  assert.equal((await bo('POST', 'signup', { name: 'bo_', password: 'battery staple' })).code, 200);
  assert.equal((await ann('PUT', 'journal', { as: 'Ann_1', rev: 0, journal: J('Heat') })).rev, 1);
  assert.equal((await bo('GET', 'me')).journal, null); assert.equal((await ann('GET', 'me')).journal.entries[0].title, 'Heat');
  // A stale tab still open as Ann, after Bo logged in on the same browser.
  assert.equal((await bo('PUT', 'journal', { as: 'Ann_1', rev: 0, journal: J('Wrong') })).code, 401); assert.equal((await bo('GET', 'me')).journal, null);
  const old = (await ann('GET', 'me')).jar || up.jar; await ann('POST', 'logout', {});
  assert.equal((await ann('GET', 'me')).user, null); assert.equal((await person()('GET', 'me', null, { cookie: old })).user, null);
  const back = await person()('POST', 'login', { name: 'ANN_1', password: 'correct horse' }); assert.equal(back.user.name, 'Ann_1'); assert.equal(back.journal.entries.length, 1);
});
test('accounts: bad names, short passwords, taken names, wrong passwords and other sites are refused', async (t, where) => {
  const { person } = await site(t, where), p = person();
  assert.equal((await p('POST', 'signup', { name: 'a', password: 'long enough' })).code, 400); assert.equal((await p('POST', 'signup', { name: 'fine', password: 'short' })).code, 400);
  assert.equal((await p('POST', 'signup', { name: 'fine', password: 'long enough' })).code, 200); assert.equal((await person()('POST', 'signup', { name: 'FINE', password: 'long enough' })).code, 409);
  const a = await person()('POST', 'login', { name: 'fine', password: 'nope nope' }), b = await person()('POST', 'login', { name: 'ghost', password: 'nope nope' }); assert.equal(a.code, 401); assert.equal(a.error, b.error);
  assert.equal((await p('POST', 'logout', {}, { origin: 'http://evil.test' })).code, 403); assert.equal((await p('GET', 'me')).user.name, 'fine');
  assert.equal((await p('PUT', 'journal', { as: 'fine', rev: 0, journal: { no: 1 } })).code, 400); assert.equal((await person()('PUT', 'journal', { as: 'fine', rev: 0, journal: J('A') })).code, 401);
  assert.equal((await p('POST', 'signup', 'x'.repeat(9000))).code, 413);
});
test('accounts: guessing is slowed down, even for the right password', async (t, where) => {
  const { person } = await site(t, where); await person()('POST', 'signup', { name: 'target', password: 'long enough' }); const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await person()('POST', 'login', { name: 'target', password: i < 10 ? 'wrong ' + i : 'long enough' })).code);
  assert.deepEqual([...new Set(codes.slice(0, 10))], [401]); assert.equal(codes[10], 429);
});
test('accounts: an outdated save is refused and gets the newer journal back', async (t, where) => {
  const { person } = await site(t, where), a = person(); await a('POST', 'signup', { name: 'sam', password: 'long enough' });
  await a('PUT', 'journal', { as: 'sam', rev: 0, journal: J('New') }); const r = await a('PUT', 'journal', { as: 'sam', rev: 0, journal: J('Old') });
  assert.equal(r.code, 409); assert.equal(r.rev, 1); assert.equal(r.journal.entries[0].title, 'New');
});
test('accounts: a new password ends other sessions; deleting removes everything', async (t, where) => {
  const { a, person } = await site(t, where), p = person(), other = person(); await p('POST', 'signup', { name: 'kim', password: 'long enough' }); await other('POST', 'login', { name: 'kim', password: 'long enough' });
  assert.equal((await p('POST', 'password', { password: 'wrong one', next: 'even longer' })).code, 403); assert.equal((await p('POST', 'password', { password: 'long enough', next: 'even longer' })).code, 200);
  assert.equal((await other('GET', 'me')).user, null); assert.equal((await p('GET', 'me')).user.name, 'kim');
  const fresh = await a.reset('kim'); assert.equal((await p('GET', 'me')).user, null); assert.equal((await p('POST', 'login', { name: 'kim', password: fresh })).code, 200);
  assert.equal((await p('POST', 'delete', { password: 'nope nope' })).code, 403); assert.equal((await p('POST', 'delete', { password: fresh })).code, 200);
  assert.equal((await p('POST', 'login', { name: 'kim', password: fresh })).code, 401); assert.equal((await p('POST', 'signup', { name: 'kim', password: 'long enough' })).journal, null);
});
test('accounts: two sign-ups for one name at the same moment make one account', async (t, where) => {
  const { person } = await site(t, where), codes = (await Promise.all(['Twin', 'twin', 'TWIN'].map(name => person()('POST', 'signup', { name, password: 'long enough' })))).map(r => r.code);
  assert.deepEqual(codes.sort(), [200, 409, 409]);
});
test('accounts: two saves at the same moment, only one wins', async (t, where) => {
  const { person } = await site(t, where), p = person(); await p('POST', 'signup', { name: 'racer', password: 'long enough' });
  for (const rev of [0, 1]) { const r = await Promise.all(['A', 'B'].map(x => p('PUT', 'journal', { as: 'racer', rev, journal: J(x) }))); assert.deepEqual(r.map(x => x.code).sort(), [200, 409]); }
});
test('accounts: behind a proxy, each visitor has their own limit and cookies need HTTPS', async (t, where) => {
  const { person } = await site(t, where, { proxy: true }), h = ip => ({ 'x-forwarded-for': ip, 'x-forwarded-proto': 'https' });
  assert.match((await person()('POST', 'signup', { name: 'far', password: 'long enough' }, h('1.1.1.1'))).set, /; Secure/);
  for (let i = 0; i < 11; i++) await person()('POST', 'login', { name: 'far', password: 'wrong ' + i }, h('2.2.2.2'));
  assert.equal((await person()('POST', 'login', { name: 'far', password: 'long enough' }, h('2.2.2.2'))).code, 429);
  assert.equal((await person()('POST', 'login', { name: 'far', password: 'long enough' }, h('3.3.3.3'))).code, 200);
});
test('accounts: a backup put into an empty database lets people log in to the same journal', async (t, where) => {
  const { a, person } = await site(t, where), p = person(); await p('POST', 'signup', { name: 'keeper', password: 'long enough' }); await p('PUT', 'journal', { as: 'keeper', rev: 0, journal: J('Playtime') });
  const b = JSON.parse(JSON.stringify(await a.backup())), next = await site(t, ':memory:'); assert.ok((await next.a.restore(b)).added >= 1);
  assert.equal((await next.person()('POST', 'login', { name: 'keeper', password: 'long enough' })).journal.entries[0].title, 'Playtime');
  assert.ok((await next.a.restore(b)).skipped.includes('keeper'));
});
for (const [place, where] of Object.entries(PLACES)) describe(place, { concurrency: 4 }, () => { for (const [name, run] of checks) nodeTest(name, t => run(t, where)); });
nodeTest('accounts: with no database connected, people are told so', async t => {
  const { person } = await site(t, ''), r = await person()('GET', 'me'); assert.equal(r.code, 503); assert.match(r.error, /switched on/);
});
