// 飢餓與口渴（T-031）：在遊戲裡實際量，確認接對地方（換算與分段在 tests/unit/food.test.cjs）
// 量速度的檢查都在同一次 evaluate 裡讀數值和遊戲時間，再除以經過的時間，慢機器上也成立
const { run, until, gameTime, besideSpot, sum } = require('../helpers/game.cjs');
run('飢餓與口渴', async t => {
  const p = await t.page(); await t.solo(p, { kit: false });
  await until(p, () => __G.P.moveSpeed < .01 && !__G.paused, null, 20000);
  const near = (v, want, tol) => Math.abs(v - want) <= Math.abs(want) * tol;
  const rate = async (read, sec = .5) => { const a = await p.evaluate(read); await gameTime(p, sec, 60000); const b = await p.evaluate(read); return { per: (b[0] - a[0]) / (b[1] - a[1]), a, b }; };

  // 開場與消耗（時鐘每走 1 小時，站著口渴 −6、飢餓 −3）
  t.check(await p.evaluate(() => __G.FD.HT.thi > 79 && __G.FD.HT.thi <= 80 && __G.FD.HT.hun > 79 && __G.FD.HT.hun <= 80), '開場兩條都是 80', await p.evaluate(() => __G.FD.HT));
  const st = await rate(() => [__G.FD.HT.thi, __G.FT.NOW.s, __G.FD.HT.hun]);
  const perH = (r, i) => (r.b[i] - r.a[i]) / (r.b[1] - r.a[1]) * 3600;
  t.check(near(perH(st, 0), -6, .05) && near(perH(st, 2), -3, .05), '站著：每遊戲小時口渴 −6、飢餓 −3', { 口渴: perH(st, 0), 飢餓: perH(st, 2) });
  await p.evaluate(() => { __G.keys.KeyD = true; }); await until(p, () => __G.P.moveSpeed > .5, null, 15000);
  const mv = await rate(() => [__G.FD.HT.thi, __G.FT.NOW.s, __G.FD.HT.hun, __G.P.moveSpeed]);
  await p.evaluate(() => { __G.keys.KeyD = false; });
  t.check(mv.b[3] > .5 && near(perH(mv, 0), -7.8, .08), '走路：口渴快 3 成（每小時 −7.8）', { 口渴: perH(mv, 0), 速度: mv.b[3] });
  await until(p, () => __G.P.moveSpeed < .01, null, 15000);

  // 狀態 ▾ 與血條下那一行
  await p.evaluate(() => document.getElementById('tSt').click());
  t.check(await until(p, () => { const s = document.getElementById('tdd').textContent; return s.includes('口渴') && s.includes('飢餓'); }, null, 10000), '「狀態 ▾」看得到口渴、飢餓', await p.evaluate(() => document.getElementById('tdd').textContent.slice(0, 200)));
  await p.evaluate(() => document.getElementById('tSt').click());
  // 角色頁：看得到口渴、飢餓，生命也讀得到（T-031 之前頭像、狀態條被一行註解蓋掉，生命顯示 0／1）
  await p.evaluate(() => document.getElementById('mChr').click());
  t.check(await until(p, () => { const s = document.getElementById('chrB').textContent; return s.includes('口渴') && s.includes('飢餓') && s.includes(`${__G.P.hp}／${__G.P.mhp}`); }, null, 10000), '角色頁看得到口渴、飢餓，生命正確', await p.evaluate(() => document.getElementById('chrB').textContent.slice(0, 160)));
  await p.evaluate(() => document.getElementById('chrX').click()); await until(p, () => !__G.paused, null, 10000);
  await p.evaluate(() => __G.FD.reset(30.0005, 80));
  t.check(await until(p, () => document.getElementById('msg').innerText.includes('喉嚨乾得發痛'), null, 60000), '口渴跨進「很渴」：訊息欄提示', await p.evaluate(() => document.getElementById('msg').innerText.slice(-80)));
  t.check(await until(p, () => document.getElementById('status').textContent.includes('很渴'), null, 10000), '血條下那一行顯示「很渴」');

  // 懲罰接到動作：快脫水時瞄準線寬 1.15 倍（同一刻換數值讀寬度）
  const sp = await p.evaluate(() => { __G.giveTestKit(); const a = __G.aim; a.on = false; a.t = 0; __G.FT.TIRED.v = 0; __G.FD.reset(80, 80); const s0 = __G.spread; __G.FD.reset(5, 80); const s1 = __G.spread; __G.FD.reset(80, 80); __G.INV.items.length = 0; return [s0, s1]; });
  t.check(sp[0] > 0 && near(sp[1] / sp[0], 1.15, .001), '快脫水：瞄準線寬 1.15 倍', sp);

  // 喝水：停下來 3 秒，口渴 +25，留下空瓶
  await p.evaluate(() => { __G.FD.reset(50, 80); __G.invAdd('water', 1); __G.useItem('water'); });
  t.check(await until(p, () => __G.P.healT <= 0 && __G.FD.HT.thi > 70, null, 60000), '喝完礦泉水：口渴 +25', await p.evaluate(() => __G.FD.HT));
  t.check(await sum(p, 'water') === 0 && await sum(p, 'bottle') === 1, '礦泉水用掉、背包多一個空瓶', await p.evaluate(() => __G.INV.items));
  t.check(await p.evaluate(() => /你喝了礦泉水。口渴 \+25/.test(document.getElementById('msg').innerText)), '訊息欄寫出「口渴 +25」');
  // 吃到一半被打：中斷，東西不會用掉
  await p.evaluate(() => { __G.FD.reset(80, 50); __G.invAdd('noodle', 1); __G.useItem('noodle'); });
  await until(p, () => __G.P.healT > 0, null, 10000);
  await p.evaluate(() => __G.hurt(1, '測試'));
  t.check(await until(p, () => __G.P.healT <= 0, null, 10000) && await sum(p, 'noodle') === 1 && await p.evaluate(() => __G.FD.HT.hun === 50 || __G.FD.HT.hun < 50.01), '吃到一半被打：中斷，泡麵沒有用掉、飢餓沒有加', await p.evaluate(() => [__G.FD.HT, __G.INV.items]));
  // 不渴的時候喝水：不會白喝
  await p.evaluate(() => { __G.FD.reset(100, 80); __G.invAdd('water', 1); __G.useItem('water'); });
  t.check(await until(p, () => document.getElementById('msg').innerText.includes('你不渴。'), null, 10000) && await sum(p, 'water') === 1, '不渴時喝水：提示「你不渴。」，水沒有用掉');

  // 洗手台：304 浴室。直接喝（口渴 +10、感染 +4），有空瓶可以裝成生水
  const si = await p.evaluate(() => __G.spots.findIndex(s => s.name === '304 浴室'));
  await p.evaluate(() => { __G.FD.reset(40, 80); __G.P.infect = 0; });
  t.check(si >= 0 && await besideSpot(p, si) && await until(p, () => __T.has('喝水'), null, 20000), '站在 304 浴室旁邊：互動有「喝水」', await p.evaluate(() => __G.actList));
  t.check(await until(p, () => __T.has('裝水'), null, 20000), '身上有空瓶：互動也有「裝水」', await p.evaluate(() => __G.actList));
  await p.evaluate(() => { __T.has('喝水'); __T.act('喝水'); });
  t.check(await until(p, () => __G.FD.HT.thi > 49 && __G.P.healT <= 0, null, 60000) && await p.evaluate(() => Math.abs(__G.P.infect - 4) < .01), '洗手台直接喝：口渴 +10、感染 +4', await p.evaluate(() => [__G.FD.HT, __G.P.infect]));
  await until(p, () => __T.has('裝水'), null, 20000); await p.evaluate(() => { __T.act('裝水'); });
  t.check(await until(p, () => __G.INV.items.some(i => i.id === 'tap'), null, 20000) && await sum(p, 'bottle') === 0, '用空瓶裝水：變成「沒消毒的自來水」', await p.evaluate(() => __G.INV.items));
  await p.evaluate(() => { __G.FD.reset(40, 80); __G.useItem('tap'); });
  t.check(await until(p, () => __G.P.healT <= 0 && __G.FD.HT.thi > 64, null, 60000) && await p.evaluate(() => Math.abs(__G.P.infect - 8) < .01) && await sum(p, 'bottle') === 1, '喝生水：口渴 +25、感染再 +4，空瓶回來', await p.evaluate(() => [__G.FD.HT, __G.P.infect, __G.INV.items]));

  // 脫水扣生命（見底滿 1 小時扣 20）
  await p.evaluate(() => { __G.P.hp = __G.P.mhp = 200; __G.FD.reset(0, 80); __G.FD.HT.dThi = 3590; });
  t.check(await until(p, () => __G.P.hp === 180, null, 60000), '脫水滿 1 小時：生命 −20', await p.evaluate(() => [__G.P.hp, __G.FD.HT]));
  t.check(await p.evaluate(() => document.getElementById('msg').innerText.includes('你嚴重脫水，眼前一陣陣發黑。（-20）')), '訊息欄寫出脫水扣生命');

  // 存檔：兩條數值跟著存
  await p.evaluate(() => { __G.FD.reset(33, 44); __G.saveGame(); });
  t.check(await p.evaluate(() => { const s = __G.SV.read(), c = s.team[s.host].ch; return Math.abs(c.thi - 33) < .5 && Math.abs(c.hun - 44) < .5; }), '存檔裡有口渴、飢餓')
  await p.evaluate(() => { __G.FD.reset(0, 80); __G.FD.HT.dThi = 1800; __G.saveGame(); });
  t.check(await p.evaluate(() => { const s = __G.SV.read(), c = s.team[s.host].ch; return c.thi === 0 && c.dThi >= 1800 && c.dThi < 3600; }), '口渴見底時存檔：連見底多久也存起來（讀檔後扣生命不會延後）', await p.evaluate(() => { const s = __G.SV.read(); return s && s.team[s.host].ch.dThi; }), await p.evaluate(() => { const s = __G.SV.read(); return s && s.team[s.host].ch; }));
  await p.evaluate(() => { __G.FD.reset(80, 80); __G.P.hp = __G.P.mhp = 99999; __G.SV.remove(); });

  // 第二個 PR：可樂留下空罐；罐頭有拉環，不需要工具（主人 2026-12-15 拿掉開罐器，原本這裡檢查沒工具打不開、用刀比開罐器慢）
  await p.evaluate(() => { __G.INV.items.length = 0; __G.FD.reset(50, 50); __G.invAdd('cola', 1); __G.useItem('cola'); });
  t.check(await until(p, () => __G.P.healT <= 0 && __G.INV.items.some(i => i.id === 'tin'), null, 60000), '喝完可樂留下空罐', await p.evaluate(() => __G.INV.items));
  await p.evaluate(() => { __G.INV.items.length = 0; __G.invAdd('can_stew', 2); __G.useItem('can_stew'); });
  const bare = await p.evaluate(() => ({ t: __G.P.healMax, eating: __G.P.healT > 0, msg: document.getElementById('msg').innerText}));
  t.check(bare.eating && bare.t > 0 && !bare.msg.includes('打不開') && await until(p, () => __G.P.healT <= 0 && __G.INV.items.filter(i => i.id === 'can_stew').reduce((a, i) => a + i.n, 0) === 1, null, 90000), '背包裡只有罐頭、沒有任何工具：直接吃得掉', bare);
  const knife = await p.evaluate(() => { __G.invAdd('fieldKnife', 1); __G.useItem('can_stew'); return __G.P.healMax; });
  t.check(await until(p, () => __G.P.healT <= 0 && !__G.INV.items.some(i => i.id === 'can_stew'), null, 90000) && knife === bare.t, '身上有刀也一樣快（不再分用什麼開），兩罐都吃掉了', { 沒工具: bare.t, 有刀: knife });
  t.check(await p.evaluate(() => __G.FD.HT.hun <= 74 && __G.FD.HT.hun > 72) && await sum(p, 'tin') === 2, '兩罐燉肉：飢餓 +20（50＋可樂 4＋20，扣掉等待時消耗的），留下兩個空罐', await p.evaluate(() => [__G.FD.HT, __G.INV.items]));
  // 營火煮食：鍋子煮沸生水、煮義大利麵（用掉一瓶水，空瓶回來）
  await p.evaluate(() => { __G.INV.items.length = 0; __G.FD.reset(50, 40); for (const [id, n] of [['pot', 1], ['tap', 1], ['pasta', 1], ['firewood', 1], ['lighter', 1]]) __G.invAdd(id, n); __G.useItem('firewood'); });
  t.check(await until(p, () => __G.camps.length > 0 && __G.P.healT <= 0, null, 90000), '生好營火', await p.evaluate(() => __G.camps.length));
  t.check(await until(p, () => __T.has('煮東西'), null, 20000), '營火旁、身上有鍋子：互動有「煮東西」', await p.evaluate(() => __G.actList));
  const cook = async k => { await p.evaluate(() => { __T.has('煮東西'); __T.act('煮東西'); }); const on = await until(p, () => document.getElementById('ch').textContent === '煮東西' && !document.getElementById('card').hidden, null, 20000);
    await p.evaluate(k => document.querySelector(`#cb button[data-k="${k}"]`).click(), k); return on; };
  t.check(await cook('boil') && await until(p, () => __G.P.healT <= 0 && __G.INV.items.some(i => i.id === 'water'), null, 120000) && await sum(p, 'tap') === 0, '把生水煮沸：變成乾淨的礦泉水', await p.evaluate(() => __G.INV.items));
  await until(p, () => __T.has('煮東西'), null, 20000);
  t.check(await cook('pasta') && await until(p, () => __G.P.healT <= 0 && !__G.INV.items.some(i => i.id === 'pasta'), null, 120000), '煮義大利麵：麵用掉', await p.evaluate(() => __G.INV.items));
  t.check(await p.evaluate(() => __G.FD.HT.hun <= 70 && __G.FD.HT.hun > 68) && await sum(p, 'water') === 0 && await sum(p, 'bottle') === 1 && await sum(p, 'pot') === 1, '飢餓 +30（40＋30，扣掉等待時消耗的）、用掉一瓶水留下空瓶，鍋子還在', await p.evaluate(() => [__G.FD.HT, __G.INV.items]));
  // 煮到一半火熄了：沒有煮成，東西也沒有用掉（審查）
  await p.evaluate(() => { __G.invAdd('tap', 1); });
  await until(p, () => __T.has('煮東西'), null, 20000);
  t.check(await cook('boil') && await until(p, () => __G.P.healT > 0, null, 20000), '開始煮水');
  await p.evaluate(() => { for (const c of __G.camps) c.until = 0; });
  t.check(await until(p, () => __G.P.healT <= 0, null, 120000) && await sum(p, 'tap') === 1 && await p.evaluate(() => document.getElementById('msg').innerText.includes('火在你煮好之前熄了')), '煮到一半火熄了：沒有煮成，生水還在', await p.evaluate(() => __G.INV.items));
  await p.evaluate(() => { __G.INV.items.length = 0; });

  // 旅館：起點 312 的迷你吧有一瓶礦泉水
  const fi = await p.evaluate(() => __G.spots.findIndex(s => s.name === '312 迷你吧'));
  t.check(fi >= 0 && await p.evaluate(i => __G.spots[i].rewards.some(r => r.kind === 'water'), fi), '起點 312 的迷你吧放了礦泉水');
});
