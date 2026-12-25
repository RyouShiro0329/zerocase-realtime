// 在瀏覽器裡跑舊版的 src/world.js，把蓋好的三層樓原樣讀出來（模型、牆、碰撞、門窗、調查點、地板貼圖）。
// 擺放、貼牆、碰撞的規則只有 world.js 一份，Godot 版不另外寫，兩邊才不會不一樣。由 bake.cjs 打包、執行。
import * as THREE from 'three';
import * as WD from '../../../src/world.js';
import * as GEAR from '../../../src/gear.js';
import { WCLS, ICLS_NAME } from '../../../src/stats.js';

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
  const keep = ['name', 'kind', 'x', 'y', 'w', 'h', 'state', 'locked', 'lockText', 'oneWay', 'oneWayText', 'blockText', 'variant', 'tough', 'toughText', 'inside', 'near', 'noise', 'who', 'targetFloor', 'arrivalX', 'arrivalY', 'enemyId', 'head'];
  const slim = o => { const q = {}; for (const k of keep) if (o[k] !== undefined && o[k] !== '' && o[k] !== null) q[k] = o[k]; const it = o.interaction; if (it?.text) q.text = it.text; if (it?.rewards?.length) q.rewards = it.rewards; return q; };
  return {
    id, name: f.name, level: f.level, W, H, ground: gc.toDataURL('image/webp', .92), warn,
    mesh: Object.fromEntries([...buckets].map(([k, b]) => [k, b.out()])),
    walls, voids, solids: [...solids].map(q => q.map(r4)), solid: b64(c.SOLID), opq: b64(c.OPQ), hard: b64(new Uint8Array(f.tiles.map(t => HARD.has(t) ? 1 : 0))),
    // 物件照地圖檔的順序（存檔用順序記「搜過了沒」）；rect：實際佔的範圍
    objects: f.objects.map(o => { const q = slim(o), r = WD.RECT.get(o); if (r) q.rect = r.map(r4); return q; }),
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
  const { ITEMS, WPN, MELEE, ICLS, PART, SLOT, INV } = GEAR, items = {};
  for (const [k, d] of Object.entries(ITEMS)) items[k] = { name: d.name, cat: d.cat, w: d.w, stack: d.stack, desc: d.desc || '', icon: d.icon || '' };
  return { items, wpn: WPN, melee: MELEE, icls: ICLS, iname: ICLS_NAME, wcls: WCLS, part: PART, slot: SLOT, cols: INV.cols, rows: INV.rows, fists: MELEE.fists.name };
}
Object.assign(window, { bakeFloor, bakeParts, bakeItems });
