// 街區世界：地圖規則、連續地面（分塊烘焙）、立體建築、物件模型、光源
import FURN from '../data/furn.json';
import { AUTO, POINT, NEAR, TO_CAM, makeGlint } from './glint.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 樓層：每層一份地圖資料。setFloor() 切換時把下面這些變數整組換掉（第一次進入時才建造，之後沿用）
export let F, W, H, SOLID, OPQ, DOORS, COMP, BLD, BH, LIGHTS, EMIT, FLAMES, SPOTMARK, OBJ, LIT, extraDecals, INDOOR = false, ROOT;
let DOORSET, DECALS, doorMeshes, WSH = null;
export let PANES = [];   // 窗戶玻璃（主人 2026-12-16：看得穿、打得破）：{ i 格子, x, y, hp, broken, mesh }；順序照格子編號，連線與存檔用它的順序認
export const WT = .085;   // 室內牆半厚（整面約 0.32 公尺）
export const wallShape = i => WSH ? WSH[i] : null;
export const I = (x, y) => y * W + x;
export const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const U = 1 / 1.9;                 // 一格約 1.9 公尺；1 公尺 = U 單位
export function hash(a, b, c = 0) { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const T = (x, y) => inb(x, y) ? F.tiles[I(x, y)] : 'wall';
const STY = (x, y) => inb(x, y) ? (F.styles[I(x, y)] || '') : '';
const DEC = (x, y) => inb(x, y) ? (F.decos[I(x, y)] || '') : '';

/* ---------------- 規則格 ---------------- */
const SKIP = new Set(['spawn', 'enemy', 'exit', 'investigation', 'stairs', 'decal', 'blood', 'body', 'gap', 'streetname', 'sign', 'tank', 'escape', 'bikes']);
function rules() {
SOLID = new Uint8Array(W * H); OPQ = new Uint8Array(W * H); DOORS = [];
F.tiles.forEach((t, i) => { if (t === 'wall' || t === 'void') SOLID[i] = OPQ[i] = 1; });
for (const o of F.objects) {
  const x0 = o.x - 1, y0 = o.y - 1;
  if (o.kind === 'door') { DOORS.push({ o, x: x0, y: y0, open: o.state === 'open', a: o.state === 'open' ? 1 : 0 }); continue; }
  if (SKIP.has(o.kind)) continue;
  for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { if (!inb(x0 + i, y0 + j)) continue; if (o.blocksMove && !INDOOR) SOLID[I(x0 + i, y0 + j)] = 1;   // 室內的家具照模型實際佔的範圍算（settle）
    if (o.blocksLOS) OPQ[I(x0 + i, y0 + j)] = 1; }
}
// 窗戶：擋人，打得破。對外的窗戶跟牆一樣擋視線（窗外全黑，主人 2026-12-17）；只有兩邊都是室內的玻璃牆（健身房）才看得穿
PANES = []; if (INDOOR) F.tiles.forEach((t, i) => { if (t !== 'wall' || F.styles[i] !== 'window') return; PANES.push({ i, x: i % W, y: (i / W) | 0, hp: PANE_HP, broken: false }); if (innerPane(i % W, (i / W) | 0) && !blindOf(i % W, (i / W) | 0)) OPQ[i] = 0; });
if (INDOOR) F.tiles.forEach((t, i) => { if (t === 'wall' && F.styles[i] === 'rail') OPQ[i] = 0; });   // 露台的欄杆：擋人、不擋視線
applyDoors();
}
export const PANE_HP = 12;
// 窗簾整片拉上、後面頂著東西的窗（206 靠露台那兩格）：玻璃打得破，但跟牆一樣看不穿、手伸不進去；回傳室內在哪一側
const blindOf = (x, y) => F.blinds?.find(b => b[0] === x && b[1] === y)?.[2];
// 窗戶所在的牆是橫的（東西向）還是直的；兩邊都不是樓板以外＝室內的玻璃牆
const paneH = (x, y) => [x - 1, x + 1].some(a => inb(a, y) && (T(a, y) === 'wall' || DOORS.some(d => d.x === a && d.y === y)));
const roomAt = (x, y) => inb(x, y) && T(x, y) !== 'void' && T(x, y) !== 'wall';
const innerPane = (x, y) => paneH(x, y) ? roomAt(x, y - 1) && roomAt(x, y + 1) : roomAt(x - 1, y) && roomAt(x + 1, y);
// 玻璃門（variant 是 auto）關著也看得穿
export function applyDoors() { for (const d of DOORS) { const i = I(d.x, d.y); SOLID[i] = d.open ? 0 : 1; OPQ[i] = d.open || d.o.variant === 'auto' ? 0 : 1; } }
// 一條線上經過哪些還沒破的玻璃（窗戶與關著的玻璃門）：子彈打穿用
export function glassOn(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .1), out = new Set();
  for (let k = 0; k <= n; k++) { const x = Math.floor(ax + (bx - ax) * k / n), z = Math.floor(az + (bz - az) * k / n); if (!inb(x, z)) continue;
    if (T(x, z) === 'wall') { const p = PANES.find(p => p.x === x && p.y === z); if (p && !p.broken) out.add(p); } else if (DOORSET.has(I(x, z))) { const d = DOORS.find(d => d.x === x && d.y === z); if (d && !d.open && d.o.variant === 'auto') out.add(d); } }
  return out;
}
export const solidAt = (x, y) => !inb(x, y) || SOLID[I(x, y)] === 1;
// 精細判定：室內牆只有中間那條薄牆擋，其餘地板可以走、可以看
export function opaqueP(x, z) { const gx = Math.floor(x), gz = Math.floor(z); if (!inb(gx, gz)) return true; const i = I(gx, gz); if (OPQ[i] !== 1) return false; const r = WSH && WSH[i]; if (!r) return true; for (const q of r) if (x >= q[0] && x <= q[2] && z >= q[1] && z <= q[3]) return true; return false; }
export const opaqueAt = (x, y) => !inb(x, y) || OPQ[I(x, y)] === 1;
export function los(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.2);
  const sx = Math.floor(ax), sz = Math.floor(az), ex = Math.floor(bx), ez = Math.floor(bz);
  if (WSH) { const m = Math.ceil(d / .07); for (let i = 1; i < m; i++) { const t = i / m, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, x = Math.floor(px), z = Math.floor(pz); if (!opaqueAt(x, z)) continue; if (WSH[I(x, z)]) { if (opaqueP(px, pz)) return false; } else if (!((x === sx && z === sz) || (x === ex && z === ez))) return false; } return true; }
  for (let i = 1; i < n; i++) { const t = i / n, x = Math.floor(ax + (bx - ax) * t), z = Math.floor(az + (bz - az) * t); if ((x === sx && z === sz) || (x === ex && z === ez)) continue; if (opaqueAt(x, z)) return false; }
  return true;
}

/* ---------------- 建築：把相連的牆和室內合成一棟 ---------------- */
const isIn = i => (F.styles[i] || '').endsWith(':in');
const inBld = i => F.tiles[i] === 'wall' || isIn(i) || DOORSET.has(i);
const STYH = { hotel: 13, police: 10, mall: 8.5, fire: 9, brick: 9.5, shop: 5.5, store: 5.5, conc: 7.5, '': 7 };
export const WALL_IN = 1.45;   // 室內樓層的牆高（約 2.75 公尺）
function buildings() {
DOORSET = new Set(DOORS.map(d => I(d.x, d.y)));
COMP = new Int16Array(W * H).fill(-1); BLD = []; BH = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  if (COMP[i] >= 0 || !inBld(i)) continue;
  const id = BLD.length, b = { id, walls: [], ins: [], cut: 0, cutT: 0, seen: 0, vis: 0 }; BLD.push(b);
  const q = [i]; COMP[i] = id;
  while (q.length) {
    const j = q.pop(), x = j % W, y = (j / W) | 0;
    (F.tiles[j] === 'wall' ? b.walls : b.ins).push(j);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const k = I(nx, ny); if (COMP[k] < 0 && inBld(k)) { COMP[k] = id; q.push(k); } }
  }
  b.hasRoom = b.ins.length > 0;
  for (const j of b.walls) {
    const x = j % W, y = (j / W) | 0, st = (F.styles[j] || '').split(':')[0];
    const v = b.hasRoom ? 0 : [0, 0, 3, 6, 0, 1.5][Math.floor(hash(Math.floor(x / 6), Math.floor(y / 5), id) * 6)];
    BH[j] = INDOOR ? WALL_IN : ((STYH[st] ?? 7) + v) * U;
  }
}
buildShapes();
}
function buildShapes() {
  WSH = null; if (!INDOOR) return; WSH = new Array(W * H).fill(null);
  const isW = (x, y) => inb(x, y) && F.tiles[I(x, y)] === 'wall', con = (x, y) => isW(x, y) || (inb(x, y) && DOORSET.has(I(x, y)));
  const a = .5 - WT, b = .5 + WT;
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    if (F.tiles[i] === 'wall') {
      const l = con(x - 1, y), r = con(x + 1, y), u = con(x, y - 1), d = con(x, y + 1), q = [];
      if (l || r || !(u || d)) q.push([x + (l ? 0 : a), y + a, x + (r ? 1 : b), y + b]);
      if (u || d) q.push([x + a, y + (u ? 0 : a), x + b, y + (d ? 1 : b)]);
      WSH[i] = q;
    } else if (DOORSET.has(i)) {
      WSH[i] = isW(x - 1, y) || isW(x + 1, y) ? [[x, y + a, x + 1, y + b]] : [[x + a, y, x + b, y + 1]];
    }
  }
}

/* ---------------- 共用材質與貼圖 ---------------- */
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, rep = true, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
function noise(g, w, h, n, a, cols, r = rng(7), sz = 1.6) { for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.4 + r() * 0.6); g.fillStyle = cols[(r() * cols.length) | 0]; const s = sz * (0.5 + r()); g.fillRect(r() * w, r() * h, s, s); } g.globalAlpha = 1; }

// 外牆：24m × 15m 一個週期（8 扇窗 × 5 層）
const FW = 1024, FH = 640, FPM = FW / 24;
function facadeTex() {
  const c = cnv(FW, FH), g = c.getContext('2d'), e = cnv(FW, FH), ge = e.getContext('2d'), r = rng(11);
  g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, FW, FH); noise(g, FW, FH, 26000, .25, ['#8f8a80', '#d4cfc4', '#7a766e'], r);
  for (let i = 0; i < 40; i++) { const x = r() * FW, h = 60 + r() * 300; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(40,36,30,.35)'); gr.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = gr; g.fillRect(x, 0, 6 + r() * 30, h); }
  ge.fillStyle = '#000'; ge.fillRect(0, 0, FW, FH);
  for (let f = 0; f < 5; f++) {
    const y0 = FH - (f + 1) * 3 * FPM;
    g.fillStyle = 'rgba(60,56,50,.5)'; g.fillRect(0, y0 + 3 * FPM - 5, FW, 5);
    for (let k = 0; k < 8; k++) {
      const x = (k * 3 + 0.9) * FPM, y = y0 + 0.8 * FPM, w = 1.2 * FPM, h = 1.5 * FPM, lit = r() < .22, broken = r() < .12;
      g.fillStyle = '#3a372f'; g.fillRect(x - 4, y - 4, w + 8, h + 10);
      g.fillStyle = lit ? '#e9c28a' : broken ? '#0c0c0e' : '#232a33'; g.fillRect(x, y, w, h);
      if (!lit) { const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(160,180,210,.25)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
      g.fillStyle = '#3a372f'; g.fillRect(x + w / 2 - 2, y, 4, h);
      if (lit) { ge.fillStyle = r() < .5 ? '#ffb86a' : '#ffd9a0'; ge.fillRect(x, y, w, h); ge.fillStyle = 'rgba(0,0,0,.55)'; ge.fillRect(x + w / 2 - 2, y, 4, h); if (r() < .5) { ge.fillStyle = 'rgba(0,0,0,.6)'; ge.fillRect(x, y, w * (.3 + r() * .4), h); } }
      if (broken) { g.strokeStyle = '#555'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + h * .3); g.lineTo(x + w * .6, y + h * .7); g.stroke(); }
      if (r() < .1) { g.fillStyle = '#8c8577'; g.fillRect(x + w * .1, y + h + 6, w * .8, FPM * .35); }
    }
  }
  return { map: ctex(c), em: ctex(e) };
}
function roofTex() {
  const s = 512, c = cnv(s, s), g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#3b3a38'; g.fillRect(0, 0, s, s); noise(g, s, s, 30000, .4, ['#2c2b29', '#4a4844', '#55524c'], r, 2);
  for (let i = 0; i < 14; i++) { const x = r() * s, y = r() * s, rr = 20 + r() * 70; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(20,20,22,.45)'); gr.addColorStop(1, 'rgba(20,20,22,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  g.strokeStyle = 'rgba(20,20,20,.5)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * s / 4); g.lineTo(s, i * s / 4); g.stroke(); }
  return ctex(c);
}
const FAC = facadeTex(), ROOF = roofTex();
// 室內剖切：玩家與鏡頭之間的牆與高家具只留下牆腳（著色器裡直接丟掉像素），x,y＝玩家位置，z＝開關
export const CUT = { value: new THREE.Vector4(0, 0, 0, 0) };
// 旅館的牆（主人 2026-12-16 重做 3 樓）：下半木牆板、上半舊舊的直條壁紙、牆腳板與木條，再加水漬；照世界座標算，不用貼圖
export const WALLPAPER = `#include <color_fragment>
{ float y = vWP.y * 1.9; vec3 wn = normalize(vWN); float s = (abs(wn.x) > abs(wn.z) ? vWP.z : vWP.x) * 1.9, st = fract(s * 3.1);
  vec3 pap = mix(vec3(.50, .47, .34), vec3(.40, .40, .28), step(.5, st)); float dm = length(vec2(fract(s * 3.1 + .25) - .5, fract(y * 3.1) - .5)); pap = mix(pap, vec3(.60, .52, .30), step(dm, .13) * .7);
  float a = fract(sin(dot(floor(vec2(s * 1.3, 3.)), vec2(12.9, 78.2))) * 43758.5), b = .5 + .5 * sin(s * 2.3 + sin(y * 3.) * 1.5 + a * 6.); pap *= 1. - .34 * smoothstep(.55, 1., b) * smoothstep(1., 2.7, y);
  vec3 wd = vec3(.23, .125, .07); float p = fract(s / .62), py = smoothstep(.0, .012, abs(p - .07) - .01) * smoothstep(0., .012, abs(p - .93) - .01); wd *= .8 + .35 * step(.07, p) * step(p, .93) * step(.2, y) * step(y, .82); wd *= mix(.55, 1., py); wd *= .92 + .16 * fract(sin(floor(s * 14.) * 12.9) * 43758.5);
  vec3 q = y < .13 ? vec3(.14, .075, .045) : y < .92 ? wd : y < 1. ? vec3(.34, .19, .10) : y > 2.6 ? vec3(.30, .17, .09) : pap; if (abs(y - 1.) < .02 || abs(y - .13) < .015) q *= .55;
  diffuseColor.rgb = pow(q, vec3(1.35)) * (.75 + .45 * vColor.r); }`;
export function cutMat(m, paper) {
  m.userData.cut = { paper: !!paper };   // 會被切掉的材質：doormark.js 靠這個找出要半透明疊回來的牆和門
  m.onBeforeCompile = sh => {
    sh.uniforms.uCut = CUT;
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;' + (paper ? '\nvWN = mat3(modelMatrix) * normal;' : ''));
    if (paper) { sh.vertexShader = 'varying vec3 vWN;\n' + sh.vertexShader; sh.fragmentShader = 'varying vec3 vWN;\n' + sh.fragmentShader.replace('#include <color_fragment>', WALLPAPER); }
    sh.fragmentShader = 'varying vec3 vWP;\nuniform vec4 uCut;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uCut.z > .5 && vWP.y > .2) { vec2 d = vWP.xz - uCut.xy; float fr = dot(d, vec2(.7071)); float la = abs(dot(d, vec2(.7071, -.7071))); if (fr > .25 && fr < 9. && la < 2.2 + fr * .4) discard; }');
  };
  m.customProgramCacheKey = () => paper ? 'cutpaper' : 'cut'; return m;
}
export const MAT = {
  side: new THREE.MeshStandardMaterial({ map: FAC.map, emissiveMap: FAC.em, emissive: 0xffffff, emissiveIntensity: 1.4, vertexColors: true, roughness: .85, side: THREE.DoubleSide }),
  top: new THREE.MeshStandardMaterial({ map: ROOF, vertexColors: true, roughness: .95, side: THREE.DoubleSide }),
  roofIn: new THREE.MeshStandardMaterial({ map: ROOF, roughness: .95, side: THREE.DoubleSide, color: 0x8a8680 }),
  inSide: cutMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, side: THREE.DoubleSide }), true),
  inOut: cutMat(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xc9a08c, roughness: .95, side: THREE.DoubleSide })),   // 露台那一面的外牆：素面灰泥
  inTop: cutMat(new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 1, side: THREE.DoubleSide })),
};
const SCOL = { hotel: [.62, .44, .38], brick: [.56, .33, .26], police: [.52, .55, .62], mall: [.72, .68, .6], fire: [.62, .27, .22], shop: [.66, .6, .5], store: [.7, .7, .72], conc: [.6, .6, .58], '': [.5, .5, .5] };

function buildBuilding(b) {
  const P = [[], [], []], N = [[], [], []], UV = [[], [], []], C = [[], [], []];   // 0 牆面、1 牆頂、2 朝戶外的牆面（F.outdoor，不貼壁紙）
  const quad = (k, a, bb, c, d, n, uv, col) => { for (const v of [a, bb, c, a, c, d]) P[k].push(...v); for (let i = 0; i < 6; i++) { N[k].push(...n); C[k].push(...col); } for (const t of [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]]) UV[k].push(...t); };
  const pu = 1 / (24 * U), pv = 1 / (15 * U), ru = 1 / 4;
  const hAt = (x, y) => inb(x, y) && COMP[I(x, y)] === b.id && F.tiles[I(x, y)] === 'wall' ? BH[I(x, y)] : 0;
  const od = F.outdoor, face = (x, z) => od && x > od[0] && z > od[1] && x < od[2] && z < od[3] ? 2 : 0;
  if (INDOOR) for (const j of b.walls) {
    const st = (F.styles[j] || '').split(':')[0], col = [.58, .53, .46]; if (st === 'rail') continue;   // 欄杆另外畫（buildWindows）
    const tv = .85 + hash((j % W) >> 2, ((j / W) | 0) >> 2, 3) * .3, tc = (st === 'window' ? [.58, .53, .46] : col).map(v => v * tv);
    for (const [x0, z0, x1, z1] of WSH[j]) for (const [y0, h] of st === 'window' ? [[0, mU(.82)], [mU(2.24), BH[j]]] : [[0, BH[j]]]) {
      quad(1, [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [0, 1, 0], [[x0 * ru, z0 * ru], [x1 * ru, z0 * ru], [x1 * ru, z1 * ru], [x0 * ru, z1 * ru]], [.75, .75, .75]);
      if (y0) quad(1, [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], [.75, .75, .75]);
      quad(face(x1 + .05, (z0 + z1) / 2), [x1, y0, z1], [x1, y0, z0], [x1, h, z0], [x1, h, z1], [1, 0, 0], [[-z1 * pu, 0], [-z0 * pu, 0], [-z0 * pu, h * pv], [-z1 * pu, h * pv]], tc);
      quad(face(x0 - .05, (z0 + z1) / 2), [x0, y0, z0], [x0, y0, z1], [x0, h, z1], [x0, h, z0], [-1, 0, 0], [[z0 * pu, 0], [z1 * pu, 0], [z1 * pu, h * pv], [z0 * pu, h * pv]], tc);
      quad(face((x0 + x1) / 2, z1 + .05), [x0, y0, z1], [x1, y0, z1], [x1, h, z1], [x0, h, z1], [0, 0, 1], [[x0 * pu, 0], [x1 * pu, 0], [x1 * pu, h * pv], [x0 * pu, h * pv]], tc);
      quad(face((x0 + x1) / 2, z0 - .05), [x1, y0, z0], [x0, y0, z0], [x0, h, z0], [x1, h, z0], [0, 0, -1], [[-x1 * pu, 0], [-x0 * pu, 0], [-x0 * pu, h * pv], [-x1 * pu, h * pv]], tc);
    }
  }
  else for (const j of b.walls) {
    const x = j % W, y = (j / W) | 0, h = BH[j], st = (F.styles[j] || '').split(':')[0], col = INDOOR ? (st === 'window' ? [.2, .26, .34] : [.58, .53, .46]) : SCOL[st] || SCOL[''];
    const tv = .85 + hash(x >> 2, y >> 2, 3) * .3, tc = col.map(v => v * tv);
    quad(1, [x, h, y], [x + 1, h, y], [x + 1, h, y + 1], [x, h, y + 1], [0, 1, 0], [[x * ru, y * ru], [(x + 1) * ru, y * ru], [(x + 1) * ru, (y + 1) * ru], [x * ru, (y + 1) * ru]], [.75, .75, .75]);
    let nh;
    if ((nh = hAt(x + 1, y)) < h) quad(0, [x + 1, nh, y + 1], [x + 1, nh, y], [x + 1, h, y], [x + 1, h, y + 1], [1, 0, 0], [[-(y + 1) * pu, nh * pv], [-y * pu, nh * pv], [-y * pu, h * pv], [-(y + 1) * pu, h * pv]], tc);
    if ((nh = hAt(x - 1, y)) < h) quad(0, [x, nh, y], [x, nh, y + 1], [x, h, y + 1], [x, h, y], [-1, 0, 0], [[y * pu, nh * pv], [(y + 1) * pu, nh * pv], [(y + 1) * pu, h * pv], [y * pu, h * pv]], tc);
    if ((nh = hAt(x, y + 1)) < h) quad(0, [x, nh, y + 1], [x + 1, nh, y + 1], [x + 1, h, y + 1], [x, h, y + 1], [0, 0, 1], [[x * pu, nh * pv], [(x + 1) * pu, nh * pv], [(x + 1) * pu, h * pv], [x * pu, h * pv]], tc);
    if ((nh = hAt(x, y - 1)) < h) quad(0, [x + 1, nh, y], [x, nh, y], [x, h, y], [x + 1, h, y], [0, 0, -1], [[-(x + 1) * pu, nh * pv], [-x * pu, nh * pv], [-x * pu, h * pv], [-(x + 1) * pu, h * pv]], tc);
  }
  const g = new THREE.BufferGeometry(), all = k => [].concat(...[0, 1, 2].map(i => k[i]));
  g.setAttribute('position', new THREE.Float32BufferAttribute(all(P), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(all(N), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(all(UV), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(all(C), 3));
  g.addGroup(0, P[0].length / 3, 0); g.addGroup(P[0].length / 3, P[1].length / 3, 1); if (P[2].length) g.addGroup((P[0].length + P[1].length) / 3, P[2].length / 3, 2);
  const m = new THREE.Mesh(g, INDOOR ? [MAT.inSide, MAT.inTop, MAT.inOut] : [MAT.side, MAT.top]); m.castShadow = m.receiveShadow = true; b.mesh = m;
  if (b.ins.length && !INDOOR) {
    let rh = 0, n = 0; for (const j of b.walls) { rh += BH[j]; n++; } rh = rh / n;
    const rp = [], rn = [], ruv = [];
    for (const j of b.ins) { const x = j % W, y = (j / W) | 0; for (const v of [[x, rh, y], [x + 1, rh, y], [x + 1, rh, y + 1], [x, rh, y], [x + 1, rh, y + 1], [x, rh, y + 1]]) { rp.push(...v); rn.push(0, 1, 0); ruv.push(v[0] * ru, v[2] * ru); } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
    b.roof = new THREE.Mesh(rg, MAT.roofIn); b.roof.castShadow = b.roof.receiveShadow = true;
  }
  let sx = 0, sz = 0; for (const j of b.walls.concat(b.ins)) { sx += j % W; sz += (j / W) | 0; } const n = b.walls.length + b.ins.length; b.cx = sx / n + .5; b.cz = sz / n + .5;
}

/* ---------------- 地面：連續材質，對齊世界座標，分塊烘焙 ---------------- */
export const CH = 8, PPM = 80, TP = 4 * PPM;  // 一塊 8×8 格，每格 80px；花紋 4 格一循環
function wrapDraw(g, s, x, y, r, fn) { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) if (x + dx > -r && x + dx < s + r && y + dy > -r && y + dy < s + r) fn(x + dx, y + dy); }
function pat(base, fn) { const c = cnv(TP, TP), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, TP, TP); fn(g, rng(base.length * 97 + base.charCodeAt(1))); return c; }
const PATS = {
  road: pat('#2b2d31', (g, r) => {
    for (let i = 0; i < 18; i++) { const x = r() * TP, y = r() * TP, rr = 30 + r() * 90, a = r() * .12; wrapDraw(g, TP, x, y, rr, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, rr); q.addColorStop(0, `rgba(${r() < .5 ? '10,10,12' : '70,70,72'},${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(X - rr, Y - rr, rr * 2, rr * 2); }); }
    noise(g, TP, TP, 16000, .5, ['#1d1e21', '#3b3d41', '#45464a', '#16171a'], r, 1.6);
    for (let i = 0; i < 4; i++) { let x = r() * TP, y = r() * TP; g.strokeStyle = 'rgba(12,12,14,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - .5) * 30; y += (r() - .5) * 30; g.lineTo(x, y); } g.stroke(); }
  }),
  lot: pat('#35363a', (g, r) => { noise(g, TP, TP, 14000, .45, ['#26272a', '#45464a', '#2e2f33'], r, 1.6); for (let i = 0; i < 5; i++) { g.fillStyle = r() < .5 ? 'rgba(20,20,22,.35)' : 'rgba(80,80,80,.15)'; g.fillRect(r() * TP, r() * TP, 30 + r() * 90, 20 + r() * 60); } }),
  walk: pat('#6c6962', (g, r) => {
    const s = PPM / 2; for (let y = 0; y < TP; y += s) for (let x = 0; x < TP; x += s) { const v = (r() - .5) * 18; g.fillStyle = `rgb(${108 + v},${105 + v},${98 + v})`; g.fillRect(x, y, s, s); }
    noise(g, TP, TP, 12000, .35, ['#55524c', '#7d7a72', '#4a4843'], r, 1.4);
    g.fillStyle = 'rgba(40,38,34,.7)'; for (let k = 0; k <= TP; k += s) { g.fillRect(k - 1, 0, 2, TP); g.fillRect(0, k - 1, TP, 2); }
    for (let i = 0; i < 10; i++) { const x = r() * TP, y = r() * TP, rr = 14 + r() * 40; const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(30,28,24,.3)'); q.addColorStop(1, 'rgba(30,28,24,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
  }),
  alley: pat('#46423b', (g, r) => { noise(g, TP, TP, 14000, .45, ['#36332d', '#57524a', '#2e2b26'], r, 1.8); for (let i = 0; i < 12; i++) { const x = r() * TP, y = r() * TP, rr = 20 + r() * 50; const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(25,22,18,.45)'); q.addColorStop(1, 'rgba(25,22,18,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }),
  grass: pat('#26331f', (g, r) => { for (let i = 0; i < 9000; i++) { const x = r() * TP, y = r() * TP; g.strokeStyle = ['#34472a', '#1d2818', '#3f5530', '#2b3a22', '#4a4a2c'][(r() * 5) | 0]; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 4, y - 3 - r() * 6); g.stroke(); } for (let i = 0; i < 8; i++) { const x = r() * TP, y = r() * TP, rr = 15 + r() * 35; const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(60,48,32,.55)'); q.addColorStop(1, 'rgba(60,48,32,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }),
  tile: pat('#8d887c', (g, r) => { const s = PPM / 2; for (let y = 0; y < TP; y += s) for (let x = 0; x < TP; x += s) { const v = ((x + y) / s) % 2 ? 0 : -22, n = (r() - .5) * 8; g.fillStyle = `rgb(${142 + v + n},${136 + v + n},${124 + v + n})`; g.fillRect(x + 1, y + 1, s - 2, s - 2); } noise(g, TP, TP, 6000, .25, ['#5a564e', '#a8a296'], r, 1.5); }),
  wood: pat('#5a3f29', (g, r) => { const s = PPM / 4; for (let y = 0; y < TP; y += s) { let x = -r() * 120; while (x < TP) { const l = 80 + r() * 140, v = (r() - .5) * 26; g.fillStyle = `rgb(${92 + v},${64 + v * .7},${42 + v * .5})`; g.fillRect(x, y + 1, l - 2, s - 2); x += l; } } noise(g, TP, TP, 5000, .2, ['#3a2818', '#7a5a3a'], r, 1.2); }),
  wall: pat('#2a2a2b', (g, r) => noise(g, TP, TP, 4000, .3, ['#222', '#333'], r)),
  // 旅館走廊的紅地毯：暗紅底、細格紋、磨損和污漬
  carpet: pat('#5a1c1c', (g, r) => { noise(g, TP, TP, 14000, .35, ['#4a1616', '#6a2424', '#3a1010'], r, 1.4); g.strokeStyle = 'rgba(150,110,60,.22)'; g.lineWidth = 2; for (let k = 0; k <= TP; k += PPM / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, TP); g.moveTo(0, k); g.lineTo(TP, k); g.stroke(); } for (let i = 0; i < 8; i++) { const x = r() * TP, y = r() * TP, rr = 20 + r() * 60; const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, 'rgba(20,8,6,.35)'); q.addColorStop(1, 'rgba(20,8,6,0)'); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }),
  void: pat('#050505', () => { }),
};
const PATC = {};
const ROUGH = { road: 130, lot: 140, walk: 175, alley: 150, grass: 245, tile: 120, wood: 190, wall: 230, carpet: 250, void: 255 };

// 地面貼花（座標都是世界格，像素 = 格 * PPM）
function decal(g, kind, x, y, r) {
  const P = PPM, rr = r();
  g.save(); g.translate(x * P, y * P); g.rotate(rr * 6.28);
  switch (kind) {
    case 'puddle': { const w = (.4 + r() * .5) * P, h = w * (.4 + r() * .4); g.fillStyle = 'rgba(8,10,14,.55)'; g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(8,10,14,.35)'; g.beginPath(); g.ellipse(w * .4, h * .3, w * .5, h * .6, 0, 0, 7); g.fill(); break; }
    case 'oil': { const w = (.25 + r() * .3) * P; const q = g.createRadialGradient(0, 0, 0, 0, 0, w); q.addColorStop(0, 'rgba(5,5,8,.75)'); q.addColorStop(.7, 'rgba(30,20,50,.35)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(0, 0, w, w * .7, 0, 0, 7); g.fill(); break; }
    case 'leaves': for (let i = 0; i < 26; i++) { g.fillStyle = ['#7a4a1c', '#9a6a24', '#5a3a1a', '#6a5a20'][(r() * 4) | 0]; g.beginPath(); g.ellipse((r() - .5) * P * .9, (r() - .5) * P * .9, 3 + r() * 3, 1.6 + r() * 1.5, r() * 6, 0, 7); g.fill(); } break;
    case 'trash': for (let i = 0; i < 7; i++) { g.fillStyle = ['#c8c0a8', '#3a5a8a', '#8a2a24', '#d8d0c0', '#2a2a2a'][(r() * 5) | 0]; g.save(); g.rotate(r() * 6); g.fillRect((r() - .5) * P * .7, (r() - .5) * P * .7, 6 + r() * 12, 4 + r() * 8); g.restore(); } break;
    case 'paper': for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(220,214,200,.85)'; g.save(); g.rotate(r() * 6); g.fillRect((r() - .5) * P * .8, (r() - .5) * P * .8, 10 + r() * 8, 13 + r() * 6); g.restore(); } break;
    case 'skid': g.strokeStyle = 'rgba(10,10,10,.55)'; g.lineWidth = 6; for (const o of [-9, 9]) { g.beginPath(); g.moveTo(-P * .9, o); g.quadraticCurveTo(0, o + 18, P * .9, o + 4); g.stroke(); } break;
    case 'drain': g.rotate(-rr * 6.28); g.fillStyle = '#1c1c1c'; g.fillRect(-P * .25, -P * .14, P * .5, P * .28); g.fillStyle = '#3a3a3a'; for (let i = -3; i <= 3; i++) g.fillRect(i * P * .065 - 2, -P * .12, 3, P * .24); break;
    case 'manhole': g.fillStyle = '#2a2826'; g.beginPath(); g.arc(0, 0, P * .32, 0, 7); g.fill(); g.strokeStyle = '#4a4744'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, P * .29, 0, 7); g.stroke(); for (let i = -2; i <= 2; i++) { g.fillStyle = '#3a3734'; g.fillRect(-P * .22, i * P * .09 - 2, P * .44, 4); } break;
    case 'casings': for (let i = 0; i < 9; i++) { g.fillStyle = '#c8a040'; g.save(); g.rotate(r() * 6); g.fillRect((r() - .5) * P * .6, (r() - .5) * P * .6, 5, 2); g.restore(); } break;
    case 'debris': for (let i = 0; i < 10; i++) { g.fillStyle = ['#6a665e', '#4a4741', '#85807a'][(r() * 3) | 0]; g.beginPath(); const cx = (r() - .5) * P * .8, cy = (r() - .5) * P * .8, s = 3 + r() * 8; g.moveTo(cx, cy); g.lineTo(cx + s, cy + r() * s); g.lineTo(cx + r() * s, cy + s); g.fill(); } break;
    case 'glass': for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(190,220,235,${.4 + r() * .4})`; g.beginPath(); const cx = (r() - .5) * P * .8, cy = (r() - .5) * P * .8, s = 2 + r() * 5; g.moveTo(cx, cy); g.lineTo(cx + s, cy + r() * s); g.lineTo(cx + r() * s, cy + s); g.fill(); } break;
    case 'blood': { for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${70 + r() * 30},6,6,${.6 + r() * .3})`; g.beginPath(); g.ellipse((r() - .5) * P * .5, (r() - .5) * P * .5, 6 + r() * P * .25, 4 + r() * P * .18, r() * 6, 0, 7); g.fill(); } for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(80,8,8,.8)'; g.beginPath(); g.arc((r() - .5) * P, (r() - .5) * P, 1 + r() * 2.5, 0, 7); g.fill(); } break; }
    case 'bikes': for (let k = 0; k < 4; k++) { g.save(); g.translate((k - 1.5) * P * .7, (r() - .5) * 10); g.rotate((r() - .5) * .8); g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; for (const o of [-16, 16]) { g.beginPath(); g.arc(o, 0, 12, 0, 7); g.stroke(); } g.strokeStyle = '#e07a1a'; g.lineWidth = 4; g.beginPath(); g.moveTo(-16, 0); g.lineTo(-2, -10); g.lineTo(16, 0); g.moveTo(-2, -10); g.lineTo(0, 2); g.stroke(); g.restore(); } break;
  }
  g.restore();
}
function decalsInit() {
DECALS = []; extraDecals = [];
for (const o of F.objects) {
  const x0 = o.x - 1, y0 = o.y - 1;
  if (o.kind === 'decal') DECALS.push({ k: o.variant, x: x0 + .5 + (hash(x0, y0, 1) - .5) * .4, y: y0 + .5 + (hash(x0, y0, 2) - .5) * .4, s: hash(x0, y0, 9) * 1e9 });
  if (o.kind === 'blood' || o.kind === 'body') DECALS.push({ k: 'blood', x: x0 + .5, y: y0 + .5, s: hash(x0, y0, 5) * 1e9 });
  if (o.kind === 'bikes') DECALS.push({ k: 'bikes', x: x0 + o.w / 2, y: y0 + .5, s: 77 });
  if (o.kind === 'bloodtrail') for (let k = 0; k < 4; k++) DECALS.push({ k: 'blood', x: x0 + .2 + k * .25, y: y0 + .5 + (hash(x0, y0, k) - .5) * .4, s: hash(x0, y0, 30 + k) * 1e9 });
}
}
function paintChunk(cx, cy) {
  const S = CH * PPM, c = cnv(S, S), g = c.getContext('2d'), rs = CH * 8, rc = cnv(rs, rs), rg = rc.getContext('2d');
  const ox = cx * CH, oy = cy * CH;
  g.translate(-ox * PPM, -oy * PPM); rg.scale(8 / PPM, 8 / PPM); rg.translate(-ox * PPM, -oy * PPM);
  const pc = {}; for (const k in PATS) pc[k] = g.createPattern(PATS[k], 'repeat');
  for (let y = oy - 1; y <= oy + CH; y++) for (let x = ox - 1; x <= ox + CH; x++) {
    const t = T(x, y);
    if (INDOOR && t === 'wall') {   // 薄牆兩側露出的地板：每個角落取相鄰房間的地板
      for (const qy of [0, 1]) for (const qx of [0, 1]) { const sx = qx ? 1 : -1, sy = qy ? 1 : -1; let k = [T(x + sx, y), T(x, y + sy), T(x + sx, y + sy)].find(n => n !== 'wall' && n !== 'void' && PATS[n]) || 'wall';
        const px = (x + qx * .5) * PPM, py = (y + qy * .5) * PPM; g.fillStyle = pc[k]; g.fillRect(px, py, PPM / 2, PPM / 2); const rv = ROUGH[k] ?? 200; rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(px, py, PPM / 2, PPM / 2); }
      continue;
    }
    const pk = PATS[t] ? t : 'walk';
    g.fillStyle = pc[pk]; g.fillRect(x * PPM, y * PPM, PPM, PPM);
    const rv = ROUGH[pk] ?? 200; rg.fillStyle = `rgb(${rv},${rv},${rv})`; rg.fillRect(x * PPM, y * PPM, PPM, PPM);
  }
  // 草地邊緣：不規則的泥土與草叢，打散格子線
  for (let y = oy - 1; y <= oy + CH; y++) for (let x = ox - 1; x <= ox + CH; x++) {
    if (T(x, y) !== 'grass') continue; const r = rng(hash(x, y, 31) * 1e9);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = T(x + dx, y + dy); if (n === 'grass' || n === 'wall') continue;
      for (let i = 0; i < 7; i++) { const t = r(), px = (x + .5 + dx * .5 + (dy ? t - .5 : 0)) * PPM, py = (y + .5 + dy * .5 + (dx ? t - .5 : 0)) * PPM, rr = 6 + r() * 14; g.fillStyle = r() < .5 ? 'rgba(50,40,28,.7)' : 'rgba(38,51,31,.9)'; g.beginPath(); g.ellipse(px, py, rr, rr * .7, r() * 3, 0, 7); g.fill(); } }
  }
  // 路緣石與排水溝
  for (let y = oy - 1; y <= oy + CH; y++) for (let x = ox - 1; x <= ox + CH; x++) {
    if (T(x, y) !== 'walk') continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = T(x + dx, y + dy); if (n !== 'road' && n !== 'lot') continue;
      const cw = .13 * PPM, gw = .1 * PPM;
      const ex = dx > 0 ? (x + 1) * PPM : x * PPM, ey = dy > 0 ? (y + 1) * PPM : y * PPM;
      if (dx) { g.fillStyle = '#8f8b82'; g.fillRect(dx > 0 ? ex - cw : ex, y * PPM, cw, PPM); g.fillStyle = 'rgba(10,10,12,.55)'; g.fillRect(dx > 0 ? ex : ex - gw, y * PPM, gw, PPM); rg.fillStyle = '#303030'; rg.fillRect(dx > 0 ? ex : ex - gw, y * PPM, gw, PPM); }
      else { g.fillStyle = '#8f8b82'; g.fillRect(x * PPM, dy > 0 ? ey - cw : ey, PPM, cw); g.fillStyle = 'rgba(10,10,12,.55)'; g.fillRect(x * PPM, dy > 0 ? ey : ey - gw, PPM, gw); rg.fillStyle = '#303030'; rg.fillRect(x * PPM, dy > 0 ? ey : ey - gw, PPM, gw); }
    }
  }
  // 標線
  for (let y = oy - 1; y <= oy + CH; y++) for (let x = ox - 1; x <= ox + CH; x++) {
    const d = DEC(x, y); if (!d) continue; const X = x * PPM, Y = y * PPM, P = PPM;
    g.save(); g.globalAlpha = .82;
    if (d === 'cl-h' || d === 'cl-hm') { const yy = d === 'cl-h' ? Y : Y + P / 2; g.fillStyle = '#c9a43a'; g.fillRect(X, yy - 5, P, 3); g.fillRect(X, yy + 2, P, 3); }
    else if (d === 'cl-v') { g.fillStyle = '#c9a43a'; g.fillRect(X - 5, Y, 3, P); g.fillRect(X + 2, Y, 3, P); }
    else if (d === 'zb-v') { g.fillStyle = '#d8d4c8'; for (let i = 0; i < 4; i++) g.fillRect(X + 6 + i * P / 4, Y + 2, P / 8, P - 4); }
    else if (d === 'zb-h') { g.fillStyle = '#d8d4c8'; for (let i = 0; i < 4; i++) g.fillRect(X + 2, Y + 6 + i * P / 4, P - 4, P / 8); }
    else if (d === 'stall') { g.fillStyle = '#d8d4c8'; g.fillRect(X + 2, Y, 4, P); }
    else if (d === 'median') { g.globalAlpha = 1; g.fillStyle = '#5c5850'; g.fillRect(X, Y + P * .32, P, P * .36); g.fillStyle = '#8f8b82'; g.fillRect(X, Y + P * .32, P, 4); g.fillRect(X, Y + P * .68 - 4, P, 4); g.fillStyle = '#34452a'; g.fillRect(X, Y + P * .4, P, P * .2); }
    g.restore();
  }
  // 大範圍污漬（依世界座標決定，跨區塊連續）
  for (let y = oy - 2; y <= oy + CH + 1; y++) for (let x = ox - 2; x <= ox + CH + 1; x++) {
    const h = hash(x, y, 77); if (h > .22) continue; const t = T(x, y); if (t === 'wall' || t === 'grass' || t === 'tile' || t === 'wood') continue;
    const px = (x + hash(x, y, 78)) * PPM, py = (y + hash(x, y, 79)) * PPM, rr = (.5 + hash(x, y, 80) * 1.3) * PPM;
    const q = g.createRadialGradient(px, py, 0, px, py, rr); const wet = h < .07;
    q.addColorStop(0, wet ? 'rgba(6,8,12,.42)' : 'rgba(18,16,14,.22)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(px, py, rr, rr * .6, hash(x, y, 81) * 3, 0, 7); g.fill();
    if (wet) { const q2 = rg.createRadialGradient(px, py, 0, px, py, rr); q2.addColorStop(0, 'rgba(20,20,20,.8)'); q2.addColorStop(1, 'rgba(20,20,20,0)'); rg.fillStyle = q2; rg.beginPath(); rg.ellipse(px, py, rr, rr * .6, hash(x, y, 81) * 3, 0, 7); rg.fill(); }
  }
  for (const d of DECALS.concat(extraDecals)) {
    if (d.x < ox - 2 || d.x > ox + CH + 2 || d.y < oy - 2 || d.y > oy + CH + 2) continue;
    decal(g, d.k, d.x, d.y, rng(d.s));
    if (d.k === 'puddle' || d.k === 'oil') { rg.fillStyle = 'rgb(15,15,15)'; rg.beginPath(); rg.ellipse(d.x * PPM, d.y * PPM, PPM * .5, PPM * .3, 0, 0, 7); rg.fill(); }
  }
  return { c, rc };
}
export const GROUND_MAT = new Map();
export function bakeChunk(cx, cy) {
  const { c, rc } = paintChunk(cx, cy);
  if (INDOOR) { const q = c.getContext('2d'); for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) {
    const out = (a, b) => !inb(a, b) || T(a, b) === 'void'; if (T(x, y) === 'void') { q.clearRect(x * PPM, y * PPM, PPM, PPM); continue; }
    if (T(x, y) === 'wall') for (const sx of [-1, 1]) for (const sy of [-1, 1]) if ((out(x + sx, y) || out(x, y + sy)) && !roomAt(x + sx, y) && !roomAt(x, y + sy) && !roomAt(x + sx, y + sy)) q.clearRect((x + (sx > 0 ? .5 : 0)) * PPM, (y + (sy > 0 ? .5 : 0)) * PPM, PPM / 2, PPM / 2); }   // 外牆外側的半格也清掉
  }   // 樓板以外：全黑
  if (INDOOR) for (const o of F.objects) if (pitOf(o)) { const q = RECT.get(o); c.getContext('2d').clearRect((q[0] + .02) * PPM, (q[1] + .02) * PPM, (q[2] - q[0] - .04) * PPM, (q[3] - q[1] - .04) * PPM); }   // 往下的樓梯：地板真的開一個洞（畫布已經移到世界座標）
  const map = ctex(c, false), rough = ctex(rc, false, false);
  map.wrapS = map.wrapT = rough.wrapS = rough.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0, alphaTest: INDOOR ? .5 : 0 });
  const g = new THREE.PlaneGeometry(CH, CH); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(cx * CH + CH / 2, 0, cy * CH + CH / 2); mesh.receiveShadow = true;
  mesh.userData.bytes = c.width * c.height * 4 * 1.34 + rc.width * rc.height * 4 * 1.34;
  return mesh;
}

/* ---------------- 物件模型 ---------------- */
const mats = new Map();
export function M(color, o = {}, cut = false) {   // 家具、障礙物預設不被剖切；只有牆、門、天花板燈會被切掉
 const k = color + JSON.stringify(o) + cut; if (!mats.has(k)) { const m = new THREE.MeshStandardMaterial({ color, roughness: .7, ...o }); mats.set(k, cut ? cutMat(m) : m); } return mats.get(k); }
export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; parent && parent.add(m); return m; }
function cyl(r1, r2, h, mat, x, y, z, parent, seg = 10) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; parent && parent.add(m); return m; }
const GLASS = M(0x1c242e, { roughness: .1, metalness: .3 });


function vehicle(g, L, Wd, Hh, color, opt = {}) {
  const body = M(color, { roughness: opt.burnt ? .95 : .35, metalness: opt.burnt ? 0 : .3 });
  box(L, Hh * .45, Wd, body, 0, Hh * .18, 0, g);
  const cab = opt.cab ?? [.5, .02];
  box(L * cab[0], Hh * .4, Wd * .9, opt.burnt ? M(0x1a1714, { roughness: 1 }) : GLASS, L * cab[1], Hh * .63, 0, g);
  if (!opt.burnt) box(L * cab[0] * .92, .04, Wd * .86, body, L * cab[1], Hh * 1.03, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = cyl(Hh * .17, Hh * .17, .1, M(0x111111, { roughness: .9 }), sx * L * .32, Hh * .17, sz * (Wd / 2 - .03), g, 12); w.rotation.x = Math.PI / 2; w.position.y = Hh * .17; }
  if (opt.burnt) { for (let i = 0; i < 5; i++) { const s = box(.2 + Math.random() * .3, .05, .2, M(0x0a0908), (Math.random() - .5) * L * .8, Hh * .64, (Math.random() - .5) * Wd * .6, g); s.castShadow = false; } }
  else { box(.04, Hh * .1, Wd * .25, M(0xfff1c8, { emissive: 0xfff1c8, emissiveIntensity: .6 }), L / 2, Hh * .38, Wd * .3, g); box(.04, Hh * .1, Wd * .25, M(0xfff1c8, { emissive: 0xfff1c8, emissiveIntensity: .6 }), L / 2, Hh * .38, -Wd * .3, g); box(.03, Hh * .08, Wd * .2, M(0x8a0a08, { emissive: 0x600000 }), -L / 2, Hh * .4, Wd * .32, g); box(.03, Hh * .08, Wd * .2, M(0x8a0a08, { emissive: 0x600000 }), -L / 2, Hh * .4, -Wd * .32, g); }
  return g;
}
function human(g, coat) {
  box(.32 * 1.9 * U, .5 * 1.9 * U, .2 * 1.9 * U, M(coat), 0, 0.02, 0, g);
}
function signTexture(text, color, bg = '#111') {
  const c = cnv(512, 112), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 512, 112); g.font = 'bold 68px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = color; g.fillText(text, 256, 58); g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = .55; g.fillText(text, 256, 58);
  return ctex(c, false);
}
export function flameMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uS: { value: Math.random() * 10 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vUv;uniform float uT,uS;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec2 p=vUv;float t=uT*1.6+uS;float y=p.y;
 float off=(n(vec2(y*3.-t*2.,uS))-.5)*.35*y;float x=abs(p.x-.5+off);
 float w=(1.-y)*.42*(.85+.15*sin(t*5.+y*7.));
 float f=smoothstep(w,w*.25,x)*smoothstep(1.,.2,y)*smoothstep(0.,.06,y);
 f*=.55+.7*n(vec2(p.x*5.,p.y*6.-t*5.));
 vec3 c=mix(vec3(1.,.22,.02),vec3(1.,.85,.45),smoothstep(.35,1.,f));
 gl_FragColor=vec4(c*f*1.8,f);}`
  });
}

/* ---------------- Blender 做的零件（tools/blender/hotel.py → data/furn.json，單位公尺） ---------------- */
const FGEO = {}, FMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }), FCUT = cutMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }));
function furnGeo(k) {
  if (FGEO[k]) return FGEO[k]; const j = FURN[k], dec = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
  const p = dec(j.p, Int16Array), n = dec(j.n, Int8Array), c = dec(j.c, Uint8Array), g = new THREE.BufferGeometry(), q = new THREE.Color(), P = new Float32Array(p.length), N = new Float32Array(p.length), C = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { q.setRGB(c[i] / 255, c[i + 1] / 255, c[i + 2] / 255, THREE.SRGBColorSpace); for (let a = 0; a < 3; a++) { P[i + a] = p[i + a] / 4000 * U; N[i + a] = n[i + a] / 127; } C[i] = q.r; C[i + 1] = q.g; C[i + 2] = q.b; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(dec(j.i, Uint16Array), 1)); return FGEO[k] = g;
}
export function furn(k, parent, cut) { if (parent) parent.userData.furn ??= k; const m = new THREE.Mesh(furnGeo(k), cut ? FCUT : FMAT); m.castShadow = m.receiveShadow = true; parent && parent.add(m); return m; }
const PIT = new Set(['往下：2 樓', '往下：1 樓', '往下：地下室']);
const pitOf = o => o.kind === 'stairs' && o.h === 2 && (o.w === 2 || o.variant === 'blocked') && PIT.has(o.name);   // 一格寬的是 2 樓長滿菌絲、下不去的那座
// 靠牆的家具背對哪一面牆：先挑北、西（正面會朝著鏡頭），再來南、東
const FACE = { N: 0, W: Math.PI / 2, S: Math.PI, E: -Math.PI / 2 }, DIRS = { N: [0, -1], W: [-1, 0], S: [0, 1], E: [1, 0] };
const backWall = (x0, y0, order = ['N', 'W', 'S', 'E']) => order.find(d => T(x0 + DIRS[d][0], y0 + DIRS[d][1]) === 'wall') || 'N';
// 窗戶：窗框、窗簾（隨便幾扇）、一片看得穿的玻璃
const GLASSM = cutMat(new THREE.MeshStandardMaterial({ color: 0x9fc4d4, transparent: true, opacity: .2, roughness: .08, metalness: .1, depthWrite: false, side: THREE.DoubleSide }));
function buildWindows() {
  for (const p of PANES) {
    const bl = blindOf(p.x, p.y), ins = bl ? FACE[{ N: 'S', S: 'N', E: 'W', W: 'E' }[bl]] : paneH(p.x, p.y) ? (roomAt(p.x, p.y + 1) ? 0 : Math.PI) : (roomAt(p.x + 1, p.y) ? Math.PI / 2 : -Math.PI / 2);   // 室內在哪一側
    p.ix = p.x + .5 + Math.sin(ins) * .55; p.iz = p.y + .5 + Math.cos(ins) * .55;   // 室內那一側（碎玻璃掉的地方）
    const g = new THREE.Group(), ax = Math.round(Math.cos(ins)), az = -Math.round(Math.sin(ins)), win = s => inb(p.x + ax * s, p.y + az * s) && F.styles[I(p.x + ax * s, p.y + az * s)] === 'window';
    furn('window0', g, true); if (bl) { furn('rod', g, true); furn('curtainshut', g, true); } else if (!innerPane(p.x, p.y)) { furn('rod', g, true); if (!win(-1)) furn('curtain', g, true); if (!win(1)) furn('curtainr', g, true); } place(g, p.x + .5, p.y + .5, ins);   // 窗簾收在整組窗的兩端；隔間的玻璃牆不掛
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(.94, mU(1.36)), GLASSM), gg = new THREE.Group(); gl.position.y = mU(1.54); gg.userData.dyn = true; gg.add(gl); place(gg, p.x + .5, p.y + .5, ins); p.mesh = gg; p.glass = gl;
  }
  F.tiles.forEach((t, i) => { if (t !== 'wall' || F.styles[i] !== 'rail') return; const x = i % W, y = (i / W) | 0, r = (a, b) => inb(a, b) && F.styles[I(a, b)] === 'rail';   // 欄杆一格一段，轉角兩個方向都有
    if (r(x - 1, y) || r(x + 1, y)) place(railSeg(), x + .5, y + .5, 0); if (r(x, y - 1) || r(x, y + 1)) place(railSeg(), x + .5, y + .5, Math.PI / 2); });
}
const railSeg = () => { const g = new THREE.Group(); furn('railing', g); return g; };
// 門的樣子照它打不打得破（主人 2026-12-17：木門打得破、鐵門打不破，看門就知道）：鐵門、裡面被家具頂住的木門（打過以後裂得更開）、一般木門
export const doorKind = d => d.o.tough === 'iron' ? 'irondoor' : d.o.tough === 'jam' ? (d.cracked ? 'doorjam1' : 'doorjam0') : 'doorleaf';
export function doorLook(d) {
  if (!d.mesh?.look) return; const k = doorKind(d), m = d.mesh; if (m.look === k) return; m.look = k; m.leaf.parent.remove(m.leaf);
  if (/^doorjam/.test(k)) { m.leaf = furn(k, m.g, true); m.leaf.rotation.y = d.o.inside === 'S' || d.o.inside === 'E' ? Math.PI : 0; } else m.leaf = furn(k, m.pivot, true);   // 頂住的門不會轉，直接放在門框正中間
  m.leaf.visible = !d.broken;
}
// 玻璃破掉的樣子：換成窗框上剩下的尖角
export function doorWreck(d) { if (d.wreck || !d.mesh) return; d.wreck = true; if (d.mesh.v === 'lift' || !INDOOR || d.o.variant === 'shutter') return; furn('doorwreck', d.mesh.g, true); }
export function paneBroken(p) { p.broken = true; if (!p.mesh || !p.glass) return; p.mesh.remove(p.glass); p.glass = null; const m = furn('glassbroken', p.mesh, true); m.castShadow = false; }

function place(g, x, z, rot = 0) { g.position.set(x, 0, z); g.rotation.y = rot; OBJ.add(g); return g; }
function roofH(x, y) { return inb(x, y) && F.tiles[I(x, y)] === 'wall' ? BH[I(x, y)] : 0; }

export function buildObjects() {
  // 開過的門：用相鄰牆判斷方向
  for (const d of DOORS) {
    const horiz = T(d.x - 1, d.y) === 'wall' || T(d.x + 1, d.y) === 'wall';
    const g = new THREE.Group(); g.userData.dyn = true; g.position.set(d.x + .5, 0, d.y + .5); if (!horiz) g.rotation.y = Math.PI / 2; OBJ.add(g);
    const v = d.o.variant, hh = 2.1 * U;
    if (INDOOR && v !== 'auto' && v !== 'shutter') {   // 旅館的門：Blender 做的門框與門板
      if (d.o.name === '電梯') { const leaf = furn('liftdoor', g, true); d.mesh = { g, pivot: g, leaf, v: 'lift' }; doorMeshes.push(d); continue; }
      furn('doorframe', g, true); const pivot = new THREE.Group(); pivot.position.set(-mU(.685), 0, 0); g.add(pivot);
      d.mesh = { g, pivot, leaf: furn('doorleaf', pivot, true), v, look: 'doorleaf' }; doorLook(d); if (/^314/.test(d.o.name)) furn('keypad', g, true).position.set(mU(.86), 0, mU(-.14)); doorMeshes.push(d); continue;
    }
    box(1, .12, .14, M(0x2a2622, {}, true), -0, hh, 0, g);
    const pivot = new THREE.Group(); pivot.position.set(-.48, 0, 0); g.add(pivot);
    const leaf = box(.94, hh, .05, v === 'auto' ? M(0x9fc0d0, { transparent: true, opacity: .35, roughness: .05 }, true) : v === 'shutter' ? M(0x6c6e70, { metalness: .5, roughness: .5 }, true) : M(0x5a3a24, {}, true), .47, 0, 0, pivot);
    d.mesh = { g, pivot, leaf, v }; doorMeshes.push(d);
  }
  for (const o of F.objects) {
    const x0 = o.x - 1, y0 = o.y - 1, cx = o.px ?? x0 + o.w / 2, cz = o.pz ?? y0 + o.h / 2, horiz = o.w >= o.h, L = Math.max(o.w, o.h), Wd = Math.min(o.w, o.h);
    const rot = horiz ? 0 : Math.PI / 2, jit = (hash(x0, y0, 4) - .5) * .18, g = new THREE.Group();
    if (INDOOR && indoorObj(o, g, x0, y0, cx, cz, L, Wd, rot)) { settle(o, g, x0, y0); spotFor(o, g.position.x, g.position.z, false, g); continue; }
    switch (o.kind) {
      case 'car': case 'taxi': case 'police': case 'wreck': {
        const one = o.w === 1 && o.h === 1, len = one ? 2.2 : L * .95, wid = .92;
        const burnt = o.kind === 'wreck', col = o.kind === 'taxi' ? 0xd9a514 : o.kind === 'police' ? 0x1a1c22 : burnt ? 0x2a2622 : [0x6a1d18, 0x2a3a52, 0x8a8a86, 0x1f2a22, 0xb8b4aa, 0x3a3a3c][(hash(x0, y0, 6) * 6) | 0];
        vehicle(g, len, wid, .78, col, { burnt });
        if (o.kind === 'taxi') { box(.3, .08, .2, M(0xfff2b0, { emissive: 0xffd070, emissiveIntensity: .8 }), 0, .82, 0, g); }
        if (o.kind === 'police') { box(len * .8, .3, wid * .95, M(0xe8e8e8), 0, .14, 0, g).scale.y = .6; const r = box(.18, .07, .28, M(0xff2020, { emissive: 0xff0000, emissiveIntensity: 2 }), 0, .82, -.15, g), b = box(.18, .07, .28, M(0x2040ff, { emissive: 0x0030ff, emissiveIntensity: 2 }), 0, .82, .15, g); EMIT.push({ k: 'police', r: r.material, b: b.material }); LIGHTS.push({ x: cx, y: 1.3, z: cz, col: new THREE.Color(1, .1, .1), int: 9, range: 6, k: 'police' }); }
        place(g, cx, cz, (one ? hash(x0, y0, 8) * 6.28 : rot) + jit); break;
      }
      case 'bus': case 'wreckbus': vehicle(g, L * .98, 1.15, 1.6, o.kind === 'bus' ? 0x2a5a8a : 0x1e1b18, { burnt: o.kind === 'wreckbus', cab: [.94, 0] }); place(g, cx, cz, rot + jit * .5); break;
      case 'truck': { vehicle(g, L * .95, 1, 1.25, 0x8a8478, { cab: [.3, .33] }); box(L * .62, 1.1, .98, M(0xb8b2a4), -L * .16, .3, 0, g); if (o.name === '翻倒的貨車') { g.rotation.z = Math.PI / 2; g.position.y = .5; } place(g, cx, cz, rot + jit); if (o.name === '翻倒的貨車') { g.rotation.set(0, rot, Math.PI / 2 - .05); g.position.y = .5; } break; }
      case 'armor': { vehicle(g, L * .95, 1.05, 1.35, 0x3d4430, { cab: [.6, -.05] }); box(.5, .25, .4, M(0x2f3526), 0, 1.4, 0, g); box(.7, .06, .06, M(0x222), .4, 1.52, 0, g); place(g, cx, cz, rot + jit * .3); break; }
      case 'tree': {
        const r = rng(hash(x0, y0, 12) * 1e9); cyl(.06, .1, 1.6, M(0x3a2a1e, { roughness: 1 }), 0, 0, 0, g, 7);
        for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.55 + r() * .35, 0), M([0x24361c, 0x2c4022, 0x1d2c18][i % 3], { roughness: .9, flatShading: true })); m.position.set((r() - .5) * .7, 1.7 + r() * .8, (r() - .5) * .7); m.castShadow = m.receiveShadow = true; g.add(m); }
        place(g, cx, cz, r() * 6); break;
      }
      case 'lamp': {
        const dir = T(x0, y0 + 1) === 'road' ? [0, 1] : T(x0, y0 - 1) === 'road' ? [0, -1] : T(x0 + 1, y0) === 'road' ? [1, 0] : [-1, 0];
        cyl(.035, .05, 2.7, M(0x2c2e30, { metalness: .6, roughness: .4 }), 0, 0, 0, g, 8);
        const arm = box(.6, .05, .05, M(0x2c2e30), .3, 2.65, 0, g);
        box(.3, .07, .16, M(0xffe0a8, { emissive: 0xffc070, emissiveIntensity: 3 }), .58, 2.58, 0, g);
        place(g, cx, cz, Math.atan2(-dir[1], dir[0]));
        LIGHTS.push({ x: cx + dir[0] * .58, y: 2.5, z: cz + dir[1] * .58, col: new THREE.Color(1, .72, .42), int: 16, range: 6.5, k: 'lamp' }); break;
      }
      case 'barrier': {
        const hz = T(x0 - 1, y0) !== 'wall' && F.objects.some(p => p.kind === 'barrier' && p.y === o.y && Math.abs(p.x - o.x) === 1);
        box(.95, .42, .3, M(0x9a958a, { roughness: .9 }), 0, 0, 0, g); box(.95, .08, .31, M(0xb03020), 0, .3, 0, g);
        place(g, cx, cz, (hz ? 0 : Math.PI / 2) + jit * .5); break;
      }
      case 'fence': { const len = L; for (let i = 0; i <= len; i += 1) cyl(.025, .025, 1.1, M(0x555a5e, { metalness: .6 }), 0, 0, i - len / 2, g, 6); const c = cnv(64, 64), q = c.getContext('2d'); q.strokeStyle = '#aab'; q.lineWidth = 3; for (let i = -64; i < 128; i += 16) { q.beginPath(); q.moveTo(i, 0); q.lineTo(i + 64, 64); q.moveTo(i + 64, 0); q.lineTo(i, 64); q.stroke(); } const t = ctex(c); t.repeat.set(len * 3, 3); const p = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.05), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .3, side: THREE.DoubleSide, metalness: .5, roughness: .5 })); p.rotation.y = Math.PI / 2; p.position.y = .55; p.castShadow = true; g.add(p); place(g, cx, cz, horiz ? Math.PI / 2 : 0); break; }
      case 'tent': { const m = new THREE.Mesh(new THREE.CylinderGeometry(.01, 1.05, 1.3, 4, 1), M(0xd8d4c8, { roughness: .9, flatShading: true })); m.position.y = .65; m.rotation.y = Math.PI / 4; m.scale.set(1, 1, .8); m.castShadow = m.receiveShadow = true; g.add(m); box(.3, .3, .02, M(0xc02018), 0, .5, .72, g); place(g, cx, cz, jit); break; }
      case 'shelter': { box(L * .95, .05, .6, M(0x2a3a4a), 0, 1.25, 0, g); for (const s of [-1, 1]) box(.05, 1.25, .05, M(0x333), s * L * .45, 0, -.25, g); const back = box(L * .9, 1, .03, M(0x9fc0d0, { transparent: true, opacity: .3, roughness: .05 }), 0, .2, -.27, g); back.castShadow = false; box(L * .3, .7, .03, M(0xfff4d8, { emissive: 0xffe8b8, emissiveIntensity: 1.2 }), -L * .25, .35, -.25, g); place(g, cx, cz, rot); break; }
      case 'kiosk': { box(.9, 1.1, .9, M(o.name === '收銀亭' ? 0xb8b2a4 : 0x2d4a3a), 0, 0, 0, g); box(1.05, .06, 1.05, M(0x6a1e18), 0, 1.15, 0, g); place(g, cx, cz, jit); break; }
      case 'dump': box(.95, .75, .7, M(0x24452e, { metalness: .4, roughness: .6 }), 0, 0, 0, g), box(1, .06, .75, M(0x1c3624), 0, .76, 0, g), place(g, cx, cz, jit * 2); break;
      case 'pump': { box(.45, 1, .3, M(0xd8d4c8), 0, 0, 0, g); box(.3, .2, .02, M(0x80d0ff, { emissive: 0x60b0ff, emissiveIntensity: 1.2 }), 0, .7, .16, g); place(g, cx, cz, 0); LIGHTS.push({ x: cx, y: 1.2, z: cz + .3, col: new THREE.Color(.75, .9, 1), int: 3, range: 3, k: 'neon', ph: Math.random() * 9 }); break; }
      case 'cart': { const m = M(0x9aa0a6, { metalness: .7, roughness: .4 }); box(.5, .35, .35, m, 0, .3, 0, g).material = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, wireframe: true }); box(.5, .03, .35, m, 0, .3, 0, g); place(g, cx, cz, hash(x0, y0, 3) * 6.28); break; }
      case 'cart2': { box(.9, .8, .5, M(0xd8d0c0), 0, .15, 0, g); cyl(.02, .02, 1.6, M(0x444), 0, 0, 0, g); const u = new THREE.Mesh(new THREE.ConeGeometry(.75, .3, 8), M(0xc03020, { roughness: .8 })); u.position.y = 1.75; u.castShadow = true; g.add(u); place(g, cx, cz, jit); break; }
      case 'hydrant': cyl(.1, .12, .5, M(0xb02018, { roughness: .5 }), 0, 0, 0, g, 10), place(g, cx, cz, 0); break;
      case 'pallet': box(.9, .12, 1.8, M(0x8a6a44), 0, 0, 0, g), box(.8, .5, .8, M(0x6a5a40), 0, .12, -.4, g), box(.8, .4, .7, M(0x5a6a48), 0, .12, .45, g), place(g, cx, cz, jit); break;
      case 'shelf': box(o.w * .9, 1.5, o.h * .9 * (o.w > 1 ? .5 : 1), M(0x7a7470), 0, 0, 0, g), place(g, cx, cz, 0); break;
      case 'counter': box(o.w * .95, .9, o.h * .6, M(0x5a4a3c), 0, 0, 0, g), place(g, cx, cz, 0); break;
      case 'fridge': box(.9, 1.6, .7, M(0xc8d8e0, { emissive: 0x70b8e0, emissiveIntensity: .12 }), 0, 0, 0, g), place(g, cx, cz, 0), LIGHTS.push({ x: cx, y: 1, z: cz + .5, col: new THREE.Color(.6, .85, 1), int: 2.5, range: 2.6, k: 'neon', ph: 0 }); break;
      case 'crate': box(.8, .7, .8, M(0x8a6e48), 0, 0, -.4, g), box(.75, .6, .75, M(0x7a6040), 0, 0, .45, g), place(g, cx, cz, jit); break;
      case 'table': case 'desk': box(.9, .05, .7, M(0x6a5038), 0, .72, 0, g), [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(.04, .72, .04, M(0x333), a * .4, 0, b * .3, g)), place(g, cx, cz, jit); break;
      case 'body': { const c = M(0x2a2826, { roughness: .9 }); box(.5 * 1.9 * U, .12, .3, c, 0, 0, 0, g); box(.5, .1, .14, M(0x24262a), .55, 0, .08, g); box(.5, .1, .14, M(0x24262a), .55, 0, -.1, g); box(.13, .12, .13, M(0x8a7a6a), -.33, 0, 0, g); place(g, cx, cz, hash(x0, y0, 2) * 6.28); break; }
      case 'fire': {
        const r = rng(hash(x0, y0, 14) * 1e9);
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.7 + r() * .4, 1.1 + r() * .8), flameMat()); m.position.set((r() - .5) * .6, .55 + r() * .2, (r() - .5) * .6); m.geometry.translate(0, .1, 0); m.userData.dyn = true; g.add(m); FLAMES.push(m); }
        for (let i = 0; i < 4; i++) box(.3 + r() * .3, .08, .1, M(0x140d08, { emissive: 0x401000, emissiveIntensity: .8 }), (r() - .5) * .6, 0, (r() - .5) * .6, g).rotation.y = r() * 3;
        place(g, cx, cz, 0); break;
      }
      case 'sign': {
        const colr = { fire: '#ff8a6a', police: '#9ab8ff', mall: '#ffb060', store: '#78e8ff', pharm: '#80ffa8' }[o.variant] || '#ffd890';
        const len = Math.min(o.w, 8) * .9, hh = len * .2, rh = roofH(x0 + (o.w >> 1), y0);
        const tex = signTexture(o.name, colr), p = new THREE.Mesh(new THREE.PlaneGeometry(len, hh), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.6, side: THREE.DoubleSide }));
        p.position.y = rh + .35 + hh / 2; g.add(p); box(len, .06, .06, M(0x222), 0, rh + .3, -.05, g); for (const s of [-1, 1]) box(.05, .35 + hh, .05, M(0x222), s * len * .4, rh, -.08, g);
        place(g, x0 + o.w / 2, y0 + .55, 0);
        const c = new THREE.Color(colr); LIGHTS.push({ x: x0 + o.w / 2, y: rh ? 2.4 : 1.6, z: rh ? y0 - .7 : y0 + .5, col: c, int: 9, range: 5, k: 'neon', ph: Math.random() * 9 });
        if (rh === 0) { /* 地面招牌 */ }
        break;
      }
      case 'streetname': { cyl(.03, .03, 2.2, M(0x3a3c3e, { metalness: .6 }), 0, 0, 0, g, 6); const t = signTexture(o.name, '#f0f0e8', '#1d5a32'); const p = new THREE.Mesh(new THREE.PlaneGeometry(.9, .2), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide })); p.position.y = 2.15; g.add(p); place(g, x0 + .5, y0 + .5, Math.PI / 4); break; }
      case 'tank': { const rh = roofH(x0, y0); cyl(.8, .8, 1.3, M(0x6a5a48, { roughness: .9 }), 0, rh + .6, 0, g, 14); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(.03, .03, .6, M(0x333), a * .5, rh, b * .5, g, 5); const c = new THREE.Mesh(new THREE.ConeGeometry(.85, .4, 14), M(0x4a3e32)); c.position.y = rh + 2.1; g.add(c); place(g, cx, cz, 0); break; }
      case 'escape': {
        const wx = x0, out = T(wx - 1, y0 + 2) !== 'wall' ? -1 : 1, rh = roofH(wx, y0 + 2), face = out < 0 ? wx : wx + 1, mt = M(0x22201e, { metalness: .6, roughness: .6 });
        for (let lv = 1.6; lv < rh - .2; lv += 1.6) { box(.4, .04, L * .7, mt, 0, lv, 0, g).position.x = out * .2; const rail = box(.02, .45, L * .7, mt, 0, lv, 0, g); rail.position.x = out * .4; const st = box(.35, .04, 1.4, mt, 0, lv - .8, 0, g); st.position.x = out * .2; st.rotation.x = .9; }
        place(g, face, cz, 0); break;
      }
      case 'stairs': {
        if (o.variant === 'subway') { const mt = M(0x3a5a3a, { metalness: .5 }); for (const s of [-1, 1]) box(1, .5, .04, mt, 0, 0, s * .45, g); box(.04, .5, .9, mt, -.5, 0, 0, g); const hole = new THREE.Mesh(new THREE.PlaneGeometry(.9, .85), M(0x050607)); hole.rotation.x = -Math.PI / 2; hole.position.y = .02; g.add(hole); cyl(.03, .03, 1.8, M(0x333), -.5, 0, .5, g, 6); box(.35, .35, .05, M(0x40c060, { emissive: 0x30a050, emissiveIntensity: 1.4 }), -.5, 1.7, .5, g); place(g, cx, cz, 0); LIGHTS.push({ x: cx - .5, y: 1.7, z: cz + .6, col: new THREE.Color(.4, 1, .5), int: 4, range: 3.5, k: 'neon', ph: 1 }); }
        else { const rh = roofH(x0 + 1, y0) || 5, mt = M(0x2a2826, { metalness: .6 }); for (const s of [-1, 1]) box(.03, rh, .03, mt, .45, 0, s * .2, g); for (let y = .3; y < rh; y += .3) box(.03, .02, .4, mt, .45, y, 0, g); place(g, cx, cz, 0); }
        break;
      }
      case 'investigation': {
        spotFor(o, cx, cz, true); break;
      }
      case 'exit': { const r = new THREE.Mesh(new THREE.RingGeometry(.7, .82, 32), new THREE.MeshBasicMaterial({ color: 0x78e696, transparent: true, opacity: .8 })); r.rotation.x = -Math.PI / 2; r.position.set(cx, .03, cz); r.userData.dyn = true; OBJ.add(r); EMIT.push({ k: 'exit', m: r }); break; }
    }
  }
  if (INDOOR) { buildWindows(); }
  // 屋頂設備
  if (!INDOOR) {
  const ac = new THREE.InstancedMesh(new THREE.BoxGeometry(.55, .35, .45), M(0x8a8a86, { metalness: .3 }), 400); let n = 0; const mtx = new THREE.Matrix4();
  for (const b of BLD) for (const j of b.walls) { const x = j % W, y = (j / W) | 0, h = hash(x, y, 19); if (h < .05 && n < 400) { mtx.makeRotationY(hash(x, y, 20) * 3); mtx.setPosition(x + .5, BH[j] + .17, y + .5); ac.setMatrixAt(n++, mtx); } }
  ac.count = n; ac.castShadow = true; OBJ.add(ac);
  }
  // 火光聚成幾個光源
  const cl = new Map(); for (const o of F.objects) if (o.kind === 'fire') { const k = ((o.x - 1) / 2 | 0) + ',' + ((o.y - 1) / 2 | 0); const e = cl.get(k) || { x: 0, z: 0, n: 0 }; e.x += o.x - .5; e.z += o.y - .5; e.n++; cl.set(k, e); }
  for (const e of cl.values()) LIGHTS.push({ x: e.x / e.n, y: 1.1, z: e.z / e.n, col: new THREE.Color(1, .5, .16), int: 14, range: 6, k: 'fire', ph: Math.random() * 9 });
  mergeStatic(OBJ);
  return OBJ;
}
/* ---------------- 室內家具的擺放與碰撞（主人 2026-12-17：要貼著牆、碰撞要對得上看到的東西） ---------------- */
// 模型轉好方向以後量出實際佔的長方形（RECT），背面貼齊牆面；碰撞、互動距離、地板的洞都用同一份，不再用整格去擋。
export const RECT = new WeakMap();   // 地圖物件 → [x0, z0, x1, z1]
export let FRN = null;               // 每一格碰得到哪些長方形
const WALLED = new Set(['bed', 'nightstand', 'wardrobe', 'desk', 'cabinet', 'shelf', 'fridge', 'counter', 'sofa', 'toilet', 'sink', 'tub', 'console', 'firebox', 'cart', 'armchair']);
const GHOST = new Set(['rug', 'body', 'corpse', 'document', 'casings', 'light', 'firebox', 'blood', 'decal']);   // 不擋路的
// 量的時候不算的部分（打開的門片、扶手外的碎片）：[半寬, 背面, 半寬, 正面]，公尺
const FOOT = { wardrobe1: [-.82, -.32, .82, .32], fridge1: [-.42, -.32, .42, .32], stairdown: [-1.87, -1.87, 1.87, 1.87], stairup: [-1.87, -1.87, 1.87, 1.87], stairupblock: [-.90, -1.87, .90, 1.87], bed0: [-1.145, -.92, 1.83, .92], bed1: [-1.145, -.92, 1.83, .92], bed2: [-1.145, -.92, 1.83, .92], plantpot: [-.20, -.20, .20, .20], wardrobe2: [-.82, -.32, .82, .32], fridge2: [-.42, -.32, .42, .32], dryer: [-.37, -.35, .37, .33], dryerbag: [-.37, -.35, .37, .33], lockers: [-.95, -.25, .95, .25], shredder: [-.19, -.15, .19, .15], watercooler: [-.16, -.16, .16, .22], umbrella: [-.45, -.45, .45, .45], ashtable: [-.45, -.45, .45, .45], planter: [-.80, -.22, .80, .22], stairmyc: [-.90, -1.87, .90, 1.87], benchseat: [-.60, -.18, .60, .18], railing: [-.95, -.11, .95, .11], floorlamp: [-.15, -.15, .15, .15], bin: [-.18, -.18, .18, .18], toilet: [-.22, -.36, .22, .32],
  frontdesk2: [-2.72, -.42, 2.72, .40], barcounter: [-5.5, -.36, 5.5, .36], flowertable: [-.76, -.76, .76, .76], stairgate: [-2.09, -2.10, 2.09, 2.10], sofadown: [-1.1, -.47, 1.1, .47], duffel: [-.40, -.22, .40, .22], guncase: [-.64, -.25, .64, .25], cctvdesk: [-3.2, -.41, 3.2, .42] };
const TALL = new Set(['pillar', 'revolve']);   // 跟牆一樣高、會擋住主角的：跟著牆一起剖切
const _bx = new THREE.Box3();
function measure(g) {
  g.updateMatrixWorld(true); const f = FOOT[g.userData.furn]; _bx.makeEmpty();
  if (f) { const v = new THREE.Vector3(); for (const x of [f[0], f[2]]) for (const z of [f[1], f[3]]) _bx.expandByPoint(v.set(mU(x), 0, mU(z)).applyMatrix4(g.matrixWorld)); } else _bx.setFromObject(g, true);
  return [_bx.min.x, _bx.min.z, _bx.max.x, _bx.max.z];
}
// 從 (x, z) 往 d 方向找到的第一面牆，室內側的牆面在哪裡；3 格內沒有牆回傳 null
function wallFace(x, z, d) {
  const [dx, dz] = DIRS[d], cx = Math.floor(x), cz = Math.floor(z);
  for (let k = 0; k < 4; k++) { const a = cx + dx * k, b = cz + dz * k; if (T(a, b) !== 'wall') continue; const f = (dx ? a : b) + .5 - (dx + dz) * WT; if ((f - (dx ? x : z)) * (dx + dz) > -.2) return f; }
  return null;
}
const SIDE = { N: ['W', 'E'], S: ['W', 'E'], W: ['N', 'S'], E: ['N', 'S'] }, EDGE = { W: 0, N: 1, E: 2, S: 3 };
function flush(g, d, gap = .008, px = g.position.x, pz = g.position.z) { const f = wallFace(px, pz, d); if (f == null) return; const q = measure(g), [dx, dz] = DIRS[d], k = f - (dx + dz) * gap - q[EDGE[d]]; if (dx) g.position.x += k; else g.position.z += k; }
function settle(o, g, x0, y0) {
  const k = o.kind;
  if (o.px != null) { g.position.x = o.px; g.position.z = o.pz; if (o.face && !o.free) flush(g, o.face); }
  else if (k === 'stairs' && o.w === 2 && o.h === 2 && g.userData.furn) { flush(g, 'N', 0); if (T(x0 - 1, y0) === 'wall') flush(g, 'W', 0); }
  else if (k === 'stairs' && g.userData.furn) { flush(g, 'N', 0); flush(g, 'E', 0); }
  else if (k === 'chair') { const d = Object.keys(DIRS).find(d => F.objects.some(p => p.kind === 'desk' && x0 + DIRS[d][0] === p.x - 1 && y0 + DIRS[d][1] === p.y - 1)); if (d && T(x0 + 2 * DIRS[d][0], y0 + 2 * DIRS[d][1]) === 'wall') { g.position.x = x0 + .5 + DIRS[d][0] * 1.3; g.position.z = y0 + .5 + DIRS[d][1] * 1.3; } }
  else if (WALLED.has(k)) {
    const b = k === 'nightstand' && F.objects.find(p => p.kind === 'bed' && Math.abs(p.x - o.x) <= 1 && o.y >= p.y && o.y < p.y + p.h), cells = (d, i) => { const [a, c] = DIRS[d]; return T(a ? (a > 0 ? x0 + o.w : x0 - 1) : x0 + i, c ? (c > 0 ? y0 + o.h : y0 - 1) : y0 + i) === 'wall'; };
    const ok = d => [...Array(DIRS[d][0] ? o.h : o.w).keys()].every(i => cells(d, i)), long = o.w > 1 ? ['N', 'S'] : o.h > 1 ? ['W', 'E'] : ['N', 'W', 'S', 'E'], back = k === 'bed' ? o.head : b ? b.head : long.find(ok);
    if (back && ok(back)) { flush(g, back); if (k !== 'bed' && k !== 'nightstand') { const s = SIDE[back].filter(ok); if (s.length === 1) flush(g, s[0], .02, x0 + .5, y0 + .5); } }
    if (b) { const s = Math.sign(b.x - o.x); g.position.x += s * .28; }   // 床頭櫃靠到床邊
  }
  if (o.face || k === 'bed') BACK.set(o, o.face || o.head); else if (WALLED.has(k)) { const q = measure(g), d = Object.keys(DIRS).find(d => { const f = wallFace((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, d); return f != null && Math.abs(f - q[EDGE[d]]) < .05; }); if (d) BACK.set(o, d); }
  const q = measure(g); RECT.set(o, q);
  if (GHOST.has(k) || !(o.blocksMove || k === 'stairs' || k === 'luggage' || k === 'cart')) return;
  SOLIDS.push(q);
}
let SOLIDS = [];
// 長方形分到每一格；格子中心附近被佔住的，尋路當成不能走
function bakeSolids() {
  FRN = null; if (!INDOOR) return; FRN = new Array(W * H).fill(null); const R = .2;
  for (const q of SOLIDS) for (let y = Math.floor(q[1] - R); y <= Math.floor(q[3] + R); y++) for (let x = Math.floor(q[0] - R); x <= Math.floor(q[2] + R); x++) {
    if (!inb(x, y)) continue; const i = I(x, y); if (x < q[2] && x + 1 > q[0] && y < q[3] && y + 1 > q[1]) (FRN[i] ||= []).push(q);
    if (x + .5 > q[0] - R && x + .5 < q[2] + R && y + .5 > q[1] - R && y + .5 < q[3] + R) SOLID[i] = 1;
  }
}
// 可調查的物件：上方浮一顆黃色菱形
function hasInteract(o) { const it = o.interaction; return !!it && it.enabled !== false && !!(it.text || it.rewards?.some(r => r.kind)); }
const BACK = new WeakMap();   // 靠牆的家具背對哪一邊（亮光放在另一邊）
function spotFor(o, cx, cz, force, g0) {
  if (!force && (!hasInteract(o) || ['door', 'stairs', 'exit', 'enemy', 'spawn'].includes(o.kind))) return;
  const p = POINT[F.id + ':' + o.name]; let gx = cx, gz = cz, gy = .5 * U, vx = cx, vz = cz;   // (vx, vz)：看得到這一點才閃，一定在房間裡、離牆有一段距離
  if (p) { [gx, gz] = p.at; gy = p.at[2] * U; if (p.from) [cx, cz] = p.from; vx = cx; vz = cz;
    if (p.prop && INDOOR) { const [k, x, z, f] = p.prop, g = new THREE.Group(); furn(k, g, true); g.position.set(x, 0, z); if (f) { g.rotation.y = FACE[f]; flush(g, f); } OBJ.add(g); }
  } else {
    const q = RECT.get(o), a = o.gl || AUTO[o.kind]; if (q && a) { const b = BACK.get(o), w = (q[2] - q[0]) / 2, d = (q[3] - q[1]) / 2; gx = (q[0] + q[2]) / 2; gz = (q[1] + q[3]) / 2; if (b) { gx -= DIRS[b][0] * w * a[1]; gz -= DIRS[b][1] * d * a[1]; }
      vx = (q[0] + q[2]) / 2; vz = (q[1] + q[3]) / 2; if (b) { vx -= DIRS[b][0] * (w + .15); vz -= DIRS[b][1] * (d + .15); }
      gy = a[0] === null ? (g0 ? g0.position.y : 0) + .04 : a[0] * U; }
  }
  let near = NEAR; if (INDOOR) for (let t = 0; t <= NEAR; t += .04) if (opaqueP(gx + TO_CAM.x * t, gz + TO_CAM.z * t)) { near = Math.max(0, t - .06); break; }
  const m = makeGlint(gx, gy, gz, near); OBJ.add(m);
  SPOTMARK.push({ o, m, x: o.x - 1, y: o.y - 1, cx, cz, q: INDOOR && p === undefined && RECT.get(o) || null, gx, gy, gz, vx, vz, gp: hash(o.x, o.y, 77) * .9 });
}
// 室內家具（尺寸用公尺換算：1 公尺 = U 單位）
const mU = v => v * U;
// 物件的「背面」朝向：模型的 -x 端轉到 N／S／E／W
const HEADROT = { W: 0, E: Math.PI, N: -Math.PI / 2, S: Math.PI / 2 };
// 樓層高低：新地圖有 level 欄位；舊地圖從 id 的「3f」取數字
export const levelOf = id => { const f = window.__FLOORS?.[id]; return f && typeof f.level === 'number' ? f.level : +(String(id).match(/(\d)f/) || [0, 0])[1]; };
function indoorObj(o, g, x0, y0, cx, cz, L, Wd, rot) {
  const wood = M(0x4a3424, { roughness: .8 }), woodL = M(0x6a4c34, { roughness: .8 }), white = M(0xd8d4c8, { roughness: .9 }), metal = M(0x8a8e92, { metalness: .5, roughness: .45 });
  const r = rng(hash(x0, y0, 41) * 1e9), dirRot = -((o.direction || 0) * Math.PI / 180);
  const onFurniture = () => F.objects.some(p => p !== o && ['desk', 'table', 'counter', 'nightstand', 'cabinet'].includes(p.kind) && o.x >= p.x && o.x < p.x + p.w && o.y >= p.y && o.y < p.y + p.h);
  const back = FACE[o.face] ?? FACE[backWall(x0, y0)];   // 背面朝哪邊
  if (o.mk) { furn(o.mk, g, TALL.has(o.mk)); if (o.mk === 'cctvdesk') box(mU(.31), mU(.25), .004, M(0x3f8f86, { emissive: 0x3f8f86, emissiveIntensity: .8 }), mU(2.98), mU(.825), mU(-.086), g);   // 監控台只有這一台小螢幕還亮著
    place(g, cx, cz, o.kind === 'bed' ? HEADROT[o.head] : back); if (o.py != null) g.position.y = mU(o.py); return true; }   // 指定模型的（2 樓起）：貼牆、碰撞照樣在 settle() 量
  switch (o.kind) {
    case 'bed': furn('bed' + (r() * 3 | 0), g); place(g, cx, cz, o.head ? HEADROT[o.head] : rot); return true;   // 貼牆在 settle()
    case 'nightstand': { const b = F.objects.find(p => p.kind === 'bed' && Math.abs(p.x - o.x) <= 1 && o.y >= p.y && o.y < p.y + p.h); furn('nightstand' + (r() * 2 | 0), g); place(g, cx, cz, FACE[o.face] ?? FACE[b?.head] ?? FACE[backWall(x0, y0)]); return true; }
    case 'wardrobe': furn('wardrobe' + (r() < .65 ? 0 : 1), g); place(g, cx, cz, back); return true;
    case 'desk': if (o.w === 1 && o.h === 1) { furn('desk' + (o.px != null ? 1 : r() * 2 | 0), g); place(g, cx, cz, back); return true; }   // 大張的照舊
    // falls through
    case 'table': { const w = o.w * .9, d = o.h * (o.kind === 'table' ? .8 : .6); box(w, mU(.04), d, woodL, 0, mU(.74), 0, g); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(.04, mU(.74), .04, M(0x2a2622), a * (w / 2 - .04), 0, b * (d / 2 - .04), g); place(g, cx, cz, 0); return true; }
    case 'chair': {   // 椅子面向旁邊的書桌、桌子；有時倒在地上
      if (o.px != null) { furn(o.fallen ? 'chair1' : 'chair0', g); place(g, cx, cz, back + (o.free && !o.fallen ? (r() - .5) * .3 : 0)); return true; }
      const d = Object.entries(DIRS).find(([, [a, b]]) => F.objects.some(p => ['desk', 'table', 'counter'].includes(p.kind) && x0 + a >= p.x - 1 && x0 + a < p.x - 1 + p.w && y0 + b >= p.y - 1 && y0 + b < p.y - 1 + p.h));
      const down = r() < .18; furn(down ? 'chair1' : 'chair0', g); place(g, cx, cz, (d ? FACE[{ N: 'S', S: 'N', E: 'W', W: 'E' }[d[0]]] : dirRot) + (r() - .5) * (down ? 2 : .5)); if (d && !down) { g.position.x += d[1][0] * .16; g.position.z += d[1][1] * .16; } return true; }
    case 'luggage': furn('luggage' + (o.px != null ? 1 : r() * 2 | 0), g); place(g, cx, cz, o.px != null ? back : r() * 6.28); return true;
    case 'armchair': case 'sidetable': case 'coffeetable': case 'rug': case 'floorlamp': case 'tub': case 'bin': case 'console': case 'firebox': furn(o.kind, g); place(g, cx, cz, back + (o.turn && o.kind === 'rug' ? Math.PI / 2 : 0)); if (o.kind === 'armchair' && o.free) g.rotation.y += (r() - .5) * .3; return true;
    case 'sofa': if (o.px != null || L === 2) { furn('sofa', g); place(g, cx, cz, o.px != null ? back : rot + dirRot); return true; }
    { const fab = M(0x5a3a3a, { roughness: 1 }); box(L * .95, mU(.42), Wd * .8, fab, 0, 0, 0, g); box(L * .95, mU(.45), .16, fab, 0, mU(.42), -Wd * .32, g); for (const sd of [-1, 1]) box(.14, mU(.6), Wd * .8, fab, sd * L * .45, 0, 0, g); place(g, cx, cz, rot + dirRot); return true; }
    case 'toilet': furn('toilet', g); place(g, cx, cz, back); return true;
    case 'sink': furn('sink0', g); place(g, cx, cz, back); return true;
    case 'shower': box(.9, mU(.06), .9, white, 0, 0, 0, g); box(.9, mU(1.9), .02, M(0x9fc0d0, { transparent: true, opacity: .25, roughness: .05 }), 0, 0, .44, g); place(g, cx, cz, 0); return true;
    case 'cabinet': if (o.w > 1 || o.h > 1) { box(o.w * .9, mU(.9), o.h * .5, wood, 0, 0, 0, g); place(g, cx, cz, 0); return true; }
      furn(/販賣機/.test(o.name) ? 'vending' : /製冰機/.test(o.name) ? 'icemaker' : 'cabinet0', g); place(g, cx, cz, back); return true;
    case 'counter': box(o.w * .95, mU(1.05), o.h * .6, M(0x3a2a20), 0, 0, 0, g); box(o.w * .97, mU(.04), o.h * .64, M(0x6a5a48), 0, mU(1.05), 0, g); place(g, cx, cz, 0); return true;
    case 'shelf': box(o.w * .9, mU(1.9), o.h * .4, metal, 0, 0, 0, g); for (let k = 1; k < 4; k++) box(o.w * .85, mU(.15), o.h * .3, M(0xc8c0b0, { roughness: 1 }), 0, mU(k * .45), 0, g); place(g, cx, cz, 0); return true;
    case 'fridge': furn('fridge' + (r() < .7 ? 0 : 1), g); place(g, cx, cz, back); return true;
    case 'crate': box(.7, mU(.6), .7, M(0x8a6e48), 0, 0, 0, g); place(g, cx, cz, (r() - .5) * .6); return true;
    case 'cart': furn('foodcart', g); place(g, cx, cz, o.px != null ? back : rot); return true;
    case 'plant': furn('plantpot', g); place(g, cx, cz, r() * 6.28); return true;
    case 'document': { const y = o.py != null ? mU(o.py) : onFurniture() ? mU(.78) : .01; box(.22, .01, .3, M(0xe8e4d8, { roughness: 1 }), 0, y, 0, g); place(g, cx, cz, r() * 1.5); return true; }
    case 'casings': for (let k = 0; k < 6; k++) cyl(.012, .012, .04, M(0xc8a040, { metalness: .8, roughness: .3 }), (r() - .5) * .5, .01, (r() - .5) * .5, g, 5).rotation.z = Math.PI / 2; place(g, cx, cz, 0); return true;
    case 'body': if (o.name === '房務員') { furn('maid', g); place(g, cx, cz, r() * 6.28); return true; }
    // falls through
    case 'corpse': {   // 倒臥的屍體
      const cloth = M(0x2a3040, { roughness: 1 }), skin = M(0x9a8a7a, { roughness: .9 });
      box(.2, .1, .34, cloth, 0, 0, 0, g); box(.13, .1, .13, skin, 0, 0, -.26, g); for (const sd of [-1, 1]) { box(.07, .08, .4, M(0x1e2228), sd * .055, 0, .36, g); box(.06, .07, .3, cloth, sd * .16, 0, -.05, g).rotation.y = sd * .4; }
      place(g, cx, cz, r() * 6.28); g.position.y = .01; return true;
    }
    case 'stairs': if (o.w === 2 && o.h === 2 && /^往上/.test(o.name) && o.variant !== 'blocked') { furn('stairup', g); g.scale.set(1.2, 1, 1.2); place(g, cx, cz, 0); return true; }
      if (pitOf(o) || (o.variant === 'blocked' && o.w === 1 && o.h === 2 && /往上/.test(o.name))) {   // 3 樓重做的樓梯（主人指出原本的樓梯方向不對）：從南邊走進來，往下的地板開一個洞、做成折返梯；往上的被家具堵住
      furn(!pitOf(o) ? 'stairupblock' : o.w === 1 ? 'stairmyc' : 'stairdown', g); g.scale.set(o.w === 2 ? 1.2 : 1.5, 1, 1.2); place(g, cx, cz, 0); return true; }
    // falls through
    case 'steps': {   // 樓梯間：往上是一級級台階，往下是黑洞洞的樓梯井加扶手；ascend：台階往哪個方向升高
      const up = o.variant === 'blocked' || levelOf(o.targetFloor) > levelOf(F.id), conc = M(0x6a6660, { roughness: .95 }), rail = M(0x2a2826, { metalness: .6, roughness: .5 });
      if (up) for (let k = 0; k < 7; k++) box(o.w * .9 / 7 + .01, WALL_IN * (k + 1) / 8, o.h * .8, conc, -o.w * .45 + (k + .5) * o.w * .9 / 7, 0, 0, g);
      else { const pit = new THREE.Mesh(new THREE.PlaneGeometry(o.w * .9, o.h * .8), new THREE.MeshBasicMaterial({ color: 0x050506 })); pit.rotation.x = -Math.PI / 2; pit.position.y = .012; g.add(pit);
        for (let k = 0; k < 6; k++) box(.05, .006, o.h * .78, M(0x4a4640), -o.w * .4 + k * o.w * .16, .012, 0, g); }
      for (const sd of [-1, 1]) { box(o.w * .9, .04, .04, rail, 0, .55, sd * o.h * .42, g); for (const e of [-1, 1]) box(.04, .55, .04, rail, e * o.w * .44, 0, sd * o.h * .42, g); }
      const t = signTexture(o.name, '#f0e8d0', '#3a2a20'), sg = new THREE.Mesh(new THREE.PlaneGeometry(.7, .22), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); sg.position.set(0, WALL_IN * .78, -o.h * .45); g.add(sg);
      place(g, cx, cz, HEADROT[{ N: 'S', S: 'N', E: 'W', W: 'E' }[o.ascend || 'E']]); return true;
    }
    case 'light': box(.3, .04, .3, M(0xfff0c8, { emissive: 0xffe0a0, emissiveIntensity: 2 }, true), 0, WALL_IN - .06, 0, g); place(g, cx, cz, 0); LIGHTS.push({ x: cx, y: WALL_IN - .15, z: cz, col: new THREE.Color(1, .85, .62), int: 7, range: 5.5, k: 'neon', ph: r() * 9 }); return true;
  }
  return false;
}
// 靜態物件依材質與 16×16 區域合併，大幅減少繪製次數
function mergeStatic(root) {
  root.updateMatrixWorld(true); const groups = new Map(), rm = [];
  root.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh) return; for (let p = m; p; p = p.parent) if (p.userData.dyn) return;
    const e = m.matrixWorld.elements, key = m.material.uuid + '|' + Math.floor(e[12] / 16) + ',' + Math.floor(e[14] / 16) + '|' + m.castShadow;
    let g = m.geometry.clone().applyMatrix4(m.matrixWorld); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', m.material.vertexColors ? 'color' : 'uv'].includes(k)) g.deleteAttribute(k);
    if (!groups.has(key)) groups.set(key, { mat: m.material, cs: m.castShadow, list: [] }); groups.get(key).list.push(g); rm.push(m);
  });
  for (const m of rm) m.parent.remove(m);
  for (const { mat, cs, list } of groups.values()) { const g = mergeGeometries(list); if (!g) continue; const mesh = new THREE.Mesh(g, mat); mesh.castShadow = cs; mesh.receiveShadow = true; root.add(mesh); list.forEach(x => x.dispose()); }
}
export function animateDoors(dt) { for (const d of doorMeshes) { d.a += ((d.open ? 1 : 0) - d.a) * Math.min(1, dt * 8); const m = d.mesh; if (m.v === 'shutter') { m.leaf.position.y = d.a * 2 * U + 2.1 * U / 2; m.leaf.scale.y = 1 - d.a * .9; } else if (m.v === 'lift') m.leaf.visible = d.a < .5; else if (m.v === 'auto') m.pivot.position.x = -.48 - d.a * .9; else m.pivot.rotation.y = -d.a * 1.45; } }

/* ---------------- 光照圖（給感染者判斷你是不是站在亮處） ---------------- */
export function computeLit() {
  for (const L of LIGHTS) { if (L.k === 'neon' && L.int < 5) continue; const R = Math.ceil(L.range * .8);
    for (let y = Math.floor(L.z) - R; y <= Math.floor(L.z) + R; y++) for (let x = Math.floor(L.x) - R; x <= Math.floor(L.x) + R; x++) { if (!inb(x, y)) continue; const d = Math.hypot(x + .5 - L.x, y + .5 - L.z); if (d > L.range * .8) continue; if (!los(L.x, L.z, x + .5, y + .5)) continue; LIT[I(x, y)] = Math.max(LIT[I(x, y)], 1 - d / (L.range * .8)); } }
}

/* ---------------- 切換樓層 ---------------- */
const CACHE = {};
export const cacheOf = id => CACHE[id] || null;   // 存檔用（T-024 第三個 PR）：某一層的門、建築（看過了沒）
export function setFloor(f) {
  let c = CACHE[f.id];
  if (!c) {
    F = f; W = f.cols; H = f.rows; INDOOR = !!f.indoor;
    rules(); buildings(); BLD.forEach(buildBuilding); decalsInit();
    OBJ = new THREE.Group(); LIGHTS = []; EMIT = []; FLAMES = []; SPOTMARK = []; doorMeshes = [];
    SOLIDS = []; buildObjects(); bakeSolids(); LIT = new Float32Array(W * H); computeLit();
    ROOT = new THREE.Group(); for (const b of BLD) { ROOT.add(b.mesh); if (b.roof) ROOT.add(b.roof); } ROOT.add(OBJ);
    c = CACHE[f.id] = { F, W, H, SOLID, OPQ, DOORS, DOORSET, COMP, BLD, BH, DECALS, extraDecals, LIGHTS, EMIT, FLAMES, SPOTMARK, OBJ, doorMeshes, LIT, INDOOR, ROOT, WSH, PANES, FRN, fresh: true };
  } else c.fresh = false;
  ({ F, W, H, SOLID, OPQ, DOORS, DOORSET, COMP, BLD, BH, DECALS, extraDecals, LIGHTS, EMIT, FLAMES, SPOTMARK, OBJ, doorMeshes, LIT, INDOOR, ROOT, WSH, PANES, FRN } = c);
  return c;
}
