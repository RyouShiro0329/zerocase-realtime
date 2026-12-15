// 休息、短暫失神、營火（T-024 第二個 PR）：恢復量、開始與醒來的條件、醒來之後的影響、失神的時間點、營火的燃燒與火光範圍
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const F = await import(pathToFileURL(path.resolve(__dirname, '../../src/fatigue.js')).href);
  const R = await import(pathToFileURL(path.resolve(__dirname, '../../src/rest.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const reset = (v = 0) => { F.NOW.s = 0; F.TIRED.v = v; R.AFTER.grogT = 0; R.AFTER.soreS = -1; R.FAINT.t = 0; R.afterTick(0); };
  const P0 = () => ({ x: 0, z: 0, dead: false, bleed: 0, grabT: 0, downT: 0, rootT: 0, burnT: 0 });

  // 恢復量：小睡 4 小時 35%、深睡 8 小時床上全滿；床 ×1、沙發 ×0.8、地板 ×0.6、營火旁的地板 ×0.8
  ok(R.REST.nap.h === 4 && R.REST.deep.h === 8, '小睡 4 小時、深睡 8 小時');
  ok(near(R.recover('nap', 'bed'), 35) && near(R.recover('deep', 'bed'), 100), '床：小睡 35%、深睡 100%', [R.recover('nap', 'bed'), R.recover('deep', 'bed')]);
  ok(near(R.recover('deep', 'sofa'), 80) && near(R.recover('deep', 'floor'), 60) && near(R.recover('nap', 'floor'), 21), '沙發 ×0.8、地板 ×0.6', [R.recover('deep', 'sofa'), R.recover('deep', 'floor'), R.recover('nap', 'floor')]);
  ok(near(R.recover('deep', 'floor', true), 80) && near(R.recover('deep', 'bed', true), 100) && near(R.recover('deep', 'sofa', true), 80), '營火只幫到睡地板的人（×0.8），床和沙發不變');

  // 睡覺：照睡了多久恢復；睡滿才回傳 true；被吵醒只拿到一部分
  reset(90); let S = R.begin('nap', 'bed', false);
  F.NOW.s = 2 * 3600; ok(R.restTick(S) === false && near(F.TIRED.v, 90 - 17.5), '小睡睡到一半（2 小時）：恢復一半、還沒睡滿', F.TIRED.v);
  F.NOW.s = 4 * 3600; ok(R.restTick(S) === true && near(F.TIRED.v, 55), '小睡睡滿：90% → 55%', F.TIRED.v);
  F.NOW.s = 9 * 3600; R.restTick(S); ok(near(F.TIRED.v, 55), '超過睡滿的時間不會多恢復', F.TIRED.v);
  reset(100); S = R.begin('deep', 'bed', false); F.NOW.s = 8 * 3600; ok(R.restTick(S) && near(F.TIRED.v, 0), '深睡在床上睡滿：100% → 0%', F.TIRED.v);
  reset(20); S = R.begin('deep', 'bed', false); F.NOW.s = 8 * 3600; R.restTick(S); ok(F.TIRED.v === 0, '疲勞不會降到 0 以下', F.TIRED.v);
  reset(100); S = R.begin('deep', 'floor', false); F.NOW.s = 8 * 3600; R.restTick(S); ok(near(F.TIRED.v, 40), '深睡睡地板：100% → 40%', F.TIRED.v);

  // 開始的條件：附近沒有察覺到你的敵人、沒有在流血
  const E = (o) => ({ x: 3, z: 0, dead: false, state: 'idle', moveSpeed: 0, ...o });
  ok(R.blocked(P0(), []) === '' && R.blocked(P0(), [E({ state: 'idle' }), E({ state: 'wander', moveSpeed: .5 })]) === '', '附近的敵人沒有察覺到你：可以睡');
  ok(R.blocked({ ...P0(), bleed: 1 }, []).includes('流血'), '流血中不能睡', R.blocked({ ...P0(), bleed: 1 }, []));
  ok(R.blocked(P0(), [E({ state: 'chase' })]) !== '' && R.blocked(P0(), [E({ state: 'investigate' })]) !== '', '有敵人在追你、或正過來查看：不能睡');
  ok(R.blocked(P0(), [E({ state: 'chase', dead: true })]) === '' && R.blocked(P0(), [E({ state: 'investigate', x: R.REST.aware + 1 })]) === '', '死掉的、離得夠遠才過來查看的不算');
  ok(R.blocked(P0(), [E({ state: 'chase', x: 500 })]).includes('正在追人') && R.blocked(P0(), [E({ state: 'investigate' })]).includes('察覺'), '在追的不管多遠都算（整張地圖）：不能睡，提示寫的是「正在追人」；過來查看的寫「察覺到你」', [R.blocked(P0(), [E({ state: 'chase', x: 500 })]), R.blocked(P0(), [E({ state: 'investigate' })])]);
  ok(R.blocked({ ...P0(), dead: true }, []) !== '' && R.blocked({ ...P0(), grabT: 1 }, []) !== '' && R.blocked({ ...P0(), burnT: 1 }, []) !== '', '倒下、被抱住、著火時不能睡');

  // 小睡是淺眠：有東西走近就醒；站著不動的不算
  ok(R.napWake(P0(), [E({ state: 'wander', moveSpeed: .5 })]) === true, '小睡：走動的敵人靠近到 5 公尺內就醒');
  ok(R.napWake(P0(), [E({ state: 'idle', moveSpeed: 0 })]) === false, '小睡：站著不動的不會吵醒你');
  ok(R.napWake(P0(), [E({ state: 'wander', moveSpeed: .5, x: R.REST.napWake + .5 })]) === false && R.napWake(P0(), [E({ state: 'chase', dead: true })]) === false, '小睡：範圍外的、死掉的不算');
  ok(R.napWake(P0(), [E({ state: 'chase', moveSpeed: 0 })]) === true, '小睡：已經在追你的一定醒');
  // 深睡：撞門、破門、砸玻璃的聲音在 10 公尺內才醒
  ok(R.bangWake(P0(), 'bang', 6, 0) && R.bangWake(P0(), 'crack', 0, 9) && R.bangWake(P0(), 'glass', 1, 1), '深睡：撞門、破門、砸玻璃聲在範圍內會醒');
  ok(!R.bangWake(P0(), 'bang', R.REST.bangWake + 1, 0) && !R.bangWake(P0(), 'step', 1, 0) && !R.bangWake(P0(), undefined, 1, 0), '深睡：太遠的撞門聲、其他聲音不會醒');
  ok(R.isBang('bang') && !R.isBang('groan'), 'isBang 只認撞門類的聲音');

  // 醒來之後
  reset(40); S = R.begin('nap', 'bed', false); F.NOW.s = 3600; R.restTick(S); let r = R.wake(S, true); R.afterTick(0);
  ok(near(r.hours, 1) && near(r.from, 40) && near(r.to, 40 - 8.75) && !r.sore, '醒來的摘要：睡了多久、疲勞從多少到多少', r);
  ok(R.groggy() && near(F.slowK(), R.REST.grogSlow) && near(F.moveK(), R.REST.grogMove), '被驚醒：幾秒內動作遲鈍（手上動作慢、走路慢）', [F.slowK(), F.moveK()]);
  R.afterTick(R.REST.grog + .1); ok(!R.groggy() && F.slowK() === 1 && F.moveK() === 1, '遲鈍過幾秒就恢復', [F.slowK(), F.moveK()]);
  reset(40); S = R.begin('nap', 'bed', false); F.NOW.s = 3600; R.wake(S, false); R.afterTick(0); ok(!R.groggy() && F.slowK() === 1, '自己醒來的不會遲鈍');
  reset(40); S = R.begin('deep', 'floor', true); F.NOW.s = 8 * 3600; r = R.wake(S, false); R.afterTick(0);
  ok(r.sore && R.sore() && near(F.spreadK(), R.REST.soreSpread), '睡地板醒來痠痛：瞄準線變粗（旁邊有營火也一樣）', F.spreadK());
  F.NOW.s += R.REST.soreH * 3600 + 1; R.afterTick(0); ok(!R.sore() && F.spreadK() === 1, '痠痛過幾個小時就好', F.spreadK());
  reset(80); S = R.begin('deep', 'bed', false); F.NOW.s = 8 * 3600; r = R.wake(S, false); ok(!r.sore && !R.sore(), '睡床不會痠痛');
  reset(80); S = R.begin('deep', 'floor', false); F.NOW.s = 600; r = R.wake(S, false); ok(!r.sore, '在地板上才躺一下就起來：不會痠痛');
  reset(95); R.AFTER.soreS = 99999; R.afterTick(0); ok(near(F.spreadK(), 1.5 * R.REST.soreSpread), '痠痛和疲勞的瞄準線倍率相乘', F.spreadK());

  // 短暫失神：只在撐不住了，每 60 秒一次，不用機率。快睡著：眼皮垂下、撐開、又垂下，最後闔上約 1 秒，再睜開
  reset(); ok(R.FAINT.every === 60, '每 60 秒一次', R.FAINT.every);
  let dark = 0, first = -1, part = 0; const seq = []; for (let t = 0; t < 180; t += .05) { const v = R.faintTick(.05, true); if (t < 62) seq.push(v); if (v >= 1) { dark += .05; if (first < 0) first = t; } else if (v > 0) part += .05; }
  ok(near(first, 60, .11), '第一次整個闔上在 60 秒', first);
  ok(dark > 1.8 && dark < 2.3, '180 秒內闔上兩次、每次約 1 秒（第三次剛好還沒開始）', dark);
  ok(near(part, 2 * (R.FAINT.warn + R.FAINT.open), .5), '闔上之前眼皮先撐 3 秒、之後 0.6 秒睜開', part);
  { let ups = 0, downs = 0, peakBefore = 0; for (let i = 1; i < seq.length && seq[i] < 1; i++) { if (seq[i] > seq[i - 1] + 1e-9 && (i < 2 || seq[i - 1] <= seq[i - 2] + 1e-9)) ups++; if (seq[i] < seq[i - 1] - 1e-9 && seq[i - 1] > seq[i - 2] + 1e-9) { downs++; peakBefore = Math.max(peakBefore, seq[i - 1]); } }
    ok(ups >= 3 && downs >= 2 && peakBefore > .4 && peakBefore < 1, '快睡著：眼皮垂下來又撐開至少兩次，才撐不住闔上（不是一下全黑）', { 垂下幾次: ups, 撐開幾次: downs, 撐開前最多閉到: peakBefore }); }
  ok(R.droopCurve(0) === 0 && R.droopCurve(1) === 1, '撐不住的曲線：從睜開到闔上');
  // 驚醒（照主人的參考影片）：從閉著開始，睜開一條縫、又闔上、睜大一點、眨一下、才完全睜開
  { const w = []; for (let p = 0; p <= 1.0001; p += .01) w.push(R.wakeCurve(p)); let closes = 0, minBeforeFirstClose = 1; for (let i = 2; i < w.length; i++) if (w[i] < w[i - 1] - 1e-9 && w[i - 1] > w[i - 2] + 1e-9) { closes++; } for (let i = 0; i < w.length && !(i > 5 && w[i] >= .999); i++) minBeforeFirstClose = Math.min(minBeforeFirstClose, w[i]);
    ok(w[0] === 1 && Math.abs(w[w.length - 1]) < 1e-9, '驚醒的曲線：從闔著開始，最後完全睜開', [w[0], w[w.length - 1]]);
    ok(closes === 2, '驚醒：中間又闔上兩次（睜一條縫又闔上、睜大一點再眨一下）', closes);
    ok(minBeforeFirstClose > .6 && minBeforeFirstClose < .9, '驚醒：第一次只睜開一條縫', minBeforeFirstClose); }
  // 眼睛的形狀：橢圓形的開口，邊緣柔和；全睜時整個畫面都在開口裡，越閉越扁，全閉是 0
  { const E = R.EYE, n = (x, y, v) => Math.hypot(x / R.eyeRx(v), y / R.eyeRy(v));
    ok(n(50, 50, 0) <= E.edge, '全睜：畫面四個角落都在開口裡（不會暗）', n(50, 50, 0));
    ok(n(0, 50, .5) > 1 && n(0, 0, .5) === 0 && n(25, 0, .5) < E.edge && n(50, 0, .5) > E.edge && n(45, 30, .5) > 1, '閉到一半：上下全黑、中間清楚、兩邊眼角開始變暗、四個角落全黑（橢圓形的眼睛，不是上下兩條黑邊）', [n(0, 50, .5), n(25, 0, .5), n(50, 0, .5), n(45, 30, .5)]);
    ok(R.eyeRy(1) === 0 && R.eyeRy(.25) > R.eyeRy(.5) && R.eyeRy(.5) > R.eyeRy(.75), '越閉開口越扁，全閉時開口是 0', [R.eyeRy(.25), R.eyeRy(.5), R.eyeRy(.75), R.eyeRy(1)]);
    ok(R.eyeRx(.5) === E.rx && R.eyeRx(0) > 2 * E.rx, '半閉時眼角在畫面兩邊；快全睜時開口放大到蓋過整個畫面', [R.eyeRx(.5), R.eyeRx(0)]); }
  reset(); for (let t = 0; t < 59.9; t += .05) R.faintTick(.05, true); ok(R.faintTick(.05, false) === 0 && R.FAINT.t === 0, '疲勞降到 100% 以下：不闔眼，重新計時');
  reset(); let any = 0; for (let t = 0; t < 300; t += .05) any = Math.max(any, R.faintTick(.05, false)); ok(any === 0, '沒到撐不住了：永遠不會失神');

  // 營火
  reset(); ok(R.CAMP.fuel === 'firewood' && R.CAMP.tool === 'lighter', '配方：木柴＋打火機（不超過三樣）');
  const c = { x: 0, z: 0, until: 0 }; ok(!R.burning(c), '還沒點的營火不算在燒');
  R.addFuel(c); ok(R.burning(c) && near(R.hoursLeft(c), R.CAMP.burnH), '添一份木柴：燒 4 小時', R.hoursLeft(c));
  R.addFuel(c); ok(near(R.hoursLeft(c), 2 * R.CAMP.burnH), '還在燒時再添：往後加', R.hoursLeft(c));
  R.addFuel(c); R.addFuel(c); R.addFuel(c); ok(near(R.hoursLeft(c), R.CAMP.maxH), '最多疊到 12 小時', R.hoursLeft(c));
  F.NOW.s = 20 * 3600; ok(!R.burning(c) && R.hoursLeft(c) === 0, '時間到了就熄'); R.addFuel(c); ok(near(R.hoursLeft(c), R.CAMP.burnH), '熄掉以後再添：從現在算 4 小時', R.hoursLeft(c));
  ok(R.nearFire([c], 2, 0, R.CAMP.warm) && !R.nearFire([c], 5, 0, R.CAMP.warm), '離營火 3 公尺內才算睡在火邊');
  F.NOW.s = 99 * 3600; ok(!R.nearFire([c], 1, 0, R.CAMP.warm), '熄掉的營火不算');
  ok(R.lureR(0, false) === R.CAMP.lure && near(R.lureR(12, false), R.CAMP.lure * R.CAMP.lureDay) && R.lureR(12, true) === R.CAMP.lure, '火光引怪的範圍：晚上、室內照原本，白天在戶外打折', [R.lureR(0, false), R.lureR(12, false), R.lureR(12, true)]);
  // 躺下時慢慢闔上眼：從睜開到全閉，中間輕輕抬一下
  ok(R.closeCurve(0) === 0 && R.closeCurve(1) === 1 && R.CLOSE.t >= 2, '闔眼：從睜開到全閉，至少 2 秒');
  ok(R.closeCurve(.58) < R.closeCurve(.45) && R.closeCurve(.8) > R.closeCurve(.58), '闔眼中間眼皮輕輕抬一下再闔上', [R.closeCurve(.45), R.closeCurve(.58), R.closeCurve(.8)]);
  // 半夢半醒聽到的動靜（T-024 第三個 PR）
  ok(R.dreamLine('bang', 3, false) === '就在附近有東西在撞門。', '撞門：就在附近', R.dreamLine('bang', 3, false));
  ok(R.dreamLine('zstep', 8, true) === '隔著牆，不遠處傳來拖著腳步的聲音。', '隔著牆、不遠處的腳步聲', R.dreamLine('zstep', 8, true));
  ok(R.dreamLine('pistol_fire', 30, false) === '遠處傳來槍響。', '遠處的槍響', R.dreamLine('pistol_fire', 30, false));
  ok(R.dreamLine('click', 1, false) === null && R.dreamLine(undefined, 1, false) === null, '按鍵聲這類不寫');
  ok(R.rainLine(true) !== R.rainLine(false), '雨聲：室內、戶外寫法不同');
  console.log(`✓ rest：${n} 項通過`);
})().catch(e => { console.error('✗ rest：' + e.message); process.exit(1); });
