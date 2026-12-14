// 時間與疲勞（T-024 第一個 PR）：在遊戲裡實際量，確認倍率接對方向（單元測試 tests/unit/fatigue.test.cjs 只測換算）
// 量「速度」的檢查都在同一次 evaluate 裡讀數值和遊戲時間，再除以經過的遊戲時間，慢機器上也成立
const { run, until, gameTime, besideSpot, nearestSpot } = require('../helpers/game.cjs');
run('時間與疲勞', async t => {
  const p = await t.page(); await t.solo(p);
  await until(p, () => __G.P.cyc <= 0 && __G.P.moveSpeed < .01 && __G.P.swapT <= 0, null, 20000);
  const near = (v, want, tol) => Math.abs(v - want) <= want * tol;
  // 在一段遊戲時間的頭尾各讀一次，回傳每遊戲秒的變化量
  const rate = async (read, sec = .5) => { const a = await p.evaluate(read); await gameTime(p, sec, 60000); const b = await p.evaluate(read); return { per: (b[0] - a[0]) / (b[1] - a[1]), a, b }; };

  // 時間
  const F0 = await p.evaluate(() => ({ full: __G.FT.FAT.full, move: __G.FT.FAT.move, run: __G.FT.FAT.run, scale: __G.FT.TIME.scale }));
  const clk = await rate(() => [__G.FT.NOW.s, __G.gt]);
  t.check(near(clk.per, F0.scale, .02), '時間會走：遊戲裡 1 秒＝時鐘 30 秒', clk);
  const base = 100 / F0.full / 3600 * F0.scale;   // 站著每遊戲秒累積的疲勞（%）
  await p.evaluate(() => { __G.FT.TIRED.v = 10; });
  const st = await rate(() => [__G.FT.TIRED.v, __G.gt]);
  t.check(near(st.per, base, .05), '站著不動：疲勞照時間累積（醒 24 小時到 100%）', { 每秒: st.per, 應該: base });
  t.check(await p.evaluate(() => document.getElementById('tbT').textContent) === '第 1 天・夜晚', '開場上方列是「第 1 天・夜晚」');
  await p.evaluate(() => __G.FT.setHour(12));
  t.check(await until(p, () => document.getElementById('tbT').textContent === '第 2 天・白天', null, 20000), '時間到中午：上方列跟著變成「第 2 天・白天」', await p.evaluate(() => document.getElementById('tbT').textContent));
  await p.evaluate(() => document.getElementById('tSt').click());
  t.check(await until(p, () => /時間：第 2 天 12:\d\d/.test(document.getElementById('tdd').textContent) && document.getElementById('tdd').textContent.includes('疲勞'), null, 10000), '「狀態 ▾」看得到幾點幾分與疲勞', await p.evaluate(() => document.getElementById('tdd').textContent.slice(0, 120)));
  await p.evaluate(() => document.getElementById('tSt').click());

  // 瞄準線寬度：越累越寬（同一刻換疲勞值讀寬度）
  const sp = await p.evaluate(() => { const a = __G.aim; a.on = false; a.t = 0; const r = {}; for (const v of [0, 60, 80, 95, 100]) { __G.FT.TIRED.v = v; r[v] = __G.spread; } __G.FT.TIRED.v = 0; return r; });
  t.check(sp[60] === sp[0] && near(sp[80] / sp[0], 1.25, .001) && near(sp[95] / sp[0], 1.5, .001) && near(sp[100] / sp[0], 2, .001), '越累瞄準線越寬：很累 1.25 倍、精疲力竭 1.5 倍、撐不住了 2 倍', sp);

  // 瞄準線合起來的速度：越累越慢
  const aimRate = async v => { await p.evaluate(v => { const a = __G.aim; __G.FT.TIRED.v = v; a.on = true; a.t = 0; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; }, v); const r = await rate(() => [__G.aim.t, __G.gt, __G.aim.on, __G.aimFull()], .4); await p.evaluate(() => { __G.aim.on = false; }); return r; };
  const a0 = await aimRate(0), a1 = await aimRate(100);
  t.check(a0.b[2] && a1.b[2] && a0.b[0] < a0.b[3] && near(a0.per, 1, .08) && near(a1.per, .5, .08), '越累瞄準線合得越慢：清醒每秒 1、撐不住了每秒 0.5', { 清醒: a0, 撐不住了: a1 });

  // 搜索時間：精疲力竭兩倍
  const dur = async v => { await p.evaluate(v => { __G.FT.TIRED.v = v; __G.P.srch = null; }, v); let ok = false, n = 0; while (!ok && n++ < 5) { await p.evaluate(() => document.getElementById('bAct').click()); ok = await until(p, () => !!__G.srch, null, 2500); } return p.evaluate(() => { const q = __G.srch, d = q ? q.dur : 0; __G.P.srch = null; return [d, q ? q.k : '']; }); };
  await besideSpot(p, await nearestSpot(p, false)); await until(p, () => document.getElementById('bAct').textContent.startsWith('搜索'), null, 15000);
  const d0 = await dur(0), d1 = await dur(95);
  t.check(d0[1] === 'spot' && d1[1] === 'spot' && d0[0] > 0 && near(d1[0] / d0[0], 2, .001), '精疲力竭時搜索要花兩倍時間', { 清醒: d0, 精疲力竭: d1 });

  // 移動：再累跑步速度都一樣、看得出來在跑，只是體力掉得很快（主人 2026-12-14 選）；走路才會變慢
  await p.evaluate(() => { __G.FT.TIRED.v = 0; __G.aim.on = false; __G.P.st = 100; __G.keys.ShiftLeft = true; __G.keys.KeyD = true; });
  await until(p, () => __G.P.moveSpeed > 1.5, null, 15000); const v0 = await p.evaluate(() => __G.P.moveSpeed);
  await p.evaluate(() => { __G.P.st = 100; }); const dr0 = await rate(() => [__G.P.st, __G.gt], .3);
  await p.evaluate(() => { __G.FT.TIRED.v = 100; __G.P.st = 100; });
  await until(p, () => __G.P.run && __G.FT.tierIx() === 4, null, 15000); const v1 = await p.evaluate(() => __G.P.moveSpeed);
  t.check(near(v0, 1.75, .01) && v1 === v0, '撐不住了：跑步速度跟清醒時一樣', [v0, v1]);
  await p.evaluate(() => { __G.P.st = 100; });
  const drain = await rate(() => [__G.P.st, __G.gt, __G.P.moveSpeed], .5);
  t.check(near(-dr0.per, 14, .1) && near(-drain.per, 28, .1), '跑步耗體力：清醒每秒 14，撐不住了每秒 28（不會邊跑邊回）', { 清醒: dr0, 撐不住了: drain });
  await p.evaluate(() => { __G.P.st = 100; });
  t.check(await until(p, () => __G.P.run === true && __G.runAnim === true, null, 15000), '撐不住了還在跑：人物播的是跑步動作，不是走路', await p.evaluate(() => [__G.P.run, __G.runAnim, __G.P.moveSpeed]));
  await p.evaluate(() => { __G.FT.TIRED.v = 10; __G.P.st = 100; });
  const rn = await rate(() => [__G.FT.TIRED.v, __G.gt, __G.P.moveSpeed], .5);
  t.check(rn.b[2] > 1.5 && near(rn.per, base * (1 + F0.run), .05), '跑步時疲勞累積快 6 成', { 每秒: rn.per, 應該: base * (1 + F0.run) });
  // 暈眩時速度減半（跑步只有 0.875，比平常走路還慢）：還是算跑步，體力照扣、不回，疲勞照跑步算，人物播跑步動作（這三樣都看 P.run，不看速度）
  await p.evaluate(() => { __G.FT.TIRED.v = 10; __G.P.st = 100; __G.P.dazeT = 600; });
  await until(p, () => __G.P.run && __G.P.moveSpeed < 1, null, 15000);
  const dz = await rate(() => [__G.P.st, __G.gt, __G.P.moveSpeed], .4), dzT = await rate(() => [__G.FT.TIRED.v, __G.gt], .4);
  t.check(dz.b[2] < 1 && near(-dz.per, 14, .1) && near(dzT.per, base * (1 + F0.run), .05), '暈眩時跑步（速度減半）：體力照樣每秒扣 14、疲勞照跑步算', { 體力: dz, 疲勞每秒: dzT.per });
  t.check(await until(p, () => __G.P.run === true && __G.P.moveSpeed < 1 && __G.runAnim === true, null, 15000), '暈眩時跑步：人物播的還是跑步動作（看「是不是在跑」，不看速度）', await p.evaluate(() => [__G.P.run, __G.runAnim, __G.P.moveSpeed]));
  await p.evaluate(() => { __G.P.dazeT = 0; });
  // 跑到沒體力還按著不放：改成走路，而且體力要回得上來（原本卡在 5）；回到 30 才能再跑
  // __resume：喘不過氣解除以後第一次又跑起來那一刻的體力（喘不過氣的那一張畫面 P.run 還是 true，不能算）
  await p.evaluate(() => { window.__resume = null; let was = false; const f = () => { const P = __G.P; if (P.winded) was = true; if (was && !P.winded && P.run && window.__resume == null) window.__resume = P.st; window.__resume == null && requestAnimationFrame(f); }; f(); __G.FT.TIRED.v = 0; __G.P.st = 7; });
  t.check(await until(p, () => __G.P.winded === true && __G.P.run === false && __G.P.moveSpeed > .5 && __G.P.moveSpeed < 1.2, null, 20000), '跑到沒體力還按著不放：改成走路', await p.evaluate(() => [__G.P.st, __G.P.winded, __G.P.run, __G.P.moveSpeed]));
  t.check(await p.evaluate(() => document.getElementById('msg').innerText.includes('你喘不過氣，跑不動了')), '訊息欄提示「你喘不過氣，跑不動了」', await p.evaluate(() => document.getElementById('msg').innerText.slice(-80)));
  t.check(await until(p, () => __G.P.st > 15 && __G.P.winded === true && __G.P.run === false, null, 60000), '按著不放走路時體力會慢慢恢復', await p.evaluate(() => [__G.P.st, __G.P.winded, __G.P.run]));
  await until(p, () => window.__resume != null, null, 90000); const rs = await p.evaluate(() => window.__resume);
  t.check(rs != null && rs >= 29 && rs <= 31.5, '體力回到 30 才又跑得起來（不會提早）', { 重新跑起來那一刻的體力: rs });
  // 走路才會被疲勞拖慢
  await p.evaluate(() => { __G.keys.ShiftLeft = false; __G.FT.TIRED.v = 0; __G.P.st = 100; });
  await until(p, () => !__G.P.run && __G.P.moveSpeed > .9, null, 15000); const w0 = await p.evaluate(() => __G.P.moveSpeed);
  await p.evaluate(() => { __G.FT.TIRED.v = 100; }); await until(p, () => __G.P.moveSpeed < .9 && __G.P.moveSpeed > .05, null, 15000); const w1 = await p.evaluate(() => __G.P.moveSpeed);
  t.check(near(w0, .95, .01) && near(w1 / w0, .65, .01), '撐不住了：走路速度剩 65%', [w0, w1]);
  await p.evaluate(() => { __G.FT.TIRED.v = 0; __G.keys.ShiftLeft = false; __G.keys.KeyD = false; });
  t.check(await until(p, () => __G.P.run === false && __G.runAnim === false, null, 15000), '放開以後換回走路、站著的動作');

  // 倒下（連線的瀕死、觀戰）時不累積疲勞，時間照走
  { await p.evaluate(() => { __G.FT.TIRED.v = 49.99; __G.P.dead = true; }); const a = await p.evaluate(() => [__G.FT.TIRED.v, __G.FT.NOW.s]); await gameTime(p, 2, 60000);
    const b = await p.evaluate(() => { const r = [__G.FT.TIRED.v, __G.FT.NOW.s, document.getElementById('msg').innerText.includes('你開始覺得累了')]; __G.P.dead = false; __G.FT.TIRED.v = 0; return r; });
    t.check(b[0] === a[0] && b[1] - a[1] > 50 && !b[2], '倒下時不累積疲勞、不跳提示，時間照走', { 前: a, 後: b }); }
  // 跨段提示與狀態列
  await until(p, () => __G.P.moveSpeed < .01, null, 10000);
  await p.evaluate(() => { __G.FT.TIRED.v = 49.9999; });
  t.check(await until(p, () => document.getElementById('msg').innerText.includes('你開始覺得累了'), null, 60000), '疲勞跨過 50%：訊息欄提示「你開始覺得累了」', await p.evaluate(() => [__G.FT.TIRED.v, document.getElementById('msg').innerText.slice(-80)]));
  t.check(await until(p, () => document.getElementById('status').textContent.includes('疲倦'), null, 10000), '血條下那一行顯示「疲倦」');
  await p.evaluate(() => { __G.FT.TIRED.v = 0; });
  t.check(await until(p, () => !/疲倦|很累|精疲力竭|撐不住/.test(document.getElementById('status').textContent), null, 10000), '清醒時那一行不顯示疲勞');
});
