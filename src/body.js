// 人物模型試作：網址加 ?body=proc（程式自製的蒙皮人形）、?body=kay（KayKit 模型）、?body=ual（Quaternius 動作庫的假人）；不加＝原本的方塊人。
// 原本方塊人的關節（legL、armL、body…）保留當「動作來源」：animHuman／postAnim 照舊寫角度，
// updateBody 每張畫面把它們讀出來，套到新身體的骨架上。所以遊戲規則、連線、測試都不用跟著改。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const BODY = (/[?&]body=(proc|kay|ual)\b/.exec(location.search) || [])[1] || '';

/* =============== 程式自製人形（一個人一次繪製） =============== */
// 骨頭：名稱、上一層骨頭、綁定位置（身體座標：腳底 0、頭頂約 1.8，面向 +z）
const BONES = [['hips', -1, 0, .9, 0], ['spine', 0, 0, 1.04, 0], ['chest', 1, 0, 1.22, 0], ['head', 2, 0, 1.5, 0],
  ['uaL', 2, -.26, 1.43, 0], ['laL', 4, -.26, 1.13, 0], ['uaR', 2, .26, 1.43, 0], ['laR', 6, .26, 1.13, 0],
  ['ulL', 0, -.1, .88, 0], ['llL', 8, -.1, .47, 0], ['ulR', 0, .1, .88, 0], ['llR', 10, .1, .47, 0]];
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const L1 = .3, L2 = .29;   // 上臂、前臂長度
const geoCache = new Map();
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });

function buildGeo(o) {
  const key = [o.pants, o.shirt, o.skin, o.hair, !!o.longHair, !!o.blood].join();
  if (geoCache.has(key)) return geoCache.get(key);
  const pos = [], col = [], si = [], sw = [], idx = [], c = new THREE.Color();
  const vert = (x, y, z, color, b0, b1 = 0, w1 = 0) => { c.set(color); pos.push(x, y, z); col.push(c.r, c.g, c.b); si.push(b0, b1, 0, 0); sw.push(1 - w1, w1, 0, 0); return pos.length / 3 - 1; };
  // 一圈一圈疊成管子。rings：[x, y, z, 半徑a, 半徑b, 色（或 (前後, 左右) => 色）, 骨頭, 第二骨頭, 第二骨頭權重]
  // axis 'y'：由上往下排；axis 'z'：由後往前排（鞋子）
  const tube = (rings, N = 8, axis = 'y') => {
    const st = [], cv = (r, s, k) => typeof r[5] === 'function' ? r[5](s, k) : r[5];
    for (const r of rings) { st.push(pos.length / 3); for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); if (axis === 'y') vert(r[0] + ca * r[3], r[1], r[2] + sa * r[4], cv(r, sa, ca), r[6], r[7], r[8]); else vert(r[0] + ca * r[3], r[1] + sa * r[4], r[2], cv(r, sa, ca), r[6], r[7], r[8]); } }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) { const a = st[i] + k, b = st[i] + (k + 1) % N, e = st[i + 1] + k, f = st[i + 1] + (k + 1) % N; idx.push(a, b, e, b, f, e); }
    for (const [ri, first] of [[0, true], [rings.length - 1, false]]) { const r = rings[ri], cc = vert(r[0], r[1], r[2], cv(r, 0, 0), r[6], r[7], r[8]); for (let k = 0; k < N; k++) { const a = st[ri] + k, b = st[ri] + (k + 1) % N; first ? idx.push(cc, b, a) : idx.push(cc, a, b); } }
  };
  const ball = (cx, cy, cz, rx, ry, rz, color, bone, M = 7, N = 10) => { const rings = []; for (let j = 1; j < M; j++) { const t = j / M * Math.PI, s = Math.sin(t); rings.push([cx, cy + ry * Math.cos(t), cz, rx * s, rz * s, typeof color === 'function' ? (sa, ca) => color(t / Math.PI, sa, ca) : color, bone]); } tube(rings, N); };
  const B = BI, shoe = 0x1c1a18, belt = 0x1a1612, blood = 0x4a0606;
  // 軀幹：骨盆 → 腰 → 胸 → 肩 → 脖子
  const chestCol = o.blood ? (sa, ca) => sa > .35 && ca > -.6 ? blood : o.shirt : o.shirt;
  tube([[0, 1.5, 0, .06, .055, o.shirt, B.chest], [0, 1.46, 0, .15, .085, o.shirt, B.chest], [0, 1.4, 0, .2, .105, o.shirt, B.chest], [0, 1.27, 0, .19, .115, chestCol, B.chest],
    [0, 1.13, 0, .165, .105, chestCol, B.spine, B.chest, .5], [0, 1.02, 0, .158, .1, o.shirt, B.spine], [0, .985, 0, .162, .104, belt, B.hips, B.spine, .5],
    [0, .95, 0, .168, .108, o.pants, B.hips], [0, .86, 0, .172, .112, o.pants, B.hips], [0, .8, 0, .1, .09, o.pants, B.hips]], 10);
  tube([[0, 1.57, .005, .048, .05, o.skin, B.head], [0, 1.47, 0, .052, .052, o.skin, B.chest, B.head, .5]], 8);
  // 頭：上面和後面是頭毛的色，前面是臉
  ball(0, 1.675, .01, .1, .125, .112, (t, sa) => t < .34 || (t < .7 && sa < .1) ? o.hair : o.skin, B.head);
  if (o.longHair) tube([[0, 1.62, -.085, .095, .04, o.hair, B.head], [0, 1.5, -.1, .1, .04, o.hair, B.head], [0, 1.36, -.105, .075, .03, o.hair, B.head, B.chest, .5]], 8);
  for (const s of [-1, 1]) {
    const x = .26 * s, ua = s < 0 ? B.uaL : B.uaR, la = s < 0 ? B.laL : B.laR, ul = s < 0 ? B.ulL : B.ulR, ll = s < 0 ? B.llL : B.llR, lx = .1 * s;
    // 手臂：肩 → 肘（兩根骨頭各分一半權重，折起來才圓順）→ 手
    tube([[x - .02 * s, 1.49, 0, .04, .045, o.shirt, B.chest, ua, .5], [x, 1.44, 0, .068, .07, o.shirt, ua], [x, 1.3, 0, .058, .062, o.shirt, ua], [x, 1.18, 0, .05, .052, o.shirt, ua, la, .2],
      [x, 1.13, 0, .049, .05, o.shirt, ua, la, .5], [x, 1.08, 0, .048, .05, o.shirt, la, ua, .2], [x, .97, 0, .044, .046, o.shirt, la], [x, .86, 0, .036, .038, o.shirt, la],
      [x, .85, 0, .03, .036, o.skin, la], [x, .79, 0, .026, .046, o.skin, la], [x, .735, 0, .016, .03, o.skin, la]]);
    // 腿：大腿 → 小腿 → 腳
    tube([[lx, .93, 0, .07, .08, o.pants, B.hips, ul, .5], [lx, .85, 0, .092, .1, o.pants, ul], [lx, .66, 0, .08, .086, o.pants, ul], [lx, .52, 0, .068, .072, o.pants, ul, ll, .2],
      [lx, .47, 0, .066, .07, o.pants, ul, ll, .5], [lx, .42, 0, .064, .068, o.pants, ll, ul, .2], [lx, .3, -.008, .06, .066, o.pants, ll], [lx, .13, 0, .046, .05, o.pants, ll], [lx, .08, 0, .05, .055, shoe, ll]]);
    tube([[lx, .05, -.075, .04, .04, shoe, ll], [lx, .058, -.03, .052, .056, shoe, ll], [lx, .05, .08, .054, .048, shoe, ll], [lx, .036, .17, .044, .034, shoe, ll]], 8, 'z');
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals(); geoCache.set(key, g); return g;
}

function attachProc(g, o) {
  const d = g.userData, bones = BONES.map(b => { const n = new THREE.Bone(); n.name = b[0]; return n; });
  BONES.forEach((b, i) => { const p = b[1]; bones[i].position.set(b[2] - (p < 0 ? 0 : BONES[p][2]), b[3] - (p < 0 ? 0 : BONES[p][3]), b[4] - (p < 0 ? 0 : BONES[p][4])); if (p >= 0) bones[p].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(buildGeo(o), bodyMat); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow = true; mesh.frustumCulled = false;
  hideBoxes(d); d.body.add(mesh);
  d.rig = { proc: true, mesh, b: Object.fromEntries(bones.map(n => [n.name, n])) };
}
function hideBoxes(d) { d.body.traverse(m => { if (m.isMesh) m.visible = false; }); d.gun?.traverse(m => { if (m.isMesh) m.visible = true; }); }

const DOWN = new THREE.Vector3(0, -1, 0), vT = new THREE.Vector3(), vD = new THREE.Vector3(), vP = new THREE.Vector3(), vE = new THREE.Vector3(), vF = new THREE.Vector3(), qI = new THREE.Quaternion(), qW = new THREE.Quaternion(), mC = new THREE.Matrix4();
// 兩節手臂的反向運動：讓手碰到 target（胸口座標），手肘往 pole 的方向折
function armIK(ua, la, target, px, py, pz) {
  vD.copy(target).sub(ua.position); const len = Math.min(Math.max(vD.length(), .08), L1 + L2 - .004); vD.normalize();
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  vP.set(px, py, pz); vP.addScaledVector(vD, -vP.dot(vD)).normalize();
  vE.copy(vD).multiplyScalar(a).addScaledVector(vP, h);            // 手肘（相對肩膀）
  ua.quaternion.setFromUnitVectors(DOWN, vF.copy(vE).normalize());
  vF.copy(vD).multiplyScalar(len).sub(vE).normalize().applyQuaternion(qI.copy(ua.quaternion).invert());
  la.quaternion.setFromUnitVectors(DOWN, vF);
}
// 槍上的一點（槍的座標）→ 胸口座標
function gunPoint(gun, x, y, z, out) { const r = gun.rotation.x, c = Math.cos(r), s = Math.sin(r); z *= gun.scale.z; return out.set(gun.position.x + x, gun.position.y + y * c - z * s, gun.position.z + y * s + z * c).applyMatrix4(mC); }

function updateProc(u, d, rig) {
  const b = rig.b, sp = u.moveSpeed || 0, a = Math.min(1, sp * 1.4), ph = d.phase, sneak = u.sneak ? 1 : 0, z = u.isZ ? 1 : 0;
  // 腿：大腿照原本的擺動，往前跨的那條小腿會往後折
  b.hips.position.y = .9 - sneak * .1 - a * .018 * Math.abs(Math.cos(ph));
  b.ulL.rotation.x = d.legL.rotation.x * .85 - sneak * .55; b.llL.rotation.x = a * 1.05 * Math.max(0, -Math.cos(ph)) + .06 + sneak;
  b.ulR.rotation.x = d.legR.rotation.x * .85 - sneak * .55; b.llR.rotation.x = a * 1.05 * Math.max(0, Math.cos(ph)) + .06 + sneak;
  b.spine.rotation.x = z * .2 + sneak * .28; b.chest.rotation.x = z * .12; b.chest.rotation.y = 0;
  b.head.rotation.set(z * .22 - sneak * .2, 0, z * .2);
  const gun = d.gun && d.gun.visible ? d.gun : null;
  if (gun) {   // 拿槍：雙手用反向運動抓在槍上（瞄準、放低、裝填都跟著槍走）
    b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
    mC.multiplyMatrices(b.hips.matrix, b.spine.matrix).multiply(b.chest.matrix).invert();
    const short = gun.scale.z < .45, rel = u.relT > 0;
    armIK(b.uaR, b.laR, gunPoint(gun, .01, -.07, -.05, vT), .5, -1, -.5);
    armIK(b.uaL, b.laL, rel ? gunPoint(gun, -.01, -.14 + Math.sin(performance.now() / 120) * .03, .12, vT) : short ? gunPoint(gun, -.035, -.09, -.02, vT) : gunPoint(gun, -.01, -.045, .34, vT), -.6, -1, -.3);
    if (u.healT > 0) { b.uaL.rotation.set(-.7, 0, 0); b.laL.rotation.set(-1.2, 0, 0); }
  } else {
    b.chest.rotation.y = Math.sin(ph) * .1 * a * (1 - z);
    const raise = x => Math.min(1, Math.max(0, -x / 1.4));
    for (const [ua, la, src] of [[b.uaL, b.laL, d.armL], [b.uaR, b.laR, d.armR]]) { const k = raise(src.rotation.x); ua.rotation.set(src.rotation.x, src.rotation.y, 0); la.rotation.set(-(.3 + .25 * a) * (1 - k) - (z ? .45 : .2) * k, 0, 0); }
  }
}

/* =============== 模型檔（?body=kay KayKit、?body=ual Quaternius 動作庫的假人） =============== */
// file：模型檔；slot：槍掛在哪根骨頭；paint：true＝整個人照衣服、褲子的色重新上色（假人沒有貼圖），false＝只有 o.tint 時整體染色
// 動作名稱：idle 拿槍站著、bare 空手站著、walk、run、aim 長槍瞄準、aim1 短槍瞄準、reload、use 用物品、punch、cIdle／cWalk 蹲著（沒有就用站著的）
const MODELS = {
  kay: { file: 'assets/models/kaykit-rogue.glb', slot: 'handslotr', walkAt: .8, runAt: 1.6,
    a: { idle: 'Idle', bare: 'Unarmed_Idle', walk: 'Walking_A', run: 'Running_A', aim: '2H_Ranged_Aiming', aim1: '1H_Ranged_Aiming', reload: '2H_Ranged_Reload', use: 'Use_Item', punch: 'Unarmed_Melee_Attack_Punch_A' } },
  ual: { file: 'assets/models/quaternius-ual-mannequin.glb', slot: 'hand_r', paint: true, walkAt: .75, runAt: 1.6,
    a: { idle: 'Pistol_Idle_Loop', bare: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', aim: 'Pistol_Aim_Neutral', aim1: 'Pistol_Aim_Neutral', reload: 'Pistol_Reload', use: 'Interact', punch: 'Punch_Jab', cIdle: 'Crouch_Idle_Loop', cWalk: 'Crouch_Fwd_Loop' } },
};
const loads = {}, tintMats = new Map(), MODEL_H = 1.8;
function attachModel(g, o, kind) {
  const d = g.userData, def = MODELS[kind];
  loads[kind] = loads[kind] || new GLTFLoader().loadAsync(def.file).then(gl => { gl.scene.updateMatrixWorld(true); let top = 0; gl.scene.traverse(x => { if (x.isSkinnedMesh) { x.computeBoundingBox(); top = Math.max(top, x.boundingBox.clone().applyMatrix4(x.matrixWorld).max.y); } }); gl.h = top || 2; return gl; });
  loads[kind].then(gl => {
    const m = cloneSkinned(gl.scene); m.scale.setScalar(MODEL_H / gl.h);
    const mat = src => { const col = def.paint ? (/Joint/.test(src.name) ? o.pants : o.shirt) : o.tint; if (!col) return src; const k = src.uuid + col; if (!tintMats.has(k)) { const t = src.clone(); t.color.set(col); t.roughness = .85; tintMats.set(k, t); } return tintMats.get(k); };
    m.traverse(x => { if (!x.isMesh) return; x.castShadow = true; x.frustumCulled = false; x.material = Array.isArray(x.material) ? x.material.map(mat) : mat(x.material); });
    hideBoxes(d); d.body.add(m);
    const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of gl.animations) acts[c.name] = mixer.clipAction(c);
    d.rig = { kind, def, mixer, acts, cur: null, slot: m.getObjectByName(def.slot) };
  }, e => console.warn('人物模型讀取失敗，沿用方塊人', e));
}
function updateModel(u, d, rig, dt) {
  const A = rig.def.a, sp = u.moveSpeed || 0, gun = d.gun && d.gun.visible ? d.gun : null, aiming = gun && d.gun.rotation.x < .2 && d.armR.rotation.x < -1.1, low = u.sneak && A.cIdle;
  const key = u.relT > 0 ? 'reload' : u.healT > 0 ? 'use' : u.punchT > 0 || (u.isZ && u.windup > 0) ? 'punch' : aiming ? (gun.scale.z < .45 ? 'aim1' : 'aim') : low ? (sp > .05 ? 'cWalk' : 'cIdle') : sp > 1.3 ? 'run' : sp > .05 ? 'walk' : gun ? 'idle' : 'bare';
  const act = rig.acts[A[key]] || rig.acts[A.idle];
  if (act !== rig.cur) { act.reset().fadeIn(.15).play(); rig.cur?.fadeOut(.15); rig.cur = act; }
  act.timeScale = key === 'walk' || key === 'cWalk' ? Math.min(1.8, Math.max(.5, sp / rig.def.walkAt)) : key === 'run' ? Math.min(1.6, sp / rig.def.runAt) : 1;
  rig.mixer.update(dt);
  if (d.gun && rig.slot) { if (d.gun.parent !== rig.slot) rig.slot.add(d.gun); d.gun.position.set(0, 0, 0); rig.slot.getWorldQuaternion(qI).invert(); d.gun.quaternion.copy(qI).multiply(d.body.getWorldQuaternion(qW)); }   // 槍口固定朝人物正前方
}

/* =============== 對外 =============== */
export function attachBody(g, o) { if (BODY === 'proc') attachProc(g, o); else if (MODELS[BODY]) attachModel(g, o, BODY); }
export function updateBody(u, dt) { const d = u.mesh.userData, rig = d.rig; if (!rig) return; if (rig.proc) updateProc(u, d, rig); else updateModel(u, d, rig, dt); }
