// Runs Stillz on a computer or an ordinary server. On Vercel, api/index.js is used instead.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { answer, json } from './site.js';

const PORT = process.env.PORT || 4173, HOST = process.env.HOST || '127.0.0.1';
const FILES = Object.fromEntries([['/style.css', 'text/css'], ['/journal.css', 'text/css'], ...['app', 'ui', 'slides', 'share', 'games', 'stats', 'store', 'export', 'posters', 'journal', 'badges', 'account', 'logo'].map(n => [`/${n}.js`, 'text/javascript'])]);

http.createServer(async (req, res) => {
  if (await answer(req, res)) return;
  const p = new URL(req.url, 'http://x').pathname, type = FILES[p] || (/^\/[A-Za-z0-9_]{0,30}$/.test(p) && 'text/html');
  if (!type) return json(res, 404, { error: 'not found' });
  try {
    const body = await readFile(new URL('./public' + (FILES[p] ? p : '/index.html'), import.meta.url));
    res.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-cache' }); res.end(body);
  } catch (e) { console.error(p, e.message); json(res, 500, { error: 'broken' }); }
}).listen(PORT, HOST, () => console.log(`Stillz is on http://localhost:${PORT}`));
