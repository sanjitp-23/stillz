import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { parseFeed } from '../feed.js';
import { compute, leaders } from '../public/stats.js';
import { parseCSV, readExport } from '../public/export.js';

const item = (t, y, d, r, extra = '') => `<item><title>x</title><letterboxd:watchedDate>${d}</letterboxd:watchedDate><letterboxd:rewatch>No</letterboxd:rewatch><letterboxd:filmTitle>${t}</letterboxd:filmTitle><letterboxd:filmYear>${y}</letterboxd:filmYear>${r ? `<letterboxd:memberRating>${r}</letterboxd:memberRating>` : ''}<letterboxd:memberLike>Yes</letterboxd:memberLike>${extra}</item>`;

test('feed: decodes titles, skips lists and duplicates, rewrites posters', () => {
  const { name, entries } = parseFeed(`<rss><channel><title>Letterboxd - Sam &amp; Co</title>
    ${item('Mum &amp; Dad&#039;s', 1999, '2026-12-30', '3.5', '<description><![CDATA[<p><img src="https://a.ltrbxd.com/resized/a-b.jpg?v=1"/></p>]]></description>')}
    ${item('Mum &amp; Dad&#039;s', 1999, '2026-12-30', '3.5')}
    <item><title>A list</title><guid>letterboxd-list-1</guid></item>${item('Bare', 2026, '2026-12-29', '')}</channel></rss>`);
  assert.equal(name, 'Sam & Co');
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], { title: "Mum & Dad's", year: 1999, date: '2026-12-30', rating: 3.5, like: true, rewatch: false, poster: '/img/resized/a-b.jpg?v=1' });
  assert.equal(entries[1].rating, null);
});

const e = (o = {}) => ({ title: 'A', year: 2010, date: '2026-12-30', rating: 3, like: false, rewatch: false, poster: null, ...o });

test('stats: totals, weekday, average, oldest and top', () => {
  const s = compute([e(), e({ title: 'B', year: 1950, rating: 5, date: '2026-12-27' }), e({ title: 'C', rating: null, date: '2026-12-23' })]);
  assert.equal(s.n, 3); assert.equal(s.avg, 4); assert.equal(s.rated, 2);
  assert.equal(s.days[3], 2); // 23 and 30 December 2026 are Wednesdays
  assert.equal(s.days[0], 1);
  assert.equal(s.oldest.title, 'B'); assert.equal(s.top[0].title, 'B');
  assert.equal(s.top.length, 2);
  assert.deepEqual([s.first, s.last], ['2026-12-23', '2026-12-30']);
  assert.deepEqual(leaders([1, 3, 3]), [1, 2]); assert.deepEqual(leaders([0, 0]), []);
});

test('stats: a member who never rates still works', () => {
  const s = compute([e({ rating: null })]);
  assert.equal(s.avg, null); assert.equal(s.top.length, 0); assert.ok(s.type.name);
});

test('csv: quotes, commas, newlines', () => {
  assert.deepEqual(parseCSV('\uFEFFName,Tags\r\n"Good, ""Bad""","a\nb"\r\n'), [{ Name: 'Good, "Bad"', Tags: 'a\nb' }]);
});

function zip(files) {
  const L = [], C = []; let at = 0;
  for (const [n, t] of Object.entries(files)) {
    const name = Buffer.from(n), d = zlib.deflateRawSync(t), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(8, 8); l.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42);
    L.push(l, name, d); C.push(c, name); at += 30 + name.length + d.length;
  }
  const cd = Buffer.concat(C), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(at, 16);
  return Buffer.concat([...L, cd, end]);
}

test('export: reads the live diary, not the deleted copy', async () => {
  const H = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n';
  const d = await readExport(new Blob([zip({
    'diary.csv': H + '2026-01-02,Heat,1995,x,4.5,Yes,,2026-01-01\n',
    'deleted/diary.csv': H + '2026-01-02,Wrong,1995,x,1,,,2026-01-01\n',
    'likes/films.csv': 'Date,Name,Year,Letterboxd URI\n2026-01-02,Heat,1995,x\n',
    'profile.csv': 'Date Joined,Username,Given Name\n2020-01-01,sam,Sam\n',
  })]));
  assert.equal(d.id, 'sam');
  assert.deepEqual(d.entries, [{ title: 'Heat', year: 1995, date: '2026-01-01', rating: 4.5, like: true, rewatch: true, poster: null }]);
  await assert.rejects(readExport(new Blob(['nope'])));
});

const { makeGames } = await import('../public/games.js');
const { merge, yearsOf } = await import('../public/store.js');

test('stats: streak and best film of a month', () => {
  const s = compute([e({ date: '2026-02-27' }), e({ date: '2026-02-28', title: 'B', rating: 5 }), e({ date: '2026-03-01' }), e({ date: '2026-03-05' }), e({ date: '2026-03-05', title: 'D' })]);
  assert.deepEqual(s.streak, { len: 3, from: '2026-02-27', to: '2026-03-01' });
  assert.equal(s.activeDays, 4); assert.equal(s.monthBest[1].title, 'B'); assert.equal(s.monthBest[0], null);
});

test('games: every question has one right answer, over many random years', () => {
  let asked = 0;
  for (let k = 1; k <= 300; k++) {
    let x = k * 7919; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const n = 1 + Math.floor(rnd() * 60);
    const s = compute(Array.from({ length: n }, () => e({ title: 'F' + Math.floor(rnd() * 40), rating: rnd() < .2 ? null : Math.ceil(rnd() * 10) / 2, date: `2026-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-11` })));
    const g = makeGames(s, true, rnd);
    for (const q of [...g.face, ...(g.top ? [g.top] : [])]) {
      asked++; const hi = Math.max(...q.options.map(o => o.rating));
      assert.equal(q.answer.rating, hi); assert.equal(q.options.filter(o => o.rating === hi).length, 1);
    }
    for (const q of g.when) { asked++; assert.equal(new Set(q.options).size, 3); assert.ok(q.options.includes(q.answer)); assert.equal(s.list.filter(f => f.title === q.film.title).length, 1); }
  }
  assert.ok(asked > 500);
});

test('store: feed adds new films and posters without doubling old ones', () => {
  const m = merge({ id: 'sam', name: 'sam', entries: [e(), e({ date: '2025-01-01', title: 'Old' })] }, { name: 'Sam', entries: [e({ poster: '/img/a.jpg', rating: 4.5 }), e({ title: 'New', date: '2026-12-31' })] });
  assert.equal(m.entries.length, 3); assert.equal(m.entries[0].poster, '/img/a.jpg'); assert.equal(m.name, 'Sam'); assert.equal(m.entries[0].rating, 4.5); assert.deepEqual(yearsOf(m), ['2026', '2025']);
});

const { crown } = await import('../public/store.js');

test('top ten: one card per film, ranked by rating, like, then returns; a crowned film leads', () => {
  const s = compute([e({ title: 'A', rating: 5 }), e({ title: 'B', rating: 5, like: true }), e({ title: 'C', rating: 5, like: true, date: '2026-01-01' }), e({ title: 'C', rating: null, date: '2026-05-01', rewatch: true }), e({ title: 'D', rating: 2 }), e({ title: 'E', rating: null }),
    ...Array.from({ length: 12 }, (_, i) => e({ title: 'x' + i, rating: 1 }))]);
  assert.deepEqual(s.top.slice(0, 4).map(f => f.title), ['C', 'B', 'A', 'D']);
  assert.equal(s.top.length, 10); assert.equal(s.top[0].views, 2); assert.ok(!s.ranked.some(f => f.title === 'E'));
  assert.deepEqual(crown(s.top, 'A|2010').slice(0, 3).map(f => f.title), ['A', 'C', 'B']);
  assert.deepEqual(crown(s.top, 'gone|1').map(f => f.title), s.top.map(f => f.title));
});

const { adopt, put, drop, topOf, plainCopy, dress, blank, learn, unknown, autoLists } = await import('../public/store.js');
const { same, factsOf, toFilm } = await import('../public/posters.js');
const { progress, award } = await import('../public/badges.js');
const cats = (...c) => c.map(t => ({ title: 'Category:' + t }));

test('journal: edits survive the feed and a fresh import', () => {
  const d = dress({ ...blank('sam', 'Sam'), entries: [e({ title: 'Seen' }), e({ title: 'Gone' }), e({ title: 'Moved' })] });
  put(d, { ...d.entries[0], rating: 5, note: 'Mine' }, d.entries[0]);
  drop(d, d.entries.find(x => x.title === 'Gone'));
  const m = d.entries.find(x => x.title === 'Moved'); put(d, { ...m, date: '2026-12-01' }, m);
  put(d, e({ title: 'Only here' })); d.lists.push({ id: 'l1', name: 'L', films: [{ title: 'Seen', year: 2010 }] });
  const feed = { name: 'Sam', entries: ['Seen', 'Gone', 'Moved'].map(title => e({ title, rating: 1 })) };
  for (const out of [merge(d, feed), adopt({ id: 'sam', name: 'Sam', entries: feed.entries }, d)]) {
    assert.deepEqual(out.entries.map(x => x.title).sort(), ['Moved', 'Only here', 'Seen']);
    const s = out.entries.find(x => x.title === 'Seen'); assert.equal(s.rating, 5); assert.equal(s.note, 'Mine');
    assert.equal(out.entries.find(x => x.title === 'Moved').date, '2026-12-01'); assert.equal(out.lists.length, 1);
  }
  const back = dress(JSON.parse(JSON.stringify(plainCopy(d)))); assert.equal(back.entries.length, 3); assert.equal(back.entries.find(x => x.note).note, 'Mine');
});

test('journal: a refused lookup is asked again, a real miss waits', () => {
  const d = dress({ ...blank('a', 'A'), entries: [e({ title: 'Found' }), e({ title: 'Refused' }), e({ title: 'Missing' })] });
  const q = unknown(d, d.entries); assert.equal(q.length, 3);
  learn(d, q, [{ p: 'https://upload.wikimedia.org/wikipedia/en/a.jpg', l: ['Tamil'], g: ['Action'] }, undefined, null]);
  assert.deepEqual(unknown(d, d.entries).map(f => f.title), ['Refused']);
  assert.deepEqual(d.entries[0].lang, ['Tamil']);
});

test('top ten: a hand-made order wins and may hold films outside the diary', () => {
  const s = compute([e({ title: 'A', year: 2026, rating: 5 }), e({ title: 'B', year: 2026, rating: 1 })]);
  const t = topOf({ tops: { 2026: [{ title: 'B', year: 2026 }, { title: 'Old', year: 1999 }, { title: 'Z', year: 2026 }] } }, s, '2026');
  assert.deepEqual(t.map(f => f.title), ['B', 'Z']); assert.equal(t[0].rating, 1); assert.equal(t[1].date, undefined);
});
test('top ten: a year ranks only films released that year', () => {
  const s = compute([e({ title: 'Classic', year: 1950, rating: 5 }), ...Array.from({ length: 12 }, (_, i) => e({ title: 'n' + i, year: 2026, rating: 3 })), e({ title: 'Best', year: 2026, rating: 4.5 })]);
  const t = topOf({ tops: {} }, s, '2026'); assert.equal(t.length, 10); assert.equal(t[0].title, 'Best'); assert.ok(t.every(f => f.year === 2026));
  assert.equal(topOf({ tops: { 2026: [{ title: 'Classic', year: 1950 }] } }, s, '2026')[0].title, 'Best');
  assert.equal(topOf({ tops: {} }, s, undefined)[0].title, 'Classic'); assert.deepEqual(topOf({ tops: {} }, null, '2026'), []);
});

test('film facts: titles match on year and spelling, not on wishful thinking', () => {
  const page = (title, year, ...more) => ({ title, categories: cats(`${year} films`, ...more) });
  const yes = [['HIT: The 2nd Case', 2022, 'HIT: The Second Case'], ['Boss Engira Baskaran', 2010, 'Boss Engira Bhaskaran'], ['Kantara - A Legend: Chapter 1', 2025, 'Kantara: Chapter 1'], ['Demon Slayer -Kimetsu no Yaiba- The Movie: Mugen Train', 2020, 'Demon Slayer: Kimetsu no Yaiba – The Movie: Mugen Train']];
  for (const [t, y, p] of yes) assert.ok(same({ title: t, year: y }, page(p, y)), t);
  assert.ok(!same({ title: 'Drishyam', year: 2013 }, page('Drishyam 2', 2013))); assert.ok(!same({ title: 'Heat', year: 1995 }, page('Heat (film)', 1972))); assert.ok(!same({ title: 'Alien', year: 1979 }, page('Aliens', 1979)));
  const f = factsOf({ title: 'X', categories: cats('2024 films', '2024 Tamil-language films', 'Fictional-language films', 'Indian action thriller films', 'Films about war', '2020s Hindi-language films') });
  assert.deepEqual(f, { p: null, l: ['Tamil', 'Hindi'], g: ['Action', 'Thriller'] });
  assert.equal(toFilm({ title: 'Conclave (soundtrack)', description: '2024 film score', categories: cats('2024 soundtrack albums') }), null);
  const c = toFilm({ title: 'Conclave (film)', description: '2024 film by Edward Berger', categories: cats('2024 films') }); assert.deepEqual([c.title, c.year, c.by], ['Conclave', 2024, 'Edward Berger']);
});

test('badges: earned once, never on an empty journal; automatic playlists need three films', () => {
  assert.ok(progress(blank('x', 'X')).every(b => !b.got && b.goal > 0));
  const d = dress({ ...blank('x', 'X'), entries: [e({ rating: 5, at: 'cinema', note: 'n' }), e({ title: 'B', like: true }), e({ title: 'C', like: true })] });
  const won = award(d, '2026-12-31').map(b => b.id); for (const id of ['open', 'five', 'cinema', 'note', 'double']) assert.ok(won.includes(id), id);
  assert.equal(award(d, '2026-12-31').length, 0); assert.ok(!won.includes('ten'));
  assert.equal(autoLists(compute(d.entries)).length, 0);
});

test('journal: importing into a journal without an account never drops a film', () => {
  const here = dress({ ...blank('my-sam', 'Sam'), local: true, entries: [e({ title: 'Kept' }), e({ title: 'Both', note: 'Mine' })] });
  const out = adopt({ id: 'sam', name: 'Sam', entries: [e({ title: 'Both' }), e({ title: 'New' })] }, here);
  assert.deepEqual(out.entries.map(x => x.title).sort(), ['Both', 'Kept', 'New']); assert.equal(out.entries.find(x => x.title === 'Both').note, 'Mine');
});

const { join } = await import('../public/store.js');
test('accounts: two devices’ changes are both kept', () => {
  const base = () => dress({ ...blank('my-a', 'A', true), entries: [e({ title: 'Old' }), e({ title: 'Cut on laptop' }), e({ title: 'Cut on phone' })] });
  const lap = base(), pho = base();
  drop(lap, lap.entries.find(x => x.title === 'Cut on laptop')); put(lap, e({ title: 'From laptop' })); lap.lists.push({ id: 'l', name: 'L', films: [] }); lap.badges = { open: '2026-02-02' };
  drop(pho, pho.entries.find(x => x.title === 'Cut on phone')); put(pho, { ...pho.entries[0], note: 'Phone note' }, pho.entries[0]); pho.badges = { open: '2026-01-01' }; pho.tops = { 2026: [{ title: 'Old', year: 2010 }] };
  for (const j of [join(lap, pho), join(pho, lap)]) {
    assert.deepEqual(j.entries.map(x => x.title).sort(), ['From laptop', 'Old']); assert.equal(j.entries.find(x => x.title === 'Old').note, 'Phone note');
    assert.equal(j.lists.length, 1); assert.equal(j.badges.open, '2026-01-01'); assert.equal(j.tops[2026].length, 1);
  }
});
test('accounts: a journal kept without an account moves in whole and brings its Letterboxd ID', () => {
  const g = dress({ ...blank('sam', 'Sam'), entries: [e({ title: 'A' }), e({ title: 'B', note: 'n' })], lists: [{ id: 'l', name: 'L', films: [] }] });
  const j = join(blank('my-sam9', 'sam9', true), g); assert.deepEqual([j.id, j.name, j.local, j.entries.length, j.lists.length], ['sam', 'Sam', false, 2, 1]);
});
test('journal: editing or removing a viewing after a refresh touches that one only', () => {
  const d = dress({ ...blank('a', 'A'), entries: [e({ title: 'A' }), e({ title: 'B' })] }), held = { ...d.entries[0] };
  put(d, { ...held, rating: 5 }, held); assert.deepEqual(d.entries.map(x => x.title).sort(), ['A', 'B']); drop(d, { ...held }); assert.deepEqual(d.entries.map(x => x.title), ['B']); drop(d, held); assert.equal(d.entries.length, 1);
});
