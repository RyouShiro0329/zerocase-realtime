// 平底鍋、開山刀、木矛的道具圖示：自己拍的 3D 模型（three.js，在無頭瀏覽器裡畫），64×64 透明背景，色調跟其他圖示（文字版搬來的）靠近。
// 用法：node tools/icons/weapons.cjs   → assets/icons/pan.webp、machete.webp、woodSpear.webp
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../..'), { chromium } = require(path.join(ROOT, 'node_modules/playwright')), esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
const PAGE = `import * as THREE from 'three';
const mat = (c, r, m) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const DARKW = mat(0x4e3220, .85, 0), IRON = mat(0x4a423c, .55, .5), BLADE = mat(0x55565a, .5, .5), EDGE = mat(0xb4b0a8, .35, .5), POLE = mat(0x6e5138, .85, 0), RAW = mat(0xd8bc90, .8, 0);
const add = (g, geo, m, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const poly = (pts, d) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }); };
// 全部躺在 xy 平面：+x 是前端，鏡頭從 +z 看
const MAKE = {
  machete(g) {
    add(g, poly([[-.02, -.045], [.5, -.075], [.66, -.05], [.72, .02], [.66, .035], [-.02, .035]], .012), BLADE);
    add(g, poly([[-.01, -.052], [.5, -.083], [.66, -.056], [.65, -.046], [.5, -.066], [-.01, -.038]], .014), EDGE, [0, 0, .001]);
    add(g, poly([[-.02, -.04], [-.02, .038], [-.16, .034], [-.24, .02], [-.26, -.055], [-.21, -.06], [-.15, -.034]], .04), DARKW, [0, 0, -.014]);
    for (const x of [-.06, -.12, -.18]) add(g, new THREE.CylinderGeometry(.009, .009, .06, 12), EDGE, [x, 0, .006], [Math.PI / 2, 0, 0]);
  },
  pan(g) {
    const pt = [[0, 0], [.2, 0], [.225, .012], [.265, .075], [.28, .08], [.28, .068], [.24, 0], [.215, -.02], [0, -.02]].map(p => new THREE.Vector2(...p));
    add(g, new THREE.LatheGeometry(pt, 64), Object.assign(IRON.clone(), { side: THREE.DoubleSide }), [.18, 0, 0], [Math.PI / 2, 0, 0]);
    add(g, poly([[-.07, -.028], [-.07, .028], [-.36, .034], [-.44, .024], [-.45, 0], [-.44, -.024], [-.36, -.034]], .022), IRON, [0, 0, .045]);
    add(g, new THREE.CylinderGeometry(.012, .012, .04, 16), mat(0x14100e, 1, 0), [-.405, 0, .06], [Math.PI / 2, 0, 0]);
  },
  woodSpear(g) {
    add(g, new THREE.CylinderGeometry(.024, .026, .95, 14), POLE, [-.1, 0, 0], [0, 0, -Math.PI / 2]);
    add(g, new THREE.CylinderGeometry(.003, .024, .2, 7), RAW, [.475, 0, 0], [0, 0, -Math.PI / 2]);
  },
};
window.shot = (k, span) => {
  const N = 512, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(N, N, false); r.shadowMap.enabled = true;
  const s = new THREE.Scene(), g = new THREE.Group(); MAKE[k](g); s.add(g);
  g.rotation.set(-.35, .3, Math.PI / 4, 'ZXY'); g.position.sub(new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()));
  s.add(new THREE.HemisphereLight(0xfff0dc, 0x3a2a1c, 1.6)); const d = new THREE.DirectionalLight(0xffe2ba, 3.4); d.position.set(-1, 2, 2.2); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); s.add(d);
  const h = span / 2, c = new THREE.OrthographicCamera(-h, h, h, -h, .1, 10); c.position.z = 3; r.render(s, c);
  const q = document.createElement('canvas'); q.width = q.height = N; const x = q.getContext('2d'); x.drawImage(r.domElement, 0, 0);
  // 髒污、鏽斑：大小兩層雜點，蓋在畫好的地方
  const im = x.getImageData(0, 0, N, N), D = im.data; let z = 11; const rnd = () => (z = z * 16807 % 2147483647) / 2147483647, grid = n => { const a = Array.from({ length: (n + 1) ** 2 }, rnd); return (u, v) => { const X = u * n, Y = v * n, i = X | 0, j = Y | 0, f = X - i, e = Y - j, w = (p, o) => a[(j + o) * (n + 1) + i + p]; return (w(0, 0) * (1 - f) + w(1, 0) * f) * (1 - e) + (w(0, 1) * (1 - f) + w(1, 1) * f) * e; }; }, A = grid(24), B = grid(70);
  for (let i = 0; i < N * N; i++) { const o = i * 4; if (!D[o + 3]) continue; const n = A(i % N / N, (i / N | 0) / N) * .6 + B(i % N / N, (i / N | 0) / N) * .4, k = .62 + n * .75, rust = Math.max(0, n - .58) * 1.6; D[o] = Math.min(255, D[o] * k + rust * 60); D[o + 1] = D[o + 1] * k * (1 - rust * .35); D[o + 2] = D[o + 2] * k * (1 - rust * .7); }
  x.putImageData(im, 0, 0);
  const t = document.createElement('canvas'); t.width = t.height = 64; const y = t.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(q, 0, 0, 64, 64); return t.toDataURL('image/webp', .86);
};`;
(async () => {
  const js = (await esbuild.build({ stdin: { contents: PAGE, resolveDir: ROOT }, bundle: true, format: 'iife', write: false })).outputFiles[0].text;
  const b = await chromium.launch(), pg = await b.newPage(); await pg.setContent('<html><body></body></html>'); await pg.addScriptTag({ content: js });
  for (const [k, span] of [['pan', .94], ['machete', .94], ['woodSpear', .98]]) fs.writeFileSync(path.join(ROOT, 'assets/icons', k + '.webp'), Buffer.from((await pg.evaluate(([k, s]) => window.shot(k, s), [k, span])).split(',')[1], 'base64'));
  await b.close();
})();
