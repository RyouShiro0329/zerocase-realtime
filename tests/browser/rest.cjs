// 休息、短暫失神、營火（T-024 第二個 PR）：在遊戲裡實際走一次（換算在 tests/unit/rest.test.cjs）
// 睡覺的快轉在慢機器上要等很久，所以確認「真的在快轉」之後，直接把時鐘撥到快睡滿的時候，再等它自己醒
const { run, until, untilDo, settle } = require('../helpers/game.cjs');
run('休息與營火', async t => {
  const p = await t.page(); await t.solo(p, { kit: false });
  await until(p, () => __G.P.moveSpeed < .01, null, 20000);
  const near = (v, want, tol) => Math.abs(v - want) <= tol;
  const msg = () => p.evaluate(() => document.getElementById('msg').innerText);
  // 站到某個床、沙發旁邊（不在牆或家具裡）；回傳有沒有找到位置
  const beside = kind => p.evaluate(kind => { const o = window.__FLOORS[__G.floor].objects.find(o => o.kind === kind); if (!o) return false; const x0 = o.x - 1, z0 = o.y - 1, w = o.w || 1, h = o.h || 1;
    for (let z = z0 - 1; z <= z0 + h; z++) for (let x = x0 - 1; x <= x0 + w; x++) { const inside = x >= x0 && x < x0 + w && z >= z0 && z < z0 + h; if (inside || __G.solid(x, z)) continue; __G.tp(x + .5, z + .5); if (__G.restPlace().place === kind) return true; } return false; }, kind);
  // 撥到快睡滿，等自己醒
  const sleepOut = async () => { await p.evaluate(() => { __G.FT.NOW.s = __G.P.sleep.end - 240; }); return until(p, () => !__G.P.sleep, null, 120000); };
  const wakeNow = () => p.evaluate(() => { if (__G.P.sleep) document.getElementById('slpX').click(); __G.RT.AFTER.grogT = 0; __G.RT.AFTER.soreS = -1; });

  // —— 在哪裡睡 ——
  await p.evaluate(() => { const P = __G.P; for (let r = 2; r < 12; r++) for (let a = 0; a < 16; a++) { const x = P.x + Math.cos(a * .4) * r, z = P.z + Math.sin(a * .4) * r; if (!__G.solid(Math.floor(x), Math.floor(z))) { __G.tp(x, z); if (__G.restPlace().place === 'floor') return; } } });
  t.check(await p.evaluate(() => __G.restPlace().place) === 'floor', '旁邊沒有床和沙發：只能睡地板', await p.evaluate(() => __G.restPlace()));
  t.check(await beside('bed'), '站到床邊：可以睡在床上', await p.evaluate(() => __G.restPlace()));
  t.check(await until(p, () => (document.getElementById('bAct').dataset.l || '').startsWith('休息：'), null, 15000), '床邊的互動鈕變成「休息」', await p.evaluate(() => document.getElementById('bAct').dataset.l));

  // —— 休息卡片 ——
  await p.evaluate(() => { __G.FT.TIRED.v = 90; document.getElementById('tSt').click(); });
  t.check(await until(p, () => __G.ddOpen && !!document.getElementById('ddRest').offsetParent, null, 10000), '「狀態 ▾」裡有「休息」鈕');
  await p.evaluate(() => document.getElementById('ddRest').click());
  t.check(await until(p, () => !document.getElementById('card').hidden && document.getElementById('ch').textContent === '休息', null, 10000), '按「休息」跳出休息卡片');
  const card = await p.evaluate(() => ({ t: document.getElementById('cb').innerText, opts: [...document.querySelectorAll('#cb button')].map(b => b.textContent) }));
  t.check(card.opts.length === 2 && card.opts[0].includes('小睡片刻：4 小時，疲勞 −35%') && card.opts[1].includes('深層睡眠：8 小時，疲勞 −100%'), '卡片有小睡、深睡兩個選項，寫明會恢復多少', card);
  t.check(card.t.includes('床') && card.t.includes('×1'), '卡片寫明睡在哪裡、恢復幾倍', card.t);
  await p.evaluate(() => document.getElementById('cx').click());
  t.check(await p.evaluate(() => !__G.P.sleep && document.getElementById('card').hidden), '按取消：不會睡');
  // 流血中不能睡
  await p.evaluate(() => { __G.P.bleed = 1; __G.restMenu(); });
  await until(p, () => !document.getElementById('card').hidden, null, 10000);
  const blk = await p.evaluate(() => ({ t: document.getElementById('cb').innerText, n: document.querySelectorAll('#cb button').length }));
  t.check(blk.n === 0 && blk.t.includes('流血'), '流血中：卡片說明原因，沒有睡覺的選項', blk);
  await p.evaluate(() => { document.getElementById('cx').click(); __G.P.bleed = 0; });
  // 有敵人察覺到你：不能睡
  await p.evaluate(() => { const e = __G.spawnEnemy('infected', __G.P.x + 30, __G.P.z, { state: 'idle' }); e.x = __G.P.x + 6; e.z = __G.P.z; e.state = 'investigate'; e.tgt = [e.x, e.z]; window.__e1 = e; __G.restMenu(); });
  await until(p, () => !document.getElementById('card').hidden, null, 10000);
  const blk2 = await p.evaluate(() => ({ t: document.getElementById('cb').innerText, n: document.querySelectorAll('#cb button').length }));
  t.check(blk2.n === 0 && blk2.t.includes('察覺'), '附近有敵人察覺到你：不能睡', blk2);
  await p.evaluate(() => { document.getElementById('cx').click(); window.__e1.dead = true; window.__e1.hp = -1; });

  // —— 小睡：畫面變黑、時間快轉、睡滿恢復 35% ——
  await p.evaluate(() => { __G.FT.TIRED.v = 90; __G.FT.setHour(22); __G.restMenu(); });
  await until(p, () => !!document.querySelector('#cb button[data-k=nap]'), null, 10000);
  const s0 = await p.evaluate(() => { const s = __G.FT.NOW.s; document.querySelector('#cb button[data-k=nap]').click(); return s; });
  t.check(await until(p, () => !!__G.P.sleep && !document.getElementById('slp').hidden && __G.paused, null, 10000), '選小睡：躺下、畫面變黑');
  // 快轉：一張畫面裡跑的遊戲時間比平常一張畫面的上限（0.05 秒）多
  const ff = await p.evaluate(() => new Promise(r => { const g0 = __G.gt, on = __G.ffOn; let n = 0; const f = () => { if (++n < 6) requestAnimationFrame(f); else r({ on, per: (__G.gt - g0) / 6 }); }; requestAnimationFrame(f); }));
  t.check(ff.on && ff.per > .08, '睡覺時時間快轉（每張畫面走的遊戲時間比平常多）', ff);
  t.check(await p.evaluate(() => /小睡片刻/.test(document.getElementById('slpS').textContent) && /第 \d+ 天 \d\d:\d\d/.test(document.getElementById('slpT').textContent)), '黑畫面上看得到現在幾點、還要睡多久', await p.evaluate(() => document.getElementById('slp').innerText));
  t.check(await sleepOut(), '睡滿自己醒來');
  const w1 = await p.evaluate(() => ({ s: __G.FT.NOW.s, v: __G.FT.TIRED.v, paused: __G.paused, hidden: document.getElementById('slp').hidden, grog: __G.RT.groggy() }));
  t.check(near(w1.s - s0, 4 * 3600, 600) && near(w1.v, 55, 1.5), '小睡：時間過了 4 小時，疲勞 90% → 55%', { 過了幾小時: (w1.s - s0) / 3600, 疲勞: w1.v });
  t.check(!w1.paused && w1.hidden && !w1.grog, '自己睡飽：畫面恢復、可以操作、不會遲鈍', w1);
  t.check((await msg()).includes('你睡飽了') && (await msg()).includes('90% → 55%'), '訊息欄寫明睡了多久、疲勞變化', await msg());

  // —— 被吵醒 ——
  // 小睡：追過來的敵人靠近就醒，而且有幾秒遲鈍
  await p.evaluate(() => { __G.FT.TIRED.v = 90; __G.startRest('nap'); });
  await until(p, () => !!__G.P.sleep, null, 10000);
  await p.evaluate(() => { const e = __G.spawnEnemy('infected', __G.P.x + 30, __G.P.z, { state: 'idle' }); e.x = __G.P.x + 3; e.z = __G.P.z; e.state = 'chase'; e.tgt = [__G.P.x, __G.P.z]; window.__e2 = e; });
  t.check(await until(p, () => !__G.P.sleep, null, 20000), '小睡：有東西靠近就驚醒');
  const w2 = await p.evaluate(() => { const r = { grog: __G.RT.groggy(), slow: __G.FT.slowK(), tier: __G.FT.tier().slow, v: __G.FT.TIRED.v, dark: +document.getElementById('dark').style.opacity }; window.__e2.dead = true; window.__e2.hp = -1; return r; });
  t.check(w2.grog && near(w2.slow / w2.tier, 1.5, .001) && w2.v > 80, '被驚醒：動作遲鈍幾秒，疲勞只恢復一點點', w2);
  t.check((await msg()).includes('驚醒'), '訊息欄提示被驚醒', await msg());
  await until(p, () => !__G.RT.groggy(), null, 60000);
  // 深睡：撞門聲、被打到才醒
  await p.evaluate(() => { __G.startRest('deep'); });
  await until(p, () => !!__G.P.sleep, null, 10000);
  await p.evaluate(() => { __G.hear(__G.P.x + 30, __G.P.z, 40, 'bang'); __G.hear(__G.P.x + 2, __G.P.z, 18, 'step'); });
  t.check(await p.evaluate(() => !!__G.P.sleep), '深睡：遠處的撞門聲、腳步聲吵不醒');
  await p.evaluate(() => __G.hear(__G.P.x + 4, __G.P.z, 24, 'bang'));
  t.check(await p.evaluate(() => !__G.P.sleep && __G.RT.groggy()), '深睡：附近的撞門聲會吵醒，一樣遲鈍');
  await wakeNow(); await p.evaluate(() => { __G.startRest('deep'); });
  const hp0 = await p.evaluate(() => { const h = __G.P.hp; __G.hurt(5, '測試'); return h; });
  t.check(await p.evaluate(h => !__G.P.sleep && __G.P.hp === h - 5 && !__G.paused, hp0), '深睡：被打到會痛醒');
  // 自己起來
  await wakeNow(); await p.evaluate(() => { __G.FT.TIRED.v = 60; __G.startRest('deep'); });
  await until(p, () => !!__G.P.sleep, null, 10000); await p.evaluate(() => document.getElementById('slpX').click());
  t.check(await p.evaluate(() => !__G.P.sleep && !__G.RT.groggy() && !__G.paused), '按「起來」：馬上醒，不會遲鈍');

  // —— 睡地板：恢復 ×0.6，醒來痠痛 ——
  await wakeNow();
  await p.evaluate(() => { const P = __G.P; for (let r = 2; r < 12; r++) for (let a = 0; a < 16; a++) { const x = P.x + Math.cos(a * .4) * r, z = P.z + Math.sin(a * .4) * r; if (!__G.solid(Math.floor(x), Math.floor(z))) { __G.tp(x, z); if (__G.restPlace().place === 'floor') return; } } });
  const sp0 = await p.evaluate(() => { __G.FT.TIRED.v = 40; const a = __G.aim; a.on = false; a.t = 0; const s = __G.spread; __G.FT.TIRED.v = 100; __G.startRest('deep'); return s; });
  await until(p, () => !!__G.P.sleep, null, 10000); t.check(await sleepOut(), '睡地板：睡滿自己醒來');
  const w3 = await p.evaluate(() => { const v = __G.FT.TIRED.v; __G.FT.TIRED.v = 40; __G.aim.on = false; __G.aim.t = 0; return { v, sore: __G.RT.sore(), sp: __G.spread, st: document.getElementById('msg').innerText }; });
  t.check(near(w3.v, 40, 1.5), '深睡睡地板：疲勞 100% → 40%', w3.v);
  t.check(w3.sore && near(w3.sp / sp0, 1.25, .001) && w3.st.includes('痠痛'), '睡地板醒來痠痛：瞄準線寬 1.25 倍', { 之前: sp0, 之後: w3.sp, 訊息: w3.st });
  await wakeNow();

  // —— 短暫失神 ——
  await p.evaluate(() => { __G.FT.TIRED.v = 99; __G.RT.FAINT.t = 0; });
  await until(p, () => __G.gt > 0, null, 1000);
  t.check(await p.evaluate(() => new Promise(r => { let n = 0; const f = () => { if (++n < 6) requestAnimationFrame(f); else r(__G.RT.FAINT.t === 0 && __G.faintV === 0); }; requestAnimationFrame(f); })), '精疲力竭（還沒到 100%）：不會失神');
  await p.evaluate(() => { __G.FT.TIRED.v = 100; __G.RT.FAINT.t = __G.RT.FAINT.every - .3; });
  t.check(await until(p, () => __G.faintV >= 1 && +document.getElementById('dark').style.opacity >= 1, null, 30000), '撐不住了：60 秒到，眼前全黑');
  t.check(await p.evaluate(() => !__G.paused && !__G.P.sleep), '失神時操作不中斷');
  t.check(await until(p, () => __G.faintV === 0 && __G.RT.FAINT.t < 5, null, 60000), '黑大約 1 秒就恢復，重新計時', await p.evaluate(() => [__G.faintV, __G.RT.FAINT.t]));
  await p.evaluate(() => { __G.FT.TIRED.v = 10; });

  // —— 營火 ——
  await p.evaluate(() => { __G.INV.items.length = 0; __G.invAdd('firewood', 3); __G.useItem('firewood'); });
  t.check((await msg()).includes('沒有打火機') && await p.evaluate(() => __G.P.healT <= 0), '沒有打火機：生不了火', await msg());
  const lit0 = await p.evaluate(() => { __G.FT.setHour(23); return __G.tileLit(__G.P.x, __G.P.z); });
  await p.evaluate(() => { __G.invAdd('lighter', 1); __G.useItem('firewood'); });
  t.check(await p.evaluate(() => __G.P.healT > 0), '有木柴和打火機：開始生火（要蹲幾秒）');
  t.check(await until(p, () => __G.camps.length === 1 && __G.camps[0].on === true, null, 300000), '生好火：腳邊多了一堆燒著的營火');
  const c1 = await p.evaluate(() => { const c = __G.camps[0], I = __G.INV.items, n = id => I.filter(i => i.id === id).reduce((a, i) => a + i.n, 0); return { wood: n('firewood'), lighter: n('lighter'), h: __G.RT.hoursLeft(c), lit: __G.tileLit(c.x, c.z), d: Math.hypot(c.x - __G.P.x, c.z - __G.P.z) }; });
  t.check(c1.wood === 2 && c1.lighter === 1 && near(c1.h, 4, .2), '用掉一份木柴、打火機還在；一份燒 4 小時', c1);
  t.check(c1.lit && c1.d <= .8, '營火旁算亮處', { 生火前這裡亮不亮: lit0, ...c1 });
  await p.evaluate(() => { const c = __G.camps[0]; __G.tp(c.x + .35, c.z + .35); });
  t.check(await until(p, () => (document.getElementById('bAct').dataset.l || '').startsWith('添柴：營火'), null, 15000), '走到營火旁：互動鈕變成「添柴」', await p.evaluate(() => document.getElementById('bAct').dataset.l));
  await p.evaluate(() => document.getElementById('bAct').click());
  t.check(await until(p, () => Math.abs(__G.RT.hoursLeft(__G.camps[0]) - 8) < .3, null, 10000) && await p.evaluate(() => __G.INV.items.filter(i => i.id === 'firewood').reduce((a, i) => a + i.n, 0)) === 1, '添柴：再燒 4 小時，用掉一份木柴', await p.evaluate(() => __G.RT.hoursLeft(__G.camps[0])));
  // 睡在營火旁的地板：×0.8
  if (await p.evaluate(() => __G.restPlace().place) !== 'floor') await p.evaluate(() => { const c = __G.camps[0]; __G.tp(c.x, c.z); });
  await p.evaluate(() => { __G.restMenu(); }); await until(p, () => !document.getElementById('card').hidden, null, 10000);
  const fc = await p.evaluate(() => { const r = { place: __G.restPlace().place, t: document.getElementById('cb').innerText }; document.getElementById('cx').click(); return r; });
  t.check(fc.place !== 'floor' || (fc.t.includes('營火旁的地板') && fc.t.includes('×0.8') && fc.t.includes('−80%')), '睡在營火旁的地板：恢復 ×0.8（深睡 −80%）', fc);
  // 火光把看得到火的敵人引過來；隔著牆看不到火的不會
  const lure = await p.evaluate(() => { const c = __G.camps[0]; let far = null, seen = null;
    for (let r = 3; r < 14 && !(far && seen); r += .5) for (let a = 0; a < 24; a++) { const x = c.x + Math.cos(a * .27) * r, z = c.z + Math.sin(a * .27) * r; if (__G.solid(Math.floor(x), Math.floor(z))) continue; const v = __G.los(c.x, c.z, x, z); if (v && !seen && r >= 3) seen = [x, z]; if (!v && !far) far = [x, z]; }
    if (!far || !seen) return { far, seen };
    __G.tp(c.x, c.z); __G.P.sneak = true;
    const mk = ([x, z]) => { const e = __G.spawnEnemy('infected', c.x + 40, c.z, { state: 'idle' }); e.x = x; e.z = z; e.fx = x - c.x; e.fz = z - c.z; e.think = 99; return e; };   // 背對營火、暫時不自己察覺，只看火光有沒有把它引過來
    window.__ea = mk(seen); window.__eb = mk(far); c.lureS = 0; return { far, seen }; });
  t.check(lure.far && lure.seen, '（找得到看得到火、看不到火的位置各一個）', lure);
  t.check(await until(p, () => window.__ea.state === 'investigate', null, 20000), '看得到火的敵人被火光引過來查看', await p.evaluate(() => [window.__ea.state, window.__eb.state]));
  t.check(await p.evaluate(() => window.__eb.state === 'idle'), '隔著牆看不到火的敵人不會被引過來', await p.evaluate(() => window.__eb.state));
  await p.evaluate(() => { for (const e of [window.__ea, window.__eb]) { e.dead = true; e.hp = -1; } __G.P.sneak = false; });
  // 熄掉、重新點
  await p.evaluate(() => { __G.camps[0].until = __G.FT.NOW.s - 1; });
  t.check(await until(p, () => __G.camps[0].on === false && (document.getElementById('bAct').dataset.l || '').startsWith('點火'), null, 15000), '燒完就熄：互動鈕變成「點火」', await p.evaluate(() => [__G.camps[0].on, document.getElementById('bAct').dataset.l]));
  t.check(await p.evaluate(() => { const c = __G.camps[0]; return __G.tileLit(c.x, c.z); }) === lit0, '熄掉以後不再照亮', lit0);
  await p.evaluate(() => { __G.invTake('lighter', 1); document.getElementById('bAct').click(); });
  t.check(await p.evaluate(() => __G.camps[0].on === false && !__G.RT.burning(__G.camps[0])) && (await msg()).includes('打火機'), '沒有打火機：熄掉的火點不起來', await msg());
  await p.evaluate(() => { __G.invAdd('lighter', 1); document.getElementById('bAct').click(); });
  t.check(await until(p, () => __G.camps[0].on === true, null, 10000) && await p.evaluate(() => __G.INV.items.filter(i => i.id === 'firewood').length === 0), '有打火機和木柴：重新點燃，用掉最後一份木柴');

  // —— 白天的街區算亮處，室內不跟著變 ——
  const dark = () => p.evaluate(() => { const F = window.__FLOORS[__G.floor]; let n = 0; for (let z = 0; z < F.rows; z += 2) for (let x = 0; x < F.cols; x += 2) if (!__G.solid(x, z) && !__G.tileLit(x + .5, z + .5)) n++; return n; });
  await p.evaluate(() => __G.FT.setHour(12)); const inDay = await dark();
  t.check(inDay > 0, '室內：中午還是有暗處（停電中，不跟著天色變）', inDay);
  await p.evaluate(() => { const sp = window.__FLOORS.district_street.objects.find(o => o.kind === 'spawn'); __G.enterFloor('district_street', sp.x - .5, sp.y - .5, ''); });
  await until(p, () => __G.floor === 'district_street' && !__G.switching, null, 120000);
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.FT.setHour(12); }); const outDay = await dark();
  await p.evaluate(() => __G.FT.setHour(0)); const outNight = await dark();
  t.check(outDay === 0 && outNight > 0, '街區：中午整片算亮處，半夜有暗處', { 中午暗格: outDay, 半夜暗格: outNight });
  await p.evaluate(() => __G.FT.setHour(12));
  t.check(await until(p, () => document.getElementById('status').textContent.includes('站在亮處'), null, 10000), '白天站在街上：狀態列顯示「站在亮處」', await p.evaluate(() => document.getElementById('status').textContent));
  await p.close();

  // —— 兩人連線：全隊都躺下才快轉；營火由房主記著、同步給隊友 ——
  const Q = 'net=bc&norender=1', ctx = await t.newContext(); const h = await t.page(Q, null, ctx), c = await t.page(Q, null, ctx);
  await t.room([h, c]); await h.click('#mpStart');
  await until(c, () => __G.MP.started && !__G.switching, null, 30000); await until(h, () => __G.MP.started && !__G.switching, null, 30000); await settle([h, c]);
  for (const q of [h, c]) await q.evaluate(() => { __G.P.hp = __G.P.mhp = 5000; for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.FT.TIRED.v = 90; });
  await until(h, () => __G.MP.R.size === 1, null, 20000);
  await c.evaluate(() => __G.startRest('nap'));
  t.check(await until(h, () => [...__G.MP.R.values()][0].sleep === true, null, 20000), '隊友躺下：房主那邊看得到');
  t.check(await h.evaluate(() => !__G.ffOn) && await until(c, () => document.getElementById('slpS').textContent.includes('等隊友也躺下（1/2 人）'), null, 15000), '只有一個人躺下：不快轉，黑畫面上寫著在等隊友', await c.evaluate(() => document.getElementById('slpS').textContent));
  const t0 = await h.evaluate(() => { const s = __G.FT.NOW.s; __G.startRest('nap'); return s; });
  t.check(await until(h, () => __G.ffOn, null, 10000) && await until(c, () => __G.MP.ff === true, null, 20000), '全隊都躺下：房主開始快轉，隊友收到');
  await h.evaluate(() => { __G.FT.NOW.s = __G.P.sleep.end - 240; });
  t.check(await until(h, () => !__G.P.sleep, null, 120000) && await until(c, () => !__G.P.sleep, null, 120000), '兩個人都睡滿醒來');
  const e2 = await Promise.all([h, c].map(q => q.evaluate(() => ({ s: __G.FT.NOW.s, v: __G.FT.TIRED.v, paused: __G.paused }))));
  t.check(near(e2[0].s - t0, 4 * 3600, 900) && Math.abs(e2[0].s - e2[1].s) < 600, '時間過了 4 小時，兩邊的時鐘一致', { 房主過了幾小時: (e2[0].s - t0) / 3600, 兩邊差幾秒: e2[0].s - e2[1].s });
  t.check(near(e2[0].v, 55, 2) && e2[1].v < 62 && e2[1].v > 50 && !e2[0].paused && !e2[1].paused, '兩個人的疲勞都恢復了（90% → 約 55%）', e2);
  t.check(await until(h, () => !__G.ffOn && [...__G.MP.R.values()][0].sleep === false, null, 20000), '醒來以後不再快轉');
  // 隊友生火：房主記著，兩邊都看得到
  await c.evaluate(() => { __G.INV.items.length = 0; __G.invAdd('firewood', 2); __G.invAdd('lighter', 1); __G.useItem('firewood'); });
  t.check(await until(h, () => __G.camps.length === 1, null, 300000) && await until(c, () => __G.camps.length === 1 && __G.camps[0].on === true, null, 30000), '隊友生火：房主和隊友那邊都多了一堆營火');
  await c.evaluate(() => { const k = __G.camps[0]; __G.tp(k.x + .3, k.z + .3); });
  await until(c, () => (document.getElementById('bAct').dataset.l || '').startsWith('添柴'), null, 15000);
  await c.evaluate(() => document.getElementById('bAct').click());
  t.check(await until(h, () => Math.abs(__G.RT.hoursLeft(__G.camps[0]) - 8) < .5, null, 20000) && await until(c, () => Math.abs(__G.RT.hoursLeft(__G.camps[0]) - 8) < .5, null, 20000), '隊友添柴：房主那邊的營火跟著多燒 4 小時', await h.evaluate(() => __G.RT.hoursLeft(__G.camps[0])));
});
