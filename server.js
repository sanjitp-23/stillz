import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseFeed } from './feed.js';
import { openAccounts, DATA } from './accounts.js';

const PORT = process.env.PORT || 4173, HOST = process.env.HOST || '127.0.0.1';
const FILES = Object.fromEntries([['/style.css', 'text/css'], ['/journal.css', 'text/css'], ...['app', 'ui', 'slides', 'share', 'games', 'stats', 'store', 'export', 'posters', 'journal', 'badges', 'account', 'logo'].map(n => [`/${n}.js`, 'text/javascript'])]);
const accounts = openAccounts(DATA, { proxy: !!process.env.PROXY });
const TTL = 5 * 60e3, cache = new Map();

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

// Posters are kept in memory (up to 80 MB) and fetched a few at a time. Image hosts turn away
// bursts, so a refusal is waited out and tried again.
const pics = new Map(), inflight = new Map(), waiting = [];
let picBytes = 0, active = 0;
const pause = ms => new Promise(r => setTimeout(r, ms));
const slot = () => active < 4 ? (active++, Promise.resolve()) : new Promise(r => waiting.push(r));
const free = () => { const next = waiting.shift(); next ? next() : active--; };

async function download(url) {
  await slot();
  try {
    for (let tries = 0; ; tries++) {
      const r = await fetch(url, { redirect: 'error', headers: { 'user-agent': 'stillz/0.3 (personal project)' }, signal: AbortSignal.timeout(12e3) });
      if ((r.status === 429 || r.status === 503) && tries < 4) {
        await r.body?.cancel();
        await pause(Math.min(8e3, (+r.headers.get('retry-after') || 0) * 1e3 || 600 * 2 ** tries));
        continue;
      }
      const type = r.headers.get('content-type') || '';
      if (!r.ok || !/^image\/(jpeg|png|webp|gif)/.test(type)) throw new Error(`poster ${r.status}`);
      const pic = { type, data: Buffer.from(await r.arrayBuffer()) };
      pics.set(url, pic); picBytes += pic.data.length;
      while (picBytes > 80e6) { const [k, v] = pics.entries().next().value; pics.delete(k); picBytes -= v.data.length; }
      return pic;
    }
  } finally { free(); }
}
async function image(res, url) {
  let job = inflight.get(url);
  if (!pics.has(url) && !job) inflight.set(url, job = download(url).finally(() => inflight.delete(url)));
  const pic = pics.get(url) || await job;
  res.writeHead(200, { 'content-type': pic.type, 'cache-control': 'public, max-age=604800', 'x-content-type-options': 'nosniff' });
  res.end(pic.data);
}

async function member(id) {
  const key = id.toLowerCase(), hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const r = await fetch(`https://letterboxd.com/${key}/rss/`, { signal: AbortSignal.timeout(12e3) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Letterboxd answered ${r.status}`);
  const data = { id: key, ...parseFeed(await r.text()) };
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), data });
  return data;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname;
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('x-frame-options', 'DENY'); res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
  try {
    if (await accounts.handle(req, res, p)) return;
    if (req.method !== 'GET') return json(res, 405, { error: 'method' });

    const m = p.match(/^\/api\/u\/([A-Za-z0-9_]{1,30})$/);
    if (m) {
      const data = await member(m[1]);
      return data ? json(res, 200, data) : json(res, 404, { error: 'missing' });
    }

    // Posters come through here so the share image can be drawn on a canvas.
    // The host is fixed and redirects are refused, so this can't fetch anything else.
    if (/^\/img\/(resized|static)\/[\w./-]+\.(jpg|png|webp)$/.test(p) && !p.includes('..')) {
      return await image(res, 'https://a.ltrbxd.com' + p.slice(4) + url.search);
    }
    if (FILES[p]) {
      res.writeHead(200, { 'content-type': FILES[p] + '; charset=utf-8', 'cache-control': 'no-cache' });
      return res.end(await readFile(new URL('./public' + p, import.meta.url)));
    }
    if (/^\/[A-Za-z0-9_]{0,30}$/.test(p)) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
      return res.end(await readFile(new URL('./public/index.html', import.meta.url)));
    }
    json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(p, e.message);
    if (!res.headersSent) json(res, 502, { error: 'upstream' }); else res.end();
  }
}).listen(PORT, HOST, () => console.log(`Stillz is on http://localhost:${PORT}`));
