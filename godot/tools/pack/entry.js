// 在瀏覽器裡跑舊版的 src/world.js，把蓋好的三層樓原樣讀出來（模型、牆、碰撞、門窗、調查點、地板貼圖）。
// 擺放、貼牆、碰撞的規則只有 world.js 一份，Godot 版不另外寫，兩邊才不會不一樣。由 bake.cjs 打包、執行。
import * as THREE from 'three';
import * as WD from '../../../src/world.js';
import * as GEAR from '../../../src/gear.js';
import * as FOE from '../../../src/enemies.js';
import * as STATS from '../../../src/stats.js';
import * as SENSE from '../../../src/sense.js';
import * as FT from '../../../src/fatigue.js';
import * as FD from '../../../src/food.js';
import * as RT from '../../../src/rest.js';
import * as JM from '../../../src/jam.js';
import * as XV from '../../../src/xp.js';
import * as BD from '../../../src/build.js';
import { ATTR_TIP } from '../../../src/charui.js';
const { WCLS, ICLS_NAME } = STATS;

const HARD = new Set(['tile', 'road', 'lot', 'walk', 'alley']);   // 踩起來是硬的地面（腳步聲，同 main.js）
const CH = 8, PX = 48;   // 靜態模型每 8×8 格合成一塊；地板貼圖每格 48 點（畫面上一格約 45 點）
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
const r4 = v => Math.round(v * 1e4) / 1e4, isDyn = m => { for (let p = m; p; p = p.parent) if (p.userData.dyn) return true; return false; };

// 一種材質歸到哪一類：paper 貼壁紙的牆、cut 其他會被剖切的（牆頂、外牆、門框、窗框）、solid 其他。色一律存成頂點色（sRGB），alpha 0＝自己會發光
const kindOf = m => m === WD.MAT.inSide ? 'paper' : m.userData.cut ? 'cut' : 'solid';
class Bucket {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.map = new Map(); }
  add(p, n, c) {
    const q = p.map(v => Math.round(v * 8192)), k = q.join() + '|' + n.map(v => Math.round(v * 100)).join() + '|' + c.join(); let i = this.map.get(k);
    if (i === undefined) { i = this.p.length / 3; this.map.set(k, i); this.p.push(...p); this.n.push(...n); this.c.push(...c); } this.i.push(i);
  }
  out() { return { p: b64(new Float32Array(this.p)), n: b64(new Int8Array(this.n.map(v => Math.round(v * 127)))), c: b64(new Uint8Array(this.c)), i: b64(new Int32Array(this.i)), v: this.p.length / 3, t: this.i.length / 3 }; }
}
const col = new THREE.Color();
function eachTri(mesh, fn) {   // 逐個三角形：fn(材質, 三個頂點)
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, ix = g.index, m4 = mesh.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(m4), v = new THREE.Vector3();
  const n = ix ? ix.count : P.count, groups = Array.isArray(mesh.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }], mats = [].concat(mesh.material);
  for (const gr of groups) { const m = mats[gr.materialIndex], em = m.emissive && m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > .01;
    for (let i = gr.start; i < Math.min(n, gr.start + gr.count); i += 3) { const T = [];
      for (let k = 0; k < 3; k++) { const j = ix ? ix.getX(i + k) : i + k; v.fromBufferAttribute(P, j).applyMatrix4(m4); const p = v.toArray(); v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize(); const nn = v.toArray();
        const lin = m.vertexColors && C; col.copy(m.color); if (lin) { col.r *= C.getX(j); col.g *= C.getY(j); col.b *= C.getZ(j); }
        const raw = kindOf(m) === 'paper' ? [C.getX(j), C.getY(j), C.getZ(j)] : col.convertLinearToSRGB().toArray();   // 壁紙的色是著色器算的，頂點色只當明暗用，不轉
        T.push([p, nn, [...raw.map(x => Math.max(0, Math.min(255, Math.round(x * 255)))), em ? 0 : 255]]); }
      fn(m, T); } }
}
export function bakeFloor(id) {
  const f = window.__FLOORS[id], c = WD.setFloor(f), { W, H, DOORS, PANES, FRN, SPOTMARK, LIGHTS } = c, I = (x, y) => y * W + x, warn = [];
  c.ROOT.updateMatrixWorld(true);
  const buckets = new Map(), marks = new Set(SPOTMARK.map(s => s.m));
  c.ROOT.traverse(m => {
    if (!m.isMesh || marks.has(m) || isDyn(m)) return; if ([].concat(m.material).some(x => x.map && x.map.image)) { warn.push('有貼圖的模型沒有搬：' + m.parent?.type); return; }
    eachTri(m, (mat, T) => { const cx = (T[0][0][0] + T[1][0][0] + T[2][0][0]) / 3, cz = (T[0][0][2] + T[1][0][2] + T[2][0][2]) / 3, k = `${kindOf(mat)}_${Math.floor(cx / CH)}_${Math.floor(cz / CH)}`;
      if (!buckets.has(k)) buckets.set(k, new Bucket()); const b = buckets.get(k); for (const t of T) b.add(...t); });
  });
  // 地板：world.js 一塊一塊畫的畫布拼成一張（往下的樓梯是真的洞，樓板以外是透明）
  const gc = document.createElement('canvas'); gc.width = W * PX; gc.height = H * PX; const g = gc.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let y = 0; y * WD.CH < H; y++) for (let x = 0; x * WD.CH < W; x++) { const s = WD.bakeChunk(x, y).material.map.image; g.drawImage(s, x * WD.CH * PX, y * WD.CH * PX, WD.CH * PX, WD.CH * PX); }
  const solids = new Set(); for (const l of FRN) for (const q of l || []) solids.add(q);
  const walls = []; f.tiles.forEach((t, i) => { if (t !== 'wall') return; for (const q of WD.wallShape(i) || []) walls.push([...q.map(r4), c.OPQ[i]]); });   // 最後一個數：擋不擋視線
  const voids = []; f.tiles.forEach((t, i) => { if (t === 'void') voids.push(i); });
  const keep = ['name', 'kind', 'x', 'y', 'w', 'h', 'state', 'locked', 'lockText', 'oneWay', 'oneWayText', 'blockText', 'variant', 'tough', 'toughText', 'inside', 'near', 'noise', 'who', 'targetFloor', 'arrivalX', 'arrivalY', 'enemyId', 'head', 'face'];
  const slim = o => { const q = {}; for (const k of keep) if (o[k] !== undefined && o[k] !== '' && o[k] !== null) q[k] = o[k]; const it = o.interaction; if (it?.text) q.text = it.text; if (it?.rewards?.length) q.rewards = it.rewards; return q; };
  const beds = []; c.ROOT.traverse(m => { if (/^(bed[012]|sofa|lobbysofa)$/.test(m.userData.furn || '')) beds.push(m); });   // 床、沙發用了哪一款：枕頭位置不同，躺的地方跟著不同（game/lie.gd）
  const model = q => beds.find(m => m.position.x > q[0] && m.position.x < q[2] && m.position.z > q[1] && m.position.z < q[3])?.userData.furn;
  return {
    id, name: f.name, level: f.level, W, H, ground: gc.toDataURL('image/webp', .92), warn,
    mesh: Object.fromEntries([...buckets].map(([k, b]) => [k, b.out()])),
    walls, voids, solids: [...solids].map(q => q.map(r4)), solid: b64(c.SOLID), opq: b64(c.OPQ), hard: b64(new Uint8Array(f.tiles.map(t => HARD.has(t) ? 1 : 0))), lit: b64(new Uint8Array(Array.from(c.LIT, v => v > .3 ? 1 : 0))),   // lit：本來就有燈的地方（同 main.js 的 tileLit）
    // 物件照地圖檔的順序（存檔用順序記「搜過了沒」）；rect：實際佔的範圍
    objects: f.objects.map(o => { const q = slim(o), r = WD.RECT.get(o); if (r) q.rect = r.map(r4); if (o.kind === 'bed' || o.kind === 'sofa') q.model = model(r); return q; }),
    doors: DOORS.map(d => ({ o: f.objects.indexOf(d.o), x: d.x, y: d.y, horiz: Math.abs(d.mesh.g.rotation.y) < .01, wall: WD.wallShape(I(d.x, d.y))[0].map(r4), look: d.o.variant === 'auto' || d.o.variant === 'shutter' ? d.o.variant : d.mesh.v === 'lift' ? 'liftdoor' : WD.doorKind(d), jam: /^doorjam/.test(WD.doorKind(d)) ? d.mesh.leaf.rotation.y : 0, keypad: /^314/.test(d.o.name) })),
    panes: PANES.map(p => ({ i: p.i, x: p.x, y: p.y, rot: r4(p.mesh.rotation.y), ix: r4(p.ix), iz: r4(p.iz), see: c.OPQ[p.i] ? 0 : 1 })),
    spots: SPOTMARK.map(s => ({ o: f.objects.indexOf(s.o), at: [s.gx, s.gy, s.gz].map(r4), near: r4((s.m.position.x - s.gx) * Math.sqrt(1 + 1.25 * 1.25 + 1)), from: [r4(s.cx), r4(s.cz)], see: [r4(s.vx), r4(s.vz)], gp: r4(s.gp) })),
    lights: LIGHTS.map(l => ({ x: l.x, y: l.y, z: l.z, col: l.col.toArray(), int: l.int, range: l.range, ph: l.ph || 0 })),
  };
}
// 會動或會換掉的零件（門板、門框、碎玻璃）：單獨一個一個存
export function bakeParts(names) {
  const out = {}; for (const k of names) { const g = new THREE.Group(), m = WD.furn(k, g, true), b = new Bucket(); g.updateMatrixWorld(true); eachTri(m, (_, T) => { for (const t of T) b.add(...t); }); out[k] = b.out(); } return out;
}
// 道具、武器、改裝、背包大小：舊版 src/gear.js 那一份原樣帶過來，不在 Godot 另外抄一張表
export function bakeItems() {
  const { ITEMS, WPN, RANGED, MELEE, THROW, BLAZE, ICLS, PART, SLOT, INV } = GEAR, items = {};
  for (const [k, d] of Object.entries(ITEMS)) items[k] = { name: d.name, cat: d.cat, w: d.w, stack: d.stack, desc: d.desc || '', icon: d.icon || '' };
  items.tin.icon = 'assets/icons/tin.webp';   // 空罐在網頁版沒有圖示；這裡丟得出去，飛的時候、落在地上都要看得出是什麼
  return { items, wpn: { ...WPN, ...RANGED }, melee: MELEE, toss: THROW, blaze: BLAZE, icls: ICLS, iname: ICLS_NAME, wcls: WCLS, part: PART, slot: SLOT, cols: INV.cols, rows: INV.rows, fists: MELEE.fists.name, door: GEAR.DOOR_K };
}
// 感染者與戰鬥的數值：能從舊版模組拿的都從模組拿，沒有匯出的小表由 bake.cjs 從原始碼讀出來
export function bakeFoes() {
  const { REC } = STATS, { VIEW, SENSE: S, STEP } = SENSE, d = FOE.EDEF.infected;
  return { infected: { ...FOE.RT.infected, name: d.name, hp: d.hp, dmg: d.dmg, threat: d.threat, moves: d.moves.map(t => t.replace('連按「近戰」', '左右甩動左搖桿')), about: d.rt }, aim: GEAR.AIM, rec: REC, view: VIEW, sense: S, step: STEP };
}
// 時間、疲勞、飢渴、休息、營火、卡彈的數值。睡著時聽得到什麼：把舊版的句子拆成「遠近」和「後半句」，Godot 那邊再接起來
export function bakeLife() {
  const rest = k => RT.dreamLine(k, 1e9, false)?.slice(2, -1), dream = {}; for (const k of ['bang', 'crack', 'glass', 'zstep', 'groan', 'door_open', 'door_close', 'claw', 'bite']) dream[k] = rest(k);
  const curve = f => Array.from({ length: 41 }, (_, i) => r4(f(i / 40)));
  return { time: FT.TIME, fat: FT.FAT, tiers: FT.TIERS, tierMsg: FT.TIER_MSG, needs: FD.NEEDS, thirst: FD.THIRST, hunger: FD.HUNGER, empty: FD.EMPTY, thiMsg: FD.THI_MSG, hunMsg: FD.HUN_MSG, hpMsg: FD.HP_MSG,
    food: FD.FOOD, cook: FD.COOK, tinSlow: FD.TIN_SLOW, clean: FD.CLEAN, cookWater: FD.COOK_WATER, bottleOf: FD.BOTTLE_OF, sink: FD.SINK,
    rest: RT.REST, dreamCfg: RT.DREAM, dream, rain: RT.rainLine(true), close: RT.CLOSE, faint: RT.FAINT, droop: curve(RT.droopCurve), startle: curve(RT.wakeCurve), shut: curve(RT.closeCurve), eye: RT.EYE, camp: RT.CAMP, jam: JM.JAM, malf: JM.MALF };
}
// 拿在手上的東西：一把一塊，零件的寫法照 src/body.js 的 GUNS（b 方塊、c 圓管），座標原點在握把、+z 是槍口
export function bakeHeld(defs) {
  const out = {};
  for (const [k, d] of Object.entries(defs)) { const b = new Bucket();
    for (const p of d.parts) { const box = p[0] === 'b', o = box ? 4 : 3, g = (box ? new THREE.BoxGeometry(p[1], p[2], p[3]) : new THREE.CylinderGeometry(p[1], p[1], p[2], 8).rotateX(Math.PI / 2)).toNonIndexed(); if (box && p[8]) g.rotateX(p[8]); g.translate(p[o], p[o + 1], p[o + 2]);
      const P = g.attributes.position, N = g.attributes.normal, rgb = [p[o + 3] >> 16 & 255, p[o + 3] >> 8 & 255, p[o + 3] & 255, 255];
      for (let i = 0; i < P.count; i++) b.add([P.getX(i), P.getY(i), P.getZ(i)], [N.getX(i), N.getY(i), N.getZ(i)], rgb); }
    out[k] = b.out(); }
  return out;
}
// 打鬥留在地上的痕跡：4 種血跡、2 種碎玻璃，一格 48 點橫排（畫法照 world.js 的 decal）
export function bakeMarks() {
  const P = PX, c = document.createElement('canvas'); c.width = P * 6; c.height = P; const g = c.getContext('2d'); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 6; k++) { g.save(); g.beginPath(); g.rect(k * P, 0, P, P); g.clip(); g.translate((k + .5) * P, P / 2);
    if (k < 4) { for (let i = 0; i < 6; i++) { g.fillStyle = `rgb(${70 + r() * 30 | 0},6,6)`; g.beginPath(); g.ellipse((r() - .5) * P * .5, (r() - .5) * P * .5, 3 + r() * P * .2, 2 + r() * P * .14, r() * 6, 0, 7); g.fill(); } for (let i = 0; i < 14; i++) { g.fillStyle = 'rgb(80,8,8)'; g.beginPath(); g.arc((r() - .5) * P * .9, (r() - .5) * P * .9, .8 + r() * 1.6, 0, 7); g.fill(); } }
    else for (let i = 0; i < 18; i++) { const v = .4 + r() * .4; g.fillStyle = `rgb(${190 * v | 0},${220 * v | 0},${235 * v | 0})`; g.beginPath(); const cx = (r() - .5) * P * .8, cy = (r() - .5) * P * .8, q = 2 + r() * 4; g.moveTo(cx, cy); g.lineTo(cx + q, cy + r() * q); g.lineTo(cx + r() * q, cy + q); g.fill(); }
    g.restore(); }
  return c.toDataURL('image/png');
}
// 屬性、經驗、開局物品的數字。開局物品多了 T-037 的新近戰武器，照點數排；近戰武器的說明加上耐久
export function bakeGrow() {
  const { ATTRS, ATTR_NAME, STEP, SHORT, BASE_HP } = STATS, items = {}, all = [...Object.entries(BD.LOADOUT).map(([k, L]) => [k, L.c, L.d]), ...Object.entries(BD.LOADOUT_MELEE)].sort((a, b) => a[1] - b[1]);
  for (const [k, c, d] of all) if (GEAR.ITEMS[k]) items[k] = { c, d: GEAR.MELEE[k] ? BD.mel(k, `耐久 ${GEAR.MELEE[k].dur}。`) : d || GEAR.ITEMS[k].desc || '' };
  return { attrs: ATTRS, name: ATTR_NAME, tip: ATTR_TIP, step: STEP, short: SHORT, hp: BASE_HP, tier: XV.TIER, foe: XV.ENEMY_TIER, src: XV.SRC, pts: BD.STAT_PTS, max: BD.STAT_MAX, itemPts: BD.LOADOUT_PTS, itemMax: BD.LOADOUT_MAX, items };
}
Object.assign(window, { bakeFloor, bakeParts, bakeItems, bakeFoes, bakeLife, bakeGrow, bakeHeld, bakeMarks });
