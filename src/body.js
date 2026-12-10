// 人物模型：網址加 ?body=mix 才會換（不加＝原本的方塊人）。玩家、隊友、感染者換成程式產生的身體，
// 建在 Quaternius 動作庫的骨架上，播放動作庫的動作；槍也是程式產生的，雙手用反向運動抓在槍上。
// 原本方塊人的關節（armR、gun…）保留當「狀態來源」：animHuman／postAnim 照舊寫角度，updateBody 讀它來判斷有沒有在瞄準。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BODY = (/[?&]body=(mix)\b/.exec(location.search) || [])[1] || '';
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
function buildOnSkeleton(gl, o) {
  const key = 'mix' + [o.pants, o.shirt, o.skin, o.hair, !!o.longHair, !!o.blood].join();
  if (geoCache.has(key)) return geoCache.get(key);
  const { tube, ball, finish } = builder(), B = Object.fromEntries(MIX_BONES.map((n, i) => [n, i])), R = gl.rest;
  const shoe = 0x1c1a18, belt = 0x1a1612, blood = 0x4a0606, chestCol = o.blood ? (sa, ca) => sa > .35 && ca > -.6 ? blood : o.shirt : o.shirt;
  const N = R.neck_01, H = R.Head, S1 = R.spine_01, S2 = R.spine_02, S3 = R.spine_03, U = R.upperarm_l, T = R.thigh_l;
  tube([[0, N.y + .01, 0, .06, .055, o.shirt, B.spine_03], [0, U.y + .03, 0, .15, .085, o.shirt, B.spine_03], [0, U.y - .03, 0, .2, .105, o.shirt, B.spine_03], [0, S3.y, 0, .19, .115, chestCol, B.spine_03, B.spine_02, .4],
    [0, S2.y, 0, .168, .108, chestCol, B.spine_02, B.spine_01, .3], [0, S1.y, 0, .158, .1, o.shirt, B.spine_01], [0, S1.y - .05, 0, .162, .104, belt, B.spine_01, B.pelvis, .5],
    [0, T.y + .02, 0, .168, .108, o.pants, B.pelvis], [0, T.y - .07, 0, .172, .112, o.pants, B.pelvis], [0, T.y - .13, 0, .1, .09, o.pants, B.pelvis]], 10);
  tube([[0, H.y + .03, .005, .048, .05, o.skin, B.Head], [0, N.y - .02, 0, .052, .052, o.skin, B.neck_01]], 8);
  ball(0, H.y + .115, .015, .1, .125, .112, (t, sa) => t < .34 || (t < .7 && sa < .1) ? o.hair : o.skin, B.Head);
  if (o.longHair) tube([[0, H.y + .06, -.085, .095, .04, o.hair, B.Head], [0, H.y - .06, -.1, .1, .04, o.hair, B.Head], [0, H.y - .2, -.105, .075, .03, o.hair, B.Head, B.spine_03, .5]], 8);
  for (const s of [1, -1]) {
    const sd = s > 0 ? '_l' : '_r', cl = B['clavicle' + sd], ua = B['upperarm' + sd], la = B['lowerarm' + sd], hd = B['hand' + sd], th = B['thigh' + sd], ca = B['calf' + sd], ft = B['foot' + sd], bl = B['ball' + sd];
    const E = R.lowerarm_l, W = R.hand_l, y = U.y, z = U.z, C = R.calf_l, F = R.foot_l, Bz = R.ball_l.z, lx = T.x * s;
    // 手臂（橫的）：肩 → 肘 → 手
    tube([[s * (U.x - .03), y, z, .04, .045, o.shirt, cl, ua, .5], [s * (U.x + .03), y, z, .068, .07, o.shirt, ua], [s * (U.x + .14), y, z, .058, .062, o.shirt, ua], [s * (E.x - .05), y, z, .05, .052, o.shirt, ua, la, .2],
      [s * E.x, y, z, .049, .05, o.shirt, ua, la, .5], [s * (E.x + .05), y, z, .048, .05, o.shirt, la, ua, .2], [s * (E.x + .15), y, z, .044, .046, o.shirt, la], [s * (W.x - .01), y, z, .036, .038, o.shirt, la],
      [s * W.x, y, z, .03, .036, o.skin, hd], [s * (W.x + .06), y, z, .02, .046, o.skin, hd], [s * (W.x + .12), y, z, .012, .03, o.skin, hd]], 8, [0, s, 0], AZ);
    // 腿：大腿 → 小腿 → 腳
    tube([[lx, T.y + .03, 0, .07, .08, o.pants, B.pelvis, th, .5], [lx, T.y - .07, 0, .092, .1, o.pants, th], [lx, T.y - .24, 0, .08, .086, o.pants, th], [lx, C.y + .05, 0, .068, .072, o.pants, th, ca, .2],
      [lx, C.y, 0, .066, .07, o.pants, th, ca, .5], [lx, C.y - .05, 0, .064, .068, o.pants, ca, th, .2], [lx, C.y - .17, -.012, .06, .066, o.pants, ca], [lx, F.y + .04, F.z, .046, .05, o.pants, ca], [lx, F.y - .01, F.z, .05, .055, shoe, ft]]);
    tube([[lx, .05, F.z - .06, .04, .04, shoe, ft], [lx, .058, F.z - .01, .052, .056, shoe, ft], [lx, .05, Bz - .02, .054, .048, shoe, ft, bl, .5], [lx, .036, Bz + .08, .044, .034, shoe, bl]], 8, AX, AY);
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
const HOLD = { aim: [[-.11, 1.41, .15], [0, 0, 1]], low: [[-.1, 1.22, .08], [.55, -.4, .73]], aim1: [[-.03, 1.4, .4], [0, 0, 1]], low1: [[-.21, .98, .12], [0, -.75, .65]] };

/* =============== 讀取與接上 =============== */
let load = null;
function loadAnims() {
  return load = load || new GLTFLoader().loadAsync(ANIM_FILE).then(gl => {
    gl.scene.updateMatrixWorld(true); gl.rest = {};
    gl.scene.traverse(x => { if (x.name) gl.rest[x.name] = x.getWorldPosition(new THREE.Vector3()); });
    gl.h = gl.rest.Head.y + .24;
    // 拿槍的位置換算成「相對胸口骨頭」的位置與角度，槍掛在胸口骨頭下面，會跟著身體起伏
    const inv = gl.scene.getObjectByName('spine_03').matrixWorld.clone().invert(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1); gl.hold = {};
    for (const k in HOLD) { q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...HOLD[k][1]).normalize()); m.compose(new THREE.Vector3(...HOLD[k][0]), q, one).premultiply(inv); const h = gl.hold[k] = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; m.decompose(h.p, h.q, new THREE.Vector3()); }
    return gl; });
}
export function attachBody(g, o) {
  if (!BODY) return; const d = g.userData;
  loadAnims().then(gl => {
    const m = cloneSkinned(gl.scene); m.scale.setScalar(MODEL_H * (o.female ? .94 : 1) / gl.h);
    const mesh = new THREE.SkinnedMesh(buildOnSkeleton(gl, o), bodyMat); m.add(mesh); m.updateMatrixWorld(true);
    const b = {}; for (const n of MIX_BONES) b[n] = m.getObjectByName(n);
    mesh.bind(new THREE.Skeleton(MIX_BONES.map(n => b[n]))); mesh.castShadow = true; mesh.frustumCulled = false;
    d.body.traverse(x => { if (x.isMesh) x.visible = false; }); d.body.add(m);   // 方塊人（含方塊槍）藏起來
    const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of gl.animations) acts[c.name] = mixer.clipAction(c);
    const hold = new THREE.Group(); b.spine_03.add(hold); hold.position.copy(gl.hold.low.p); hold.quaternion.copy(gl.hold.low.q);
    d.rig = { kind: BODY, gl, m, b, mixer, acts, cur: null, hold, gunMesh: null, wid: '' };
  }, e => console.warn('人物模型讀取失敗，沿用方塊人', e));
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
const A = { idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', aim: 'Pistol_Aim_Neutral', use: 'Interact', punch: 'Punch_Jab', cIdle: 'Crouch_Idle_Loop', cWalk: 'Crouch_Fwd_Loop' };
export function updateBody(u, dt) {
  const d = u.mesh.userData, rig = d.rig; if (!rig) return;
  const b = rig.b, sp = u.moveSpeed || 0, armed = !!(d.gun && d.gun.visible), aiming = armed && d.gun.rotation.x < .2 && d.armR.rotation.x < -1.1;
  // 1. 全身動作（動作庫）
  const key = u.healT > 0 ? 'use' : !armed && u.punchT > 0 ? 'punch' : u.sneak ? (sp > .05 ? 'cWalk' : 'cIdle') : sp > 1.3 ? 'run' : sp > .05 ? 'walk' : aiming ? 'aim' : 'idle';
  const act = rig.acts[A[key]];
  if (act !== rig.cur) { act.reset().fadeIn(.15).play(); rig.cur?.fadeOut(.15); rig.cur = act; }
  act.timeScale = key === 'walk' || key === 'cWalk' ? Math.min(1.8, Math.max(.5, sp / (u.isZ ? .55 : .75))) : key === 'run' ? Math.min(1.6, sp / 1.6) : 1;
  rig.mixer.update(dt);
  rig.m.getWorldQuaternion(qM);
  // 2. 感染者：上身前傾、歪頭；追人或出手時雙手往前伸
  if (u.isZ) {
    rotWorld(b.spine_02, qR.setFromAxisAngle(vX.set(1, 0, 0).applyQuaternion(qM), .3));
    rotWorld(b.Head, qR.setFromAxisAngle(vX.set(.5, 0, 1).normalize().applyQuaternion(qM), .3));
    if (d.armL.rotation.x < -1) {
      const s = Math.sin(d.phase * .5) * .06, f = u.windup > 0 ? .12 : 0;
      armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, rig.m.localToWorld(vT.set(.16, 1.3 + s + f, .66 + f)), vX.set(.5, -1, -.2).applyQuaternion(qM));
      armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, rig.m.localToWorld(vT.set(-.16, 1.24 - s + f, .62 + f)), vX.set(-.5, -1, -.2).applyQuaternion(qM));
    }
  }
  // 3. 槍：換成手上那一把的模型，位置在「瞄準」和「放低」之間平順移動，雙手抓上去
  const wid = armed ? (GUNS[d.gun.userData.wid] ? d.gun.userData.wid : 'win_model70') : '';
  if (wid !== rig.wid) { rig.gunMesh?.removeFromParent(); rig.gunMesh = null; if (wid) { rig.gunMesh = new THREE.Mesh(gunGeo(wid), gunMat); rig.gunMesh.castShadow = true; rig.gunMesh.scale.set(1.25, 1.25, 1); rig.hold.add(rig.gunMesh); } rig.wid = wid; }
  if (!wid) return;
  const G = GUNS[wid], h = rig.gl.hold[(aiming ? 'aim' : 'low') + (G.short ? '1' : '')], k = 1 - Math.exp(-dt * 14);
  rig.hold.position.lerp(h.p, k); rig.hold.quaternion.slerp(h.q, k); rig.hold.updateWorldMatrix(true, true);
  const gm = rig.gunMesh, rel = u.relT > 0;
  armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, gm.localToWorld(vT.set(0, -.03, -.07)), vX.set(-.5, -1, -.4).applyQuaternion(qM));
  if (u.healT > 0 || (G.short && !aiming && !rel)) return;   // 用物品、單手拿短槍放低時，左手照動作庫的動作
  if (rel) vT.set(0, -.13 + Math.sin(performance.now() / 120) * .025, G.short ? -.01 : .1); else vT.set(G.fore[0] + .02, G.fore[1] - .02, G.fore[2] - .07);
  armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, gm.localToWorld(vT), vX.set(.5, -1, -.3).applyQuaternion(qM));
}
