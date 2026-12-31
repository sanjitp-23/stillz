import { compute, films } from './stats.js';
import { readExport } from './export.js';
import { ticketImage, tenImage } from './share.js';
import { saved, last, guests, picked, join, keep, forget, merge, adopt, blank, dress as wear, plainCopy, topOf, yearsOf, unknown, learn, today } from './store.js';
import { user, follow, whoami, signUp, logIn, logOut, newPassword, removeAccount, flush } from './account.js';
import { findFacts } from './posters.js';
import { award } from './badges.js';
import { openBook, closeBook, refresh, current, toast, party } from './journal.js';
import { $, calm, C, card, fit, wait, fetchArt, paintCards, poster, tint } from './ui.js';
import { build } from './slides.js';
import './logo.js';

/* ---------- player ---------- */
const stage = $('#stage'), holder = $('#slides'), bars = $('#bars');
let data, deckOf = [], at = -1, timer = null, stopped = false;

const iris = (el, x, y, open, delay = 0) => {
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 4;
  const f = [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }];
  return el.animate(open ? f : f.reverse(), { duration: calm.matches ? 1 : open ? 750 : 520, easing: open ? 'cubic-bezier(.7,0,.2,1)' : 'cubic-bezier(.5,0,.3,1)', fill: 'both', delay: calm.matches ? 0 : delay });
};

function make(i) {
  const s = deckOf[i], el = document.createElement('section');
  el.className = 'slide';
  el.style.cssText = `--bg:${s.bg};--fg:${s.fg}`;
  el.innerHTML = typeof s.html === 'function' ? s.html() : s.html;
  return el;
}
function play(i) {
  timer?.cancel(); timer = null;
  [...bars.children].forEach((b, k) => { b.firstChild.style.transform = `scaleX(${k < i ? 1 : 0})`; });
  const s = deckOf[i], fill = bars.children[i].firstChild;
  if (!s.ms || calm.matches) return void (fill.style.transform = 'scaleX(1)');
  timer = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: s.ms, fill: 'forwards' });
  timer.onfinish = () => go(at + 1);
  if (stopped || document.hidden) timer.pause();
}
const restart = () => at >= 0 && play(at);
const hold = on => { stage.classList.toggle('held', on); if (timer) on ? timer.pause() : timer.play(); };
const setStopped = on => { stopped = on; hold(on); $('#pause').setAttribute('aria-label', on ? 'Play' : 'Pause'); };

function go(i, x = innerWidth / 2, y = innerHeight / 2) {
  if (i < 0 || i >= deckOf.length || i === at) return;
  const back = i < at, s = deckOf[i], old = [...holder.children], el = make(i);
  // Finish any iris still running so quick taps never stack up half-open slides.
  old.slice(0, -1).forEach(o => o.remove());
  const cur = old.at(-1); cur?.getAnimations().forEach(a => a.finish());
  holder.querySelectorAll('.ring').forEach(r => r.remove());
  if (cur) cur.dataset.gone = 1;
  at = i;
  if (back) {
    holder.prepend(el);
    iris(cur, x, y, false).finished.then(() => cur.remove(), () => {});
  } else {
    holder.append(el);
    if (cur && !calm.matches) {
      // A band of colour runs just ahead of the new slide while the old one is pushed into the tap.
      const ring = document.createElement('div'), next = deckOf[i + 1]?.bg;
      ring.className = 'ring'; ring.style.background = [next, C.green, C.orange, C.white].find(c => c && c !== s.bg && c !== deckOf[i - 1].bg);
      el.before(ring); iris(ring, x, y, true).finished.then(() => ring.remove(), () => {});
      cur.style.transformOrigin = `${x}px ${y}px`;
      cur.animate([{ transform: 'none' }, { transform: 'scale(1.18)' }], { duration: 850, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    }
    iris(el, x, y, true, cur ? 110 : 0).finished.then(a => { a.cancel(); cur?.remove(); }, () => {});
  }
  el.classList.add('on');
  const paint = bg => { if (at !== i) return; stage.style.setProperty('--sbg', bg); $('meta[name=theme-color]').content = bg; };
  stage.style.setProperty('--fg', s.fg); paint(s.bg);
  s.show?.(el, { restart: () => at === i && restart(), next: () => at === i && go(i + 1), held: () => stage.classList.contains('held') || document.hidden, stay: () => { if (at === i) { timer?.cancel(); timer = null; } }, paint });
  $('#live').textContent = typeof s.say === 'function' ? s.say() : s.say;
  $('#pause').hidden = !s.ms || calm.matches; $('#prev').hidden = i === 0; $('#next').hidden = i === deckOf.length - 1;
  play(i);
}

function open(d, x, y) {
  data = d; deckOf = build(d); at = -1; stopped = false;
  holder.replaceChildren(); stage.classList.remove('held');
  bars.innerHTML = deckOf.map(() => '<i><b></b></i>').join('');
  stage.hidden = false; $('#home').inert = $('#book').inert = true;
  go(0, x, y);
}
function shut(x = innerWidth / 2, y = innerHeight / 2) {
  if (stage.hidden) return;
  timer?.cancel(); timer = null; at = -1;
  iris(stage, x, y, false).finished.then(a => { stage.hidden = true; holder.replaceChildren(); a.cancel(); });
  $('#book').inert = false; $('#home').inert = !!current(); $('meta[name=theme-color]').content = C.ink;
}
const leave = (x, y) => { if (location.pathname !== '/' || location.hash) history.pushState(null, '', '/'); shut(x, y); };

let press = null;
stage.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('button,[data-own]')) return;
  press = { x: e.clientX, y: e.clientY, long: false };
  press.t = setTimeout(() => { if (press) { press.long = true; hold(true); } }, 220);
});
stage.addEventListener('pointerup', e => {
  if (!press) return;
  const p = press, dx = e.clientX - p.x; press = null; clearTimeout(p.t);
  if (p.long) hold(stopped);
  if (Math.abs(dx) > 50) go(at + (dx < 0 ? 1 : -1), e.clientX, e.clientY);
  else if (!p.long && !deckOf[at]?.game) go(at + (e.clientX < innerWidth * .3 ? -1 : 1), e.clientX, e.clientY);
});
stage.addEventListener('pointercancel', () => { if (press) { clearTimeout(press.t); press = null; hold(stopped); } });
stage.addEventListener('pointermove', e => { if (!calm.matches) deckOf[at]?.move?.(holder.lastChild, e.clientX / innerWidth - .5, e.clientY / innerHeight - .5); });
stage.addEventListener('click', e => {
  const b = e.target.closest('button'), act = b?.dataset.act;
  if (!b) return;
  const x = e.clientX || innerWidth / 2, y = e.clientY || innerHeight / 2;
  if (b.id === 'prev') go(at - 1, x, y);
  if (b.id === 'next') go(at + 1, x, y);
  if (b.id === 'pause') setStopped(!stopped);
  if (b.id === 'close') leave(x, y);
  if (act === 'home') { const d = data; leave(x, y); if (!d.full) setTimeout(() => askFull(d), 350); }
  if (act === 'again') go(0, x, y);
  if (act === 'skip') go(at + 1, x, y);
  if (act === 'save') save(b, ticketImage, 'wrapped');
  if (act === 'ten') save(b, tenImage, 'top-10');
});
addEventListener('keydown', e => {
  if (stage.hidden) return;
  if (e.key === 'ArrowRight') go(at + 1);
  else if (e.key === 'ArrowLeft') go(at - 1);
  else if (e.key === 'Escape') leave();
  else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); setStopped(!stopped); }
});
document.addEventListener('visibilitychange', () => { if (timer && !stopped) document.hidden ? timer.pause() : timer.play(); });
addEventListener('resize', () => { if (at >= 0) deckOf[at].say && holder.lastChild.querySelectorAll('.fit').length && deckOf[at].show?.(holder.lastChild, { restart, paint() {} }); fitName(); });

/* ---------- share images ---------- */
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); };
const slug = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'film';
async function savePic(btn, draw, name) {
  const label = btn.textContent; btn.textContent = 'Drawing…'; btn.disabled = true;
  try { const cv = await draw(); download(await new Promise(r => cv.toBlob(r, 'image/png')), slug(name) + '.png'); btn.textContent = 'Saved'; }
  catch (e) { console.error(e); btn.textContent = 'Try again'; }
  btn.disabled = false; setTimeout(() => { btn.textContent = label; }, 1800);
}
const save = (btn, draw, kind) => savePic(btn, () => draw(data), `${data.name}-${data.full || 'latest'}-${kind}`);

/* ---------- home ---------- */
const who = $('#who'), pass = $('#pass'), form = $('#form'), msg = $('#msg'), sheet = $('#sheet'), note = $('#note');
const WAYS = {
  up: { ask: 'Username', go: 'Create account', rest: 'At least 8 characters for the password. It can’t be reset by email, so keep it somewhere safe.', fill: 'new-password' },
  in: { ask: 'Username', go: 'Log in', rest: 'Your diary, playlists and badges are waiting.', fill: 'current-password' },
  new: { ask: 'Your name', go: 'Open my journal', rest: 'This journal will stay in this browser only.' },
  lb: { ask: 'Letterboxd username', go: 'Deal my cards', rest: 'Your diary must be public on Letterboxd.' },
};
let way = 'up';
const setWay = w => { way = w; const x = WAYS[w]; who.placeholder = x.ask; who.setAttribute('aria-label', x.ask); who.autocapitalize = w === 'new' ? 'words' : 'none'; who.autocomplete = x.fill ? 'username' : 'off'; pass.autocomplete = x.fill || 'off'; pass.disabled = !x.fill; form.classList.toggle('entry-form', !!x.fill); $('#go span').textContent = x.go; msg.textContent = x.rest; form.classList.remove('bad'); document.querySelectorAll('[data-way]').forEach(b => b.closest('.seg2') ? b.setAttribute('aria-pressed', b.dataset.way === w) : b.hidden = b.dataset.way === w); fitName(); };
const now = new Date(), YEAR = String(now.getMonth() ? now.getFullYear() : now.getFullYear() - 1);
// The middle card belongs to the visitor and carries their name as they type.
const mine = $('#mine'), nameEl = $('#mine b');
const typed = () => way === 'lb' ? cleanId(who.value) : who.value.trim();
const fitName = () => { const t = typed().split(/\s+/)[0] || 'you'; nameEl.textContent = t; fit(nameEl, mine.clientWidth * .84, mine.clientWidth * .5, t); $('#mine .foot strong').textContent = `${typed() ? t + '’s' : 'Your'} film of ${YEAR}`; };
const booked = () => !$('#book').hidden;
const tell = (t, bad) => {
  if (!sheet.open && booked()) return toast(t, bad ? 6000 : 0);
  (sheet.open ? note : msg).textContent = t; form.classList.remove('bad'); if (bad && !sheet.open) { void form.offsetWidth; form.classList.add('bad'); }
};
const calmDown = () => { if (booked()) toast(''); note.textContent = ''; msg.textContent = WAYS[way].rest; };
const cleanId = v => { const m = v.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:letterboxd\.com\/)?@?([A-Za-z0-9_]+)\/?/i); return m ? m[1] : ''; };
const warm = src => Promise.race([Promise.all(src.filter(Boolean).slice(0, 10).reverse().map(u => fetchArt(u, true))), wait(3500)]);
const fetchMember = async id => { const r = await fetch('/api/u/' + id); if (r.status === 404) throw { text: `Letterboxd has no public member called “${id}”.` }; if (!r.ok) throw { text: 'Letterboxd didn’t answer. Try again in a moment.' }; return r.json(); };
const middle = el => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };

let run = 0, asking = null;
const busy = on => { form.classList.toggle('busy', on); sheet.classList.toggle('busy', on); $('#bplay').classList.toggle('busy', on); };

// Looks films up in small batches: poster, languages and genres. Returns how many were new.
async function lookUp(d, list, { go = () => true, step = () => {}, limit = 25e3 } = {}) {
  const need = unknown(d, list), stop = Date.now() + limit; let done = 0;
  for (let i = 0; i < need.length && Date.now() < stop && go(); i += 28) {
    step(done, need.length);
    const part = need.slice(i, i + 28); learn(d, part, await findFacts(part)); done += part.length;
  }
  return done;
}
// The journal fills in its artwork while someone is already reading it.
let looking = 0;
async function look(d, first) {
  const me = ++looking, go = () => me === looking && current() === d && !d.shut;
  const step = async list => { if (!go()) return; const n = await lookUp(d, list, { go, limit: 60e3 }); if (n && current()?.id === d.id) { keep(d); if (!$('#film').open && !document.querySelector('.sorting') && document.activeElement?.id !== 'lname') refresh(); } };
  if (first) await step(first);
  const ys = yearsOf(d);
  for (const y of ys) await step(d.entries.filter(e => e.date.startsWith(y)));
  await step([...d.lists.flatMap(l => l.films), ...Object.values(d.tops).flat()]);
}

async function playYear(d, year, spot = []) {
  const mine = ++run; looking++;
  busy(true);
  try {
    const ours = d.entries.filter(e => e.date.startsWith(year));
    await lookUp(d, [...ours, ...(d.tops[year] || [])], { go: () => mine === run, step: (a, b) => tell(`Finding posters, ${a} of ${b}…`) });
    if (mine !== run) return;
    if (d.id) keep(d);
    const stats = compute(ours);
    tell('Threading the projector…');
    await warm([...stats.list.slice(0, 7), ...stats.monthBest].map(e => e?.poster));
    if (mine !== run) return;
    topOf(d, stats, year).reverse().forEach(tint);
    // The rest load quietly behind the story, best of each month and top films first.
    [...stats.monthBest, ...stats.top, ...stats.type.films, ...stats.list].forEach(e => e && fetchArt(e.poster));
    if (sheet.open) sheet.close();
    history.pushState(null, '', d.local ? '/#wrapped' : '/' + d.id);
    calmDown();
    open({ ...d, full: year, stats, score: {}, onTop: top => { d.tops[year] = top.map(({ title, year, poster }) => ({ title, year, poster })); wear(d); award(d, today()); keep(d); refresh(); } }, ...spot);
  } finally { if (mine === run) busy(false); }
}

async function playLatest(d, spot = []) {
  const mine = ++run; busy(true);
  try {
    wear(d); if (d.id && !d.lists?.length) tell('Threading the projector…');
    await lookUp(d, d.entries, { go: () => mine === run, limit: 6e3 }).catch(() => {});
    await warm(d.entries.map(e => e.poster));
    if (mine !== run) return;
    if (sheet.open) sheet.close(); calmDown();
    if (!d.local && location.pathname !== '/' + d.id) history.pushState(null, '', '/' + d.id);
    open({ ...d, full: null, stats: compute(d.entries), score: {} }, ...spot);
  } finally { if (mine === run) busy(false); }
}

function askFull(d) {
  asking = d;
  $('#hello').textContent = d?.name ? `${d.name}, let’s get your whole year.` : 'Let’s get your whole year.';
  const n = !booked() && d?.entries?.length; $('#quick').hidden = $('#begin').hidden = !n; $('#quick').textContent = n === 1 ? 'Just play my last film' : `Just play my last ${films(n || 0)}`;
  note.textContent = ''; if (!sheet.open) sheet.showModal();
}

/* ---------- the journal ---------- */
const hooks = {
  play: (d, year, e) => d.partial ? playLatest(d, [e.clientX || undefined, e.clientY || undefined]) : playYear(d, year, [e.clientX || undefined, e.clientY || undefined]),
  full: d => askFull(d.local ? { name: d.name } : d), look, save: savePic,
  backup: d => { download(new Blob([JSON.stringify(plainCopy(d))], { type: 'application/json' }), `${slug(d.name)}-journal-${today()}.json`); toast('Keep that file safe. Open it here to get everything back.', 5000); },
  leave: () => home(),
  session: d => d.account ? signOut() : (home(), setWay('in'), who.focus()),
  account: d => { $('#aname').textContent = d.account; $('#apass').username.value = d.account; $('#anote').textContent = ''; $('#apass').reset(); $('#adel').reset(); $('#acct details').open = false; $('#acct').showModal(); },
  // A journal kept here before its owner had an account can be moved in, once they say it is theirs.
  guest: d => d.account && guests().find(g => !refused(d).includes(g.id)),
  notMine: (d, g) => { try { localStorage.setItem(NOT + d.account.toLowerCase(), JSON.stringify([...refused(d), g.id])); } catch {} refresh(); },
  move: async (d, g, btn) => {
    btn.disabled = true; btn.textContent = 'Moving…';
    yearsOf(g).forEach(y => { if (!g.tops[y]?.length && picked({ ...g, full: y })) g.tops[y] = topOf(g, compute(g.entries.filter(e => e.date.startsWith(y))), y).map(({ title, year, poster }) => ({ title, year, poster })); });
    Object.assign(d, join(d, g), { account: d.account }); const won = award(d, today()); keep(d);
    // The copy here goes only once the account has everything.
    if (await flush()) { forget(g.id); toast(`${films(g.entries.length)} moved into your account.`); } else toast('It’s in your journal, but not saved to your account yet. The copy in this browser stays for now.', 6000);
    if (current() !== d) return; openBook(d); party(won); look(d); freshen(d);
  },
  forget: d => { d.shut = true; forget(d.id); home(); msg.textContent = 'Deleted. Nothing of that journal is left in this browser.'; },
};
const NOT = 'wrapped:@notmine:', refused = d => { try { return JSON.parse(localStorage.getItem(NOT + d.account.toLowerCase())) || []; } catch { return []; } };
// Back to the front door.
function home() {
  run++; looking++; busy(false); toast(''); document.querySelectorAll('dialog[open]').forEach(x => x.close());
  if (location.pathname !== '/' || location.hash) history.replaceState(null, '', '/');
  shut(); closeBook(); $('#home').inert = false; who.value = pass.value = ''; asking = null; shelf();
}
async function signOut() {
  const b = $('#session'); b.disabled = $('#aout').disabled = true;
  try { await logOut(); home(); msg.textContent = 'You’re logged out.'; } catch (e) { if (!e.text) console.error(e); toast(e.text || 'Something went wrong. You’re still logged in.', 6000); }
  b.disabled = $('#aout').disabled = false;
}
follow({
  changed: m => { const d = current(); if (!d || d.account !== user()) return; Object.assign(d, m, { account: d.account }); if (!$('#film').open && !document.querySelector('.sorting') && document.activeElement?.id !== 'lname') refresh(); },
  lost: () => { if (!current()?.account) return; home(); setWay('in'); msg.textContent = 'You were logged out. Log in to carry on, your last change is kept.'; },
  trouble: big => toast(big ? 'Your journal is too big to save to your account. Back it up from the diary page.' : 'Can’t reach your account right now. Your changes are kept here and will be saved when it’s back.', 7000),
  saved: () => toast('All your changes are saved.'),
});
// Opens a journal and hands out any badges its diary has already earned.
function read(d, { cheer = true } = {}) {
  const won = award(d, today());
  if (!keep(d)) toast('This browser wouldn’t store your journal, so it will be gone when you close this page.', 8000);
  openBook(d, hooks); if (cheer) party(won); look(d);
}
// Quietly adds anything new from the public feed.
async function freshen(d) {
  if (d.local) return;
  const feed = await fetchMember(d.id).catch(() => null), live = current(); if (!feed || live !== d) return;
  const n = d.entries.length, m = merge(d, feed); if (JSON.stringify(m.entries) === JSON.stringify(d.entries)) return;
  Object.assign(d, m); const won = award(d, today()); keep(d); refresh(d); party(won); look(d);
  if (d.entries.length > n) toast(`${films(d.entries.length - n)} added from Letterboxd.`);
}

async function load(id, spot, direct) {
  const here = current(), mine = ++run, mem = here?.account && here.id.toLowerCase() === id.toLowerCase() ? here : saved(id);
  busy(true); tell('Threading the projector…');
  try {
    let feed = null;
    try { feed = await fetchMember(id); } catch (e) { if (!mem) throw e; }
    if (mine !== run) return;
    if (mem) {
      const d = merge(mem, feed);
      if (direct && d.entries.length) return d.partial ? await playLatest(d, spot) : await playYear(d, yearsOf(d)[0], spot);
      calmDown(); return read(d);
    }
    if (direct && feed.entries.length) return await playLatest(feed);
    calmDown(); askFull(feed);
  } catch (e) { if (mine === run) tell(e.text || 'Something broke on our side. Try again.', true); if (!e.text) console.error(e); }
  finally { if (mine === run) busy(false); }
}
form.addEventListener('submit', e => {
  e.preventDefault();
  const t = typed(); if (!t) { tell(way === 'lb' ? 'Type the name from your profile link: letterboxd.com/name' : way === 'new' ? 'What should we call you?' : 'Type your username.', true); return who.focus(); }
  if (WAYS[way].fill) return enter(t);
  who.blur();
  if (way === 'lb') { who.value = t; return load(t, middle($('#go'))); }
  // A hyphen keeps these apart from Letterboxd names, which never have one.
  const id = 'my-' + slug(t), old = saved(id);
  read(old || blank(id, t, true)); toast(old ? `Welcome back, ${old.name}.` : '');
});
async function enter(name) {
  if (way === 'up' && !/^[A-Za-z0-9_]{3,24}$/.test(name)) { tell('Pick a username of 3 to 24 letters, numbers or _.', true); return who.focus(); }
  if (!pass.value || (way === 'up' && pass.value.length < 8)) { tell(way === 'up' ? 'Use at least 8 characters for the password.' : 'Type your password.', true); return pass.focus(); }
  const mine = ++run, up = way === 'up'; busy(true); $('#go').disabled = true;
  try {
    const d = await (up ? signUp : logIn)(name, pass.value); if (mine !== run) return;
    pass.value = ''; document.activeElement?.blur(); try { localStorage.setItem('wrapped:@had', '1'); } catch {}
    read(d); toast(up ? `Welcome, ${d.account}.` : `Welcome back, ${d.account}.`); freshen(d);
  } catch (e) { if (!e.text) console.error(e); if (mine === run) { tell(e.text || 'Something broke on our side. Try again.', true); pass.select(); } }
  finally { $('#go').disabled = false; if (mine === run) busy(false); }
}
$('#peek').onclick = () => { const on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; $('#peek').textContent = on ? 'Hide' : 'Show'; $('#peek').setAttribute('aria-pressed', on); pass.focus(); };
$('#acct .x').onclick = () => $('#acct').close();
$('#acct').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#aout').onclick = signOut;
const settle = (f, go) => { f.onsubmit = async e => { e.preventDefault(); const b = f.querySelector('[type=submit]'), n = $('#anote'); b.disabled = true; n.textContent = ''; try { await go(f); } catch (x) { if (!x.text) console.error(x); n.textContent = x.text || 'Something broke on our side. Try again.'; } b.disabled = false; }; };
settle($('#apass'), async f => { await newPassword(f.password.value, f.next.value); f.password.value = f.next.value = ''; $('#anote').textContent = 'Password changed. Anywhere else you were logged in has been logged out.'; });
settle($('#adel'), async f => { await removeAccount(f.password.value); home(); msg.textContent = 'Your account and journal are deleted.'; });
who.addEventListener('input', fitName);
document.querySelectorAll('[data-way]').forEach(b => { b.onclick = () => { setWay(b.dataset.way); who.focus(); }; });

const isJournal = j => j && typeof j.id === 'string' && /^[\p{L}\p{N}_-]{1,80}$/u.test(j.id) && typeof j.name === 'string' && Array.isArray(j.entries) && j.entries.every(e => typeof e?.title === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.date) && (e.rating == null || typeof e.rating === 'number') && (e.poster == null || /^(\/img\/|https:\/\/(upload|thumb)\.wikimedia\.org\/)/.test(e.poster)));
async function take(file) {
  if (!file) return;
  const mine = ++run, here = current(); busy(true); tell('Reading your diary…');
  try {
    if (/\.json$/i.test(file.name)) {
      let j; try { j = JSON.parse(await file.text()); } catch {}
      if (!isJournal(j)) throw { text: 'That file isn’t a journal backup from here.' };
      if (here?.account) {
        const b = wear({ ...blank(j.id, j.name), ...j, gone: [] }), m = join(b, { ...here, gone: [] });
        if (!here.local || b.local) Object.assign(m, { id: here.id, name: here.name, local: here.local });
        if (sheet.open) sheet.close(); calmDown(); m.account = here.account; read(m, { cheer: false }); return toast(`${films(m.entries.length)} in your journal.`);
      }
      const old = saved(j.id); if (old && old.entries.length > j.entries.length && !confirm(`This backup has ${films(j.entries.length)}, and the journal here has ${old.entries.length}. Replace it?`)) return calmDown();
      if (sheet.open) sheet.close(); calmDown(); return read(wear({ ...blank(j.id, j.name), ...j }), { cheer: false });
    }
    let d;
    try { d = await readExport(file); } catch (e) { console.error(e); throw { text: 'That file has no Letterboxd diary in it. Use the ZIP exactly as it downloads.' }; }
    d.id ||= asking?.id || (here && !here.local ? here.id : '') || (way === 'lb' ? cleanId(who.value) : '');
    let feed = null;
    if (d.id) feed = await fetchMember(d.id).catch(() => null);
    if (mine !== run) return;
    // Whatever was written in this journal, or in the one being read now, comes along.
    if (!d.id && here?.local) { d.id = here.id; d.name = here.name; }
    d.id ||= 'my-import'; d.local = d.id.startsWith('my-');
    let out;
    if (here?.account) {
      // An account holds one journal, so an import adds to it.
      out = merge(adopt(d, d.id === here.id ? here : { ...here, local: true }), feed); Object.assign(out, { partial: false, local: d.local, account: here.account });
      if (sheet.open) sheet.close(); calmDown(); read(out); return toast(`${films(out.entries.length)} in your journal.`);
    }
    out = adopt(d, saved(d.id)); if (here?.local && here.id !== d.id) { const kept = here.entries.length ? here : { ...here, entries: [] }; out = adopt({ ...out }, { ...kept, facts: { ...kept.facts, ...out.facts }, lists: [...kept.lists, ...out.lists], tops: { ...out.tops, ...kept.tops }, badges: { ...out.badges, ...kept.badges }, gone: [...kept.gone, ...out.gone] }); }
    out = merge(out, feed); out.partial = false;
    if (sheet.open) sheet.close(); calmDown();
    const safe = keep(out); if (safe && here?.local && here.id !== out.id) forget(here.id), keep(out);
    read(out); toast(`${films(out.entries.length)} in your journal.`);
  } catch (e) { if (!e.text) console.error(e); if (mine === run) tell(e.text || 'Something broke on our side. Try again.', true); }
  finally { if (mine === run) busy(false); }
}

// The landing page remembers who was here last.
function shelf() {
  const d = last() && saved(last());
  setWay(localStorage.getItem('wrapped:@had') ? 'in' : 'up');
  $('#saved').hidden = !d; $('#promo').hidden = !!d; if (d) { $('#reopen').textContent = d.name === 'You' ? 'Open my journal' : `Open ${d.name}’s journal`; $('#reopen').onclick = () => { read(d); freshen(d); }; }
  fitName(); dressHome();
}
/* The hand of cards and the drifting wall behind it. */
const SHOW = 'Parasite|2019;In the Mood for Love|2000;Spirited Away|2001;Mad Max: Fury Road|2015;La La Land|2016;Moonlight|2016;Alien|1979;Vertigo|1958;Paprika|2006;Blade Runner|1982;RRR|2022;Past Lives|2023;Pulp Fiction|1994;Persona|1966;The Handmaiden|2016;Drive|2011'.split(';').map(t => { const i = t.lastIndexOf('|'); return { title: t.slice(0, i), year: +t.slice(i + 1), rating: 5 }; });
async function dressHome() {
  if (dressHome.done) return; dressHome.done = true;
  const key = 'wrapped:@show';
  let art = null; try { art = JSON.parse(localStorage.getItem(key)); } catch {}
  if (!art || SHOW.some(e => !art[e.title])) { art = {}; const r = await findFacts(SHOW); r.forEach((f, i) => { art[SHOW[i].title] = f?.p || null; }); try { if (r.every(Boolean)) localStorage.setItem(key, JSON.stringify(art)); } catch {} }
  SHOW.forEach(e => { e.poster = art[e.title]; });
  const sides = SHOW.slice(1, 5);
  document.querySelectorAll('.hand .side').forEach((el, i) => { el.innerHTML = card(sides[i], { rank: i + 2 }); });
  paintCards($('.hand'), sides);
  $('#drift').innerHTML = '<div class="lean">' + [0, 1, 2, 3].map(c => { const p = SHOW.filter((_, i) => i % 4 === c).map(e => poster(e)).join(''); return `<div>${p}${p}${p}${p}</div>`; }).join('') + '</div>';
}
$('#home').addEventListener('pointermove', e => { if (calm.matches) return; const h = $('.hand').style; h.setProperty('--hx', (e.clientX / innerWidth - .5).toFixed(3)); h.setProperty('--hy', (e.clientY / innerHeight - .5).toFixed(3)); });
mine.onclick = () => { who.focus(); };

$('#begin').onclick = () => { const d = wear({ ...blank(asking.id, asking.name), ...asking, partial: true }); sheet.close(); read(d); };
$('#quick').onclick = e => playLatest(asking, [e.clientX || undefined, e.clientY || undefined]);
$('#shut').onclick = () => sheet.close();
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener('close', () => { if (stage.hidden && sheet.classList.contains('busy')) { run++; busy(false); calmDown(); } });
document.querySelectorAll('input[type=file]').forEach(f => f.addEventListener('change', e => { take(e.target.files[0]); e.target.value = ''; }));
addEventListener('dragover', e => { e.preventDefault(); if (stage.hidden) document.body.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (stage.hidden) take(e.dataTransfer.files[0]); });

const route = () => { const id = location.pathname.slice(1); if (id) { setWay('lb'); who.value = id; fitName(); load(id, undefined, true); } else { run++; busy(false); shut(); } };
addEventListener('popstate', () => { if (location.hash === '#wrapped') return; route(); });
document.fonts.load('900 100px Anybody').finally(() => { fitName(); refresh(); });
// Someone who is logged in lands straight in their journal. Everyone else meets the front door.
{
  let d = null, down = false; try { d = await whoami(); } catch (e) { down = e?.code === 503 ? e.error : 'Couldn’t reach Stillz. Check your connection and reload the page.'; }
  if (d) { read(d); freshen(d); } else { shelf(); if (down) msg.textContent = down; }
  document.body.classList.remove('early'); if (!d) fitName();
  if (location.pathname !== '/') route();
}
