import { compute, films, MONTHS, DAYS } from './stats.js';
import { $, esc, calm, C, stars, nice, words, poster, fit, burst, tint, hueOf, card, paintCards, lazy, dayName } from './ui.js';
import { keep, art, put, drop, topOf, releasedIn, autoLists, yearsOf, today, dress } from './store.js';
import { findFacts, searchFilms } from './posters.js';
import { progress, award, seal } from './badges.js';
import { tenImage } from './share.js';

const book = $('#book'), page = $('#page'), dlg = $('#film');
let d = null, year = '', tab = 'diary', openList = null, hooks = {};
export const current = () => d;
const yearStats = () => { const l = d.entries.filter(e => e.date.startsWith(year)); return l.length ? compute(l) : null; };
const pages = { diary, lists, top, badges };

/* ---------- frame ---------- */
export function openBook(next, h) {
  if (h) hooks = h;
  d = next; const ys = yearsOf(d); if (!ys.includes(year)) year = ys[0] || today().slice(0, 4);
  book.hidden = false; $('#home').inert = true; $('#home').classList.add('under');
  draw();
}
export function closeBook() { book.hidden = true; d = null; year = ''; tab = 'diary'; openList = null; $('#home').inert = false; $('#home').classList.remove('under'); }
export const refresh = next => { if (book.hidden || !d) return; d = next || d; const y = page.scrollTop; draw(true); page.scrollTop = y; };
export function toast(t, ms = 3200) { const el = $('#toast'); el.textContent = t; el.classList.toggle('show', !!t); clearTimeout(toast.t); if (t && ms) toast.t = setTimeout(() => el.classList.remove('show'), ms); }
const store = () => { if (!keep(d)) toast('This browser is out of space, so that change was not saved. Back up your journal.', 7000); };

function draw(quiet) {
  const n = d.entries.length, visits = d.entries.filter(e => e.at === 'cinema').length, ys = yearsOf(d);
  $('#bname').textContent = d.name === 'You' ? 'My journal' : `${d.name}’s journal`;
  $('#bline').textContent = n ? `${films(n)} logged${visits ? `, ${visits} in a cinema` : ''}.` : 'Your first page is blank.';
  $('#session').textContent = d.account ? 'Log out' : 'Log in';
  const play = $('#bplay'), count = d.entries.filter(e => e.date.startsWith(year)).length;
  play.hidden = !count; play.querySelector('span').textContent = d.partial ? `Play my last ${n === 1 ? 'film' : films(n)}` : `Play my ${year}`;
  book.querySelectorAll('#dock [data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  page.classList.toggle('quiet', !!quiet); page.replaceChildren();
  pages[tab](ys); lazy(page); if (!quiet) page.scrollTop = 0;
}
// The room takes its light from whichever film is on show.
let lamp = 0;
const light = (e, much = .72) => { const me = ++lamp, set = c => { if (me === lamp) book.style.setProperty('--tint', much < 1 ? `color-mix(in oklab, ${c} ${much * 100}%, #14181c)` : c); }; set(e ? hueOf(e).deep : '#14181c'); if (e) tint(e).then(h => set(h.deep)); };
const ORDER = ['diary', 'lists', 'top', 'badges'];
// Changing tabs pulls the film along by one frame, left or right.
const smooth = (fn, dir) => { if (!document.startViewTransition || calm.matches || document.hidden) return void fn(); document.documentElement.dataset.pull = dir; const t = document.startViewTransition(fn); t.ready.catch(() => {}); t.finished.catch(() => {}).then(() => { delete document.documentElement.dataset.pull; }); };
const go = (t, list = null) => { const a = ORDER.indexOf(tab), b = ORDER.indexOf(t), deep = !!list - !!openList; if (t === tab && !deep && !list) return void (page.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' })); smooth(() => { tab = t; openList = list; draw(); if (list) $('#lname')?.value === '' && $('#lname').focus(); }, b > a || (a === b && deep > 0) ? 'next' : 'prev'); };
$('#dock').onclick = e => { const b = e.target.closest('button'); if (b?.dataset.tab) go(b.dataset.tab); if (b?.id === 'log') search({ title: 'What did you watch?', spot: b, pick: (f, b) => editor(f, null, b) }); };
$('#bplay').onclick = e => hooks.play(d, year, e);
$('#session').onclick = () => hooks.session(d);
const html = s => { page.insertAdjacentHTML('beforeend', s); return page.lastElementChild; };
const yearPick = ys => ys.length > 1 ? `<div class="chips" role="group" aria-label="Year">${ys.map(y => `<button data-year="${y}" aria-pressed="${y === year}">${y}</button>`).join('')}</div>` : '';
page.addEventListener('click', e => { const b = e.target.closest('[data-year]'); if (b) { year = b.dataset.year; draw(); } });

/* ---------- diary ---------- */
function diary(ys) {
  light([...d.entries].filter(e => e.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date))[0], .55);
  const g = hooks.guest(d);
  if (g) html(`<div class="banner"><p>${g.name === 'You' ? 'A journal' : `${esc(g.name)}’s journal`} is saved in this browser without an account. It has ${films(g.entries.length)}. Is it yours?</p><button class="pill" data-yes>Move it into my account</button><button class="link" data-no>Not mine</button></div>`).onclick = e => { if (e.target.closest('[data-yes]')) hooks.move(d, g, e.target); if (e.target.closest('[data-no]')) hooks.notMine(d, g); };
  if (d.partial) html(`<div class="banner"><p>These are only your last ${films(d.entries.length)}. Letterboxd shares no more than that by ID.</p><button class="pill" data-full>Bring the rest</button></div>`).querySelector('button').onclick = () => hooks.full(d);
  if (!d.entries.length) {
    const el = html(`<div class="empty"><h2>${words('What was the last film you saw?')}</h2><p>Log it with a rating, a note, or the cinema you saw it in. Your year in film builds itself from here.</p><button class="pill big">Log my first film</button></div>`);
    el.querySelector('button').onclick = e => search({ title: 'What did you watch?', spot: e.currentTarget, pick: (f, b) => editor(f, null, b) });
  } else {
    html(yearPick(ys) || '<i hidden></i>');
    const list = d.entries.filter(e => e.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date) || d.entries.indexOf(b) - d.entries.indexOf(a)), months = new Map();
    list.forEach(e => { const m = +e.date.slice(5, 7) - 1; (months.get(m) || months.set(m, []).get(m)).push(e); });
    let k = 0;
    for (const [m, es] of months) {
      const el = html(`<section class="month"><h2><span>${MONTHS[m]}</span><em>${films(es.length)}</em></h2><div class="days">${es.map((e, i) => entry(e, i, k++)).join('')}</div></section>`);
      el.querySelectorAll('.entry').forEach((b, i) => { b.onclick = () => editor(es[i], es[i], b); });
      es.forEach((e, i) => { if (e.note) { const b = el.querySelectorAll('.entry')[i]; b.style.setProperty('--deep', hueOf(e).deep); tint(e).then(h => b.style.setProperty('--deep', h.deep)); } });
    }
  }
  fillStrips();
  const foot = html(`<footer class="tools"><button data-t="bring">Bring in Letterboxd</button><button data-t="back">Back up my journal</button>${d.account ? '<button data-t="account">Account</button>' : '<button data-t="switch">Switch journal</button><button data-t="forget">Delete this journal</button>'}<p>${d.account ? 'Your journal is saved to your account. Other members can’t see it, though whoever runs this site could.' : 'This journal lives in this browser only. Sign up to keep it safe and open it anywhere.'} Film titles, years and searches go to Wikipedia to find posters${d.local ? '' : ', and your ID goes to Letterboxd to fetch your latest films'}.</p></footer>`);
  foot.onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t;
    if (t === 'bring') hooks.full(d); if (t === 'back') hooks.backup(d); if (t === 'switch') hooks.leave(); if (t === 'account') hooks.account(d);
    if (t === 'forget') { if (b.dataset.sure) return hooks.forget(d); b.dataset.sure = 1; b.textContent = 'Delete for good? Press again'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Delete this journal'; } }, 4000); } };
}
// Loved films are ringed in grease pencil, the way an editor marks a contact sheet.
const RINGS = ['M52 5C20 2 3 26 4 74s14 74 48 73 46-34 44-78S78 4 40 8', 'M46 3C14 8 2 40 5 82s22 68 50 65 44-40 41-84S74-2 34 9', 'M58 4C24 0 5 22 3 70s10 78 46 78 50-30 48-80S82 8 46 5'];
const ring = k => `<svg class="ring2" viewBox="0 0 100 150" aria-hidden="true"><path d="${RINGS[k % 3]}" pathLength="1"/></svg>`;
// Unexposed frames run each strip out to the edge of the page.
const fillStrips = () => page.querySelectorAll('.days').forEach(g => {
  g.querySelectorAll('.unexposed').forEach(x => x.remove());
  const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length, used = [...g.children].reduce((n, c) => n + (c.classList.contains('noted') ? (innerWidth <= 560 ? cols : 2) : 1), 0);
  for (let i = (cols - used % cols) % cols; i--;) g.append(Object.assign(document.createElement('i'), { className: 'unexposed' }));
});
let lastWide = 0; new ResizeObserver(() => { if (page.clientWidth !== lastWide) { lastWide = page.clientWidth; if (d) fillStrips(); } }).observe(page);
const entry = (e, i, k) => `<button class="entry${e.note ? ' noted' : ''}${e.at === 'cinema' ? ' stub' : ''}" style="--i:${Math.min(k, 18)}" aria-label="${esc(e.title)}, ${nice(e.date)}"><span class="shot">${poster(e, '', true)}${e.like || e.rating === 5 ? ring(k) : ''}</span><span class="meta"><b>${+e.date.slice(8)}</b><i>${dayName(e.date).slice(0, 3)}</i><em>${stars(e.rating)}</em></span>${e.note ? `<span class="said"><strong>${esc(e.title)}</strong><q>${esc(e.note)}</q>${e.at === 'cinema' ? `<small>${esc(e.place || 'At the cinema')}</small>` : ''}</span>` : ''}</button>`;

// Cards lean towards the pointer and the foil catches the light.
document.addEventListener('pointermove', e => { const c = e.target.closest?.('.stagecard'); if (!c || calm.matches || e.pointerType === 'touch') return; const b = c.getBoundingClientRect(), x = (e.clientX - b.x) / b.width - .5, y = (e.clientY - b.y) / b.height - .5; c.style.setProperty('--ry', x * 24 + 'deg'); c.style.setProperty('--rx', y * -18 + 'deg'); c.style.setProperty('--sx', x * 100 + 50 + '%'); });

/* ---------- dialogs: finding a film ---------- */
function show(html, spot) {
  dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0;
  if (spot && !calm.matches) { const b = spot.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2, o = dlg.getBoundingClientRect(); dlg.animate([{ clipPath: `circle(0px at ${x - o.x}px ${y - o.y}px)` }, { clipPath: `circle(${Math.hypot(innerWidth, innerHeight)}px at ${x - o.x}px ${y - o.y}px)` }], { duration: 650, easing: 'cubic-bezier(.7,0,.2,1)' }); }
  dlg.querySelector('.x').onclick = () => dlg.close();
}
dlg.addEventListener('close', () => { dlg.replaceChildren(); dlg.style.removeProperty('--deep'); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

// many: keep the dialog open and tick films off as they are added.
function search({ title, pick, spot, many, has = () => false, from = [], only }) {
  const fits = only ? releasedIn(only) : () => true;
  show(`<button class="x" aria-label="Close"></button><h2>${esc(title)}</h2><input class="find" type="search" placeholder="${only ? `Film released in ${only}` : 'Film title'}" aria-label="Film title" autocomplete="off" spellcheck="false" enterkeyhint="search"><p class="hint" role="status"></p><div class="hits"></div>`, spot);
  dlg.className = 'search'; dlg.style.removeProperty('--deep');
  const input = dlg.querySelector('input'), hits = dlg.querySelector('.hits'), hint = dlg.querySelector('.hint');
  const seen = [...new Map([...d.entries].sort((a, b) => b.date.localeCompare(a.date)).map(e => [art(e), e])).values()];
  let shown = [], ctl = null, clock = null, q = '';
  const paint = (list, extra = '') => {
    shown = list;
    hits.innerHTML = list.map((f, i) => `<button data-i="${i}" class="${has(f) ? 'chosen' : ''}" style="--i:${i}">${poster(f, '', true)}<b>${esc(f.title)}</b><small>${[f.year, f.by].filter(Boolean).map(esc).join(', ')}</small></button>`).join('') + extra;
    lazy(hits);
  };
  const byHand = () => `<button data-hand class="hand-add"><b>${esc(q)}</b><small>Not here? Add it yourself</small></button>`;
  const idle = () => { const l = (from.length || only ? from : seen).slice(0, 12); paint(l); hint.textContent = l.length ? (from.length ? 'From your diary' : 'Recently in your diary') : only ? `Search for any film released in ${only}.` : ''; };
  const near = () => { const w = q.toLowerCase(); return seen.filter(e => fits(e) && e.title.toLowerCase().includes(w)).slice(0, 6); };
  input.oninput = () => {
    q = input.value.trim(); clearTimeout(clock); ctl?.abort();
    if (!q) return idle();
    const mine = near(); paint(mine, byHand()); hint.textContent = 'Looking…';
    clock = setTimeout(async () => {
      const c = ctl = new AbortController();
      try {
        const found = await searchFilms(q, c.signal, only); if (c !== ctl || !dlg.open) return;
        const got = new Set(mine.map(art)); paint([...mine, ...found.filter(f => !got.has(art(f)))].slice(0, 15), byHand());
        hint.textContent = found.length || mine.length ? '' : only ? `Nothing by that name from ${only}.` : 'Nothing by that name.';
      } catch (e) { if (c === ctl && e.name !== 'AbortError') hint.textContent = 'Film search isn’t answering. Add it yourself, or try again in a minute.'; }
    }, 320);
  };
  hits.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const f = b.hasAttribute('data-hand') ? { title: q, year: only ? +only : null, poster: null, hand: true } : shown[b.dataset.i];
    if (!many) return pick(f, b);
    if (f.hand) { const y = q.match(/^(.*?)[\s(]+(\d{4})\)?$/); if (y) { f.title = y[1]; f.year = +y[2]; } }
    b.classList.toggle('chosen', pick(f, b)); burst0(b);
  };
  idle(); input.focus();
}
const burst0 = b => b.animate?.([{ scale: .9 }, { scale: 1 }], { duration: calm.matches ? 1 : 350, easing: 'cubic-bezier(.3,1.8,.5,1)' });
const remember = f => { if (f.facts) d.facts[art(f)] = f.facts; };

/* ---------- dialogs: one viewing ---------- */
const still = (from, to, fn) => {
  const a = from?.querySelector?.('.poster');
  if (!a || !document.startViewTransition || calm.matches || document.hidden) return fn();
  a.style.viewTransitionName = 'still'; document.documentElement.dataset.pull = 'still';
  const t = document.startViewTransition(() => { a.style.viewTransitionName = ''; fn(); const b = to(); if (b) b.style.viewTransitionName = 'still'; });
  t.ready.catch(() => {}); t.finished.catch(() => {}).then(() => { delete document.documentElement.dataset.pull; const b = to(); if (b) b.style.viewTransitionName = ''; });
};
const editor = (f, was, spot) => still(spot, () => dlg.querySelector('.stagecard .poster'), () => leaf(f, was));
function leaf(f, was, spot) {
  const e = was || { title: f.title, year: f.year, poster: f.poster || null, date: today(), rating: null, like: false, rewatch: d.entries.some(x => art(x) === art(f)), at: '', place: '', note: '' };
  let rating = e.rating || 0, like = e.like, again = e.rewatch, at = e.at || '';
  const places = [...new Set(d.entries.map(x => x.place).filter(Boolean))], info = f.facts || d.facts[art(e)];
  show(`<button class="x" aria-label="Close"></button><div class="leaf"><div class="stagecard">${card({ ...e, rating: null }, { line: esc([e.year, ...(info?.l || []).slice(0, 2)].filter(Boolean).join(', ')) || ' ' })}</div>
    <form method="dialog"><h2>${esc(e.title)}</h2>
      <div class="rate"><div class="dots" aria-hidden="true"><span>★★★★★</span><span class="on">★★★★★</span></div><input type="range" min="0" max="10" value="${rating * 2}" aria-label="Rating in half stars"><output></output></div>
      <div class="row"><button type="button" class="tog" data-like aria-pressed="${!!like}">♥ Loved it</button><button type="button" class="tog" data-again aria-pressed="${!!again}">Seen before</button></div>
      <div class="row"><label>Watched on<input type="date" name="date" value="${e.date}" max="${today()}" required></label>${f.hand ? '<label>Released<input type="number" name="year" min="1880" max="2100" placeholder="Year" inputmode="numeric"></label>' : ''}</div>
      <fieldset><legend>Where</legend><div class="row"><button type="button" class="tog" data-at="home" aria-pressed="${at === 'home'}">At home</button><button type="button" class="tog" data-at="cinema" aria-pressed="${at === 'cinema'}">At the cinema</button><input name="place" list="places" placeholder="Which cinema?" aria-label="Which cinema" value="${esc(e.place || '')}" maxlength="80" ${at === 'cinema' ? '' : 'hidden'}><datalist id="places">${places.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div></fieldset>
      <label class="note">Note to self<textarea name="note" rows="4" maxlength="4000" placeholder="Who you were with, the scene that stayed, how you felt after.">${esc(e.note || '')}</textarea></label>
      <div class="row last"><button class="pill big" type="submit">${was ? 'Save changes' : 'Log it'}</button>${was ? '<button type="button" class="link" data-del>Remove</button>' : ''}</div>
    </form></div>`, spot);
  dlg.className = 'edit'; const h = hueOf(e); dlg.style.setProperty('--deep', h.deep); dlg.style.setProperty('--pop', h.pop);
  tint(e).then(h => { if (!dlg.open || dlg.className !== 'edit') return; dlg.style.setProperty('--deep', h.deep); dlg.style.setProperty('--pop', h.pop); paintCards(dlg, [e]); });
  const form = dlg.querySelector('form'), rate = dlg.querySelector('.rate'), dots = rate.querySelector('.dots'), range = rate.querySelector('input');
  const setRate = v => { rating = v; range.value = v * 2; dots.lastChild.style.width = v * 20 + '%'; rate.querySelector('output').textContent = v ? `${v} star${v === 1 ? '' : 's'}` : 'Not rated'; };
  setRate(rating);
  range.oninput = () => setRate(range.value / 2);
  const point = ev => { const b = dots.getBoundingClientRect(); return Math.max(0, Math.min(10, Math.ceil((ev.clientX - b.x) / b.width * 10))) / 2; };
  dots.onpointerdown = ev => { dots.setPointerCapture(ev.pointerId); const v = point(ev), clear = v === rating; setRate(clear ? 0 : v); dots.onpointermove = m => setRate(point(m)); dots.onpointerup = dots.onpointercancel = () => { dots.onpointermove = null; }; };
  const press = (b, on) => { b.setAttribute('aria-pressed', on); burst0(b); };
  form.onclick = ev => {
    const b = ev.target.closest('button[type=button]'); if (!b) return;
    if ('like' in b.dataset) press(b, like = !like);
    if ('again' in b.dataset) press(b, again = !again);
    if (b.dataset.at) { at = at === b.dataset.at ? '' : b.dataset.at; form.querySelectorAll('[data-at]').forEach(o => o.setAttribute('aria-pressed', o.dataset.at === at)); burst0(b); form.place.hidden = at !== 'cinema'; if (at === 'cinema') form.place.focus(); }
    if ('del' in b.dataset) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Remove it? Press again'; return; } drop(d, was); store(); dlg.close(); refresh(); toast(`${e.title} is out of your diary.`); }
  };
  form.onsubmit = ev => {
    ev.preventDefault(); if (!form.reportValidity()) return;
    remember(f);
    const next = { ...e, year: f.hand ? +form.year.value || null : e.year, date: form.date.value, rating: rating || null, like, rewatch: again, at, place: at === 'cinema' ? form.place.value.trim() : '', note: form.note.value.trim() };
    put(d, next, was); year = next.date.slice(0, 4); dlg.close();
    if (!was) { tab = 'diary'; openList = null; }
    const won = award(d, today()); store(); was ? refresh() : draw(); if (!was) { shutter(); hooks.look(d, [next]); if (!won.length) toast(`${next.title} is in your diary.`); }
    party(won);
  };
}

const shutter = () => { if (!calm.matches) document.body.append(Object.assign(document.createElement('div'), { className: 'shutter', onanimationend() { this.remove(); } })); };

/* ---------- playlists ---------- */
const all = () => d.entries.length ? compute(d.entries) : null;
function lists() {
  const s = all(), auto = s ? autoLists(s) : []; if (!openList) light(null);
  if (openList) { const l = d.lists.find(x => x.id === openList) || auto.find(x => x.id === openList); if (l) return listPage(l); openList = null; }
  // Many lists share a favourite, so each reel is led by the best film no other reel has used.
  const led = new Set(), lead = l => { const e = l.films.find(f => f.poster && !led.has(art(f))) || l.films[0]; if (e) led.add(art(e)); return e; };
  const shelf = (title, items, first = '') => {
    items.forEach(l => { l.lead = lead(l); }); if (!items.length && !first) return; const el = html(`<section class="shelf"><h2>${title}</h2><div class="mixes">${first}${items.map((l, i) => mix(l, i)).join('')}</div></section>`); items.forEach((l, i) => { const b = el.querySelector(`[data-l="${CSS.escape(l.id)}"]`), e = l.lead; b.onclick = () => go('lists', l.id); if (e) tint(e).then(h => { b.style.setProperty('--deep', h.deep); b.style.setProperty('--pop', h.pop); }); }); return el; };
  shelf('Mine', d.lists, `<button class="mix new${d.lists.length ? '' : ' alone'}" data-new><b>New playlist</b><span>Name it, then fill it with any film.</span></button>`).querySelector('[data-new]').onclick = () => {
    const l = { id: 'l' + Date.now().toString(36), name: '', films: [] }; d.lists.unshift(l); go('lists', l.id);
  };
  shelf('What I loved', auto.filter(l => l.kind === 'love'));
  shelf('By language', auto.filter(l => l.kind === 'lang'));
  shelf('By genre', auto.filter(l => l.kind === 'genre'));
  if (!auto.length) html('<p class="quietly">Log a few films and playlists by language, genre and what you loved will appear here on their own.</p>');
}
const mix = (l, i) => { const reel = l.lead ? [l.lead, ...l.films.filter(f => f !== l.lead)] : [], h = l.lead ? hueOf(l.lead) : { deep: '#2a313b', pop: '#fff' }; return `<button class="mix" data-l="${esc(l.id)}" style="--deep:${h.deep};--pop:${h.pop};--i:${Math.min(i, 12)}"><b>${esc(l.name || 'Untitled')}</b><span>${films(l.films.length)}</span><span class="wheel">${Array.from({ length: 5 }, (_, k) => reel.length ? `<span style="--k:${k}">${poster(reel[k % reel.length], '', true)}</span>` : `<span style="--k:${k}"></span>`).join('')}</span></button>`; };

function listPage(l) {
  const own = d.lists.includes(l), h = l.films[0] ? hueOf(l.films[0]) : { deep: '#2a313b' };
  const el = html(`<div class="listpage" style="--deep:${h.deep}"><header><button class="goback">All playlists</button>${own ? `<input id="lname" value="${esc(l.name)}" placeholder="Name this playlist" aria-label="Playlist name" maxlength="60">` : `<h2>${esc(l.name)}</h2>`}<p>${films(l.films.length)}${own ? '' : ', highest rated first'}.</p>
    <div class="row">${own ? '<button class="pill" data-add>Add films</button>' : '<button class="pill" data-copy>Make it mine</button>'}${l.films.length ? '<button class="pill hollow" data-save>Save as image</button>' : ''}${own ? '<button class="link" data-kill>Delete</button>' : ''}</div></header><ol class="ranks"></ol></div>`);
  light(l.films[0]);
  ranks(el.querySelector('ol'), l.films, own && (next => { l.films = next; settle(); refresh(); }));
  const settle = () => { const won = award(d, today()); store(); party(won); };
  el.querySelector('.goback').onclick = () => { if (own && !l.films.length && !l.name) d.lists = d.lists.filter(x => x !== l); store(); go('lists'); };
  if (own) {
    $('#lname').onchange = e => { l.name = e.target.value.trim(); store(); };
    $('#lname').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
    el.querySelector('[data-add]').onclick = e => { search({ title: `Add to ${l.name || 'this playlist'}`, spot: e.currentTarget, many: true, has: f => l.films.some(x => art(x) === art(f)), pick: f => { const i = l.films.findIndex(x => art(x) === art(f)); remember(f); i >= 0 ? l.films.splice(i, 1) : l.films.push({ title: f.title, year: f.year, poster: f.poster }); store(); return i < 0; } }); dlg.addEventListener('close', () => { dress(d); settle(); refresh(); hooks.look(d, l.films); }, { once: true }); };
    el.querySelector('[data-kill]').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete it? Press again'; return; } d.lists = d.lists.filter(x => x !== l); store(); go('lists'); };
  } else el.querySelector('[data-copy]').onclick = () => { const c = { id: 'l' + Date.now().toString(36), name: l.name, films: l.films.map(({ title, year, poster }) => ({ title, year, poster })) }; d.lists.unshift(c); settle(); go('lists', c.id); toast('Yours now. Reorder it, rename it, add to it.'); };
  const s = el.querySelector('[data-save]'); if (s) s.onclick = () => hooks.save(s, () => tenImage({ name: l.name || 'My playlist', sub: `${d.name}’s playlist, ${films(l.films.length)}`, top: l.films.slice(0, 10) }), `${l.name || 'playlist'}`);
}

/* ---------- top ten ---------- */
function top(ys) {
  html(yearPick(ys) || '<i hidden></i>');
  const s = yearStats(), fresh = releasedIn(year), mine = d.tops[year]?.some(fresh), list = topOf(d, s, year);
  const set = next => { d.tops[year] = next.map(({ title, year, poster }) => ({ title, year, poster })); dress(d); const won = award(d, today()); store(); refresh(); party(won); };
  const first = list[0], h = first ? hueOf(first) : { deep: '#2a313b' };
  const el = html(`<div class="topten" style="--deep:${h.deep}"><div class="lead">${first ? `<div class="stagecard">${card(first, { rank: 1 })}</div>` : ''}</div><div><h2>${words(`My top ${list.length || 10} of ${year}`)}</h2><p>${mine ? `Films released in ${year}, in the order you chose.` : list.length ? `Films released in ${year}, ranked by your ratings. Drag one to change the order.` : `Only films released in ${year} go here. Rate one in your diary, or add it yourself.`}</p><ol class="ranks"></ol>
    <div class="row">${list.length < 10 ? '<button class="pill" data-add>Add a film</button>' : ''}${list.length ? '<button class="pill hollow" data-save>Save as image</button>' : ''}${mine ? '<button class="link" data-reset>Go back to my ratings</button>' : ''}</div></div></div>`);
  light(first); if (first) paintCards(el, [first]);
  ranks(el.querySelector('ol'), list, set);
  const add = el.querySelector('[data-add]'), have = new Set(list.map(art));
  if (add) add.onclick = () => search({ title: `Add to your ${year} top 10`, spot: add, only: year, from: s ? s.every.filter(e => fresh(e) && !have.has(art(e))) : [], pick: f => { if (have.has(art(f))) return toast('That one is already in.'); remember(f); dlg.close(); set([...list, f]); hooks.look(d, [f]); } });
  const r = el.querySelector('[data-reset]'); if (r) r.onclick = () => { delete d.tops[year]; store(); refresh(); };
  const sv = el.querySelector('[data-save]'); if (sv) sv.onclick = () => hooks.save(sv, () => tenImage({ name: d.name, full: year, span: ` of ${year}`, top: list }), `${year}-top-${list.length}`);
}

// A ranked list. With a change handler, rows can be dragged, moved with arrow keys and removed.
function ranks(ol, list, change) {
  const seen = new Map(); d.entries.forEach(e => { if (e.rating) seen.set(art(e), e.rating); });
  ol.innerHTML = list.map((e, i) => `<li style="--i:${Math.min(i, 14)}"><b>${i + 1}</b>${poster(e, '', true)}<span><strong>${esc(e.title)}</strong><small>${[e.year, stars(e.rating || seen.get(art(e)))].filter(Boolean).join('  ')}</small></span>${change ? `<button class="off" data-off="${i}" aria-label="Remove ${esc(e.title)}"></button><button class="grip" data-grip="${i}" aria-label="Move ${esc(e.title)}. Use the up and down arrow keys."></button>` : ''}</li>`).join('');
  if (!change) return;
  const move = (a, b) => { const n = [...list]; n.splice(b, 0, n.splice(a, 1)[0]); return n; };
  ol.onclick = e => { const b = e.target.closest('[data-off]'); if (b) change(list.filter((_, i) => i !== +b.dataset.off)); };
  ol.onkeydown = e => { const b = e.target.closest('[data-grip]'), to = b && +b.dataset.grip + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] || 0); if (!b || to === +b.dataset.grip || to < 0 || to >= list.length) return; e.preventDefault(); change(move(+b.dataset.grip, to)); page.querySelector(`[data-grip="${to}"]`)?.focus(); };
  ol.onpointerdown = e => {
    const b = e.target.closest('[data-grip]'); if (!b) return; e.preventDefault(); b.setPointerCapture(e.pointerId);
    const from = +b.dataset.grip, rows = [...ol.children], step = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : 1, y0 = e.clientY + page.scrollTop; let to = from, py = e.clientY, run = true;
    ol.classList.add('sorting'); rows[from].classList.add('lift');
    const lay = () => { const dy = py + page.scrollTop - y0; to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / step))); rows.forEach((r, i) => { r.style.transform = i === from ? `translateY(${dy}px) scale(1.03)` : i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; }); };
    // Near an edge the page scrolls along.
    (function edge() { if (!run) return; const box = page.getBoundingClientRect(), v = py < box.y + 70 ? -9 : py > box.bottom - 130 ? 9 : 0; if (v) { page.scrollTop += v; lay(); } requestAnimationFrame(edge); })();
    b.onpointermove = m => { py = m.clientY; lay(); };
    b.onpointerup = b.onpointercancel = ev => { run = false; b.onpointermove = b.onpointerup = b.onpointercancel = null; ol.classList.remove('sorting'); if (ev.type === 'pointerup' && to !== from) return change(move(from, to)); rows.forEach(r => { r.style.transform = ''; r.classList.remove('lift'); }); };
  };
}

/* ---------- badges ---------- */
function badges() {
  light(null);
  const p = progress(d), got = p.filter(b => b.got || d.badges[b.id]), next = p.filter(b => !b.got && !d.badges[b.id] && b.at).sort((a, b) => b.at / b.goal - a.at / a.goal)[0];
  html(`<div class="count"><b class="fit">${got.length}</b><div><h2>of ${p.length} badges</h2>${next ? `<p>Closest: ${next.name}. ${next.at} of ${next.goal}.</p>` : ''}</div></div>`);
  const el = html(`<div class="seals">${p.map((b, i) => { const on = b.got || !!d.badges[b.id]; return `<button class="seal${on ? ' got' : ''}" data-b="${i}" style="--i:${i};--hue:${b.hue}"><span class="coin">${seal(b, on)}</span><b>${b.name}</b><small>${on ? b.how : b.goal > 1 ? `${b.how} ${b.at} of ${b.goal}` : b.how}</small></button>`; }).join('')}</div>`);
  el.onclick = e => { const b = e.target.closest('.seal'); if (!b) return; const x = p[b.dataset.b], on = b.classList.contains('got'); b.querySelector('.coin').animate([{ transform: 'rotateY(0)' }, { transform: `rotateY(${on ? 720 : 0}deg) rotate(${on ? 0 : 8}deg)` }, ...(on ? [] : [{ transform: 'rotate(-8deg)' }, { transform: 'none' }])], { duration: calm.matches ? 1 : on ? 1100 : 360, easing: 'cubic-bezier(.2,.8,.2,1)' }); if (on) { const r = b.getBoundingClientRect(); burst(r.x + r.width / 2, r.y + 60, $('#sparks')); toast(`${x.name}, earned ${d.badges[x.id] ? 'on ' + nice(d.badges[x.id], 1) : 'today'}.`); } };
}
// A new badge takes the whole screen for a moment. Many at once share one.
let queue = [];
export function party(won) {
  if (!won.length) return;
  queue.push(won.length > 2 ? won : null, ...(won.length > 2 ? [] : won.map(b => [b]))); queue = queue.filter(Boolean);
  if ($('#party').hidden) nextParty();
}
function nextParty() {
  const set = queue.shift(), el = $('#party'); if (!set) { el.hidden = true; return; }
  const one = set.length === 1 && set[0];
  el.innerHTML = `<div class="glow" style="--hue:${set[0].hue}"></div><div class="medals ${one ? 'one' : ''}">${set.map((b, i) => `<span style="--i:${i}">${seal(b, true)}</span>`).join('')}</div><h2>${words(one ? one.name : `${set.length} badges unlocked`)}</h2><p>${one ? one.how : 'They’re all waiting under Badges.'}</p><button class="pill big">${queue.length ? 'Next' : 'Nice'}</button>`;
  el.style.setProperty('--hue', set[0].hue); el.hidden = false; const b = el.querySelector('button'); b.onclick = nextParty; b.focus({ preventScroll: true });
  setTimeout(() => { if (!el.hidden) burst(innerWidth / 2, innerHeight * .36, el); }, 450);
}
$('#party').addEventListener('keydown', e => { if (e.key === 'Escape') nextParty(); });
export { award, today };
