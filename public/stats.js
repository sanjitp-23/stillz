export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
export const films = n => `${n} film${n === 1 ? '' : 's'}`;
export const leaders = a => { const m = Math.max(...a); return m ? a.flatMap((v, i) => v === m ? [i] : []) : []; };

function personality(list, s) {
  const n = list.length, now = +s.last.slice(0, 4);
  const again = list.filter(e => e.rewatch);
  const old = list.filter(e => e.year && now - e.year >= 25);
  const fresh = list.filter(e => e.year && now - e.year <= 1);
  const decades = new Set(list.filter(e => e.year).map(e => Math.floor(e.year / 10)));
  const loved = list.filter(e => e.rating >= 4), harsh = list.filter(e => e.rating && e.rating <= 2.5);
  if (again.length / n >= .25) return { name: 'The Rewatcher', why: `${again.length} of your ${films(n)} were return visits. You know what you like.`, films: again };
  if (old.length / n >= .4) return { name: 'The Archivist', why: `${old.length} of your ${films(n)} were at least 25 years old.`, films: old };
  if (s.rated >= 3 && s.avg >= 4) return { name: 'The Romantic', why: `You gave four stars or more ${times(loved.length)}. Your heart is easily won.`, films: loved };
  if (s.rated >= 3 && s.avg <= 2.7) return { name: 'The Tough Crowd', why: `Two and a half stars or less, ${times(harsh.length)}. They have to earn it.`, films: harsh };
  if (fresh.length / n >= .6) return { name: 'The First Nighter', why: `${fresh.length} of your ${films(n)} were brand new or a year old at most.`, films: fresh };
  if (decades.size >= 5) return { name: 'The Time Traveller', why: `You visited ${decades.size} different decades without leaving your seat.`, films: [...list].sort((a, b) => (a.year || 9999) - (b.year || 9999)) };
  return { name: 'The Regular', why: 'Old, new, loved, tolerated. You turn up for all of it.', films: list };
}

// Films under each genre or language, biggest first. A film can belong to several.
export const group = (list, field) => {
  const by = new Map(); for (const e of list) for (const k of e[field] || []) (by.get(k) || by.set(k, []).get(k)).push(e);
  return [...by].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
};

export function compute(entries) {
  const list = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const days = Array(7).fill(0), months = Array(12).fill(0), stars = Array(10).fill(0);
  let sum = 0, rated = 0;
  for (const e of list) {
    days[new Date(e.date + 'T00:00:00Z').getUTCDay()]++;
    months[+e.date.slice(5, 7) - 1]++;
    if (e.rating) { stars[Math.round(e.rating * 2) - 1]++; sum += e.rating; rated++; }
  }
  const s = {
    list, n: list.length, first: list.at(-1).date, last: list[0].date, days, months, stars, rated,
    avg: rated ? sum / rated : null,
    likes: list.filter(e => e.like).length, rewatches: list.filter(e => e.rewatch).length,
  };
  const dated = list.filter(e => e.year).sort((a, b) => a.year - b.year);
  s.oldest = dated[0] || null; s.newest = dated.at(-1) || null;
  // One entry per film, best first: your latest rating, then a like, then how often you came back.
  const groups = new Map();
  for (const e of list) (groups.get(e.title + '|' + e.year) || groups.set(e.title + '|' + e.year, []).get(e.title + '|' + e.year)).push(e);
  s.every = [...groups.values()].map(g => ({ ...g[0], rating: g.find(e => e.rating)?.rating || null, like: g.some(e => e.like), views: g.length, again: g.some(e => e.rewatch) || g.length > 1, seen: g.at(-1).date }))
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.like - a.like || b.views - a.views || b.again - a.again || b.date.localeCompare(a.date));
  s.ranked = s.every.filter(e => e.rating || e.like || e.views > 1);
  s.top = s.ranked.slice(0, 10);
  s.genres = group(s.every, 'genre'); s.langs = group(s.every, 'lang');
  s.known = s.every.filter(e => e.lang?.length).length;
  s.cinema = list.filter(e => e.at === 'cinema');
  s.notes = list.filter(e => e.note?.trim());
  s.unique = groups.size;
  // The stories hiding in the dates.
  const perDay = new Map(); for (const e of list) (perDay.get(e.date) || perDay.set(e.date, []).get(e.date)).push(e);
  const binge = [...perDay].reduce((a, b) => b[1].length > (a?.[1].length || 1) ? b : a, null);
  s.binge = binge && { date: binge[0], films: binge[1] };
  const on = [...perDay.keys()].sort(); s.gap = null;
  for (let i = 1; i < on.length; i++) { const days = Math.round((Date.parse(on[i]) - Date.parse(on[i - 1])) / 864e5) - 1; if (days > (s.gap?.days || 0)) s.gap = { days, from: on[i - 1], before: perDay.get(on[i - 1])[0], film: perDay.get(on[i]).at(-1) }; }
  if (dated.length) {
    const mid = dated[Math.floor((dated.length - 1) / 2)].year, tens = new Map();
    dated.forEach(e => { const k = Math.floor(e.year / 10) * 10; (tens.get(k) || tens.set(k, []).get(k)).push(e); });
    const top = [...tens].sort((a, b) => b[1].length - a[1].length || b[0] - a[0])[0];
    s.age = Math.max(0, +s.last.slice(0, 4) - mid); s.decade = { start: top[0], films: top[1] };
  }
  s.worst = s.ranked.filter(e => e.rating && e.rating <= 2.5).at(-1) || null;

  // Longest run of days in a row, and the best-loved film of each month.
  const dates = [...new Set(list.map(e => e.date))].sort();
  s.activeDays = dates.length;
  s.streak = { len: 0 };
  for (let i = 0, from = 0; i < dates.length; i++) {
    if (i && Date.parse(dates[i]) - Date.parse(dates[i - 1]) !== 864e5) from = i;
    if (i - from + 1 > s.streak.len) s.streak = { len: i - from + 1, from: dates[from], to: dates[i] };
  }
  s.monthBest = months.map((_, m) => list.filter(e => +e.date.slice(5, 7) === m + 1)
    .reduce((a, b) => !a || (b.rating || 0) > (a.rating || 0) || ((b.rating || 0) === (a.rating || 0) && b.like && !a.like) ? b : a, null));
  s.type = personality(list, s);
  return s;
}
