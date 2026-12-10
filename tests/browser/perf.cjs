// 效能記錄（只記錄、不判定對錯）：測試機上量幾種情況的畫面張數與遊戲時間速度，找出拖慢的元兇用（K-002）
//   正常、藏起介面（#hud）、改用系統字型、拿掉按鈕陰影、暫停聲音；也記下最久的一張畫面（連線測試會在一頁卡住 10 秒時斷線）
const { run } = require('../helpers/game.cjs');
run('效能記錄', async t => {
  const p = await t.page(); await t.solo(p, { kit: false });
  const meas = () => p.evaluate(() => new Promise(r => { const g0 = __G.gt; let n = 0, mx = 0, lt = performance.now(); const t0 = lt; const f = () => { n++; const t = performance.now(); mx = Math.max(mx, t - lt); lt = t; if (t - t0 < 4000) requestAnimationFrame(f); else r(`${(n / 4).toFixed(1)} 張／秒，遊戲時間 ${((__G.gt - g0) / 4).toFixed(2)} 倍，最久一張 ${mx | 0} 毫秒`); }; requestAnimationFrame(f); }));
  await p.waitForTimeout(2000);
  const css = s => p.evaluate(s => { let e = document.getElementById('perfcss'); if (!e) { e = document.createElement('style'); e.id = 'perfcss'; document.head.append(e); } e.textContent = s; }, s);
  console.log('  正常：', await meas());
  await css('#hud{display:none!important}'); console.log('  藏起介面：', await meas());
  await css('*{font-family:sans-serif!important}'); console.log('  系統字型：', await meas());
  await css('*{box-shadow:none!important;text-shadow:none!important}'); console.log('  沒有陰影：', await meas());
  await css(''); console.log('  恢復正常：', await meas());
  console.log('  聲音狀態：', await p.evaluate(() => __G.audioCtx()?.state || '沒有啟動'));
  await p.evaluate(() => __G.audioCtx()?.suspend()); await p.waitForTimeout(300); console.log('  暫停聲音：', await meas());
  t.check(true, '效能記錄完成（只記錄，不判定）');
});
