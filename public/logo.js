// The Stillz mark: one strip of film folded into a Z, perforated along both outer edges.
// Drawn on a 100 by 100 grid. The fold in the middle sits in shade.
const TOP = [[4, 6], [96, 6], [96, 36], [4, 36]], LOW = [[4, 64], [96, 64], [96, 94], [4, 94]], FOLD = [[56, 36], [96, 36], [44, 64], [4, 64]];
const HOLES = [11, 29, 47, 65, 83], SIZE = [9, 7.5], ROWS = [11.5, 81];
const path = p => 'M' + p.map(a => a.join(' ')).join('L') + 'Z';
let n = 0;
export function mark() {
  const id = 'perf' + ++n, row = (y, k) => `<g class="run r${k}">${[-7, ...HOLES, 101].map(x => `<rect x="${x}" y="${y}" width="${SIZE[0]}" height="${SIZE[1]}" rx="2"/>`).join('')}</g>`;
  return `<svg class="mark" viewBox="0 0 100 100" aria-hidden="true"><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path fill="#fff" d="M0 0H100V100H0Z"/>${ROWS.map(row).join('')}</mask><path class="fold" d="${path(FOLD)}"/><g mask="url(#${id})"><path class="bar" d="${path(TOP)}"/><path class="bar low" d="${path(LOW)}"/></g></svg>`;
}
document.querySelectorAll('.brand').forEach(b => { b.innerHTML = `<span aria-hidden="true">still</span>${mark()}`; });

// The same logo on a canvas. Right edge at x, baseline at y, h tall.
export function drawLogo(g, x, y, h, colour, z = colour) {
  const at = ([a, b]) => [x - h + a * h / 100, y - h + b * h / 100 + h * .06];
  const shape = p => p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...at(q)));
  g.save(); g.fillStyle = z; g.beginPath(); shape(TOP); g.closePath(); shape(LOW); g.closePath();
  for (const r of ROWS) for (const c of HOLES) { const [a, b] = at([c, r]); g.roundRect(a, b, SIZE[0] * h / 100, SIZE[1] * h / 100, h * .02); }
  g.fill('evenodd'); g.globalAlpha = .66; g.beginPath(); shape(FOLD); g.fill(); g.globalAlpha = 1;
  g.fillStyle = colour; g.font = `900 ${h * 1.12}px Anybody, sans-serif`; g.fontStretch = 'extra-condensed'; g.textAlign = 'right'; g.fillText('still', x - h * 1.02, y); g.restore();
}
