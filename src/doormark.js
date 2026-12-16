// 門的標示（主人 2026-12-17：「被擋住的那面比較不好找門在哪裡」，選門框線＋門檻亮線）
// 靠鏡頭那面牆會被切掉、只剩牆腳，牆上的門也跟著不見；這裡把看過的門補上門檻亮線，牆和門用真的模型半透明疊回來。疊在最後的畫面上，不受迷霧影響，所以「看過了沒」要自己判斷。
import * as THREE from 'three';
export const HALF = .36;   // 門半寬（格）
// 跟 world.js cutMat 的剖切範圍一樣：玩家和鏡頭之間這一塊的牆會被切掉
export const inCut = (x, z, px, pz) => { const a = x - px, b = z - pz, fr = (a + b) * .7071, la = Math.abs(a - b) * .7071; return fr > .25 && fr < 9 && la < 2.2 + fr * .4; };
// 門兩邊各一點：far＝背對鏡頭的那一面，near＝朝鏡頭的那一面（朝鏡頭的看過、又沒被切掉，門本來就畫得出來，不用標）
export function sides(x, z, horiz) { const c = [x + .5, z + .5], k = .35; return horiz ? { far: [c[0], c[1] - k], near: [c[0], c[1] + k] } : { far: [c[0] - k, c[1]], near: [c[0] + k, c[1]] }; }
export const wantMark = (farSeen, nearSeen, cut) => (farSeen || nearSeen) && (cut || !nearSeen);

export const markScene = new THREE.Scene();
const mat = (C, color, o) => new C({ color, transparent: true, opacity: o, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const SILL = new THREE.PlaneGeometry(HALF * 2, .1).rotateX(-Math.PI / 2);
function make(d) {
  const g = new THREE.Group(), sill = mat(THREE.MeshBasicMaterial, 0xb89a68, 1); g.add(new THREE.Mesh(SILL, sill));
  g.position.copy(d.mesh.g.position); g.rotation.y = d.mesh.g.rotation.y; return { g, sill, horiz: Math.abs(g.rotation.y) < .1, k: 0 };
}
let cur = null; const made = new WeakMap();
// 每張畫面：doors＝這一層的門；P＝玩家；vis／seen(x, z)＝現在看得到／看過
export function doorMarks(doors, indoor, P, vis, seen, dt) {
  if (cur !== doors) { markScene.clear(); cur = doors; if (indoor) for (const d of doors) { if (!d.mesh) continue; if (!made.has(d)) made.set(d, make(d)); markScene.add(made.get(d).g); } }
  if (!indoor) return 0; let n = 0;
  for (const d of doors) {
    const q = made.get(d); if (!q) continue; const s = sides(d.x, d.y, q.horiz), on = wantMark(seen(...s.far), seen(...s.near), inCut(d.x + .5, d.y + .5, P.x, P.z)), now = on && (vis(...s.far) || vis(...s.near));
    q.k += ((on ? now ? 1 : .42 : 0) - q.k) * Math.min(1, (dt || .016) * 8); q.on = on; q.g.visible = q.k > .03; if (!q.g.visible) continue; n++;
    q.sill.opacity = .4 * q.k;
  }
  return n;
}
export const markOf = d => made.get(d) || null;


/* 半透明的牆和門（主人 2026-12-17）：被切掉的牆、門、窗，用原本的模型另外畫一張，走同一套像素處理，再淡淡地疊回畫面上。
   只疊自己這一側看過的；角色身上那一塊更淡。 */
export const GHOST = { now: .4, mem: .2, me: .35, door: 1.75, glass: .4 };   // 看得到的牆多濃、看過的牆多濃、角色身邊打幾折、門是牆的幾倍、玻璃是牆的幾成
export const ghostScene = new THREE.Scene();
ghostScene.add(new THREE.HemisphereLight(0xc4d0e8, 0x686870, .5)); { const l = new THREE.DirectionalLight(0xd8dcec, .5); l.position.set(.5, .7, 1); ghostScene.add(l); }
const GU = { tFog: { value: null }, uMap: { value: new THREE.Vector2(1, 1) }, uP: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3(GHOST.now, GHOST.mem, GHOST.me) } };
const MASK = k => `
 float gK; { vec2 q = G_AT.xz; vec2 dd = vWP.xz - uP.xz; float fr = dot(dd, vec2(.7071)), la = abs(dot(dd, vec2(.7071, -.7071))), cut = fr > .25 && fr < 9. && la < 2.2 + fr * .4 ? 1. : 0.;
 // 這一點在哪個方向的牆上：只看那面牆的兩邊，不然隔間牆會往沒看過的房間露出一小段
 vec2 on = step(abs(fract(q) - .5), vec2(.09)); if (on.x + on.y < .5) on = vec2(1.);
 float a = max(on.x * texture2D(tFog, (q - vec2(.4, 0.)) / uMap).r, on.y * texture2D(tFog, (q - vec2(0., .4)) / uMap).r), b = max(on.x * texture2D(tFog, (q + vec2(.3, .15)) / uMap).r, on.y * texture2D(tFog, (q + vec2(.15, .3)) / uMap).r);
 float s = max(a * (b < .1 ? 1. : cut), b * cut); gK = mix(uA.y * smoothstep(.05, .3, s), uA.x, smoothstep(.45, .95, s)) * ${k.toFixed(2)};
 vec3 v = normalize(vec3(1., 1.25, 1.)), r = vWP - uP; r -= dot(r, v) * v; gK *= mix(uA.z, 1., smoothstep(.45, 1.1, length(r))); if (gK < .02) discard; }`;
const made2 = new Map();
// 原本的材質 → 疊圖用的材質（同樣的顏色與壁紙，不會被切掉；透明度寫在 alpha）
function ghostMat(m, door, wallpaper) {
  const key = m.uuid + door; if (made2.has(key)) return made2.get(key); const paper = m.userData.cut.paper;
  const n = new THREE.MeshLambertMaterial({ color: m.color, vertexColors: m.vertexColors, side: THREE.DoubleSide, blending: THREE.NoBlending }), k = (door ? GHOST.door : 1) * (m.transparent ? GHOST.glass : 1);
  n.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, GU);
    sh.vertexShader = 'varying vec3 vWP, vWN, vAT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz; vAT = (modelMatrix * vec4(0., 0., 0., 1.)).xyz; vWN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = 'varying vec3 vWP, vWN, vAT;\nuniform sampler2D tFog; uniform vec2 uMap; uniform vec3 uP, uA;\n' + sh.fragmentShader.replace('void main() {', 'void main() {' + MASK(k).replace('G_AT', door ? 'vAT' : 'vWP')).replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a = min(gK, .85);');
    if (paper) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', wallpaper);
  };
  n.customProgramCacheKey = () => `ghost${paper ? 'P' : ''}${door ? 'D' : ''}${k}`; made2.set(key, n); return n;
}
let root = null, pairs = [], rev0 = -1;
// 每張畫面：rootNow＝這一層的 3D 物件；rev＝破掉的門窗數，變了就重新收集
export function ghostSync(rootNow, rev, u, wallpaper) {
  if (root !== rootNow || rev !== rev0) {
    for (const p of pairs) ghostScene.remove(p.g); pairs = []; root = rootNow; rev0 = rev; root.updateMatrixWorld(true);
    root.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const L = Array.isArray(o.material) ? o.material : [o.material]; if (!L[0].userData.cut || L[0].emissiveIntensity > 1) return;
      let dyn = null; for (let q = o; q; q = q.parent) if (q.userData.dyn) dyn = q; const door = !!dyn && !L[0].transparent, ms = L.map(x => ghostMat(x, door, wallpaper));
      const g = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? ms : ms[0]); g.matrixAutoUpdate = false; g.matrix.copy(o.matrixWorld); ghostScene.add(g); pairs.push({ o, g, dyn }); });
  }
  // 門窗：沒看過的、本來就畫得出來的都不用疊，直接跳過（門的模型很細，全部多畫一次手機會變慢）
  const need = new Map();
  for (const p of pairs) { if (!p.dyn) continue; let n = need.get(p.dyn);
    if (n === undefined) { const { x, z } = p.dyn.position, c = inCut(x, z, u.x, u.z), far = u.seen(x - .35, z) || u.seen(x, z - .35), near = u.seen(x + .35, z + .15) || u.seen(x + .15, z + .35); need.set(p.dyn, n = (far || near) && (c || !near || Math.hypot(x - u.x, z - u.z) < 1.5)); }
    p.g.visible = n && p.o.visible; if (p.g.visible) { p.g.matrix.copy(p.o.matrixWorld); p.g.matrixWorldNeedsUpdate = true; } }
  GU.tFog.value = u.fog; GU.uMap.value.copy(u.map); GU.uP.value.set(u.x, .5, u.z); return pairs.length;
}
