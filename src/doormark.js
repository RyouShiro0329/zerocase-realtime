// 門的標示（主人 2026-12-17：「被擋住的那面比較不好找門在哪裡」，選門框線＋門檻亮線）
// 靠鏡頭那面牆會被切掉、只剩牆腳，牆上的門也跟著不見；這裡把看過的門補上細框線和門檻。疊在最後的畫面上，不受迷霧影響，所以「看過了沒」要自己判斷。
import * as THREE from 'three';
export const HALF = .36, TALL = 2.05 / 1.9;   // 門半寬、門高（格）
// 跟 world.js cutMat 的剖切範圍一樣：玩家和鏡頭之間這一塊的牆會被切掉
export const inCut = (x, z, px, pz) => { const a = x - px, b = z - pz, fr = (a + b) * .7071, la = Math.abs(a - b) * .7071; return fr > .25 && fr < 9 && la < 2.2 + fr * .4; };
// 門兩邊各一點：far＝背對鏡頭的那一面，near＝朝鏡頭的那一面（朝鏡頭的看過、又沒被切掉，門本來就畫得出來，不用標）
export function sides(x, z, horiz) { const c = [x + .5, z + .5], k = .35; return horiz ? { far: [c[0], c[1] - k], near: [c[0], c[1] + k] } : { far: [c[0] - k, c[1]], near: [c[0] + k, c[1]] }; }
export const wantMark = (farSeen, nearSeen, cut) => (farSeen || nearSeen) && (cut || !nearSeen);

export const markScene = new THREE.Scene();
const mat = (C, color, o) => new C({ color, transparent: true, opacity: o, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
const lines = p => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); return g; };
const rect = (x0, x1, y1) => [[x0, 0, 0], [x0, y1, 0], [x0, y1, 0], [x1, y1, 0], [x1, y1, 0], [x1, 0, 0]];
const FRAME = lines(rect(-HALF, HALF, TALL)), LEAF = lines([...rect(0, HALF * 2 - .04, TALL - .05), [0, 0, 0], [HALF * 2 - .04, 0, 0]]), FILL = new THREE.PlaneGeometry(HALF * 2 - .04, TALL - .05).translate(HALF - .02, TALL / 2, 0), SILL = new THREE.PlaneGeometry(HALF * 2, .13).rotateX(-Math.PI / 2), KNOB = new THREE.PlaneGeometry(.05, .05).translate(HALF * 2 - .13, TALL * .46, 0);
function make(d) {
  const g = new THREE.Group(), m = { line: mat(THREE.LineBasicMaterial, 0xd8c08a, 1), sill: mat(THREE.MeshBasicMaterial, 0xe6d2a0, 1), fill: mat(THREE.MeshBasicMaterial, 0x8a5a34, 1) }, leaf = new THREE.Group();
  leaf.position.x = -HALF + .02; const edge = new THREE.LineSegments(LEAF, m.line); leaf.add(new THREE.Mesh(FILL, m.fill), edge, new THREE.Mesh(KNOB, m.sill)); g.add(new THREE.Mesh(SILL, m.sill), new THREE.LineSegments(FRAME, m.line), leaf);
  g.position.copy(d.mesh.g.position); g.rotation.y = d.mesh.g.rotation.y; return { g, m, leaf, edge, horiz: Math.abs(g.rotation.y) < .1, k: 0 };
}
let cur = null; const made = new WeakMap();
// 每張畫面：doors＝這一層的門；P＝玩家；vis／seen(x, z)＝現在看得到／看過
export function doorMarks(doors, indoor, P, vis, seen, dt) {
  if (cur !== doors) { markScene.clear(); cur = doors; if (indoor) for (const d of doors) { if (!d.mesh) continue; if (!made.has(d)) made.set(d, make(d)); markScene.add(made.get(d).g); } }
  if (!indoor) return 0; let n = 0;
  for (const d of doors) {
    const q = made.get(d); if (!q) continue; const s = sides(d.x, d.y, q.horiz), on = wantMark(seen(...s.far), seen(...s.near), inCut(d.x + .5, d.y + .5, P.x, P.z)), now = on && (vis(...s.far) || vis(...s.near));
    q.k += ((on ? now ? 1 : .42 : 0) - q.k) * Math.min(1, (dt || .016) * 8); q.on = on; q.g.visible = q.k > .03; if (!q.g.visible) continue; n++;
    q.m.line.opacity = .3 * q.k; q.m.sill.opacity = .5 * q.k; q.m.fill.opacity = (d.open ? .14 : .42) * q.k; q.edge.visible = !!d.open;   // 關著：門板是一塊填色；開著：只剩框和轉開的門板
    q.leaf.visible = !d.broken; q.leaf.rotation.y = -(d.a || 0) * 1.45;
  }
  return n;
}
export const markOf = d => made.get(d) || null;

/* 半透明的牆（主人 2026-12-17：主人要求牆壁跟門都變半透明）
   被切掉的牆，用淡淡的一片牆補回來。只補「自己這一側看過」的牆；角色身上那一塊更淡；前面有東西擋著就不畫。 */
export const GHOST = { now: .29, mem: .14, me: .3 };   // 看得到的牆多濃、看過的牆多濃、角色身邊打幾折
const gMat = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { tFog: { value: null }, tD: { value: null }, uMap: { value: new THREE.Vector2(1, 1) }, uRes: { value: new THREE.Vector2(1, 1) }, uP: { value: new THREE.Vector3() }, uTop: { value: 1 }, uFar: { value: 200 }, uA: { value: new THREE.Vector3(GHOST.now, GHOST.mem, GHOST.me) } },
  vertexShader: 'attribute vec3 aN;varying vec3 vN,vP;void main(){vN=aN;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
  fragmentShader: `precision highp float;varying vec3 vN,vP;uniform sampler2D tFog;uniform highp sampler2D tD;uniform vec2 uMap,uRes;uniform vec3 uP,uA;uniform float uTop,uFar;
void main(){
 vec3 v=normalize(vec3(1.,1.25,1.));float z=gl_FragCoord.z-texture2D(tD,gl_FragCoord.xy/uRes).x;
 if(z>.0015&&texture2D(tFog,(vP.xz+v.xz*z*uFar+.07)/uMap).r>.1)discard;   // 前面有看過的東西才算擋住；沒看過的不能擋，不然會看出隔壁房家具的形狀
 vec2 d=vP.xz-uP.xz;float fr=dot(d,vec2(.7071)),la=abs(dot(d,vec2(.7071,-.7071))),cut=fr>.25&&fr<9.&&la<2.2+fr*.4?1.:0.;
 float a=texture2D(tFog,(vP.xz-vN.xy*.3)/uMap).r,b=texture2D(tFog,(vP.xz+vN.xy*.3)/uMap).r;
 float s=max(a*(b<.1?1.:cut),b*cut),k=mix(uA.y*smoothstep(.05,.3,s),uA.x,smoothstep(.45,.95,s));
 vec3 r=vP-uP;r-=dot(r,v)*v;k*=mix(uA.z,1.,smoothstep(.45,1.1,length(r)));
 float y=vP.y*1.9,t=(abs(vN.x)>.5?vP.z:vP.x)*1.9;
 vec3 c=y<.95?vec3(.34,.23,.16)*(step(.07,fract(t/.62))*.25+.75):mix(vec3(.47,.49,.40),vec3(.40,.42,.34),step(.5,fract(t*3.1)));
 if(vN.z>.5&&y>.95&&y<2.15){c=vec3(.45,.58,.68);k*=vN.z>1.5?0.:.6;}
 if(y>uTop*1.9-.07){c=vec3(.66,.60,.46);k*=1.5;}
 if(k<.01)discard;gl_FragColor=vec4(c,min(k,.8));
}` });
const ghosts = new WeakMap(); let ghost = null;
// cells：這一層的牆，每一段 [x0, z0, x1, z1, 底, 頂, 0 牆／1 窗／2 破掉的窗]
export function ghostGeo(cells) {
  const p = [], n = []; for (const [x0, z0, x1, z1, y0, y1, win] of cells) { const q = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y0, z0], [x1, y1, z1], [x0, y1, z0]], N = z0 === z1 ? [0, 1, win] : [1, 0, win]; for (const v of q) { p.push(...v); n.push(...N); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(n, 3)); return g;
}
export function wallGhost(key, indoor, cells, u, rev = 0) {   // rev：破了幾片玻璃，變了就重做
  if (!indoor) { if (ghost) ghost.visible = false; return; }
  if (!ghosts.has(key)) { const m = new THREE.Mesh(ghostGeo(cells()), gMat); m.frustumCulled = false; m.renderOrder = -1; m.userData.rev = rev; ghosts.set(key, m); }
  const m = ghosts.get(key); if (ghost !== m || m.parent !== markScene) { if (ghost) markScene.remove(ghost); markScene.add(ghost = m); } m.visible = true;
  if (m.userData.rev !== rev) { m.userData.rev = rev; m.geometry.dispose(); m.geometry = ghostGeo(cells()); }
  const U = gMat.uniforms; U.tFog.value = u.fog; U.tD.value = u.depth; U.uMap.value.copy(u.map); U.uRes.value.copy(u.res); U.uP.value.set(u.x, .5, u.z); U.uTop.value = u.top; U.uFar.value = u.far;
}
