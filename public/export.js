// Reads a Letterboxd data export (the ZIP, or diary.csv on its own) entirely in the browser.
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

async function unzip(buf) {
  const v = new DataView(buf), td = new TextDecoder(), out = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const nl = v.getUint16(p + 28, true), path = td.decode(new Uint8Array(buf, p + 46, nl));
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), at = v.getUint32(p + 42, true);
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    // The export also holds deleted/ and orphaned/ copies, which are not the live diary.
    const m = !/(^|\/)(deleted|orphaned)\//.test(path) && path.match(/(?:^|\/)(diary\.csv|profile\.csv|likes\/films\.csv)$/);
    if (!m) continue;
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const raw = new Blob([new Uint8Array(buf, start, size)]);
    out[m[1]] = await new Response(method ? raw.stream().pipeThrough(new DecompressionStream('deflate-raw')) : raw).text();
  }
  return out;
}

export async function readExport(file) {
  const buf = await file.arrayBuffer();
  const zip = new Uint8Array(buf, 0, Math.min(2, buf.byteLength)).join() === '80,75';
  const f = zip ? await unzip(buf) : { 'diary.csv': new TextDecoder().decode(buf) };
  const liked = new Set(parseCSV(f['likes/films.csv'] || '').map(r => r.Name + '|' + r.Year));
  const profile = parseCSV(f['profile.csv'] || '')[0] || {};
  const entries = parseCSV(f['diary.csv'] || '')
    .filter(r => r.Name && /^\d{4}-\d\d-\d\d$/.test(r['Watched Date']))
    .map(r => ({
      title: r.Name, year: +r.Year || null, date: r['Watched Date'], rating: +r.Rating || null,
      like: liked.has(r.Name + '|' + r.Year), rewatch: r.Rewatch === 'Yes', poster: null,
    }));
  if (!entries.length) throw new Error('no diary');
  const id = profile.Username || (file.name || '').match(/^letterboxd-(\w+?)-\d{4}-/)?.[1] || '';
  return { id, name: profile['Given Name'] || id || 'You', entries };
}
