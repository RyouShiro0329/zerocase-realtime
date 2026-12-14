// 旅館地圖檢查（2026-12-11 全新設計定案後改寫第 4、5 項的路線；檢查的種類沒有減少）：
//  1. 家具、物件不壓在牆或地圖外；床頭靠著牆
//  2. 出口在地圖內、站得到
//  3. 樓梯：目標樓層存在、對面也有樓梯回來、上下位置對齊、抵達點站得住
//  4. 第一次造訪的路線走得通（3 樓 312 → 西側逃生梯 → 2 樓 → 主樓梯 → 1 樓 → 西側門；西側逃生梯可以走回 3 樓），沿路的重點調查點走得到
//  5. 鎖住的門真的擋路：第一次造訪進不了 3 樓主樓梯、員工梯、鎖著的客房、讀卡鐵門後面，也到不了地下室和頂樓
//  6. data/floors.json 跟 tools/hotel 產生的一致（改格局要改 tools/hotel，不要手改 floors.json）
//  7. 互動物件（有文字或物品的）不重疊在同一格；每個都走得到或確定在鎖著的房間裡
// 檢查的對象是 tools/hotel 產生的結果；新旅館還沒接上遊戲（floors.json 裡還是舊地圖）時只跳過第 6 項。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const FL = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/floors.json'), 'utf8'));
const { build } = require(path.join(ROOT, 'tools/hotel/gen.cjs')), SPEC = require(path.join(ROOT, 'tools/hotel/spec.cjs'));
const bad = [], ok = [];
const SRC = FL, GEN = {}; for (const f of SPEC.floors) GEN[f.id] = build(f);
const LINKED = !!SRC.hotel_b1;   // 新旅館接上遊戲後 floors.json 才有 hotel_b1
for (const k of Object.keys(FL)) if (k.startsWith('hotel_')) delete FL[k];
Object.assign(FL, GEN);
const HOTEL = Object.keys(FL).filter(k => k.startsWith('hotel_'));
const BLOCKING = o => o.blocksMove && !['door', 'stairs', 'exit', 'enemy', 'spawn'].includes(o.kind);
const at = (F, x, y) => x < 0 || y < 0 || x >= F.cols || y >= F.rows ? 'void' : F.tiles[y * F.cols + x];
const cells = o => { const r = []; for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) r.push([o.x - 1 + i, o.y - 1 + j]); return r; };

// 6. 產生器一致
const SRC_TXT = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/floors.json'), 'utf8'));
if (LINKED) for (const f of SPEC.floors) if (JSON.stringify(GEN[f.id]) !== JSON.stringify(SRC_TXT[f.id])) bad.push(`${f.id} 跟 tools/hotel 產生的不一樣：請執行 node tools/hotel/gen.cjs`);

// 1. 物件位置
for (const id of HOTEL) {
  const F = FL[id];
  if (typeof F.level !== 'number') bad.push(`${id} 沒有 level（樓層高低）`);
  for (const o of F.objects) for (const [x, y] of cells(o)) {
    const t = at(F, x, y);
    if (t === 'void') bad.push(`${id} 的「${o.name}」在地圖外或挑空處（${x},${y}）`);
    else if (t === 'wall' && o.kind !== 'door') bad.push(`${id} 的「${o.name}」壓在牆上（${x},${y}）`);
  }
  for (const o of F.objects.filter(o => o.kind === 'bed' && o.head)) {
    const [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[o.head];
    const hx = dx > 0 ? o.x - 1 + o.w : dx < 0 ? o.x - 2 : o.x - 1, hy = dy > 0 ? o.y - 1 + o.h : dy < 0 ? o.y - 2 : o.y - 1;
    if (at(F, hx, hy) !== 'wall') bad.push(`${id} 的「${o.name}」床頭沒有靠牆（床頭朝 ${o.head}）`);
  }
}

// 走路：不是牆、不是挑空、沒有擋路的家具；門要沒鎖（關著的門可以推開）
function walk(F) {
  const n = F.cols * F.rows, ok = new Uint8Array(n);
  for (let i = 0; i < n; i++) ok[i] = F.tiles[i] !== 'wall' && F.tiles[i] !== 'void' ? 1 : 0;
  for (const o of F.objects) { if (BLOCKING(o)) for (const [x, y] of cells(o)) ok[y * F.cols + x] = 0; if (o.kind === 'stairs') for (const [x, y] of cells(o)) ok[y * F.cols + x] = 0; }
  for (const o of F.objects.filter(o => o.kind === 'door')) ok[(o.y - 1) * F.cols + o.x - 1] = o.locked ? 0 : 1;
  return ok;
}
function reach(F, sx, sy) {
  const ok = walk(F), seen = new Uint8Array(F.cols * F.rows), q = [[sx, sy]]; seen[sy * F.cols + sx] = 1;
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= F.cols || ny >= F.rows) continue; const k = ny * F.cols + nx; if (!seen[k] && ok[k]) { seen[k] = 1; q.push([nx, ny]); } } }
  // 站在物件旁邊就算到得了（搜索、上樓梯都是站在旁邊按）
  return o => cells(o).some(([x, y]) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen[(y + dy) * F.cols + x + dx]));
}

// 3. 樓梯
for (const id of HOTEL) for (const s of FL[id].objects.filter(o => o.kind === 'stairs' && o.targetFloor)) {
  const T = FL[s.targetFloor]; if (!T) { bad.push(`${id} 的樓梯「${s.name}」通到不存在的 ${s.targetFloor}`); continue; }
  const back = T.objects.find(o => o.kind === 'stairs' && (o.targetFloor === id || o.blockText) && Math.abs(o.x - s.x) <= 2 && Math.abs(o.y - s.y) <= 2);
  if (!back) bad.push(`${id} 的樓梯「${s.name}」在 ${s.targetFloor} 的同一個位置沒有對應的樓梯（上下要對齊）`);
  const ax = s.arrivalX - 1, ay = s.arrivalY - 1, w = walk(T);
  if (!w[ay * T.cols + ax]) bad.push(`${id} 的樓梯「${s.name}」抵達 ${s.targetFloor} 的位置（${ax},${ay}）站不住`);
}

// 4、5. 第一次造訪的路線與鎖
const F3 = FL.hotel_3f, F2 = FL.hotel_2f, F1 = FL.hotel_1f;
const sp = F3.objects.find(o => o.kind === 'spawn'), r3 = reach(F3, sp.x - 1, sp.y - 1);
const need = (F, r, pred, what) => { const o = F.objects.find(pred); if (!o) bad.push(`${F.id} 找不到${what}`); else if (!r(o)) bad.push(`${F.id} 走不到${what}`); else ok.push(what); return o; };
const never = (F, r, pred, what) => { const o = F.objects.find(pred); if (!o) bad.push(`${F.id} 找不到${what}`); else if (r(o)) bad.push(`${F.id} 第一次就走得到${what}（應該被鎖住）`); };
const named = n => o => o.name === n;
const down3 = need(F3, r3, o => o.kind === 'stairs' && o.targetFloor === 'hotel_2f' && o.x < 10, '3 樓往 2 樓的西側逃生梯');
for (const n of ['312 床頭櫃', '312 書桌', '312 窗戶', '電梯門', '電梯面板', '310 浴室', '308 行李', '306 床頭櫃', '304 浴室', '房務員', '製冰機底下', '301 的地圖']) need(F3, r3, named(n), `3 樓「${n}」`);
never(F3, r3, o => o.kind === 'stairs' && o.targetFloor === 'hotel_2f' && o.x > 10, '3 樓主樓梯（門被腳踏車鎖纏死）');
for (const n of ['302 床鋪', '303 床鋪', '305 床鋪', '314 床鋪']) never(F3, r3, named(n), `鎖著的客房（${n}）`);
if (!F3.objects.find(named('電梯門')).interaction.rewards.some(r => r.kind === 'crowbar')) bad.push('3 樓電梯門拿不到鐵撬');
const r2 = reach(F2, down3.arrivalX - 1, down3.arrivalY - 1);
const down2 = need(F2, r2, o => o.kind === 'stairs' && o.targetFloor === 'hotel_1f', '2 樓往 1 樓的主樓梯');
for (const n of ['卡住門的滅火器', '204 衣櫃', '204 的床', '203 書桌', '最裡面的烘衣機', '握著槍的男人', '置物櫃', '印表機', '自助餐檯', '送菜升降機', '露台欄杆']) need(F2, r2, named(n), `2 樓「${n}」`);
// T-030（主人 2026-12-14：從哪座樓梯下去，就能從那座走回來）：西側逃生梯可以回 3 樓，而且回到 3 樓的位置走得回下樓的那座樓梯；主樓梯往上照樣被堵住
const up2 = need(F2, r2, o => o.kind === 'stairs' && o.targetFloor === 'hotel_3f' && o.x < 10, '2 樓回 3 樓的西側逃生梯');
if (up2 && !reach(F3, up2.arrivalX - 1, up2.arrivalY - 1)(down3)) bad.push('從 2 樓回到 3 樓以後，走不回西側逃生梯');
if (up2 && !r3({ x: up2.arrivalX, y: up2.arrivalY, w: 1, h: 1 })) bad.push('從 2 樓回到 3 樓的位置，跟 3 樓走廊不相通');
if ([F3, F2].some(F => F.objects.some(o => o.oneWayText))) bad.push('旅館還有回不來的樓梯（oneWayText）');
if (F2.objects.some(o => o.kind === 'stairs' && o.targetFloor === 'hotel_3f' && o.x > 10)) bad.push('2 樓主樓梯通得到 3 樓（往上應該被堵住，之後才開）');
for (const n of ['201 床鋪', '202 床鋪', '206 床鋪']) never(F2, r2, named(n), `鎖著的客房（${n}）`);
const gun = F2.objects.find(named('握著槍的男人'))?.interaction.rewards.find(r => r.kind === 'pistol');
if (!gun || gun.mag !== 7) bad.push('2 樓健身房的貝瑞塔應該剩 7 發');
if (down2) {
  const r1 = reach(F1, down2.arrivalX - 1, down2.arrivalY - 1);
  need(F1, r1, o => o.kind === 'exit', '1 樓西側門出口');
  for (const n of ['備用登記簿', '櫃檯抽屜', '經理的桌子', '被撬開的長箱', '公佈欄', '監控台', '吧台']) need(F1, r1, named(n), `1 樓「${n}」`);
  const lab = F1.objects.find(named('讀卡鐵門'));
  if (!lab || !lab.locked) bad.push('研究所的讀卡鐵門沒有鎖');
  if (lab && !r1(lab)) bad.push('1 樓走不到讀卡鐵門前面（要看得到）');
  for (const [x, y, what] of [[13, 3, '讀卡鐵門後面'], [3, 3, '洗衣房'], [30, 3, '廚房'], [38, 10, '員工梯'], [2, 9, '西側逃生梯']]) if (r1({ x: x + 1, y: y + 1, w: 1, h: 1 })) bad.push(`1 樓第一次就走得到${what}`);
  for (const o of [...F1.objects, ...F2.objects, ...F3.objects]) if (o.kind === 'stairs' && ['hotel_b1', 'hotel_b2', 'hotel_rf'].includes(o.targetFloor)) bad.push(`第一次造訪不該有通往 ${o.targetFloor} 的樓梯（「${o.name}」）`);
}
// 7. 互動物件不重疊
for (const id of HOTEL) { const seen = new Map(); for (const o of FL[id].objects) { if (!(o.interaction?.text || o.interaction?.rewards?.length)) continue; for (const [x, y] of cells(o)) { const k = x + ',' + y; if (seen.has(k)) bad.push(`${id} 的「${o.name}」和「${seen.get(k)}」疊在同一格（${k}）`); seen.set(k, o.name); } } }
const exit = F1.objects.find(o => o.kind === 'exit');
if (!exit || at(F1, exit.x - 1, exit.y - 1) === 'wall' || at(F1, exit.x - 1, exit.y - 1) === 'void') bad.push('1 樓出口不在地板上');

if (bad.length) { console.error('✗ hotel-map：\n  ' + [...new Set(bad)].join('\n  ')); process.exit(1); }
console.log(`✓ hotel-map：${HOTEL.length} 層，路線上 ${ok.length} 個重點都走得到，家具不壓牆、樓梯對齊、鎖門擋得住`);
