import { compute, leaders, films, DAYS, MONTHS } from './stats.js';
import { makeGames } from './games.js';
import { $, esc, calm, INK, C, stars, nice, range, and, words, poster, fit, count, wait, say, dayName, burst, tint, hueOf, card, paintCards } from './ui.js';
import { topOf, crown } from './store.js';

export const played = score => Object.values(score || {}).reduce((a, g) => ({ right: a.right + g.right, of: a.of + g.of }), { right: 0, of: 0 });
export function numbers(s, score) {
  const q = played(score);
  return [[s.n, s.n === 1 ? 'film' : 'films'], s.avg && [s.avg.toFixed(1), 'avg stars'], q.of && [`${q.right}/${q.of}`, 'quiz score'], [s.rewatches, 'rewatched'], [s.likes, 'liked']].filter(Boolean).slice(0, 3);
}

/* ---------- mini games ---------- */
const rate = q => ({ right: q.options.indexOf(q.answer), choices: q.options.map(e => ({ film: e, label: e.title, after: stars(e.rating) })) });
const game = (title, n) => `<div class="in game"><h2>${words(title)}</h2><div class="pips up" aria-hidden="true">${'<i></i>'.repeat(n)}</div><div class="round"></div><button class="skip up" data-own data-act="skip">Skip</button></div>`;

async function quiz(el, d, id, api, rounds) {
  const box = el.querySelector('.round'), pips = el.querySelectorAll('.pips i'), here = () => el.isConnected && !el.dataset.gone;
  let right = 0;
  if (d.score) delete d.score[id];
  for (let r = 0; r < rounds.length; r++) {
    const q = rounds[r];
    box.className = 'round ' + (q.film ? 'ask' : 'n' + q.choices.length);
    box.innerHTML = (q.film ? `<div class="subject">${poster(q.film)}<b>${esc(q.film.title)}</b></div>` : '')
      + `<div class="opts">${q.choices.map((c, i) => `<button class="opt" data-own style="--i:${i};--from:${i < q.choices.length / 2 ? -1 : 1}">${c.film ? poster(c.film) : ''}<b>${esc(c.label)}</b>${c.film ? '<em aria-hidden="true"></em>' : ''}</button>`).join('')}</div>`;
    const opts = [...box.querySelectorAll('.opt')];
    const { i, at } = await new Promise(done => opts.forEach((b, i) => { b.onclick = e => done({ i, at: b.getBoundingClientRect(), e }); }));
    if (!here()) return;
    const ok = i === q.right; right += ok;
    opts.forEach((b, k) => { b.disabled = true; b.classList.add(k === q.right ? 'yes' : 'no'); if (k === i && !ok) b.classList.add('shake'); const em = b.querySelector('em'); if (em) em.textContent = q.choices[k].after; });
    pips[r].className = ok ? 'hit' : 'miss';
    if (q.reveal) box.querySelector('.subject b').textContent = q.reveal;
    say(`${ok ? 'Right' : 'No'}. ${q.reveal || `${q.choices[q.right].label}, ${stars(q.choices[q.right].film.rating)}`}`);
    if (ok) { const o = el.getBoundingClientRect(); burst(at.x + at.width / 2 - o.x, at.y + at.height / 2 - o.y, el); navigator.vibrate?.(18); }
    await wait(1700);
    if (!here()) return;
    if (r < rounds.length - 1) { box.classList.add('away'); await wait(320); if (!here()) return; }
  }
  (d.score ||= {})[id] = { right, of: rounds.length };
  api.next();
}

/* ---------- calendar ---------- */
function calendar(s, year) {
  const by = new Map(); s.list.forEach(e => by.set(e.date, (by.get(e.date) || 0) + 1));
  let out = '', n = 0;
  for (let t = Date.UTC(year, 0, 1); new Date(t).getUTCFullYear() === +year; t += 864e5, n++) {
    const k = new Date(t).toISOString().slice(0, 10), c = by.get(k) || 0, run = c && s.streak.len > 1 && k >= s.streak.from && k <= s.streak.to;
    out += `<i ${c ? `class="f${run ? ' run' : ''}" data-d="${k}"` : ''} style="--m:${+k.slice(5, 7)};--k:${+k.slice(8)};--n:${n};--c:${Math.min(c, 3)}"></i>`;
  }
  return `<div class="cal" data-own aria-hidden="true">${MONTHS.map((m, i) => `<small style="--m:${i + 1}">${m[0]}</small>`).join('')}${out}</div>`;
}
function scrub(el, s, api) {
  const cal = el.querySelector('.cal'), peek = el.querySelector('.peek'), dots = [...cal.querySelectorAll('.f')];
  let hot = null, spots = null;
  const by = new Map(); s.list.forEach(e => (by.get(e.date) || by.set(e.date, []).get(e.date)).push(e));
  const move = e => {
    // Layout boxes, not animated ones, so a dot is where it will settle.
    if (!spots || spots.w !== cal.clientWidth) { spots = dots.map(d => [d, d.offsetLeft + d.offsetWidth / 2, d.offsetTop + d.offsetHeight / 2]); spots.w = cal.clientWidth; }
    const o = cal.getBoundingClientRect(), x = e.clientX - o.x, y = e.clientY - o.y;
    let best = null, far = Infinity;
    for (const p of spots) { const q = (p[1] - x) ** 2 + (p[2] - y) ** 2; if (q < far) { far = q; best = p[0]; } }
    if (!best || best === hot) return;
    hot?.classList.remove('hot'); hot = best; hot.classList.add('hot');
    const all = by.get(hot.dataset.d), f = all[0];
    peek.innerHTML = `${poster(f)}<span><b>${esc(f.title)}</b>${nice(f.date)}${f.rating ? ' ' + stars(f.rating) : ''}${all.length > 1 ? ` and ${all.length - 1} more` : ''}</span>`;
    api.restart();
  };
  cal.onpointerdown = e => { cal.setPointerCapture(e.pointerId); move(e); };
  cal.onpointermove = move;
}

/* ---------- the story ---------- */
const chart = (vals, labels) => {
  const top = leaders(vals), max = Math.max(...vals);
  return `<div class="chart">${vals.map((v, i) => `<div class="col${top.includes(i) ? ' max' : ''}" style="--i:${i}"><b>${v || ''}</b><div class="bar" style="--v:${v / max}"></div><small>${labels[i]}</small></div>`).join('')}</div>`;
};

export function build(d) {
  const s = d.stats, out = [], add = (bg, say, html, o = {}) => out.push({ bg, fg: bg === C.ink ? '#fff' : INK, say, html, ms: 6500, ...o });
  d.top = topOf(d, s, d.full);
  const name = d.name, G = makeGames(s, !!d.full), reel = s.list.slice(0, 14);

  const fan = s.list.filter(e => e.poster || d.full).slice(0, 7), mid = (fan.length - 1) / 2;
  const sub = d.full ? `Your ${d.full} in film.` : `Your last ${films(s.n)}, ${range(s)}.`;
  add(C.orange, `${name}, that's a wrap. ${sub}`,
    `<div class="in"><h2>${words(name + ", that's a wrap.")}</h2><p class="up">${esc(sub)}</p><div class="fan">${fan.map((e, i) => `<div class="f" style="--i:${i};--r:${(i - mid) * 11}deg">${poster(e)}</div>`).join('')}</div></div>`,
    { move: (el, x) => el.querySelector('.fan').style.setProperty('--px', x * -40 + 'px') });

  const rel = d.full ? s.list.filter(e => e.year === +d.full).length : 0, pace = paceOf(s, d.full);
  const extra = [s.rewatches && `${s.rewatches} rewatch${s.rewatches > 1 ? 'es' : ''}`, s.likes && `${s.likes} liked`].filter(Boolean);
  const copy = reel.length < 6 ? Array(Math.ceil(6 / reel.length)).fill(reel).flat() : reel;
  const strip = copy.map(e => poster(e)).join(''), wall = s.n >= 24;
  const cols = Array.from({ length: 5 }, (_, c) => { const p = s.list.filter((_, i) => i % 5 === c).slice(0, 5).map(e => poster(e)).join(''); return `<div style="--c:${c}">${p}${p}</div>`; }).join('');
  const told = [d.full ? `That's ${pace}.` : `Logged ${range(s)}.`, extra.length && `${and(extra)}.`, rel && `${rel} ${rel > 1 ? 'were' : 'was'} new in ${d.full}.`].filter(Boolean);
  add(C.green, `You watched ${films(s.n)}. ${told.join(' ')}`,
    `${wall ? `<div class="wall"><div class="tilt">${cols}</div></div>` : ''}<div class="in tally"><p class="up">${esc(name)}, you watched</p><b class="fit stretch">${s.n}</b><h2 class="unit">${words(s.n > 1 ? 'films' : 'film')}</h2>${told.map(t => `<p class="up">${esc(t)}</p>`).join('')}</div>${wall ? '' : `<div class="reel" style="--n:${copy.length}">${strip}${strip}</div>`}`,
    { show: el => { const n = el.querySelector('.fit'), wide = wall && el.clientWidth > el.clientHeight; fit(n, el.clientWidth * (wide ? .42 : .88) - 10, el.clientHeight * (wall && !wide ? .3 : .4), String(s.n)); count(n, 0, s.n, 1400); } });

  const one = s.list.at(-1), end = s.list[0];
  if (d.full && one.title !== end.title) {
    const over = +d.full < new Date().getFullYear(), h = `It started with ${one.title}.`;
    add(C.blue, `${h} ${over ? 'It ended with' : 'Most recently,'} ${end.title}.`,
      () => `<div class="in pairup"><h2>${words(`How your ${d.full} ${over ? 'began and ended' : 'began, and where it is now'}.`)}</h2><div class="two">${card(one, { rank: 'First', line: nice(one.date), style: '--i:0' })}${card(end, { rank: over ? 'Last' : 'Latest', line: nice(end.date), style: '--i:1' })}</div></div>`,
      { ms: 8000, show: el => paintCards(el, [one, end]), move: tiltAll });
  }
  if (d.full) {
    const h = `Movies on ${s.activeDays} day${s.activeDays > 1 ? 's' : ''}.`, k = s.streak;
    const line = k.len > 1 ? `Longest streak: ${k.len} days in a row, ${nice(k.from)} to ${nice(k.to)}.` : 'Never two days in a row. You like to let them settle.';
    add(C.white, `${h} ${line}`, `<div class="in"><h2>${words(h)}</h2><div class="peek up">${esc(line)}</div>${calendar(s, d.full)}<p class="hint up">Slide across your year.</p></div>`,
      { ms: 12000, show: (el, api) => scrub(el, s, api) });
  }
  if (!d.full && s.n >= 3) {
    const t = leaders(s.days), h = t.length === 1 ? `${DAYS[t[0]]} is your movie night.` : t.length === 2 ? `${DAYS[t[0]]} and ${DAYS[t[1]]} are movie nights.` : s.days.every(Boolean) ? 'Any night is movie night.' : 'No single movie night.';
    const order = [1, 2, 3, 4, 5, 6, 0];
    add(C.white, h, `<div class="in"><h2>${words(h)}</h2>${chart(order.map(i => s.days[i]), order.map(i => DAYS[i].slice(0, 3)))}</div>`);
  }
  // Colours alternate so every iris has something to open onto.
  if (d.full && s.binge) {
    const b = s.binge, n = b.films.length, h = `Remember ${when({ date: b.date })}?`, line = `${n} films in one day. ${n > 3 ? 'Did you eat?' : n > 2 ? 'The sofa remembers.' : 'A proper double bill.'}`;
    const show = [...b.films].reverse().slice(0, 5);
    add(C.orange, `${h} ${line}`, () => `<div class="in binge"><h2>${words(h)}</h2><p class="up">${line}</p><div class="spill">${show.map((e, i) => card(e, { rank: i + 1, style: `--i:${i};--r:${(i - (show.length - 1) / 2) * 7}deg;--y:${Math.abs(i - (show.length - 1) / 2) * 5}%` })).join('')}</div></div>`, { ms: 8000, show: el => paintCards(el, show) });
  }
  if (d.full && s.months.filter(Boolean).length > 2) {
    const t = leaders(s.months), h = t.length === 1 ? `${MONTHS[t[0]]} was your biggest month.` : t.length === 2 ? `${and(t.map(i => MONTHS[i]))} tied for the top.` : `${t.length} months tied for the top.`;
    const w = leaders(s.days), line = `Your favourite from each month.${w.length === 1 ? ` ${DAYS[w[0]]} was your movie night.` : ''}`;
    add(C.green, `${h} ${line}`, `<div class="in"><h2>${words(h)}</h2><p class="up">${line}</p><div class="twelve">${s.monthBest.map((e, m) => `<button class="tile${t.includes(m) ? ' max' : ''}" data-own style="--i:${m}" ${e ? '' : 'disabled'} aria-label="${MONTHS[m]}: ${films(s.months[m])}${e ? ', best was ' + esc(e.title) : ''}"><span class="flip"><span class="face">${e ? poster(e) : ''}</span><span class="face back"><b>${s.months[m]}</b></span></span><small>${MONTHS[m].slice(0, 3)}</small></button>`).join('')}</div></div>`,
      { ms: 9000, show: (el, api) => el.querySelectorAll('.tile').forEach(b => { b.onclick = () => { b.classList.toggle('turn'); api.restart(); }; }) });
  }

  if (G.when.length === 3) add(C.ink, 'Mini game. When did you watch it?', game('When did you watch it?', 3), { ms: 0, game: true, show: (el, api) =>
    quiz(el, d, 'when', api, G.when.map(q => ({ film: q.film, right: q.options.indexOf(q.answer), reveal: `${nice(q.film.date)}, a ${dayName(q.film.date)}`, choices: q.options.map(m => ({ label: MONTHS[m] })) }))) });
  if (d.full && s.age != null && s.n >= 5) {
    const dec = s.decade, h = `Your film age is ${s.age}.`, line = `Half of what you watched came out in ${+s.last.slice(0, 4) - s.age} or earlier. You spent most time in the ${dec.start}s, with ${films(dec.films.length)}.`;
    const strip = dec.films.slice(0, 7);
    add(C.orange, `${h} ${line}`, `<div class="in tally age"><p class="up">Your film age is</p><b class="fit stretch">${s.age}</b><p class="up">${line}</p></div><div class="proof${strip.length < 5 ? ' few' : ''}">${strip.map((e, i) => poster(e, `--i:${i}`)).join('')}</div>`,
      { ms: 8000, show: el => { const n = el.querySelector('.fit'); fit(n, el.clientWidth * .8, el.clientHeight * .32, String(s.age)); count(n, 0, s.age, 1500); } });
  }
  // Languages and genres come from looking each film up, so they wait until most films are known.
  if (s.known >= 5 && s.known / s.unique >= .6 && s.langs.length > 1) {
    const L = s.langs.slice(0, 6), max = L[0][1].length, tie = L[1][1].length === max, h = `You heard ${s.langs.length} languages.`;
    const line = tie ? `${L[0][0]} and ${L[1][0]} shared the lead.` : `${L[0][0]} led, in ${films(max)}.`;
    add(C.green, `${h} ${line}`, `<div class="in tongues"><h2>${words(h)}</h2><p class="up">${line}</p><div class="talk">${L.map(([n, f], i) => `<div style="--i:${i};--v:${(f.length / max).toFixed(3)}"><span>${esc(n)}</span><b>${f.length}</b></div>`).join('')}</div></div>`, { ms: 8000 });
  }
  if (s.known >= 5 && s.known / s.unique >= .6 && s.genres.length) {
    const [g, f] = s.genres[0], best = [...f].sort((a, b) => !!b.poster - !!a.poster).slice(0, 7), two = s.genres[1]?.[1].length === f.length;
    const line = `${f.length} of your ${s.unique} films.${two ? ` ${s.genres[1][0]} matched it exactly.` : s.genres[1] ? ` ${s.genres[1][0]} came next with ${s.genres[1][1].length}.` : ''}`;
    add(C.orange, `Your genre was ${g}. ${line}`, `<div class="in"><p class="up">Your genre was</p><b class="fit stretch">${esc(g)}</b><p class="up">${line}</p></div><div class="proof${best.length < 5 ? ' few' : ''}">${best.map((e, i) => poster(e, `--i:${i}`)).join('')}</div>`,
      { ms: 8000, show: el => { const n = el.querySelector('.fit'); fit(n, el.clientWidth - 2 * Math.max(el.clientWidth * .06, 22), el.clientHeight * .3); } });
  }
  if (G.face.length) add(C.blue, 'Mini game. Which did you rate higher?', game('Which did you rate higher?', G.face.length), { ms: 0, game: true, show: (el, api) => quiz(el, d, 'face', api, G.face.map(rate)) });
  if (!d.full && s.oldest && s.newest.year - s.oldest.year >= 3) {
    const a = s.oldest, b = s.newest, w = b.year - a.year, ys = [...new Set(s.list.filter(e => e.year).map(e => e.year))];
    const h = `${w} years of cinema.`;
    add(C.orange, `${h} From ${a.title}, ${a.year}, to ${b.title}, ${b.year}.`,
      `<div class="in"><h2>${words(h)}</h2><div class="span"><figure>${poster(a)}<figcaption>${esc(a.title)}</figcaption><b data-y>${a.year}</b></figure><figure>${poster(b)}<figcaption>${esc(b.title)}</figcaption><b>${b.year}</b></figure></div><div class="line${ys.length > 15 ? ' many' : ''}">${ys.map(y => `<i style="--x:${((y - a.year) / w).toFixed(3)}"></i>`).join('')}</div></div>`,
      { show: el => count(el.querySelector('[data-y]'), b.year, a.year, 1800) });
  }
  if (d.full && s.gap?.days >= 7) {
    const g = s.gap, h = `Then you vanished for ${g.days} days.`;
    add(C.ink, `${h} ${g.film.title} brought you back on ${nice(g.film.date)}.`,
      () => `<div class="in gone"><h2>${words(h)}</h2><p class="up">Nothing after ${esc(g.before.title)} on ${nice(g.from)}.</p><div class="hush" aria-hidden="true">${Array.from({ length: Math.min(g.days, 60) }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div><div class="comeback">${card(g.film)}<p><b>${esc(g.film.title)}</b> brought you back on ${when(g.film)}.</p></div></div>`,
      { ms: 9000, show: el => paintCards(el, [g.film]) });
  }
  if (d.full && s.worst && s.worst.title !== d.top[0]?.title) {
    const e = s.worst, h = 'They can’t all be winners.';
    add(C.orange, `${h} ${e.title}, ${stars(e.rating)}.`, () => `<div class="in flop"><h2>${words(h)}</h2><div class="nail">${card(e)}</div><p class="up">${esc(e.title)} got ${stars(e.rating)} from you on ${when(e)}. We don’t have to talk about it.</p></div>`, { ms: 8000, show: el => paintCards(el, [e]) });
  }
  if (s.cinema.length >= 2) {
    const c = s.cinema, spots = new Map(); c.forEach(e => e.place && spots.set(e.place, (spots.get(e.place) || 0) + 1));
    const [pl, n] = [...spots].sort((a, b) => b[1] - a[1])[0] || [], h = `${c.length} trips to the cinema.`, line = n > 1 ? `${n} of them to ${pl}.` : 'Lights down, phone away.', st = c.slice(0, 6);
    add(C.blue, `${h} ${line}`, () => `<div class="in trips"><h2>${words(h)}</h2><p class="up">${esc(line)}</p><div class="stubs">${st.map((e, i) => `<div class="stub2" style="--i:${i};--r:${[-4, 3, -2, 5, -5, 2][i]}deg">${poster(e)}<span><b>${esc(e.title)}</b><small>${esc(e.place || 'Cinema')}</small><small>${when(e)}</small></span></div>`).join('')}</div></div>`, { ms: 9000 });
  }
  if (s.notes.length) {
    const e = [...s.notes].sort((a, b) => Math.min(b.note.length, 180) - Math.min(a.note.length, 180))[0], q = e.note.length > 190 ? e.note.slice(0, 190).replace(/\s+\S*$/, '') + '…' : e.note;
    add(C.ink, `On ${nice(e.date)} you wrote about ${e.title}: ${q}`, () => `<div class="in quote"><p class="up">On ${when(e)} you wrote</p><blockquote>${words(q)}</blockquote><div class="by up">${poster(e)}<b>${esc(e.title)}</b></div></div>`,
      { ms: 10000, light: true, show: (el, api) => tint(e).then(h => { if (!el.isConnected) return; el.style.setProperty('--bg', h.deep); api.paint(h.deep); }) });
  }
  if (G.top) add(C.white, 'Mini game. Which one did you rate highest?', game('Which one did you rate highest?', 1), { ms: 0, game: true, show: (el, api) => quiz(el, d, 'top', api, [rate(G.top)]) });
  if (!d.full && s.rated >= 3) {
    const h = `You average ${s.avg.toFixed(1)} stars.`, max = Math.max(...s.stars), fav = leaders(s.stars);
    const small = s.rated <= 40, lab = s.stars.map((_, i) => i % 2 ? (i + 1) / 2 : (i / 2 || '') + '½');
    let k = 0;
    const cols = s.stars.map((v, i) => `<div class="col"><div class="stack">${s.list.filter(e => e.rating && Math.round(e.rating * 2) - 1 === i).map(e => poster(e, `--i:${k++};--h:min(${(48 / max).toFixed(2)}cqh,12.5cqw)`)).join('')}</div><small>${lab[i]}</small></div>`).join('');
    const line = fav.length === 1 ? `${stars((fav[0] + 1) / 2)} came out most, ${max === 1 ? 'once' : max === 2 ? 'twice' : max + ' times'}.` : `Across ${s.rated} rated films.`;
    add(C.blue, `${h} ${line}`, `<div class="in"><h2>${words(h)}</h2><p class="up">${line}</p>${small ? `<div class="chart stars">${cols}</div>` : chart(s.stars, lab)}</div>`);
  }
  if (d.top.length >= 3) {
    const fresh = d.full ? s.ranked.filter(e => e.year === +d.full).slice(0, 10) : [];
    add(C.ink, `Your top ${d.top.length}${d.full ? ' of ' + d.full : ''}, counting down.`,
      () => `<b class="ghost" aria-hidden="true"></b><div class="in ten"><h2></h2>${fresh.length >= 3 ? `<div class="seg up"><button data-own data-set="all" aria-pressed="true">Everything I watched</button><button data-own data-set="new" aria-pressed="false">${d.full} releases</button></div>` : ''}<div class="flow" data-own></div><p class="why"></p></div>`,
      { ms: d.top.length * 1300 + 5000, light: true, show: (el, api) => countdown(el, d, { all: d.top, new: fresh }, api) });
    add(C.ink, () => `Your favourite${d.full ? ' film of ' + d.full : ''}: ${d.top[0].title}.`, '<div class="in fav"></div>',
      { ms: 11000, light: true, show: (el, api) => favourite(el, d, api), move: tiltAll });
    add(C.white, () => `Your top ${d.top.length}: ${d.top.map(e => e.title).join(', ')}`,
      () => `<div class="in board"><h2>${words(d.full ? `${name}'s ${d.full}.` : `${name}'s top ${d.top.length}.`)}</h2><div class="spread"><div class="mosaic">${poster(d.top[0], '--i:0')}<div class="rest">${d.top.slice(1).map((e, i) => poster(e, `--i:${i + 1}`)).join('')}</div></div><ol>${d.top.map((e, i) => `<li style="--i:${i}"><b>${i + 1}</b><span>${esc(e.title)}</span></li>`).join('')}</ol></div><div class="acts up"><button data-own data-act="ten">Save my top ${d.top.length}</button></div></div>`,
      { ms: 12000 });
  }
  const t = s.type, proof = t.films.slice(0, 6);
  add(C.green, `You are ${t.name}. ${t.why}`,
    `<div class="in"><p class="up">You are</p>${t.name.split(' ').length > 2 ? `<b class="fit stretch">${esc(t.name.split(' ').slice(0, 2).join(' '))}</b><b class="fit stretch">${esc(t.name.split(' ').slice(2).join(' '))}</b>` : `<b class="fit stretch">${esc(t.name)}</b>`}<p class="up">${esc(t.why)}</p></div><div class="proof${proof.length < 5 ? ' few' : ''}">${proof.map((e, i) => poster(e, `--i:${i}`)).join('')}</div>`,
    { show: el => el.querySelectorAll('.fit').forEach((f, i, all) => fit(f, el.clientWidth - 2 * Math.max(el.clientWidth * .06, 22), el.clientHeight * (all.length > 1 ? .16 : .24))) });

  const trio = () => (d.top.length >= 3 ? d.top : s.list).slice(0, 3);
  add(C.orange, `${name}. ${films(s.n)}. ${t.name}.`,
    () => `<div class="in end"><div class="ticket"><h3>${esc(name)}</h3><p>${esc(d.full ? `${d.full}, wrapped` : range(s))}</p><div class="trio">${trio().map(e => poster(e)).join('')}</div><div class="tear"></div><div class="nums">${numbers(s, d.score).map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div><p><b>${esc(t.name)}</b></p></div>
    <div class="acts up"><button data-own data-act="save">Save ticket</button><button data-own data-act="again">Replay</button><button data-own data-act="home">${d.full ? 'Another year' : 'Get the full year'}</button></div></div>`,
    { ms: 0, show: el => { const k = el.querySelector('.ticket'); k.style.setProperty('--cut', k.querySelector('.tear').offsetTop + 'px'); },
      move: (el, x, y) => { const k = el.querySelector('.ticket').style; k.setProperty('--ry', x * 22 + 'deg'); k.setProperty('--rx', y * -16 + 'deg'); k.setProperty('--sx', x * 100 + 50 + '%'); k.setProperty('--sy', y * 100 + 50 + '%'); } });
  return out;
}

/* ---------- your films ---------- */
export function paceOf(s, year) {
  const from = Date.UTC(year, 0, 1), days = +year < new Date().getFullYear() ? (Date.UTC(+year + 1, 0, 1) - from) / 864e5 : (Date.parse(s.last) - from) / 864e5 + 1;
  const per = days / s.n, num = v => String(+v.toFixed(1));
  return per >= 1.05 ? `one every ${num(per)} days` : per > .95 ? 'about one a day' : `${num(1 / per)} a day`;
}
const when = e => `${dayName(e.date)} ${nice(e.date)}`;
const fact = e => !e.date ? 'You put this one here yourself.' : e.views > 1 ? `Watched ${e.views === 2 ? 'twice' : e.views + ' times'}, last on ${when(e)}.` : e.again ? `You came back to it on ${when(e)}.` : `You watched it on ${when(e)}.`;
const tiltAll = (el, x, y) => { el.style.setProperty('--ry', x * 26 + 'deg'); el.style.setProperty('--rx', y * -18 + 'deg'); el.style.setProperty('--sx', x * 100 + 50 + '%'); };

function countdown(el, d, sets, api) {
  const flow = el.querySelector('.flow'), why = el.querySelector('.why'), ghost = el.querySelector('.ghost'), head = el.querySelector('h2');
  let list, cards, pos = 0, shown = -1, clock = null, grab = null;
  const place = () => cards.forEach((c, i) => {
    const k = i - pos, a = Math.abs(k), side = Math.sign(k) * Math.min(1, a);
    c.style.transform = `translate(-50%,-50%) translateX(${side * 80 + (k - side) * 36}%) translateZ(${-Math.min(a, 4) * 130}px) rotateY(${side * -42}deg)`;
    c.style.zIndex = 50 - Math.round(a * 10); c.style.opacity = a > 3.4 ? 0 : 1; c.style.pointerEvents = a > 3.4 ? 'none' : '';
    c.classList.toggle('front', a < .5);
  });
  const settle = to => {
    pos = Math.max(0, Math.min(list.length - 1, to)); place();
    if (pos === shown) return; shown = pos;
    const e = list[pos], rank = list.length - pos, h = hueOf(e);
    ghost.textContent = rank; fit(ghost, el.clientWidth * 1.02, el.clientHeight * 1.05, String(rank));
    ghost.classList.remove('bump'); void ghost.offsetWidth; ghost.classList.add('bump');
    why.textContent = fact(e); say(`Number ${rank}, ${e.title}`);
    el.style.setProperty('--bg', h.deep); api.paint(h.deep);
    if (rank === 1) burst(el.clientWidth / 2, el.clientHeight * .5, el);
  };
  const stop = () => { clearInterval(clock); clock = null; };
  const load = key => {
    stop(); list = [...sets[key]].reverse(); shown = -1; pos = 0;
    head.innerHTML = words(key === 'new' ? `Your top ${list.length} new films.` : `Your top ${list.length}${d.full ? ' of ' + d.full : ''}.`);
    flow.innerHTML = list.map((e, i) => `<button class="slot" data-own aria-label="Number ${list.length - i}, ${esc(e.title)}">${card(e, { rank: list.length - i })}</button>`).join('');
    cards = [...flow.children];
    // The page has no colour for a poster until it has loaded, so repaint as they arrive.
    list.forEach((e, i) => tint(e).then(h => { if (!el.isConnected || cards[i]?.isConnected === false) return; const c = cards[i].firstChild; c.style.setProperty('--pop', h.pop); c.style.setProperty('--deep', h.deep); if (shown === i) { el.style.setProperty('--bg', h.deep); api.paint(h.deep); } }));
    settle(0); api.restart();
    if (!calm.matches) clock = setInterval(() => { if (!el.isConnected || el.dataset.gone) return stop(); if (api.held()) return; pos >= list.length - 1 ? stop() : settle(pos + 1); }, 1300);
  };
  flow.onpointerdown = e => { stop(); api.restart(); grab = { x: e.clientX, from: pos, w: (cards[0].offsetWidth || 200) * .62, moved: false }; flow.setPointerCapture(e.pointerId); };
  flow.onpointermove = e => { if (!grab) return; const dx = e.clientX - grab.x; if (Math.abs(dx) > 5) grab.moved = true; if (grab.moved) { flow.classList.add('drag'); pos = Math.max(-.3, Math.min(list.length - .7, grab.from - dx / grab.w)); place(); } };
  flow.onpointerup = e => {
    if (!grab) return; const g = grab; grab = null; flow.classList.remove('drag');
    if (g.moved) return settle(Math.round(pos));
    const mid = flow.getBoundingClientRect(), off = e.clientX - (mid.x + mid.width / 2), half = cards[0].offsetWidth / 2;
    settle(pos + (off > half ? 1 : off < -half ? -1 : 1));
  };
  flow.onpointercancel = () => { grab = null; flow.classList.remove('drag'); settle(Math.round(pos)); };
  cards = [];
  flow.addEventListener('focusin', e => { const i = cards.indexOf(e.target.closest('.slot')); if (i >= 0 && !grab && e.target.matches(':focus-visible')) { stop(); settle(i); } });
  el.querySelectorAll('.seg button').forEach(b => { b.onclick = () => { el.querySelectorAll('.seg button').forEach(o => o.setAttribute('aria-pressed', o === b)); load(b.dataset.set); }; });
  load('all');
}

function favourite(el, d, api) {
  const box = el.querySelector('.fav'), s = d.stats;
  const draw = fresh => {
    const e = d.top[0], same = s.ranked.filter(f => f.rating === e.rating).length, h = hueOf(e);
    const lines = [e.rating && (same === 1 ? `The only film you gave ${stars(e.rating)}.` : `One of ${same} films you gave ${stars(e.rating)}.`), fact(e), e.like && 'You gave it a heart, too.'].filter(Boolean);
    box.innerHTML = `<div class="stagecard">${card(e, { rank: 1 })}</div><div class="tale"><p class="up">${esc(d.name)}, your film${d.full ? ' of ' + d.full : ''} is</p><h2>${words(e.title)}</h2>${lines.map((l, i) => `<p class="fact" style="--i:${i}">${esc(l)}</p>`).join('')}<button class="skip" data-own data-pick>Not this one? Choose yours</button><div class="picker" hidden>${d.top.slice(1).map((f, i) => `<button data-own data-i="${i + 1}" aria-label="Make ${esc(f.title)} number one">${poster(f)}</button>`).join('')}</div></div>`;
    el.style.setProperty('--bg', h.deep); api.paint(h.deep);
    tint(e).then(h => { if (!el.isConnected || d.top[0] !== e) return; el.style.setProperty('--bg', h.deep); api.paint(h.deep); paintCards(box, [e]); });
    const open = box.querySelector('[data-pick]'), picker = box.querySelector('.picker');
    open.onclick = () => { open.hidden = true; picker.hidden = false; api.stay(); };
    picker.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const f = d.top[+b.dataset.i]; d.top = crown(d.top, f.title + '|' + f.year); d.onTop?.(d.top); draw(true); say(`${f.title} is your number one`); api.restart(); };
    if (fresh) burst(el.clientWidth * .3, el.clientHeight * .4, el);
  };
  draw(false);
}
