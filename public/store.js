// A journal without an account lives in this browser; one with an account is saved by account.js.
// One journal holds:
//   entries  every viewing: title, year, date, rating, like, rewatch, and optionally at, place, note
//   facts    poster, languages and genres per film, looked up once
//   tops     a hand-ordered top list per year;  lists  playlists;  badges  when each was earned
//   gone     viewings removed or re-dated here, so Letterboxd doesn't bring them back
const K = 'wrapped:';
export const art = e => `${e.title}|${e.year}`;
const keyOf = e => `${art(e)}|${e.date}`;
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const blank = (id, name, local) => ({ id, name, local: !!local, entries: [], facts: {}, tops: {}, lists: [], badges: {}, gone: [] });

// Fills each viewing with what is known about its film.
export function dress(d) {
  d.facts ||= {}; d.tops ||= {}; d.lists ||= []; d.badges ||= {}; d.gone ||= [];
  const wear = e => { const f = d.facts[art(e)]; e.poster = e.poster || f?.p || null; e.lang = f?.l || []; e.genre = f?.g || []; return e; };
  d.entries.forEach(wear); d.lists.forEach(l => l.films.forEach(wear)); Object.values(d.tops).forEach(t => t.forEach(wear));
  return d;
}
export const saved = id => { try { const d = JSON.parse(localStorage.getItem(K + id.toLowerCase())); return d && dress({ ...blank(id, id), ...d }); } catch { return null; } };
// Journals in this browser that belong to no account, fullest first.
export const guests = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(K) && k[K.length] !== '@').map(k => saved(k.slice(K.length))).filter(d => d?.entries.length).sort((a, b) => b.entries.length - a.entries.length); } catch { return []; } };
export const last = () => { try { return localStorage.getItem(K + '@last') || ''; } catch { return ''; } };

const film = ({ title, year, poster }, facts) => { const f = facts?.[`${title}|${year}`]; return { title, year, ...(poster && poster !== f?.p && { poster }) }; };
export function plainCopy(d) {
  const { id, name, local, partial, facts = {}, badges = {}, gone = [] } = d;
  return {
    v: 2, id, name, local: !!local, partial: !!partial, facts, badges, gone,
    entries: d.entries.map(({ date, rating, like, rewatch, at, place, note, own, ...e }) => ({ ...film(e, facts), date, rating: rating || null, like: !!like, rewatch: !!rewatch, ...(at && { at }), ...(place && { place }), ...(note && { note }), ...(own && { own }) })),
    lists: (d.lists || []).map(l => ({ id: l.id, name: l.name, films: l.films.map(e => film(e, facts)) })),
    tops: Object.fromEntries(Object.entries(d.tops || {}).map(([y, t]) => [y, t.map(e => film(e, facts))])),
  };
}
let vault = null;
export const onKeep = fn => { vault = fn; };
export function keep(d) {
  if (d.account) { vault?.(d); return true; }
  if (!d.id) return false;
  try {
    localStorage.setItem(K + d.id.toLowerCase(), JSON.stringify(plainCopy(d)));
    localStorage.setItem(K + '@last', d.id);
    return true;
  } catch { return false; }
}
export function forget(id) {
  const me = id.toLowerCase();
  Object.keys(localStorage).filter(k => k === K + me || k.startsWith(`${K}@pick:${me}:`)).forEach(k => localStorage.removeItem(k));
  if (last().toLowerCase() === me) localStorage.removeItem(K + '@last');
}

/* ---------- top ten ---------- */
export const picked = d => { try { return d.id && d.full ? localStorage.getItem(`${K}@pick:${d.id.toLowerCase()}:${d.full}`) : null; } catch { return null; } };
export const crown = (top, key) => { const i = top.findIndex(e => art(e) === key); return i > 0 ? [top[i], ...top.slice(0, i), ...top.slice(i + 1)] : [...top]; };
// A year's top ten holds films released that year. The order someone set by hand wins; otherwise their ratings decide.
export const releasedIn = year => f => +f.year === +year;
export function topOf(d, stats, year) {
  if (!year) return stats.top;
  const mine = (d.tops?.[year] || []).filter(releasedIn(year));
  if (!mine.length) return stats ? crown(stats.ranked.filter(releasedIn(year)).slice(0, 10), picked({ ...d, full: year })) : [];
  const by = new Map((stats?.every || []).map(e => [art(e), e]));
  return mine.map(f => by.get(art(f)) || { ...f, rating: null, like: false, views: 0 });
}

/* ---------- bringing diaries together ---------- */
// Carries over what only this journal knows into a freshly imported diary.
export function adopt(d, old) {
  if (!old) return dress({ ...blank(d.id, d.name), ...d });
  const mine = new Map(old.entries.map(e => [keyOf(e), e])), gone = new Set(old.gone || []);
  const entries = d.entries.filter(e => !gone.has(keyOf(e))).map(e => {
    const m = mine.get(keyOf(e)); if (!m) return e;
    mine.delete(keyOf(e));
    return m.own ? { ...e, ...m } : { ...e, poster: e.poster || m.poster, at: m.at, place: m.place, note: m.note };
  });
  // A journal without an account has no other home, so nothing in it is ever dropped by an import.
  const extra = [...mine.values()].filter(e => e.own || old.local);
  return dress({ ...blank(d.id, d.name), ...d, facts: { ...old.facts, ...d.facts }, tops: old.tops, lists: old.lists, badges: old.badges, gone: old.gone, entries: [...entries, ...extra] });
}
// The public feed is the newest word on films that weren't edited here.
export function merge(base, feed) {
  if (!feed) return base;
  const fresh = new Map(feed.entries.map(e => [keyOf(e), e])), have = new Set([...base.entries.map(keyOf), ...(base.gone || [])]);
  const entries = base.entries.map(e => { const f = fresh.get(keyOf(e)); return f ? { ...e, poster: e.poster || f.poster, ...(!e.own && { rating: f.rating, like: f.like, rewatch: f.rewatch }) } : e; });
  const pics = new Map(feed.entries.filter(e => e.poster).map(e => [art(e), e.poster]));
  return dress({ ...base, name: feed.name || base.name, entries: [...entries, ...feed.entries.filter(e => !have.has(keyOf(e)))].map(e => !e.poster && pics.has(art(e)) ? { ...e, poster: pics.get(art(e)) } : e) });
}
// Two versions of one person's journal become one. Where both changed the same viewing, mine wins.
export function join(mine, theirs) {
  const mineGone = new Set(mine.gone || []), all = new Map(theirs.entries.filter(e => !mineGone.has(keyOf(e))).map(e => [keyOf(e), e]));
  for (const e of mine.entries) { const k = keyOf(e), t = all.get(k); if (!t && !e.own && theirs.gone?.includes(k)) continue; all.set(k, t?.own && !e.own ? t : e); }
  const facts = { ...theirs.facts }; for (const [k, f] of Object.entries(mine.facts || {})) if (!f.no || !facts[k]) facts[k] = f;
  const badges = { ...mine.badges }; for (const [k, day] of Object.entries(theirs.badges || {})) if (!badges[k] || day < badges[k]) badges[k] = day;
  const had = new Set((mine.lists || []).map(l => l.id)), { id, name, local } = mine.local && !theirs.local ? theirs : mine;
  return dress({
    ...mine, id, name, local: !!local, partial: !!(mine.partial && theirs.partial), facts, badges, entries: [...all.values()],
    lists: [...(mine.lists || []), ...(theirs.lists || []).filter(l => !had.has(l.id))], tops: { ...theirs.tops, ...mine.tops },
    gone: [...new Set([...mineGone, ...(theirs.gone || [])])].filter(k => !all.has(k)),
  });
}
export const yearsOf = d => [...new Set(d.entries.map(e => e.date.slice(0, 4)))].sort().reverse();

// Films nobody has looked up yet. A film that wasn't found is tried again after a week.
export function unknown(d, films) {
  const old = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), out = new Map();
  for (const e of films) { const f = d.facts[art(e)]; if (e.year && (!f || (f.no && f.no < old))) out.set(art(e), { title: e.title, year: e.year }); }
  return [...out.values()];
}
export function learn(d, films, facts) {
  films.forEach((f, i) => { const x = facts[i]; if (x !== undefined) d.facts[art(f)] = x || { no: today() }; });
  return dress(d);
}

/* ---------- editing ---------- */
// The journal may have been refreshed since a viewing was opened, so it is found again by name and date.
const spotOf = (d, e) => { const i = d.entries.indexOf(e); return i >= 0 ? i : d.entries.findIndex(x => keyOf(x) === keyOf(e)); };
export function put(d, entry, before) {
  if (before) {
    if (keyOf(before) !== keyOf(entry)) d.gone.push(keyOf(before));
    const i = spotOf(d, before); if (i >= 0) d.entries.splice(i, 1);
  }
  const twin = d.entries.findIndex(e => keyOf(e) === keyOf(entry));
  if (twin >= 0) d.entries.splice(twin, 1);
  d.gone = d.gone.filter(k => k !== keyOf(entry));
  d.entries.push({ ...entry, own: true });
  return dress(d);
}
export function drop(d, entry) { const i = spotOf(d, entry); if (i >= 0) d.entries.splice(i, 1); d.gone.push(keyOf(entry)); return d; }

// Playlists the diary writes by itself: likes, five stars, cinema trips, languages and genres.
export function autoLists(stats) {
  const s = stats, out = [], add = (kind, id, name, films) => films.length >= 3 && out.push({ kind, id, name, films });
  add('love', 'liked', 'Films I liked', s.every.filter(e => e.like));
  add('love', 'fives', 'Five stars', s.every.filter(e => e.rating === 5));
  add('love', 'cinema', 'Seen in a cinema', s.every.filter(e => s.cinema.some(c => art(c) === art(e))));
  add('love', 'again', 'Watched again', s.every.filter(e => e.again));
  s.langs.forEach(([n, f]) => add('lang', 'lang-' + n, n, f));
  s.genres.forEach(([n, f]) => add('genre', 'genre-' + n, n, f));
  return out;
}
