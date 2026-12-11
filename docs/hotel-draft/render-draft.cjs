// 畫草案平面圖：node docs/hotel-draft/render-draft.cjs <輸出目錄>
const { chromium } = require('playwright');
const { W, H, FLOORS } = require('./plan-draft.cjs');
const S = 38, PAD = 50, TOP = 70;
const COL = { room: ['#3b3a33', '#8a826f'], hall: ['#2c3a2f', '#6f8f72'], stair: ['#2c3550', '#7f97d6'], lock: ['#3a2323', '#a05a50'], void: ['#1a1a1a', '#444'], out: ['#22303a', '#5f7f8f'] };
const DC = { open: '#7fe08f', closed: '#e6e0d4', lock: '#e0503a', block: '#e0503a', oneway: '#ffb040', exit: '#40d0ff' };
const PC = { look: '#cfc8b8', item: '#f0c050', hint: '#c08ae0' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const X = x => PAD + x * S, Y = y => TOP + y * S;
function txt(x, y, s, size, fill, anchor = 'middle', weight = 400) {
  const ls = String(s).split('\n'), y0 = y - (ls.length - 1) * size * 0.6;
  return ls.map((l, i) => `<text x="${x}" y="${y0 + i * size * 1.2}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle" font-weight="${weight}">${esc(l)}</text>`).join('');
}
function svg(F) {
  const w = W * S + PAD * 2, h = H * S + TOP + 120;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="WenQuanYi Zen Hei"><rect width="100%" height="100%" fill="#141311"/>`;
  o += txt(PAD, 34, F.name, 30, '#e6e0d4', 'start', 700) + txt(X(W), 34, '草案（未定案）　北在上，下方是大街', 18, '#9a9286', 'end');
  const ORD = { void: 0, out: 0, room: 1, lock: 1, hall: 2, stair: 3 };
  for (const r of [...F.rooms].sort((a, b) => ORD[a.k] - ORD[b.k])) {
    const [x, y, ww, hh] = r.r, [fill, st] = COL[r.k];
    o += `<rect x="${X(x)}" y="${Y(y)}" width="${ww * S}" height="${hh * S}" fill="${fill}" stroke="${r.tag === 'hint' ? '#c08ae0' : st}" stroke-width="${r.tag === 'hint' ? 5 : 3}" ${r.k === 'void' ? 'stroke-dasharray="8 6"' : ''}/>`;
    o += txt(X(x + ww / 2), Y(y + (hh > 10 ? 1.2 : hh / 2)), r.n, Math.min(19, Math.max(14, Math.min(ww, hh) * 4)), r.k === 'void' ? '#888' : '#e6e0d4');
  }
  for (const [x0, y0, x1, y1] of F.windows || []) o += `<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="#8fd0ff" stroke-width="7" opacity=".85"/>`;
  for (const [x0, y0, x1, y1] of F.open || []) o += `<line x1="${X(x0 - .5 * (y0 === y1))}" y1="${Y(y0 - .5 * (x0 === x1))}" x2="${X(x1 + .5 * (y0 === y1))}" y2="${Y(y1 + .5 * (x0 === x1))}" stroke="#2c3a2f" stroke-width="9"/>`;
  for (const [x0, y0, x1, y1] of F.counter || []) o += `<rect x="${X(x0 - .45)}" y="${Y(y0 - .3)}" width="${(x1 - x0 + .9) * S}" height="${.6 * S}" fill="#6a4c34" stroke="#a88a60"/>`;
  if (F.counter) o += txt(X(13.5), Y(14.9), '櫃檯', 14, '#a88a60');
  if (F.route.length) { const b = F.route.at(-1), a = F.route.at(-2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), p = (d, t) => `${X(b[0]) + Math.cos(ang + t) * d},${Y(b[1]) + Math.sin(ang + t) * d}`;
    o += `<polyline points="${F.route.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" fill="none" stroke="#5fd07a" stroke-width="5" stroke-linejoin="round" stroke-dasharray="14 8" opacity=".85"/><circle cx="${X(F.route[0][0])}" cy="${Y(F.route[0][1])}" r="10" fill="#5fd07a"/><polygon points="${[p(16, 0), p(14, 2.5), p(14, -2.5)].join(' ')}" fill="#5fd07a"/>`; }
  for (const d of F.doors || []) { const [x, y] = d.at; o += `<rect x="${X(x) - 13}" y="${Y(y) - 13}" width="26" height="26" rx="4" fill="#141311" stroke="${DC[d.s]}" stroke-width="4"/>`;
    const m = { lock: '鎖', block: '堵', oneway: '單', exit: '出' }[d.s]; if (m) o += txt(X(x), Y(y) + 1, m, 15, DC[d.s], 'middle', 700); }
  for (const [x, y] of F.enemies || []) o += `<path d="M${X(x) - 9} ${Y(y) - 9}L${X(x) + 9} ${Y(y) + 9}M${X(x) + 9} ${Y(y) - 9}L${X(x) - 9} ${Y(y) + 9}" stroke="#ff4030" stroke-width="5"/>`;
  for (const p of F.points || []) o += `<circle cx="${X(p.p[0])}" cy="${Y(p.p[1])}" r="17" fill="${PC[p.c]}"/>` + txt(X(p.p[0]), Y(p.p[1]) + 1, p.n.slice(2), 17, '#141311', 'middle', 700);
  o += `<rect x="${X(0)}" y="${Y(0)}" width="${W * S}" height="${H * S}" fill="none" stroke="#555" stroke-width="2" stroke-dasharray="4 6"/>`;
  const lg = [['#5fd07a', '綠線：第一次的路線'], ['#ff4030', '紅叉：感染者'], ['#f0c050', '黃圈：有東西可拿'], ['#cfc8b8', '白圈：調查'], ['#c08ae0', '紫：伏筆'], ['#e0503a', '紅框門：鎖／堵'], ['#ffb040', '橘框門：過去回不來'], ['#8fd0ff', '淺藍線：窗／玻璃']];
  lg.forEach(([c, t], i) => { const lx = PAD + (i % 4) * 380, ly = h - 78 + (i / 4 | 0) * 36; o += `<rect x="${lx}" y="${ly}" width="20" height="20" fill="${c}"/>` + txt(lx + 30, ly + 11, t, 20, '#cfc8b8', 'start'); });
  return o + '</svg>';
}
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 1 });
  for (const F of FLOORS) { const s = svg(F), m = s.match(/width="(\d+)" height="(\d+)"/);
    await p.setViewportSize({ width: +m[1], height: +m[2] }); await p.setContent(`<html><body style="margin:0">${s}</body></html>`);
    await p.screenshot({ path: `${process.argv[2]}/hotel-${F.id}.png` }); }
  await b.close();
})();
