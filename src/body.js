// 人物模型試作：網址加 ?body=proc（程式自製的蒙皮人形）、?body=kay（KayKit 模型）、?body=ual（Quaternius 動作庫的假人）、?body=ubc（Quaternius 寫實比例人物）、?body=mix（程式自製的身體＋動作庫的骨架與動作）；不加＝原本的方塊人。
// 原本方塊人的關節（legL、armL、body…）保留當「動作來源」：animHuman／postAnim 照舊寫角度，
// updateBody 每張畫面把它們讀出來，套到新身體的骨架上。所以遊戲規則、連線、測試都不用跟著改。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const BODY = (/[?&]body=(proc|kay|ual|ubc|mix)\b/.exec(location.search) || [])[1] || '';

/* =============== 程式自製人形（一個人一次繪製） =============== */
// 骨頭：名稱、上一層骨頭、綁定位置（身體座標：腳底 0、頭頂約 1.8，面向 +z）
const BONES = [['hips', -1, 0, .9, 0], ['spine', 0, 0, 1.04, 0], ['chest', 1, 0, 1.22, 0], ['head', 2, 0, 1.5, 0],
  ['uaL', 2, -.26, 1.43, 0], ['laL', 4, -.26, 1.13, 0], ['uaR', 2, .26, 1.43, 0], ['laR', 6, .26, 1.13, 0],
  ['ulL', 0, -.1, .88, 0], ['llL', 8, -.1, .47, 0], ['ulR', 0, .1, .88, 0], ['llR', 10, .1, .47, 0]];
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const L1 = .3, L2 = .29;   // 上臂、前臂長度
const geoCache = new Map();
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });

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
function buildGeo(o) {
  const key = [o.pants, o.shirt, o.skin, o.hair, !!o.longHair, !!o.blood].join();
  if (geoCache.has(key)) return geoCache.get(key);
  const { tube, ball, finish } = builder();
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
    tube([[lx, .05, -.075, .04, .04, shoe, ll], [lx, .058, -.03, .052, .056, shoe, ll], [lx, .05, .08, .054, .048, shoe, ll], [lx, .036, .17, .044, .034, shoe, ll]], 8, AX, AY);
  }
  const g = finish(); geoCache.set(key, g); return g;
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
    a: null },   // 動作名稱在下面的 UAL_A
};
const UAL_A = { idle: 'Pistol_Idle_Loop', bare: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', aim: 'Pistol_Aim_Neutral', aim1: 'Pistol_Aim_Neutral', reload: 'Pistol_Reload', use: 'Interact', punch: 'Punch_Jab', cIdle: 'Crouch_Idle_Loop', cWalk: 'Crouch_Fwd_Loop' };
MODELS.ual.a = UAL_A;
// ubc：Quaternius 的寫實比例人物（只有身體和內衣）。骨架和動作庫一樣，動作直接拿來用；衣服、褲子、鞋子照骨頭分區，用著色器直接上色
MODELS.ubc = { file: o => 'assets/models/quaternius-ubc-' + (o.female ? 'female' : 'male') + '.glb', anims: MODELS.ual.file, hair: 'assets/models/quaternius-ubc-hair-long.glb', slot: 'hand_r', cloth: true, walkAt: .75, runAt: 1.6, a: UAL_A };
// mix：程式自製的身體，建在動作庫的骨架上，動作用動作庫的
MODELS.mix = { file: MODELS.ual.file, procBody: true, slot: 'hand_r', walkAt: .75, runAt: 1.6, a: UAL_A };
const loads = {}, tintMats = new Map(), MODEL_H = 1.8;
function loadModel(file) {
  return loads[file] = loads[file] || new GLTFLoader().loadAsync(file).then(gl => { gl.scene.updateMatrixWorld(true); let top = 0; gl.scene.traverse(x => { if (x.isSkinnedMesh) { x.computeBoundingBox(); top = Math.max(top, x.boundingBox.clone().applyMatrix4(x.matrixWorld).max.y); clothMask(x); } }); gl.h = top || 2; gl.rest = {}; gl.scene.traverse(x => { if (x.isBone) gl.rest[x.name] = x.getWorldPosition(new THREE.Vector3()); }); return gl; });
}
// 每個頂點算出「上衣、褲子、鞋子」各有多少（照它跟著哪些骨頭動），存進 color，給 clothMat 的著色器用
function clothMask(mesh) {
  const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = mesh.skeleton.bones, col = new Float32Array(si.count * 3);
  const part = bones.map(b => /^(spine|clavicle|upperarm|lowerarm)/.test(b.name) ? 0 : /^(pelvis|thigh|calf)/.test(b.name) ? 1 : /^(foot|ball)/.test(b.name) ? 2 : -1);
  const G4 = ['getX', 'getY', 'getZ', 'getW'];
  for (let v = 0; v < si.count; v++) for (const f of G4) { const p = part[si[f](v)]; if (p >= 0) col[v * 3 + p] += sw[f](v); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
function clothMat(src, o) {
  const k = 'c' + src.uuid + [o.shirt, o.pants, o.tint].join(); if (tintMats.has(k)) return tintMats.get(k);
  const t = src.clone(); t.vertexColors = true; t.roughness = .85; if (o.tint) t.color.set(o.tint);
  t.onBeforeCompile = sh => {
    sh.uniforms.uShirt = { value: new THREE.Color(o.shirt) }; sh.uniforms.uPants = { value: new THREE.Color(o.pants) }; sh.uniforms.uShoe = { value: new THREE.Color(0x1c1a18) };
    sh.fragmentShader = 'uniform vec3 uShirt, uPants, uShoe;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, uShirt, step(.5, vColor.r)); diffuseColor.rgb = mix(diffuseColor.rgb, uPants, step(.5, vColor.g)); diffuseColor.rgb = mix(diffuseColor.rgb, uShoe, step(.5, vColor.b));');
  };
  t.customProgramCacheKey = () => 'cloth'; tintMats.set(k, t); return t;
}
function attachModel(g, o, kind) {
  const d = g.userData, def = MODELS[kind], file = typeof def.file === 'function' ? def.file(o) : def.file;
  Promise.all([loadModel(file), def.anims ? loadModel(def.anims) : null, def.hair && o.longHair ? loadModel(def.hair) : null]).then(([gl, an, hair]) => {
    const m = cloneSkinned(gl.scene); m.scale.setScalar(MODEL_H * (o.female ? .94 : 1) / gl.h);
    const mat = src => { if (def.cloth) return clothMat(src, o); const col = def.paint ? (/Joint/.test(src.name) ? o.pants : o.shirt) : o.tint; if (!col) return src; const k = src.uuid + col; if (!tintMats.has(k)) { const t = src.clone(); t.color.set(col); t.roughness = .85; tintMats.set(k, t); } return tintMats.get(k); };
    if (!def.procBody) m.traverse(x => { if (!x.isMesh) return; x.castShadow = true; x.frustumCulled = false; x.material = Array.isArray(x.material) ? x.material.map(mat) : mat(x.material); });
    if (def.procBody) {   // 拿掉原本的假人和手指骨頭，換上程式自製的身體
      const kill = []; m.traverse(x => { if (x.isMesh || /^(index|middle|pinky|ring|thumb)_01/.test(x.name)) kill.push(x); }); for (const x of kill) x.removeFromParent();
      const mesh = new THREE.SkinnedMesh(buildOnSkeleton(gl, o), bodyMat); m.add(mesh); m.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(MIX_BONES.map(n => m.getObjectByName(n)))); mesh.castShadow = true; mesh.frustumCulled = false;
      gl.lite = gl.lite || gl.animations.map(c => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter(t => t.name.startsWith('root.') || MIX_BONES.includes(t.name.split('.')[0]))));
    }
    hideBoxes(d); d.body.add(m);
    if (hair) {   // 頭毛是另一個不會動的模型：先照身體的位置放好，再掛到頭的骨頭上
      const h = hair.scene.clone(), head = m.getObjectByName('Head'), hk = 'h' + o.hair;
      if (!tintMats.has(hk)) tintMats.set(hk, new THREE.MeshStandardMaterial({ color: o.hair, roughness: .8, side: THREE.DoubleSide }));
      h.traverse(x => { if (x.isMesh) { x.material = tintMats.get(hk); x.castShadow = true; } });
      m.add(h); d.body.updateWorldMatrix(true, true); head.attach(h);
    }
    const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of def.procBody ? gl.lite : (an || gl).animations) acts[c.name] = mixer.clipAction(c);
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

/* =============== 程式自製的身體，建在動作庫的骨架上（?body=mix） =============== */
// 骨架的預設動作是雙手平舉（T 字），所以手臂的管子是橫的；每一圈跟著哪根骨頭動，就填那根骨頭在 MIX_BONES 裡的位置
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

/* =============== 對外 =============== */
export function attachBody(g, o) { if (BODY === 'proc') attachProc(g, o); else if (MODELS[BODY]) attachModel(g, o, BODY); }
export function updateBody(u, dt) { const d = u.mesh.userData, rig = d.rig; if (!rig) return; if (rig.proc) updateProc(u, d, rig); else updateModel(u, d, rig, dt); }
