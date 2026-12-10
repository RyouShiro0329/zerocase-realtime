// 效能記錄（只記錄、不判定對錯）：在測試機上量畫面張數與遊戲時間速度，找出拖慢的元兇用（K-002）
//   一頁：正常（量兩次，排除剛開始的暖機）、藏起介面、系統字型、拿掉陰影、暫停聲音
//   兩頁（跟連線測試一樣，同一個瀏覽器開兩頁）：正常、兩頁都改系統字型、兩頁都藏起介面
//   也記下最久的一張畫面（連線測試的房主一張超過 2 秒就會跟不上）
const { run, settle } = require('../helpers/game.cjs');
const meas = p => p.evaluate(() => new Promise(r => { const g0 = __G.gt; let n = 0, mx = 0, lt = performance.now(); const t0 = lt; const f = () => { n++; const t = performance.now(); mx = Math.max(mx, t - lt); lt = t; if (t - t0 < 4000) requestAnimationFrame(f); else r(`${(n / 4).toFixed(1)} 張／秒（遊戲時間 ${((__G.gt - g0) / 4).toFixed(2)} 倍，最久 ${mx | 0} 毫秒）`); }; requestAnimationFrame(f); }));
const css = (p, s) => p.evaluate(s => { let e = document.getElementById('perfcss'); if (!e) { e = document.createElement('style'); e.id = 'perfcss'; document.head.append(e); } e.textContent = s; }, s);
const FONT = '*{font-family:sans-serif!important}', HUD = '#hud{display:none!important}', SHADOW = '*{box-shadow:none!important;text-shadow:none!important}';
run('效能記錄', async t => {
  const p = await t.page(); await t.solo(p, { kit: false }); await settle([p]);   // 暖機：等到 3 秒內沒有超過 1 秒的長畫面
  console.log('  一頁・正常：', await meas(p));
  console.log('  一頁・正常（第二次）：', await meas(p));
  await css(p, HUD); console.log('  一頁・藏起介面：', await meas(p));
  await css(p, FONT); console.log('  一頁・系統字型：', await meas(p));
  await css(p, SHADOW); console.log('  一頁・沒有陰影：', await meas(p));
  await css(p, ''); console.log('  一頁・恢復正常：', await meas(p));
  await p.evaluate(() => __G.audioCtx()?.suspend()); console.log('  一頁・暫停聲音：', await meas(p));
  await p.close();
  // 兩頁：同一個 context，跟連線測試一樣
  const ctx = await t.newContext(), a = await t.page('', null, ctx), b = await t.page('', null, ctx);
  for (const q of [a, b]) await t.solo(q, { kit: false });
  await settle([a, b]);
  const both = async label => { const [x, y] = await Promise.all([meas(a), meas(b)]); console.log(`  兩頁・${label}：第 1 頁 ${x}／第 2 頁 ${y}`); };
  await both('正常'); await both('正常（第二次）');
  for (const q of [a, b]) await css(q, FONT); await both('系統字型');
  for (const q of [a, b]) await css(q, HUD); await both('藏起介面');
  for (const q of [a, b]) await css(q, ''); await both('恢復正常');
  t.check(true, '效能記錄完成（只記錄，不判定）');
});
