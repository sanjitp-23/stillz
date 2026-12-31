import { DAYS } from './stats.js';
export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const INK = '#14181c', C = { orange: '#ff8000', green: '#00e054', blue: '#40bcf4', white: '#fff', ink: INK };
const TILES = ['#c2410c', '#0f766e', '#1d4ed8', '#9d174d', '#4d7c0f', '#7c2d12'];

export const stars = r => r ? '★'.repeat(r) + (r % 1 ? '½' : '') : '';
export const nice = (d, y) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC', ...(y && { year: 'numeric' }) });
export const range = s => s.first === s.last ? nice(s.last, 1) : `${nice(s.first, s.first.slice(0, 4) !== s.last.slice(0, 4))} to ${nice(s.last, 1)}`;
export const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
export const words = t => t.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');
export const tile = t => TILES[[...t].reduce((a, c) => a + c.charCodeAt(0), 0) % TILES.length];

/* Posters start as a coloured title card and fade in when their picture arrives. Wikipedia asks
   clients not to load in bursts, so pictures come eight at a time, newest request first. */
const got = new Set(), lost = new Set(), jobs = new Map(), line = [];
let busy = 0;
// Slides are written before their pictures land, so a picture may already be here, or known to be missing.
const settle = (el, late) => {
  const url = el.dataset.src;
  if (got.has(url)) { el.src = url; el.removeAttribute('data-src'); if (late) el.classList.add('late'); }
  else if (lost.has(url)) el.remove();
  else fetchArt(url, true);
};
const pump = () => {
  while (busy < 8 && line.length) {
    const url = line.pop(), job = jobs.get(url), im = new Image(); busy++;
    im.crossOrigin = 'anonymous';
    const end = ok => {
      busy--;
      if (!ok && !job.again) { job.again = 1; setTimeout(() => { line.unshift(url); pump(); }, 4000); return pump(); }
      (ok ? got : lost).add(url); jobs.delete(url);
      document.querySelectorAll('img[data-src]').forEach(el => { if (el.dataset.src === url) settle(el, true); });
      job.done(ok); pump();
    };
    im.onload = () => end(true); im.onerror = () => end(false); im.src = url;
  }
};
export function fetchArt(url, soon) {
  if (!url || got.has(url) || lost.has(url)) return Promise.resolve();
  let job = jobs.get(url);
  if (!job) { job = {}; job.promise = new Promise(r => { job.done = r; }); jobs.set(url, job); soon ? line.push(url) : line.unshift(url); pump(); }
  else if (soon && line.includes(url)) { line.splice(line.indexOf(url), 1); line.push(url); }
  return job.promise;
}
new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) n.querySelectorAll?.('img[data-src]').forEach(el => settle(el)); }).observe(document, { childList: true, subtree: true });
export const poster = (e, style = '', lazy) => `<div class="poster${e.poster?.endsWith('#wide') ? ' wide' : ''}" style="--tile:${tile(e.title)};${style}"><span>${esc(e.title)}</span>${e.poster && !lost.has(e.poster) ? `<img crossorigin="anonymous" ${got.has(e.poster) ? 'src' : lazy ? 'data-lazy' : 'data-src'}="${esc(e.poster)}" alt="" draggable="false">` : ''}</div>`;

// Long pages only ask for the pictures that are about to be seen.
const sight = new IntersectionObserver(list => list.forEach(x => { if (!x.isIntersecting) return; const el = x.target; sight.unobserve(el); el.dataset.src = el.dataset.lazy; el.removeAttribute('data-lazy'); settle(el); }), { rootMargin: '300px' });
export const lazy = root => root.querySelectorAll('img[data-lazy]').forEach(el => sight.observe(el));

// Fills a width by stretching the typeface first, and only then changing its size.
export function fit(el, width, height, text = el.textContent) {
  const probe = document.createElement('span');
  probe.textContent = text || ' ';
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:900 100px Anybody,sans-serif';
  document.body.append(probe);
  const at = w => { probe.style.fontVariationSettings = `"wdth" ${w}`; return probe.getBoundingClientRect().width / 100; };
  let lo = 50, hi = 150, size = height;
  if (at(150) * height <= width) lo = 150;
  else if (at(50) * height >= width) { lo = 50; size = width / at(50); }
  else for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; at(m) * height > width ? hi = m : lo = m; }
  probe.remove();
  el.style.fontSize = size + 'px';
  el.style.fontVariationSettings = `"wdth" ${lo}`;
}

export function count(el, from, to, ms, fmt = Math.round) {
  if (calm.matches) return void (el.textContent = fmt(to));
  const t0 = performance.now();
  (function tick(t) {
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    el.textContent = fmt(from + (to - from) * (1 - (1 - p) ** 4));
    if (p < 1 && el.isConnected) requestAnimationFrame(tick);
  })(t0);
}

export const wait = ms => new Promise(r => setTimeout(r, calm.matches ? Math.min(ms, 900) : ms));
export const say = t => { $('#live').textContent = t; };
export const dayName = d => DAYS[new Date(d + 'T00:00:00Z').getUTCDay()];

// A handful of stars thrown from a point.
export function burst(x, y, host = document.body) {
  if (calm.matches) return;
  const hues = [C.orange, C.green, C.blue, '#fff'];
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span'), a = (i / 26) * 6.283 + Math.random() * .3, r = 120 + Math.random() * 220;
    s.className = 'spark'; s.textContent = '★'; s.setAttribute('aria-hidden', 'true');
    s.style.cssText = `left:${x}px;top:${y}px;color:${hues[i % 4]};font-size:${16 + Math.random() * 30}px`;
    host.append(s);
    const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    s.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: `translate(${dx}px,${dy - 60}px) scale(1) rotate(${dx}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${dx * 1.15}px,${dy + 260}px) scale(.6) rotate(${dx * 2}deg)`, opacity: 0 }],
      { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => s.remove();
  }
}

/* ---------- colour taken from a poster ---------- */
const hues = new Map();
const light = (r, g, b) => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const rgb = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
const pair = (h, s) => {
  const vivid = s < .3 ? s : Math.max(.88, s), rich = s < .3 ? s : Math.max(.8, s);
  // Deep enough for white text, and bright enough for ink text.
  let a = .5, b = .5; while (light(...rgb(h, rich, a)) > .165) a -= .01; while (light(...rgb(h, vivid, b)) < .4) b += .01;
  return { deep: `rgb(${rgb(h, rich, a)})`, pop: `rgb(${rgb(h, vivid, b)})` };
};
const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const x = Math.max(r, g, b), n = Math.min(r, g, b), d = x - n, l = (x + n) / 2; return [d ? 60 * (x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
const plainHue = e => { const n = parseInt(tile(e.title).slice(1), 16), [h, s] = hsl(n >> 16, n >> 8 & 255, n & 255); return pair(h, Math.min(s, .8)); };
export const hueOf = e => hues.get(e.poster) || plainHue(e);
export async function tint(e) {
  if (!e.poster || hues.has(e.poster)) return hueOf(e);
  await fetchArt(e.poster, true);
  if (!got.has(e.poster)) return hueOf(e);
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = e.poster; await im.decode();
    const g = Object.assign(document.createElement('canvas'), { width: 24, height: 36 }).getContext('2d'); g.drawImage(im, 0, 0, 24, 36);
    const px = g.getImageData(0, 0, 24, 36).data, bins = Array.from({ length: 18 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 4) { const [h, s, l] = hsl(px[i], px[i + 1], px[i + 2]), w = s * (1 - Math.abs(2 * l - 1)); if (w < .08) continue; const b = bins[Math.floor(h / 20) % 18]; b[0] += w; b[1] += w * h; b[2] += w * s; b[3]++; }
    const best = bins.reduce((a, b) => b[0] > a[0] ? b : a);
    // Black and white posters have no hue worth using, so they get a quiet blue-grey.
    hues.set(e.poster, best[0] > 12 ? pair(best[1] / best[0], Math.max(.45, Math.min(.85, best[2] / best[0]))) : pair(210, .22));
  } catch {}
  return hueOf(e);
}

/* ---------- the collectible card ---------- */
export const card = (e, { rank = '', line = '', style = '' } = {}) => { const h = hueOf(e); return `<div class="holo" data-hue="${esc(e.poster || '')}" style="--pop:${h.pop};--deep:${h.deep};${style}">${poster(e)}<div class="foot">${rank ? `<b>${rank}</b>` : ''}<span><strong>${esc(e.title)}</strong><em>${line || stars(e.rating) || e.year || ''}</em></span></div><i class="foil"></i></div>`; };
export const paintCards = (root, list) => list.forEach(e => e && tint(e).then(h => root.querySelectorAll('.holo').forEach(c => { if (e.poster && c.dataset.hue === e.poster) { c.style.setProperty('--pop', h.pop); c.style.setProperty('--deep', h.deep); } })));
