// Finds film artwork, genres and languages, and films by name, through English Wikipedia's public API.
// It runs in the visitor's browser: Wikipedia limits requests per address, so one server asking
// for everybody is refused after a handful. Three answers are possible for a film:
// facts { p: picture or null, l: languages, g: genres }, null (looked, not there) or undefined (couldn't ask, try again later).
const API = 'https://en.wikipedia.org/w/api.php';
const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*\([^)]*\)\s*$/, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
const pause = ms => new Promise(r => setTimeout(r, ms));
const keyOf = f => f.title + '|' + f.year;
const cache = new Map();
let shutUntil = 0;

async function ask({ part, ...rest }, signal) {
  const params = { ...rest, ...(part && { part }) };
  for (let tries = 0; ; tries++) {
    if (shutUntil > Date.now()) throw new Error('waiting for Wikipedia');
    const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', redirects: '1', prop: 'pageimages|categories|description', clshow: '!hidden', cllimit: 'max', piprop: 'thumbnail', pithumbsize: '400', pilicense: 'any', pilimit: '50', ...rest });
    const r = await fetch(`${API}?${q}`, { signal: signal || AbortSignal.timeout(15e3) });
    if (r.status === 429 || r.status === 503) {
      const s = +r.headers.get('retry-after') || 5;
      if (tries < 2 && s <= 8) { await pause(s * 1e3); continue; }
      shutUntil = Date.now() + s * 1e3;
    }
    if (!r.ok) throw new Error(`Wikipedia answered ${r.status}`);
    const j = await r.json();
    if (j.error) throw new Error(j.error.code);
    const out = j.query || {};
    // Long category lists arrive in instalments.
    if (j.continue?.clcontinue && !(params.part > 6)) {
      const more = await ask({ ...params, ...j.continue, part: (params.part || 0) + 1 }, signal), by = new Map((out.pages || []).map(p => [p.title, p]));
      for (const p of more.pages || []) { const o = by.get(p.title); if (o) { o.categories = [...(o.categories || []), ...(p.categories || [])]; o.thumbnail ||= p.thumbnail; } }
    }
    return out;
  }
}

// Wide or square artwork (many Indian films, British quads) is marked so it is shown whole, not cropped.
const art = page => {
  const t = page?.thumbnail, u = t?.source.split('?')[0];
  if (!u || !/^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\//.test(u)) return null;
  const k = t.height / t.width;
  return k > 1.18 ? u : u + '#wide';
};
const yearsOf = page => (page?.categories || []).map(c => c.title.match(/^Category:(\d{4}) (films|television films|television specials|direct-to-video films|.*television series debuts)$/)).filter(Boolean).map(m => +m[1]);

const GENRES = [['Action', /action/], ['Adventure', /adventure/], ['Animation', /animated|anime\b/], ['Biography', /biograph/], ['Comedy', /comed/], ['Coming of age', /coming-of-age/], ['Crime', /crime|gangster|heist/], ['Documentary', /documentar/], ['Drama', /drama/], ['Fantasy', /fantasy/], ['Horror', /horror|slasher|zombie/], ['Musical', /musical/], ['Mystery', /mystery|detective/], ['Romance', /roman(ce|tic)/], ['Sci-fi', /science fiction/], ['Sport', /sports/], ['Superhero', /superhero/], ['Thriller', /thriller/], ['War', /\bwar\b/]];
// Only categories shaped like "2020s Indian action films" describe the film itself.
export const factsOf = page => {
  const c = (page.categories || []).map(x => x.title.slice(9)).filter(t => /(films|television series debuts|television miniseries)$/.test(t) && !/^Films|remakes/.test(t));
  const l = [...new Set(c.map(t => t.match(/([A-Z][\p{L}]+(?: [A-Z][\p{L}]+)?)-language /u)?.[1]).filter(x => x && x !== 'Fictional'))].slice(0, 4);
  return { p: art(page), l, g: GENRES.filter(([, re]) => c.some(t => re.test(t.toLowerCase()))).map(([n]) => n) };
};

async function byTitle(films) {
  const want = films.map(f => { const t = f.title.replace(/[#<>[\]|{}_]/g, ' ').trim(); return [`${t} (${f.year} film)`, `${t} (film)`, t]; });
  const q = await ask({ titles: [...new Set(want.flat())].join('|') });
  const hop = new Map([...(q.normalized || []), ...(q.redirects || [])].map(r => [r.from, r.to]));
  const pages = new Map((q.pages || []).map(p => [p.title, p]));
  const land = t => { for (let i = 0; i < 4 && hop.has(t); i++) t = hop.get(t); return pages.get(t); };
  films.forEach((f, i) => { const p = want[i].map(land).find(p => yearsOf(p).some(y => Math.abs(y - f.year) <= 1)); if (p) cache.set(keyOf(f), factsOf(p)); });
}

const far = (a, b) => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length];
};
export function same(film, page) {
  const a = plain(film.title), title = page.title, b = plain(title), ys = yearsOf(page);
  if (!ys.some(y => Math.abs(y - film.year) <= 1)) return false;
  if (a === b) return true;
  // One side often drops the subtitle, so that only counts when the year is exact.
  if (!ys.includes(film.year)) return false;
  const bag = s => new Set(ordinals(s.toLowerCase().replace(/\s*\([^)]*\)\s*$/, '')).match(/[\p{L}\p{N}]+/gu) || []);
  const A = bag(film.title), B = bag(title), nums = s => [...s].filter(w => /\d/.test(w)).join();
  if (nums(A) === nums(B)) {
    if (Math.min(A.size, B.size) >= 2 && ([...B].every(w => A.has(w)) || [...A].every(w => B.has(w)))) return true;
    // Spellings of transliterated titles vary by a letter or two.
    if (Math.min(a.length, b.length) >= 8 && far(a, b) <= 2) return true;
  }
  const short = s => plain(s.split(/\s*(?::|\s[-–—]\s|-\s)/)[0]);
  return Math.min(a.length, b.length) >= 4 && (short(film.title) === b || short(title) === a);
}
async function bySearch(f) {
  const text = f.title.replace(/[^\p{L}\p{N}'’]+/gu, ' ').trim();
  const q = await ask({ generator: 'search', gsrsearch: `${ordinals(text)} ${f.year} film`, gsrlimit: '8' });
  const p = (q.pages || []).sort((a, b) => a.index - b.index).filter(p => same(f, p)).sort((a, b) => (plain(b.title) === plain(f.title)) - (plain(a.title) === plain(f.title)))[0];
  cache.set(keyOf(f), p ? factsOf(p) : null);
}

async function pool(jobs, n) { await Promise.all(Array.from({ length: n }, async () => { while (jobs.length) await jobs.shift()().catch(() => {}); })); }

export async function findFacts(films) {
  const need = [...new Map(films.filter(f => f.title && f.year && !cache.has(keyOf(f))).map(f => [keyOf(f), f])).values()], jobs = [];
  for (let i = 0; i < need.length; i += 14) { const part = need.slice(i, i + 14); jobs.push(() => byTitle(part)); }
  await pool(jobs, 3);
  await pool(need.filter(f => !cache.has(keyOf(f))).map(f => () => bySearch(f)), 3);
  return films.map(f => cache.get(keyOf(f)));
}

/* ---------- looking a film up by name ---------- */
export const toFilm = p => {
  const ys = yearsOf(p); if (!ys.length) return null;
  const d = p.description || '';
  if (/soundtrack|album|franchise|film series|trilogy/i.test(d)) return null;
  const said = +(p.title.match(/\((\d{4}) /) || d.match(/^(\d{4})\b/) || [])[1];
  return { title: p.title.replace(/\s*\((?:\d{4} )?(?:[A-Z][\w-]+ )?(?:film|TV series|TV program|TV programme|miniseries|TV special)\)$/, '').replace(/^'(?=\d)/, ''), year: ys.includes(said) ? said : Math.min(...ys), by: (d.match(/\b(?:directed )?by (.+)$/) || [])[1]?.replace(/ in \d{4}$/, '') || '', poster: art(p), facts: factsOf(p) };
};
export async function searchFilms(text, signal, year) {
  const q = text.trim(); if (!q) return [];
  const get = async p => { const r = await ask(p, signal); return (r.pages || []).sort((a, b) => a.index - b.index); };
  const all = await Promise.allSettled([get({ generator: 'prefixsearch', gpssearch: q, gpslimit: '20' }), get({ generator: 'search', gsrsearch: `${q.replace(/[^\p{L}\p{N}'’]+/gu, ' ')}${year ? ' ' + year : ''} film`, gsrlimit: year ? '20' : '12' })]);
  // Half-typed words in the middle of the alphabet need a wildcard, which ranks worse, so it goes last.
  if (all.flatMap(a => a.value || []).filter(p => yearsOf(p).length).length < 3) all.push(...await Promise.allSettled([get({ generator: 'search', gsrsearch: `${q.replace(/[^\p{L}\p{N}'’]+/gu, ' ').trim()}* hastemplate:"Infobox film"`, gsrlimit: '10' })]));
  if (all.every(a => a.status === 'rejected')) throw all[0].reason;
  const seen = new Set(), want = plain(q), out = [];
  for (const p of all.flatMap(a => a.value || [])) { const f = toFilm(p); if (!f || seen.has(keyOf(f)) || (year && f.year !== +year)) continue; seen.add(keyOf(f)); out.push(f); cache.set(keyOf(f), f.facts); }
  const score = f => { const t = plain(f.title), the = t.replace(/^the/, ''); return t === want || the === want ? 0 : t.startsWith(want) || the.startsWith(want) ? 1 : t.includes(want) ? 2 : 3; };
  return out.map((f, i) => [score(f), i, f]).filter(x => !year || x[0] < 3).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]).slice(0, 12);
}
// Wikipedia spells ordinals out.
function ordinals(t) { return t.replace(/\b1st\b/gi, 'first').replace(/\b2nd\b/gi, 'second').replace(/\b3rd\b/gi, 'third'); }
