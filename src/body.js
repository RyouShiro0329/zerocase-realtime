// 人物模型。玩家、隊友、所有敵人的身體都是用 Blender產生的模型（assets/models/mh-*.json），遊戲裡換衣服的色、疊上配件與感染者的外觀；麥琪照主人的三視圖做（tools/blender/maggie/），其他人用 MakeHuman（tools/blender/gen.py）；
// 模型檔讀不到時改用程式產生的身體（buildOnSkeleton），動作檔也讀不到時才是方塊人。身體都
// 建在 Quaternius 動作庫的骨架上，播放動作庫的動作；槍也是程式產生的，雙手用反向運動抓在槍上。
// 原本方塊人的關節（armR、gun…）保留當「狀態來源」：animHuman／postAnim 照舊寫角度，updateBody 讀它來判斷有沒有在瞄準。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MODE = /[?&]body=box\b/.test(location.search) ? '' : /[?&]body=proc\b/.test(location.search) ? 'mix' : 'mh';   // 預設 mh＝Blender（MakeHuman）產生的模型；?body=proc＝程式產生的身體；?body=box＝原本的方塊人（後兩種只留著比較、備用）
export const BODY = MODE;
const ANIM_FILE = 'assets/models/quaternius-ual-anims.glb', MODEL_H = 1.8;
const geoCache = new Map();
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
const gunMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .25 });

/* =============== 身體 =============== */
// 建模工具：一圈一圈疊成管子。rings：[x, y, z, 半徑a, 半徑b, 色（或 (b 方向, a 方向) => 色）, 骨頭, 第二骨頭, 第二骨頭權重]
// A、Bv 是每一圈的兩個方向（a × b 要等於管子前進的方向）。預設 A＝左右、Bv＝前後，管子由上往下排；鞋子用 A＝左右、Bv＝上下，由後往前排
const AX = [1, 0, 0], AY = [0, 1, 0], AZ = [0, 0, 1];
function builder() {
  const pos = [], col = [], si = [], sw = [], idx = [], c = new THREE.Color();
  const vert = (x, y, z, color, b0, b1 = 0, w1 = 0) => { c.set(color); pos.push(x, y, z); col.push(c.r, c.g, c.b); si.push(b0, b1, 0, 0); sw.push(1 - w1, w1, 0, 0); return pos.length / 3 - 1; };
  const tube = (rings, N = 8, A = AX, Bv = AZ) => {
    const st = [], cv = (r, s, k) => typeof r[5] === 'function' ? r[5](s, k) : r[5];
    for (const r of rings) { st.push(pos.length / 3); for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, ca = Math.cos(a) * r[3], sa = Math.sin(a) * r[4]; vert(r[0] + ca * A[0] + sa * Bv[0], r[1] + ca * A[1] + sa * Bv[1], r[2] + ca * A[2] + sa * Bv[2], cv(r, Math.sin(a), Math.cos(a)), r[6], r[7], r[8]); } }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) { const a = st[i] + k, b = st[i] + (k + 1) % N, e = st[i + 1] + k, f = st[i + 1] + (k + 1) % N; idx.push(a, b, e, b, f, e); }
    for (const [ri, first] of [[0, true], [rings.length - 1, false]]) { const r = rings[ri], cc = vert(r[0], r[1], r[2], cv(r, 0, 0), r[6], r[7], r[8]); for (let k = 0; k < N; k++) { const a = st[ri] + k, b = st[ri] + (k + 1) % N; first ? idx.push(cc, b, a) : idx.push(cc, a, b); } }
  };
  const ball = (cx, cy, cz, rx, ry, rz, color, bone, M = 7, N = 10) => { const rings = []; for (let j = 1; j < M; j++) { const t = j / M * Math.PI, s = Math.sin(t); rings.push([cx, cy + ry * Math.cos(t), cz, rx * s, rz * s, typeof color === 'function' ? (sa, ca) => color(t / Math.PI, sa, ca) : color, bone]); } tube(rings, N); };
  const finish = () => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx); g.computeVertexNormals(); return g; };
  return { tube, ball, finish };
}
const MIX_BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'];
// o 的外觀選項（都可以不給）：female 女性體型、tw／td 軀幹寬度／厚度倍率、belly 腰圍倍率、armW 手臂粗細倍率、vest 背心色、mask 頭罩色、hat 帽子色、pack 背包、
// veins 皮膚上的鮮紅色血管紋、spikes 背上的骨刺、hump 背上的肉塊、sacs 背上的囊、knife 右手的刀、bottle 右手的瓶子、blood 胸口血跡、longHair 長頭毛
// 疊在身體上的配件與感染者的外觀（兩種身體共用）。R：每根骨頭的位置；skin：回傳皮膚上色的方法
function addExtras(tube, ball, B, R, o, skin) {
  const S1 = R.spine_01, S2 = R.spine_02, S3 = R.spine_03, U = R.upperarm_l, W = R.hand_l, y = U.y, z = U.z, hd = B.hand_r;
  if (o.pack) tube([[0, U.y + .01, -.17, .1, .05, 0x34362c, B.spine_03], [0, U.y - .04, -.19, .135, .085, 0x3a3c30, B.spine_03], [0, S2.y, -.2, .14, .09, 0x3a3c30, B.spine_02], [0, S1.y - .02, -.18, .125, .075, 0x2e3026, B.spine_01]], 8);
  if (o.hump) ball(-.06, S3.y + .16, -.13, .15, .13, .12, skin(), B.spine_03, 5, 8);
  if (o.sacs) { ball(.1, S3.y + .1, -.17, .12, .12, .11, 0x9a5a4a, B.spine_03, 5, 8); ball(-.12, S2.y + .06, -.18, .1, .1, .09, 0x8a4a40, B.spine_02, 5, 8); ball(.02, S3.y + .26, -.13, .07, .07, .07, 0xa86a58, B.spine_03, 5, 8); }
  if (o.spikes) for (let i = 0; i < 4; i++) { const yy = S1.y + i * .13; tube([[0, yy + .07, -.23, .003, .003, 0xc8c0a8, i > 1 ? B.spine_03 : B.spine_02], [0, yy, -.1, .026, .026, 0x5a3430, i > 1 ? B.spine_03 : B.spine_02]], 5); }
  if (o.knife) tube([[-(W.x + .07), y - .01, z + .02, .007, .016, 0x2a2420, hd], [-(W.x + .07), y - .01, z + .09, .007, .016, 0x2a2420, hd], [-(W.x + .07), y - .01, z + .095, .003, .02, 0xb8b8c0, hd], [-(W.x + .07), y - .01, z + .26, .002, .006, 0xb8b8c0, hd]], 6, AX, AY);
  if (o.bottle) tube([[-(W.x + .07), y + .2, z + .03, .012, .012, 0xe8e0d0, hd], [-(W.x + .07), y + .13, z + .03, .013, .013, 0x3a6a30, hd], [-(W.x + .07), y + .1, z + .03, .032, .032, 0x3a6a30, hd], [-(W.x + .07), y - .05, z + .03, .032, .032, 0x3a6a30, hd]], 8);
}
function buildOnSkeleton(gl, o) {
  const key = 'mix' + JSON.stringify(o);
  if (geoCache.has(key)) return geoCache.get(key);
  const { tube, ball, finish } = builder(), B = Object.fromEntries(MIX_BONES.map((n, i) => [n, i])), R = gl.rest;
  const shoe = 0x1c1a18, sole = 0x0e0d0c, belt = 0x1a1612, blood = 0x4a0606, RED = 0xb01616, fem = o.female ? 1 : 0;
  const tw = o.tw || 1, td = o.td || 1, bl = o.belly || 1, aw = o.armW || 1, top = o.vest || o.shirt, vp = o.vest ? .014 : 0;
  // 皮膚：感染者有鮮紅色的血管紋（照位置算出固定的斑紋，同一種外觀每次都一樣）
  let seed = 0; const skin = o.veins ? (() => { const k = ++seed * 12.9; return (sa, ca) => { const h = Math.sin(sa * 37.7 + ca * 91.3 + k) * 43758.5453; return h - Math.floor(h) > .74 ? RED : o.skin; }; }) : () => () => o.skin;
  const chestCol = o.blood ? (sa, ca) => sa > .35 && ca > -.6 ? blood : top : top;
  const N = R.neck_01, H = R.Head, S1 = R.spine_01, S2 = R.spine_02, S3 = R.spine_03, U = R.upperarm_l, T = R.thigh_l;
  const sh = tw * (1 - fem * .1), wa = tw * (1 - fem * .12), hp = tw * (1 + fem * .04);
  // 軀幹：領口 → 肩 → 胸 → 腰 → 衣服下擺（蓋住皮帶）→ 皮帶 → 褲子
  tube([[0, N.y + .035, 0, .062, .06, top, B.neck_01], [0, N.y + .005, 0, .075, .068, top, B.spine_03], [0, U.y + .03, 0, .15 * sh, .085 * td, top, B.spine_03], [0, U.y - .03, 0, (.2 + vp) * sh, (.105 + vp) * td, top, B.spine_03],
    [0, S3.y, 0, (.19 + vp) * sh, (.115 + vp + fem * .012) * td, chestCol, B.spine_03, B.spine_02, .4], [0, S2.y, 0, (.168 + vp) * wa * bl, (.108 + vp) * td * bl, chestCol, B.spine_02, B.spine_01, .3],
    [0, S1.y, 0, (.158 + vp) * wa * bl, (.1 + vp) * td * bl, top, B.spine_01], [0, S1.y - .075, 0, .176 * hp, .116 * td, o.shirt, B.spine_01, B.pelvis, .5], [0, S1.y - .08, 0, .162 * hp, .106 * td, belt, B.pelvis],
    [0, T.y + .02, 0, .168 * hp, .108 * td, o.pants, B.pelvis], [0, T.y - .07, 0, .172 * hp, .112 * td, o.pants, B.pelvis], [0, T.y - .13, 0, .1, .09, o.pants, B.pelvis]], 10);
  tube([[0, H.y + .03, .005, .048, .05, skin(), B.Head], [0, N.y - .02, 0, .052, .052, skin(), B.neck_01]], 8);
  // 頭：臉、眼、頭毛（頭頂另外蓋一層，才有厚度）；有頭罩就整顆包起來
  const face = skin(), hairC = o.mask || o.hair;
  ball(0, H.y + .115, .015, .1, .125, .112, (t, sa, ca) => o.mask || t < .34 || (t < .7 && sa < .1) ? hairC : face(sa + t, ca), B.Head);
  if (!o.mask) {
    tube([[0, H.y + .245, -.002, .03, .035, o.hair, B.Head], [0, H.y + .225, -.004, .078, .088, o.hair, B.Head], [0, H.y + .18, -.008, .104, .112, o.hair, B.Head], [0, H.y + .15, -.02, .106, .104, o.hair, B.Head]], 10);
    for (const s of [1, -1]) tube([[s * .036, H.y + .128, .112, .014, .009, o.veins ? 0xd8d0c0 : 0x14100e, B.Head], [s * .036, H.y + .128, .128, .012, .007, o.veins ? 0xd8d0c0 : 0x14100e, B.Head]], 6, AX, AY);
  }
  if (o.longHair && !o.mask) tube([[0, H.y + .1, -.08, .098, .05, o.hair, B.Head], [0, H.y - .03, -.1, .105, .045, o.hair, B.Head], [0, H.y - .2, -.11, .08, .032, o.hair, B.Head, B.spine_03, .5], [0, H.y - .3, -.11, .05, .02, o.hair, B.spine_03]], 8);
  if (o.hat) { tube([[0, H.y + .205, .012, .2, .21, o.hat, B.Head], [0, H.y + .19, .012, .2, .21, o.hat, B.Head]], 12); tube([[0, H.y + .29, .008, .085, .095, o.hat, B.Head], [0, H.y + .2, .008, .108, .118, o.hat, B.Head]], 10); }
  addExtras(tube, ball, B, R, o, skin);
  for (const s of [1, -1]) {
    const sd = s > 0 ? '_l' : '_r', cl = B['clavicle' + sd], ua = B['upperarm' + sd], la = B['lowerarm' + sd], hd = B['hand' + sd], th = B['thigh' + sd], ca = B['calf' + sd], ft = B['foot' + sd], bt = B['ball' + sd];
    const E = R.lowerarm_l, W = R.hand_l, y = U.y, z = U.z, C = R.calf_l, F = R.foot_l, Bz = R.ball_l.z, lx = T.x * s, hand = skin();
    // 手臂（橫的）：肩 → 肘 → 袖口 → 手
    tube([[s * (U.x - .03), y, z, .04, .045, o.shirt, cl, ua, .5], [s * (U.x + .03), y, z, .068 * aw, .07 * aw, o.shirt, ua], [s * (U.x + .14), y, z, .058 * aw, .062 * aw, o.shirt, ua], [s * (E.x - .05), y, z, .05 * aw, .052 * aw, o.shirt, ua, la, .2],
      [s * E.x, y, z, .049 * aw, .05 * aw, o.shirt, ua, la, .5], [s * (E.x + .05), y, z, .048 * aw, .05 * aw, o.shirt, la, ua, .2], [s * (E.x + .15), y, z, .044 * aw, .046 * aw, o.shirt, la], [s * (W.x - .03), y, z, .04 * aw, .042 * aw, o.shirt, la], [s * (W.x - .012), y, z, .041 * aw, .043 * aw, o.shirt, la],
      [s * (W.x - .01), y, z, .03, .036, hand, hd], [s * (W.x + .06), y, z, .02, .046, hand, hd], [s * (W.x + .12), y, z, .012, .03, hand, hd]], 8, [0, s, 0], AZ);
    // 腿：大腿 → 小腿 → 褲管 → 鞋
    tube([[lx, T.y + .03, 0, .07, .08, o.pants, B.pelvis, th, .5], [lx, T.y - .07, 0, .092, .1, o.pants, th], [lx, T.y - .24, 0, .08, .086, o.pants, th], [lx, C.y + .05, 0, .068, .072, o.pants, th, ca, .2],
      [lx, C.y, 0, .066, .07, o.pants, th, ca, .5], [lx, C.y - .05, 0, .064, .068, o.pants, ca, th, .2], [lx, C.y - .17, -.012, .06, .066, o.pants, ca], [lx, F.y + .06, F.z, .052, .056, o.pants, ca], [lx, F.y + .045, F.z, .054, .058, o.pants, ca], [lx, F.y + .04, F.z, .046, .05, shoe, ft], [lx, F.y - .01, F.z, .05, .055, shoe, ft]]);
    tube([[lx, .05, F.z - .06, .04, .04, shoe, ft], [lx, .058, F.z - .01, .052, .056, shoe, ft], [lx, .05, Bz - .02, .054, .048, shoe, ft, bt, .5], [lx, .036, Bz + .08, .044, .034, shoe, bt]], 8, AX, AY);
    tube([[lx, .012, F.z - .07, .046, .012, sole, ft], [lx, .012, Bz - .02, .058, .012, sole, ft, bt, .5], [lx, .012, Bz + .09, .046, .012, sole, bt]], 6, AX, AY);
  }
  const g = finish(); geoCache.set(key, g); return g;
}

/* =============== 槍（一把一塊模型） =============== */
// 座標：原點在握把（右手握的地方），+z 是槍口，+y 朝上，單位公尺。零件：[b 方塊, 寬, 高, 長, x, y, z, 色, 繞 x 轉] 或 [c 圓管, 半徑, 長, x, y, z, 色]
// fore：左手扶的位置；short：短槍（手槍的拿法）
const STEEL = 0x1e1e22, WOOD = 0x5a3a22, POLY = 0x141416, DARK = 0x0c0c0e;
const GUNS = {
  win_model70: { fore: [0, -.035, .28], parts: [['b', .045, .11, .32, 0, -.035, -.25, WOOD, -.12], ['b', .04, .06, .14, 0, -.01, -.04, WOOD], ['b', .045, .05, .42, 0, 0, .22, WOOD], ['b', .035, .045, .2, 0, .035, .03, STEEL], ['c', .011, .62, 0, .04, .42, STEEL], ['c', .018, .3, 0, .085, .06, DARK], ['c', .023, .05, 0, .085, .2, DARK], ['b', .05, .012, .012, -.035, .03, -.02, STEEL]] },
  remington870: { fore: [0, -.025, .3], parts: [['b', .045, .11, .3, 0, -.035, -.24, WOOD, -.12], ['b', .04, .07, .2, 0, .02, .02, STEEL], ['c', .012, .6, 0, .045, .42, STEEL], ['c', .012, .42, 0, .015, .33, STEEL], ['b', .05, .045, .18, 0, .012, .3, WOOD]] },
  fal: { fore: [0, -.025, .3], parts: [['b', .04, .1, .27, 0, -.02, -.25, POLY], ['b', .04, .075, .26, 0, .02, .03, STEEL], ['b', .035, .1, .04, 0, -.07, -.03, POLY, .25], ['b', .03, .13, .06, 0, -.08, .09, STEEL, -.1], ['b', .045, .05, .26, 0, .02, .3, POLY], ['c', .01, .3, 0, .025, .56, STEEL], ['b', .01, .03, .02, 0, .07, .4, STEEL]] },
  mp5: { fore: [0, -.03, .2], parts: [['b', .035, .07, .2, 0, 0, -.2, POLY], ['b', .04, .07, .22, 0, .02, .03, STEEL], ['b', .035, .09, .04, 0, -.06, -.03, POLY, .25], ['b', .028, .15, .045, 0, -.09, .1, STEEL, -.2], ['b', .045, .055, .14, 0, .015, .2, POLY], ['c', .009, .08, 0, .025, .3, STEEL]] },
  pistol: { short: true, fore: [.02, -.06, 0], parts: [['b', .028, .035, .2, 0, .035, .05, STEEL], ['b', .026, .025, .15, 0, .008, .04, POLY], ['b', .03, .1, .045, 0, -.05, -.015, POLY, .2]] },
  sw_model500: { short: true, fore: [.02, -.06, 0], parts: [['b', .026, .04, .21, 0, .04, .17, STEEL], ['c', .024, .055, 0, .03, .03, STEEL], ['b', .022, .05, .08, 0, .02, 0, STEEL], ['b', .03, .09, .04, 0, -.05, -.03, WOOD, .3]] },
};
function gunGeo(id) {
  const k = 'gun' + id; if (geoCache.has(k)) return geoCache.get(k);
  const c = new THREE.Color(), list = GUNS[id].parts.map(p => {
    const g = (p[0] === 'b' ? new THREE.BoxGeometry(p[1], p[2], p[3]) : new THREE.CylinderGeometry(p[1], p[1], p[2], 8).rotateX(Math.PI / 2)).toNonIndexed(), o = p[0] === 'b' ? 4 : 3;
    if (p[0] === 'b' && p[8]) g.rotateX(p[8]);
    g.translate(p[o], p[o + 1], p[o + 2]); c.set(p[o + 3]);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g; });
  const g = mergeGeometries(list); geoCache.set(k, g); return g;
}
// 拿槍的四種位置（身體座標，公尺；人面向 +z，右手邊是 -x）：[握把位置, 槍口方向]
const HOLD = { aim: [[-.11, 1.375, .15], [0, 0, 1]], low: [[-.1, 1.22, .08], [.55, -.4, .73]], aim1: [[-.03, 1.4, .4], [0, 0, 1]], low1: [[-.21, .98, .12], [0, -.75, .65]] };

/* =============== 讀取與接上 =============== */
// 拿槍的位置換算成「相對胸口骨頭」的位置與角度：槍掛在胸口骨頭下面，會跟著身體起伏。每個人的胸口骨頭位置可能不同，所以接上時各算一次
const _hm = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1), _hz = new THREE.Vector3(0, 0, 1);
function makeHold(spine, dy = 0) {
  const inv = spine.matrixWorld.clone().invert(), out = {};
  for (const k in HOLD) { _hq.setFromUnitVectors(_hz, new THREE.Vector3(...HOLD[k][1]).normalize()); _hm.compose(new THREE.Vector3(HOLD[k][0][0], HOLD[k][0][1] + dy, HOLD[k][0][2]), _hq, _one).premultiply(inv); const h = out[k] = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; _hm.decompose(h.p, h.q, new THREE.Vector3()); }
  return out;
}
// Blender 產生的模型（tools/blender/gen.py 輸出的 JSON）：頂點、頂點色、骨頭權重，加上每根骨頭的位置
// 部位代號（tools/blender/gen.py 的 PART）：0 皮膚、1 上衣、2 褲子、3 鞋、4 頭毛、5 眼、6 帽子
// 麥琪的模型（tools/blender/maggie/ 照主人的三視圖做的）：衣服的血跡、布紋和臉用兩張貼圖，頭毛的紋路用算的。材質 kind（info 的第 2 欄）對照 tools/blender/maggie/lib.py 的 KIND
// aTex：x、y＝衣服貼圖的位置（頭毛是每一片的橫向、縱向），z＝1 前後都貼、2 只貼正面、3 只貼背面、4 頭毛
const HERO_PARS = `uniform sampler2D uFace, uCloth; varying vec3 vT, vL, vLN; varying vec2 vI;
float hh(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const HERO_COLOR = `{ vec3 c = vColor.rgb; float k = vI.y;
if (k > 19.5) { vec2 uv = vec2(vL.x / .2 + .5, (vL.y - 1.52) / .2); c = mix(c, texture2D(uFace, uv).rgb, smoothstep(.05, .35, normalize(vLN).z) * step(uv.y, 1.)); }
else if (vT.z > .5 && vT.z < 3.5) { bool bk = vT.z > 2.5 || (vT.z < 1.5 && vLN.z < 0.); c = texture2D(uCloth, vec2(bk ? 1. - vT.x : vT.x, vT.y)).rgb * .92; }
else if (vT.z > 3.5) { float s = vI.x * .37 + c.g * 91., s1 = ns(vec3(vT.x * 9. + s, vT.y * 1.6, s)), s2 = ns(vec3(vT.x * 22. + s, vT.y * 2.4, s + 9.)); c *= .94 + .12 * s2; c = mix(c, c * vec3(.74, .63, .58), smoothstep(.6, .8, s1) * .35); c *= .9 * mix(.8, 1., smoothstep(0., .16, vT.y)) * (1. - .12 * smoothstep(.3, .5, abs(vT.x - .5))); }
diffuseColor.rgb = diffuse * pow(max(c, 0.), vec3(2.2)); }`;
const texOf = f => { const t = new THREE.TextureLoader().load(f); t.anisotropy = 4; return t; };
function heroMat(n) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), U = { uFace: { value: texOf(`assets/models/${n}-face.webp`) }, uCloth: { value: texOf(`assets/models/${n}-cloth.webp`) } };
  U.uCloth.value.flipY = false;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec3 aTex; attribute vec2 aInf; varying vec3 vT, vL, vLN; varying vec2 vI;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aTex; vI = aInf; vL = position; vLN = normal;');
    s.fragmentShader = HERO_PARS + s.fragmentShader.replace('#include <color_fragment>', HERO_COLOR); };
  m.customProgramCacheKey = () => 'hero'; return m;
}
function heroMesh(j, dec) {
  const n = j.verts, g = new THREE.BufferGeometry(), F = (s, T, k, d) => { const a = dec(s, T), o = new Float32Array(n * k), w = a.length / n; for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) o[i * k + q] = a[i * w + q] / d; return new THREE.BufferAttribute(o, k); };
  const inf = dec(j.info, Uint8Array), col = F(j.color, Uint8Array, 3, 255), tex = F(j.tex, Uint16Array, 3, 1);
  for (let i = 0; i < n; i++) { const kd = inf[i * 3 + 1], ao = kd === 3 ? 1 : kd === 18 ? .8 + .2 * inf[i * 3 + 2] / 255 : .3 + .7 * inf[i * 3 + 2] / 255; for (let q = 0; q < 3; q++) col.array[i * 3 + q] *= ao; tex.array[i * 3] /= 65535; tex.array[i * 3 + 1] /= 65535; }
  g.setAttribute('position', F(j.position, Int16Array, 3, 4000)); g.setAttribute('normal', F(j.normal, Int8Array, 3, 127)); g.setAttribute('color', col); g.setAttribute('aTex', tex); g.setAttribute('aInf', F(j.info, Uint8Array, 2, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(dec(j.skinIndex, Uint8Array)), 4)); g.setAttribute('skinWeight', F(j.skinWeight, Uint8Array, 4, 255)); g.setIndex(new THREE.BufferAttribute(dec(j.index, Uint16Array), 1));
  j.hero = g; j.mat = heroMat(j.name); return j;
}
const meshLoads = {};
function loadMesh(name) {
  const dec = (b64, T) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new T(u.buffer); };
  return meshLoads[name] = meshLoads[name] || fetch(`assets/models/mh-${name}.json`).then(r => r.json()).then(j => {
    if (j.tex) return heroMesh(j, dec);
    const g = new THREE.BufferGeometry(), c8 = dec(j.color, Uint8Array), col = new Float32Array(c8.length), c = new THREE.Color();
    for (let i = 0; i < c8.length; i += 3) { c.setRGB(c8[i] / 255, c8[i + 1] / 255, c8[i + 2] / 255, THREE.SRGBColorSpace); col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    const w8 = dec(j.skinWeight, Uint8Array), w = new Float32Array(w8.length); for (let i = 0; i < w8.length; i++) w[i] = w8[i] / 255;
    g.setAttribute('position', new THREE.BufferAttribute(dec(j.position, Float32Array), 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(dec(j.skinIndex, Uint8Array)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    g.setIndex(new THREE.BufferAttribute(dec(j.index, Uint16Array), 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    j.geo = g; j.col = col; j.partOf = dec(j.part, Uint8Array); j.R = {}; for (const n in j.joints) j.R[n] = new THREE.Vector3(...j.joints[n]);
    // 每個部位原本的平常的亮度：換色時只留明暗（衣服的紋路與暗部），乘上新的色
    j.mean = []; const cnt = []; for (let v = 0; v < j.partOf.length; v++) { const p = j.partOf[v]; j.mean[p] = (j.mean[p] || 0) + (col[v * 3] + col[v * 3 + 1] + col[v * 3 + 2]) / 3; cnt[p] = (cnt[p] || 0) + 1; }
    for (const p in j.mean) j.mean[p] = Math.max(j.mean[p] / cnt[p], 1e-4);
    return j; });
}
// 同一個模型換色、加配件後的版本（同樣的外觀只做一次）
function variantGeo(mm, o) {
  const key = 'mh' + mm.name + JSON.stringify(o); if (geoCache.has(key)) return geoCache.get(key);
  const src = mm.col, col = new Float32Array(src), pos = mm.geo.attributes.position, c = new THREE.Color(), n = mm.partOf.length, neck = mm.R.neck_01.y + .02, RED = new THREE.Color(0xb01616), BLOOD = new THREE.Color(0x4a0606);
  const tint = { 1: o.shirt, 2: o.pants, 4: o.hair, 6: o.hat, 0: o.veins ? o.skin : null };
  for (let v = 0; v < n; v++) {
    const p = mm.partOf[v], i = v * 3, t = tint[p], y = pos.getY(v);
    if (o.mask && y > neck) { c.set(o.mask); const k = (src[i] + src[i + 1] + src[i + 2]) / 3 / mm.mean[p]; col[i] = c.r * k; col[i + 1] = c.g * k; col[i + 2] = c.b * k; continue; }
    if (t != null) { c.set(t); const k = (src[i] + src[i + 1] + src[i + 2]) / 3 / mm.mean[p]; col[i] = c.r * k; col[i + 1] = c.g * k; col[i + 2] = c.b * k; }
    if (o.veins && p === 0) { const h = Math.sin(v * 12.9898) * 43758.5453; if (h - Math.floor(h) > .8) { col[i] = RED.r; col[i + 1] = RED.g; col[i + 2] = RED.b; } }   // 感染者皮膚上的鮮紅色血管紋
    if (o.blood && p === 1 && pos.getZ(v) > .04 && y > mm.R.spine_02.y - .02 && y < mm.R.spine_03.y + .2 && Math.abs(pos.getX(v)) < .1) { col[i] = BLOOD.r; col[i + 1] = BLOOD.g; col[i + 2] = BLOOD.b; }
  }
  let g = mm.geo.clone(); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (o.pack || o.hump || o.sacs || o.spikes || o.knife || o.bottle) {
    const { tube, ball, finish } = builder(), B = Object.fromEntries(MIX_BONES.map((nm, i) => [nm, i]));
    addExtras(tube, ball, B, mm.R, o, () => () => o.skin); g = mergeGeometries([g, finish()]);
  }
  geoCache.set(key, g); return g;
}
let load = null;
function loadAnims() {
  return load = load || new GLTFLoader().loadAsync(ANIM_FILE).then(gl => {
    gl.scene.updateMatrixWorld(true); gl.rest = {};
    gl.scene.traverse(x => { if (x.name) gl.rest[x.name] = x.getWorldPosition(new THREE.Vector3()); });
    gl.h = gl.rest.Head.y + .24;
    for (const c of gl.animations) c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || /^(root|pelvis)\./.test(t.name)));   // 動作只管轉動（和骨盆的位置）：骨頭的縮放、長度各個人物自己設
    return gl; });
}
// 方塊人只當備用：動作檔讀不到時才顯示
const showBoxes = (d, on) => d.body.traverse(x => { if (x.isMesh && !x.isSkinnedMesh) x.visible = on; });
export function attachBody(g, o) {
  if (!BODY) return; const d = g.userData; showBoxes(d, false);
  const look = { ...o }; delete look.rig; delete look.gun; delete look.bones; delete look.model;
  Promise.all([loadAnims(), MODE === 'mh' && o.model ? loadMesh(o.model).catch(e => (console.warn('模型檔讀取失敗，改用程式產生的身體', e), null)) : null]).then(([gl, mm]) => {
    const m = cloneSkinned(gl.scene), b = {}; for (const n of MIX_BONES) b[n] = m.getObjectByName(n);
    if (mm) for (const n of MIX_BONES) { if (n === 'pelvis' || !mm.joints[n]) continue; b[n].parent.updateWorldMatrix(true, false); b[n].position.copy(b[n].parent.worldToLocal(new THREE.Vector3(...mm.joints[n]))); }   // 骨架的關節移到這個模型的關節位置
    const mesh = new THREE.SkinnedMesh(mm ? mm.hero || variantGeo(mm, look) : buildOnSkeleton(gl, look), mm?.mat || bodyMat); m.add(mesh); m.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(MIX_BONES.map(n => b[n]))); mesh.castShadow = true; mesh.frustumCulled = false;
    const holds = makeHold(b.spine_03, mm ? mm.joints.upperarm_l[1] - gl.rest.upperarm_l.y : 0);
    for (const n in o.bones || {}) b[n].scale.setScalar(o.bones[n]);   // 特別粗長的手臂（巨噬者、收割者）
    m.scale.setScalar(MODEL_H * (o.female && !mm ? .94 : 1) / gl.h);
    showBoxes(d, false); d.body.add(m);
    const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of gl.animations) acts[c.name] = mixer.clipAction(c);
    acts.Death01.setLoop(THREE.LoopOnce); acts.Death01.clampWhenFinished = true;
    const hold = new THREE.Group(); b.spine_03.add(hold); hold.position.copy(holds.low.p); hold.quaternion.copy(holds.low.q);
    d.rig = { kind: mm ? 'mh' : 'mix', holds, m, b, mixer, acts, cur: null, hold, gunMesh: null, wid: '', sp: 0, run: false, deadT: 0 };
  }, e => { showBoxes(d, true); console.warn('人物模型讀取失敗，沿用方塊人', e); });
}

/* =============== 每張畫面 =============== */
const vS = new THREE.Vector3(), vE = new THREE.Vector3(), vW = new THREE.Vector3(), vD = new THREE.Vector3(), vP = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vX = new THREE.Vector3();
const qP = new THREE.Quaternion(), qT = new THREE.Quaternion(), qR = new THREE.Quaternion(), qM = new THREE.Quaternion();
// 讓骨頭在世界座標裡多轉 qW
function rotWorld(bone, qW) { bone.parent.getWorldQuaternion(qP); bone.quaternion.premultiply(qT.copy(qP).invert().multiply(qW).multiply(qP)); bone.updateWorldMatrix(false, true); }
// 兩節手臂的反向運動（世界座標）：讓手碰到 target，手肘往 pole 的方向折
function armIK(up, lo, hand, target, pole) {
  up.getWorldPosition(vS); lo.getWorldPosition(vE); hand.getWorldPosition(vW);
  const l1 = vE.distanceTo(vS), l2 = vW.distanceTo(vE);
  vD.copy(target).sub(vS); const len = Math.min(Math.max(vD.length(), l1 * .2), (l1 + l2) * .995); vD.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  vP.copy(pole).addScaledVector(vD, -pole.dot(vD)).normalize();
  vA.copy(vD).multiplyScalar(a).addScaledVector(vP, h).normalize();            // 新的上臂方向
  rotWorld(up, qR.setFromUnitVectors(vB.copy(vE).sub(vS).normalize(), vA));
  lo.getWorldPosition(vE); hand.getWorldPosition(vW); vA.copy(vS).addScaledVector(vD, len).sub(vE).normalize();
  rotWorld(lo, qR.setFromUnitVectors(vB.copy(vW).sub(vE).normalize(), vA));
}
const A = { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', aim: 'Pistol_Aim_Neutral', use: 'Interact', punch: 'Punch_Jab', smash: 'Punch_Cross', hit: 'Hit_Chest', cIdle: 'Crouch_Idle_Loop', cWalk: 'Crouch_Fwd_Loop', dead: 'Death01' };
const LEAN = { infected: .3, feral: .5, experiment: .22, harvester: .28, incubator: .12 };
function play(rig, key) { const act = rig.acts[A[key]]; if (act !== rig.cur) { act.reset().fadeIn(.15).play(); rig.cur?.fadeOut(.15); rig.cur = act; } return act; }
export function updateBody(u, dt) {
  const d = u.mesh.userData, rig = d.rig; if (!rig || !u.mesh.visible) return;   // 看不到的人不用算
  const b = rig.b, T = u.type, raw = u.moveSpeed || 0, armed = !!(d.gun && d.gun.visible), aiming = armed && d.gun.rotation.x < .2 && d.armR.rotation.x < -1.1;
  d.body.rotation.x = 0; d.body.rotation.z = 0; if (T === 'feral') d.body.position.y = 0;   // 方塊人的前傾、搖晃、四肢著地不用了，改由下面的骨架處理
  // 0. 倒地：播一次倒地動作，播完就停在地上（之後不再更新，少算一些）
  if (u.dead) {
    if (rig.gunMesh) rig.gunMesh.visible = false;
    if (rig.deadT > rig.acts.Death01.getClip().duration + .3) return;
    play(rig, 'dead'); rig.deadT += dt; rig.mixer.update(dt); return;
  }
  if (rig.deadT) { rig.deadT = 0; if (rig.gunMesh) rig.gunMesh.visible = true; }
  // 1. 全身動作（動作庫）。速度先平順化，同時「走→跑」「跑→走」的標準不同：體力見底時速度會在跑和走之間快速跳動，不這樣做動作會一直從頭播放
  rig.sp += (raw - rig.sp) * Math.min(1, dt * 10); const sp = raw > .05 ? Math.max(rig.sp, .06) : rig.sp;
  // 玩家與隊友帶著「是不是在跑」（u.run，T-024：很累時跑步速度不到 1.3，光看速度會播成走路）。跟速度一樣先平順化、進出的標準不同：
  // 連線的隊友每秒只送 15 次、中間可能漏一兩次，平順化以後動作不會跟著跳；其他人（敵人）照速度
  if (u.run != null) { rig.runF = (rig.runF || 0) + ((u.run ? 1 : 0) - (rig.runF || 0)) * Math.min(1, dt * 10); rig.run = rig.run ? rig.runF > .7 : rig.runF > .9; } else rig.run = rig.run ? sp > 1.3 : sp > 1.5;
  const low = u.sneak || (T === 'feral' && !rig.run), moving = sp > .05;
  const key = u.healT > 0 ? 'use' : !armed && u.punchT > 0 ? 'punch' : (T === 'experiment' && u.windup > 0) || (T === 'arsonist' && u.lockT > 0) ? 'smash' : !u.isZ && !armed && u.windup > 0 ? 'punch' : u.stag > 0 ? 'hit'
    : low ? (moving ? 'cWalk' : 'cIdle') : rig.run ? (T === 'feral' ? 'sprint' : 'run') : moving ? 'walk' : aiming ? 'aim' : 'idle';
  const act = play(rig, key);
  act.timeScale = key === 'walk' || key === 'cWalk' ? Math.min(1.8, Math.max(.5, sp / (u.isZ ? .55 : .75))) : key === 'run' ? Math.min(1.6, Math.max(.75, sp / 1.6)) : key === 'sprint' ? Math.min(1.5, sp / 2) : 1;
  rig.mixer.update(dt);
  rig.m.getWorldQuaternion(qM);
  // 2. 感染者：上身前傾、歪頭；追人或出手時雙手往前伸（巨噬者是揮拳，不伸手）
  if (u.isZ) {
    rotWorld(b.spine_02, qR.setFromAxisAngle(vX.set(1, 0, 0).applyQuaternion(qM), LEAN[T] ?? .3));
    rotWorld(b.Head, qR.setFromAxisAngle(vX.set(.5, 0, 1).normalize().applyQuaternion(qM), T === 'feral' ? -.35 : .3));
    const reach = T === 'experiment' ? false : T === 'feral' ? u.windup > 0 : u.state === 'chase' || u.state === 'attack' || u.windup > 0;
    if (reach) {
      const s = Math.sin(d.phase * .5) * .06, f = u.windup > 0 ? .12 : 0, far = T === 'harvester' ? 1.35 : 1;
      armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, rig.m.localToWorld(vT.set(.16, 1.3 + s + f, (.66 + f) * far)), vX.set(.5, -1, -.2).applyQuaternion(qM));
      armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, rig.m.localToWorld(vT.set(-.16, 1.24 - s + f, (.62 + f) * far)), vX.set(-.5, -1, -.2).applyQuaternion(qM));
    }
  }
  // 3. 槍：換成手上那一把的模型，位置在「瞄準」和「放低」之間平順移動，雙手抓上去
  const wid = armed ? (GUNS[d.gun.userData.wid] ? d.gun.userData.wid : 'win_model70') : '';
  if (wid !== rig.wid) { rig.gunMesh?.removeFromParent(); rig.gunMesh = null; if (wid) { rig.gunMesh = new THREE.Mesh(gunGeo(wid), gunMat); rig.gunMesh.castShadow = true; rig.gunMesh.scale.set(1.25, 1.25, 1); rig.hold.add(rig.gunMesh); } rig.wid = wid; }
  if (!wid) return;
  const G = GUNS[wid], h = rig.holds[(aiming ? 'aim' : 'low') + (G.short ? '1' : '')], k = 1 - Math.exp(-dt * 14);
  rig.hold.position.lerp(h.p, k); rig.hold.quaternion.slerp(h.q, k); rig.hold.updateWorldMatrix(true, true);
  const gm = rig.gunMesh, rel = u.relT > 0;
  armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, gm.localToWorld(vT.set(0, -.03, -.07)), vX.set(-.5, -1, -.4).applyQuaternion(qM));
  if (u.healT > 0 || (G.short && !aiming && !rel)) return;   // 用物品、單手拿短槍放低時，左手照動作庫的動作
  if (rel) vT.set(0, -.13 + Math.sin(performance.now() / 120) * .025, G.short ? -.01 : .1); else vT.set(G.fore[0] + .02, G.fore[1] - .02, G.fore[2] - .07);
  armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, gm.localToWorld(vT), vX.set(.5, -1, -.3).applyQuaternion(qM));
}
