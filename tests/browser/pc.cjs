// 電腦操作：WASD 移動、按住右鍵瞄準時還能走、左鍵開槍、右鍵放開不開槍、Tab 背包、右鍵不跳出選單
const { run, until, btnLayout, gameTime } = require('../helpers/game.cjs');
run('電腦鍵盤滑鼠', async t => {
  const p = await t.page('', { width: 1280, height: 720 }); await t.solo(p);
  { const bad = await btnLayout(p); t.check(!bad.length, '電腦畫面：圓形按鈕都在畫面內、不重疊', bad); }
  await p.evaluate(() => __G.tp(13.5, 9.5));
  const st = () => p.evaluate(() => ({ x: __G.P.x, z: __G.P.z, aim: __G.aim.on, mag: __G.INV.mags[__G.INV.firearm] }));
  const a = await st();
  await p.keyboard.down('KeyW'); await p.mouse.move(900, 300); await p.mouse.down({ button: 'right' });
  await until(p, a => Math.hypot(__G.P.x - a.x, __G.P.z - a.z) > .3 && __G.aim.on, a, 10000);
  const b = await st();
  t.check(Math.hypot(b.x - a.x, b.z - a.z) > .1, '按住 W 會移動', [a, b]);
  t.check(b.aim, '按住右鍵進入瞄準');
  await p.mouse.down({ button: 'left' }); await p.mouse.up({ button: 'left' });
  await until(p, b => __G.INV.mags[__G.INV.firearm] < b.mag && Math.hypot(__G.P.x - b.x, __G.P.z - b.z) > .1, b, 10000);
  const c = await st();
  t.check(c.mag === b.mag - 1, '瞄準中按左鍵開一槍', [b.mag, c.mag]);
  t.check(Math.hypot(c.x - b.x, c.z - b.z) > .05, '開槍時還能繼續走（同時做兩件事）');
  await p.mouse.up({ button: 'right' }); await p.keyboard.up('KeyW'); await until(p, () => !__G.aim.on, null, 5000); await gameTime(p, .5);   // 再過半秒遊戲時間，確認放開後真的沒有開槍
  const d = await st();
  t.check(d.mag === c.mag && !d.aim, '放開右鍵不會開槍，瞄準結束', [c.mag, d.mag, d.aim]);
  const menu = await p.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('canvas').dispatchEvent(e); return e.defaultPrevented; });
  t.check(menu, '右鍵不會跳出瀏覽器選單');
  await p.keyboard.press('Tab'); await until(p, () => !document.getElementById('bag').hidden, null, 5000);
  t.check(await p.evaluate(() => !document.getElementById('bag').hidden), 'Tab 打開背包');
  await p.keyboard.press('Escape'); await until(p, () => document.getElementById('bag').hidden, null, 5000);
  t.check(await p.evaluate(() => document.getElementById('bag').hidden), 'Esc 關掉背包');
  // 放開瞄準不歸零（T-019，主人選方案 A，手機和電腦一致）：開槍後照後座力退掉一段，很快再按下去就接著合；放著不瞄，約 1 秒內退回 0
  { await p.evaluate(() => { const P = __G.P, I = __G.INV; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 5; P.cyc = 0; P.swapT = 0; });
    await p.mouse.move(900, 300); await p.mouse.down({ button: 'right' });
    const full = await until(p, () => __G.aim.on && __G.aim.t >= __G.ST.aimT(__G.WPN.pistol), null, 15000);
    const m0 = await p.evaluate(() => __G.INV.mags.pistol); await p.mouse.down({ button: 'left' }); await p.mouse.up({ button: 'left' });
    const shot = await until(p, m0 => __G.INV.mags.pistol < m0, m0, 10000); await p.mouse.up({ button: 'right' });
    const off = await p.evaluate(() => ({ 瞄準中: __G.aim.on, 進度: +__G.aim.t.toFixed(3), 合完: __G.ST.aimT(__G.WPN.pistol) }));
    // 在按下右鍵那一刻記下進度（遊戲處理完按下之後、下一張畫面之前）；等到測試讀的時候遊戲已經走了好幾張畫面，從 0 開始也會長回一些。量的時候先讓放下的退回幾乎停住（AIM.drop 調很大）
    const before = await p.evaluate(() => { __G.AIM.drop = 1e6; window.__at = null; addEventListener('mousedown', () => { window.__at = __G.aim.t; }, { once: true }); return +__G.aim.t.toFixed(3); });
    await p.mouse.down({ button: 'right' }); await until(p, () => __G.aim.on && window.__at !== null, null, 5000);
    const again = await p.evaluate(() => { __G.AIM.drop = 1; return +window.__at.toFixed(3); }); await p.mouse.up({ button: 'right' }); await until(p, () => !__G.aim.on, null, 5000);
    await gameTime(p, 1.5); const later = await p.evaluate(() => __G.aim.t);
    t.check(full && shot && !off.瞄準中 && off.進度 > 0 && off.進度 < off.合完, '合完開一槍再放開：瞄準進度照後座力退掉一段，沒有歸零', off);
    t.check(before > 0 && again >= before * .9, '很快再按下瞄準：從剩下的進度接著合，不是從 0 開始', { 按下前的進度: before, 按下那一刻的進度: again });
    t.check(later === 0, '放著不瞄準：遊戲時間 1.5 秒後瞄準進度退回 0（像把槍放下來）', { 一秒半後: later }); }
  // 掙扎（主人 2026-12-12 改）：被抱住時 A、D 輪流按掙脫；Q 不換武器；剛掙脫（不管怎麼鬆開的）0.6 秒內按 Q 也不換
  { const grab = (g = 2) => p.evaluate(g => { const P = __G.P, I = __G.INV; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; P.swapT = 0; P.punchCd = 0;
      const e = __G.spawnEnemy('infected', P.x + .6, P.z, { state: 'idle' }); e.hp = e.mhp = 9999; e.stag = e.cd = 1e9; P.grabT = g; P.grabBy = e; window.__pg = e; }, g);
    const qWhenFree = (ms = 120000) => p.evaluate(ms => new Promise(r => { const t0 = performance.now(); const f = () => { if (performance.now() - t0 > ms) return r(null); if (__G.P.grabT <= 0) { const free = +__G.P.freeT.toFixed(2); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' })); r({ 手上: __G.INV.hand, 保護: free }); } else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
    await grab(); await p.keyboard.press('KeyQ');
    t.check(await p.evaluate(() => __G.INV.hand) === 'gun', '被抱住時按 Q 不換武器');
    // 最後一下的 keydown 先不放開：等鬆開那一張畫面在網頁裡立刻按 Q（qWhenFree），才不會被測試程式來回的時間吃掉 0.6 秒保護
    let n = 0, r = null; while (n++ < 15) { await until(p, () => __G.P.punchCd <= 0, null, 30000); const k = n % 2 ? 'KeyA' : 'KeyD'; await p.keyboard.down(k); const q = qWhenFree(); const got = await Promise.race([q, gameTime(p, .1).then(() => null)]); await p.keyboard.up(k); if (got) { r = got; break; } }
    const h = r?.手上;
    t.check(r && r.保護 > 0 && n <= 15 && h === 'gun', 'A、D 輪流按可以掙脫（15 下以內，不是等它自然鬆開）；剛掙脫時按 Q 不換武器', { ...r, 按了幾下: n, 手上: h });
    // 最後一下沒扣到 0、隨後自然鬆開（審查員回報的情況）：也要有 0.6 秒保護
    // 被抱住和快鬆開在同一步設好（GitHub 慢機器上兩步落在同一張畫面之間，遊戲沒看到被抱住的那一刻；第五輪就是這樣失敗）
    await until(p, () => __G.P.freeT <= 0, null, 60000); await grab(.001); const r2 = await qWhenFree();
    t.check(r2.手上 === 'gun' && r2.保護 > 0, '自然鬆開的那一刻按 Q 也不換武器（0.6 秒保護）', r2);
    await p.evaluate(() => { window.__pg.dead = true; }); }
});
