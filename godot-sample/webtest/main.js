// 樣品的網頁測試場景：用即時版現在的技術（three.js 0.160、同一套細像素著色器、同一套人物與抓槍做法）
// 畫「2 樓早餐廳＋麥琪＋FN FAL＋N 隻感染者」，給主人跟 Godot 樣品比。素材來自 tools/pack/bake.cjs。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Sim, TICK, WINDUP } from './sim.js';
import { Stats } from './stats.js';
import { bindInput } from './input.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
const canvas = $('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
const CAMDIR = new THREE.Vector3(1, 1.25, 1).normalize(), camT = new THREE.Vector3(); let viewH = 7.5;
const PIXN = +(Q.get('px') || 340), FREEZE = +(Q.get('freeze') || 0);   // freeze：對照截圖用，規則跑到第幾秒就停住   // 短邊幾個像素點（即時版畫質「高」是 340）

/* ---------------- 細像素後製（從 src/main.js 的 post 抄來，拿掉迷霧、雨、受傷紅邊） ---------------- */
const post = new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tD: { value: null }, uInv: { value: new THREE.Matrix4() }, uExp: { value: 1.35 * 1.1 }, uRes: { value: new THREE.Vector2(1, 1) }, uFar: { value: 200 }, uMe: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp float;varying vec2 vUv;
uniform highp sampler2D tC,tD;uniform mat4 uInv;uniform vec2 uRes,uMe;uniform float uExp,uFar;
float bayer(vec2 p){p=mod(floor(p),4.);float a=mod(p.x,2.),b=mod(p.y,2.),c=floor(p.x/2.),d=floor(p.y/2.);float m=mod(a*2.+b*3.-a*b*4.,4.),n=mod(c*2.+d*3.-c*d*4.,4.);return (m*4.+n+.5)/16.;}
float dz(vec2 o){return texture2D(tD,vUv+o/uRes).x*uFar;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 float d=texture2D(tD,vUv).x;vec3 c=texture2D(tC,vUv).rgb;
#ifdef DBG
 gl_FragColor=vec4(pow(c*.5,vec3(1./2.2)),1.);return;
#endif
 vec4 wp=uInv*vec4(vUv*2.-1.,d*2.-1.,1.);wp/=wp.w;
 float z=d*uFar,l=dz(vec2(-1.,0.)),r=dz(vec2(1.,0.)),u=dz(vec2(0.,1.)),b=dz(vec2(0.,-1.));
 float far=max(max(l,r),max(u,b))-z,cx=l+r-2.*z,cy=u+b-2.*z;
 float ink=smoothstep(.14,.22,max(cx,cy))*.72,lit=smoothstep(.012,.03,max(cx,cy))*(1.-smoothstep(.14,.2,max(cx,cy)));
 ink=max(ink,smoothstep(.014,.035,max(-cx,-cy))*(1.-smoothstep(.2,.3,max(-cx,-cy)))*.34);if(far>20.)ink*=.6;
 if(d<.9999)c*=1.7+2.*smoothstep(4.2,.4,distance(wp.xz,uMe));
 vec3 col=aces(c*uExp);col*=1.-ink;col+=col*lit*.45;
 float y=dot(col,vec3(.3,.59,.11));col=max(vec3(0.),mix(vec3(y),col,1.18));col*=smoothstep(-.012,.05,y);
 vec2 q=vUv-.5;col*=1.-dot(q,q)*.9;
 col=pow(col,vec3(1./2.2));
 float m=max(col.r,max(col.g,col.b)),qq=(bayer(gl_FragCoord.xy)-.5)*smoothstep(.04,.3,m);float n=floor(m*13.+qq*.85+.5)/13.;n=mix(floor(m*26.+.5)/26.,n,smoothstep(.1,.28,m));col*=m>.004?mix(1.,n/m,.8):1.;col=floor(col*28.+qq*.6+.5)/28.;
 gl_FragColor=vec4(col,1.);
}` });
if (Q.get('dbg')) { post.defines = { DBG: 1 }; }
const postScene = new THREE.Scene(), postCam = new THREE.Camera(); postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
let rt = null, K = 1;
function resize() {
  const w = innerWidth, h = innerHeight, real = Math.min(devicePixelRatio || 1, 4), k = Math.max(1, Math.round(Math.min(w, h) * real / PIXN)); K = k;
  renderer.setPixelRatio(real / k); renderer.setSize(w, h, false); canvas.style.imageRendering = 'pixelated';
  const pw = canvas.width, ph = canvas.height; canvas.style.width = pw * k / real + 'px'; canvas.style.height = ph * k / real + 'px';
  if (rt) { rt.depthTexture.dispose(); rt.dispose(); }
  rt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(pw, ph); rt.depthTexture.type = THREE.UnsignedIntType;
  post.uniforms.tC.value = rt.texture; post.uniforms.tD.value = rt.depthTexture; post.uniforms.uRes.value.set(pw, ph);
  const a = w / h; cam.left = -viewH * a / 2; cam.right = viewH * a / 2; cam.top = viewH / 2; cam.bottom = -viewH / 2; cam.updateProjectionMatrix();
  stats.res = `${pw} x ${ph}（放大 ${k} 倍，螢幕 ${Math.round(w * real)} x ${Math.round(h * real)}）`;
}

/* ---------------- 燈（照即時版室內、停電的設定） ---------------- */
const hemi = new THREE.HemisphereLight(0x6a7aa0, 0x1a1814, .55); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9ab0e0, .18); moon.castShadow = true; moon.shadow.mapSize.set(1536, 1536);
Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); moon.shadow.bias = -.0015; moon.shadow.normalBias = .03; scene.add(moon, moon.target);
const flash = new THREE.SpotLight(0xfff1dc, 9, 13, .42, .55, 1); flash.castShadow = true; flash.shadow.mapSize.set(512, 512); flash.shadow.bias = -.0006; flash.shadow.normalBias = .02; flash.shadow.camera.near = .2; scene.add(flash, flash.target);
const muzzle = new THREE.PointLight(0xffd08a, 0, 7, 2); scene.add(muzzle);
if (Q.get('only')) { const o = Q.get('only'); if (o !== 'hemi') hemi.intensity = 0; if (o !== 'moon') moon.intensity = 0; if (o !== 'flash') flash.intensity = 0; }   // 校正用：只開一盞燈

/* ---------------- 房間 ---------------- */
const CUT = { value: new THREE.Vector3() };   // x、z＝麥琪的位置；鏡頭這一側擋住她的牆只留牆腳（規則照 src/world.js 的 cutMat）
function cutMat(m) {
  m.onBeforeCompile = sh => { sh.uniforms.uCut = CUT;
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = 'varying vec3 vWP;\nuniform vec3 uCut;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vWP.y > .2) { vec2 d = vWP.xz - uCut.xy; float fr = dot(d, vec2(.7071)); float la = abs(dot(d, vec2(.7071, -.7071))); if (fr > .25 && fr < 9. && la < 2.2 + fr * .4) discard; }'); };
  m.customProgramCacheKey = () => 'cut'; return m;
}
function buildRoom(room, tex, rtex) {
  for (const s of room.static) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dec(s.p, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(dec(s.n, Float32Array), 3)); g.setAttribute('color', new THREE.BufferAttribute(dec(s.c, Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(dec(s.i, Uint32Array), 1));
    let m = Q.get('nospec') ? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s.rough, metalness: s.metal || 0, side: THREE.DoubleSide });   // nospec：校正用，拿掉高光
    if (s.kind === 'glass') { m.transparent = true; m.opacity = s.opacity; m.depthWrite = false; }
    if (s.kind !== 'solid') m = cutMat(m);
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = s.kind !== 'glass'; mesh.receiveShadow = true; scene.add(mesh);
  }
  room.ground.forEach((gd, k) => {
    const [x0, z0, x1, z1] = gd.rect, [u0, v0, u1, v1] = gd.uv, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, gd.y, z0, x1, gd.y, z0, x1, gd.y, z1, x0, gd.y, z1], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2)); g.setIndex([0, 2, 1, 0, 3, 2]);
    const t = tex[k]; t.colorSpace = THREE.SRGBColorSpace; t.flipY = gd.flipY; t.anisotropy = 4;
    const gm = new THREE.MeshStandardMaterial({ map: t, roughness: gd.rough }); if (rtex[k]) { rtex[k].flipY = gd.flipY; gm.roughnessMap = rtex[k]; }
    const mesh = new THREE.Mesh(g, gm); mesh.receiveShadow = true; scene.add(mesh);
  });
}

/* ---------------- 人物（做法照 src/body.js） ---------------- */
const HERO_PARS = `uniform sampler2D uFace, uCloth; varying vec3 vT, vL, vLN; varying vec2 vI;
float hh(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const HERO_COLOR = `{ vec3 c = vColor.rgb; float k = vI.y;
if (k > 19.5) { vec2 uv = vec2(vL.x / .2 + .5, (vL.y - 1.52) / .2); c = mix(c, texture2D(uFace, uv).rgb, smoothstep(.05, .35, normalize(vLN).z) * step(uv.y, 1.)); }
else if (vT.z > .5 && vT.z < 3.5) { bool bk = vT.z > 2.5 || (vT.z < 1.5 && vLN.z < 0.); c = texture2D(uCloth, vec2(bk ? 1. - vT.x : vT.x, vT.y)).rgb * .92; }
else if (vT.z > 3.5) { float s = vI.x * .37 + c.g * 91., s1 = ns(vec3(vT.x * 9. + s, vT.y * 1.6, s)), s2 = ns(vec3(vT.x * 22. + s, vT.y * 2.4, s + 9.)); c *= .94 + .12 * s2; c = mix(c, c * vec3(.74, .63, .58), smoothstep(.6, .8, s1) * .35); c *= .9 * mix(.8, 1., smoothstep(0., .16, vT.y)) * (1. - .12 * smoothstep(.3, .5, abs(vT.x - .5))); }
diffuseColor.rgb = diffuse * pow(max(c, 0.), vec3(2.2)); }`;
function heroMat(face, cloth) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), U = { uFace: { value: face }, uCloth: { value: cloth } }; cloth.flipY = false; face.anisotropy = cloth.anisotropy = 4;
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
    s.vertexShader = 'attribute vec3 aTex; attribute vec2 aInf; varying vec3 vT, vL, vLN; varying vec2 vI;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aTex; vI = aInf; vL = position; vLN = normal;');
    s.fragmentShader = HERO_PARS + s.fragmentShader.replace('#include <color_fragment>', HERO_COLOR); };
  m.customProgramCacheKey = () => 'hero'; return m;
}
const bodyMat = Q.get('nospec') ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
const geoOf = new Map();
function charGeo(d) {
  if (geoOf.has(d)) return geoOf.get(d);
  const g = new THREE.BufferGeometry(), f = (s, n) => new THREE.BufferAttribute(dec(s, Float32Array), n);
  g.setAttribute('position', f(d.p, 3)); g.setAttribute('normal', f(d.n, 3)); g.setAttribute('color', f(d.c, 3)); g.setAttribute('skinWeight', f(d.sw, 4));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(dec(d.si, Uint8Array)), 4)); g.setIndex(new THREE.BufferAttribute(dec(d.i, Uint32Array), 1));
  if (d.tex) { g.setAttribute('aTex', f(d.tex, 3)); g.setAttribute('aInf', f(d.inf, 2)); }
  geoOf.set(d, g); return g;
}
const CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Pistol_Aim_Neutral', 'Death01'];
function makeChar(d, gl, mat) {
  const m = cloneSkinned(gl.scene), b = {}; for (const bn of d.bones) { const o = b[bn.name] = m.getObjectByName(bn.name); if (bn.name !== 'pelvis') o.position.fromArray(bn.pos); o.scale.setScalar(bn.scale); }
  const mesh = new THREE.SkinnedMesh(charGeo(d), mat); m.add(mesh); m.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(d.bones.map(bn => b[bn.name]))); mesh.castShadow = true; mesh.frustumCulled = false; m.scale.setScalar(d.scale);
  const mixer = new THREE.AnimationMixer(m), acts = {}; for (const c of gl.animations) if (CLIPS.includes(c.name)) acts[c.name] = mixer.clipAction(c);
  acts.Death01.setLoop(THREE.LoopOnce); acts.Death01.clampWhenFinished = true;
  const root = new THREE.Group(); root.add(m); scene.add(root);
  return { root, m, b, mixer, acts, cur: null, d };
}
function play(r, name) { const act = r.acts[name]; if (act !== r.cur) { act.reset().fadeIn(.15).play(); r.cur?.fadeOut(.15); r.cur = act; } return act; }
const vS = new THREE.Vector3(), vE = new THREE.Vector3(), vW = new THREE.Vector3(), vD = new THREE.Vector3(), vP = new THREE.Vector3(), vT = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vX = new THREE.Vector3();
const qP = new THREE.Quaternion(), qT = new THREE.Quaternion(), qR = new THREE.Quaternion(), qM = new THREE.Quaternion();
function rotWorld(bone, qW) { bone.parent.getWorldQuaternion(qP); bone.quaternion.premultiply(qT.copy(qP).invert().multiply(qW).multiply(qP)); bone.updateWorldMatrix(false, true); }
function armIK(up, lo, hand, target, pole) {
  up.getWorldPosition(vS); lo.getWorldPosition(vE); hand.getWorldPosition(vW);
  const l1 = vE.distanceTo(vS), l2 = vW.distanceTo(vE);
  vD.copy(target).sub(vS); const len = Math.min(Math.max(vD.length(), l1 * .2), (l1 + l2) * .995); vD.normalize();
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  vP.copy(pole).addScaledVector(vD, -pole.dot(vD)).normalize();
  vA.copy(vD).multiplyScalar(a).addScaledVector(vP, h).normalize();
  rotWorld(up, qR.setFromUnitVectors(vB.copy(vE).sub(vS).normalize(), vA));
  lo.getWorldPosition(vE); hand.getWorldPosition(vW); vA.copy(vS).addScaledVector(vD, len).sub(vE).normalize();
  rotWorld(lo, qR.setFromUnitVectors(vB.copy(vW).sub(vE).normalize(), vA));
}
const FORE = [0, -.025, .3];   // FN FAL 左手扶的位置（src/body.js 的 GUNS.fal.fore）
function makeGun(r) {
  const gd = r.d.gun, g = new THREE.BufferGeometry(), f = s => new THREE.BufferAttribute(dec(s, Float32Array), 3);
  g.setAttribute('position', f(gd.p)); g.setAttribute('normal', f(gd.n)); g.setAttribute('color', f(gd.c));
  r.hold = new THREE.Group(); r.b.spine_03.add(r.hold); r.hold.position.fromArray(r.d.holds.low.p); r.hold.quaternion.fromArray(r.d.holds.low.q);
  r.gun = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: gd.rough, metalness: gd.metal })); r.gun.castShadow = true; r.gun.scale.fromArray(gd.scale); r.hold.add(r.gun);
  r.H = {}; for (const k in r.d.holds) r.H[k] = { p: new THREE.Vector3().fromArray(r.d.holds[k].p), q: new THREE.Quaternion().fromArray(r.d.holds[k].q) };
}
function updateMaggie(r, p, dt) {
  r.root.position.set(p.x, 0, p.z); r.root.rotation.y = Math.atan2(p.fx, p.fz);
  play(r, p.moving ? 'Jog_Fwd_Loop' : p.aim ? 'Pistol_Aim_Neutral' : 'Idle_Loop'); r.mixer.update(dt);
  updateMaggiePose(r, p, 1 - Math.exp(-dt * 14));
}
function updateMaggiePose(r, p, k) {
  r.root.updateMatrixWorld(true); r.m.getWorldQuaternion(qM);
  const h = r.H[p.aim ? 'aim' : 'low']; r.hold.position.lerp(h.p, k); r.hold.quaternion.slerp(h.q, k); r.hold.updateWorldMatrix(true, true);
  const b = r.b, gm = r.gun;
  armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, gm.localToWorld(vT.set(0, -.03, -.07)), vX.set(-.5, -1, -.4).applyQuaternion(qM));
  armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, gm.localToWorld(vT.set(FORE[0] + .02, FORE[1] - .02, FORE[2] - .07)), vX.set(.5, -1, -.3).applyQuaternion(qM));
}
function updateInfected(r, e, dt) {
  r.root.position.set(e.x, 0, e.z); r.root.rotation.y = Math.atan2(e.fx, e.fz);
  if (e.dead) { if (!r.wasDead) { r.wasDead = true; play(r, 'Death01'); } if (e.dead < 2.4) r.mixer.update(dt); return; }
  if (r.wasDead) { r.wasDead = false; r.cur = null; r.mixer.stopAllAction(); }
  const act = play(r, e.moving ? 'Walk_Loop' : 'Idle_Loop'); act.timeScale = e.moving ? Math.min(1.8, Math.max(.5, e.sp / .55)) : 1; r.mixer.update(dt);
  updateInfectedPose(r, e);
}
function updateInfectedPose(r, e) {
  r.root.updateMatrixWorld(true); r.m.getWorldQuaternion(qM); const b = r.b;
  rotWorld(b.spine_02, qR.setFromAxisAngle(vX.set(1, 0, 0).applyQuaternion(qM), .3));
  rotWorld(b.Head, qR.setFromAxisAngle(vX.set(.5, 0, 1).normalize().applyQuaternion(qM), .3));
  const s = Math.sin(e.phase * .5) * .06, f = e.wind > 0 ? .12 : 0;   // 追人時雙手往前伸
  armIK(b.upperarm_l, b.lowerarm_l, b.hand_l, r.m.localToWorld(vT.set(.16, 1.3 + s + f, .66 + f)), vX.set(.5, -1, -.2).applyQuaternion(qM));
  armIK(b.upperarm_r, b.lowerarm_r, b.hand_r, r.m.localToWorld(vT.set(-.16, 1.24 - s + f, .62 + f)), vX.set(-.5, -1, -.2).applyQuaternion(qM));
}

/* ---------------- 彈道 ---------------- */
const tracers = [], trGeo = new THREE.PlaneGeometry(1, .02).rotateX(-Math.PI / 2).translate(.5, 0, 0), trMat = new THREE.MeshBasicMaterial({ color: 0xffd890 });
function tracer(ev) { let t = tracers.find(q => q.t <= 0); if (!t) { t = { m: new THREE.Mesh(trGeo, trMat), t: 0 }; scene.add(t.m); tracers.push(t); }
  t.m.position.set(ev.x + ev.fx * .35, .66, ev.z + ev.fz * .35); t.m.rotation.y = Math.atan2(-ev.fz, ev.fx); t.m.scale.set(Math.max(.1, ev.len - .35), 1, 1); t.m.visible = true; t.t = .08; }

/* ---------------- 主流程 ---------------- */
const stats = new Stats(); let sim = null, maggie = null, infected = [], GL = null, CH = null, input = null, acc = 0, last = 0;
function setCount(n) { sim.setCount(n); while (infected.length > n) { const r = infected.pop(); scene.remove(r.root); } while (infected.length < n) { const e = sim.inf[infected.length]; infected.push(makeChar(CH.infected[e.id % CH.infected.length], GL, bodyMat)); } stats.count = n; stats.reset(); ui(); }
function ui() { for (const b of document.querySelectorAll('[data-n]')) b.classList.toggle('on', +b.dataset.n === stats.count); $('bRun').textContent = stats.running ? '停止測試' : '開始 5 分鐘測試'; }
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.25, (now - last) / 1000); last = now; stats.frame(now);
  if (!stats.running && sim.auto && stats.done) { sim.auto = false; ui(); }
  if (!sim.auto) input.apply(sim.p);
  acc += dt; let n = 0; const ts = performance.now(); while (acc >= TICK && n < 5 && (!FREEZE || sim.t < FREEZE)) { sim.step(); acc -= TICK; n++; for (const ev of sim.events) if (ev.k === 'fire') { tracer(ev); muzzle.position.set(ev.x + ev.fx * .4, .8, ev.z + ev.fz * .4); muzzle.intensity = 34; } } if (n === 5) acc = 0; stats.simMs += (performance.now() - ts - stats.simMs) * .05;
  const p = sim.p; updateMaggie(maggie, p, dt); for (let i = 0; i < infected.length; i++) updateInfected(infected[i], sim.inf[i], dt);
  if (FREEZE && sim.t >= FREEZE) for (const r of [maggie, ...infected]) if (r.cur && r.cur.getClip().name !== 'Death01') { r.mixer.stopAllAction(); r.cur.reset().play(); r.cur.time = .4; r.mixer.update(0); if (r === maggie) { r.root.updateMatrixWorld(true); updateMaggiePose(r, p, 1); } else updateInfectedPose(r, sim.inf[infected.indexOf(r)]); }   // 對照截圖：動作也停在同一格
  for (const t of tracers) if (t.t > 0) { t.t -= dt; if (t.t <= 0) t.m.visible = false; }
  muzzle.intensity *= Math.exp(-dt * 30);
  camT.set(p.x, 0, p.z); cam.position.copy(camT).addScaledVector(CAMDIR, 60); cam.lookAt(camT); cam.updateMatrixWorld();
  moon.position.set(camT.x - 10, 25, camT.z + 6); moon.target.position.copy(camT);
  flash.position.set(p.x + p.fx * .35, .78, p.z + p.fz * .35); flash.target.position.set(p.x + p.fx * 4, .2, p.z + p.fz * 4);
  CUT.value.set(p.x, p.z, 1); post.uniforms.uMe.value.set(p.x, p.z);
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  post.uniforms.uInv.value.copy(cam.projectionMatrix).invert().premultiply(cam.matrixWorld);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  stats.kills = sim.kills; stats.bites = p.bites; stats.draw($('stat'));
  if (!stats.loadMs) { stats.loadMs = performance.now(); window.__READY = true; }
}
async function boot() {
  const J = u => fetch(u).then(r => r.json()), T = u => new THREE.TextureLoader().loadAsync(u);
  const [room, chars, gl] = await Promise.all([J('pack/room.json'), J('pack/chars.json'), new GLTFLoader().loadAsync('pack/quaternius-ual-anims.glb')]);
  const [face, cloth, ...ground] = await Promise.all([T('pack/maggie-face.webp'), T('pack/maggie-cloth.webp'), ...room.ground.map(g => T('pack/' + g.tex))]);
  const groundR = await Promise.all(room.ground.map(g => g.rtex ? T('pack/' + g.rtex) : null));
  for (const c of gl.animations) c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || /^(root|pelvis)\./.test(t.name)));
  GL = gl; CH = chars; viewH = room.viewH;
  const grid = { ...room.grid, data: dec(room.grid.data, Uint8Array) };
  buildRoom(room, ground, groundR); sim = new Sim(room, grid);
  maggie = makeChar(chars.maggie, gl, heroMat(face, cloth)); makeGun(maggie);
  input = bindInput($('pad'), canvas);
  for (const b of document.querySelectorAll('[data-n]')) b.onclick = () => setCount(+b.dataset.n);
  $('bRun').onclick = () => { if (stats.running) { stats.stop(); sim.auto = false; } else { stats.start(300); sim.auto = true; } ui(); };
  $('bFs').onclick = () => { const el = document.documentElement; el.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); };
  addEventListener('resize', resize); resize(); setCount(+(Q.get('n') || 20));
  if (Q.get('auto')) { sim.auto = true; }
  window.__S = { sim, stats, cam, renderer, setCount }; $('load').remove(); last = performance.now(); requestAnimationFrame(frame);
}
boot().catch(e => { $('load').textContent = '載入失敗：' + e.message; console.error(e); });
