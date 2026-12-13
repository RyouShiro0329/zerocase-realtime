// 感知（T-021）：前方視野、紅色箭頭的條件與感知範圍、隔牆聲音的距離與灰色箭頭
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const S = await import(pathToFileURL(path.resolve(__dirname, '../../src/stats.js')).href);
  const N = await import(pathToFileURL(path.resolve(__dirname, '../../src/sense.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const set = o => Object.assign(S.CHAR.attr, { str: 0, agi: 0, con: 0, per: 0, int: 0 }, o);
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const P = { x: 0, z: 0, fx: 1, fz: 0 }, deg = d => d * Math.PI / 180;
  const at = (d, a, ms = 1) => ({ x: Math.cos(deg(a)) * d, z: Math.sin(deg(a)) * d, moveSpeed: ms, dead: false });

  set({});
  ok(near(N.VIEW.cone, deg(60)) && N.VIEW.far === 15 && N.VIEW.near === 1, '前方視野：左右各 60°（共 120°）、最遠 15 公尺、身邊 1 公尺', N.VIEW);
  ok(N.inCone(0, 0, 1, 0, 10, 0) && N.inCone(0, 0, 1, 0, Math.cos(deg(59)) * 10, Math.sin(deg(59)) * 10), '前方、59° 在視野角度內');
  ok(!N.inCone(0, 0, 1, 0, Math.cos(deg(61)) * 10, Math.sin(deg(61)) * 10) && !N.inCone(0, 0, 1, 0, -10, 0), '61°、正後方不在視野角度內');
  ok(N.inCone(0, 0, 1, 0, -.9, 0) && !N.inCone(0, 0, 1, 0, -1.1, 0), '身邊 1 公尺內不管朝向都算');
  // 感知範圍：感知 0＝15 公尺、每點 +5%；暗處 ×0.5、不動 ×0.5
  ok(N.arrowRange(true, true) === 15, '感知 0、亮處、在動：15 公尺', N.arrowRange(true, true));
  ok(near(N.arrowRange(false, true), 7.5) && near(N.arrowRange(true, false), 7.5) && near(N.arrowRange(false, false), 3.75), '暗處、不動各減半，兩個都中剩 1/4');
  set({ per: 5 }); ok(near(N.arrowRange(true, true), 18.75), '感知 5：18.75 公尺（比 15 公尺的視野遠，提前知道）', N.arrowRange(true, true));
  // 箭頭的條件
  set({});
  ok(N.arrowOn(at(10, 0), P, true, true), '前方 10 公尺、沒牆、亮處、在動：有箭頭');
  ok(!N.arrowOn(at(10, 0), P, false, true), '中間有牆：沒有箭頭');
  ok(!N.arrowOn(at(10, 90), P, true, true), '在視野角度外（正側面 90°）：沒有箭頭');
  ok(!N.arrowOn(at(16, 0), P, true, true), '感知 0：16 公尺外沒有箭頭');
  set({ per: 5 }); ok(N.arrowOn(at(16, 0), P, true, true), '感知 5：16 公尺有箭頭'); set({});
  ok(!N.arrowOn(at(8, 0), P, true, false) && N.arrowOn(at(7, 0), P, true, false), '暗處：8 公尺沒有、7 公尺有');
  ok(!N.arrowOn(at(4, 0, 0), P, true, false) && N.arrowOn(at(3.5, 0, 0), P, true, false), '暗處又不動：4 公尺沒有、3.5 公尺有');
  ok(!N.arrowOn({ ...at(5, 0), dead: true }, P, true, true), '死掉的敵人沒有箭頭');
  // 隔牆聲音
  ok(near(N.hearRange(10), 6), '隔牆聽得到的距離＝原本範圍 ×0.6', N.hearRange(10));
  ok(N.hearOn(5, 10, false) && !N.hearOn(7, 10, false), '隔牆：6 公尺內聽得到、7 公尺聽不到');
  ok(!N.hearOn(2, 10, true), '中間沒牆（例如在背後）：不出現灰色箭頭（主人選：只有隔牆才顯示）');
  ok(near(N.arcHalf(), deg(40)), '感知 0：方向偏差範圍 ±40°');
  set({ per: 5 }); ok(near(N.arcHalf(), deg(32)) && near(N.hearRange(10), 7.5), '感知 5：方向偏差範圍變窄（±32°）、聽得更遠', [N.arcHalf(), N.hearRange(10)]); set({});
  { const a = [0, .5, 1].map(r => N.cueAngle(0, 0, 0, 5, r)), t = Math.PI / 2, h = N.arcHalf() * N.SENSE.jit;
    ok(near(a[1], t) && near(a[0], t - h) && near(a[2], t + h), '灰色箭頭的方向故意歪掉，最多半角的一半', a); }
  ok(N.stepRange(.5, .5) === 9 && N.stepRange(.85, .5) === 15 && N.stepRange(2.3, .9) === 15 && N.stepRange(.9, .9) === 9, '腳步聲：走路 9 公尺、奔跑 15 公尺（感染者走 0.5、跑 0.85；獵食者走 0.9、跑 2.3）');
  set({}); ok(near(N.hearRange(N.STEP.walk), 5.4) && near(N.hearRange(N.STEP.run), 9), '隔牆的腳步：走路 5.4 公尺、奔跑 9 公尺（感知 0）');
  console.log(`✓ sense：${n} 項通過`);
})().catch(e => { console.error('✗ sense：' + e.message); process.exit(1); });
