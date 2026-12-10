const { chromium } = require('playwright');
const { W, H, FLOORS } = require('./plan.cjs');
const S = 34, PAD = 60, TOP = 70;
const COL = { room: ['#3b3a33', '#8a826f'], hall: ['#2c3a2f', '#6f8f72'], stair: ['#2c3550', '#7f97d6'], lock: ['#3a2323', '#a05a50'], void: ['#1a1a1a', '#333'], out: ['#000', '#555'] };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function txt(x, y, s, size, fill, anchor = 'middle', weight = 400) {
  const ls = String(s).split('\n'); const y0 = y - (ls.length - 1) * size * 0.6;
  return ls.map((l, i) => `<text x="${x}" y="${y0 + i * size * 1.2}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="middle" font-weight="${weight}">${esc(l)}</text>`).join('');
}
function svg(F) {
  const w = W * S + PAD * 2, h = H * S + TOP + PAD + 70;
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="WenQuanYi Zen Hei"><rect width="100%" height="100%" fill="#141311"/>`;
  o += txt(PAD, 32, F.name, 28, '#e6e0d4', 'start', 700);
  const X = x => PAD + x * S, Y = y => TOP + y * S;
  // 格線
  for (let i = 0; i <= W; i++) o += `<line x1="${X(i)}" y1="${Y(0)}" x2="${X(i)}" y2="${Y(H)}" stroke="#222" stroke-width="1"/>`;
  for (let j = 0; j <= H; j++) o += `<line x1="${X(0)}" y1="${Y(j)}" x2="${X(W)}" y2="${Y(j)}" stroke="#222" stroke-width="1"/>`;
  const ORD = { void: 0, room: 1, lock: 1, hall: 2, stair: 3 };
  for (const r of [...F.rooms].sort((a, b) => ORD[a.k] - ORD[b.k])) {
    const [x, y, ww, hh] = r.r, [fill, st] = COL[r.k];
    o += `<rect x="${X(x)}" y="${Y(y)}" width="${ww * S}" height="${hh * S}" fill="${fill}" stroke="${r.tag === 'hint' ? '#c08ae0' : st}" stroke-width="${r.tag === 'hint' ? 4 : 2}" ${r.k === 'void' ? 'stroke-dasharray="8 6"' : ''}/>`;
    if (r.k === 'lock') o += `<text x="${X(x + ww) - 6}" y="${Y(y) + 16}" font-size="14" fill="#e07a6a" text-anchor="end">鎖</text>`;
    const size = Math.min(17, Math.max(12, Math.min(ww, hh) * 4.2));
    o += txt(X(x + ww / 2), Y(y + hh / 2), r.n, size, r.k === 'void' ? '#777' : '#e6e0d4');
  }
  // 外牆
  o += `<rect x="${X(0)}" y="${Y(0)}" width="${W * S}" height="${H * S}" fill="none" stroke="#d8d0bc" stroke-width="4"/>`;
  if (F.route.length) o += `<polyline points="${F.route.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')}" fill="none" stroke="#5fd07a" stroke-width="5" stroke-linejoin="round" stroke-dasharray="14 8" opacity=".9"/>` +
    `<circle cx="${X(F.route[0][0])}" cy="${Y(F.route[0][1])}" r="9" fill="#5fd07a"/>` +
    `<polygon points="${(() => { const a = F.route.at(-2), b = F.route.at(-1), ang = Math.atan2(b[1] - a[1], b[0] - a[0]); const p = (d, t) => `${X(b[0]) + Math.cos(ang + t) * d},${Y(b[1]) + Math.sin(ang + t) * d}`; return [p(14, 0), p(14, 2.5), p(14, -2.5)].join(' ') })()}" fill="#5fd07a"/>`;
  const MC = { item: '#f0c050', door: '#8fd0ff', lock: '#e07a6a', out: '#9a9286' };
  for (const m of F.marks) { o += `<circle cx="${X(m.p[0])}" cy="${Y(m.p[1])}" r="6" fill="${MC[m.c]}"/>` + txt(X(m.p[0]), Y(m.p[1]) + 20, m.t, 14, MC[m.c]); }
  // 方位與圖例
  o += txt(X(W) + 30, Y(0) + 10, '北', 16, '#9a9286') + txt(X(4), Y(H) + 44, '↓ 南：大街', 18, '#9a9286');
  const lg = [['#5fd07a', '綠線：第一次造訪路線'], ['#e07a6a', '鎖：第一次進不去'], ['#c08ae0', '紫框：伏筆'], ['#f0c050', '黃點：物品、敵人'], ['#7f97d6', '藍：樓梯']];
  lg.forEach(([c, t], i) => { o += `<rect x="${PAD + i * 250}" y="${h - 34}" width="16" height="16" fill="${c}"/>` + txt(PAD + i * 250 + 24, h - 26, t, 16, '#cfc8b8', 'start'); });
  o += txt(X(W), 32, `一格約 1.5 公尺　${W}×${H} 格`, 16, '#9a9286', 'end');
  return o + '</svg>';
}
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 1 });
  for (const F of FLOORS) {
    const s = svg(F), m = s.match(/width="(\d+)" height="(\d+)"/);
    await p.setViewportSize({ width: +m[1], height: +m[2] });
    await p.setContent(`<html><body style="margin:0">${s}</body></html>`);
    await p.screenshot({ path: `${process.argv[2]}/hotel-${F.id}.png` });
  }
  await b.close();
})();
