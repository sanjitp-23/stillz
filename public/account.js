// The person who is logged in, and keeping their journal in step with the server.
// Changes that haven't reached the server yet wait in this browser and are joined in at the next login.
import { plainCopy, join, dress, blank, onKeep } from './store.js';
const WAITING = 'wrapped:@unsaved:', REST = 800;
let me = null, rev = 0, synced = '', next = null, timer = 0, sending = null, delay = REST, warned = false, watch = {};
const others = 'BroadcastChannel' in window ? new BroadcastChannel('stillz') : null;
if (others) others.onmessage = () => location.reload();
const tellOthers = () => others?.postMessage('changed');

export const user = () => me;
export const follow = h => { watch = h; };

async function call(method, path, body) {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: typeof body === 'string' ? body : body && JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch {}
  return { ...j, code: r.status };
}
const ask = async (...a) => {
  let r; try { r = await call(...a); } catch { throw { text: 'Couldn’t reach Stillz. Check your connection and try again.' }; }
  if (r.code !== 200) throw { text: r.error || 'Something broke on our side. Try again.' };
  return r;
};
const slotOf = name => WAITING + name.toLowerCase();
const stash = () => { try { localStorage.setItem(slotOf(me), next); } catch {} };
const unstash = name => { try { localStorage.removeItem(slotOf(name)); } catch {} };

function enter(r) {
  me = r.user.name; rev = r.rev; next = null; delay = REST; warned = false;
  let d = r.journal ? dress({ ...blank(r.journal.id, r.journal.name), ...r.journal }) : blank('my-' + me.toLowerCase(), me, true);
  synced = r.journal ? JSON.stringify(plainCopy(d)) : '';
  let left = null; try { left = JSON.parse(localStorage.getItem(slotOf(me))); } catch {}
  if (left?.entries) d = join(dress(left), d);
  d.account = me; return d;
}
function out() { clearTimeout(timer); me = null; next = null; synced = ''; }

export async function whoami() { const r = await call('GET', 'me'); if (r.code !== 200) throw r; return r.user ? enter(r) : null; }
export async function signUp(name, password) { const d = enter(await ask('POST', 'signup', { name, password })); tellOthers(); return d; }
export async function logIn(name, password) { const d = enter(await ask('POST', 'login', { name, password })); tellOthers(); return d; }
export async function logOut() { await flush(); await ask('POST', 'logout', {}); out(); tellOthers(); }
export const newPassword = (password, next) => ask('POST', 'password', { password, next });
export async function removeAccount(password) { const name = me; await ask('POST', 'delete', { password }); out(); unstash(name); tellOthers(); }

/* ---------- saving ---------- */
onKeep(d => {
  if (d.account !== me) return;
  const text = JSON.stringify(plainCopy(d)); if (text === (next ?? synced)) return;
  next = text; stash(); clearTimeout(timer); timer = setTimeout(push, delay);
});
function push() { clearTimeout(timer); return sending ||= send().finally(() => { sending = null; }); }
async function send() {
  while (next !== null && me) {
    const text = next, as = me;
    const r = await call('PUT', 'journal', `{"as":${JSON.stringify(as)},"rev":${rev},"journal":${text}}`).catch(() => ({ code: 0 }));
    if (me !== as) return;
    if (r.code === 200) { rev = r.rev; synced = text; delay = REST; if (warned) { warned = false; watch.saved?.(); } if (next === text) { next = null; unstash(as); } }
    else if (r.code === 409 && r.journal) {
      // Another device saved first. Both sets of changes are kept.
      rev = r.rev; const both = join(dress(JSON.parse(next)), dress(r.journal)); next = JSON.stringify(plainCopy(both)); stash(); watch.changed?.(both);
    } else if (r.code === 409) rev = r.rev;
    else if (r.code === 401) { out(); return void watch.lost?.(); }
    else { if (!warned) { warned = true; watch.trouble?.(r.code === 413); } delay = Math.min(6e4, delay * 2); timer = setTimeout(push, delay); return; }
  }
}
// True once everything written so far is safely on the server.
export async function flush() { if (sending) await sending; if (next !== null) await push(); return next === null; }
addEventListener('online', () => { if (next !== null) push(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && next !== null) push(); });
