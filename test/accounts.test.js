import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openAccounts } from '../accounts.js';

async function site(t) {
  const a = openAccounts(':memory:'), s = http.createServer(async (q, r) => { if (!await a.handle(q, r, new URL(q.url, 'http://x').pathname)) r.writeHead(404).end(); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close(); a.close(); });
  const base = 'http://127.0.0.1:' + s.address().port;
  const person = () => { let jar = ''; return async (method, path, body, headers) => {
    const r = await fetch(base + '/api/' + path, { method, headers: { ...(jar && { cookie: jar }), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) jar = set.split(';')[0]; return { code: r.status, set, jar, ...await r.json() }; }; };
  return { a, person };
}
const J = title => ({ id: 'my-x', name: 'X', entries: [{ title, year: 2000, date: '2026-01-01' }] });

test('accounts: two people never see each other’s journal, and logging out ends it', async t => {
  const { person } = await site(t), ann = person(), bo = person();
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
test('accounts: bad names, short passwords, taken names, wrong passwords and other sites are refused', async t => {
  const { person } = await site(t), p = person();
  assert.equal((await p('POST', 'signup', { name: 'a', password: 'long enough' })).code, 400); assert.equal((await p('POST', 'signup', { name: 'fine', password: 'short' })).code, 400);
  assert.equal((await p('POST', 'signup', { name: 'fine', password: 'long enough' })).code, 200); assert.equal((await person()('POST', 'signup', { name: 'FINE', password: 'long enough' })).code, 409);
  const a = await person()('POST', 'login', { name: 'fine', password: 'nope nope' }), b = await person()('POST', 'login', { name: 'ghost', password: 'nope nope' }); assert.equal(a.code, 401); assert.equal(a.error, b.error);
  assert.equal((await p('POST', 'logout', {}, { origin: 'http://evil.test' })).code, 403); assert.equal((await p('GET', 'me')).user.name, 'fine');
  assert.equal((await p('PUT', 'journal', { as: 'fine', rev: 0, journal: { no: 1 } })).code, 400); assert.equal((await person()('PUT', 'journal', { as: 'fine', rev: 0, journal: J('A') })).code, 401);
  assert.equal((await p('POST', 'signup', 'x'.repeat(9000))).code, 413);
});
test('accounts: guessing is slowed down, even for the right password', async t => {
  const { person } = await site(t); await person()('POST', 'signup', { name: 'target', password: 'long enough' }); const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await person()('POST', 'login', { name: 'target', password: i < 10 ? 'wrong ' + i : 'long enough' })).code);
  assert.deepEqual([...new Set(codes.slice(0, 10))], [401]); assert.equal(codes[10], 429);
});
test('accounts: an outdated save is refused and gets the newer journal back', async t => {
  const { person } = await site(t), a = person(); await a('POST', 'signup', { name: 'sam', password: 'long enough' });
  await a('PUT', 'journal', { as: 'sam', rev: 0, journal: J('New') }); const r = await a('PUT', 'journal', { as: 'sam', rev: 0, journal: J('Old') });
  assert.equal(r.code, 409); assert.equal(r.rev, 1); assert.equal(r.journal.entries[0].title, 'New');
});
test('accounts: a new password ends other sessions; deleting removes everything', async t => {
  const { a, person } = await site(t), p = person(), other = person(); await p('POST', 'signup', { name: 'kim', password: 'long enough' }); await other('POST', 'login', { name: 'kim', password: 'long enough' });
  assert.equal((await p('POST', 'password', { password: 'wrong one', next: 'even longer' })).code, 403); assert.equal((await p('POST', 'password', { password: 'long enough', next: 'even longer' })).code, 200);
  assert.equal((await other('GET', 'me')).user, null); assert.equal((await p('GET', 'me')).user.name, 'kim');
  const fresh = await a.reset('kim'); assert.equal((await p('GET', 'me')).user, null); assert.equal((await p('POST', 'login', { name: 'kim', password: fresh })).code, 200);
  assert.equal((await p('POST', 'delete', { password: 'nope nope' })).code, 403); assert.equal((await p('POST', 'delete', { password: fresh })).code, 200);
  assert.equal((await p('POST', 'login', { name: 'kim', password: fresh })).code, 401); assert.equal((await p('POST', 'signup', { name: 'kim', password: 'long enough' })).journal, null);
});
