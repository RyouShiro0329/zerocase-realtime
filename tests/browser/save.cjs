// 存檔與讀檔（T-024 第三個 PR）：躺下那一刻存、主頁點倖存者／開房間先問、讀回完整世界、死了刪檔；連線讀檔時隊友接回角色、沒來的隊友角色凍結
// 資料的整理在 tests/unit/save.test.cjs；這裡在遊戲裡實際走一次
const { run, until, settle } = require('../helpers/game.cjs');
const Q = 'net=bc&norender=1';
run('存檔與讀檔', async t => {
  // ===== 單人 =====
  const ctx = await t.newContext(); let p = await t.page('norender=1', null, ctx); await t.solo(p);
  await until(p, () => __G.P.moveSpeed < .01, null, 20000);
  t.check(await p.evaluate(() => !__G.SV.has()), '新裝置：沒有存檔');
  // 改一堆東西：時間、疲勞、經驗、屬性、背包、生命、位置、搜過的點、地上的東西、敵人、門
  const before = await p.evaluate(() => {
    const G = __G, P = G.P; G.FT.NOW.s = 5 * 3600 + 120; G.FT.TIRED.v = 72.5; G.XV.XP.xp = 340; G.XV.XP.spent = 1; G.ST.CHAR.attr.int = 3; G.applyAttrs();
    G.INV.items.length = 0; G.invAdd('pistol', 1); G.invAdd('ammo9', 37); G.invAdd('bandage', 2); G.INV.firearm = 'pistol'; G.INV.hand = 'gun'; G.INV.mags.pistol = 4; G.setGunSt('pistol', [61, 80]);
    P.hp = P.mhp = 99999; G.applyAttrs(); P.hp = Math.round(P.mhp * .6); P.infect = 12;
    G.spots[0].done = true; G.dropRaw('med', 3, undefined, P.x + .4, P.z);
    const live = G.Z.filter(e => e.dead); live[0].dead = false; live[0].hp = 17; live[0].state = 'idle'; live[0].x = P.x + 7; live[0].z = P.z;   // 一隻活的（離遠一點，免得不能睡）
    for (const e of G.Z) if (e !== live[0]) { e.state = 'idle'; }
    const d = G.doors.find(d => !d.o.locked && !d.broken); d.open = !d.open; G.applyDoors();
    // 打得破的門窗（這批新做的）：打破一片玻璃、一扇門，讀回來還是破的
    G.hitThing('p', 0, 9999); const bd = G.doors.findIndex(x => x !== d && !x.o.locked && !x.broken && !x.open); G.hitThing('d', bd, 9999); window.__brk = { pane: G.panes[0].broken, door: bd, doorBroken: G.doors[bd].broken };
    return { x: P.x, z: P.z, hp: P.hp, mhp: P.mhp, t: G.FT.NOW.s, ammo: G.INV.items.find(i => i.id === 'ammo9').n, dead: G.Z.filter(e => e.dead).length, alive: G.Z.filter(e => !e.dead).length, door: G.doors.indexOf(d), open: d.open, floor: G.floor, gi: G.gi.length, runs: +localStorage.getItem('zc-rt-runs') };
  });
  await p.evaluate(() => localStorage.setItem('zc-test-brk', JSON.stringify(window.__brk)));
  await p.evaluate(() => __G.startRest('nap'));
  t.check(await until(p, () => __G.SV.has(), null, 15000), '躺下那一刻自動存檔');
  t.check(await p.evaluate(() => document.getElementById('msg').innerText.includes('已存檔')), '訊息欄寫「已存檔」');
  const sv = await p.evaluate(() => { const s = __G.SV.read(), me = s.team[s.host]; return { t: s.t, fat: me.ch.fat, hp: me.ch.hp, floors: Object.keys(s.fl) }; });
  t.check(Math.abs(sv.t - before.t) < 120 && Math.abs(sv.fat - 72.5) < .5 && sv.hp === before.hp, '存的是躺下那一刻：時間、疲勞（還沒恢復）、生命', { sv, before });
  await p.evaluate(() => { const B = __G.BD, k = Object.keys(B.LOADOUT).find(k => B.LOADOUT[k].c === 1 && !__G.INV.items.some(i => i.id === k)); B.bumpItem(k, 2); B.save(); window.__k = k; localStorage.setItem('zc-test-ld', k); });   // 角色資料裡帶著開局物品（T-015）：下面讀檔時不能再發一次
  // 重開網頁：點倖存者先問
  await p.reload(); await p.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await p.click('#enterNoFs'); await p.waitForSelector('#mpHost');
  await p.click('#ghome [data-cat="custom"]');
  t.check(await until(p, () => !document.getElementById('gsave').hidden, null, 10000), '有存檔：點倖存者先跳出「存檔」頁');
  const ask = await p.evaluate(() => document.getElementById('gsBody').innerText);
  t.check(ask.includes('繼續') && ask.includes('第 2 天 01:0') && ask.includes('旅館') && ask.includes('新的倖存者'), '寫著第幾天幾點、在哪裡，可以選繼續或新的倖存者', ask);
  await p.click('#gsBack'); t.check(await p.evaluate(() => !document.getElementById('ghome').hidden), '按返回回主頁');
  await p.click('#ghome [data-cat="custom"]'); await p.click('#gsCont');
  t.check(await until(p, () => !document.getElementById('load') && __G.gt > .3, null, 60000), '按繼續：直接進遊戲');
  const after = await p.evaluate(() => { const G = __G, P = G.P, d = G.doors; return { x: P.x, z: P.z, hp: P.hp, mhp: P.mhp, t: G.FT.NOW.s, fat: G.FT.TIRED.v, xp: G.XV.XP.xp, spent: G.XV.XP.spent, int: G.ST.CHAR.attr.int, infect: P.infect,
    ammo: G.INV.items.find(i => i.id === 'ammo9')?.n, fire: G.INV.firearm, mag: G.INV.mags.pistol, cond: G.INV.cond.pistol, spot: G.spots[0].done, gi: G.gi.map(g => g.id + '×' + g.n), dead: G.Z.filter(e => e.dead).length, alive: G.Z.filter(e => !e.dead).map(e => e.hp), floor: G.floor, runs: +localStorage.getItem('zc-rt-runs'), msg: document.getElementById('msg').innerText }; });
  t.check(after.floor === before.floor && Math.hypot(after.x - before.x, after.z - before.z) < .05, '回到上次躺下的位置', { before, after });
  t.check(Math.abs(after.t - sv.t) < 60 && Math.abs(after.fat - 72.5) < .5, '時間、疲勞跟存檔一樣', after);
  t.check(after.xp === 340 && after.spent === 1 && after.int === 3 && after.hp === before.hp && after.mhp === before.mhp && after.infect === 12, '經驗、點數、屬性、生命、感染都讀回來了', after);
  { const ld = await p.evaluate(() => { const k = localStorage.getItem('zc-test-ld'); return { k, 角色資料還帶著: __G.BD.CB.items[k], 背包裡: __G.INV.items.filter(i => i.id === k).reduce((a, i) => a + i.n, 0) }; });
    t.check(ld.k && ld.角色資料還帶著 === 2 && ld.背包裡 === 0, '讀檔不會再發一次開局物品（開局物品只在新的一局給）', ld); }
  t.check(after.ammo === 37 && after.fire === 'pistol' && after.mag === 4 && after.cond && Math.round(after.cond[0]) === 61, '背包、手上的槍、彈匣、槍的狀態都讀回來了', after);
  t.check(after.spot === true && after.gi.includes('med×3'), '搜過的點、地上的東西都還在', after);
  t.check(after.dead === before.dead && after.alive.length === before.alive && after.alive.includes(17), '敵人的死活、血量照存檔（不會重生）', { before, after });
  t.check(await p.evaluate(i => __G.doors[i].open, before.door) === before.open, '門的開關照存檔');
  { const k = JSON.parse(await p.evaluate(() => localStorage.getItem('zc-test-brk'))), r = await p.evaluate(k => ({ 玻璃: __G.panes[0].broken, 門: __G.doors[k.door].broken }), k);
    t.check(k.pane && k.doorBroken && r.玻璃 && r.門, '打破的玻璃和門，讀檔後還是破的', { 存之前: k, 讀回來: r }); }
  t.check(after.runs === before.runs, '讀檔不算新的一局（遊玩次數不加）', after);
  t.check(after.msg.includes('回到上次躺下的地方'), '訊息欄寫著回到上次躺下的地方');
  // 新的一局：要再確認一次，確認後刪掉
  await p.reload(); await p.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await p.click('#enterNoFs'); await p.waitForSelector('#mpHost');
  await p.click('#ghome [data-cat="custom"]'); await p.click('#gsNew');
  t.check((await p.evaluate(() => document.getElementById('gsBody').innerText)).includes('不能復原'), '按新的倖存者：再確認一次，寫明存檔會被刪掉');
  await p.click('#gsNo'); t.check(await p.evaluate(() => !!document.getElementById('gsCont') && __G.SV.has()), '按取消：回到上一步，存檔還在');
  await p.click('#gsNew'); await p.click('#gsDel');
  t.check(await until(p, () => !document.getElementById('gcreate').hidden, null, 10000) && await p.evaluate(() => !__G.SV.has()), '確認後：存檔刪掉，到建立倖存者');
  // 單人死亡：刪存檔
  await p.click('#go'); await until(p, () => !document.getElementById('load') && __G.gt > .3, null, 60000);
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.startRest('nap'); });
  await until(p, () => __G.SV.has(), null, 15000); await p.evaluate(() => document.getElementById('slpX').click());
  await p.evaluate(() => { __G.P.hp = 1; __G.hurt(50, '測試'); });
  t.check(await until(p, () => __G.P.dead, null, 15000) && await p.evaluate(() => !__G.SV.has()), '單人死亡：存檔刪掉');
  await p.close();

  // ===== 連線：兩人都躺下才存，存在房主手機 =====
  const mctx = await t.newContext(); let h = await t.page(Q, null, mctx), c = await t.page(Q, null, mctx);
  const start = async (hp, cs) => { await hp.click('#mpStart'); for (const q of [hp, ...cs]) await until(q, () => __G.MP.started && !__G.switching, null, 30000); await settle([hp, ...cs]); };
  await t.room([h, c]); await start(h, [c]);
  for (const q of [h, c]) await q.evaluate(() => { __G.P.hp = __G.P.mhp; for (const e of __G.Z) { e.dead = true; e.hp = -1; } });
  await until(h, () => __G.MP.R.size === 1, null, 20000);
  const cdev = await c.evaluate(() => { __G.INV.items.length = 0; __G.invAdd('bandage', 4); __G.XV.XP.xp = 120; return __G.SV.devId(); });
  await c.evaluate(() => __G.startRest('nap'));
  await until(h, () => [...__G.MP.R.values()][0].sleep === true, null, 20000);
  t.check(await h.evaluate(() => !__G.SV.has()), '只有隊友躺下：還沒存檔');
  await h.evaluate(() => __G.startRest('nap'));
  t.check(await until(h, d => { const s = __G.SV.read(); return !!s && !!s.team[d] && s.team[d].ch.inv.items.some(i => i.id === 'bandage' && i.n === 4); }, cdev, 30000), '全隊都躺下：房主存檔，隊友的角色（背包）也在裡面');
  t.check(await until(c, () => document.getElementById('msg').innerText.includes('房主的手機存好檔了'), null, 20000), '隊友那邊寫著房主存好檔了');

  // 房主自己一個人讀檔：沒來的隊友角色凍結，睡一覺再存還在（隊友那一頁先停在開頭，之後同一個分頁重開再加入）
  const gate = async q => { await q.reload(); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#mpHost'); };
  await c.goto('about:blank'); await gate(h); await h.click('#mpHost');
  t.check(await until(h, () => !document.getElementById('gsave').hidden, null, 10000), '有存檔：按開房間先問繼續或新的一局');
  await h.click('#gsCont'); await h.waitForSelector('#mpBox .mpc b', { timeout: 15000 });
  t.check(await h.evaluate(() => !document.getElementById('mpEdit')), '房主讀檔：房間頁沒有「修改角色」（用存檔裡的角色）');
  await start(h, []);
  await h.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.startRest('nap'); });
  t.check(await until(h, d => { const s = __G.SV.read(); return !!s && s.at > Date.now() - 20000 && !!s.team[d]; }, cdev, 30000), '沒來的隊友：角色留在存檔裡（凍結）');

  // 隊友回來（同一個分頁重開）：接回自己的角色
  await gate(h); await c.goBack(); await c.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await c.click('#enterNoFs'); await c.waitForSelector('#mpHost');
  await h.click('#mpHost'); await until(h, () => !document.getElementById('gsave').hidden, null, 10000); await h.click('#gsCont'); await h.waitForSelector('#mpBox .mpc b', { timeout: 15000 });
  const code = await h.textContent('#mpBox .mpc b');
  await c.click('#mpJoin'); for (const d of code) await c.click(`#mpKeys [data-key="${d}"]`); await c.click('#mpGo');
  await until(h, () => !!__G.MP.net && __G.MP.net.links.size >= 1, null, 30000);   // 不等裝置編號送到就按開始（PR #39 審查：原本測試等它送到，繞過了時序問題）
  await until(c, () => !document.getElementById('glob').hidden, null, 30000);
  t.check(await c.evaluate(() => __G.SV.devId()) === cdev, '同一個分頁重開：裝置編號不變（測試用 sessionStorage）');
  await start(h, [c]);
  const back = await c.evaluate(() => ({ b: __G.INV.items.filter(i => i.id === 'bandage').reduce((a, i) => a + i.n, 0), xp: __G.XV.XP.xp, msg: document.getElementById('msg').innerText }));
  t.check(back.b === 4 && back.xp === 120 && back.msg.includes('接回了上次的角色'), '隊友加入：接回上次的角色（背包、經驗）', back);

  // 斷線重連（房主已經開始了才加入，連線編號也換了）：一樣接回自己的角色（PR #39 審查）
  await c.reload(); await c.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await c.click('#enterNoFs'); await c.waitForSelector('#mpHost');
  await c.click('#mpJoin'); for (const d of code) await c.click(`#mpKeys [data-key="${d}"]`); await c.click('#mpGo');
  t.check(await until(c, () => __G.MP.started && !__G.switching, null, 60000), '隊友重連：房主已經在玩，加入後直接開始');
  const again = await c.evaluate(() => ({ b: __G.INV.items.filter(i => i.id === 'bandage').reduce((a, i) => a + i.n, 0), xp: __G.XV.XP.xp, msg: document.getElementById('msg').innerText }));
  t.check(again.b === 4 && again.xp === 120 && again.msg.includes('接回了上次的角色'), '隊友重連（晚到、換了連線編號）：一樣接回上次的角色', again);
});
