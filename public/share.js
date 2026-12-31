import { range, tile, INK, C, hueOf, tint } from './ui.js';
import { drawLogo } from './logo.js';
import { numbers } from './slides.js';

const W = 1080, H = 1920;
async function sheet() {
  await document.fonts.load('900 100px Anybody');
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d');
  const font = (size, w = 900) => { g.font = `${w} ${size}px Anybody, sans-serif`; };
  // Shrinks to fit, and trims with an ellipsis only when it would become too small to read.
  const text = (t, x, y, size, w = 900, max = W - 280, min = 26) => {
    do font(size, w); while (g.measureText(t).width > max && (size -= 2) > min);
    if (g.measureText(t).width > max) { while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t = t.trimEnd() + '…'; }
    g.fillText(t, x, y);
  };
  const wrap = (t, x, y, max, step) => { let ln = ''; for (const w of t.split(' ')) { if (ln && g.measureText(ln + w).width > max) { g.fillText(ln, x, y); ln = ''; y += step; } ln += w + ' '; } g.fillText(ln, x, y); return y; };
  const art = (e, im, x, y, w, h, r) => {
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); g.fillStyle = tile(e.title); g.fillRect(x, y, w, h);
    if (im) { const wide = e.poster.endsWith('#wide'), k = wide ? w / im.width : Math.max(w / im.width, h / im.height); if (wide) { g.fillStyle = '#fff'; font(w * .12); wrap(e.title, x + w * .08, y + w * .18, w * .84, w * .14); } g.drawImage(im, x + (w - im.width * k) / 2, wide ? y + h - im.height * k : y + (h - im.height * k) / 2, im.width * k, im.height * k); }
    else { g.fillStyle = '#fff'; font(w * .14); wrap(e.title, x + w * .08, y + w * .2, w * .84, w * .16); }
    g.restore();
  };
  // The picture is one long frame: perforations down both sides, with the name and frame numbers printed between them.
  const sign = (colour, hole, z = colour) => {
    g.fillStyle = hole; for (let y = 22; y < H; y += 76) for (const x of [14, W - 50]) { g.beginPath(); g.roundRect(x, y, 36, 46, 9); g.fill(); }
    drawLogo(g, W - 80, H - 46, 64, colour, z); g.fillStyle = colour; g.textAlign = 'left'; font(30, 700);
    g.fillText('▸ 24   24A', 80, H - 50);
  };
  return { cv, g, font, text, wrap, art, sign };
}
const pics = list => Promise.all(list.map(async e => { if (!e.poster) return null; const i = new Image(); i.crossOrigin = 'anonymous'; i.src = e.poster; try { await i.decode(); return i; } catch { return null; } }));

export async function ticketImage(d) {
  const s = d.stats, { cv, g, font, text, wrap, art, sign } = await sheet(), trio = (d.top.length >= 3 ? d.top : s.list).slice(0, 3), imgs = await pics(trio);
  g.fillStyle = C.orange; g.fillRect(0, 0, W, H);
  g.fillStyle = INK; g.beginPath(); g.roundRect(80, 200, W - 160, 1520, 56); g.fill();
  g.fillStyle = '#fff';
  text(d.name, 140, 350, 110); text(d.full ? `${d.full}, wrapped` : range(s), 140, 420, 40, 600);
  trio.forEach((e, i) => art(e, imgs[i], 140 + i * 275, 490, 250, 375, 14));
  g.strokeStyle = '#ffffff60'; g.lineWidth = 6; g.setLineDash([22, 18]); g.beginPath(); g.moveTo(130, 960); g.lineTo(W - 130, 960); g.stroke();
  g.fillStyle = C.orange; for (const x of [80, W - 80]) { g.beginPath(); g.arc(x, 960, 34, 0, 7); g.fill(); }
  numbers(s, d.score).forEach(([v, l], i) => { g.fillStyle = [C.orange, C.green, C.blue][i]; text(String(v), 140 + i * 275, 1160, 130, 900, 245); g.fillStyle = '#fff'; text(l, 140 + i * 275, 1215, 38, 600, 245); });
  g.fillStyle = '#fff'; text('You are', 140, 1400, 44, 600); text(s.type.name, 140, 1510, 120);
  font(38, 600); wrap(s.type.why, 140, 1590, W - 290, 50); sign(INK, INK);
  return cv;
}

export async function tenImage(d) {
  await tint(d.top[0]);
  const { cv, g, text, art, sign } = await sheet(), top = d.top, imgs = await pics(top), hue = hueOf(top[0]);
  g.fillStyle = hue.deep; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; text(d.name, 80, 210, 120, 900, W - 160);
  g.fillStyle = '#ffffffe0'; text(d.sub || `top ${top.length}${d.full ? ' of ' + d.full : ''}`, 80, 300, d.sub ? 50 : 76, 900, W - 160);
  const h = 660, w = 440, x0 = 80, y0 = 370, gap = 14, sh = (h - 2 * gap) / 3, sw = sh * 2 / 3;
  art(top[0], imgs[0], x0, y0, w, h, 22);
  top.slice(1).forEach((e, i) => art(e, imgs[i + 1], x0 + w + 20 + (i % 3) * (sw + gap), y0 + Math.floor(i / 3) * (sh + gap), sw, sh, 10));
  top.forEach((e, i) => { const y = 1130 + i * 72; g.fillStyle = '#ffffffe0'; g.textAlign = 'right'; text(String(i + 1), 150, y, 54); g.textAlign = 'left'; g.fillStyle = '#fff'; text(e.title, 180, y, i ? 44 : 54, i ? 700 : 900, W - 260, 34); });
  sign('#fff', INK);
  return cv;
}
