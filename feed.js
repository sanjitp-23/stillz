const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
  e[0] !== '#' ? NAMED[e.toLowerCase()]
    : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)));

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].trim()) : null;
};

// Turns a member's RSS feed into diary entries. Lists share the feed and are skipped.
export function parseFeed(xml) {
  const name = (tag(xml, 'title') || '').replace(/^Letterboxd - /, '');
  const seen = new Set(), entries = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = tag(item, 'letterboxd:filmTitle'), date = tag(item, 'letterboxd:watchedDate');
    if (!title || !date) continue;
    const year = +tag(item, 'letterboxd:filmYear') || null;
    const key = `${title}|${year}|${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const img = item.match(/<img src="https:\/\/a\.ltrbxd\.com(\/[^"]+)"/);
    entries.push({
      title, year, date,
      rating: +tag(item, 'letterboxd:memberRating') || null,
      like: tag(item, 'letterboxd:memberLike') === 'Yes',
      rewatch: tag(item, 'letterboxd:rewatch') === 'Yes',
      poster: img ? '/img' + decode(img[1]) : null,
    });
  }
  return { name, entries };
}
