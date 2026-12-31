// Picks questions for the mini games. Every question has exactly one right answer.
const shuffle = (a, rnd) => { a = [...a]; for (let i = a.length; i-- > 1;) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const key = e => e.title + '|' + e.year;

export function makeGames(s, full, rnd = Math.random) {
  const seen = new Map();
  for (const e of s.list) (seen.get(key(e)) || seen.set(key(e), []).get(key(e))).push(e);
  // A film rated two ways across rewatches would make a question ambiguous, so it sits out.
  const rated = [...seen.values()].filter(v => v[0].rating && v.every(e => !e.rating || e.rating === v[0].rating)).map(v => v[0]);
  const out = { top: null, face: [], when: [] };

  const best = s.top[0];
  if (best?.rating && rated.some(e => key(e) === key(best))) {
    const near = rated.filter(e => e.rating < best.rating).sort((a, b) => b.rating - a.rating).slice(0, 6);
    if (near.length >= 2) out.top = { options: shuffle([best, ...shuffle(near, rnd).slice(0, 2)], rnd), answer: best };
  }

  // Closest calls first, leaving out the films the "top" round will ask about.
  const taken = new Set((out.top?.options || []).map(key)), pool = shuffle(rated.filter(e => !taken.has(key(e))), rnd);
  while (out.face.length < 3) {
    let pick = null;
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
      const gap = Math.abs(pool[i].rating - pool[j].rating);
      if (gap && (!pick || gap < pick.gap)) pick = { gap, i, j };
    }
    if (!pick) break;
    const b = pool.splice(pick.j, 1)[0], a = pool.splice(pick.i, 1)[0];
    out.face.push({ options: shuffle([a, b], rnd), answer: a.rating > b.rating ? a : b });
  }

  if (full) {
    const live = s.months.flatMap((v, m) => v ? [m] : []);
    if (live.length >= 3) out.when = shuffle([...seen.values()].filter(v => v.length === 1).map(v => v[0]), rnd).slice(0, 3).map(film => {
      const answer = +film.date.slice(5, 7) - 1;
      return { film, answer, options: [answer, ...shuffle(live.filter(m => m !== answer), rnd).slice(0, 2)].sort((a, b) => a - b) };
    });
  }
  return out;
}
