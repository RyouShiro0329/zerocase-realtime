// 搜索點的亮光（主人 2026-12-17：在視野內的時候像 PS1 老遊戲的道具一樣閃一下）與它的位置。
// 位置分兩種：有家具的照家具實際佔的範圍放在正面（AUTO，高度公尺）；沒有家具的（窗戶、電梯面板、公佈欄）一個一個對到文字說的那樣東西上（POINT）。
import * as THREE from 'three';
// 家具種類 → [離地幾公尺, 1＝正面邊緣、0＝正中間]
export const AUTO = { nightstand: [.62, .6], desk: [.82, .5], fridge: [.98, .8], wardrobe: [1.15, 1], cabinet: [1.0, 1], sink: [.92, .3], luggage: [.25, 0], body: [.30, 0], cart: [.90, 0], counter: [1.0, .6], table: [.82, 0], bed: [.62, 0], shelf: [1.1, 1], document: [null, 0] };
// 「樓層:名稱」→ at：亮光的 [x, z, 離地公尺]；from：人要站在哪附近（沒寫就是地圖上原本那一格的中心）；prop：順便擺出來的模型 [零件, x, z, 背面朝哪邊的牆]
export const POINT = {
  'hotel_3f:312 窗戶': { at: [28, 22.4, .95] },
  'hotel_3f:電梯門': { at: [21.6, 6.85, 1.05], prop: ['crowbar', 21.5, 6.5, null] },
  'hotel_3f:電梯面板': { at: [24.5, 6.63, 1.3], from: [24.5, 7.3], prop: ['liftpanel', 24.5, 7, 'N'] },
  'hotel_3f:製冰機底下': { at: [18, 7.15, .08], from: [18, 7.6] },
  'hotel_2f:卡住門的滅火器': { at: [3.15, 12.2, .45], from: [3, 11.7], prop: ['extinguisher', 3.15, 12.2, null] },
  'hotel_2f:204 的床': { at: [8.9, 21.2, .75], from: [8.1, 20.2] },
  'hotel_2f:送菜升降機': { at: [39.5, 15.66, 1.15], from: [39.5, 16.3], prop: ['dumbwaiter', 39.5, 16, 'N'] },
  'hotel_2f:露台欄杆': { at: [24.5, 28.45, 1.08] },
  'hotel_1f:公佈欄': { at: [25.75, 16.66, 1.35], from: [25.7, 17.2], prop: ['noticeboard', 25.75, 16.6, null] },
  // 街區之後會整個重做（主人 2026-12-17），先不調：亮光就在地圖上原本那一點
};
// 四角的光：中心亮、四道細長的光，斜的四道短一點
let TEX = null;
function starTex() {
  if (TEX) return TEX; const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = (x - 31.5) / 32, b = (y - 31.5) / 32, r = Math.hypot(a, b), ray = (p, q, len, w) => Math.max(0, 1 - Math.abs(p) / len) ** 1.6 * Math.max(0, 1 - Math.abs(q) / (w * (1 - Math.min(.92, Math.abs(p) / len)))), u = (a + b) * .7071, v = (a - b) * .7071;
    const i = Math.min(1, Math.max(0, 1 - r / .15) * 1.2 + ray(a, b, 1, .11) + ray(b, a, 1, .11) + .6 * (ray(u, v, .5, .1) + ray(v, u, .5, .1)) + .12 * Math.max(0, 1 - r / .5) ** 2), k = (y * n + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255; d.data[k + 3] = i * 255;
  }
  g.putImageData(d, 0, 0); return TEX = new THREE.CanvasTexture(c);
}
// 鏡頭方向（斜俯視，正交）：往鏡頭移 near 格，畫面上的位置不變，但不會被家具自己擋住。中間有牆就只移到牆前面（world.js 算），牆還是擋得住它（主人 2026-12-17 錄影：亮光穿牆）
export const TO_CAM = new THREE.Vector3(1, 1.25, 1).normalize(), NEAR = .7;
export function makeGlint(x, y, z, near = NEAR) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color: new THREE.Color(2.6, 2.5, 2.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  m.position.set(x, y, z).addScaledVector(TO_CAM, near); m.userData.dyn = true; m.visible = false; return m;
}
export const PERIOD = 2.6, FLASH = .5, SIZE = .72;   // 多久閃一次、一次多長（秒）、光最大多寬（格）
// 每張畫面：看得到才閃；剛進視野時馬上先閃一下
export function glintTick(s, seen, dt) {
  if (!seen) { s.m.visible = false; if ((s.gu = (s.gu || 0) + Math.max(0, dt)) > .8) s.gt = -1; return; }   // 在視野邊緣晃來晃去不會一直重閃
  s.gu = 0;
  if (!(s.gt >= 0)) s.gt = 0; else s.gt = (s.gt + Math.max(0, dt)) % (PERIOD + (s.gp || 0));
  const k = s.gt / FLASH; s.m.visible = k < 1; if (k >= 1) return;
  const e = Math.sin(Math.PI * Math.min(1, k)) ** .8; s.m.scale.setScalar(Math.max(.01, SIZE * e)); s.m.material.rotation = (k - .5) * .9; s.m.material.opacity = Math.min(1, e * 1.3);
}
