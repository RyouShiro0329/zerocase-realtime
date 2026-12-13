// 感知（T-021，主人 2026-12-13 定案，細節見 docs/DESIGN.md「感知：視野、紅色箭頭、隔牆聲音」）
// 這個檔只放資料與換算，不碰畫面，單元測試直接 import；畫在主角腳邊的部分在 main.js 的 senseDraw。
import { up } from './stats.js';

// 前方視野：左右各 60°（共 120°）、最遠 15 公尺；身邊 1 公尺一圈不管朝向都看得到（主人 2026-12-13 試玩後身邊一圈從 2.5 公尺改小）
export const VIEW = { cone: Math.PI / 3, far: 15, near: 1 };
// range：紅色箭頭的感知範圍（感知 0 的人，公尺），每點感知 +5%（stats.js 的 up）
// dark：敵人站在暗處（手電筒照到算亮處）範圍 ×0.5；still：不動的敵人 ×0.5；stillSpd：每秒移動少於這個算不動
// wall：隔牆聽得到的距離＝聲音原本的範圍 ×0.6 ×感知倍率
// arc：隔牆聲音的方向偏差範圍（半角，感知 0 是 ±40°，感知越高越窄）；jit：灰色箭頭的方向故意歪掉最多半角的幾成；cueT：灰色箭頭幾秒淡掉
// （主人 2026-12-13 試看後把淡白色弧改成灰色箭頭；arc 還是「同一個方向」的判斷範圍與歪掉的基準）
export const SENSE = { range: 15, dark: .5, still: .5, stillSpd: .05, wall: .6, arc: 40 * Math.PI / 180, jit: .5, cueT: 1.5 };

// 敵人在不在前方視野角度內，或在身邊一圈內（距離另外看感知範圍）
export function inCone(px, pz, fx, fz, x, z) {
  const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
  if (d <= VIEW.near) return true;
  const fl = Math.hypot(fx, fz) || 1;
  return (dx * fx + dz * fz) / (d * fl) >= Math.cos(VIEW.cone) - 1e-9;
}
// 紅色箭頭的感知範圍：感知 0＝15 公尺、感知 5＝18.75 公尺；暗處、不動各 ×0.5（兩個都中＝1/4）
export const arrowRange = (lit, moving) => SENSE.range * up('per') * (lit ? 1 : SENSE.dark) * (moving ? 1 : SENSE.still);
// 顯示紅色箭頭的條件：還活著、在前方視野角度內、中間沒有牆（clear）、距離在感知範圍內
export function arrowOn(e, P, clear, lit) {
  if (!e || e.dead) return false;
  const d = Math.hypot(e.x - P.x, e.z - P.z);
  if (d > arrowRange(lit, (e.moveSpeed || 0) > SENSE.stillSpd)) return false;
  return inCone(P.x, P.z, P.fx, P.fz, e.x, e.z) && !!clear;
}
// 隔牆聲音：聽得到的距離（R＝那個聲音原本的範圍）、偏差範圍的半角、灰色箭頭的方向偏差
export const hearRange = R => R * SENSE.wall * up('per');
export const arcHalf = () => SENSE.arc / up('per');
export const cueAngle = (px, pz, x, z, rnd = Math.random()) => Math.atan2(z - pz, x - px) + (rnd * 2 - 1) * arcHalf() * SENSE.jit;
// 中間有牆（clear＝false）而且在聽得到的距離內才出現灰色箭頭；中間沒牆的（例如在背後）不出現（主人 2026-12-13 選 A；
// 試玩時試過背後的也出現，主人覺得少了「聽到腳步、緊張到處找敵人」的感覺，改回只有隔牆）
export const hearOn = (d, R, clear) => !clear && d <= hearRange(R);
// 敵人的腳步聲傳多遠（主人 2026-12-13 選）：走路 9 公尺，奔跑 15 公尺（照現實估：平常走路的腳步聲安靜時約 10 公尺聽得到，跑起來大聲很多）。
// spd：現在每秒走幾格；walk：這種敵人走路的速度，超過 1.15 倍算在跑
export const STEP = { walk: 9, run: 15, runK: 1.15 };
export const stepRange = (spd, walk) => spd > walk * STEP.runK ? STEP.run : STEP.walk;
