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
    q.m.line.opacity = .3 * q.k; q.m.sill.opacity = .5 * q.k; q.m.fill.opacity = (d.open ? .08 : .2) * q.k; q.edge.visible = !!d.open;   // 關著：門板是一塊填色；開著：只剩框和轉開的門板
    q.leaf.visible = !d.broken; q.leaf.rotation.y = -(d.a || 0) * 1.45;
  }
  return n;
}
export const markOf = d => made.get(d) || null;
