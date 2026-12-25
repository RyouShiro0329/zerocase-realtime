// 1 樓家具擺法草圖 PNG：node tools/hotel/render-layout.cjs <輸出目錄>
// 房間、門、窗、敵人讀 plan.cjs 與 spec.cjs；家具讀 f1.cjs（尺寸照公尺換算，一格 1.9 公尺）
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const { build, GW } = require('./gen.cjs'), SPEC = require('./spec.cjs'), { SIZE, OBJECTS } = require('./f1.cjs');
const F = build(SPEC.floors.find(f => f.id === 'hotel_1f')), FURN = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/furn.json'), 'utf8'));
const S = 78, U = S / 1.9, T = (x, y) => x < 0 || x >= GW || y < 0 ? 'void' : F.tiles[y * GW + x] || 'void', ST = (x, y) => F.styles[y * GW + x];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const OLD = { armchair: '單人椅', floorlamp: '立燈', sidetable: '小桌', console: '邊桌', plantpot: '盆栽', vending: '販賣機', foodcart: '餐車', laundrycart: '布草車', hydrantbox: '滅火器箱', firebox: '消防栓', pcdesk: '電腦桌', officechair: '辦公椅', copier: '影印機', rug: '地毯', watercooler: '飲水機', lockers: '置物櫃', teaside: '茶水桌', bin: '垃圾桶', cabinet0: '矮櫃', chair0: '椅子', noticeboard: '公佈欄', stairup: '樓梯往上', meettable: '會議桌', sofa: '沙發' };
const MINI = new Set(['officechair', 'chair0', 'barstool', 'floorlamp', 'sidetable', 'plantpot', 'bin', 'firebox', 'watercooler', 'armchair', 'hydrantbox']);   // 小東西不標字，看圖例
const NOLAB = new Set(['bartable', 'podium', 'dvrrack']), BIG = { stairup: [4.5, 4.5, 0, '樓梯往上'], lockers: [1.9, .5, 0, '置物櫃'], hydrantbox: [.45, .18, 0, '滅火器箱'], officechair: [.6, .6, 0, '辦公椅'], vending: [1, .8, 0, '販賣機'] };
function size(mk) { if (BIG[mk]) return BIG[mk]; if (SIZE[mk]) return SIZE[mk]; const v = FURN[mk], b = Buffer.from(v.p, 'base64'), a = new Int16Array(b.buffer, b.byteOffset, b.length / 2); let x = 0, z = 0; for (let i = 0; i < a.length; i += 3) { x = Math.max(x, Math.abs(a[i])); z = Math.max(z, Math.abs(a[i + 2])); } return [x / 2000, z / 2000, 0, OLD[mk] || mk]; }
function svg(x0, z0, x1, z1, title) {
  const w = (x1 - x0) * S, h = (z1 - z0) * S + 190, X = x => (x - x0) * S, Z = z => 70 + (z - z0) * S; let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="WenQuanYi Zen Hei"><rect width="100%" height="100%" fill="#141311"/><text x="20" y="44" font-size="34" fill="#e6e0d4" font-weight="700">${title}</text><text x="${w - 20}" y="44" font-size="22" fill="#9a9286" text-anchor="end">北在上，下方是大街</text>`;
  const locked = SPEC.floors.find(f => f.id === 'hotel_1f') && require('./plan.cjs').FLOORS.find(f => f.id === '1F').rooms.filter(r => r.k === 'lock');
  for (let z = Math.floor(z0); z < z1; z++) for (let x = Math.floor(x0); x < x1; x++) { const t = T(x, z); if (t === 'void') continue; const L = locked.some(r => x > r.r[0] && x < r.r[0] + r.r[2] && z > r.r[1] && z < r.r[1] + r.r[3]); o += `<rect x="${X(x)}" y="${Z(z)}" width="${S + .5}" height="${S + .5}" fill="${L ? '#2a1c1c' : t === 'wood' ? '#3d3022' : '#36362f'}"/>`; }
  for (const r of locked) if (r.r[1] >= 6) o += `<text x="${X(r.r[0] + r.r[2] / 2 + .5)}" y="${Z(r.r[1] + r.r[3] / 2)}" font-size="22" fill="#a05a50" text-anchor="middle">${esc(r.n.split('\n')[0])}（鎖）</text>`;
  const wall = (x, z) => T(x, z) === 'wall', con = (x, z) => wall(x, z) || F.objects.some(d => d.kind === 'door' && d.x - 1 === x && d.y - 1 === z);
  for (let z = Math.floor(z0); z < z1; z++) for (let x = Math.floor(x0); x < x1; x++) if (wall(x, z)) { const win = ST(x, z) === 'window', c = win ? '#7fb6d8' : '#8a826f', a = .085; const seg = (p, q, r, s) => { o += `<rect x="${X(p)}" y="${Z(q)}" width="${(r - p) * S}" height="${(s - q) * S}" fill="${c}"/>`; };
    if (con(x - 1, z) || con(x + 1, z)) seg(x + (con(x - 1, z) ? 0 : .5 - a), z + .5 - a, x + (con(x + 1, z) ? 1 : .5 + a), z + .5 + a); if (con(x, z - 1) || con(x, z + 1)) seg(x + .5 - a, z + (con(x, z - 1) ? 0 : .5 - a), x + .5 + a, z + (con(x, z + 1) ? 1 : .5 + a)); }
  for (const d of F.objects) if (d.kind === 'door') { const H = wall(d.x - 2, d.y - 1) || wall(d.x, d.y - 1), cx = X(d.x - .5), cz = Z(d.y - .5), c = d.locked ? '#e0503a' : '#7fe08f'; o += `<rect x="${cx - (H ? S * .5 : 7)}" y="${cz - (H ? 7 : S * .5)}" width="${H ? S : 14}" height="${H ? 14 : S}" fill="#141311" stroke="${c}" stroke-width="4"/>`; }
  const lab = [];
  for (const q of OBJECTS) { const [w0, d0, , name] = size(q.mk), side = q.face === 'E' || q.face === 'W', ww = (side ? d0 : w0) * U, hh = (side ? w0 : d0) * U, x = X(q.px), z = Z(q.pz), flat = q.blocksMove === false, neu = !!SIZE[q.mk], roundQ = ['bartable', 'barstool', 'plantpot', 'floorlamp', 'sidetable', 'bin', 'flowertable'].includes(q.mk);
    if (q.px < x0 - 1 || q.px > x1 + 1 || q.pz < z0 - 1 || q.pz > z1 + 1) continue;
    const fill = flat ? (/rug|mat|podium/.test(q.mk) ? '#5a2a2a' : '#c99a4a') : q.mk === 'plantpot' ? '#4a7a48' : neu ? '#b98a4a' : '#8d8778', at = `fill="${fill}" fill-opacity="${flat ? .55 : .95}" stroke="#15130f" stroke-width="2"`;
    o += roundQ ? `<ellipse cx="${x}" cy="${z}" rx="${Math.max(7, ww / 2)}" ry="${Math.max(7, hh / 2)}" ${at}/>` : `<rect x="${x - ww / 2}" y="${z - hh / 2}" width="${ww}" height="${Math.max(5, hh)}" rx="4" ${at}/>`;
    if (!flat && /sofa|armchair|chair0|officechair/.test(q.mk)) { const t = 6, B = { N: [x - ww / 2, z - hh / 2, ww, t], S: [x - ww / 2, z + hh / 2 - t, ww, t], W: [x - ww / 2, z - hh / 2, t, hh], E: [x + ww / 2 - t, z - hh / 2, t, hh] }[q.face]; o += `<rect x="${B[0]}" y="${B[1]}" width="${B[2]}" height="${B[3]}" fill="#15130f" opacity=".6"/>`; }
    if (!MINI.has(q.mk) && !NOLAB.has(q.mk) && !/rug$/.test(q.mk)) lab.push([x, z, name, ww, hh, q.face]);
    if (q.no) lab.push(['no', x, z, q.no, ww, hh]); }
  for (const e of F.objects) if (e.kind === 'enemy') { const x = X(e.x - .5), z = Z(e.y - .5); o += `<path d="M${x - 14} ${z - 14}L${x + 14} ${z + 14}M${x + 14} ${z - 14}L${x - 14} ${z + 14}" stroke="#ff4030" stroke-width="7"/>`; }
  for (const l of lab) if (l[0] !== 'no') { const [x, z, name, ww, hh, face] = l, inside = ww > name.length * 19 && hh > 24, fs_ = 19, below = face === 'S' ? -1 : 1, side = !inside && hh > ww * 1.4; o += side ? `<text x="${x + (face === 'E' ? -ww / 2 - 5 : ww / 2 + 5)}" y="${z + 7}" font-size="${fs_}" fill="#f3ead6" text-anchor="${face === 'E' ? 'end' : 'start'}" stroke="#141311" stroke-width="4" paint-order="stroke">${name}</text>` : `<text x="${x}" y="${inside ? z + 7 : z + below * (hh / 2 + 16) + 6}" font-size="${fs_}" fill="${inside ? '#17140f' : '#f3ead6'}" text-anchor="middle" ${inside ? 'font-weight="700"' : 'stroke="#141311" stroke-width="4" paint-order="stroke"'}>${name}</text>`; }
  for (const l of lab) if (l[0] === 'no') { const [, x, z, no, ww, hh] = l, nx = x - (hh > 120 ? 0 : ww / 2 + 20), nz = z - (hh > 120 ? hh / 2 + 20 : 0); o += `<circle cx="${nx}" cy="${nz}" r="17" fill="#f0c050" stroke="#141311" stroke-width="3"/><text x="${nx}" y="${nz + 6}" font-size="18" fill="#141311" text-anchor="middle" font-weight="700">${no}</text>`; }
  const lg = [['#b98a4a', '新做的零件（圓形是酒吧圓桌、高腳椅）'], ['#8d8778', '沿用 2、3 樓的零件（沒標字的是椅子、小桌）'], ['#5a2a2a', '地毯、地墊、舞台（不擋路）'], ['#4a7a48', '盆栽'], ['#f0c050', '調查點編號（位置不變）'], ['#ff4030', '感染者（位置不變）'], ['#7fe08f', '開得了的門'], ['#e0503a', '鎖住的門']];
  lg.forEach(([c, t], i) => { const lx = 20 + (i % 3) * (w - 40) / 3, ly = h - 110 + (i / 3 | 0) * 34; o += `<rect x="${lx}" y="${ly}" width="22" height="22" fill="${c}"/><text x="${lx + 32}" y="${ly + 19}" font-size="21" fill="#cfc8b8">${t}</text>`; });
  return o + '</svg>';
}
(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  for (const [f, ...a] of [['1F-草圖-西半（大廳、櫃檯、辦公室、行李房）', 0, 6, 20.6, 29], ['1F-草圖-東半（電梯廳、樓梯、監控室、酒吧）', 19, 6, 41, 29]]) { const s = svg(...a, f.replace('1F-草圖-', '1 樓擺法草圖：').replace('.png', '')), m = s.match(/width="([\d.]+)" height="([\d.]+)"/); await pg.setViewportSize({ width: Math.ceil(+m[1]), height: Math.ceil(+m[2]) }); await pg.setContent(`<html><body style="margin:0">${s}</body></html>`); await pg.screenshot({ path: `${process.argv[2]}/${f.split('（')[0]}.png` }); }
  await b.close();
})();
