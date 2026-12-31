import { compute } from './stats.js';
// Each badge reads the whole journal and answers [so far, needed]. Colour follows what it rewards.
const O = '#ff8000', G = '#00e054', B = '#40bcf4', W = '#ffffff';
export const BADGES = [
  { id: 'open', name: 'Opening Night', how: 'Log your first film.', face: '1', hue: O, pts: 8, v: s => [s.n, 1] },
  { id: 'ten', name: 'Ten Down', how: 'Log 10 films.', face: '10', hue: O, pts: 12, v: s => [s.n, 10] },
  { id: 'fifty', name: 'Half Century', how: 'Log 50 films.', face: '50', hue: O, pts: 16, v: s => [s.n, 50] },
  { id: 'hundred', name: 'Century Club', how: 'Log 100 films.', face: '100', hue: O, pts: 20, v: s => [s.n, 100] },
  { id: 'year', name: 'One a Day', how: 'Log 365 films.', face: '365', hue: O, pts: 28, v: s => [s.n, 365] },
  { id: 'thousand', name: 'The Thousand', how: 'Log 1,000 films.', face: '1K', hue: O, pts: 36, v: s => [s.n, 1000] },
  { id: 'roll', name: 'On a Roll', how: 'Watch films 3 days in a row.', face: '3D', hue: G, pts: 6, v: s => [s.streak.len, 3] },
  { id: 'week', name: 'Seven Nights', how: 'Watch films 7 days in a row.', face: '7D', hue: G, pts: 14, v: s => [s.streak.len, 7] },
  { id: 'double', name: 'Double Bill', how: 'Watch 2 films in one day.', face: '×2', hue: G, pts: 10, v: s => [s.binge?.films.length || Math.min(1, s.n), 2] },
  { id: 'marathon', name: 'Marathon', how: 'Watch 4 films in one day.', face: '×4', hue: G, pts: 18, v: s => [s.binge?.films.length || Math.min(1, s.n), 4] },
  { id: 'months', name: 'Full Calendar', how: 'Watch a film in all 12 months of one year.', face: '12', hue: G, pts: 12, v: (s, d) => { const y = {}; for (const e of d.entries) (y[e.date.slice(0, 4)] ||= new Set()).add(e.date.slice(5, 7)); return [Math.max(0, ...Object.values(y).map(m => m.size)), 12]; } },
  { id: 'again', name: 'Second Helping', how: 'Rewatch a film.', face: '↻', hue: G, pts: 8, v: s => [s.rewatches, 1] },
  { id: 'tongues', name: 'Polyglot', how: 'Hear 5 languages in your films.', face: '5L', hue: B, pts: 15, v: s => [s.langs.length, 5] },
  { id: 'genres', name: 'Omnivore', how: 'Watch films from 10 genres.', face: '10G', hue: B, pts: 22, v: s => [s.genres.length, 10] },
  { id: 'decades', name: 'Time Traveller', how: 'Watch films from 5 decades.', face: '5×10', hue: B, pts: 11, v: s => [new Set(s.every.filter(e => e.year).map(e => Math.floor(e.year / 10))).size, 5] },
  { id: 'silent', name: 'Silent Treatment', how: 'Watch a film from 1929 or earlier.', face: '1929', hue: B, pts: 9, v: s => [s.every.filter(e => e.year && e.year < 1930).length, 1] },
  { id: 'five', name: 'Full Marks', how: 'Give a film five stars.', face: '5★', hue: B, pts: 5, v: s => [s.every.filter(e => e.rating === 5).length, 1] },
  { id: 'scale', name: 'Every Star', how: 'Use all ten ratings, from ½ to 5.', face: '½–5', hue: B, pts: 20, v: s => [s.stars.filter(Boolean).length, 10] },
  { id: 'cinema', name: 'Big Screen', how: 'Log a visit to the cinema.', face: 'ROW A', hue: W, pts: 7, v: s => [s.cinema.length, 1] },
  { id: 'popcorn', name: 'Season Ticket', how: 'Log 10 cinema visits.', face: '×10', hue: W, pts: 17, v: s => [s.cinema.length, 10] },
  { id: 'note', name: 'Dear Diary', how: 'Write a note about a film.', face: '“ ”', hue: W, pts: 10, v: s => [s.notes.length, 1] },
  { id: 'critic', name: 'The Critic', how: 'Write notes on 10 films.', face: '“10”', hue: W, pts: 24, v: s => [s.notes.length, 10] },
  { id: 'curator', name: 'Curator', how: 'Make a playlist with 5 films.', face: 'MIX', hue: W, pts: 13, v: (s, d) => [Math.max(0, ...d.lists.map(l => l.films.length)), 5] },
  { id: 'cut', name: 'Final Cut', how: 'Arrange your own top 10.', face: 'TOP', hue: W, pts: 6, v: (s, d) => [Object.values(d.tops).some(t => t.length) ? 1 : 0, 1] },
];
const NONE = { n: 0, rewatches: 0, streak: { len: 0 }, binge: null, every: [], langs: [], genres: [], stars: [], cinema: [], notes: [] };
export function progress(d) {
  const s = d.entries.length ? compute(d.entries) : NONE;
  return BADGES.map(b => { const [at, goal] = b.v(s, d); return { ...b, at: Math.min(at, goal), goal, got: at >= goal && at > 0 }; });
}
// Marks what has just been earned and returns it.
export function award(d, date) {
  const fresh = progress(d).filter(b => b.got && !d.badges[b.id]);
  fresh.forEach(b => { d.badges[b.id] = date; });
  return fresh;
}
// A scalloped seal: every badge has its own number of points.
export function seal(b, on) {
  const n = b.pts, pts = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.2832 - 1.5708, r = i % 2 ? (n < 9 ? 38 : 42) : 49; pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`); }
  const size = b.face.length > 4 ? 15 : b.face.length > 3 ? 19 : b.face.length > 2 ? 24 : 32;
  const left = b.goal ? 1 - b.at / b.goal : 1;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${pts.join(' ')}" fill="${on ? b.hue : '#2a313b'}" stroke="${on ? b.hue : '#2a313b'}" stroke-width="2" stroke-linejoin="round"/>${on ? `<circle cx="50" cy="50" r="33" fill="none" stroke="#14181c" stroke-width="1.6" stroke-dasharray="1.2 3.2" stroke-linecap="round"/>` : `<circle cx="50" cy="50" r="33" fill="none" stroke="#ffffff30" stroke-width="3"/><circle cx="50" cy="50" r="33" fill="none" stroke="${b.hue}" stroke-width="3" stroke-dasharray="207.3" stroke-dashoffset="${(207.3 * left).toFixed(1)}" transform="rotate(-90 50 50)"/>`}<text x="50" y="50" dy=".35em" text-anchor="middle" font-size="${size}" fill="${on ? '#14181c' : '#ffffffb0'}">${b.face}</text></svg>`;
}
