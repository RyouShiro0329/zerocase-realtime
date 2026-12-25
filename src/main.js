import * as THREE from 'three';
import { ITEMS, WPN, AIM, MELEE, INV, add as invAdd, take as invTake, count as invCount, initAudio, play, hasSnd, setSfx, sfxState, PLAYED, groan, rain as rainLoop, crow, setListener, bindBag, openBag, closeBag, bagOpen, renderBag, audioCtx, ICLS, setRows, meleeTargets, PART, SLOT, fits, partIn, modsOf } from './gear.js';
import * as ST from './stats.js';
import * as JM from './jam.js';
import * as SN from './sense.js';
import * as RS from './rescue.js';
import { bindPick, openPick, closePick, pickOpen, pickTick, renderPick, PICK_R } from './pickui.js';
import * as XV from './xp.js';
import * as FT from './fatigue.js';
import * as RT from './rest.js';
import * as FD from './food.js';
import { bindChar, openChar, closeChar, charOpen, renderChar } from './charui.js';
import { bindTop, renderTop, setOpen, openSet, closeSet, ddOpen, closeDD } from './topbar.js';
import { bindEquip, openEquip, closeEquip, equipOpen, renderEquipPage } from './equipui.js';
import { glintTick } from './glint.js';
import { doorMarks, markScene, markOf, ghostScene, ghostSync } from './doormark.js';
import { musicStart, musicTick, setMusic, musicState, MUSIC } from './music.js';
import { F, W, H, I, inb, U, hash, SOLID, OPQ, DOORS, applyDoors, solidAt, opaqueAt, opaqueP, wallShape, los, BLD, COMP, BH, WALLPAPER, CH, bakeChunk, LIGHTS, EMIT, FLAMES, SPOTMARK, animateDoors, LIT, M, box, flameMat, extraDecals, setFloor, ROOT, INDOOR, CUT, levelOf, cacheOf, PANES, glassOn, paneBroken, doorWreck, doorLook, FRN, RECT } from './world.js';
import { MP, initMP, asP, curRemote, relay, tick as mpTick, renderRemotes, clientUpdate, myShot, out as mpOut, hostFloor, menu as mpMenu, rename as mpRename, nameSync as mpNameSync, busy as mpBusy, mpTest, roomLabel as mpRoomLabel, hostOut } from './mp.js';
import * as BD from './build.js';
import { AV, setMine as avSet, fromFile as avFromFile } from './avatar.js';
import * as SV from './save.js';
import * as AC from './acct.js';
import { bindAcct, renderAcct, openAcctPage } from './acctui.js';
import { fbCore } from './net.js';
import { BODY, attachBody, updateBody } from './body.js';
import { breakDoor, breakPane, hitThing, doorTough, toughHit, FORCED, landFire, landGoo, initEnemies, spawnEnemy, updateEnemies, renderEnemies, hearNoise, provoke, inGoo, EDEF, hazards, clearHazards, doorAhead } from './enemies.js';

// 樓層：從廢棄旅館三樓開始，走樓梯往下，出了一樓大門就是街區
const FLOORS = window.__FLOORS, START_FLOOR = 'hotel_3f', NORENDER = /[?&]norender=1/.test(location.search);
// 同一張地圖的不同狀態：物件可以寫 stages（例如 ['first']），只在那些狀態出現；沒寫就每次都在。現在只有第一次造訪（first），回訪時再加
const STAGE = 'first';
for (const f of Object.values(FLOORS)) f.objects = f.objects.filter(o => !o.stages || o.stages.includes(STAGE));
setFloor(FLOORS[START_FLOOR]);

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a), rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* =============== 畫面方向 =============== */
const root = $('root');
// 直拿手機時自動轉成橫向畫面；依手機往哪邊傾斜決定轉 90° 或 -90°（感測器不能用時固定轉 90°，照文字版）。
// 「翻轉」鈕 2026-12-13 主人決定拿掉（文字版也沒有）；按「進入遊戲」開全螢幕時手機自己鎖橫向、自己翻
let rotated = 0, rotPref = 90;
function orient() {
  const want = innerHeight > innerWidth ? rotPref : 0;
  if (want !== rotated) { rotated = want; root.classList.toggle('rot', rotated === 90); root.classList.toggle('rotL', rotated === -90); }
  resize();
}
addEventListener('deviceorientation', e => { if (innerHeight <= innerWidth || e.gamma == null || Math.abs(e.gamma) < 40) return; const r = e.gamma < 0 ? 90 : -90; if (r !== rotPref) { rotPref = r; orient(); } });
const vw = () => rotated ? innerHeight : innerWidth, vh = () => rotated ? innerWidth : innerHeight;
function local(e) { return rotated === 90 ? [e.clientY, innerWidth - e.clientX] : rotated === -90 ? [innerHeight - e.clientY, e.clientX] : [e.clientX, e.clientY]; }

/* =============== 渲染器 =============== */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000000);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
const CAMDIR = new THREE.Vector3(1, 1.25, 1).normalize();
let viewH = 7.5;
const camT = new THREE.Vector3();
let rt = null, rt2 = null, dpr = 1;   // rt2：被切掉的牆和門，另外畫一張再半透明疊回來
// 細像素畫風（主人 2026-12-16）：整個畫面用低畫素畫（短邊約 340 點，畫質「低」約 230 點），再整數倍放大；顏色分階、加網點、畫外框線。?px=0 是原本的畫面（留著比較）
const PIX = !/[?&]px=0\b/.test(location.search);
const post = new THREE.ShaderMaterial({
  uniforms: { tC: { value: null }, tD: { value: null }, tFog: { value: null }, uInv: { value: new THREE.Matrix4() }, uMap: { value: new THREE.Vector2(W, H) }, uT: { value: 0 }, uRain: { value: 1 }, uExp: { value: 1.35 }, uRes: { value: new THREE.Vector2(1, 1) }, uHurt: { value: 0 }, uTired: { value: 0 }, uPix: { value: PIX ? 1 : 0 }, uFar: { value: 200 }, uMe: { value: new THREE.Vector3() } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp float;varying vec2 vUv;
uniform highp sampler2D tC,tD;uniform sampler2D tFog;uniform mat4 uInv;uniform vec2 uMap,uRes;uniform float uT,uRain,uExp,uHurt,uTired,uPix,uFar;uniform vec3 uMe;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float bayer(vec2 p){p=mod(floor(p),4.);float a=mod(p.x,2.),b=mod(p.y,2.),c=floor(p.x/2.),d=floor(p.y/2.);float m=mod(a*2.+b*3.-a*b*4.,4.),n=mod(c*2.+d*3.-c*d*4.,4.);return (m*4.+n+.5)/16.;}
float dz(vec2 o){return texture2D(tD,vUv+o/uRes).x*uFar;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 float d=texture2D(tD,vUv).x;
#ifdef GHOST
 if(d>=.9999)discard;   // 沒有要疊的牆就不用算
#endif
 vec3 c=texture2D(tC,vUv).rgb;
 vec4 wp=uInv*vec4(vUv*2.-1.,d*2.-1.,1.);wp/=wp.w;
 vec2 fg=texture2D(tFog,(wp.xz+uMe.z*.07)/uMap).rg;float f=wp.y>.75?fg.g:fg.r;if(d>=.9999)f=0.;
#ifdef GHOST
 f=1.;float gk=texture2D(tC,vUv).a,gz=d-texture2D(tMain,vUv).x;
 if(gz>.0015){vec3 gv=normalize(vec3(1.,1.25,1.));if(texture2D(tFog,(wp.xz+gv.xz*gz*uFar+.07)/uMap).r>.1)discard;}   // 前面有看過的東西才算擋住；沒看過的不能擋，不然會看出隔壁房家具的形狀
#endif
 float ink=0.,lit=0.;
 if(uPix>.5){   // 外框線：正交鏡頭的深度是線性的，平面上二階差是 0；背後突然變遠＝外框線，折角往裡凹＝內線，往外突＝亮邊
  float z=d*uFar,l=dz(vec2(-1.,0.)),r=dz(vec2(1.,0.)),u=dz(vec2(0.,1.)),b=dz(vec2(0.,-1.));
  float far=max(max(l,r),max(u,b))-z,cx=l+r-2.*z,cy=u+b-2.*z;
  ink=smoothstep(.14,.22,max(cx,cy))*.72;lit=smoothstep(.012,.03,max(cx,cy))*(1.-smoothstep(.14,.2,max(cx,cy)));ink=max(ink,smoothstep(.014,.035,max(-cx,-cy))*(1.-smoothstep(.2,.3,max(-cx,-cy)))*.34);if(far>20.)ink*=.6;}
 // 室內的暗處：像素分階後太暗會整片變黑，所以整體提亮，主角身邊再亮一點（uMe.z＝室內 1）
 
#ifdef GHOST
 c*=1.9;
#else
 if(uPix>.5&&uMe.z>.5&&d<.9999)c*=1.7+2.*smoothstep(4.2,.4,distance(wp.xz,uMe.xy));
#endif

 vec3 col=aces(c*uExp);
 if(uPix>.5){col*=1.-ink;col+=col*lit*.45;}
 float vis=smoothstep(.45,.95,f),seen=smoothstep(.04,.3,f);
 float l=dot(col,vec3(.3,.59,.11));vec3 mem=uPix>.5?mix(vec3(l),col,.55)*.3*vec3(.9,.95,1.05):mix(vec3(l),col,.2)*.38*vec3(.82,.9,1.05);
 col=mix(mem*seen,col,vis);
 if(uPix>.5){float y=dot(col,vec3(.3,.59,.11));col=max(vec3(0.),mix(vec3(y),col,1.18));col*=smoothstep(-.012,.05,y);}   // 顏色濃一點、黑的地方真的黑，不要灰灰霧霧的
 vec2 px=vUv*uRes;
 if(uRain>.5&&uPix>.5){for(int k=0;k<2;k++){float s=1.+float(k)*.5;vec2 g=vec2(px.x,uRes.y-px.y)/vec2(11.*s,46.*s);g.y-=uT*(5.+float(k)*1.5);g.x+=g.y*.5;vec2 cl=floor(g),fr=fract(g);float w=11.*s,hh=floor(h(cl+float(k)*17.)*(w-1.))/w;col+=vec3(.6,.66,.75)*step(hh,fr.x)*step(fr.x,hh+.99/w)*step(.6,h(cl+3.1))*step(.2,fr.y)*step(fr.y,.48)*(.055-float(k)*.02);}}
 else if(uRain>.5){vec3 r=vec3(0.);for(int k=0;k<3;k++){float s=1.+float(k)*.7;vec2 g=vec2(px.x,uRes.y-px.y)/vec2(8.*s,60.*s);g.y-=uT*(6.+float(k)*1.7);g.x+=g.y*.25;vec2 cl=floor(g),fr=fract(g);float hh=.15+.7*h(cl+float(k)*17.);float on=step(.55,h(cl+3.1));
  float ln=smoothstep(.05,0.,abs(fr.x-hh))*smoothstep(0.,.35,fr.y)*smoothstep(1.,.55,fr.y);r+=vec3(.6,.66,.75)*ln*on*(.075-float(k)*.02);}col+=r;}
 vec2 q=vUv-.5;col*=1.-dot(q,q)*.9;
 col=mix(col,col*vec3(1.,.35,.3)+vec3(.25,0.,0.)*length(q),uHurt*smoothstep(.2,.7,length(q)));
 col*=1.-uTired*smoothstep(.18,.62,length(q));
 col=pow(col,vec3(1./2.2));
 if(uPix>.5){float m=max(col.r,max(col.g,col.b)),q=(bayer(gl_FragCoord.xy)-.5)*smoothstep(.04,.3,m);float n=floor(m*13.+q*.85+.5)/13.;n=mix(floor(m*26.+.5)/26.,n,smoothstep(.1,.28,m));col*=m>.004?mix(1.,n/m,.8):1.;col=floor(col*28.+q*.6+.5)/28.;}
 else col+=(h(px+fract(uT))-.5)*.025;
 #ifdef GHOST
 gl_FragColor=vec4(col,gk);
 #else
 gl_FragColor=vec4(col,1.);
 #endif
}`
});
// 疊圖用：跟整個畫面同一套像素處理，只是讀 rt2、帶透明度
const post2 = new THREE.ShaderMaterial({ defines: { GHOST: 1 }, uniforms: { ...post.uniforms, tC: { value: null }, tD: { value: null }, tMain: post.uniforms.tD }, vertexShader: post.vertexShader, fragmentShader: post.fragmentShader.replace('uniform sampler2D tFog;', 'uniform sampler2D tFog;uniform highp sampler2D tMain;'), transparent: true, depthTest: false, depthWrite: false });
const ghostPost = new THREE.Scene(); ghostPost.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post2));
const postScene = new THREE.Scene(), postCam = new THREE.Camera();
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
let HQ = true;
function resize() {
  const w = vw(), h = vh(); dpr = Math.min(devicePixelRatio || 1, HQ ? 1.75 : 1.1);
  const real = Math.min(devicePixelRatio || 1, 4), k = Math.max(1, Math.round(Math.min(w, h) * real / (HQ ? 340 : 230)));   // k：一個像素點佔螢幕幾格
  if (PIX) dpr = real / k;
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); canvas.style.imageRendering = PIX ? 'pixelated' : '';
  root.style.setProperty('--k', clamp(Math.min(w / 800, h / 380), .7, 1.7).toFixed(3));   // 介面縮放
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  const pw = PIX ? canvas.width : Math.round(w * dpr), ph = PIX ? canvas.height : Math.round(h * dpr);
  if (PIX) { canvas.style.width = pw * k / real + "px"; canvas.style.height = ph * k / real + "px"; }   // 剛好整數倍，像素格才不會大小不一
  for (const r of [rt, rt2]) if (r) { r.depthTexture.dispose(); r.dispose(); }
  rt2 = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }); rt2.depthTexture = new THREE.DepthTexture(pw, ph); rt2.depthTexture.type = THREE.UnsignedIntType;
  post2.uniforms.tC.value = rt2.texture; post2.uniforms.tD.value = rt2.depthTexture;
  rt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType, samples: HQ && !PIX ? 4 : 0, magFilter: PIX ? THREE.NearestFilter : THREE.LinearFilter, minFilter: PIX ? THREE.NearestFilter : THREE.LinearFilter });
  rt.depthTexture = new THREE.DepthTexture(pw, ph); rt.depthTexture.type = THREE.UnsignedIntType;
  post.uniforms.tC.value = rt.texture; post.uniforms.tD.value = rt.depthTexture; post.uniforms.uRes.value.set(pw, ph);
  updateCam();
}
function updateCam() {
  const a = vw() / vh(); cam.left = -viewH * a / 2; cam.right = viewH * a / 2; cam.top = viewH / 2; cam.bottom = -viewH / 2; cam.updateProjectionMatrix();
  cam.position.copy(camT).addScaledVector(CAMDIR, 60); cam.lookAt(camT); cam.updateMatrixWorld();
}

/* =============== 燈光 =============== */
const hemi = new THREE.HemisphereLight(0x6a7aa0, 0x1a1814, .95); scene.add(hemi);
const moon = new THREE.DirectionalLight(0x9ab0e0, .8); moon.castShadow = true; moon.shadow.mapSize.set(1536, 1536);
Object.assign(moon.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 }); moon.shadow.bias = -.0015; moon.shadow.normalBias = .03;
scene.add(moon, moon.target);
// 天色跟著時間變（T-024，主人選：只變光線）：夜晚是原本的月光；白天變亮、偏白；日出日落前後偏橘。室內只亮一點（窗戶透進來的光）
const SKY = { hemiN: new THREE.Color(0x6a7aa0), hemiD: new THREE.Color(0xc4d2e6), sunN: new THREE.Color(0x9ab0e0), sunD: new THREE.Color(0xfff2dc), warm: new THREE.Color(0xe89a58) };
function skyLight() {
  const h = FT.clockOf().hour, d = FT.daylight(h), w = FT.warm(h);
  hemi.intensity = INDOOR ? .55 + .35 * d : .95 + 1.9 * d; moon.intensity = INDOOR ? .18 + .2 * d : .8 + 2.6 * d;
  post.uniforms.uExp.value = 1.35 * (1 + (INDOOR ? .1 : .3) * d);
  hemi.color.copy(SKY.hemiN).lerp(SKY.hemiD, d).lerp(SKY.warm, w * .35); moon.color.copy(SKY.sunN).lerp(SKY.sunD, d).lerp(SKY.warm, w * .6);
}
let tiredV = 0;
skyLight();
// 白天的街區整片算亮處（T-024 第二個 PR，主人 2026-12-14 選「街區跟著變，室內不變」）：你看得遠，敵人也更容易看到你；手電筒在大太陽下也不再顯眼。
// 室內現在是暗的，是因為這個世界目前停電（世界狀態），不是因為晚上：之後恢復供電是另一條規則，到時候另外加，不要跟天色綁在一起。
const dayLit = () => !INDOOR && FT.daylight(FT.clockOf().hour) >= .5;
const flash = new THREE.SpotLight(0xfff1dc, 9, 13, .42, .55, 1); flash.castShadow = true; flash.shadow.mapSize.set(512, 512); flash.shadow.bias = -.0006; flash.shadow.normalBias = .02; flash.shadow.camera.near = .2;
scene.add(flash, flash.target);
const muzzle = new THREE.PointLight(0xffd08a, 0, 7, 2); scene.add(muzzle);
const POOL = []; for (let i = 0; i < 8; i++) { const p = new THREE.PointLight(0xffffff, 0, 6, 2); scene.add(p); POOL.push(p); }

/* =============== 世界 =============== */
// 每層一組：地圖模型（ROOT）＋ 這層的敵人與特效（ACT）
const FST = {};
let PEND = {};   // 讀檔後還沒走進去的樓層：存檔裡的樣子（T-024 第三個 PR）
let ACT = null;
scene.add(ROOT);
const CHUNKS = new Map(); let gpuGround = 0;
function chunksFor(now) {
  const R = .5 * Math.hypot(viewH * vw() / vh(), viewH * 1.5) + 6, need = [];
  for (let cy = 0; cy < Math.ceil(H / CH); cy++) for (let cx = 0; cx < Math.ceil(W / CH); cx++) {
    const d = Math.hypot(cx * CH + CH / 2 - camT.x, cy * CH + CH / 2 - camT.z); if (d > R) continue;
    const k = cx + ',' + cy; let c = CHUNKS.get(k); if (c) c.last = now; else need.push([d, cx, cy, k]);
  }
  need.sort((a, b) => a[0] - b[0]);
  for (const [, cx, cy, k] of need.slice(0, 1)) { const m = bakeChunk(cx, cy); scene.add(m); CHUNKS.set(k, { m, last: now }); gpuGround += m.userData.bytes; }
  if (CHUNKS.size > 18) { const arr = [...CHUNKS.entries()].sort((a, b) => a[1].last - b[1].last); while (CHUNKS.size > 18) { const [k, c] = arr.shift(); if (c.last === now) break; scene.remove(c.m); c.m.material.map.dispose(); c.m.material.roughnessMap.dispose(); c.m.material.dispose(); c.m.geometry.dispose(); gpuGround -= c.m.userData.bytes; CHUNKS.delete(k); } }
  return need.length;
}
function dropChunks() { for (const c of CHUNKS.values()) { scene.remove(c.m); c.m.material.map.dispose(); c.m.material.roughnessMap.dispose(); c.m.material.dispose(); c.m.geometry.dispose(); gpuGround -= c.m.userData.bytes; } CHUNKS.clear(); }
function rebakeAround(x, z) { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH), c = CHUNKS.get(k); if (!c) return; scene.remove(c.m); c.m.material.map.dispose(); c.m.material.roughnessMap.dispose(); gpuGround -= c.m.userData.bytes; CHUNKS.delete(k); }

/* =============== 角色模型 =============== */
const S = 1.9 * U * .5;  // 人高約 0.95 單位（1.8 公尺）
// 人物材質不套用剖牆效果，否則站在鏡頭與玩家之間的敵人會被切掉
function makeHuman(o) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.scale.setScalar(.5);
  const mk = (w, h, d, c, x, y, z, par) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(c, { roughness: .85 }, false)); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };
  const limb = (w, h, d, c, x, y, z) => { const p = new THREE.Group(); p.position.set(x, y, z); body.add(p); const m = mk(w, h, d, c, 0, -h / 2, 0, p); return p; };
  const legL = limb(.15, .86, .17, o.pants, -.1, .86, 0), legR = limb(.15, .86, .17, o.pants, .1, .86, 0);
  const torso = mk(.42, .62, .24, o.shirt, 0, 1.17, 0, body);
  const head = mk(.21, .25, .23, o.skin, 0, 1.62, .01, body); mk(.23, .09, .25, o.hair, 0, 1.73, -.01, body);
  if (o.longHair) mk(.22, .3, .06, o.hair, 0, 1.52, -.12, body);
  const armL = limb(.11, .62, .12, o.shirt, -.27, 1.45, 0), armR = limb(.11, .62, .12, o.shirt, .27, 1.45, 0);
  mk(.1, .1, .1, o.skin, 0, -.66, 0, armL); mk(.1, .1, .1, o.skin, 0, -.66, 0, armR);
  let gun = null;
  if (o.gun) { gun = new THREE.Group(); gun.position.set(.12, 1.32, .12); body.add(gun); mk(.06, .08, 1.05, 0x1a1816, 0, 0, .35, gun); mk(.07, .12, .35, 0x4a3020, 0, -.03, -.08, gun); }
  if (o.knife) mk(.03, .03, .3, 0xb8b8c0, 0, -.72, .12, armR);
  if (o.blood) { mk(.3, .2, .02, 0x4a0606, .05, 1.1, .125, body); }
  g.userData = { body, legL, legR, armL, armR, gun, head, torso, phase: 0 };
  if (BODY && o.rig) attachBody(g, o);   // 人物模型試作（?body=proc／kay），見 src/body.js
  return g;
}
function setGunLook() { const g = P.mesh?.userData.gun; if (!g) return; g.visible = !!W0(); const len = { win_model70: 1.05, remington870: .95, fal: 1, mp5: .6, pistol: .25, sw_model500: .35 }[INV.firearm] || 1; g.scale.set(1, 1, len); g.userData.wid = INV.firearm; }
function animHuman(u, dt) {
  const d = u.mesh.userData; const sp = u.moveSpeed || 0;
  d.phase += sp * dt * 9;
  const a = Math.min(1, sp * 1.4), sw = Math.sin(d.phase) * .7 * a;
  d.legL.rotation.x = sw; d.legR.rotation.x = -sw;
  if (u.isZ) { const reach = u.state === 'chase' || u.state === 'attack' ? -1.35 : -.25; d.armL.rotation.x = reach + Math.sin(d.phase * .5) * .15; d.armR.rotation.x = reach - Math.sin(d.phase * .5 + 1) * .15; d.body.rotation.z = Math.sin(d.phase * .5) * .06; d.body.rotation.x = u.state === 'attack' && u.windup > 0 ? .35 : .08; }
  else if (u === P) {
    const aiming = aim.on; d.armL.rotation.x = aiming ? -1.35 : -sw * .6 - .25; d.armR.rotation.x = aiming ? -1.25 : sw * .6 - .25; d.armL.rotation.y = aiming ? .5 : 0;
    d.gun.rotation.x = aiming ? 0 : .9; d.gun.position.set(aiming ? .05 : .2, aiming ? 1.36 : 1.2, aiming ? .2 : .05);
    if (P.relT > 0) { d.armL.rotation.x = -.9 + Math.sin(performance.now() / 120) * .15; d.gun.rotation.x = .5; }
    if (P.healT > 0) { d.armL.rotation.x = d.armR.rotation.x = -.7; }
    if (P.punchT > 0) d.armR.rotation.x = -1.6 * Math.sin((1 - P.punchT / .3) * Math.PI);
  } else { d.armL.rotation.x = -sw * .5; d.armR.rotation.x = u.aimT > 0 ? -1.4 : sw * .5; if (d.gun) d.gun.rotation.x = u.aimT > 0 ? 0 : .9; }
}

/* =============== 玩家與敵人 =============== */
let SPAWN = F.objects.find(o => o.kind === 'spawn'), EXIT = F.objects.find(o => o.kind === 'exit');
const P = { x: SPAWN.x - .5, z: SPAWN.y - .5, fx: 1, fz: 0, hp: 200, mhp: 200, st: 100, mag: 5, res: 25, band: 1, med: 0, cyc: 0, burst: 0, burstT: 0, swapT: 0, bleed: 0, bleedT: 0, painT: 0, infect: 0, hurtLimb: 0, dazeT: 0, burnT: 0, downT: 0, grabT: 0, grabBy: null, rootT: 0, healMax: 3, healId: null, bolt: 0, punchT: 0, punchCd: 0, sneak: false, relT: 0, healT: 0, fixT: 0, fixMax: 1, fixK: null, svcGun: null, wig: 0, freeT: 0, r: .22, moveSpeed: 0, hurtT: 0, dead: false };
// 屬性換算到角色身上（T-018）：最大生命（體質）、背包排數（力量）。屬性改了就再叫一次；生命照比例
function applyAttrs() { const m = ST.maxHp(), r = P.mhp ? P.hp / P.mhp : 1; P.mhp = m; P.hp = Math.max(P.hp > 0 ? 1 : 0, Math.round(m * r)); setRows(ST.bagRows()); if (bagOpen()) renderBag(); }
applyAttrs();
// 經驗（T-023）：房主（單人就是自己）判定，同一層的玩家平分（含瀕死的，死亡觀戰的不算）；隊友自己做完的事（排除卡彈、保養）先告訴房主
function xpGive(key) {
  if (MP.client) { mpOut(['xpE', key]); return; }
  const rs = MP.started ? [...MP.R.values()].filter(R => R.f === F.id && !R.out) : [], meIn = !P.out, n = rs.length + (meIn ? 1 : 0);
  if (!n) return; const v = XV.share(key, n);
  if (meIn) xpGot(v); for (const R of rs) relay(['xp', v], R);
}
function xpGot(v) {
  if (XV.gain(v)) { log(`升級了！等級 ${XV.level()}，有 ${XV.points()} 點可以分配（右上角「角色」）。`, '#ffd76a'); play('equip', .7); }
  xpHud(); renderChar();
}
function xpHud() { const L = XV.level(), a = XV.need(L), b = XV.need(L + 1); $('xpb').style.width = Math.min(100, (XV.XP.xp - a) / (b - a) * 100) + '%'; $('mChr').classList.toggle('on', XV.points() > 0); }
xpHud();
P.mesh = makeHuman({ pants: 0x2a3348, shirt: 0x5a4632, skin: 0xe8c4a8, hair: 0xd8b060, longHair: true, gun: true, rig: true, female: true, pack: true, model: 'maggie' }); scene.add(P.mesh); setTimeout(setGunLook);
// 敵人：每個位置照地圖資料的 enemyId 生成（2026-12-10 起不再把街區的感染者換成其他種類測試）
const Z = [];
const r2 = v => Math.round(v * 100) / 100;
function muzzleAt(x, z) { muzzle.position.set(x, .8, z); muzzle.intensity = 26; }
function decalAt(k, x, z) { extraDecals.push({ k, x, y: z, s: Math.random() * 1e9 }); rebakeAround(x, z); }
initEnemies({ updateBody, get scene() { return ACT; }, get P() { return MP.cur || P; }, Z, get isClient() { return MP.client; }, asP, onHaz: (k, a) => { if (MP.host) relay(['hz', k, a]); else if (MP.client && k === 'trapRm') mpOut(['hz', k, a]); }, get cam() { return cam; }, makeHuman, animHuman, los, astar: (...a) => astar(...a), moveUnit: (u, x, z) => moveUnit(u, x, z), collide: u => collide(u), solidAt, opaqueAt, get SOLID() { return SOLID; }, get OPQ() { return OPQ; }, get PANES() { return PANES; }, get indoor() { return INDOOR; }, glassOn, paneBroken, doorWreck, doorLook, inb, I, get LIGHTS() { return LIGHTS; },
  hurt: (d, t) => { const r = curRemote(); if (r) { r.hp = Math.max(0, r.hp - d); relay(['hurt', d, t], r); return; } hurt(d, t); },
  log: (t, c) => { const r = curRemote(); if (r) relay(['log', t, c], r); else log(t, c); },
  play: (k, v, x, z, o) => { const r = curRemote(); if (x === undefined && r) { relay(['snd', k, v, null, null, o || 0], r); return; } if (x !== undefined) hear(x, z, o?.range || 18, k); if (ffMute && !RT.isBang(k)) return; const h = play(k, v, x, z, o); if (MP.host && x !== undefined && !(o && o.local)) relay(['snd', k, v, r2(x), r2(z), o || 0]); return h; },
  groan: (v, x, z) => { if (ffMute) { hear(x, z, 16, 'groan'); return; } groan(v, x, z); hear(x, z, 16, 'groan'); if (MP.host) relay(['gr', v, r2(x), r2(z)]); },
  tracer: (...a) => { tracer(...a); if (MP.host) relay(['tr', ...a.map(v => typeof v === 'number' ? r2(v) : v)]); },
  makeNoise: (...a) => makeNoise(...a), damage: (e, dm, dx, dz, head, o) => MP.client ? undefined : damage(e, dm, dx, dz, head, { ...o, env: 1 }),   // 火焰、手榴彈打到敵人：env＝不是玩家打的，倒下不給經驗（主人 2026-12-13 PR #31 審查後選定）
  visibleAt: (x, z) => window.__forceVis || visibleAt(x, z), seenAt: (x, z) => seenAt(x, z), pLit: () => { const u = curRemote() || P; return tileLit(u.x, u.z); }, flOn: () => { const r = curRemote(); return (r ? r.fl : flOn) && !dayLit(); },
  muzzle: (x, z) => { muzzleAt(x, z); if (MP.host) relay(['mz', r2(x), r2(z)]); }, firstSight: e => firstSight(e),
  get DOORS() { return DOORS; }, applyDoors, decal: (k, x, z) => { decalAt(k, x, z); if (MP.host) relay(['dc', k, r2(x), r2(z)]); },
  shake: v => { const r = curRemote(); if (r) relay(['shk', v], r); else camShake = Math.max(camShake, v); },
  aimTgt: () => { const r = curRemote(); if (r) return r.aimT > 0 && r.at ? Z.find(e => e.id === r.at) || null : null; return aim.on ? aim.tgt : null; },
  aimT: () => { const r = curRemote(); return r ? (r.aT || 0) : aim.t; } });
let camShake = 0;
// 舊版獎勵「已上膛的 Beretta 92F」拆成手槍＋9mm 子彈
const fixRewards = rs => (rs || []).flatMap(r => r.kind === 'beretta92f_loaded' ? [{ kind: 'pistol', quantity: 1 }, { kind: 'ammo9', quantity: r.reserveAmmo || 15 }] : r.kind ? [r] : []);
const floorNum = levelOf;
let SPOTS = [], STAIRS = [];
// 第一次進入某層：生出這層的敵人、調查點、樓梯；之後回來沿用（敵人死活、搜過的櫃子都會保留）
function floorState() {
  let st = FST[F.id]; if (st) return st;
  st = FST[F.id] = { act: new THREE.Group(), z: [], seen: null, fogC: null };
  const prevAct = ACT; ACT = st.act; const keep = Z.splice(0), pend = PEND[F.id]; delete PEND[F.id];   // pend：讀檔時這一層存起來的樣子（T-024 第三個 PR），第一次走進這層才建
  if (pend && !MP.client) restoreEnemies(pend.z);
  else F.objects.filter(o => o.kind === 'enemy').forEach(o => { if (MP.client) return; const e = spawnEnemy(o.enemyId || 'infected', o.x - .5, o.y - .5, o.state ? { state: o.state } : {}); if (o.name && o.name !== e.def.name) e.name = o.name;
    if (o.aggro) { e.state = 'chase'; e.tgt = [P.x, P.z]; e.alert = 1; } });
  st.z = Z.splice(0); Z.push(...keep); ACT = prevAct;
  st.spots = SPOTMARK.map(s => ({ ...s, x: s.cx - .5, y: s.cz - .5, done: false, name: s.o.name, text: s.o.interaction?.text || '', rewards: fixRewards(s.o.interaction?.rewards) }));
  st.gi = []; st.camps = [];
  st.stairs = F.objects.filter(o => o.kind === 'stairs').map(o => { const fl = (o.targetFloor && o.targetFloor !== F.id) || o.blockText; return { x: fl ? o.x - 1 + o.w / 2 : o.x - .5, z: fl ? o.y - 1 + o.h / 2 : o.y - .5, ax: o.arrivalX - .5, az: o.arrivalY - .5, v: o.variant, name: o.name, to: o.targetFloor, r: Math.max(o.w, o.h) * .6, block: o.blockText || '', oneWay: o.oneWayText || '', q: RECT.get(o) || null }; });
  for (const s of st.stairs) if (s.q) { const [a, b, c, d] = s.q, mx = (a + c) / 2, mz = (b + d) / 2, f = [[mx, d + .3], [mx, b - .3], [c + .3, mz], [a - .3, mz]].find(([x, z]) => roomy(x, z)); if (f) [s.x, s.z] = f; }   // 樓梯本身擋住，目標點放在樓梯口前面   // q：樓梯實際佔的範圍（室內），站到邊上就能上下樓
  // 街區可以走回旅館（T-030，主人 2026-12-14：出去後還能回來）：入口在旅館門口旁邊，回到 1 樓西側門裡面（離出口遠一點，才不會一進門又被送出來）
  if (F.id === 'district_street' && FLOORS.hotel_1f) { const sp = F.objects.find(o => o.kind === 'spawn'), ex = FLOORS.hotel_1f.objects.find(o => o.kind === 'exit');
    if (sp && ex) { const x = sp.x - 1.5, z = sp.y - .9; st.stairs.push({ x, z, ax: ex.x + 1.2, az: ex.y - .5, v: 'door', name: '進去：旅館', to: 'hotel_1f', r: .7, block: '', oneWay: '', text: '你推開玻璃門，回到旅館的大廳。' });
      const r = new THREE.Mesh(new THREE.RingGeometry(.45, .55, 32), new THREE.MeshBasicMaterial({ color: 0x78e696, transparent: true, opacity: .7 })); r.rotation.x = -Math.PI / 2; r.position.set(x, .03, z); st.act.add(r); } }
  if (pend) restoreFloor(st, pend);
  return st;
}
function useFloorState() { const st = floorState(); ACT = st.act; scene.add(ACT); Z.splice(0, Z.length, ...st.z); SPOTS = st.spots; STAIRS = st.stairs; SPAWN = F.objects.find(o => o.kind === 'spawn'); EXIT = F.objects.find(o => o.kind === 'exit'); return st; }
const RWID = { ammo9: 'ammo9', med: 'med' };
const RW = { cloth: '布料', med: '急救藥', chemicals: '化學品', bandage: '繃帶', fuel: '燃料', painkiller: '止痛藥', splint: '夾板', electronics: '電子零件', metal_parts: '金屬零件', gunpowder: '火藥', antibiotic: '抗生素', ammo9: '9mm 子彈' };
useFloorState();

/* =============== 碰撞 =============== */
// 牆與門照薄牆的形狀擋；室內家具照模型實際佔的範圍擋（world.js 的 FRN，主人 2026-12-17），不再用整格擋
function collide(u) {
  const solid = u.blk || solidAt;
  const x0 = Math.floor(u.x) - 1, z0 = Math.floor(u.z) - 1;
  for (let y = z0; y <= z0 + 2; y++) for (let x = x0; x <= x0 + 2; x++) {
    const ws = inb(x, y) && wallShape(I(x, y));
    if (solid(x, y) && (!FRN || ws || !inb(x, y) || F.tiles[I(x, y)] === 'void')) for (const [x0, z0, x1, z1] of ws || [[x, y, x + 1, y + 1]]) {
      const nx = clamp(u.x, x0, x1), nz = clamp(u.z, z0, z1), dx = u.x - nx, dz = u.z - nz, d = Math.hypot(dx, dz);
      if (d < u.r) { if (d > 1e-5) { u.x = nx + dx / d * u.r; u.z = nz + dz / d * u.r; } else { const ox = u.x - (x0 + x1) / 2, oz = u.z - (z0 + z1) / 2; if (x1 - x0 < z1 - z0) u.x += ox >= 0 ? .02 : -.02; else u.z += oz >= 0 ? .02 : -.02; } }
    }
    if (FRN && !u.blk && inb(x, y) && FRN[I(x, y)]) for (const q of FRN[I(x, y)]) {
      const nx = clamp(u.x, q[0], q[2]), nz = clamp(u.z, q[1], q[3]), dx = u.x - nx, dz = u.z - nz, d = Math.hypot(dx, dz), r = Math.min(u.r, .2); if (d >= r) continue;   // 家具之間的走道窄，大隻的也只用 0.2
      if (d > 1e-5) { u.x = nx + dx / d * r; u.z = nz + dz / d * r; continue; }
      let b = null; for (const [ex, ez, dd] of [[q[0] - r, u.z, u.x - q[0]], [q[2] + r, u.z, q[2] - u.x], [u.x, q[1] - r, u.z - q[1]], [u.x, q[3] + r, q[3] - u.z]]) if ((!b || dd < b[2]) && roomy(ex, ez, r, q)) b = [ex, ez, dd];   // 人在家具裡面（讀舊存檔、換樓層）：從最近、站得住的那一邊出來
      if (b) { u.x = b[0]; u.z = b[1]; }
    }
  }
}
// 這一點站得住嗎：離牆、家具都有 r；skip：這一件不算
function roomy(x, z, r = .2, skip = null) {
  for (let y = Math.floor(z - r); y <= Math.floor(z + r); y++) for (let k = Math.floor(x - r); k <= Math.floor(x + r); k++) {
    if (!inb(k, y)) return false; const i = I(k, y), ws = wallShape(i), hit = q => q !== skip && Math.hypot(x - clamp(x, q[0], q[2]), z - clamp(z, q[1], q[3])) < r - .004;
    if (F.tiles[i] === 'void' || (solidAt(k, y) && ws && ws.some(hit)) || (FRN ? (FRN[i] || []).some(hit) : solidAt(k, y) && !ws)) return false; }
  return true;
}
function moveUnit(u, dx, dz) { const steps = Math.ceil(Math.hypot(dx, dz) / .1) || 1; for (let i = 0; i < steps; i++) { u.x += dx / steps; u.z += dz / steps; collide(u); } }

/* =============== 視野與迷霧 =============== */
const FV = 4; let FW, FHh, vis, seen, fogT, fogC, fogD, fogTex = null;
// 迷霧陣列跟著樓層大小重配；每層「看過的地方」分開記
function allocFog(st) {
  FW = W * FV; FHh = H * FV; const n = FW * FHh;
  st.seen ||= new Uint8Array(n); st.fogC ||= new Float32Array(n * 2);
  vis = new Uint8Array(n); seen = st.seen; fogT = new Uint8Array(n * 2); fogC = st.fogC; fogD = new Uint8Array(n * 2);
  if (fogTex) fogTex.dispose();
  fogTex = new THREE.DataTexture(fogD, FW, FHh, THREE.RGFormat, THREE.UnsignedByteType); fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter; fogTex.needsUpdate = true;
  post.uniforms.tFog.value = fogTex; post.uniforms.uMap.value.set(W, H);
}
allocFog(FST[F.id]);
const markCell = (x, z) => { for (let j = 0; j < FV; j++) for (let i = 0; i < FV; i++) vis[(z * FV + j) * FW + x * FV + i] = 1; };
function vision() {
  vis.fill(0); for (const b of BLD) b.vis = 0;
  const fa = Math.atan2(P.fz, P.fx);
  const ray = (ang, R) => {
    const cx = Math.cos(ang), cz = Math.sin(ang);
    for (let t = 0; t < R; t += .12) { const x = P.x + cx * t, z = P.z + cz * t; if (!inb(x | 0, z | 0)) return; if (INDOOR && wallShape(I(x | 0, z | 0)) && opaqueP(x, z)) return;   // 薄牆：只算自己這一面，另一面不算看到
      const fx = Math.floor(x * FV), fz = Math.floor(z * FV); vis[fz * FW + fx] = 1;
      const gx = Math.floor(x), gz = Math.floor(z); if (opaqueAt(gx, gz) && t > .25 && opaqueP(x, z)) { if (!wallShape(I(gx, gz))) markCell(gx, gz); const c = COMP[I(gx, gz)]; if (c >= 0) BLD[c].vis = 1; return; } }
  };
  const cone = SN.VIEW.cone, R = SN.VIEW.far;   // 前方 120°、最遠 15 公尺；身邊 1 公尺一圈（T-021，主人 2026-12-13）
  for (let i = 0; i <= 700; i++) ray(fa - cone + 2 * cone * i / 700, R);
  for (let i = 0; i < 200; i++) ray(i / 200 * 6.283, SN.VIEW.near);
  for (const b of BLD) { if (b.vis) b.seen = 1; }
  for (let i = 0; i < FW * FHh; i++) { if (vis[i]) seen[i] = 1; const v = vis[i] ? 255 : seen[i] ? 92 : 0; fogT[i * 2] = v; fogT[i * 2 + 1] = v; }
  // 街上：看到一面牆就顯示整棟的外觀。室內不行：整層樓的牆是連在一起的，會把沒進去過的房間格局全畫出來（主人 2026-12-17）
  if (!INDOOR) for (const b of BLD) { const v = b.vis ? 255 : b.seen ? 105 : 0; if (!v) continue; for (const j of b.walls.concat(b.ins)) { const x = j % W, y = (j / W) | 0; for (let q = 0; q < FV; q++) for (let p = 0; p < FV; p++) { const k = ((y * FV + q) * FW + x * FV + p) * 2 + 1; if (fogT[k] < v) fogT[k] = v; } } }
}
function fogStep(dt) { const k = Math.min(1, dt * 7); for (let i = 0; i < fogC.length; i++) { fogC[i] += (fogT[i] - fogC[i]) * k; fogD[i] = fogC[i]; } fogTex.needsUpdate = true; }
const seenAt = (x, z) => seen[Math.floor(z * FV) * FW + Math.floor(x * FV)] === 1;
const visibleAt = (x, z) => { const fx = Math.floor(x * FV), fz = Math.floor(z * FV); return fx >= 0 && fz >= 0 && fx < FW && fz < FHh && vis[fz * FW + fx] === 1; };

/* =============== 聲音：舊版音效檔 =============== */
function audio() { initAudio(); if (rainOn) rainLoop(true, INDOOR); }
const SNDMAP = { hit: 'flesh', step: 'step', click: 'click' };
function snd(kind, vol = 1, x, z) { if (kind === 'groan') return groan(vol, x, z); play(SNDMAP[kind] || kind, vol, x, z); }
const rainSound = on => rainLoop(on, INDOOR);
// 翻找的聲音照搜的是什麼東西（文字版的音效，tools/sfx/list.cjs）
const SRCH_SND = { luggage: 'search_bag', body: 'search_bag', corpse: 'search_bag', wardrobe: 'search_cloth', bed: 'search_cloth', desk: 'search_paper', document: 'search_paper', fridge: 'search_bottle', counter: 'search_bottle' };
const srchSnd = o => /紙箱/.test((o?.name || '') + (o?.interaction?.text || '')) ? 'search_box' : /印表機|登記簿|公佈欄/.test(o?.name || '') ? 'search_paper' : /置物櫃|檔案櫃|烘衣機/.test(o?.name || '') ? 'search_metal' : SRCH_SND[o?.kind] || 'rummage';
// 腳步聲照踩在什麼上面：碎玻璃、磁磚水泥、泥土草地、地毯木板（原本的）
const HARD = new Set(['tile', 'road', 'lot', 'walk', 'alley']);
function stepSnd() {
  if (extraDecals.some(d => d.k === 'glass' && Math.hypot(d.x - P.x, d.y - P.z) < .6)) return 'glassstep';
  const x = Math.floor(P.x), z = Math.floor(P.z), t = inb(x, z) ? F.tiles[I(x, z)] : ''; return HARD.has(t) ? 'step_hard' : t === 'grass' ? 'step_dirt' : 'step';
}
// 下雨時偶爾遠遠打雷（現實時間每 70～160 秒一次）；室內比較小聲，只是氣氛，不影響敵人
let thunderT = 40;
function thunderTick(dt) { if (!rainOn || (thunderT -= dt) > 0) return; thunderT = 70 + Math.random() * 90; play('thunder', INDOOR ? .12 : .3); }
// 感染時偶爾咳嗽（現實時間）：越嚴重越常咳；只是聲音，不會引來敵人。白天的街區遠處有烏鴉叫
let coughT = 20;
function bodyTick(dt) { if (P.infect > 0 && !P.dead && (coughT -= dt) <= 0) { coughT = (P.infect >= 50 ? 20 : 45) * (1 + Math.random()); play('cough', .5); } crow(hasSnd('crow') && dayLit()); }

/* =============== 訊息與介面 =============== */
const msgs = [];
function log(t, c = '#e6e0d4') { msgs.push({ t, c, at: performance.now() }); if (msgs.length > 3) msgs.shift(); renderMsg(); }
function renderMsg() { const now = performance.now(); $('msg').innerHTML = msgs.map(m => `<div style="color:${m.c};opacity:${clamp(1 - (now - m.at - 4000) / 1500, 0, 1)}">${m.t}</div>`).join(''); }
const esc = s => s.replace(/[<>&]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[m]));
let paused = false, bagUp = false;   // 背包打開時 paused（角色停下、不能操作），但時間照樣流逝（2026-12-10 主人定案）
function card(title, body, btn = '繼續') { paused = true; listUp = false; return new Promise(r => { $('ch').textContent = title; $('cb').innerHTML = body.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join(''); $('cx').textContent = btn; $('card').hidden = false; $('cx').onclick = () => { $('card').hidden = true; paused = false; last = performance.now(); r(); }; }); }
// 左上角的頭像：自己選的頭像（第二頁，T-015），沒有就用預設的
function faceSync() { $('face').src = AV.mine || window.__FACE; $('face').classList.toggle('pic', !!AV.mine); }
faceSync();

/* =============== 噪音 =============== */
const noiseRings = [];
function makeNoise(x, z, r, src) {
  if (MP.client) { if (!src) mpOut(['noise', r2(x), r2(z), r]); if (r > 3) noiseRings.push({ x, z, r, t: 0 }); return; }
  for (const e of Z) { if (e.dead || e === src) continue; hearNoise(e, x, z, r); }
  if (r > 3) noiseRings.push({ x, z, r, t: 0 });
}

const SOLIDAT = solidAt;
/* =============== 尋路（A*，8 方向，不切牆角） =============== */
function astar(sx, sz, tx, tz, solidAt = SOLIDAT) {
  const near = (fx, fz) => { let x = fx | 0, z = fz | 0; if (!inb(x, z) || !solidAt(x, z)) return [x, z]; let bd = 9; const r = [x, z]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (!inb(nx, nz) || solidAt(nx, nz)) continue; const d = Math.hypot(nx + .5 - fx, nz + .5 - fz); if (d < bd) { bd = d; r[0] = nx; r[1] = nz; } } return r; };
  [sx, sz] = near(sx, sz); [tx, tz] = near(tx, tz); if (!inb(tx, tz) || solidAt(tx, tz)) return null;
  const N = W * H, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), open = [], closed = new Uint8Array(N);
  const s = I(sx, sz), t = I(tx, tz); g[s] = 0; open.push([Math.hypot(tx - sx, tz - sz), s]); let it = 0;
  while (open.length && it++ < 3000) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i; const [, c] = open.splice(bi, 1)[0];
    if (c === t) break; if (closed[c]) continue; closed[c] = 1; const cx = c % W, cz = (c / W) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const nx = cx + dx, nz = cz + dz; if (solidAt(nx, nz)) continue; if (dx && dz && (solidAt(cx + dx, cz) || solidAt(cx, cz + dz))) continue;
      const n = I(nx, nz), ng = g[c] + (dx && dz ? 1.414 : 1); if (ng < g[n]) { g[n] = ng; from[n] = c; open.push([ng + Math.hypot(tx - nx, tz - nz), n]); } }
  }
  if (from[t] < 0) return null; const p = []; let c = t; while (c !== s && c >= 0) { p.unshift([c % W + .5, ((c / W) | 0) + .5]); c = from[c]; } return p;
}

/* =============== 射擊 =============== */
const aim = { on: false, t: 0, dx: 1, dz: 0, rx: 1, rz: 0, tgt: null, shotTgt: null, prev: null };   // prev：上次放開瞄準時鎖定的目標（重新瞄準時換了目標，進度退一半）
// 換鎖定目標：換成別的目標瞄準進度退一半；重新按下瞄準、還是同一個目標就接著合（T-019）
function retarget(t) { if (t === aim.tgt) return; const was = aim.tgt || aim.prev; if (was && t && t !== was && aim.t > 0) aim.t *= .5; aim.tgt = t; if (t) aim.prev = null; }
const aimOff = () => { aim.on = false; if (aim.tgt) aim.prev = aim.tgt; aim.tgt = null; };   // 放開瞄準：進度不歸零，沒在瞄準時慢慢退回 0（AIM.drop）
const fx3 = [];   // 彈道線、血花
const lineMat = new THREE.LineBasicMaterial({ color: 0xffd890, transparent: true });
function tracer(ax, az, bx, bz, col = 0xffd890) {   // 彈道：一片細長的光條（1 像素的線在手機上看不清楚子彈往哪裡散）
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, nx = -dz / l * .03, nz = dx / l * .03, y = .7;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz, bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz], 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); scene.add(m); fx3.push({ o: m, t: 0, d: .22 }); }
function raycast(ax, az, dx, dz, R, ignore) {
  for (let t = .3; t < R; t += .05) { const x = ax + dx * t, z = az + dz * t; if (opaqueP(x, z)) return { x, z, t, wall: true };
    for (const e of Z.concat([P])) { if (e.dead || e.inv || (ignore && (ignore.has ? ignore.has(e) : e === ignore))) continue; if (Math.hypot(e.x - x, e.z - z) < e.r + (e === P ? .03 : 0)) return { x, z, t, unit: e }; } }
  return { x: ax + dx * R, z: az + dz * R, t: R };
}
const W0 = () => INV.hand === 'gun' && INV.firearm ? WPN[INV.firearm] : null;   // 手上拿的是槍才有；拿近戰武器或空手時是 null
const MW = () => MELEE[INV.melee] || MELEE.fists;
function pickTarget() {
  if (INV.hand === 'melee') return null;   // 近戰不鎖定（T-027 主人選不吸附）：照搖桿方向揮，畫出來的扇形＝打得到的範圍
  const R = W0() ? W0().range * 1.4 : MW().reach * 2.6, ra = Math.atan2(aim.rz, aim.rx); let best = null, bs = 1e9;
  for (const e of Z) {
    if (e.dead || !visibleAt(e.x, e.z)) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > R || d < .05) continue;
    let da = Math.abs(Math.atan2(dz, dx) - ra); if (da > Math.PI) da = 2 * Math.PI - da;
    const cone = (e === aim.tgt ? .6 : .4) + Math.min(.4, .6 / d);   // 已鎖定的目標比較黏；近的目標角度放寬
    if (da > cone || !los(P.x, P.z, e.x, e.z)) continue;
    const sc = da + d * .03; if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
// 瞄準進度 aim.t（秒）和瞄準線寬度是同一件事：0＝腰射寬度、aimT＝最細（合完）、負的＝比腰射還寬，最低 aimLo＝最寬（腰射＋AIM.move）。寬度和 aim.t 成正比，所以縮、張都是勻速
// 改裝（T-020 第二個 PR）：雷射讓腰射寬度與移動時多張開的部分變窄（PART 的 hip），最細的寬度不變；這裡的 w 都是手上那把槍
// 縮的速度（每秒縮多少角度）跟沒裝一樣（主人 2026-12-13 選，PR #27 審查發現）：雷射只是讓起點比較窄，所以從腰射合到最細比較快（aimFull 比 aimT 短），移動後、後座回穩也不會變慢
const hipK = () => { let k = 1; for (const p of Object.values(modsOf(INV.firearm))) k *= PART[p]?.hip || 1; return k; };
const hipW = w => w.spread[0] * hipK();   // 腰射寬度（半角）
const aimSlope = w => (w.spread[0] - w.spread[1]) / ST.aimT(w);   // 每秒縮多少半角（弧度），不受改裝影響
const aimFull = w => hipK() === 1 ? ST.aimT(w) : (hipW(w) - w.spread[1]) / aimSlope(w);   // 從腰射合到最細要幾秒（沒改裝就是 aimT）
const aimLo = w => -AIM.move * hipK() / aimSlope(w);
const spread = () => { const w = W0(); return ((P.hurtLimb === 'arm' ? .06 : 0) + (P.dazeT > 0 ? .1 : 0) + hipW(w) - aimSlope(w) * clamp(aim.t, aimLo(w), aimFull(w))) * FT.spreadK(); };   // 疲勞：越累瞄準線越寬（T-024）
const magOf = () => INV.mags[INV.firearm] || 0;
function fire() {
  if (P.dead) return;   // 瀕死（T-022）：不能開槍、不能揮
  if (INV.hand === 'melee') return meleeAim();   // 拿近戰武器：右搖桿放開＝朝瞄準方向揮
  const w = W0(); if (!w) { log('你手上沒有槍。', '#9a9286'); return; } if (P.cyc > 0 || P.swapT > 0 || P.healT > 0 || P.burst > 0 || P.downT > 0) return;
  if (P.fixT > 0) return;
  const jm = INV.jam[INV.firearm]; if (jm) { play('dryfire', .8); log(jm.known ? `槍卡住了（${JM.MALF[jm.k].name}），按「排除」。` : '槍卡住了，按「檢查」看是哪裡卡住。', '#e0a46a'); return; }
  if (P.relT > 0) { if (w.reload === 'single' && magOf() > 0) { P.relT = 0; } else return; }
  if (magOf() <= 0) { log(invCount(w.ammo) ? '沒子彈了，先裝填。' : '沒子彈了，背包裡也沒有這種彈藥。', '#e0a46a'); play('dryfire', .8); return; }
  stopRev(); P.burst = w.mode === 'burst' ? w.burst : 1; P.burstT = 0; aim.shotTgt = aim.tgt;
}
// 打破東西（主人 2026-12-16：門和窗戶玻璃都要能破壞）：子彈穿過玻璃就碎、繼續往前飛；木門吃傷害。隊友只送出去，房主結算
function hitObj(o, dm) { const i = PANES.indexOf(o), a = i >= 0 ? ['p', i] : ['d', DOORS.indexOf(o)]; if (MP.client) { mpOut(['brk', ...a, Math.round(dm)]); if (a[0] === 'd' && doorTough(o)) toughHit(o); } else hitThing(...a, dm); }
const shutDoorAt = (x, z) => DOORS.find(d => !d.open && d.x === Math.floor(x) && d.y === Math.floor(z));
const doorK = m => m === MELEE.fireaxe ? 1.6 : m === MELEE.crowbar ? 1.2 : m.cls === 'unarmed' ? .5 : .35;   // 近戰砸木門的倍率：斧頭、鐵撬快，拳頭、小刀慢
function shoot() {
  if (P.srch) P.srch = null; stopRev();
  const w = W0(); if (!w || magOf() <= 0 || INV.jam[INV.firearm]) { P.burst = 0; play('dryfire', .7); return; }
  const gid = INV.firearm, cond = condOf(gid), mf = JM.roll(w, cond[0], INV.heat[gid] || 0);   // 卡彈（T-020）：狀態越差、越燙越容易卡；主人選照塔克夫用機率
  aim.malf = mf;   // 測試會讀
  if (mf === 'misfire') { P.burst = 0; play('dryfire', .9); P.cyc = .25;
    if (w.revolver) { INV.mags[gid]--; log('喀——這發沒有擊發。再扣一次扳機，彈巢會轉到下一發。', '#e0a46a'); }
    else { setJam(gid, 'misfire'); }
    return; }
  INV.mags[gid]--; P.burst--; cond[0] = Math.max(0, cond[0] - JM.wearOf(w)); INV.heat[gid] = Math.min(1, (INV.heat[gid] || 0) + JM.heatOf(w));   // 每開一發照後座能量磨損、變燙
  const st = aim.shotTgt; if (st && !st.dead && los(P.x, P.z, st.x, st.z)) { const dx = st.x - P.x, dz = st.z - P.z, l = Math.hypot(dx, dz) || 1; aim.dx = dx / l; aim.dz = dz / l; }
  const tk = clamp(aim.t / aimFull(w), 0, 1);   // 開槍當下瞄準線合起的比例（1＝合完，這一槍打中會爆頭）
  aim.off = (Math.random() * 2 - 1) * spread();   // 這一槍偏離瞄準方向的角度（測試會讀）
  const a0 = Math.atan2(aim.dz, aim.dx) + aim.off;   // 子彈在兩條瞄準線之間平均分布
  play(w.fire, 1, undefined, undefined, { jit: .05 }); { let o = .5; while (o > 0 && !los(P.x, P.z, P.x + Math.cos(a0) * (o + .1), P.z + Math.sin(a0) * (o + .1))) o -= .1; muzzle.position.set(P.x + Math.cos(a0) * o, .8, P.z + Math.sin(a0) * o); } muzzle.intensity = 34;   // 貼牆開槍時火光不跑到牆後面
  if (w.shell) play(w.shell, .5, undefined, undefined, { delay: .25 + Math.random() * .2 });
  const hits = new Map(), trs = [], objs = new Map();
  for (let k = 0; k < w.pel; k++) {
    const a = a0 + (w.pel > 1 ? (Math.random() - .5) * 2 * w.pelSpread : 0), dx = Math.cos(a), dz = Math.sin(a);
    let ign = new Set([P]), pen = w.pen || 1, endx = 0, endz = 0, sx = P.x, sz = P.z;
    while (pen-- > 0) { const h = raycast(sx, sz, dx, dz, w.range * 1.3, ign); endx = h.x; endz = h.z; if (!h.unit) break; const far = Math.hypot(h.x - P.x, h.z - P.z) > w.range ? .55 : 1; hits.set(h.unit, (hits.get(h.unit) || 0) + rint(...w.dmg) * far); ign.add(h.unit); sx = h.x; sz = h.z; }
    for (const g of glassOn(P.x, P.z, endx, endz)) objs.set(g, 99); { const d = shutDoorAt(endx + dx * .03, endz + dz * .03); if (d && d.o.variant !== 'auto') objs.set(d, (objs.get(d) || 0) + rint(...w.dmg) * (w.pel > 1 ? .65 : .5)); }
    tracer(P.x + dx * .4, P.z + dz * .4, endx, endz); trs.push([r2(P.x + dx * .4), r2(P.z + dz * .4), r2(endx), r2(endz)]);
  }
  for (const [o, dm] of objs) hitObj(o, dm);
  myShot(w.fire, trs, [r2(P.x + Math.cos(a0) * .5), r2(P.z + Math.sin(a0) * .5)]);
  for (const [u, dm0] of hits) { const head = w.pel === 1 && tk >= 1 && u === st,   // 爆頭不擲骰：瞄準線合完（準心出現）那一槍打中鎖定的目標才算；沒合完只會打到身體或打空
    dm = Math.round(dm0 * (head ? 2 : 1)); const dx = u.x - P.x, dz = u.z - P.z, l = Math.hypot(dx, dz) || 1; damage(u, dm, dx / l, dz / l, head); log(head ? `爆頭。${u.name}${u.dead ? '直接倒下' : '晃了一下'}。（-${dm}）` : `命中${u.name}。（-${dm}）`, '#ffd0a0'); }
  makeNoise(P.x, P.z, w.noise); { const r = ST.recoil(w), w0 = spread(); aim.t = Math.max(aimLo(w), Math.min(aim.t, aimFull(w)) - r.kick / aimSlope(w)); camShake = Math.max(camShake, r.shake); aim.rec = { ...r, w0, w1: spread() }; }   // 後座力（T-019）：照後座能量與力量擴張一段（最多到最寬）、鏡頭震動
  if (mf) { setJam(gid, mf); P.burst = 0; return; }   // 這發打出去了，但下一發卡住（退殼不良、供彈不良、卡殼）
  if (P.burst <= 0) { P.cyc = ST.cycleT(w); if (w.cyc) play(w.cyc, .8, undefined, undefined, { delay: (w.cycDelay || 0) * P.cyc / w.cycle }); }   // 手動上膛的拉栓、泵動吃敏捷
  else P.burstT = w.bi;
}
function damage(e, dm, dx, dz, head, o) {
  if (MP.client) {   // 隊友：只做打中的手感（聲音、血），傷害交給房主結算
    play(head ? 'headshot' : 'flesh', head ? .95 : .85, e.x, e.z); if (Math.random() < .6) decalAt('blood', e.x + dx * .3, e.z + dz * .3);
    mpOut(['dmg', e.id, dm, r2(dx), r2(dz), head ? 1 : 0, o?.stag || 0, o?.push || 0]); return;
  }
  if (e.armor > 0 && dm > 0) { dm = Math.round(dm * .7); e.armor--; play('bite', .8, e.x, e.z); if (visibleAt(e.x, e.z)) log(`硬化組織擋掉了部分傷害。（還剩 ${e.armor} 層）`, '#c0b0a0'); }
  e.hp -= dm; e.stag = o?.stag || .45; moveUnit(e, dx * (.25 + (o?.push || 0)), dz * (.25 + (o?.push || 0))); play(head ? 'headshot' : 'flesh', head ? .95 : .85, e.x, e.z);
  if (Math.random() < .6) { extraDecals.push({ k: 'blood', x: e.x + dx * .3, y: e.z + dz * .3, s: Math.random() * 1e9 }); rebakeAround(e.x, e.z); }
  if (e.hp <= 0 && !e.dead) { e.dead = true; e.deadT = 0; e.moveSpeed = 0; e.aimT = e.lockT = e.windup = e.shotQ = 0; if (visibleAt(e.x, e.z)) log(`${e.name}倒下了。`, '#c0b0a0'); if (!o?.env) xpGive('kill:' + e.type); } else if (!e.dead && e.state !== 'chase') provoke(e);
}
const G_shake = v => { camShake = Math.max(camShake, v); };
// 近戰也用瞄準：先轉向瞄準方向（搖桿、滑鼠指的方向；近戰不鎖定），再揮
function meleeAim() { if (aim.on) { P.fx = aim.dx; P.fz = aim.dz; } punch(); }
// 切換鈕：槍和近戰之間換手；被抱住時變成掙扎
function swapHand(to) {
  if (P.dead || P.grabT > 0 || P.freeT > 0) return;   // 被抱住時切換鈕不做事；剛掙脫的 0.6 秒內也不換（狂按時不會掙脫了又順手換了武器，主人 2026-12-12）
  const next = to || (INV.hand === 'gun' ? 'melee' : 'gun'); if (next === INV.hand) return;
  if (next === 'gun' && !INV.firearm) return log('你沒有槍。', '#9a9286');
  if (P.healT > 0 || P.downT > 0) return;
  INV.hand = next; P.relT = 0; P.fixT = 0; P.burst = 0; P.cyc = 0; aim.t = 0; P.swapT = ST.swapGunT(.5, WPN[INV.firearm]) * FT.slowK();   // 槍械切換吃敏捷
  play('equip', .7); setGunLook();
  log(next === 'gun' ? `你拿起${ITEMS[INV.firearm].name}。` : `你改用${ITEMS[INV.melee]?.name || '拳頭'}。`);
}
function unequip(k) { if (k === 'gun') { INV.firearm = null; INV.hand = 'melee'; } else INV.melee = 'fists'; P.swapT = .3; setGunLook(); }
function punch() {
  if (P.dead) return;
  if (P.grabT > 0) return struggle();   // 被抱住時：近戰（電腦的左鍵、空白鍵）也是掙扎
  if (P.downT > 0) return;
  if (P.srch) P.srch = null; stopRev(); const m = MELEE[INV.melee]; if (!m || P.punchCd > 0 || P.st < m.st || P.healT > 0 || P.swapT > 0) return; P.punchCd = ST.meleeCd(m); P.punchT = .3; P.st -= m.st; tiredMsg(FT.swing()); needMsg([FD.swing()]);
  // 範圍攻擊（T-027）：扇形裡的敵人全部打到，由近到遠傷害依序減少；牆後的打不到
  const hits = meleeTargets(m, P.x, P.z, P.fx, P.fz, Z, e => los(P.x, P.z, e.x, e.z) && !glassOn(P.x, P.z, e.x, e.z).size); aim.mhit = hits.map(([e, k]) => [e.id, k]);   // 測試會讀
  play(hits.length ? m.snd : 'whoosh', hits.length ? 1 : .6);
  const base = rint(...m.dmg) * ST.meleeDmg(m) * FD.meleeK(), kb = ST.meleePush(m) * FD.meleeK();   // 餓壞了：近戰傷害、打退 −10%（T-031）
  for (const [e, k] of hits) { const dm = Math.round(base * k); damage(e, dm, P.fx, P.fz, false, { stag: m.stag * kb * k, push: .4 * kb * k }); log(`${m.verb}${e.name}身上。（-${dm}）`, '#ffd0a0'); }
  if (!hits.length) for (let t = .2; t <= m.reach + .15; t += .05) {   // 沒打到人：砸前面的窗戶或關著的門
    const x = P.x + P.fx * t, z = P.z + P.fz * t, d = shutDoorAt(x, z), p = !d && PANES.find(p => p.x === Math.floor(x) && p.y === Math.floor(z)); if (d || p) { if (d || !p.broken) hitObj(d || p, d && d.o.variant !== 'auto' ? base * doorK(m) : 99); break; } if (solidAt(Math.floor(x), Math.floor(z)) && opaqueP(x, z)) break; }
  makeNoise(P.x, P.z, 3.5);
}
// 掙扎（主人 2026-12-12）：被抱住時左右甩動左搖桿（電腦：A、D 或左右方向鍵輪流按，或空白鍵），每甩一次掙脫一點；跟切換鈕分開
function struggle() {
  if (P.grabT <= 0 || P.punchCd > 0) return; P.punchCd = .18; P.grabT -= ST.escape(.6);   // 掙脫吃敏捷
  play('fist', .8); G_shake(.08);
  if (P.grabT <= 0) { P.freeT = .6; const g = P.grabBy; P.grabT = 0; P.grabBy = null; if (g && !g.dead) { if (MP.client) mpOut(['free', g.id, r2((g.x - P.x) * .6), r2((g.z - P.z) * .6)]); else { g.stag = .9; moveUnit(g, (g.x - P.x) * .6, (g.z - P.z) * .6); } } log('你用力把它推開！', '#9fc79a'); } else log('你拚命掙扎……');
}
// 槍械狀態與卡彈（T-020）：狀態 [目前, 最大]；卡住時裝填鈕變成「檢查」→「排除」；檢查、排除、保養的時間吃智力
const condOf = id => INV.cond[id] || (INV.cond[id] = [100, 100]);
// 槍掉到地上、撿起來時跟著槍走的狀態：[目前, 最大, 卡住的種類（沒有就 0）, 檢查過了沒, 改裝 { 欄位: 零件 }（有改裝才有這一格）]
const gunSt = id => { if (!WPN[id]) return 0; const c = condOf(id), j = INV.jam[id], m = modsOf(id), a = [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100, j ? j.k : 0, j?.known ? 1 : 0]; if (Object.keys(m).length) a.push({ ...m }); return a; };
function setGunSt(id, st) { if (!WPN[id]) return; const a = Array.isArray(st) ? st : [100, 100]; INV.cond[id] = [+a[0] || 0, +a[1] || 0]; INV.heat[id] = 0; if (a[2] && JM.MALF[a[2]]) INV.jam[id] = { k: a[2], known: !!a[3] }; else delete INV.jam[id];
  const m = {}; if (a[4] && typeof a[4] === 'object') for (const [sl, k] of Object.entries(a[4])) if (fits(k, id) && PART[k].slot === sl) m[sl] = k;   // 連線傳來的改裝也檢查一次：欄位、零件對得上才收
  if (Object.keys(m).length) INV.mods[id] = m; else delete INV.mods[id]; }
function forgetGun(id) { delete INV.mags[id]; delete INV.cond[id]; delete INV.heat[id]; delete INV.jam[id]; delete INV.mods[id]; }
function setJam(id, k) {
  const known = JM.knowsAtOnce(); INV.jam[id] = { k, known }; P.burst = 0; P.relT = 0;
  log(known ? `槍卡住了：${JM.MALF[k].name}。按「排除」。` : '槍卡住了！按「檢查」看是哪裡卡住。', '#e06a5a');
}
function fixJam() {
  const id = INV.firearm, j = INV.jam[id]; if (!j || P.fixT > 0 || P.swapT > 0 || P.healT > 0 || P.downT > 0) return;
  P.relT = 0; P.burst = 0; P.fixK = j.known ? 'clear' : 'inspect'; P.fixT = P.fixMax = (j.known ? JM.clearT(j.k) : JM.inspectT()) * FT.slowK();
  play(j.known && JM.MALF[j.k].major && WPN[id].rl ? WPN[id].rl : 'click', .7);
  log(j.known ? (JM.MALF[j.k].major ? '你拔掉彈匣，清空槍膛……' : '你用力拉了一下槍機……') : '你低頭檢查槍膛……');
}
function fixDone() {
  const id = INV.firearm, j = INV.jam[id]; P.fixT = 0; if (!j) return;
  if (P.fixK === 'inspect') { j.known = true; log(`${JM.MALF[j.k].name}：${JM.MALF[j.k].tip}`, '#e0a46a'); return; }
  const m = JM.MALF[j.k]; if (m.lose && INV.mags[id] > 0) INV.mags[id]--;   // 不擊發退掉那發、雙進彈清膛掉一發
  delete INV.jam[id]; const w = WPN[id]; if (w.cyc) play(w.cyc, .7); else play('equip', .6);
  log(m.lose ? `排除了。退掉一發子彈。（槍內 ${INV.mags[id] || 0} 發）` : '排除了，槍可以用了。', '#9fc79a'); xpGive('jam');
}
// 保養：在背包點槍按「保養」，用掉一份槍械保養組，停下來花時間（不能移動），狀態恢復到最大，最大狀態降一點（智力越高降得越少）
function serviceGun(id) {
  if (!WPN[id] || !invCount(id) || !invCount('gunkit') || P.healT > 0 || P.downT > 0) return;
  const c = condOf(id); if (c[0] >= c[1] - .5 && !INV.jam[id]) return log('這把槍的狀態已經是最好的了。', '#e0a46a');
  const t = +(JM.serviceT() * FT.workK()).toFixed(1); closeBag(); P.healT = t; P.healMax = t; P.healId = 'gunkit'; P.svcGun = id; P.fixT = 0; P.relT = 0; play('rummage', .7);
  log(`你停下來拆開${ITEMS[id].name}保養……（${t} 秒，不能移動）`);
}
// 改裝（T-020 第二個 PR）：改裝頁按「裝上／拆下」，關上背包、停下來花時間（不能移動，受傷會中斷、零件不會不見），時間吃智力
const modT = (k, on) => +((on ? PART[k].t : PART[k].off) * ST.quick('int')).toFixed(1);
function modJob(id, slot, part) {
  if (!WPN[id]?.slots?.includes(slot) || !invCount(id) || P.healT > 0 || P.downT > 0) return;
  const cur = partIn(id, slot);
  if (part) { if (cur || !fits(part, id) || !invCount(part)) return; }
  else { if (!cur) return; if (!roomFor(cur)) return log(`背包滿了，拆下來的${ITEMS[cur].name}放不下。`, '#e0a46a'); }
  const t = modT(part || cur, !!part); closeBag(); P.healT = t; P.healMax = t; P.healId = 'mod'; P.modJob = { id, slot, part }; P.fixT = 0; P.relT = 0; play('click', .7);
  log(part ? `你停下來把${ITEMS[part].name}裝到${ITEMS[id].name}上……（${t} 秒，不能移動）` : `你停下來把${ITEMS[cur].name}從${ITEMS[id].name}上拆下來……（${t} 秒，不能移動）`);
}
function modDone() {
  const { id, slot, part } = P.modJob || {}; P.modJob = null; if (!id) return;
  if (!invCount(id)) return log('那把槍已經不在背包裡，改裝中斷了。', '#e0a46a');
  if (part) { if (partIn(id, slot) || !invTake(part, 1)) return log(`背包裡已經沒有${ITEMS[part].name}了，改裝中斷了。`, '#e0a46a');
    INV.mods[id] = { ...modsOf(id), [slot]: part }; play('equip', .7); return log(`${ITEMS[part].name}裝好了。${ITEMS[id].name}的${SLOT[slot]}：${ITEMS[part].name}。`, '#9fc79a'); }
  const cur = partIn(id, slot); if (!cur) return;
  if (!invAdd(cur, 1)) return log(`背包滿了，拆下來的${ITEMS[cur].name}放不下，改裝中斷了。`, '#e0a46a');
  const m = { ...modsOf(id) }; delete m[slot]; if (Object.keys(m).length) INV.mods[id] = m; else delete INV.mods[id]; play('equip', .6);
  log(`你把${ITEMS[cur].name}拆下來，放回背包。`, '#9fc79a');
}
function reload() {
  if (P.dead) return;
  if (W0() && INV.jam[INV.firearm]) return fixJam();
  const w = W0(); if (!w || P.relT > 0 || P.fixT > 0 || P.swapT > 0 || P.healT > 0 || magOf() >= w.cap) return;
  if (!invCount(w.ammo)) return log(`背包裡沒有${ITEMS[w.ammo].name}。`, '#e0a46a');
  P.relT = .001; P.burst = 0; if (w.reload === 'mag') { play(w.rl, .9); log('你換上新的彈匣。'); } else log(w.mode === 'pump' ? '你一發一發把霰彈塞進管狀彈倉。' : '你一顆一顆把子彈壓進彈倉。');
}
function equip(id) {
  if (WPN[id]) { if (INV.firearm === id) return; INV.firearm = id; INV.hand = 'gun'; P.relT = 0; P.fixT = 0; P.burst = 0; P.cyc = 0; aim.t = 0; }
  else if (MELEE[id]) INV.melee = id; else return;
  P.swapT = (WPN[id] ? ST.swapGunT(.6, WPN[id]) : .6) * FT.slowK(); play('equip', .8); log(`你換上${ITEMS[id].name}。`); setGunLook();
}
// 治療：在背包按「使用」後關上背包，開始倒數（期間不能動）
const HEAL = {
  med: { t: 3, lbl: '使用', run() { const n = ST.medAmt(45); P.hp = Math.min(P.mhp, P.hp + n); return `你用急救敷料包處理好傷口。（+${n}）`; }, done: 'heal' },
  bandage: { t: 2, lbl: '包紮', run() { const b = P.bleed; P.bleed = 0; P.hp = Math.min(P.mhp, P.hp + ST.medAmt(5)); return b ? '你用繃帶壓住傷口，止住了血。' : '你把繃帶纏緊。'; }, wrap: 1 },
  painkiller: { t: 1, lbl: '服用', run() { P.painT = 90; return '你乾吞了一顆止痛藥。疼痛慢慢退下去。（90 秒內體力恢復較快）'; }, snd: 'pills' },
  splint: { t: 3, lbl: '使用', need: () => P.hurtLimb, run() { P.hurtLimb = 0; return '你用夾板固定受傷的地方。'; }, wrap: 1, no: '目前沒有需要固定的傷。' },
  // 槍械保養組（T-020）：不在背包直接「使用」，要點槍按「保養」（serviceGun）
  gunkit: { t: 8, run() { const id = P.svcGun, c = condOf(id), was = c[0]; c[1] = Math.max(0, c[1] - JM.serviceLoss()); c[0] = c[1]; delete INV.jam[id]; INV.heat[id] = 0; return `你把${ITEMS[id]?.name || '槍'}擦乾淨、上好油。狀態 ${Math.round(was)}% → ${Math.round(c[0])}%（最大狀態降到 ${Math.round(c[1])}%）。`; }, snd: 'rummage' },
  // 木柴（T-024 第二個 PR）：身上有打火機時在腳邊生一堆營火
  firewood: { t: RT.CAMP.build, lbl: '生火', need: () => invCount(RT.CAMP.tool) > 0 && !campAt(P.x, P.z, 1.2), no: () => invCount(RT.CAMP.tool) ? '旁邊已經有一堆營火了，走過去添柴就好。' : '你身上沒有打火機，生不了火。', run: () => campBuild(), snd: 'wood_add', msg: t => `你蹲下來堆柴、點火……（${t} 秒，不能移動）` },
  antibiotic: { t: 1, lbl: '服用', need: () => P.infect > 0, run() { P.infect = Math.max(0, P.infect - ST.medAmt(30)); return '你吞下抗生素。'; }, snd: 'blister', no: '目前沒有感染。' },
};
// 食物與水（T-031）：在背包按「喝」「吃」，停下來幾秒（不能移動，被打就中斷、東西不會用掉）；效果在 food.js 的 FOOD
// 食物與水：罐頭有拉環，不需要工具（主人 2026-12-15：開罐器拿掉）
for (const [id, f] of Object.entries(FD.FOOD)) HEAL[id] = { t: f.t, lbl: f.verb, need: () => !FD.wasted(f), no: () => f.thi > 0 && !(f.hun > 0) ? '你不渴。' : '你吃不下了。', run: () => eat(id), snd: f.verb === '喝' ? 'drink' : 'eat',
  msg: t => `你停下來${f.verb}${ITEMS[id].name}……（${t} 秒，不能移動）` };
// 營火煮食（第二個 PR）：營火旁、身上有鍋子或空罐，跳清單選要煮什麼；煮的時候要蹲著不動（跟吃東西一樣，被打就中斷、東西不會用掉）
function cookMenu() {
  if (P.healT > 0 || P.srch) return;
  const opts = Object.keys(FD.COOK).map(k => { const r = FD.cookCheck(k, invCount); return [k, `${FD.COOK[k].name}${r.ok ? `（${r.t} 秒）` : `（${r.why}）`}`]; });
  choice('煮東西', '在燒著的營火旁煮。火光會把看得到的東西引過來。', opts, '取消', true, k => { if (k) startCook(k); });
}
function startCook(k) {
  if (P.healT > 0 || P.srch || P.dead) return; const r = FD.cookCheck(k, invCount); if (!r.ok) return log(r.why + '，煮不了。', '#e0a46a');
  if (!camps().some(c => RT.burning(c) && Math.hypot(c.x - P.x, c.z - P.z) <= ACT_R + .3)) return log('火已經熄了。', '#e0a46a');
  closeBag(); P.healT = P.healMax = r.t; P.healId = 'cook'; P.cookK = k; play('rummage', .6); log(`你蹲在火邊${FD.COOK[k].name}……（${r.t} 秒，不能移動）`);
}
function cookDone() {
  const k = P.cookK, c = FD.COOK[k], r = FD.cookCheck(k, invCount); if (!r.ok) return log(`${r.why}，沒有煮成。`, '#e0a46a');
  if (!camps().some(f => RT.burning(f) && Math.hypot(f.x - P.x, f.z - P.z) <= ACT_R + .3)) return log('火在你煮好之前熄了，東西沒有煮成，也沒有用掉。', '#e0a46a');   // 煮到一半火熄了（審查）
  if (k === 'boil') { const raw = Object.keys(FD.CLEAN).find(id => invCount(id) > 0); invTake(raw, 1); if (!invAdd(FD.CLEAN[raw], 1)) dropRaw(FD.CLEAN[raw], 1, 0); log(`水滾了一陣子，你把它放涼。${ITEMS[raw].name}變成乾淨的${ITEMS[FD.CLEAN[raw]].name}。`, '#9fc79a'); }
  else { const w = FD.COOK_WATER.find(id => invCount(id) > 0); invTake(c.item, 1); invTake(w, 1); if (!invAdd(FD.BOTTLE_OF[w], 1)) dropRaw(FD.BOTTLE_OF[w], 1, 0); const d = FD.gain(0, c.hun); log(`你把${ITEMS[c.item].name}煮熟，趁熱吃掉了。${FD.sumLine(d)}（用掉一瓶水）`, '#9fc79a'); }
  if (bagOpen()) renderBag();
}
function eat(id) {
  const f = FD.FOOD[id], d = FD.gain(f.thi || 0, f.hun || 0); if (f.inf) P.infect = Math.min(100, (P.infect || 0) + f.inf);
  if (f.leaves && !invAdd(f.leaves, 1)) dropRaw(f.leaves, 1, 0);   // 背包滿了：空瓶放在腳邊
  return `你${f.verb}了${ITEMS[id].name}。${FD.sumLine(d, f.inf)}${f.leaves ? `（留下${ITEMS[f.leaves].name}）` : ''}`;
}
// 包紮（繃帶、夾板、急救隊友）：讀條的時候一直有聲音；補血（急救敷料包）：跑條完才響，玩家才知道補好了（主人 2026-12-17）
let wrapT = 0;
function wrapTick(dt) { const left = P.healT > 0 ? (HEAL[P.healId]?.wrap ? P.healT : 0) : P.rev ? P.rev.dur - P.rev.t : 0; if (left <= 0) return; if ((wrapT -= dt) <= 0 && left > .35) { wrapT = .95; play('bandage', .8); } }
const WRAPPED = new Set(['bar', 'nuts', 'cookie', 'noodle', 'chips']);   // 有包裝的食物：先拆包裝再吃
function useItem(id) {
  if (P.dead) return;
  const h = HEAL[id]; if (!h || !h.lbl || !invCount(id)) return;
  if (h.need && !h.need()) { log(typeof h.no === 'function' ? h.no() : h.no, '#e0a46a'); return; }
  if (id === 'med' && P.hp >= P.mhp) { log('你沒有受傷。', '#e0a46a'); return; }
  const t = ICLS[id] === 'medical' ? +(ST.medT(h.t) * FT.workK()).toFixed(1) : h.t;   // 醫療用品的速度吃智力
  closeBag(); P.healT = t; P.healMax = t; P.healId = id; if (WRAPPED.has(id)) { play('unwrap', .8); play(h.snd, .8, undefined, undefined, { delay: 1.1 }); } else if (h.snd) play(h.snd, .8); wrapT = 0; log(h.msg ? h.msg(t) : `你停下來處理傷勢……（${t} 秒，不能移動）`);
}
bindBag({
  drop: it => { dropItem(it); },
  onOpen() { paused = true; bagUp = true; stick.L = stick.R = null; aim.on = false; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none'); },
  onClose() { paused = false; bagUp = false; last = performance.now(); hud(); },
  equipChanged() { renderEquipPage(); if (bagOpen()) renderBag(); },
  equip, use: useItem, service: serviceGun, mod: modJob, modT, room: id => roomFor(id), unequip, swap: to => swapHand(to),
  useLabel: id => HEAL[id]?.lbl,
  statusHtml: () => `<div class="st2">生命 ${P.hp}/${P.mhp}${P.bleed ? '　<b style="color:#e06a5a">流血中</b>' : ''}${P.infect ? `　感染 ${P.infect}%` : ''}${P.painT > 0 ? '　止痛中' : ''}<br>槍械：${INV.firearm ? ITEMS[INV.firearm].name : '沒有'}<br>近戰：${ITEMS[INV.melee]?.name || MELEE[INV.melee]?.name || '徒手'}<br>屬性：${ST.ATTRS.map(k => ST.ATTR_NAME[k] + ' ' + ST.pt(k)).join('　')}</div>`,
});
// 角色頁（T-023）：跟背包一樣，打開時角色停下、時間照樣流逝
bindChar({
  onOpen() { paused = true; bagUp = true; stick.L = stick.R = null; aim.on = false; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none'); },
  onClose() { paused = false; bagUp = false; last = performance.now(); hud(); },
  name: () => MP.name || myName(),   // 單人讀檔：用存檔裡的名字（PR #39 審查）
  face: () => $('face').src,   // T-031：原本跟上一行的註解寫在同一行，頭像、狀態條都被註解掉了（角色頁生命顯示 0／1）
  vit: () => ({ hp: P.hp, mhp: P.mhp, st: P.st, fat: FT.TIRED.v, fatName: FT.tierIx() ? FT.tier().name : '', thi: FD.HT.thi, thiName: FD.thiName(), hun: FD.HT.hun, hunName: FD.hunName() }),
  raised(k) { applyAttrs(); xpHud(); log(`${ST.ATTR_NAME[k]}提升到 ${ST.CHAR.attr[k]}。`, '#9fc79a'); },
});
$('mChr').onclick = () => { audio(); closeDD(); if (!$('card').hidden || bagOpen() || pickOpen() || setOpen() || equipOpen()) return; charOpen() ? closeChar() : openChar(); };
$('chrX').onclick = () => closeChar();
// 上方列（T-028）：設定跟背包一樣，打開時角色停下、時間照樣流逝
bindTop({
  place: () => ({ name: F.name, sub: MP.on ? `連線・${MP.host ? '房主' : '隊友'}・${MP.R.size + 1} 人` : '單人' }),
  rain: () => rainOn,
  status: statusDD,
  equip: () => { if (P.dead || !$('card').hidden || bagOpen() || pickOpen() || charOpen() || setOpen()) return; equipOpen() ? closeEquip() : openEquip(); },
  soon: n => log(`${n}還沒做好，之後才會開放。`, '#a8a090'),
  inGame: () => started, quitLabel: () => MP.on ? '離開房間' : '回到選單',
  canOpen: () => !(!$('card').hidden || bagOpen() || pickOpen() || charOpen() || equipOpen()),
  onOpen() { paused = true; bagUp = true; stick.L = stick.R = null; aim.on = false; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none'); },
  onClose() { bagUp = false; if (P.dead || switching) return; paused = false; last = performance.now(); hud(); },
});
// 狀態下拉（照文字版「狀態 ▾」）：生命、體力、經驗、身上的狀況、手上的武器、屬性；不會讓角色停下
function statusDD() {
  const L = XV.level(), xp = XV.XP.xp, a = XV.need(L), b = XV.need(L + 1), pts = XV.points(), pc = v => Math.max(0, Math.min(100, v)).toFixed(0);
  const bar = (n, v, t, c) => `<div><small><span>${n}</span><span>${t}</span></small><span class="db"><i style="width:${pc(v)}%;background:${c}"></i></span></div>`;
  const cond = [P.bleed && '流血', P.hurtLimb && { arm: '手臂', leg: '腿', torso: '軀幹' }[P.hurtLimb] + '重傷', P.infect > 0 && `感染 ${Math.round(P.infect)}%`, P.painT > 0 && '止痛中', P.sneak && '潛行', FT.tierIx() > 0 && FT.tier().name, FD.thiIx() > 1 && FD.thiName(), FD.hunIx() > 1 && FD.hunName(), RT.groggy() && '剛被驚醒', RT.sore() && '痠痛'].filter(Boolean);
  return `<div class="dh"><b>${esc(MP.name || '你')}</b><span>等級 ${L}${pts ? `・<b style="color:#ffd76a;font-size:12px">${pts} 點可分配</b>` : ''}</span></div>`
    + `<div class="dg">${bar('生命', P.hp / P.mhp * 100, `${Math.round(P.hp)}/${P.mhp}`, '#b3473f')}${bar('體力', P.st, `${Math.round(P.st)}%`, '#c8ad70')}${bar('經驗', (xp - a) / (b - a) * 100, `${Math.floor(xp)}/${b}`, '#8c7a50')}${bar('疲勞', FT.TIRED.v, `${Math.floor(FT.TIRED.v)}%`, '#7f8fa6')}${bar('口渴', FD.HT.thi, `${Math.floor(FD.HT.thi)}（${FD.thiName()}）`, '#5a8fb0')}${bar('飢餓', FD.HT.hun, `${Math.floor(FD.HT.hun)}（${FD.hunName()}）`, '#a88a50')}</div>`
    + `<p>時間：第 ${FT.clockOf().day} 天 ${FT.hhmm()}</p>`
    + `<p>狀況：${cond.length ? cond.join('・') : '良好'}</p><p>槍械：${INV.firearm ? ITEMS[INV.firearm].name : '沒有'}　近戰：${ITEMS[INV.melee]?.name || MELEE[INV.melee]?.name || '徒手'}</p>`
    + `<p><small>${ST.ATTRS.map(k => ST.ATTR_NAME[k] + ' ' + ST.pt(k)).join('　')}</small></p>`;
}
$('sFull').onclick = () => enterFull();
// 音效開關、回到選單（照文字版的設定；主人 2026-12-15）。回到選單＝重新載入網頁：這一局的進度消失，連線時等於離開房間
$('mSfx').onclick = () => { setSfx(!sfxState()); $('mSfx').classList.toggle('on', sfxState()); $('mSfx').textContent = sfxState() ? '開' : '關'; };
$('sQuit').onclick = () => location.reload();
$('mBgm').onclick = () => { setMusic(!MUSIC.on); $('mBgm').classList.toggle('on', MUSIC.on); $('mBgm').textContent = MUSIC.on ? '開' : '關'; };
// 裝備頁（T-028）：跟背包一樣角色停下、時間照樣流逝；背包上方的「裝備」和裝備頁的「背包」互相切換
bindEquip({
  onOpen() { paused = true; bagUp = true; stick.L = stick.R = null; aim.on = false; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none'); },
  onClose() { bagUp = false; if (P.dead || switching) return; paused = false; last = performance.now(); hud(); },
});
$('bagEq').onclick = () => { closeBag(true); openEquip(); };
// 介面按鈕聲（T-028 加的，2026-12-14 起用戰術版的 click）：上方列、設定、背包、裝備、角色、卡片這些介面按鈕；遊戲裡的圓形動作鈕不放
addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && !b.disabled && !b.closest('#btns') && !b.classList.contains('slot') && b.id !== 'mFl') play('click', .6); }, true);   // 介面按鈕聲：戰術版的短「喀」一聲（主人 2026-12-14：文字版那個兩下的按鈕聲換掉）
// 起始裝備：主人 2026-12-15 改成只有 FN FAL 和它的 7.62×51mm 子彈（原本測連線期間背包塞滿六把槍、五種子彈、五種補血用品，T-031 加了食物後撿不到東西）。
// 子彈數量沿用原本的 999；彈匣全滿，拿在手上；近戰是拳頭。正式版開局要不要回到「空手、在旅館裡找」之後再決定（HANDOFF D-011）
const START_KIT = [['fal', 1], ['ammo762', 999]];
function giveStartKit() { for (const [id, n] of START_KIT) invAdd(id, n); for (const k in WPN) { INV.mags[k] = WPN[k].cap; setGunSt(k); } INV.firearm = 'fal'; INV.hand = 'gun'; setTimeout(setGunLook); }
// 試玩版用（tools/hotel/gen.cjs）：startKit＝開局只給指定的東西（槍的彈匣裝滿、拿在手上），startEmpty＝開局空手
{ const sf = FLOORS[START_FLOOR];
  if (sf.startKit) { for (const [id, n] of sf.startKit) { invAdd(id, n); if (WPN[id]) { INV.mags[id] = WPN[id].cap; setGunSt(id); INV.firearm = id; INV.hand = 'gun'; } } setTimeout(setGunLook); }
  else if (!sf.startEmpty) giveStartKit(); }
// 開局帶的物品（第二頁「建立倖存者」的物品分頁，T-015）：開始新的一局時放進背包；帶了近戰武器、手上還是拳頭就直接換上。放不下的放在腳邊
function giveLoadout() { for (const [id, n] of BD.loadout()) { const got = invAdd(id, n); if (got < n) dropRaw(id, n - got, 0); if (MELEE[id] && INV.melee === 'fists' && got) INV.melee = id; } }
// 測試用：清空背包，換成跟舊版開局一樣的全武器背包（含兩把近戰武器；tests/helpers/game.cjs 會呼叫）
const TEST_KIT = [['win_model70', 1], ['remington870', 1], ['fal', 1], ['mp5', 1], ['pistol', 1], ['sw_model500', 1], ['championKnuckles', 1], ['fieldKnife', 1], ['ammo308', 20], ['shell', 16], ['ammo762', 40], ['ammo9', 60], ['ammo500', 10], ['med', 2], ['bandage', 3], ['painkiller', 1]];
function giveTestKit() { INV.items.length = 0; for (const [id, n] of TEST_KIT) invAdd(id, n); for (const k in WPN) { INV.mags[k] = WPN[k].cap; setGunSt(k); } INV.firearm = 'win_model70'; INV.melee = 'championKnuckles'; INV.hand = 'gun'; setGunLook(); }

/* =============== 輸入：雙搖桿 =============== */
const stick = { L: null, R: null };
function bindZone(zone, side) {
  const el = $(side === 'L' ? 'stickL' : 'stickR');
  zone.addEventListener('pointerdown', e => { audio(); if (e.pointerType === 'mouse') return; e.preventDefault();   // 觸控：不讓瀏覽器在輕點之後補發滑鼠事件（否則會被當成滑鼠左鍵：切成電腦模式還開一槍，K-006）
    if (paused) return; zone.setPointerCapture(e.pointerId); const [x, y] = local(e); stick[side] = { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }; el.style.display = 'block'; el.style.left = x + 'px'; el.style.top = y + 'px'; el.firstChild.style.transform = ''; if (side === 'R') aim.on = true; });   // 瞄準進度不歸零：上一槍後座力退剩的接著合（T-019，主人選方案 A，手機和電腦一致）
  zone.addEventListener('pointermove', e => { const s = stick[side]; if (!s || s.id !== e.pointerId) return; const [x, y] = local(e); let dx = x - s.ox, dy = y - s.oy; const d = Math.hypot(dx, dy), m = 55; if (d > m) { dx *= m / d; dy *= m / d; } s.x = dx / m; s.y = dy / m; el.firstChild.style.transform = `translate(${dx}px,${dy}px)`; });
  const up = e => { if (e.pointerType === 'mouse') return; const s = stick[side]; if (!s || s.id !== e.pointerId) return; if (side === 'R') { if (Math.hypot(s.x, s.y) > .35 && !paused) fire(); else if (!paused) log('取消射擊。', '#9a9286'); aimOff(); } stick[side] = null; el.style.display = 'none'; };
  // ↑ 放開就開槍：子彈下一張畫面才射出去，瞄準進度要留到那時候（原本放開時直接歸零，觸控每一槍都變成沒瞄準的寬度）；開槍後照後座力退掉一段，沒在瞄準時慢慢退回 0
  zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
}
bindZone($('lz'), 'L'); bindZone($('rz'), 'R');
// 滑鼠：用 mousedown（按住右鍵時再按左鍵，pointerdown 不會再觸發）
for (const z of [$('lz'), $('rz')]) z.addEventListener('mousedown', e => { audio(); mouseDown(e); });
addEventListener('mouseup', e => mouseUp(e));
// 多指操作：手機瀏覽器只對「第一根手指」發出 click。左手按著搖桿移動時，右手點按鈕是第二根手指，click 會被吞掉。
// 這裡自己補：第二根以後的手指一按到按鈕就直接觸發（不等放開，邊走邊按反應比較快）
const tappable = t => t?.closest?.('button, .slot, [data-tap]');
let synth = null, synthAt = 0, synthing = false;
addEventListener('pointerdown', e => { if (e.isPrimary || e.pointerType !== 'touch') return; const el = tappable(e.target); if (!el || el.disabled) return; e.preventDefault(); synth = el; synthAt = performance.now(); synthing = true; el.click(); synthing = false; }, true);
// 有些瀏覽器其實會補發原生 click：已經代點過的就擋掉，避免開門又馬上關上
addEventListener('click', e => { if (!synthing && synth && tappable(e.target) === synth && performance.now() - synthAt < 600) { e.stopImmediatePropagation(); e.preventDefault(); synth = null; } }, true);
// —— 電腦版：鍵盤＋滑鼠 ——
// WASD／方向鍵移動、Shift 跑步；右鍵按住瞄準（越久越準）、左鍵開槍（沒按右鍵就是腰射，比較不準）
// E 互動、Space／V 近戰、R 裝填、Tab／I 背包、P 角色、C 潛行、F 手電筒、滾輪縮放
const keys = {}, mouse = { x: 0, y: 0, on: false, rmb: false, hip: 0 };
const PCKEY = { bAct: 'E', bSwap: 'Q', bRel: 'R', bBag: 'Tab', bSneak: 'C', bFl: 'F' };
function pcMode() { if (mouse.on) return; mouse.on = true; root.classList.add('pc'); for (const k in PCKEY) $(k)?.setAttribute('data-k', PCKEY[k]); }
// 保險：電腦模式下只要有手指碰到畫面就切回觸控模式，不會整局卡在電腦模式（之後再用滑鼠、鍵盤會照原本的規則切回電腦模式）
function touchMode() { if (!mouse.on) return; mouse.on = false; mouse.rmb = false; mouse.hip = 0; root.classList.remove('pc'); for (const k in PCKEY) $(k)?.removeAttribute('data-k'); }
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchMode(); }, true);
if (matchMedia('(hover: hover) and (pointer: fine)').matches) pcMode();
addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('dragstart', e => e.preventDefault());
function mouseDown(e) {
  pcMode(); mouse.x = e.clientX; mouse.y = e.clientY; if (paused || switching) return;
  if (e.button === 2) { mouse.rmb = true; aim.on = true; mouseAim(); }
  else if (e.button === 0) {
    if (!aim.on) { aim.on = true; mouseAim(); retarget(pickTarget()); const t = aim.tgt; if (t) { const dx = t.x - P.x, dz = t.z - P.z, l = Math.hypot(dx, dz) || 1; aim.dx = dx / l; aim.dz = dz / l; } else { aim.dx = aim.rx; aim.dz = aim.rz; } mouse.hip = .35; }
    fire();
  }
}
function mouseUp(e) { if (e.button === 2) { mouse.rmb = false; if (mouse.hip <= 0) aimOff(); } }
const ray0 = new THREE.Raycaster(), ndc = new THREE.Vector2(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.7), hitV = new THREE.Vector3();
function mouseAim() {
  const r = canvas.getBoundingClientRect(); ndc.set((mouse.x - r.left) / r.width * 2 - 1, -(mouse.y - r.top) / r.height * 2 + 1);
  ray0.setFromCamera(ndc, cam); if (!ray0.ray.intersectPlane(aimPlane, hitV)) return;
  const dx = hitV.x - P.x, dz = hitV.z - P.z, l = Math.hypot(dx, dz); if (l > .2) { aim.rx = dx / l; aim.rz = dz / l; }
}
addEventListener('keydown', e => {
  if (e.target?.tagName === 'INPUT') return; keys[e.code] = 1; audio(); pcMode();
  if (P.sleep) { if (!e.repeat && (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space')) { e.preventDefault(); $('slpX').click(); } return; }   // 睡覺中：只有「起來」
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape') { const dd = ddOpen(), page = pickOpen() || setOpen() || equipOpen() || charOpen() || bagOpen(); closeDD(); if (dd && !page) return; if (pickOpen()) closePick(); else if (setOpen()) closeSet(); else if (equipOpen()) closeEquip(); else if (charOpen()) closeChar(); else if (bagOpen()) closeBag(); else if (!$('card').hidden) $('cx').click(); return; }
  if (e.code === 'KeyI' || e.code === 'Tab') { if (pickOpen() || charOpen() || setOpen() || equipOpen()) return; bagOpen() ? closeBag() : $('bBag').click(); return; }
  if (e.code === 'KeyP') { if (!pickOpen()) $('mChr').click(); return; }
  if (!$('card').hidden) { if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') ($('cb').querySelector('button[data-first]') || $('cx')).click(); return; }
  if (pickOpen()) { if (e.code === 'KeyE') closePick(); return; }
  if (bagOpen() || charOpen() || setOpen() || equipOpen()) return;
  if (e.code === 'KeyF') toggleFlash();
  else if (e.code === 'KeyE') $('bAct').click();
  else if (e.code === 'KeyQ') swapHand();
  else if (e.code === 'Digit1') swapHand('gun');
  else if (e.code === 'Digit2') swapHand('melee');
  else if (e.code === 'Space' && P.grabT > 0) punch();   // 被抱住時 Space 也能掙扎
  else if (e.code === 'KeyR') $('bRel').click();
  else if (e.code === 'KeyC' || e.code === 'ControlLeft') $('bSneak').click();
});
addEventListener('keyup', e => { keys[e.code] = 0; });
addEventListener('blur', () => { for (const k in keys) keys[k] = 0; if (mouse.rmb) { mouse.rmb = false; aim.on = false; } });
canvas.addEventListener('wheel', e => { e.preventDefault(); viewH = clamp(viewH * (e.deltaY > 0 ? 1.1 : 1 / 1.1), 6, 28); updateCam(); }, { passive: false });
// 螢幕方向 → 世界方向（鏡頭從東南方往西北看）
const scr2w = (sx, sy) => [.7071 * (sx + sy), .7071 * (sy - sx)];

let flOn = true, rainOn = true;
function toggleFlash() { flOn = !flOn; $('mFl').classList.toggle('on', flOn); $('mFl').textContent = flOn ? '開' : '關'; $('bFl').classList.toggle('on', flOn); play(flOn ? 'switch_on' : 'switch_off', .5); }
$('mFl').onclick = toggleFlash;
$('bFl').onclick = () => { if (!P.dead) toggleFlash(); };   // 右下角的手電筒鈕（主人 2026-12-14：開關燈要夠即時，不用進設定）；亮著時金框
function setQ(hq) { HQ = hq; moon.castShadow = hq; $('mQ').textContent = hq ? '高' : '低'; resize(); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); }
$('mQ').onclick = () => setQ(!HQ);
$('mRain').onclick = () => { rainOn = !rainOn; $('mRain').classList.toggle('on', rainOn); $('mRain').textContent = rainOn ? '開' : '關'; rainSound(rainOn); };
$('zIn').onclick = () => { viewH = clamp(viewH / 1.2, 6, 28); updateCam(); };
$('zOut').onclick = () => { viewH = clamp(viewH * 1.2, 6, 28); updateCam(); };
$('bSwap').onclick = () => { audio(); swapHand(); };
$('bSneak').onclick = () => { P.sneak = !P.sneak; $('bSneak').classList.toggle('on', P.sneak); log(P.sneak ? '你壓低身體，放輕腳步。' : '你站直身體。'); };
$('bRel').onclick = () => { audio(); reload(); };
$('bBag').onclick = () => { audio(); closeDD(); if (P.dead || !$('card').hidden || charOpen() || pickOpen() || setOpen() || equipOpen()) return; openBag(); };
/* =============== 搜刮與地上的物品 ===============
   單人：直接拿。連線：房主說了算，同一個櫃子、同一件地上的東西只有先到的人拿得到。
   搜索要花時間（移動、開槍、受傷都會中斷），隊友看得到你頭上的進度條。 */
const SEARCH_T = 1.6, PICK_T = .5;
let GID = 1, pendLoot = null;
const roomFor = id => { const got = invAdd(id, 1); if (got) invTake(id, 1); return got > 0; };
// 撿地上的一樣東西（T-029 起從拾取清單點）：照原本的撿拾時間跑進度條，連線時由房主判定先到先得
function startPick(g) {
  if (P.srch || P.healT > 0 || P.dead) return false;
  if (WPN[g.id] && invCount(g.id)) { log(`你已經有一把${ITEMS[g.id].name}了。`, '#e0a46a'); return false; }
  if (!roomFor(g.id)) { log('背包放不下了。把東西拖到背包裡的某一樣上可以互換。', '#e0a46a'); return false; }
  P.srch = { k: 'gi', g, f: F.id, t: 0, dur: PICK_T }; play('rummage', .5); return true;
}
// 拾取清單：身邊 1.5 公尺內、看得到（不隔牆）的地上東西（近的在上面）
const nearGi = () => giList().map(g => [g, Math.hypot(P.x - g.x, P.z - g.z)]).filter(a => a[1] <= PICK_R && los(P.x, P.z, a[0].x, a[0].z)).sort((a, b) => a[1] - b[1]).map(a => a[0]);
bindPick({
  list: nearGi, busy: () => P.srch?.k === 'gi' ? P.srch : null, pick: g => startPick(g),
  drop: it => { if (INV.firearm === it.id || INV.melee === it.id) return log('裝備中的東西要先收起來才能丟。', '#e0a46a'); dropItem(it); },
  // 互換：先算好「拿掉背包那樣之後，地上那樣放不放得下、是不是重複的槍」，換得成才把背包那樣放到地上、再撿地上那樣
  // （連線時一樣由房主判定，被隊友先撿走的話，丟下的那樣就留在地上）。同一種東西就是合併（只撿，不丟）（PR #32 審查修正）
  swap: (g, it) => {
    if (P.srch || P.healT > 0) return;
    if (g.id === it.id && !WPN[g.id]) return startPick(g);
    if (INV.firearm === it.id || INV.melee === it.id) return log('裝備中的東西要先收起來才能換掉。', '#e0a46a');
    const i = INV.items.indexOf(it); if (i < 0) return; INV.items.splice(i, 1);
    const dup = WPN[g.id] && invCount(g.id), room = roomFor(g.id); INV.items.splice(i, 0, it);
    if (dup) return log(`你已經有一把${ITEMS[g.id].name}了，換不了。`, '#e0a46a');
    if (!room) return log(`把${ITEMS[it.id].name}拿出來，${ITEMS[g.id].name}還是放不下，換不了。`, '#e0a46a');
    dropItem(it); startPick(g);
  },
  blocked: () => P.dead || switching,
  onOpen() { closeBag(); paused = true; bagUp = true; stick.L = stick.R = null; aim.on = false; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none'); },
  // 倒下、換樓層時被迫關掉：暫停交給卡片、換樓層自己管，不在這裡解除（PR #32 審查修正）
  onClose() { bagUp = false; if (P.dead || switching) return; paused = false; last = performance.now(); hud(); },
});
function spotDone(f, i) { const s = FST[f]?.spots[i]; if (!s || s.done) return false; s.done = true; s.m.visible = false; return true; }   // 搜過就不閃；有文字的還能再看一次，物品只拿一次
async function grantSpot(s) {
  let t = s.text; const rws = s.rewards.filter(r => !((WPN[r.kind] || MELEE[r.kind]) && invCount(r.kind)));
  if (s.o?.noise) { play('iron_hit', 1); makeNoise(P.x, P.z, s.o.noise); }
  if (rws.length) { t += '\n\n你找到：' + rws.map(r => (RW[r.kind] || ITEMS[r.kind]?.name || r.kind) + (r.quantity > 1 ? ' ×' + r.quantity : '')).join('、') + '。'; const lost = [];
    for (const r of rws) { const id = RWID[r.kind] || r.kind, n = r.quantity || 1; if (!ITEMS[id]) continue; const st = WPN[id] ? r.st || JM.found() : 0, got = invAdd(id, n); if (WPN[id] && got) { INV.mags[id] = r.mag ?? 0; setGunSt(id, st); } if (got < n) { lost.push(ITEMS[id].name + (n - got > 1 ? ' ×' + (n - got) : '')); dropRaw(id, n - got, WPN[id] ? r.mag ?? 0 : 0, undefined, undefined, st); } }
    // 第一次拿到槍或近戰武器：直接拿在手上
    for (const r of rws) { if (WPN[r.kind] && !INV.firearm && invCount(r.kind)) equip(r.kind); else if (MELEE[r.kind] && INV.melee === 'fists' && invCount(r.kind)) equip(r.kind); }
    if (lost.length) t += '\n\n背包放不下，放在腳邊：' + lost.join('、') + '。'; play('pickup', .8); }
  else if (!t) t = '裡面沒有能用的東西。';
  await card(s.name, t);
}
const ICONTEX = {}, texL = new THREE.TextureLoader();
function giMesh(g) {
  const d = ITEMS[g.id], grp = new THREE.Group();
  if (d.icon) { let tx = ICONTEX[g.id]; if (!tx) { tx = ICONTEX[g.id] = texL.load(d.icon, t => { const a = t.image.width / t.image.height || 1; for (const sp of grpOf(g.id)) sp.scale.x = .34 * a; }); tx.colorSpace = THREE.SRGBColorSpace; }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false })); const a = tx.image && tx.image.width ? tx.image.width / tx.image.height : 1; sp.scale.set(.34 * a, .34, 1); sp.position.y = .22; sp.userData.icon = g.id; grp.add(sp); }
  else { const b = new THREE.Mesh(new THREE.BoxGeometry(.22, .08, .16), new THREE.MeshStandardMaterial({ color: 0x5a5040 })); b.position.y = .04; grp.add(b); }
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(.06), new THREE.MeshBasicMaterial({ color: 0x9fd0ff })); m.position.y = .5; grp.add(m);
  grp.position.set(g.x, 0, g.z); return grp;
}
function* grpOf(id) { for (const st of Object.values(FST)) for (const g of st.gi || []) if (g.id === id) for (const c of g.m.children) if (c.userData.icon) yield c; }
function giAdd(f, g) { const st = FST[f]; if (!st || st.gi.some(o => o.gid === g.gid)) return; GID = Math.max(GID, g.gid + 1); g.m = giMesh(g); st.act.add(g.m); st.gi.push(g); }
function giRm(f, gid) { const st = FST[f]; if (!st) return null; const i = st.gi.findIndex(o => o.gid === gid); if (i < 0) return null; const g = st.gi.splice(i, 1)[0]; g.m.removeFromParent(); g.m.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } else if (o.isSprite) o.material.dispose(); }); return g; }
const giList = () => FST[F.id]?.gi || [];
// 把東西放到地上（腳邊隨機散開一點，避開牆）
function dropRaw(id, n, mag, x = P.x, z = P.z, st = 0) {
  for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, r = .15 + Math.random() * .3, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (!solidAt(Math.floor(nx), Math.floor(nz)) && !opaqueP(nx, nz)) { x = nx; z = nz; break; } }
  x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100;
  if (MP.client) { mpOut(['gdrop', F.id, id, n, mag || 0, x, z, st || 0]); return; }
  const g = { gid: GID++, id, n, mag: mag || 0, x, z, st: st || 0 }; giAdd(F.id, g); hostOut(['gadd', F.id, g.gid, id, n, g.mag, x, z, g.st]);
}
function dropItem(it) {
  const i = INV.items.indexOf(it); if (i < 0 || INV.firearm === it.id || INV.melee === it.id) return;
  INV.items.splice(i, 1); let mag = 0, st = 0; if (WPN[it.id]) { mag = INV.mags[it.id] || 0; st = gunSt(it.id); forgetGun(it.id); }
  dropRaw(it.id, it.n, mag, undefined, undefined, st); play('rummage', .4); log(`你把${ITEMS[it.id].name}${it.n > 1 ? ' ×' + it.n : ''}放在地上。`);
}
function takeGround(g) {
  const d = ITEMS[g.id]; if (WPN[g.id] && invCount(g.id)) { dropRaw(g.id, g.n, g.mag, g.x, g.z, g.st); return log(`你已經有一把${d.name}了。`, '#e0a46a'); }
  const got = invAdd(g.id, g.n); if (WPN[g.id] && got) { INV.mags[g.id] = g.mag || 0; setGunSt(g.id, g.st || JM.found()); }   // 地上原本就有、沒帶狀態的槍：狀態由世界的骰子決定
  if (got < g.n) dropRaw(g.id, g.n - got, 0, g.x, g.z);
  if (got) { play('pickup', .8); log(`你撿起${d.name}${got > 1 ? ' ×' + got : ''}。` + (got < g.n ? '背包放不下剩下的。' : '')); } else log('背包放不下了。', '#e0a46a');
}
// 搜索／撿東西完成
function finishSrch(q) {
  if (q.k === 'spot') {
    if (MP.client) { pendLoot = { f: q.f, i: q.i, t: performance.now() }; mpOut(['loot', q.f, q.i]); return; }
    if (!spotDone(q.f, q.i)) return log('這裡已經被搜過了。', '#e0a46a');
    hostOut(['spot', q.f, q.i]); grantSpot(q.s); xpGive('search');
  } else {
    if (MP.client) { mpOut(['gpick', q.f, q.g.gid]); return; }
    const g = giRm(q.f, q.g.gid); if (!g) return log('東西已經被拿走了。', '#e0a46a');
    hostOut(['grm', q.f, g.gid]); takeGround(g);
  }
}
function srchUpdate(dt, moving) {
  const q = P.srch; if (!q) return false;
  const gone = q.f !== F.id || (q.k === 'spot' ? q.s.done : !giList().includes(q.g));
  if (gone || P.dead || P.downT > 0 || P.grabT > 0 || moving) { P.srch = null; if (gone && q.f === F.id) log(q.k === 'spot' ? '隊友先搜走了。' : '東西被拿走了。', '#e0a46a'); else if (!gone && !P.dead) log(moving ? '你一動，就停下了翻找。' : '翻找被打斷了。', '#e0a46a'); return false; }
  q.t += dt; if (q.t >= q.dur) { P.srch = null; finishSrch(q); return false; }
  return true;
}
// 連線：房主收到隊友的要求（回傳要單獨回給那位隊友的結果）
function hostLoot(ev) {
  const [t, f] = ev;
  if (t === 'loot') { const ok = spotDone(f, ev[2]); if (ok) { hostOut(['spot', f, ev[2]]); xpGive('search'); } return ['lootR', f, ev[2], ok ? 1 : 0]; }
  if (t === 'gpick') { const g = giRm(f, ev[2]); if (!g) return ['gpickR', f, ev[2], 0]; hostOut(['grm', f, g.gid]); return ['gpickR', f, g.gid, g.id, g.n, g.mag, g.x, g.z, g.st || 0]; }
  if (t === 'gdrop') { const [, , id, n, mag, x, z, st] = ev; if (!ITEMS[id] || !(n > 0) || !FST[f]) return null; const g = { gid: GID++, id, n, mag, x, z, st: st || 0 }; giAdd(f, g); hostOut(['gadd', f, g.gid, id, n, mag, x, z, g.st]); return null; }
  return null;
}
// 連線：隊友收到房主的結果
function clientLoot(ev) {
  const [t, f] = ev;
  if (t === 'spot') spotDone(f, ev[2]);
  else if (t === 'gadd') giAdd(f, { gid: ev[2], id: ev[3], n: ev[4], mag: ev[5], x: ev[6], z: ev[7], st: ev[8] || 0 });
  else if (t === 'grm') giRm(f, ev[2]);
  else if (t === 'lootR') { pendLoot = null; const s = FST[f]?.spots[ev[2]]; spotDone(f, ev[2]); if (ev[3]) { if (s) grantSpot(s); } else log('隊友先搜走了。', '#e0a46a'); }
  else if (t === 'gpickR') { if (!ev[3]) return log('東西已經被拿走了。', '#e0a46a'); takeGround({ id: ev[3], n: ev[4], mag: ev[5], x: ev[6], z: ev[7], st: ev[8] || 0 }); }
}
// 每秒一次的完整對帳（補漏掉的訊息）
function lootSync() { const st = FST[F.id]; return { sd: st.spots.map(s => s.done ? 1 : 0).join(''), gi: st.gi.map(g => [g.gid, g.id, g.n, g.mag, g.x, g.z, g.st || 0]), cf: st.camps.map(c => [c.id, c.x, c.z, Math.round(c.until)]) }; }
function applyLootSync(o) {
  const st = FST[F.id]; if (!st || !o) return;
  for (let i = 0; i < o.sd.length; i++) if (o.sd[i] === '1') spotDone(F.id, i);
  const ids = new Set(o.gi.map(a => a[0]));
  for (const g of [...st.gi]) if (!ids.has(g.gid)) giRm(F.id, g.gid);
  for (const a of o.gi) giAdd(F.id, { gid: a[0], id: a[1], n: a[2], mag: a[3], x: a[4], z: a[5], st: a[6] || 0 });
  for (const a of o.cf || []) campSet(a[0], a[1], a[2], a[3]);   // 營火（T-024）
}
// 連線時倒下：背包裡的東西掉在身邊，隊友可以撿
function dropAllOnDeath() {
  if (!MP.started) return;
  for (const it of [...INV.items]) dropRaw(it.id, it.n, WPN[it.id] ? INV.mags[it.id] || 0 : 0, undefined, undefined, gunSt(it.id));
  INV.items.length = 0; for (const k of Object.keys(INV.mags)) forgetGun(k);
  INV.firearm = null; INV.melee = 'fists'; INV.hand = 'melee'; setGunLook();   // T-022：會被救起來，手上不能還拿著掉在地上的槍
}
/* ---------- 連線瀕死與救援（T-022；數值與條件在 rescue.js） ---------- */
let pendRev = null, downCard = false, wipedOut = false;
// 開槍、揮近戰會中斷急救（主人 2026-12-13，PR #30 審查後選定：雙手在壓止血帶，跟搜索一樣）
function stopRev() { if (P.rev) { P.rev = null; log('你放下急救包去打，急救停下了（急救包沒有用掉）。', '#e0a46a'); } }
function startRev(R) {
  if (P.rev || P.srch || P.healT > 0) return;
  if (P.relT > 0 || P.fixT > 0) return log('手上還在弄槍，先弄完再急救。', '#e0a46a');
  if (!invCount(RS.REV.item)) return log(`你沒有${ITEMS[RS.REV.item].name}，救不起${R.name}。`, '#e0a46a');
  if (!RS.canStart(P, R, F.id)) return;
  if (pendRev) return;
  const dur = RS.reviveT() * FT.workK(); P.rev = { id: R.id, t: 0, dur }; aim.on = false; wrapT = 0;
  log(`你蹲到${R.name}旁邊，打開單兵急救包……（${dur} 秒，不能移動）`);
}
function revUpdate(dt, moving) {
  const q = P.rev; if (!q) return; const R = MP.R.get(q.id);
  const busy = P.healT > 0 || P.relT > 0 || P.fixT > 0;   // 換彈、檢查卡彈、用醫療用品（含保養、改裝）也會中斷
  if (RS.broken(P, R, F.id, moving) || busy || !invCount(RS.REV.item)) { P.rev = null; if (!P.dead) log(R && !R.dead ? `${R.name}已經被救起來了。` : moving ? '你一動，急救就停下了。' : busy ? '你騰出手去做別的，急救停下了（急救包沒有用掉）。' : '急救被打斷了。', '#e0a46a'); return; }
  q.t += dt; if (q.t < q.dur) return;
  P.rev = null;
  if (MP.client) { pendRev = { id: q.id, t: performance.now() }; mpOut(['rev', q.id]); return; }
  hostRevive(MP.net.me, q.id);
}
// 房主判定一次急救：from＝動手的人，to＝瀕死的人；同一個人剛被救起就不算（兩個人同時救只用掉一份）。回傳成功與否
const revAt = new Map();
function hostRevive(from, to) {
  const me = MP.net.me, R = to === me ? P : MP.R.get(to), now = performance.now();
  const ok = !!R && R.dead && !R.out && !(now - (revAt.get(to) || -1e9) < RS.REV.dup * 1000);
  const who = from === me ? MP.name : MP.R.get(from)?.name || '隊友';
  if (ok) { revAt.set(to, now); xpGive('revive'); if (to === me) revivedBy(who); else { relay(['revd', who], R); R.dead = false; } }
  if (from === me) revDone(ok, R ? (to === me ? MP.name : R.name) : '隊友');
  else relay(['revR', ok ? 1 : 0, to === me ? MP.name : R?.name || '隊友'], MP.R.get(from));
  return ok;
}
// 動手的人：房主說成功才用掉急救包
function revDone(ok, name) {
  pendRev = null;
  if (ok) { invTake(RS.REV.item, 1); log(`你把${name}救起來了。單兵急救包用掉一份。`, '#9fc79a'); play('heal', .9); }
  else log(`${name}已經被救起來了，急救包沒有用掉。`, '#e0a46a');
}
// 被救的人
function revivedBy(who) {
  const hp = RS.revive(P, P.mhp);
  if (downCard && !$('card').hidden) $('cx').click();
  log(`${who}用單兵急救包把你救了起來：止血帶勒緊、傷口塞進止血紗布。你站起來了。（生命 ${hp}/${P.mhp}）`, '#9fc79a'); play('heal', .9);
}
// 隊友端：瀕死時房主換了樓層 → 死亡，不能再救，改成觀戰
function dieOut() {
  if (!P.dead || P.out) return; P.out = true; P.rev = null;
  if (downCard && !$('card').hidden) $('cx').click();
  card('你死了', '隊伍往別的樓層走了，沒有人能把你帶上。你在原地斷了氣。\n\n接下來你只能看著隊友。', '觀戰');
}
// 全隊都瀕死：這一局結束，刪存檔
function teamWipe() {
  if (wipedOut) return; wipedOut = true; if (MP.host) hostOut(['wipe']);
  if (!MP.client) SV.remove();   // 全隊倒下：刪存檔（存在房主手機；隊友自己的單人存檔不動）
  if (!$('card').hidden) $('card').hidden = true;
  card('全隊倒下了', '最後一個人也倒下了。雨水沖淡了地上的血，沒有人再站起來。\n\n這一局結束。', '回到選單').then(() => location.reload());
}
let actTarget = null, actList = [], listUp = false;
// 搜索點離人最近的地方：家具算實際佔的範圍（長櫃檯從哪一段都搜得到），其他算那一點
const spotAt = s => s.q ? [clamp(P.x, s.q[0], s.q[2]), clamp(P.z, s.q[1], s.q[3])] : [s.x + .5, s.y + .5];
const spotD = s => { const a = Math.hypot(P.x - s.x - .5, P.z - s.y - .5); if (!s.q) return a; const [x, z] = spotAt(s); return Math.min(a, Math.hypot(P.x - x, P.z - z) + .25); };
const ACT_R = 1;   // 互動距離（公尺）：門、搜索點、營火、床與沙發、地上的東西（pickui.js 的 PICK_R）都一樣（主人 2026-12-14：全部統一成 1 公尺）
const chased = () => Z.some(e => !e.dead && e.state === 'chase');
// 身邊不只一樣可以互動時，按互動鈕跳清單讓玩家選（主人 2026-12-14；床邊有床頭櫃、門邊有櫃子時不好對到要的那一個）。
// 例外：有敵人在追的時候直接做最近的那一個（多半是關門），逃命時不用選；身上有急救包、旁邊有瀕死的隊友時直接救
const actMenu = () => actList.length > 1 && actList[0].dist >= 0 && !chased();
const actLabel = () => !actTarget ? '' : actMenu() ? `互動：身邊 ${actList.length} 樣` : actTarget.label;   // 互動鈕上要寫的字
$('bAct').onclick = async () => {
  audio(); if (!actTarget || paused || P.dead) return;
  if (!actMenu()) return doAct(actTarget);
  const L = actList.slice(); // 點了馬上做（不等下一輪）。清單開著時時間照走：點的那一樣如果已經變了（門被別人開關過、東西被撿走），就不做，免得做出相反的事。
  // 用東西本身認（ref），不靠文字：兩台都叫「烘衣機」不會點到另一台；營火那一列的剩餘時數會跳，不算變了（PR #37 第二次審查）
  choice('互動', '', L.map((a, i) => [i, a.label]), '關閉', true, k => { if (k == null || P.dead) return; const t = L[+k], a = actList.find(x => x.k === t.k && x.ref === t.ref && (t.k === 'camp' || x.label === t.label)); if (a) doAct(a); else log('那邊的情況變了，再按一次。', '#c8b898'); });
};
async function doAct(a) {
  if (a.k === 'rev') return startRev(a.R);
  if (a.k === 'door' && a.d.o.locked) { play('door_locked', .9);   /* 鎖門聲：主人提供的 D_GACHA.WAV（2026-12-15） */ if (/鎖纏|鐵鍊|門鏈/.test(a.d.o.lockText || '')) play('chain', .7, undefined, undefined, { delay: .12 }); makeNoise(P.x, P.z, 1.2); log(a.d.o.lockText || `${a.d.o.name || '門'}鎖著。`, '#c8b898'); }
  else if (a.k === 'door') { const d = a.d; if (d.open && Math.hypot(P.x - d.x - .5, P.z - d.y - .5) < .45) return; d.open = !d.open; applyDoors();
    if (MP.client) { const i = DOORS.indexOf(d); MP.doorHold.set(i, performance.now() + 900); mpOut(['door', i, d.open ? 1 : 0]); } play(d.open ? 'door_open' : 'door_close', .9); log(d.open ? `你推開了${d.o.name || '門'}。` : `你把${d.o.name || '門'}關上。`); makeNoise(P.x, P.z, 2.5); }
  else if (a.k === 'spot') { if (P.srch || P.healT > 0) return; P.srch = { k: 'spot', s: a.s, f: F.id, i: SPOTS.indexOf(a.s), t: 0, dur: ST.searchT(SEARCH_T) * FT.workK() }; play(srchSnd(a.s.o), .8); makeNoise(P.x, P.z, 2); }
  else if (a.k === 'reread') { if (P.srch || P.healT > 0) return; await card(a.s.name, a.s.text); }
  else if (a.k === 'rest') restMenu();
  else if (a.k === 'sink') sinkDrink();
  else if (a.k === 'cook') cookMenu();
  else if (a.k === 'fill') sinkFill();
  else if (a.k === 'camp') campFeed(a.c);
  else if (a.k === 'gi') openPick();   // 拾取清單（T-029）：列出身邊的東西，點哪一樣撿哪一樣
  else if (a.k === 'stairs' && MP.client) { log('目前由房主帶隊換樓層：請房主走到樓梯。', '#e0a46a'); }
  else if (a.k === 'stairs' && a.s.block) log(a.s.block, '#c8b898');
  else if (a.k === 'stairs' && s_isFloor(a.s)) { const s = a.s, down = floorNum(s.to) < floorNum(F.id); await enterFloor(s.to, s.ax, s.az, s.text ? s.text : (down ? `你踩著積灰的樓梯往下走，來到${FLOORS[s.to].name}。` : `你往上走，來到${FLOORS[s.to].name}。`) + (s.oneWay ? s.oneWay : '')); }
  else if (a.k === 'stairs') { const s = a.s; play('stairs', .8); await card(s.v === 'ladder' ? '防火梯 → 屋頂' : '地鐵站', s.v === 'ladder' ? '你爬上屋頂，在雨裡穿過兩棟樓，從另一頭的防火梯爬下來，落在第七街。' : '你走下樓梯，摸黑穿過月台，從 4 號出口爬回地面。'); P.x = s.ax; P.z = s.az; for (const c of fogC.keys()) fogC[c] = 0; }
};

/* =============== 休息與營火（T-024 第二個 PR；規則與數值在 rest.js） =============== */
let closeP = 1, closeV = 0, closeAt = 0;   // 躺下時闔眼的進度（1＝闔好了或沒在闔）；closeAt：開始闔眼的時間（現實時間，PR #39：照畫面張數算時，畫面卡的手機會拖很長）
let ffMute = false, faintV = 0, fainted = false, wakeV = 0, wakeP = 1, wakeHard = false, darkLast = '';   // wakeP：睜眼的進度（1＝已經睜開）；wakeHard：是不是被驚醒
// 快轉的條件：單人＝自己在睡；連線＝還站著的人全都躺下了（由房主快轉，隊友的時間跟著房主跳）
const asleep = u => !!u.sleep && !u.sleep.closing;   // 還在闔眼的不算睡著（不快轉、不算進全隊都躺下）
function ffOn() { if (MP.client) return false; if (!MP.started) return asleep(P); const a = [P, ...MP.R.values()].filter(u => !u.dead && !u.out); return a.length > 0 && a.every(asleep); }
// 這一層的床、沙發（地圖物件的座標從 1 開始，佔 w×h 格）
// 洗手台（T-031）：每一層的 sink 物件；直接喝（沒消毒，感染）或用空瓶裝水帶走
const boxOf = o => { const q = RECT.get(o); return q ? { x0: q[0], z0: q[1], x1: q[2], z1: q[3] } : { x0: o.x - 1, z0: o.y - 1, x1: o.x - 1 + (o.w || 1), z1: o.y - 1 + (o.h || 1) }; };   // 家具實際佔的範圍
const SINKC = {};
const sinkSpots = () => SINKC[F.id] || (SINKC[F.id] = F.objects.filter(o => o.kind === 'sink').map(o => ({ o, name: o.name || '洗手台', ...boxOf(o) })));
function sinkNear() { let best = null; for (const s of sinkSpots()) { const cx = clamp(P.x, s.x0, s.x1), cz = clamp(P.z, s.z0, s.z1), d = Math.hypot(P.x - cx, P.z - cz); if (d <= ACT_R && los(P.x, P.z, cx, cz) && (!best || d < best.d)) best = { ...s, d }; } return best; }
function sinkDrink() {
  if (P.healT > 0 || P.srch) return; if (FD.HT.thi >= 100) return log('你不渴。', '#e0a46a');
  closeBag(); P.healT = P.healMax = FD.SINK.t; P.healId = 'sink'; play('water', .5); makeNoise(P.x, P.z, 1.5); log(`你轉開水龍頭，用手捧著喝……（${FD.SINK.t} 秒，不能移動）`);
}
function sinkFill() {
  if (P.healT > 0 || P.srch) return; const got = [];
  for (const [b, w] of Object.entries(FD.SINK.fill)) { const n = invCount(b); if (!n) continue; invTake(b, n); const k = invAdd(w, n); if (k < n) dropRaw(w, n - k, 0); got.push(`${ITEMS[w].name} ×${n}`); }
  if (!got.length) return; play('water', .5); makeNoise(P.x, P.z, 1.5); log(`你把空瓶都裝滿了自來水：${got.join('、')}。水沒有消毒過。`, '#c8b898'); if (bagOpen()) renderBag();
}
const RESTC = {};
const restSpots = () => RESTC[F.id] || (RESTC[F.id] = F.objects.filter(o => o.kind === 'bed' || o.kind === 'sofa').map(o => ({ place: o.kind, name: o.name || RT.REST.placeName[o.kind], ...boxOf(o) })));
// 現在可以睡在哪裡：身邊的床優先，再來沙發，都沒有就是地板
function restPlace() {
  let best = null;
  for (const s of restSpots()) { const d = Math.hypot(P.x - clamp(P.x, s.x0, s.x1), P.z - clamp(P.z, s.z0, s.z1)); if (d > RT.REST.reach || !los(P.x, P.z, clamp(P.x, s.x0, s.x1), clamp(P.z, s.z0, s.z1))) continue; if (!best || (s.place === 'bed') > (best.place === 'bed') || (s.place === best.place && d < best.d)) best = { ...s, d }; }
  return best || { place: 'floor', name: '地板', d: 0 };
}
// 有選項的卡片（跟 card 共用同一個外框）：回傳選了哪一個，按取消回傳 null
// live：跟背包、拾取清單一樣，打開時角色停下、時間照走（單人也不暫停）；第一個選項在電腦上按 E 就選（連按兩下 E＝直接做最近的那一樣）
let choiceDone = null;   // 有選項的卡片開著時，從外面關掉它用（換樓層）
function choice(title, body, opts, cancel = '取消', live = false, onPick) { paused = true; listUp = live; return new Promise(r => { $('ch').textContent = title; $('cb').innerHTML = (body ? body.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('') : '') + opts.map(([k, t], i) => `<button data-k="${k}"${live && !i ? ' data-first' : ''}>${esc(t)}</button>`).join(''); $('cx').textContent = cancel; $('card').hidden = false;
  const done = k => { choiceDone = null; $('card').hidden = true; paused = false; listUp = false; last = performance.now(); onPick?.(k); r(k); }; choiceDone = done; $('cx').onclick = () => done(null); $('cb').querySelectorAll('button').forEach(b => { b.onclick = () => done(b.dataset.k); }); }); }
const restWhy = () => P.healT > 0 || P.srch || P.rev || P.fixT > 0 ? '先把手上的事做完。' : RT.blocked(P, Z);
async function restMenu() {
  if (!started || P.sleep || switching || !$('card').hidden || bagOpen() || pickOpen() || charOpen() || equipOpen() || setOpen()) return;
  closeDD(); const pl = restPlace(), fire = pl.place === 'floor' && RT.nearFire(camps(), P.x, P.z, RT.CAMP.warm), why = restWhy(), k = RT.placeK(pl.place, fire);
  const where = pl.place === 'floor' ? (fire ? '營火旁的地板' : '地板') : `${pl.name}（${RT.REST.placeName[pl.place]}）`;
  const line = kd => { const R = RT.REST[kd]; return `${R.name}：${R.h} 小時，疲勞 −${Math.round(RT.recover(kd, pl.place, fire))}%`; };
  let body = `地點：${where}，恢復 ×${k}${pl.place === 'floor' ? '，醒來會痠痛一陣子' : ''}。疲勞 ${Math.floor(FT.TIRED.v)}%（${FT.tier().name}），第 ${FT.clockOf().day} 天 ${FT.hhmm()}。`;
  body += '\n\n' + (why || '小睡淺眠，有東西走近就醒；深睡要等撞門或被打到才醒。睡著時外面的東西照樣在走動。' + (MP.started ? '連線：還站著的人全都躺下才會快轉。' : ''));
  const kd = await choice('休息', body, why ? [] : [['nap', line('nap')], ['deep', line('deep')]], why ? '知道了' : '取消');
  if (!kd || P.sleep || P.dead) return; const w2 = restWhy(); if (w2) { log(w2, '#e0a46a'); return; }
  startRest(kd, pl, fire);
}
function startRest(kind, pl = restPlace(), fire = pl.place === 'floor' && RT.nearFire(camps(), P.x, P.z, RT.CAMP.warm)) {
  if (P.sleep || P.dead) return;
  P.sleep = RT.begin(kind, pl.place, fire); paused = true; stick.L = stick.R = null; aim.on = false; aim.tgt = null; P.burst = 0; P.relT = 0; P.fixT = 0; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none');
  if (MP.client) mpOut(['chr', SV.devId(), packChar()]);   // 隊友：躺下那一刻的角色送給房主，全隊都躺下時一起存
  DRM.length = 0; rainS = FT.NOW.s; $('slpH').innerHTML = '';
  P.sleep.closing = true; closeP = 0; closeAt = performance.now();   // 先慢慢闔上眼，闔上了才變黑畫面（主人 2026-12-15）
  wakeV = 0; wakeP = 1; slpHud(); log(pl.place === 'floor' ? '你靠著背包躺下，閉上眼睛。' : `你在${pl.name}上躺下，閉上眼睛。`);
}
// startled：被驚醒（畫面慢慢亮起、有幾秒動作遲鈍）；自己睡飽或自己起來就沒有
function wakeUp(startled, msg) {
  const S = P.sleep; if (!S) return; P.sleep = null; $('slp').hidden = true; closeP = 1; closeV = 0; if ($('card').hidden && !bagUp) paused = false; last = performance.now();
  const r = RT.wake(S, startled); RT.afterTick(0);   // 驚醒的遲鈍在醒來那一刻就生效（PR #39：原本要等下一張畫面）
  const hh = Math.floor(r.hours + 1e-6), mm = Math.floor((r.hours - hh) * 60 + 1e-6); wakeP = 0; wakeHard = !!startled; wakeV = 1;
  log(`${msg}睡了 ${hh} 小時 ${mm} 分，疲勞 ${Math.round(r.from)}% → ${Math.round(r.to)}%。`, startled ? '#e0a46a' : '#9fc79a');
  if (r.sore) log('地板太硬，你全身痠痛。（瞄準線暫時變粗）', '#e0a46a');
}
$('slpX').onclick = () => wakeUp(false, '你撐著坐起來。');
$('ddRest').onclick = () => { audio(); restMenu(); };
// 半夢半醒聽到的動靜（主人 2026-12-15 選）：黑畫面上最多 3 句，舊的慢慢淡掉
const DRM = []; let rainS = 0;
function dream(t) { if (!t || !P.sleep) return; const now = performance.now(); if (DRM.some(d => d.t === t && now - d.at < RT.DREAM.same * 1000)) return;
  DRM.push({ t, at: now }); while (DRM.length > RT.DREAM.max) DRM.shift(); drawDream(); }
function drawDream() { const now = performance.now(); for (let i = DRM.length - 1; i >= 0; i--) if (now - DRM[i].at > RT.DREAM.life * 1000) DRM.splice(i, 1);
  $('slpH').innerHTML = DRM.map(d => `<p style="opacity:${(1 - .75 * (now - d.at) / (RT.DREAM.life * 1000)).toFixed(2)}">${esc(d.t)}</p>`).join(''); }
// 睡覺時的黑畫面上那兩行字
function slpHud() {
  if (!P.sleep) return; const S = P.sleep, left = Math.max(0, S.end - FT.NOW.s) / 3600, fast = MP.client ? MP.ff : ffOn();
  if (rainOn && FT.NOW.s - rainS >= RT.DREAM.rainEvery) { if (rainS) dream(RT.rainLine(INDOOR)); rainS = FT.NOW.s; } drawDream();
  $('slpT').textContent = `第 ${FT.clockOf().day} 天 ${FT.hhmm()}`;
  let t = `${RT.REST[S.kind].name}，還要睡 ${left.toFixed(1)} 小時。疲勞 ${Math.floor(FT.TIRED.v)}%`;
  if (MP.started && !fast) { const a = [P, ...MP.R.values()].filter(u => !u.dead && !u.out); t += `\n等隊友也躺下（${a.filter(u => u.sleep).length}/${a.length} 人），在那之前時間照常走。`; }
  $('slpS').textContent = t;
}
// —— 營火 ——（每一層各自記在 FST[樓層].camps；連線時由房主記著，跟地上物品一起同步）
let CID = 1;
const camps = () => FST[F.id]?.camps || [];
const campAt = (x, z, r) => camps().find(c => Math.hypot(c.x - x, c.z - z) <= r);
const campLit = (x, z) => camps().some(c => c.on && Math.hypot(c.x - x, c.z - z) <= RT.CAMP.lit && los(c.x, c.z, x, z));
// 新增或更新這一層的一堆營火（只會用在目前這一層）
function campSet(id, x, z, until) {
  const st = FST[F.id]; let c = st.camps.find(c => c.id === id); if (c) { c.until = until; return c; }
  CID = Math.max(CID, id + 1); c = { id, x, z, until, on: null, lureS: 0, fl: [], L: { x, y: .7, z, col: new THREE.Color(1, .55, .2), int: 12, range: 7, k: 'fire', ph: Math.random() * 9 } };
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let i = 0; i < 5; i++) box(.5, .08, .1, M(0x24160c, { roughness: 1, emissive: 0x401000, emissiveIntensity: .5 }), 0, i > 2 ? .08 : 0, 0, g).rotation.y = i * 1.25;
  for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.55, .8), flameMat()); m.position.set(i ? .08 : -.05, .42, i ? -.06 : .05); FLAMES.push(m); g.add(m); c.fl.push(m); }
  c.m = g; st.act.add(g); st.camps.push(c); return c;
}
// 生火（背包按「生火」蹲完那幾秒之後）：放在面前一步；面前是牆就放腳邊
function campBuild() {
  let x = P.x + P.fx * .7, z = P.z + P.fz * .7; if (solidAt(Math.floor(x), Math.floor(z)) || !los(P.x, P.z, x, z)) { x = P.x; z = P.z; }
  if (MP.client) mpOut(['camp', r2(x), r2(z)]); else campSet(CID, r2(x), r2(z), FT.NOW.s + RT.CAMP.burnH * 3600);
  play('fire_on', .8); makeNoise(P.x, P.z, 2); return `火點起來了。一份木柴大約燒 ${RT.CAMP.burnH} 小時。火光會把遠處的東西引過來。`;
}
function campFeed(c) {
  const on = RT.burning(c);
  if (!invCount(RT.CAMP.fuel)) return log(on ? '你身上沒有木柴可以添。' : '火熄了。要有木柴和打火機才能重新點燃。', '#e0a46a');
  if (!on && !invCount(RT.CAMP.tool)) return log('火熄了，沒有打火機點不起來。', '#e0a46a');
  invTake(RT.CAMP.fuel, 1); if (MP.client) mpOut(['campF', c.id]); RT.addFuel(c); play('wood_add', .8); if (!on) play('fire_on', .8, undefined, undefined, { delay: .7 });
  log(on ? `你添了一份木柴。（還能燒 ${RT.hoursLeft(c).toFixed(1)} 小時）` : '你把火重新點了起來。', '#9fc79a');
}
// 房主收到隊友生火、添柴
/* =============== 存檔與讀檔（T-024 第三個 PR，主人 2026-12-15 選：存完整世界、躺下那一刻存、主頁點卡片時先問、沒來的隊友角色凍結） =============== */
// 資料的整理在 save.js；這裡負責從遊戲裡收集、再放回去
let LOADED = null, CONT = null, ffWas = false;   // LOADED：最近一份存檔（沒來的隊友要從這裡帶過去）；CONT：這一局是讀檔開始的
const r2s = v => Math.round(v * 100) / 100;
const myName = () => MP.started ? MP.name : CONT ? CONT.team[CONT.host].name : BD.charName();
function packChar() { return { attr: { ...ST.CHAR.attr }, xp: { xp: XV.XP.xp, spent: XV.XP.spent }, hp: Math.round(P.hp), infect: P.infect || 0, hurtLimb: P.hurtLimb || 0, painT: Math.max(0, P.painT || 0), fat: FT.TIRED.v, thi: FD.HT.thi, hun: FD.HT.hun, dThi: FD.HT.dThi, dHun: FD.HT.dHun, soreS: RT.AFTER.soreS, inv: SV.packInv(INV) }; }
function loadChar(c) {
  for (const k of ST.ATTRS) ST.CHAR.attr[k] = Math.max(0, Math.floor(+c.attr[k]) || 0);
  XV.XP.xp = Math.max(0, c.xp.xp); XV.XP.spent = Math.max(0, c.xp.spent); applyAttrs();
  SV.unpackInv(INV, c.inv, id => !!ITEMS[id]); if (bagOpen()) renderBag();
  P.hp = clamp(Math.round(c.hp), 1, P.mhp); P.infect = clamp(+c.infect || 0, 0, 100); P.hurtLimb = c.hurtLimb || 0; P.painT = Math.max(0, +c.painT || 0); P.bleed = 0; P.st = 100;
  FT.TIRED.v = clamp(+c.fat || 0, 0, 100); FD.reset(typeof c.thi === 'number' ? clamp(c.thi, 0, 100) : FD.NEEDS.start, typeof c.hun === 'number' ? clamp(c.hun, 0, 100) : FD.NEEDS.start); FD.HT.dThi = FD.HT.thi <= 0 ? Math.max(0, +c.dThi || 0) : 0; FD.HT.dHun = FD.HT.hun <= 0 ? Math.max(0, +c.dHun || 0) : 0; needS = FT.NOW.s;   // 舊存檔沒有飢渴：當成開場的值；見底的計時也讀回來（審查）
  RT.AFTER.soreS = typeof c.soreS === 'number' ? c.soreS : -1; RT.AFTER.grogT = 0;
  xpHud(); setGunLook();
}
// 一層的樣子：敵人（位置、血量、死活）、搜過的點、地上的東西、營火、門（開關、壞掉、撞過幾下）、看過的地方
function packFloor(id) {
  const st = FST[id], c = cacheOf(id); if (!st || !c) return PEND[id] || null;
  return { z: (id === F.id ? Z : st.z).map(e => [e.type, r2s(e.x), r2s(e.z), Math.round(e.hp), e.mhp, e.dead ? 1 : 0, e.variant, e.name, e.state, e.armor || 0, e.mag || 0, r2s(e.fx), r2s(e.fz)]),
    sd: st.spots.map(s => s.done ? 1 : 0).join(''), gi: st.gi.map(g => [g.gid, g.id, g.n, g.mag ?? null, g.x, g.z, g.st || 0]), cf: st.camps.map(c => [c.id, c.x, c.z, Math.round(c.until)]),
    dr: c.DOORS.map(d => [d.broken ? 2 : d.open ? 1 : d.cracked ? 3 : 0, d.hp ?? null]), ...(c.PANES.some(p => p.broken) ? { pn: c.PANES.map(p => p.broken ? 1 : 0).join('') } : {}), seen: st.seen ? SV.rle(st.seen) : '', bs: c.BLD.map((b, i) => b.seen ? i : -1).filter(i => i >= 0) };
}
function restoreEnemies(list) {
  for (const a of list || []) { const [type, x, z, hp, mhp, dead, variant, name, state, armor, mag, fx, fz] = a; if (!EDEF[type]) continue;
    const e = spawnEnemy(type, x, z, { variant, state: state === 'wander' || state === 'idle' ? state : undefined });   // 躺下時附近沒有察覺到你的敵人；其他狀態（追擊、查看）要有目標，讀回來一律從頭開始
    e.hp = hp; e.mhp = mhp; if (name) e.name = name; e.armor = armor; e.mag = mag; if (fx || fz) { e.fx = fx; e.fz = fz; }
    if (dead) { e.dead = true; e.deadT = 99; e.moveSpeed = 0; e.burstDone = true; } }   // 屍體直接躺著，孵化者不會再爆一次
}
function restoreFloor(st, p) {
  for (let i = 0; i < (p.sd || '').length; i++) if (p.sd[i] === '1') spotDone(F.id, i);
  for (const a of p.gi || []) if (ITEMS[a[1]]) giAdd(F.id, { gid: a[0], id: a[1], n: a[2], mag: a[3] ?? undefined, x: a[4], z: a[5], st: a[6] || 0 });
  for (const a of p.cf || []) campSet(a[0], a[1], a[2], a[3]);
  (p.dr || []).forEach((v, i) => { const d = DOORS[i]; if (!d) return; if (v[1] != null) d.hp = v[1]; if (v[0] === 2) breakDoor(d, null, true); else { if (v[0] === 3) { d.cracked = true; doorLook(d); } d.open = v[0] === 1; d.a = d.open ? 1 : 0; } }); applyDoors(); for (let i = 0; i < (p.pn || '').length; i++) if (p.pn[i] === '1' && PANES[i]) breakPane(PANES[i], true);
  const sn = SV.unrle(p.seen, W * FV * H * FV); if (sn) st.seen = sn; for (const i of p.bs || []) if (BLD[i]) BLD[i].seen = 1;
}
// 存檔：單人躺下那一刻；連線是全隊都躺下、開始快轉那一刻（隊友躺下時把自己的角色送給房主）
function saveGame() {
  if (MP.client || P.dead || !started) return false;
  const fl = { ...PEND }; for (const id of Object.keys(FST)) { const p = packFloor(id); if (p) fl[id] = p; }
  const me = SV.devId(), live = { [me]: { name: myName(), x: r2s(P.x), z: r2s(P.z), f: F.id, ch: packChar() } };
  if (MP.started) for (const R of MP.R.values()) { if (!R.dev) continue;
    if (R.dead || R.out) { live[R.dev] = null; continue; }   // 瀕死、死亡的隊友不存：背包已經掉在地上了，下次用新角色
    const c = R.ch || LOADED?.team?.[R.dev]?.ch; if (c) live[R.dev] = { name: R.name, x: r2s(R.x), z: r2s(R.z), f: R.f, ch: c }; }
  const team = SV.mergeTeam(LOADED?.team, live); for (const [k, v] of Object.entries(live)) if (!v) delete team[k];
  const s = { v: SV.VER, at: Date.now(), t: Math.round(FT.NOW.s), f: F.id, host: me, team, fl, sighted: [...sighted], gid: GID, cid: CID };
  LOADED = s; const ok = SV.write(s);
  if (ok && !saveGame.quiet) { log('（已存檔）', '#8a8a80'); hostOut(['log', '（房主的手機存好檔了）', '#8a8a80']); }
  return ok;
}
// 隊友躺下時送來的角色（房主收）：全隊已經在睡就馬上補存一次
function teamChar(R, dev, ch) { if (!R || typeof dev !== 'string' || !SV.validChar(ch)) return; R.dev = dev; R.ch = ch; if (ffOn()) { saveGame.quiet = true; try { saveGame(); } finally { saveGame.quiet = false; } } }
// 連線讀檔：隊友的裝置編號有凍結中的角色就交給他（同一個角色只給一個人；同一個人重連拿到同一筆）
const CLAIMED = new Map();
// 斷線重連會換一個連線編號：原本認領的那個人已經不在了，就讓同一台裝置重新認領；拿最新一次存檔裡的那一筆（PR #39 審查）
function claimFor(id, dev) { if (!LOADED || !dev) return null; const was = CLAIMED.get(dev); if (was && was !== id && MP.R.has(was)) return null;
  const e = SV.claim(LOADED, dev, new Set()); if (!e) return null; CLAIMED.set(dev, id); return e; }
// 讀檔：丟掉開場那一層，照存檔把世界與角色放回去
function loadWorld(S) {
  clearHazards();
  for (const id of Object.keys(FST)) { const st = FST[id]; for (const e of id === F.id ? Z : st.z) { e.mesh.removeFromParent(); e.bar.removeFromParent(); } for (const g of st.gi) g.m.removeFromParent(); scene.remove(st.act); delete FST[id]; }
  Z.length = 0; PEND = { ...S.fl }; LOADED = S;
  FT.NOW.s = S.t; GID = Math.max(GID, S.gid || 1); CID = Math.max(CID, S.cid || 1); for (const t of S.sighted || []) sighted.add(t);
  const me = S.team[S.host], fid = FLOORS[S.f] ? S.f : START_FLOOR;
  scene.remove(ROOT); dropChunks(); setFloor(FLOORS[fid]); scene.add(ROOT); if (rainOn) rainLoop(true, INDOOR); const st = useFloorState(); allocFog(st);
  P.x = me.x; P.z = me.z; camT.set(P.x, 0, P.z); skyLight(); loadChar(me.ch);
  vision(); for (let i = 0; i < fogC.length; i++) fogC[i] = Math.max(fogC[i], fogT[i]); fogStep(0);
  log(`第 ${FT.clockOf().day} 天 ${FT.hhmm()}。你回到上次躺下的地方。`, '#9fc79a');
}
function hostCamp(ev) { if (ev[0] === 'camp') campSet(CID, ev[1], ev[2], FT.NOW.s + RT.CAMP.burnH * 3600); else { const c = camps().find(c => c.id === ev[1]); if (c) RT.addFuel(c); } }
// 每張畫面：火焰與光跟著「還在不在燒」開關；火光把看得到火的敵人引過來（房主算）
function campTick() {
  for (const c of camps()) {
    const on = RT.burning(c);
    if (on !== c.on) { if (c.on && !on && Math.hypot(c.x - P.x, c.z - P.z) < 8) log('營火熄了。', '#c8b898'); c.on = on; for (const m of c.fl) m.visible = on; const i = LIGHTS.indexOf(c.L); if (on && i < 0) LIGHTS.push(c.L); else if (!on && i >= 0) LIGHTS.splice(i, 1); }
    if (on && !MP.client && FT.NOW.s >= c.lureS) { c.lureS = FT.NOW.s + RT.CAMP.lureEvery; const R = RT.lureR(FT.clockOf().hour, INDOOR);
      for (const e of Z) if (!e.dead && Math.hypot(e.x - c.x, e.z - c.z) <= R && los(c.x, c.z, e.x, e.z)) hearNoise(e, c.x, c.z, R / (e.t.hear || 1)); }
  }
}

/* =============== 遊戲迴圈 =============== */
let qChecked = false, qN = 0, last = performance.now(), visT = 0, uiT = 0, stepT = 0, won = false, frames = 0, fpsT = 0, fps = 0, started = false, ready = false;
const PITCH_TAN = 1.25 / Math.SQRT2;
let GT = 0;
function update(dt, now) {
  GT += dt; RT.afterTick(dt);
  if (P.sleep) { if (P.dead) wakeUp(true, '');   // 小睡是淺眠：有東西走近就醒
    else if (P.sleep.kind === 'nap' && RT.napWake(P, Z)) wakeUp(true, '有東西靠近，你驚醒了。'); }
  // —— 玩家 ——
  let mx = 0, mz = 0, mag = 0;
  if (stick.L) { [mx, mz] = scr2w(stick.L.x, stick.L.y); mag = Math.hypot(stick.L.x, stick.L.y); }
  const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), ky = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (kx || ky) { [mx, mz] = scr2w(kx, ky); const l = Math.hypot(mx, mz); mx /= l; mz /= l; mag = keys.ShiftLeft || keys.ShiftRight ? 1 : .8; }
  if (paused) mag = 0;   // 打開背包（單人也一樣）、連線時看卡片：世界不停，但角色停下
  if (mouse.on && aim.on && !stick.R) mouseAim();
  if (mouse.hip > 0) { mouse.hip -= dt; if (mouse.hip <= 0 && !mouse.rmb) { if (P.burst > 0) mouse.hip = .05; else aimOff(); } }
  if (stick.R) { const [ax, az] = scr2w(stick.R.x, stick.R.y), l = Math.hypot(ax, az); if (l > .3) { aim.rx = ax / l; aim.rz = az / l; } }
  // 瞄準輔助：搖桿只要大致指向敵人就鎖定，槍口自動對準；沒有敵人時才是自由瞄準
  if (aim.on) { const t = pickTarget(); retarget(t);
    if (t) { const dx = t.x - P.x, dz = t.z - P.z, l = Math.hypot(dx, dz) || 1; aim.dx = dx / l; aim.dz = dz / l; } else { aim.dx = aim.rx; aim.dz = aim.rz; } }
  // 倒地／被抱住／被夾住
  P.downT = Math.max(0, P.downT - dt); P.rootT = Math.max(0, P.rootT - dt);
  // 掙扎：被抱住時左搖桿（或 A、D）往左右推過一半，每換一次邊算掙扎一下（第一次推不算，要甩回來才算）
  { const hx = stick.L ? stick.L.x : kx, side = hx >= .5 ? 1 : hx <= -.5 ? -1 : 0;
    if (P.grabT > 0) { if (side && side !== P.wig) { if (P.wig) struggle(); P.wig = side; } } else P.wig = 0;
    P.freeT = Math.max(0, P.freeT - dt); }
  const grab0 = P.grabT > 0;   // 這張畫面開始時有沒有被抱住（一開始就被抱住、這張畫面就鬆開，也要算「剛掙脫」）
  if (P.grabT > 0) { P.grabT -= dt * .15; if (!P.grabBy || P.grabBy.dead || P.grabT <= 0) { if (P.grabBy?.dead) log('抱住你的感染者鬆開了。', '#9fc79a'); P.grabT = 0; P.grabBy = null; } }
  // 剛掙脫的保護：不管是掙扎、自然鬆開還是敵人放手，只要這一刻從「被抱住」變成「沒被抱住」，0.6 秒內切換不換武器（審查員回報：原本只有最後一下掙扎剛好扣到 0 才有保護）
  if ((P.wasGrab || grab0) && P.grabT <= 0) P.freeT = .6; P.wasGrab = P.grabT > 0;
  srchUpdate(dt, mag > .12); revUpdate(dt, mag > .12); pickTick();
  if (P.out) { const R = [...MP.R.values()].find(R => !R.dead && R.f === F.id); if (R) { P.x = R.x; P.z = R.z; P.fx = R.fx; P.fz = R.fz; } }   // 死亡：觀戰，鏡頭與視野跟著一位還活著的隊友
  const busy = P.healT > 0 || P.dead || P.downT > 0 || P.grabT > 0 || P.rootT > 0 || !!P.sleep;
  let sp = 0; P.run = false;   // P.run：這一刻是不是在跑（人物動作、連線的隊友看這個，不看速度：很累時跑步的速度比平常走路快不了多少）
  if (mag > .12 && !busy) {
    const run = mag > .92 && !aim.on && !P.sneak && P.st > 5 && !P.winded && P.hurtLimb !== 'leg';
    sp = P.sneak ? .55 : aim.on ? .5 : run ? 1.75 : .95 * Math.min(1, mag / .8);
    sp *= (P.hurtLimb === 'leg' ? .7 : 1) * (P.dazeT > 0 ? .5 : 1) * (inGoo() ? .7 : 1) * (run ? 1 : FT.moveK());   // 疲勞只拖慢走路；跑步速度不變，差別在體力掉得快（主人 2026-12-14）
    P.run = run; if (run) { P.st = Math.max(0, P.st - 14 * FT.stamK() * dt);   // 疲勞：越累跑步越耗體力（T-024）
      if (P.st <= 5) { P.winded = true; log('你喘不過氣，跑不動了。', '#e0a46a'); } }   // 跑到沒體力：改成走路，體力回到 WINDED 才能再跑。原本按著不放會在跑和走之間一張一張跳，體力卡在 5 回不上來（主人 2026-12-14 回報）
    const l = Math.hypot(mx, mz); moveUnit(P, mx / l * sp * dt, mz / l * sp * dt);
    if (!aim.on) { P.fx += (mx / l - P.fx) * Math.min(1, dt * 12); P.fz += (mz / l - P.fz) * Math.min(1, dt * 12); }
    stepT -= dt * sp; if (stepT <= 0) { stepT = .55; play(stepSnd(), run ? .6 : P.sneak ? .2 : .4); makeNoise(P.x, P.z, run ? 5 : P.sneak ? .9 : 2.2); }
  } else if (mag > .12 && P.dead && !P.out && MP.started) {   // 瀕死（T-022）：只能慢慢爬
    sp = RS.REV.crawl; const l = Math.hypot(mx, mz); moveUnit(P, mx / l * sp * dt, mz / l * sp * dt);
    P.fx += (mx / l - P.fx) * Math.min(1, dt * 4); P.fz += (mz / l - P.fz) * Math.min(1, dt * 4);
    stepT -= dt * sp; if (stepT <= 0) { stepT = .55; makeNoise(P.x, P.z, .9); }
  }
  if (!P.run) P.st = Math.min(100, P.st + (P.painT > 0 ? 15 : 9) * (P.hurtLimb === 'torso' ? .5 : 1) * dt);
  if (aim.on) { P.fx += (aim.dx - P.fx) * Math.min(1, dt * 16); P.fz += (aim.dz - P.fz) * Math.min(1, dt * 16); }
  const fl = Math.hypot(P.fx, P.fz) || 1; P.fx /= fl; P.fz /= fl;
  // 瞄準線寬度（T-019，主人 2026-12-12 定案）：在移動就勻速張回最寬；站著瞄準時勻速縮到最細（最多到合完，不會因為瞄得久就連續好幾槍爆頭）；
  // 站著沒瞄準：比腰射寬的照樣勻速縮回腰射，比腰射細的在 AIM.drop 秒內放回腰射（還有子彈沒射出去時先不放，不然放開右搖桿那一槍會少了合完）
  { const w = W0(); if (!w) aim.t = 0; else { const cap = aimFull(w), lo = aimLo(w);
    if (sp > .05) aim.t = Math.max(lo, Math.min(aim.t, cap) - dt * (cap - lo) / AIM.open);
    else if (aim.on) aim.t = Math.min(cap, aim.t + dt / FT.slowK());   // 疲勞：合得慢（T-024）
    else if (aim.t < 0) aim.t = Math.min(0, aim.t + dt);
    else if (P.burst <= 0) aim.t = Math.max(0, aim.t - dt * cap / AIM.drop); } }
  FT.advance(dt); if (P.winded && P.st >= WINDED) P.winded = false;
  if (P.sleep) { if (RT.restTick(P.sleep)) wakeUp(false, '你睡飽了。'); }   // 睡覺：不累積疲勞，照睡了多久恢復（T-024 第二個 PR）
  else if (!P.dead) tiredMsg(FT.tire(dt, P.run ? 'run' : sp > .05 ? 'move' : ''));
  // 飢餓與口渴（T-031）：醒著照這張畫面的遊戲時間算；睡著時照時鐘實際跳了多少算（連線的隊友睡覺時，時鐘是跟著房主一下跳好幾小時）
  { const gs = P.sleep ? Math.min(43200, Math.max(0, FT.NOW.s - needS)) : dt * FT.TIME.scale; needS = FT.NOW.s;
    if (!P.dead && started) { const r = FD.tick(gs, P.sleep ? '' : P.run ? 'run' : sp > .05 ? 'move' : '', !!P.sleep); needMsg(r.up); if (r.hp) starve(r.hp, r.why); } }
  // 短暫失神：只在「撐不住了」，每 60 秒眼前黑一下（主人 2026-12-14 選）
  faintV = RT.faintTick(dt, !P.dead && !P.sleep && FT.tierIx() === FT.TIERS.length - 1); if (faintV >= 1 && !fainted) log('你的眼皮撐不住，闔上了一下。', '#e06a5a'); fainted = faintV >= 1;   // 時間與疲勞（T-024）；連線的隊友自己先往前算，房主的畫面訊息送來再對時
  P.moveSpeed = sp; P.bolt = Math.max(0, P.bolt - dt); P.punchCd = Math.max(0, P.punchCd - dt); P.punchT = Math.max(0, P.punchT - dt); P.hurtT = Math.max(0, P.hurtT - dt);
  // 武器：連發、拉槍機／泵動、換槍、後座回穩、裝填
  { const w = W0() || {};
    for (const k in INV.heat) INV.heat[k] = Math.max(0, INV.heat[k] - JM.JAM.cool * dt);   // 槍管散熱（T-020）
    if (P.fixT > 0) { P.fixT -= dt; if (P.fixT <= 0) fixDone(); }   // 檢查、排除卡彈（可以邊走邊做，跟裝填一樣）
    P.cyc = Math.max(0, P.cyc - dt); P.swapT = Math.max(0, P.swapT - dt); P.painT = Math.max(0, P.painT - dt); P.dazeT = Math.max(0, P.dazeT - dt); P.burnT = Math.max(0, P.burnT - dt);
    if (P.burst > 0) { P.burstT -= dt; if (P.burstT <= 0) shoot(); }
    if (P.relT > 0 && w.cap) { P.relT += dt;
      const rt = ST.reloadT(w) * (P.hurtLimb === 'arm' ? 1.4 : 1) * FT.slowK();   // 換彈吃敏捷、力量需求
      if (w.reload === 'mag') { if (P.relT >= rt) { const n = invTake(w.ammo, Math.min(w.cap - magOf(), invCount(w.ammo))); INV.mags[INV.firearm] += n; P.relT = 0; } }
      else if (P.relT >= rt) { P.relT = .001; if (magOf() < w.cap && invCount(w.ammo)) { invTake(w.ammo, 1); INV.mags[INV.firearm]++; play(w.rlEach, .75); } if (magOf() >= w.cap || !invCount(w.ammo)) { P.relT = 0; if (w.rlEnd) play(w.rlEnd, .7); else if (w.cyc) play(w.cyc, .7); } } } }
  if (P.bleed && !P.dead) { P.bleedT -= dt; if (P.bleedT <= 0) { P.bleedT = 1.5; P.hp = Math.max(1, P.hp - 1); if (Math.random() < .25) { extraDecals.push({ k: 'blood', x: P.x, y: P.z, s: Math.random() * 1e9 }); rebakeAround(P.x, P.z); } } }
  wrapTick(dt);
  if (P.healT > 0) { P.healT -= dt; $('prog').style.display = 'block'; $('prog').firstChild.style.width = (1 - P.healT / P.healMax) * 100 + '%'; if (P.healT <= 0) { const id = P.healId; if (id === 'mod') modDone(); else if (id === 'cook') cookDone(); else if (id === 'sink') { const d = FD.gain(FD.SINK.thi, 0); P.infect = Math.min(100, (P.infect || 0) + FD.SINK.inf); log(`你喝了幾口自來水，有一股鐵鏽味。${FD.sumLine(d, FD.SINK.inf)}`, '#9fc79a'); } else if (id === 'gunkit' && !invCount(P.svcGun)) log('那把槍已經不在背包裡，保養中斷了（保養組沒有用掉）。', '#e0a46a'); else if (invTake(id, 1)) { log(HEAL[id].run(), '#9fc79a'); if (HEAL[id].done) play(HEAL[id].done, .9); if (id === 'gunkit') xpGive('service'); } $('prog').style.display = 'none'; } }
  else if (P.srch) { $('prog').style.display = 'block'; $('prog').firstChild.style.width = Math.min(1, P.srch.t / P.srch.dur) * 100 + '%'; }
  else if (P.rev) { $('prog').style.display = 'block'; $('prog').firstChild.style.width = Math.min(1, P.rev.t / P.rev.dur) * 100 + '%'; }
  else if (P.fixT > 0) { $('prog').style.display = 'block'; $('prog').firstChild.style.width = (1 - P.fixT / P.fixMax) * 100 + '%'; }
  else $('prog').style.display = 'none';
  if (pendRev && performance.now() - pendRev.t > 5000) { pendRev = null; log('房主沒有回應，急救包沒有用掉，再試一次。', '#e0a46a'); }
  if (MP.host && MP.started && !wipedOut && RS.wiped(P, [...MP.R.values()])) teamWipe();
  if (pendLoot && performance.now() - pendLoot.t > 5000) { pendLoot = null; log('房主沒有回應，再搜一次看看。', '#e0a46a'); }
  // —— 敵人（連線時由房主計算；隊友只套用房主送來的畫面） ——
  if (MP.client) clientUpdate(dt); else updateEnemies(dt);
  campTick();
  // —— 互動對象 ——（主人 2026-12-14：距離統一 1 公尺（ACT_R），而且要看得到，不能隔著牆；身邊不只一樣時按互動鈕跳清單，見 actMenu）
  actTarget = null; actList = [];
  if (!P.dead) {   // 瀕死時沒有互動對象
    const see = (x, z) => los(P.x, P.z, x, z) && !glassOn(P.x, P.z, x, z).size, put = (dist, a) => { a.dist = dist; a.ref = a.d || a.s || a.c || a.R || a.g || a.k; actList.push(a); };   // ref：這一樣到底是哪一個東西（清單點選時用它認，不靠文字：同名的東西、會變的文字都不會點到別的）
    for (const d of DOORS) { if (d.broken) continue; const [nx, nz] = d.o.near || [d.x + .5, d.y + .5], dd = Math.hypot(P.x - nx, P.z - nz); if (dd < ACT_R && (dd < .5 || see(P.x + (nx - P.x) * (dd - .45) / dd, P.z + (nz - P.z) * (dd - .45) / dd))) put(dd, { k: 'door',   // 關著的門本身擋視線：只看到門板前面那一段
      d, label: d.o.locked ? `查看${d.o.name}` : d.open ? `關上${d.o.name}` : `打開${d.o.name}` }); }
    for (const s of SPOTS) { if (s.done && !s.text) continue; const dd = spotD(s); if (dd < ACT_R && see(...spotAt(s))) put(dd, s.done ? { k: 'reread', s, label: `再看一次：${s.name}` } : { k: 'spot', s, label: `搜索：${s.name}` }); }
    { const gs = nearGi(); if (gs.length) { const g = gs[0]; put(Math.hypot(P.x - g.x, P.z - g.z), { k: 'gi', g, label: `撿起：${ITEMS[g.id].name}${g.n > 1 ? ' ×' + g.n : ''}${gs.length > 1 ? `（身邊 ${gs.length} 樣）` : ''}` }); } }   // 地上的東西併成一列，點了進拾取清單
    for (const c of camps()) { const dd = Math.hypot(P.x - c.x, P.z - c.z); if (dd < ACT_R && see(c.x, c.z)) put(dd, { k: 'camp', c, label: RT.burning(c) ? `添柴：營火（還能燒 ${RT.hoursLeft(c).toFixed(1)} 小時）` : '點火：熄掉的營火' });
      if (RT.burning(c) && (invCount('pot') || invCount('tin'))) put(dd + .001, { k: 'cook', c, label: '煮東西：營火' }); }   // 營火煮食（T-031 第二個 PR）
    { const pl = restPlace(); if (pl.place !== 'floor') put(pl.d, { k: 'rest', label: `休息：${pl.name}` }); }   // 床、沙發（T-024 第二個 PR）
    { const sk = sinkNear(); if (sk) { put(sk.d + .001, { k: 'sink', s: sk.o, label: `喝水：${sk.name}` }); if (invCount('bottle') || invCount('bottle15')) put(sk.d + .002, { k: 'fill', s: sk.o, label: `裝水：${sk.name}` }); } }   // 洗手台（T-031）
    // 瀕死的隊友（T-022）：身上有急救包時最優先，而且不進清單，直接救（救人不能多一步）；沒有急救包時照距離，才撿得到他掉的東西
    for (const R of MP.R.values()) { if (!R.dead || R.out || R.f !== F.id) continue; const d0 = Math.hypot(P.x - R.x, P.z - R.z); if (d0 <= RS.REV.r && see(R.x, R.z)) put(invCount(RS.REV.item) ? -.5 : d0, { k: 'rev', R, label: `急救：${R.name}` }); }
    // 樓梯是一整塊區域，照原本離中心的距離算（人要走進那一塊才算，所以不用再看視線）
    for (const s of STAIRS) { const dd = s.q ? Math.hypot(P.x - clamp(P.x, s.q[0], s.q[2]), P.z - clamp(P.z, s.q[1], s.q[3])) : Math.hypot(P.x - s.x, P.z - s.z); if (dd < (s.q ? .7 : s_isFloor(s) || s.block ? s.r + .3 : .8) && (!s.q || see(clamp(P.x, s.q[0], s.q[2]), clamp(P.z, s.q[1], s.q[3])))) put(dd, { k: 'stairs', s, label: s.block ? '查看樓梯' : s_isFloor(s) ? s.name : s.v === 'ladder' ? '爬防火梯' : '下地鐵' }); }
    actList.sort((a, b) => a.dist - b.dist); actTarget = actList[0] || null;
  }
  // —— 旅館一樓大門 → 街區 ——
  if (F.indoor && EXIT && !switching && !MP.client && !P.dead && Math.hypot(P.x - (EXIT.x - .5), P.z - (EXIT.y - .5)) < .9) { const sp = FLOORS.district_street.objects.find(o => o.kind === 'spawn'); enterFloor('district_street', sp.x - .5, sp.y - .5, '你推開旅館的玻璃門，雨水打在臉上。街上比裡面更糟。'); }
  // —— 勝利 ——
  if (!won && !F.indoor && !P.dead && Math.hypot(P.x - (EXIT.x - .5), P.z - (EXIT.y - .5)) < 1.4) { won = true; card('抵達十字路口', '你穿過燒焦的公車，躲進對面的巷子。身後的街上，雨還在下。\n\n（即時原型到這裡結束。）', '再玩一次').then(() => location.reload()); }
}
const WINDED = 30;   // 跑到沒體力以後，體力回到多少才能再跑（暫定）
function tiredMsg(up) { if (up) log(FT.TIER_MSG[FT.tierIx()], '#e0a46a'); }
let needS = 0;   // 上一張畫面的時鐘（遊戲秒），睡著時算飢渴用
function needMsg(list) { for (const m of list) if (m) log(m, '#e0a46a'); }
// 脫水、餓壞了扣生命（T-031）：睡著時會被弄醒；扣到 0 跟被打倒一樣
function starve(dm, why) {
  if (P.dead) return; if (P.sleep) wakeUp(true, why.includes('thi') ? '你渴醒了。' : '你餓醒了。');
  P.hp = Math.max(0, P.hp - dm); log(`${FD.HP_MSG[why[0]]}（-${dm}）`, '#e06a5a'); if (P.hp <= 0) { P.healT = 0; P.srch = null; downed(); }   // 跟 hurt 一樣先中斷手上的事（喝水、煮東西；審查）
}
function hurt(dm, text) { if (P.dead) return; if (P.sleep) wakeUp(true, '你被痛醒了。'); P.hp = Math.max(0, P.hp - dm); P.hurtT = .6; P.healT = 0; P.srch = null; if (P.rev) { P.rev = null; log('急救被打斷了。', '#e0a46a'); } log(text + `（-${dm}）`, '#e06a5a'); if (Math.random() < .5) { extraDecals.push({ k: 'blood', x: P.x, y: P.z, s: Math.random() * 1e9 }); rebakeAround(P.x, P.z); }
  if (P.hp <= 0) downed(); }
// 生命歸零：連線是瀕死、單人直接結束（被打、脫水、餓壞了共用）
function downed() {
  { P.dead = true; P.rev = null; if (MP.started) { P.grabT = 0; P.grabBy = null; P.downT = 0; P.rootT = 0; P.burnT = 0; P.relT = 0; P.fixT = 0; P.burst = 0; aim.on = false; dropAllOnDeath(); downCard = true; card('你倒下了', '你還有一口氣，但站不起來了。背包裡的東西掉在身邊，隊友可以撿走。\n\n隊友蹲在你旁邊用單兵急救包，就能把你救起來。在那之前你只能慢慢爬，感染者不會再理你。', '繼續').then(() => { downCard = false; }); return; } SV.remove(); card('麥琪倒下了', '雨水沖淡了地上的血。\n\n街上的東西慢慢圍了過來。', '重新開始').then(() => location.reload()); } }

// 光源池：每幀挑離鏡頭最近的 8 個
function updateLights(now) {
  const s = now / 1000; const arr = [];
  for (const L of LIGHTS) { const d = Math.hypot(L.x - camT.x, L.z - camT.z); if (d < viewH * 1.3) arr.push([d, L]); }
  arr.sort((a, b) => a[0] - b[0]);
  POOL.forEach((p, i) => { const e = arr[i]; if (!e) { p.intensity = 0; return; } const L = e[1]; p.position.set(L.x, L.y, L.z); p.distance = L.range; p.color.copy(L.col); let k = 1;
    if (L.k === 'fire') k = .75 + .18 * Math.sin(s * 11 + L.ph) + .12 * Math.sin(s * 23 + L.ph * 2);
    else if (L.k === 'police') { const on = (s * 2.2 | 0) % 2; p.color.setRGB(on ? 1 : .15, on ? .1 : .3, on ? .08 : 1); }
    else if (L.k === 'neon') k = (Math.sin(s * 1.3 + L.ph) > .95 && Math.sin(s * 37) > 0) ? .1 : 1;
    p.intensity = L.int * k; });
  for (const e of EMIT) { if (e.k === 'police') { const on = (s * 2.2 | 0) % 2; e.r.emissiveIntensity = on ? 3 : .2; e.b.emissiveIntensity = on ? .2 : 3; } if (e.k === 'exit') e.m.material.opacity = .5 + .4 * Math.sin(s * 3); }
}
// 擋住玩家的建築：剖開
// 手電筒的光源放在身體前面多遠：貼著牆時往後退，離牆至少 0.2（影子從這麼遠才開始算），牆才擋得住光（主人 2026-12-17：太貼近時一半的光會穿過牆）
function flashAt() {
  const l = Math.hypot(P.fx, P.fz) || 1, fx = P.fx / l, fz = P.fz / l, need = .26;
  for (let o = .2; o > -.5; o -= .05) {
    const x = P.x + fx * o, z = P.z + fz * o; if (opaqueP(x, z)) continue; let ok = true;
    for (const a of [-.44, -.22, 0, .22, .44]) { const c = Math.cos(a), s = Math.sin(a), dx = fx * c - fz * s, dz = fz * c + fx * s; for (let t = .04; ok && t <= need / c; t += .04) if (opaqueP(x + dx * t, z + dz * t)) ok = false; if (!ok) break; }
    if (ok) return o;
  }
  return -.1;
}
// 自己的身體和手上的槍不擋自己的手電筒（光源退到身體裡時才不會整片變黑）
function noFlashShadow(root) { root?.traverse(o => { if (!o.isMesh || o.userData.nfs) return; o.userData.nfs = true;
  let n = null; o.onBeforeShadow = (r, ob, c, sc, g) => { if (sc === flash.shadow.camera) { n = g.drawRange.count; g.drawRange.count = 0; } }; o.onAfterShadow = (r, ob, c, sc, g) => { if (n !== null) { g.drawRange.count = n; n = null; } }; }); }
let nfsT = 0;
function updateCutaway(dt) {
  if ((nfsT -= dt) <= 0) { nfsT = .5; noFlashShadow(P.mesh); }
  if (INDOOR) return;
  for (const b of BLD) b.cutT = 0;
  const cpi = COMP[I(P.x | 0, P.z | 0)]; if (cpi >= 0) BLD[cpi].cutT = 1;
  for (let t = .3; t < 14; t += .25) { const x = P.x + .7071 * t, z = P.z + .7071 * t, hh = .9 + t * Math.SQRT2 * PITCH_TAN * .7071; if (!inb(x | 0, z | 0)) break; const j = I(x | 0, z | 0); const c = COMP[j]; if (c >= 0 && F.tiles[j] === 'wall' && BH[j] > hh) BLD[c].cutT = 1; }
  for (const b of BLD) { b.cut += (b.cutT - b.cut) * Math.min(1, dt * 6); b.mesh.scale.y = 1 - b.cut * .86; if (b.roof) b.roof.visible = b.cut < .3; }
}
function frame(now) {
  requestAnimationFrame(frame);
  musicTick(Math.min(.1, (now - last) / 1000), started && Z.some(e => !e.dead && XV.ENEMY_TIER[e.type] === 'boss' && e.state === 'chase'));   // 背景音樂：Boss 在追你時換成戰鬥曲
  if (started && !paused && !P.sleep) { const s = Math.max(0, Math.min(1, (now - last) / 1000)); thunderTick(s); bodyTick(s); }
  let dt = Math.min(.05, (now - last) / 1000); last = now; if ((paused && !bagUp && !listUp && !P.sleep && !MP.started) || !started) dt = 0;
  { const ff = started && ffOn(); if (ff && !ffWas) saveGame(); ffWas = ff; }   // 躺下那一刻存檔（連線：全隊都躺下、開始快轉那一刻）
  // 睡覺快轉（T-024 第二個 PR，主人選「真的加速模擬」）：同一張畫面連跑很多步，世界照原本的規則走；每張畫面最多花 budget 毫秒，慢的手機就睡久一點
  if (dt > 0 && ffOn()) { const t0 = performance.now(); let n = Math.max(1, Math.round(RT.REST.ff * dt / RT.REST.step)); ffMute = true; try { while (n-- > 0 && ffOn() && performance.now() - t0 < RT.REST.budget) update(RT.REST.step, now); } finally { ffMute = false; } }
  else if (dt > 0) update(dt, now);
  visT -= dt; if (visT <= 0 || !started) { visT = .1; vision(); }
  fogStep(dt || .016);
  // 鏡頭
  const look = aim.on ? (aim.tgt ? Math.min(1.6, Math.hypot(aim.tgt.x - P.x, aim.tgt.z - P.z) * .4) : 1.6) : .8; let tx = P.x + P.fx * look, tz = P.z + P.fz * look, ck = 4;
  // 電腦：按住右鍵時鏡頭往游標方向探出去，可以看遠一點（放開不會開槍）
  if (mouse.rmb && !paused) { const r = canvas.getBoundingClientRect(), nx = clamp((mouse.x - r.left) / r.width * 2 - 1, -1, 1), ny = clamp((mouse.y - r.top) / r.height * 2 - 1, -1, 1);
    const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); rt.y = 0; up.y = 0; rt.normalize(); up.normalize();
    const hw = viewH * vw() / vh() / 2 * .7, hh = viewH / 2 * 1.35;
    tx = P.x + rt.x * nx * hw - up.x * ny * hh; tz = P.z + rt.z * nx * hw - up.z * ny * hh; ck = 3; }
  camT.x += (tx - camT.x) * Math.min(1, (dt || .016) * ck); camT.z += (tz - camT.z) * Math.min(1, (dt || .016) * ck); camT.y = 0;
  if (!started) camT.set(P.x, 0, P.z);
  const sk = camShake > .01 ? [(Math.random() - .5) * camShake, (Math.random() - .5) * camShake] : [0, 0]; camShake *= Math.pow(.02, dt || .016);
  camT.x += sk[0]; camT.z += sk[1]; updateCam(); camT.x -= sk[0]; camT.z -= sk[1];
  const pending = chunksFor(now);
  // 角色
  P.mesh.visible = !P.out; P.mesh.position.set(P.x, 0, P.z); P.mesh.rotation.y = Math.atan2(P.fx, P.fz); P.mesh.userData.body.position.y = P.sneak ? -.08 : 0; P.mesh.userData.body.scale.y = P.sneak && !P.mesh.userData.rig ? .44 : .5; animHuman(P, dt); updateBody(P, dt);
  if (P.dead && !P.mesh.userData.rig) { P.mesh.rotation.x = -Math.PI / 2 * .95; P.mesh.position.y = .12; }   // 新身體自己播倒地動作
  else { const k = P.downT > 0 || P.sleep ? 1 : 0; P.downA = (P.downA || 0) + (k - (P.downA || 0)) * Math.min(1, (dt || .016) * 10); P.mesh.rotation.order = 'YXZ'; P.mesh.rotation.x = -1.4 * P.downA; P.mesh.position.y = .1 * P.downA; }
  renderEnemies(dt, now); renderRemotes(dt); banners(dt); mpTick(dt);
  for (const s of SPOTS) glintTick(s, !s.done && visibleAt(s.vx, s.vz) && los(P.x, P.z, s.vx, s.vz), dt || 0);   // 搜過的不再閃（還是可以走近再看一次）
  for (const g of giList()) { g.m.visible = visibleAt(g.x, g.z); const mk = g.m.children[g.m.children.length - 1]; mk.rotation.y = now / 500; mk.position.y = .48 + Math.sin(now / 380 + g.gid) * .04; }
  animateDoors(dt); doorMarks(DOORS, INDOOR, P, visibleAt, seenAt, dt);
  // 光
  moon.position.set(camT.x - 10, 25, camT.z + 6); moon.target.position.copy(camT);
  flash.visible = flOn && !P.dead; { const o = flashAt(); flash.position.set(P.x + P.fx * o, .78, P.z + P.fz * o); } flash.target.position.set(P.x + P.fx * 4, .2, P.z + P.fz * 4);
  muzzle.intensity *= .6;
  setListener(P.x, P.z); updateLights(now); updateCutaway(dt || .016); CUT.value.set(P.x, P.z, INDOOR ? 1 : 0, 0);
  for (const f of FLAMES) { f.quaternion.copy(cam.quaternion); f.material.uniforms.uT.value = now / 1000; }
  for (let i = fx3.length - 1; i >= 0; i--) { const f = fx3[i]; f.t += dt || .016; f.o.material.opacity = 1 - f.t / f.d; if (f.t > f.d) { scene.remove(f.o); f.o.geometry.dispose(); f.o.material.dispose(); fx3.splice(i, 1); } }
  aimLine(); senseDraw(dt);
  // 繪製（測試用 ?norender=1：連線測試只檢查邏輯和連線，不畫 3D 畫面，避免好幾頁同時用軟體算圖把測試機的 CPU 吃光）
  let calls = 0;
  if (!NORENDER && !asleep(P)) { renderer.setRenderTarget(rt); renderer.render(scene, cam);
    calls = renderer.info.render.calls;
    if (INDOOR) { ghostSync(ROOT, PANES.filter(p => p.broken).length + DOORS.filter(d => d.broken).length + DOORS.filter(d => d.cracked).length, { fog: fogTex, map: post.uniforms.uMap.value, x: P.x, z: P.z, seen: seenAt }, WALLPAPER); renderer.setRenderTarget(rt2); renderer.render(ghostScene, cam); calls += renderer.info.render.calls; } }   // 睡著時畫面是黑的，不畫 3D，把時間留給快轉（還在闔眼時照畫）
  renderer.setRenderTarget(null); window.__calls = calls;
  post.uniforms.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
  post.uniforms.uMe.value.set(P.x, P.z, INDOOR ? 1 : 0); post.uniforms.uT.value = now / 1000; post.uniforms.uRain.value = rainOn && !INDOOR ? 1 : 0; post.uniforms.uHurt.value = P.hurtT / .6 + (P.hp < 60 ? .35 + .15 * Math.sin(now / 250) : 0);
  { const v = FT.vig(); tiredV += (v - tiredV) * Math.min(1, (dt || .016) * 1.5); post.uniforms.uTired.value = tiredV * (.8 + .08 * Math.sin(now / 900)); }   // 疲勞（T-024）：非常累時畫面邊緣變暗，慢慢暗下來、微微起伏
  skyLight();
  if (P.sleep?.closing) { closeP = Math.min(1, (performance.now() - closeAt) / 1000 / RT.CLOSE.t); closeV = RT.closeCurve(closeP); if (closeP >= 1) { P.sleep.closing = false; closeV = 0; $('slp').hidden = false; slpHud(); } }
  { if (wakeP < 1) { wakeP = Math.min(1, wakeP + (dt || .016) / (wakeHard ? RT.REST.wakeFade : RT.REST.wakeSoft)); wakeV = wakeHard ? RT.wakeCurve(wakeP) : 1 - wakeP * wakeP * (3 - 2 * wakeP); } else wakeV = 0; const v = Math.max(faintV, wakeV, closeV).toFixed(2); if (darkLast !== v) { darkLast = v; const D = $('dark').style; D.setProperty('--v', v); D.setProperty('--ry', RT.eyeRy(+v) + '%'); D.setProperty('--rx', RT.eyeRx(+v) + '%'); D.display = +v > 0 ? 'block' : 'none'; } }   // 短暫失神、驚醒時慢慢亮起：中間一個橢圓形的開口，像眼睛（主人 2026-12-14：不要整個直接黑掉、要橢圓形，照參考影片：快睡著是撐不住闔上，驚醒是睜開一條縫又闔上、再慢慢睜開）

  if (!NORENDER && !asleep(P)) { renderer.render(postScene, postCam); if (INDOOR) { renderer.autoClear = false; renderer.render(ghostPost, postCam); renderer.render(markScene, cam); renderer.autoClear = true; } }   // 門的標示疊在最後面
  uiT -= dt || .016; if (uiT <= 0) { uiT = .15; hud(); }
  frames++; if (now - fpsT > 1000) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; if (started && HQ && !qChecked && (qN = (qN || 0) + 1) >= 4) { qChecked = true; if (fps < 28) { setQ(false); log('畫面有點卡，已自動降低畫質。（可以在「設定」切回）', '#e0a46a'); } } }
  if (!started && pending === 0 && !ready) { ready = true; $('enter').disabled = $('enterNoFs').disabled = false; $('enter').textContent = '進入遊戲'; }
  else if (!started && !ready) $('enter').textContent = `正在建造場景…（${CHUNKS.size}）`;
}

const aimGeo = new THREE.BufferGeometry(); aimGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
const aimMesh = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial({ color: 0xff5040, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide })); scene.add(aimMesh);
// 近戰扇形（T-027）：FAN_N 片三角形組成圓弧，邊緣照 reach（敵人身體碰到這個範圍就打到）
const FAN_N = 16, meleeGeo = new THREE.BufferGeometry(); meleeGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(FAN_N * 9).fill(0), 3));
const meleeFan = new THREE.Mesh(meleeGeo, aimMesh.material); meleeFan.frustumCulled = false; meleeFan.visible = false; scene.add(meleeFan);
const laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff3020, transparent: true, opacity: .7 })); scene.add(laser);
// 感知（T-021，主人 2026-12-13 定案）：主角腳邊的紅色箭頭（照戰術版（zerocase-tactics）：一隻敵人一支小 V 形箭頭，方向精準）與隔牆聲音的灰色箭頭（主人 2026-12-13 試看後改：原本是淡白色弧）。
// 只畫自己的，不和隊友共享（連線時每個人用自己的位置、朝向、感知算）。條件與數值在 sense.js
const senseMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const chevGeo = (() => { const g = new THREE.BufferGeometry(), L = .26, Wd = .22, v = (a, b) => [(a - .5) * L, 0, (b - .5) * Wd];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...v(0, 0), ...v(1, .5), ...v(.25, .5), ...v(.25, .5), ...v(1, .5), ...v(0, 1)], 3)); return g; })();
const arrows = { list: [], pool: [], gray: [] };
function arrowMesh(i, gray) {
  const pool = gray ? arrows.gray : arrows.pool;
  if (!pool[i]) { const g = new THREE.Group(), sh = new THREE.Mesh(chevGeo, senseMat(0x000000, .55)), fg = new THREE.Mesh(chevGeo, senseMat(gray ? 0x9a9a9a : 0xff3948, .95));
    sh.scale.setScalar(1.3); sh.position.y = -.002; sh.renderOrder = 4; fg.renderOrder = 5; for (const m of [sh, fg]) m.frustumCulled = false; g.add(sh, fg); scene.add(g); pool[i] = g; }
  return pool[i];
}
// 那個位置算不算亮處：本來有燈（LIT），或被手電筒照到（主人 2026-12-13 選）；自己的和同一層隊友的手電筒都算（主人：隊友照到的也要共享）。
// 隊友的手電筒不是真的光，照自己手電筒的範圍（距離、半角）和隊友的位置、朝向算
const flashFrom = (u, x, z) => { const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz), fl = Math.hypot(u.fx, u.fz) || 1; return d <= flash.distance && (d < .3 || (dx * u.fx + dz * u.fz) / (d * fl) >= Math.cos(flash.angle)) && los(u.x, u.z, x, z); };
const flashLit = (x, z) => { if (flOn && !P.dead && flashFrom(P, x, z)) return true; for (const R of MP.R.values()) if (R.fl && !R.dead && R.f === F.id && flashFrom(R, x, z)) return true; return false; };
function tileLit(x, z) { return dayLit() || (inb(x | 0, z | 0) && LIT[I(x | 0, z | 0)] > .3) || campLit(x, z); }   // 本來就亮：有燈、白天的街區、營火旁
const litAt = (x, z) => tileLit(x, z) || flashLit(x, z);
const cues = [];
// 聽到敵人那邊傳來的聲音（R＝那個聲音原本的範圍）：中間有牆、在聽得到的距離內，才在腳邊出現一支方向歪掉的灰色箭頭（比紅色箭頭外圈一點）
function hear(x, z, R, kind) {
  if (P.sleep && RT.bangWake(P, kind, x, z)) wakeUp(true, '撞門的聲音把你吵醒了。');   // 深睡也會被撞門、破門聲吵醒（T-024）
  if (P.dead || !started) return; const d = Math.hypot(x - P.x, z - P.z); if (d < .05 || !SN.hearOn(d, R, los(P.x, P.z, x, z))) return;
  hearAsleep(kind, x, z);   // 睡著時：聽到的寫在黑畫面上
  const raw = Math.atan2(z - P.z, x - P.x), h = SN.arcHalf();
  const old = cues.find(c => Math.abs(Math.atan2(Math.sin(raw - c.raw), Math.cos(raw - c.raw))) < h); if (old) { old.t = 0; return; }   // 同一個方向又有聲音：延長，不重新歪
  cues.push({ raw, a: SN.cueAngle(P.x, P.z, x, z), t: 0 }); if (cues.length > 8) cues.shift();
}
function hearAsleep(kind, x, z) { if (P.sleep) dream(RT.dreamLine(kind, Math.hypot(x - P.x, z - P.z), !los(P.x, P.z, x, z))); }
function senseDraw(dt) {
  const on = started && !P.dead;
  arrows.list = on ? Z.filter(e => !e.dead && Math.hypot(e.x - P.x, e.z - P.z) <= SN.arrowRange(true, true) && SN.arrowOn(e, P, los(P.x, P.z, e.x, e.z), litAt(e.x, e.z))) : [];
  arrows.list.forEach((e, i) => { const m = arrowMesh(i), a = Math.atan2(e.z - P.z, e.x - P.x); m.visible = true; m.position.set(P.x + Math.cos(a) * .7, .04, P.z + Math.sin(a) * .7); m.rotation.y = -a; });
  for (let i = arrows.list.length; i < arrows.pool.length; i++) arrows.pool[i].visible = false;
  for (let i = cues.length - 1; i >= 0; i--) if ((cues[i].t += dt) >= SN.SENSE.cueT || !on) cues.splice(i, 1);
  cues.forEach((c, i) => { const m = arrowMesh(i, true); m.visible = true; m.position.set(P.x + Math.cos(c.a) * 1, .04, P.z + Math.sin(c.a) * 1); m.rotation.y = -c.a; m.children[1].material.opacity = .9 * (1 - c.t / SN.SENSE.cueT); m.children[0].material.opacity = .5 * (1 - c.t / SN.SENSE.cueT); });
  for (let i = cues.length; i < arrows.gray.length; i++) arrows.gray[i].visible = false;
}
// 槍的準心（主人 2026-12-12 定案）：槍口高度兩條短白線（地上的紅色扇形 2026-12-13 主人拿掉了）；
// 鎖定目標、瞄準線合完時，目標頭上出現黃色準心＝這一槍打中會爆頭（霰彈槍不會爆頭，沒有準心）。原本還有一個慢慢縮的白圈，主人 2026-12-12 試玩後拿掉（提醒已經夠多）
const aimWGeo = new THREE.BufferGeometry(); aimWGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(36).fill(0), 3));
const aimW = new THREE.Mesh(aimWGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); aimW.frustumCulled = false; aimW.renderOrder = 5; aimW.visible = false; scene.add(aimW);
const aimH = $('aimH'), aimV = new THREE.Vector3();
function aimMarks(a, s, far, t, k, w) {
  // 白線：從槍口（槍口火光開始的位置）往前，最長到 3.4 公尺；畫成細長的四邊形，手機上才看得清楚
  const p = aimWGeo.attributes.position, L0 = .45, L1 = Math.min(Math.max(far, 1.2), 3.4), y = .72, wd = .04; let i = 0;
  for (const g of [-s, s]) { const c = Math.cos(a + g), sn = Math.sin(a + g), x1 = P.x + c * L0, z1 = P.z + sn * L0, x2 = P.x + c * L1, z2 = P.z + sn * L1, nx = -sn * wd / 2, nz = c * wd / 2;
    p.setXYZ(i++, x1 + nx, y, z1 + nz); p.setXYZ(i++, x1 - nx, y, z1 - nz); p.setXYZ(i++, x2 + nx, y, z2 + nz); p.setXYZ(i++, x2 + nx, y, z2 + nz); p.setXYZ(i++, x1 - nx, y, z1 - nz); p.setXYZ(i++, x2 - nx, y, z2 - nz); }
  p.needsUpdate = true; aimW.visible = true; aimW.material.opacity = k >= 1 ? 1 : .8;
  if (!t || k < 1 || w.pel !== 1) return;
  aimV.set(t.x, .8, t.z).project(cam); aimH.hidden = false; aimH.style.transform = `translate(${((aimV.x + 1) / 2 * canvas.clientWidth).toFixed(1)}px,${((1 - aimV.y) / 2 * canvas.clientHeight).toFixed(1)}px)`;
}
function aimLine() {
  // 右搖桿拖回中心（放開會取消）：搖桿顯示「放開取消」，不畫瞄準線
  const canc = !!stick.R && Math.hypot(stick.R.x, stick.R.y) <= .35; $('stickR').classList.toggle('cancel', canc);
  const melee = INV.hand === 'melee', w = W0(), on = aim.on && !P.dead && !canc && (melee || !!w);
  const t = on && aim.tgt;   // 目標腳下的紅圈 T-027 拿掉了（近戰改看扇形）；槍用白線與合完的準心
  aimMesh.visible = false; meleeFan.visible = false;   // 用槍瞄準時地上的紅色扇形主人 2026-12-13 拿掉了（T-021 試玩），只剩槍口高度的白線與合完的準心
  aim.fan = null; laser.visible = on && !melee && Object.values(modsOf(INV.firearm)).includes('laser'); aimW.visible = false; aimH.hidden = true; if (!on) return;   // 雷射線：槍裝了雷射瞄準器（改裝，T-020 第二個 PR）才有；敵人狙擊手的紅線在 enemies.js，不受影響
  // 近戰：畫出打得到的扇形（T-027：半角 arc、半徑 reach，敵人身體碰到就打到）；槍：散布錐＋雷射
  const a = Math.atan2(aim.dz, aim.dx), p = aimGeo.attributes.position;
  if (melee) { const m = MW(), s = m.arc * Math.PI / 180, L = m.reach; meleeFan.visible = true; aimMesh.visible = false; const q = meleeGeo.attributes.position;
    for (let i = 0; i <= FAN_N; i++) { const g = a - s + 2 * s * i / FAN_N; if (i < FAN_N) q.setXYZ(i * 3, P.x, .05, P.z); if (i) q.setXYZ(i * 3 - 1, P.x + Math.cos(g) * L, .05, P.z + Math.sin(g) * L); if (i < FAN_N) q.setXYZ(i * 3 + 1, P.x + Math.cos(g) * L, .05, P.z + Math.sin(g) * L); }
    q.needsUpdate = true; meleeGeo.computeBoundingSphere(); aim.fan = { a, s, L }; return; }   // aim.fan：測試會讀
  const s = spread(), h = raycast(P.x, P.z, aim.dx, aim.dz, 26, P), L = Math.min(h.t, 9);
  p.setXYZ(0, P.x, .05, P.z); p.setXYZ(1, P.x + Math.cos(a - s) * L, .05, P.z + Math.sin(a - s) * L); p.setXYZ(2, P.x + Math.cos(a + s) * L, .05, P.z + Math.sin(a + s) * L); p.needsUpdate = true; aimGeo.computeBoundingSphere();
  aimMarks(a, s, h.t, t, clamp(aim.t / aimFull(w), 0, 1), w); if (!laser.visible) return;
  const lp = laser.geometry.attributes.position; lp.setXYZ(0, P.x + aim.dx * .5, .72, P.z + aim.dz * .5); lp.setXYZ(1, h.x, .72, h.z); lp.needsUpdate = true; laser.geometry.computeBoundingSphere();
  laser.material.color.set(h.unit && h.unit !== P ? 0xff2010 : 0xff8060);
}
function hud() {
  renderTop();
  $('hpb').style.width = P.hp / P.mhp * 100 + '%'; $('stb').style.width = P.st + '%';
  const lit = tileLit(P.x, P.z); slpHud();
  $('status').innerHTML = `${P.hp}/${P.mhp}　${lit ? '<span class="lit">站在亮處</span>' : '暗處'}${P.sneak ? '・潛行' : ''}${P.bleed ? '・<b style="color:#e06a5a">流血</b>' : ''}${P.hurtLimb ? `・<b style="color:#e06a5a">${{ arm: '手臂', leg: '腿', torso: '軀幹' }[P.hurtLimb]}重傷</b>` : ''}${P.dazeT > 0 ? '・暈眩' : ''}${P.downT > 0 ? '・<b style="color:#e06a5a">倒地</b>' : ''}${P.grabT > 0 ? `・<b style="color:#e06a5a">被抱住（${mouse.on ? 'A、D 輪流按或空白鍵' : '左搖桿左右甩動'}掙脫）</b>` : ''}${P.rootT > 0 ? '・<b style="color:#e06a5a">腳被夾住</b>' : ''}${P.infect >= 1 ? `・感染 ${P.infect | 0}%` : ''}${P.painT > 0 ? '・止痛中' : ''}${FT.tierIx() ? `・<b style="color:${FT.tierIx() > 2 ? '#e06a5a' : '#e0a46a'}">${FT.tier().name}</b>` : ''}${FD.thiIx() > 1 ? `・<b style="color:${FD.thiIx() > 2 ? '#e06a5a' : '#e0a46a'}">${FD.thiName()}</b>` : ''}${FD.hunIx() > 1 ? `・<b style="color:${FD.hunIx() > 2 ? '#e06a5a' : '#e0a46a'}">${FD.hunName()}</b>` : ''}${RT.groggy() ? '・剛被驚醒' : ''}${RT.sore() ? '・痠痛' : ''}`;
  const w = W0(), it = ITEMS[INV.firearm];
  if (!w) { const mi = ITEMS[INV.melee]; $('ammo').innerHTML = `${mi?.icon ? `<img src="${mi.icon}" alt="">` : ''}<span><small>近戰</small><br>${mi?.name || '徒手'}</span>`; } else $('ammo').innerHTML = `${it.icon ? `<img src="${it.icon}" alt="">` : ''}<span><small>${it.name}</small><br>${magOf()}<small> / ${invCount(w.ammo)}</small>${P.swapT > 0 ? '<small>　換槍中</small>' : P.fixT > 0 ? `<small>　${P.fixK === 'inspect' ? '檢查中' : '排除中'}</small>` : INV.jam[INV.firearm] ? '<small style="color:#e06a5a">　卡彈</small>' : P.relT > 0 ? '<small>　裝填中</small>' : (INV.heat[INV.firearm] || 0) > JM.JAM.heatHot ? '<small style="color:#e0a46a">　過熱</small>' : P.cyc > .2 && w.cyc ? `<small>　${w.mode === 'pump' ? '上膛' : '拉槍機'}</small>` : ''}</span>`;
  const ob = objective(), ex = ob.x - P.x, ez = ob.z - P.z, dist = Math.hypot(ex, ez) * 1.9;
  const sx = .7071 * (ex - ez), sy = .7071 * (ex + ez) * .63; $('arrow').style.transform = `rotate(${Math.atan2(sx, -sy)}rad)`; $('objt').textContent = `${F.indoor ? F.name + '・' : ''}${ob.t}　約 ${Math.round(dist)} 公尺`;
  { const L = actLabel(); if ($('bAct').dataset.l !== L) { $('bAct').dataset.l = L; $('act').textContent = L; $('bAct').innerHTML = `<span class="tag">${esc(L)}</span>${esc(L ? actVerb(L) : '互動')}`; } $('bAct').disabled = !actTarget; }
  { const jm = w && INV.jam[INV.firearm], L = jm ? (jm.known ? '排除' : '檢查') : '裝填'; if ($('bRel').textContent !== L) $('bRel').textContent = L; $('bRel').classList.toggle('on', !!jm); $('bRel').disabled = !w || (!jm && (magOf() >= w.cap || !invCount(w.ammo))); } $('bSwap').disabled = P.grabT > 0 || P.freeT > 0 || !INV.firearm;   // 被抱住、剛掙脫時不能換武器（掙扎改成甩左搖桿，主人 2026-12-12）
  renderMsg();
}
// 目前目標：樓上找往下的樓梯 → 一樓找大門 → 街上逃到十字路口
function objective() {
  if (!F.indoor) return { x: EXIT.x - .5, z: EXIT.y - .5, t: '逃到十字路口' };
  if (EXIT) return { x: EXIT.x - .5, z: EXIT.y - .5, t: '離開旅館' };
  const s = STAIRS.find(s => s.to && FLOORS[s.to] && floorNum(s.to) < floorNum(F.id) && floorNum(s.to) > 0) || STAIRS[0]; return { x: s.x, z: s.z, t: '找到下樓的樓梯' };
}
const actVerb = L => (L.split(/[：:]/)[0].match(/^(搜索|撿起|打開|關上|查看|往下|往上|進去|爬|下)/) || [L.slice(0, 2)])[0];
const s_isFloor = s => !!s.to && s.to !== F.id && !!FLOORS[s.to];
// 換樓層：畫面淡出 → 收起這層 → 建好（或取回）下一層 → 淡入
let switching = false;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function enterFloor(id, ax, az, text, fromNet) {
  if (switching || (MP.client && !fromNet)) return;
  if (P.sleep) wakeUp(false, '隊伍要移動了，你被叫了起來。');
  if (choiceDone) choiceDone(null);   // 互動清單、休息卡片開著時換樓層（連線時房主帶隊）：關掉，免得留著上一層的選項（PR #37 審查）
  if (MP.host && MP.started) for (const R of MP.R.values()) if (R.dead && !R.out && R.f === F.id) { R.out = true; log(`${R.name}倒在原地，沒能被帶走。`, '#e06a5a'); }   // 換樓層時還瀕死的隊友就算死亡（主人 2026-12-13，免得沒人有急救包又換不了樓層而卡死）
  hostFloor(id, ax, az, text); switching = true; paused = true; stick.L = stick.R = null; aim.on = false; aim.tgt = null; P.burst = 0; document.querySelectorAll('.stick').forEach(e => e.style.display = 'none');
  play('stairs', .8); $('fade').classList.add('on'); await wait(380);
  cues.length = 0;   // 舊樓層的灰色箭頭不帶到新樓層（PR #28 審查）
  clearHazards(); FST[F.id].z = Z.slice(); for (const e of Z) { e.mark = null; e.lockT = 0; }
  scene.remove(ROOT); scene.remove(ACT); dropChunks();
  setFloor(FLOORS[id]); scene.add(ROOT); if (rainOn) rainLoop(true, INDOOR); const st = useFloorState(); allocFog(st);
  P.x = ax; P.z = az; P.fireKey = null; camT.set(P.x, 0, P.z); skyLight();
  vision(); for (let i = 0; i < fogC.length; i++) fogC[i] = Math.max(fogC[i], fogT[i]); fogStep(0);
  for (let i = 0; i < 40 && chunksFor(performance.now()); i++);
  await wait(60); $('fade').classList.remove('on'); paused = false; last = performance.now(); switching = false;
  if (text) log(text);
}
initMP({ ff: () => ffOn(), hostCamp, FT, xpGive, xpGot, hostRevive, revDone, revivedBy, teamWipe, dieOut, hear: (x, z, R, k) => hear(x, z, R, k), P, Z, aim, scene, act: () => ACT, floor: () => F.id, PANES: () => PANES, doorLook, makeHuman, animHuman, updateBody, log, play, groan, hurt, damage, makeNoise, moveUnit, tracer, muzzleAt, decal: decalAt, shake: v => { camShake = Math.max(camShake, v); }, DOORS: () => DOORS, applyDoors, enterFloor, switching: () => switching, card, begin: me => startGame(me), teamChar, claimFor, cont: () => !!CONT, solidAt, flOn: () => flOn, hostLoot, clientLoot, lootSync, applyLootSync, srch: () => P.srch ? Math.min(1, P.srch.t / P.srch.dur) : P.rev ? Math.min(1, P.rev.t / P.rev.dur) : P.healT > 0 ? 1 - P.healT / P.healMax : 0 });
// 第一次看到某種敵人：顯示舊版立繪與特性
const sighted = new Set(), banQ = []; let banT = 0;
function firstSight(e) { if (sighted.has(e.type)) return; sighted.add(e.type); banQ.push(e); }
function banners(dt) {
  if (banT > 0) { banT -= dt; if (banT <= 0) $('eban').hidden = true; return; }
  const e = banQ.shift(); if (!e) return; const d = e.def;
  const names = d.moves ? d.moves.map((t, i) => `<span style="white-space:nowrap">${'①②③④'[i]}${esc(t.split('：')[0])}</span>`).join(' ') : '';
  $('eban').innerHTML = `<img src="${d.img[e.variant] || d.img[0]}" alt=""><div><b>${d.name}</b><small>${d.threat}</small><p>${names || esc(d.rt || d.trait)}</p>${d.moves ? '<em>點卡片看招式說明</em>' : ''}</div>`;
  $('eban').onclick = d.moves ? () => { $('eban').hidden = true; banT = 0; card(`${d.name}（${d.threat}）`, d.moves.map((t, i) => '①②③④'[i] + t).join('\n\n') + '\n\n' + (d.rt || '')); } : null;
  $('eban').hidden = false; banT = d.moves ? 8 : 4.5;
}
// 按「進入遊戲」：開全螢幕、鎖橫向（瀏覽器不允許時，改用畫面旋轉）
// 開頭畫面：第一頁「進入遊戲」開全螢幕、鎖橫向（瀏覽器不允許時改用畫面旋轉）→ 第二頁選單（單人、開房間、加入房間）
function enterFull() { const el = document.documentElement;
  try { Promise.resolve(el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()).then(() => screen.orientation?.lock?.('landscape')).catch(() => { }).finally(() => setTimeout(orient, 250)); } catch (e) { } }
// 第二頁照文字版（主人 2026-12-15，T-015 外殼）：主頁（標題列、三種角色卡、底下一列）→ 選倖存者 →「要怎麼玩？」（單人、開房間、加入房間）
// 遊玩次數存在這台裝置（每開一局加 1）；碎片、通關還沒有系統，先顯示 0；劇情角色、訪客尚未開放
const RUNS_KEY = 'zc-rt-runs', runs = () => { try { return Math.max(0, parseInt(localStorage.getItem(RUNS_KEY), 10) || 0); } catch (e) { return 0; } };   // 瀏覽器擋住儲存時當成 0
function toMenu(full) { audio(); if (full) enterFull(); $('gate1').hidden = true; $('gate2').hidden = false; $('load').classList.add('g2'); $('gRuns').textContent = runs(); gView('home'); }
let setHome = null, GV = 'home';   // GV：第二頁現在在哪一頁
function gView(v) { GV = v; $('ghome').hidden = v !== 'home'; $('gjoin').hidden = v !== 'join'; $('glob').hidden = v !== 'lob'; $('gcreate').hidden = v !== 'create'; $('gsave').hidden = v !== 'save'; $('gacctp').hidden = v !== 'acct'; }
// 有存檔時先問（T-024 第三個 PR，主人選「點卡片時先問」）：繼續 → go(存檔)；新的一局要再確認一次，確認後馬上刪掉存檔 → go(null)。沒有存檔直接 go(null)
function askSave(host, go) {
  const S = SV.read(); CONT = null; CLAIMED.clear(); if (!S) return go(null);
  const sum = esc(SV.summary(S, FLOORS[S.f]?.name || '旅館', { day: FT.clockOf(S.t).day, hhmm: FT.hhmm(S.t) }));
  const draw = sure => { $('gsBody').innerHTML = sure
    ? `<p class="note">開始新的一局，這份存檔會被刪掉，不能復原：</p><p class="note">${sum}</p><div class="seg"><button id="gsDel">刪掉存檔，開新的一局</button><button id="gsNo">取消</button></div>`
    : `<p class="note">${host ? '開房間：要接著上次的進度，還是開新的一局？' : '要接著上次的進度，還是建立新的倖存者？'}</p><div class="plist"><div class="srow"><span><b>繼續</b><small>${sum}</small></span><button id="gsCont">繼續</button></div>`
      + `<div class="srow"><span><b>${host ? '新的一局' : '新的倖存者'}</b><small>${host ? '用目前的角色開新的一局。' : '重新建立角色。'}存檔會被刪掉</small></span><button id="gsNew">${host ? '新的一局' : '新的倖存者'}</button></div></div>`
      + (host ? '<p class="note">連線讀檔：上次在、這次也來的隊友接回自己的角色；沒來的隊友角色留在存檔裡，下次用同一台手機加入就接回去；新來的人用新角色。</p>' : '');
    const b = id => $(id) && ($(id).onclick = () => { audio(); ({ gsCont: () => { CONT = S; go(S); }, gsNew: () => draw(true), gsNo: () => draw(false), gsDel: () => { SV.remove(); go(null); } })[id](); });
    ['gsCont', 'gsNew', 'gsNo', 'gsDel'].forEach(b); };
  draw(false); gView('save');
}
$('gsBack').onclick = () => { CONT = null; gView('home'); };
$('enter').onclick = () => toMenu(true); $('enterNoFs').onclick = () => toMenu(false);
$('gback').onclick = () => gView('home');
// 倖存者 → 建立倖存者（名字、屬性）→「下一步」直接單人開始（主人 2026-12-15：「要怎麼玩」頁拿掉；連線走主頁底下的開房間、加入房間）
$('ghome').querySelector('[data-cat="custom"]').onclick = () => { if (mpBusy()) return; askSave(false, S => { if (S) { if (!mpBusy()) startGame(); } else { BD.openCreate('pre'); gView('create'); } }); };
BD.bindCreate({ room: mpRoomLabel, back: m => { if (m === 'lobby') mpRename(); else gView('home'); }, named: m => { if (m === 'lobby') mpNameSync(); }, done: m => { if (m === 'lobby') mpRename(); else if (!mpBusy()) startGame(); } });
mpMenu(gView, { name: myName, beforeHost: go => askSave(true, () => { gView('home'); go(); }), edit: () => { BD.openCreate('lobby'); gView('create'); } });
// 頭像（T-015，照文字版）：主頁左下角按「頭像」選圖片，有了以後多一顆「移除」；存在這台裝置，連線時進房間才送給其他人
function avDraw() { const a = $('gAv'); a.classList.toggle('pic', !!AV.mine); a.innerHTML = AV.mine ? `<img src="${AV.mine}" alt="">` : '玩';
  let d = $('gAvBt').querySelector('[data-g="avdel"]'); if (AV.mine && !d) { d = document.createElement('button'); d.dataset.g = 'avdel'; d.textContent = '移除'; d.onclick = () => { avSet(null); avDraw(); }; $('gAvBt').append(d); } else if (!AV.mine && d) d.remove();
  faceSync(); }
const gToast = t => { const e = $('gtoast'); e.textContent = t; e.hidden = false; clearTimeout(gToast.t); gToast.t = setTimeout(() => { e.hidden = true; }, 4000); };
$('ghome').querySelector('[data-g="av"]').onclick = () => { if (!mpBusy()) $('gAvFile').click(); };
$('gAvFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) avFromFile(f).then(u => { avSet(u); avDraw(); }, err => gToast(err.message)); };
avDraw();
// 設定頁原本在遊戲介面那一層（在開頭畫面底下）：從主頁打開時先搬到開頭畫面上面，開始遊戲時搬回去
$('ghome').querySelector('[data-g="set"]').onclick = () => { setHome = setHome || [$('set').parentNode, $('set').nextSibling]; $('load').after($('set')); $('set').classList.add('top'); openSet(); };
// 帳號（T-033，照文字版）：第一頁那一小塊、設定 → 帳號（只在主頁；遊戲中沒有）。換成雲端的進度後重新讀角色與遊玩次數
const saveLine = str => { let S = null; try { S = JSON.parse(str); } catch (e) { } return SV.valid(S) ? SV.summary(S, FLOORS[S.f]?.name || '旅館', { day: FT.clockOf(S.t).day, hhmm: FT.hhmm(S.t) }) : ''; };
bindAcct({ saveLine, inGame: () => started, back: () => gView('home') });
$('sAcct').onclick = () => { closeSet(); gView('acct'); openAcctPage(); };
// 只有停在第一頁、主頁、帳號頁才直接換成雲端的；在存檔頁、建立倖存者時改成問，並帶玩家到帳號頁（手上那份存檔、角色可能是舊的；PR #40 審查）
const atRest = () => !started && (!$('gate1').hidden || GV === 'home' || GV === 'acct');
const acctAsk = () => { if (!started && $('gate1').hidden && (GV === 'save' || GV === 'create')) { CONT = null; gView('acct'); openAcctPage(); } };
const acctGo = () => AC.init({ started: () => started, canApply: atRest, asked: acctAsk, applied: () => { BD.reload(); $('gRuns').textContent = runs(); }, refresh: renderAcct }, null, fbCore);
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', acctGo); else acctGo();   // 等網頁讀完（試玩版、測試的假後端在後面才裝上）
// me：連線讀檔時房主送來的、這台裝置上次的角色（凍結中的那一筆）
function startGame(me) {
  if (CONT && !MP.client) loadWorld(CONT);   // 讀檔：不算新的一局，遊玩次數不加
  else { BD.apply(); applyAttrs(); if (me && SV.validChar(me.ch)) loadChar(me.ch); else { giveLoadout(); hud(); } if (!(me && SV.validChar(me.ch))) try { localStorage.setItem(RUNS_KEY, String(runs() + 1)); } catch (e) { } } closeSet(); if (setHome) { setHome[0].insertBefore($('set'), setHome[1]); $('set').classList.remove('top'); setHome = null; } audio(); musicStart(); started = true; last = performance.now(); $('load').remove(); renderAcct(); }
addEventListener('fullscreenchange', () => setTimeout(orient, 200));
addEventListener('resize', orient); addEventListener('orientationchange', () => setTimeout(orient, 200));
orient(); requestAnimationFrame(t => { last = t; frame(t); });
window.__G = { doorTough, FORCED, get lights() { return LIGHTS; }, spotDone, markOf, hitThing, hitObj, visAt: (x, z) => visibleAt(x, z), roomy, collide, get FRN() { return FRN; }, RECT, F3D: () => F, get panes() { return PANES; }, spotAt, spotD, AC, FD, starve, sinkNear, cookMenu, startCook, get dream() { return DRM.map(d => d.t); }, SV, saveGame, get loaded() { return LOADED; }, get cont() { return !!CONT; }, BD, hasSnd, play, sfxState, mpBusy, mpTest, get actList() { return actList.map(a => a.label); }, get actMenu() { return actMenu(); }, get actLabel() { return actLabel(); }, dropRaw, RT, restMenu, startRest, wakeUp, restPlace, campBuild, campFeed, get camps() { return camps(); }, get ffOn() { return ffOn(); }, get faintV() { return faintV; }, tileLit, FT, get runAnim() { return !!P.mesh?.userData.rig?.run; }, PLAYED, musicState, get equipOpen() { return equipOpen(); }, get viewH() { return viewH; }, get setOpen() { return setOpen(); }, get ddOpen() { return ddOpen(); }, XV, xpGive, damage, get charOpen() { return charOpen(); }, get pickOpen() { return pickOpen(); }, nearGi, startPick, SN, RS, get rev() { return P.rev; }, get arrows() { return arrows.list.map(e => e.id); }, get cues() { return cues.map(c => ({ ...c })); }, hear, JM, clearHazards, setGunSt, gunSt, serviceGun, modJob, PART, get laserOn() { return laser.visible; }, fixJam, get camShake() { return camShake; }, meleeFan, get spread() { return W0() ? spread() : 0; }, aimLo: () => W0() ? aimLo(W0()) : 0, aimFull: () => W0() ? aimFull(W0()) : 0, WPN, AIM, ST, applyAttrs, invAdd, invTake, MELEE, setGunLook, giveTestKit, audioCtx, doorAhead, MP, los, opaqueP, get gi() { return giList(); }, dropItem, get srch() { return P.srch; }, hurt, get doors() { return DOORS; }, moveUnit, applyDoors, opaque: opaqueAt, astar: (...a) => astar(...a), enterFloor, get floor() { return F.id; }, get stairs() { return STAIRS; }, get spots() { return SPOTS; }, get switching() { return switching; }, landFire, landGoo, solid: solidAt, get gt() { return GT; }, P, Z, spawnEnemy, EDEF, hazards, get sighted() { return [...sighted]; }, aim, fire, punch, INV, equip, reload, useItem, openBag, closeBag, get paused() { return paused; }, CHUNKS, get fps() { return fps; }, get ground() { return gpuGround; }, renderer, cam, setView(v) { viewH = v; updateCam(); }, tp(x, z) { P.x = x; P.z = z; }, revealAll() { seen.fill(1); for (const b of BLD) b.seen = 1; }, stick, keys };
