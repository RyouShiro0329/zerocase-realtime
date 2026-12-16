// 單人：開始、薄牆碰撞、開槍、搜索（要時間、移動中斷）、背包丟東西再撿回來
const { run, sum, besideSpot, nearestSpot, until, btnLayout, gameTime, pickUp } = require('../helpers/game.cjs');
run('單人基本操作', async t => {
  const p = await t.page(); await t.solo(p);
  t.check(await p.evaluate(() => __G.floor) === 'hotel_3f', '從旅館三樓開始');
  { const bad = await btnLayout(p); t.check(!bad.length, '手機橫向：圓形按鈕都在畫面內、不重疊、不壓到滑動圈', bad); }
  // 薄牆：往四個方向各走 15 格，會被擋下來，而且不會停在牆的厚度裡
  const walls = await p.evaluate(() => { const P = __G.P, out = []; for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { __G.tp(13.5, 9.5); for (let i = 0; i < 300; i++) __G.moveUnit(P, dx * .05, dz * .05); out.push(Math.hypot(P.x - 13.5, P.z - 9.5) < 14.9 && !__G.opaqueP(P.x, P.z)); } __G.tp(13.5, 9.5); return out; });
  t.check(walls.every(Boolean), '往四個方向走都會被牆擋住，不會穿進牆', walls);
  // 開槍：槍內子彈少一發
  const m0 = await p.evaluate(() => __G.INV.mags[__G.INV.firearm]);
  await p.evaluate(() => { const a = __G.aim; a.on = true; a.t = 5; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; __G.fire(); });
  await until(p, m0 => __G.INV.mags[__G.INV.firearm] < m0, m0, 10000);   // 慢機器上遊戲時間走得慢，等子彈真的少了（原本固定等 0.3 秒；main 在 2026-12-10 的 GitHub 測試機上也因此失敗）
  t.check(await p.evaluate(() => __G.INV.mags[__G.INV.firearm]) === m0 - 1, '開一槍，槍內子彈少一發');
  // 子彈在兩條瞄準線之間平均分布（T-017）。不靠運氣：把亂數固定成 0.9、0.1 輪流出，平均分布的子彈一定偏在 0.8 倍半角的地方；
  // 舊算法（兩個亂數相加）在這組亂數下一定打在正中間。量的是遊戲記下的「這一槍偏離瞄準方向的角度」（aim.off）。
  await until(p, () => __G.P.cyc <= 0 && __G.P.moveSpeed < .01, null, 15000);
  const m1 = await p.evaluate(() => { const a = __G.aim, R = Math.random; let n = 0; window.__rnd = R; Math.random = () => (n++ % 2 ? .1 : .9); a.on = true; a.t = 0; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; __G.fire(); return __G.INV.mags[__G.INV.firearm]; });
  await until(p, m1 => __G.INV.mags[__G.INV.firearm] < m1, m1, 10000);
  const sp = await p.evaluate(() => { Math.random = window.__rnd; const w = __G.WPN[__G.INV.firearm]; __G.aim.on = false; return { 偏離角度: +Math.abs(__G.aim.off).toFixed(4), 腰射半角: w.spread[0], 合完半角: w.spread[1] }; });
  t.check(sp.偏離角度 > sp.腰射半角 * .6 && sp.偏離角度 < sp.腰射半角 * .85, '子彈在兩條瞄準線之間平均分布（固定亂數下偏在約 0.8 倍半角，不是正中間）', sp);
  await p.evaluate(() => { __G.aim.on = false; __G.INV.rows = 8; });
  await gameTime(p, 1.5);   // 等拉槍機、收槍的動作做完（遊戲時間 1.5 秒）
  // 搜索要花時間
  const si = await nearestSpot(p, true); t.check(si >= 0, '找得到有東西的搜索點');
  await besideSpot(p, si); await until(p, () => __T.has('搜索'));
  t.check((await p.evaluate(() => __T.txt())).startsWith('搜索'), '互動鈕顯示「搜索」', await p.evaluate(() => __T.txt()));
  const n0 = await sum(p);
  await p.evaluate(() => __T.act()); await until(p, () => !!__G.srch && __G.srch.t > 0);
  t.check(await p.evaluate(() => !!__G.srch && document.getElementById('card').hidden), '按下去不會馬上拿到，進入搜索');
  t.check(await p.evaluate(() => getComputedStyle(document.getElementById('prog')).display) === 'block', '畫面上有搜索進度條');
  await until(p, () => !document.getElementById('card').hidden);
  t.check(await p.evaluate(() => !document.getElementById('card').hidden), '搜完跳出結果卡片');
  t.check(await sum(p) > n0, '背包多了搜到的東西');
  t.check(await p.evaluate(i => __G.spots[i].done, si), '搜過的點不能再搜');
  await p.evaluate(() => document.getElementById('cx').click());
  // 搜過的點可以再看一次文字，物品只拿一次（主人 2026-12-11）
  { t.check(await p.evaluate(i => !!__G.spots[i].text, si), '這個搜索點有文字（才能測再看一次）');
    const n1 = await sum(p), txt = await p.evaluate(i => __G.spots[i].text, si);
    await until(p, () => __T.has('再看一次'));
    t.check((await p.evaluate(() => __T.txt())).startsWith('再看一次'), '搜過的點互動鈕變成「再看一次」', await p.evaluate(() => __T.txt()));
    await p.evaluate(() => __T.act()); await until(p, () => !document.getElementById('card').hidden);
    const body = await p.textContent('#cb');
    t.check(body.includes(txt.slice(0, 12)) && !body.includes('你找到'), '再看一次只顯示文字，不會再拿到東西', body);
    t.check(await sum(p) === n1, '背包沒有變多');
    await p.evaluate(() => document.getElementById('cx').click()); }
  // 移動會中斷搜索
  // 找一個站過去後互動鈕會顯示「搜索」的點（有些點旁邊的門比較近，會變成開門）
  let s2 = -1;
  for (const i of await p.evaluate(() => __G.spots.map((s, i) => s.done ? -1 : i).filter(i => i >= 0))) {
    if (!(await besideSpot(p, i))) continue;
    if (await until(p, () => __T.has('搜索'), null, 3000)) { s2 = i; break; }
  }
  t.check(s2 >= 0, '找得到第二個可以搜的點');
  if (s2 >= 0) {
    // 慢機器上按鈕文字可能比實際狀態慢一點：沒開始就再按（最多 4 次），按了幾次記在記錄裡
    let ok = false, tries = 0;
    while (!ok && tries < 4) { tries++; await p.evaluate(() => __T.act()); ok = await until(p, () => !!__G.srch, null, 2500); }
    console.log(`  （第二次搜索按了 ${tries} 次互動鈕才開始）`);
    // 慢機器上可能還沒按到方向鍵就搜完了：把這次搜索時間拉長，只測「移動會中斷」
    const started = await p.evaluate(() => { const q = __G.srch; if (q) q.dur = 60; return q ? __G.spots.indexOf(q.s) : -1; });
    t.check(ok && started >= 0, '按互動開始搜索', await p.evaluate(() => [__T.txt(), __G.paused, document.getElementById('card').hidden, __G.P.healT, __G.P.downT, __G.P.grabT, JSON.stringify(__G.keys), JSON.stringify(__G.stick), document.getElementById('msg').innerText.slice(-120)]));
    await p.keyboard.down('KeyW'); await until(p, () => !__G.srch, null, 10000); await p.keyboard.up('KeyW');
    t.check(!(await p.evaluate(() => !!__G.srch)), '搜索中移動會中斷', await p.evaluate(() => [__G.paused, __G.keys.KeyW, __G.P.x, __G.P.z]));
    t.check(started < 0 || !(await p.evaluate(i => __G.spots[i].done, started)), '中斷後東西還在，之後還能搜');
  }
  // 背包：丟在地上再撿回來
  await p.evaluate(() => document.getElementById('bBag').click()); await until(p, () => !document.getElementById('bag').hidden, null, 5000);
  t.check(await p.evaluate(() => !document.getElementById('bag').hidden), '背包打得開');
  // 2026-12-10：單人打開背包時間也不會停（遊戲時間 GT 繼續走）
  { const g0 = await p.evaluate(() => __G.gt); await until(p, g0 => __G.gt - g0 > .3, g0, 10000); const g1 = await p.evaluate(() => __G.gt); t.check(g1 - g0 > .3, '背包打開時時間照樣流逝', [g0, g1]); }   // 慢機器上遊戲時間走得慢，等到確實走了 0.3 秒
  const before = await sum(p, 'bandage');
  await p.evaluate(() => { const i = __G.INV.items.findIndex(i => i.id === 'bandage'); document.querySelector(`#grid button.slot[data-i="${i}"]`).click(); });
  await until(p, () => document.querySelectorAll('#det button[data-a]').length > 0, null, 5000);
  const btn = await p.evaluate(() => [...document.querySelectorAll('#det button[data-a]')].map(b => b.textContent));
  t.check(btn.includes('丟在地上'), '沒裝備的物品有「丟在地上」', btn);
  await p.evaluate(() => document.querySelector('#det button[data-a="drop"]').click()); await until(p, () => __G.gi.some(g => g.id === 'bandage'), null, 5000);
  await p.evaluate(() => document.getElementById('bagX').click());
  t.check(await sum(p, 'bandage') === 0 && (await p.evaluate(() => __G.gi.map(g => g.id))).includes('bandage'), '繃帶從背包移到地上');
  await p.evaluate(() => { const g = __G.gi.find(g => g.id === 'bandage'); __G.tp(g.x + .05, g.z); }); await until(p, () => __T.has('撿起'));
  t.check((await p.evaluate(() => __T.txt())).startsWith('撿起'), '站在旁邊時互動鈕顯示「撿起」', await p.evaluate(() => __T.txt()));
  { const pk = await pickUp(p, 'bandage'); t.check(pk.清單打開 && pk.點到 && pk.撿到, '按「撿起」跳出拾取清單，點繃帶撿起來', pk); }
  t.check(await sum(p, 'bandage') === before && (await p.evaluate(() => __G.gi.length)) === 0, '撿回來，數量一樣，地上沒了');
  // 拾取清單（T-029）：只列 1 公尺內、有「身邊 N 樣」、打開時角色停下；點一下撿、拖到右邊丟、拖到背包某一樣上互換
  { const box = sel => p.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    const drag = async (a, b) => { await p.mouse.move(a[0], a[1]); await p.mouse.down(); for (let k = 1; k <= 6; k++) await p.mouse.move(a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6); await p.mouse.up(); };
    // 找清單那一行、背包那一格（PR #32 GitHub 失敗的修正）：清單要到下一張畫面才重畫，所以先等遊戲至少跑過一張畫面，
    // 再找到畫面上真的有、而且跟遊戲資料對得上的那一個才回傳（慢機器上可能要等好幾張）；最多等 30 秒，找不到回傳 null
    const fresh = async () => { const t0 = await p.evaluate(() => __G.gt); await until(p, t0 => __G.gt > t0, t0, 60000); };
    const findSel = async f => { await fresh(); const t0 = Date.now(); while (Date.now() - t0 < 30000) { const v = await p.evaluate(f.fn, f.arg); if (v) return v; await new Promise(r => setTimeout(r, 200)); } return null; };
    const rowOf = id => findSel({ arg: id, fn: id => { const el = [...document.querySelectorAll('#pkL [data-g]')].find(b => __G.gi.find(g => g.gid === +b.dataset.g)?.id === id); return el ? '#pkL [data-g="' + el.dataset.g + '"]' : null; } });
    const slotOf = id => findSel({ arg: id, fn: id => { const I = __G.INV.items, i = I.findIndex(x => x.id === id); if (i < 0 || document.querySelectorAll('#pkGrid [data-i]').length !== I.length) return null; return document.querySelector('#pkGrid [data-i="' + i + '"]') ? '#pkGrid [data-i="' + i + '"]' : null; } });
    await p.evaluate(() => { const P = __G.P, I = __G.INV; window.__pkInv = I.items.map(x => ({ ...x })); window.__pkRows = I.rows; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); I.rows = 8; __G.invAdd('bandage', 2); __G.invAdd('med', 1); __G.invAdd('ammo9', 10);
      for (const id of ['bandage', 'med', 'ammo9']) __G.dropItem(I.items.find(x => x.id === id)); });
    await until(p, () => ['bandage', 'med', 'ammo9'].every(id => __G.gi.some(g => g.id === id)), null, 60000);
    const far = await p.evaluate(() => { const g = __G.gi.find(g => g.id === 'ammo9'), b = __G.gi.find(g => g.id === 'bandage'), m = __G.gi.find(g => g.id === 'med'); m.x = b.x + .4; m.z = b.z; g.x = b.x + 2.5; g.z = b.z; return Math.hypot(g.x - b.x, g.z - b.z); });   // 彈藥移到 1 公尺外，急救敷料包放在繃帶旁邊（互動距離統一成 1 公尺，主人 2026-12-14）
    await p.evaluate(() => { const g = __G.gi.find(g => g.id === 'bandage'); __G.tp(g.x + .05, g.z); });
    await until(p, () => __T.has('撿起') && /^撿起.*身邊 2 樣/.test(__T.txt()), null, 60000);   // 等互動鈕更新成移走彈藥之後的樣子（不能只看開頭是「撿起」：那可能是上一張畫面的）
    const lab = await p.evaluate(() => __T.txt());
    await p.evaluate(() => __T.act()); await until(p, () => __G.pickOpen, null, 60000);
    const L = await p.evaluate(() => ({ 清單: [...document.querySelectorAll('#pkL [data-g]')].map(b => __G.gi.find(g => g.gid === +b.dataset.g)?.id), 角色停下: __G.paused, 身邊: __G.nearGi().map(g => g.id) }));
    t.check(far > 1 && L.清單.length === 2 && L.清單.includes('bandage') && L.清單.includes('med') && !L.清單.includes('ammo9') && L.角色停下, '拾取清單只列 1 公尺內的東西（遠一點的彈藥不在裡面），打開時角色停下', { 遠的距離: far, ...L });
    t.check(/身邊 2 樣/.test(lab), '身邊有 2 樣時互動鈕寫「身邊 2 樣」', lab);
    // 點一下：撿起，要跑進度條（不是馬上進背包）
    const n0 = await sum(p, 'med'); await p.click(await rowOf('med'));
    const busy = await p.evaluate(() => !!__G.srch && __G.srch.k === 'gi'); await until(p, () => !__G.gi.some(g => g.id === 'med') && !__G.srch, null, 60000);
    const n1 = await sum(p, 'med'); t.check(busy && n1 > n0, '點一下清單裡的急救敷料：先跑撿拾進度條，再進背包', { 進度條: busy, 前: n0, 後: n1 });
    // 背包的東西拖到右邊丟棄區：丟到地上、出現在清單
    const s1 = await slotOf('med'); await drag(await box(s1), await box('#pkDrop'));
    await until(p, () => __G.gi.some(g => g.id === 'med'), null, 60000);
    t.check(await sum(p, 'med') === n0 && (await rowOf('med')) !== null, '背包的急救敷料拖到右邊：丟在地上，清單裡看得到', await sum(p, 'med'));
    // 地上的繃帶拖到背包裡的急救敷料……先把急救敷料撿回來，再把繃帶拖到它身上：互換（急救敷料放到地上、繃帶進背包）
    await p.click(await rowOf('med')); await until(p, () => !__G.gi.some(g => g.id === 'med') && !__G.srch, null, 60000);
    const b0 = await sum(p, 'bandage'), bn = await p.evaluate(() => __G.gi.find(g => g.id === 'bandage').n); await drag(await box(await rowOf('bandage')), await box(await slotOf('med')));
    await until(p, () => !__G.gi.some(g => g.id === 'bandage') && !__G.srch, null, 60000);
    const sw = await p.evaluate(() => ({ 地上有急救敷料: __G.gi.some(g => g.id === 'med'), 背包急救敷料: __G.INV.items.filter(x => x.id === 'med').reduce((a, x) => a + x.n, 0) }));
    sw.背包繃帶 = await sum(p, 'bandage'); t.check(sw.地上有急救敷料 && sw.背包急救敷料 === n0 && sw.背包繃帶 === b0 + bn, '地上的繃帶拖到背包裡的急救敷料上：互換，急救敷料放到地上、繃帶進背包', sw);
    // 裝備中的槍拖到右邊：不能丟
    const gun = await p.evaluate(() => __G.INV.firearm); await drag(await box(await slotOf(gun)), await box('#pkDrop'));
    t.check(await p.evaluate(g => __G.INV.items.some(x => x.id === g) && !__G.gi.some(x => x.id === g), gun), '裝備中的槍拖到右邊：不會丟掉');
    // 背包滿時互換（PR #32 審查修正：先算好換不換得成，換不成就不丟）
    await p.evaluate(() => { const I = __G.INV; __G.dropItem(I.items.find(x => x.id === 'remington870')); });
    await until(p, () => __G.gi.some(g => g.id === 'remington870'), null, 60000);
    await p.evaluate(() => { for (let k = 0; k < 80; k++) if (!__G.invAdd('painkiller', 5)) break; });
    const pk0 = await sum(p, 'painkiller');
    await drag(await box(await rowOf('remington870')), await box(await slotOf('painkiller')));
    await new Promise(r => setTimeout(r, 300));
    const nf = await p.evaluate(() => ({ 霰彈槍還在地上: __G.gi.some(g => g.id === 'remington870'), 背包有霰彈槍: __G.INV.items.some(x => x.id === 'remington870'), 地上有止痛藥: __G.gi.some(g => g.id === 'painkiller'), 訊息: document.getElementById('msg').innerText.split('\n').pop() }));
    t.check(nf.霰彈槍還在地上 && !nf.背包有霰彈槍 && !nf.地上有止痛藥 && await sum(p, 'painkiller') === pk0 && /換不了/.test(nf.訊息), '背包滿了、霰彈槍（2 格）拖到止痛藥（1 格）上：換不成，什麼都不丟，說明原因', nf);
    const m0 = await sum(p, 'med'); await drag(await box(await rowOf('med')), await box(await slotOf('painkiller')));
    await until(p, () => !__G.gi.some(g => g.id === 'med') && !__G.srch, null, 60000);
    const ok2 = await p.evaluate(() => ({ 地上有止痛藥: __G.gi.some(g => g.id === 'painkiller') }));
    t.check(ok2.地上有止痛藥 && await sum(p, 'med') > m0 && await sum(p, 'painkiller') < pk0, '背包滿了、急救敷料（1 格）拖到止痛藥上：互換成功，止痛藥放到地上', ok2);
    // 同一種東西拖到一起：合併（只撿，不把背包那樣丟出去）
    const pk1 = await p.evaluate(() => { const L = __G.INV.items.filter(x => x.id === 'painkiller'); L[0].n = 2; return L.reduce((a, x) => a + x.n, 0); });
    await drag(await box(await rowOf('painkiller')), await box(await slotOf('painkiller')));
    await until(p, () => !__G.srch, null, 60000); await new Promise(r => setTimeout(r, 300));
    t.check(await sum(p, 'painkiller') === pk1 + 3, '地上的止痛藥 ×5 拖到背包裡的止痛藥 ×2 上：合併成 5，放不下的 2 留在地上', [pk1, await sum(p, 'painkiller')]);
    await p.click('#pickX'); t.check(await p.evaluate(() => !__G.pickOpen && !__G.paused), '關閉拾取清單，回到遊戲');
    await p.evaluate(() => { const I = __G.INV; I.items.length = 0; for (const x of window.__pkInv) I.items.push({ ...x }); I.rows = window.__pkRows; for (const g of [...__G.gi]) g.x += 50; });   // 背包還原成測試前的樣子；地上剩下的東西移遠，後面的測試才不會對到
  }
  // 裝備中的槍不能丟
  await p.evaluate(() => document.getElementById('bBag').click()); await until(p, () => !document.getElementById('bag').hidden, null, 5000);
  await p.evaluate(() => { const i = __G.INV.items.findIndex(i => i.id === __G.INV.firearm); document.querySelector(`#grid button.slot[data-i="${i}"]`).click(); });
  t.check(!(await p.evaluate(() => [...document.querySelectorAll('#det button[data-a]')].map(b => b.textContent))).includes('丟在地上'), '裝備中的槍沒有「丟在地上」');
  await p.evaluate(() => document.getElementById('bagX').click());
  // 切換武器（2026-12-10）：切換鈕在槍和近戰之間換；拿近戰時「放開右搖桿」＝朝瞄準方向揮
  await p.evaluate(() => document.getElementById('bSwap').click());
  t.check(await p.evaluate(() => __G.INV.hand) === 'melee', '按切換鈕改拿近戰武器');
  await until(p, () => __G.P.swapT <= 0 && __G.P.punchCd <= 0, null, 10000);   // 等換手完成（慢機器上遊戲時間比真實時間慢，不用固定秒數）
  const hit = await p.evaluate(() => { const P = __G.P, m0 = __G.INV.mags[__G.INV.firearm]; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); const e = __G.spawnEnemy('infected', P.x + .6, P.z, { state: 'idle' }); e.hp = e.mhp = 500; const a = __G.aim; a.on = true; a.t = 1; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = e; __G.fire(); a.on = false; window.__ge = e; return [500, e.hp, m0, __G.INV.mags[__G.INV.firearm], __G.P.swapT, __G.P.punchCd, __G.P.st]; });
  t.check(hit[1] < hit[0], '拿近戰時放開瞄準會揮出去，打中前面的敵人', hit);
  t.check(hit[2] === hit[3], '揮近戰不會用掉子彈', hit);
  // 在網頁裡等條件成立的那一張畫面，馬上讀結果（或按按鈕）：不經過測試程式來回，慢機器上來回一趟遊戲可能已經走了好幾張畫面（PR #25 在 GitHub 上因此失敗多次）
  // cond、take 是在網頁裡執行的函式（以文字傳進去）；等不到（ms 毫秒）回傳 null
  const snap = (cond, take, ms = 120000) => p.evaluate(([c, k, ms]) => new Promise(r => { const C = eval('(' + c + ')'), K = eval('(' + k + ')'), t0 = performance.now(); const f = () => { if (C()) r(K()); else if (performance.now() - t0 > ms) r(null); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), [cond.toString(), take.toString(), ms]);
  // 掙扎（主人 2026-12-12 改）：被抱住時切換鈕不兼掙扎、不能按；左搖桿左右甩動才掙扎（每換一次邊算一下，第一次推不算）；剛掙脫的 0.6 秒內切換鈕也不換武器
  await p.evaluate(() => { __G.P.grabT = 2; __G.P.grabBy = window.__ge; }); await until(p, () => document.getElementById('bSwap').disabled, null, 60000);   // 介面每 0.15 秒遊戲時間更新一次，等按鈕真的變了
  await until(p, () => __G.P.punchCd <= 0, null, 60000);   // 剛揮過，等出手間隔過了
  { const r = await p.evaluate(() => { const g0 = __G.P.grabT, h0 = __G.INV.hand; document.getElementById('bSwap').click(); return { 按鈕文字: document.getElementById('bSwap').textContent, 不能按: document.getElementById('bSwap').disabled, 手上: [h0, __G.INV.hand], 掙脫了多少: +(g0 - __G.P.grabT).toFixed(2) }; });
    t.check(r.按鈕文字 === '切換' && r.不能按 && r.手上[0] === r.手上[1] && r.掙脫了多少 < .1, '被抱住時切換鈕還是「切換」、不能按，按了不會掙扎也不會換武器', r); }
  const wig = x => p.evaluate(x => { __G.stick.L = { id: -9, ox: 0, oy: 0, x, y: 0 }; }, x);
  { const g0 = await p.evaluate(() => __G.P.grabT); await wig(.9); await gameTime(p, .05); const g1 = await p.evaluate(() => __G.P.grabT);
    await wig(-.9); await until(p, g1 => __G.P.grabT < g1 - .3, g1, 60000); const g2 = await p.evaluate(() => __G.P.grabT);
    t.check(g0 - g1 < .1 && g1 - g2 > .3, '左搖桿往右推一下不算，甩回左邊才掙扎一下', { 推之前: g0, 推右之後: g1, 甩回左邊之後: g2 }); }
  // 一直甩：掙脫的那一張畫面，在網頁裡馬上按切換鈕（不能等測試程式來回，0.6 秒保護可能已經過了）
  { const freed = () => snap(() => __G.P.grabT <= 0, () => { const h0 = __G.INV.hand; document.getElementById('bSwap').click(); return { 被抱住: __G.P.grabT, 剛掙脫的保護: +__G.P.freeT.toFixed(2), 手上: [h0, __G.INV.hand] }; });
    let side = .9, n = 0, r = null; while (n++ < 60 && !r) { await until(p, () => __G.P.punchCd <= 0, null, 30000); await wig(side); r = await Promise.race([freed(), gameTime(p, .03).then(() => null)]); side = -side; }
    t.check(r && r.被抱住 === 0 && r.剛掙脫的保護 > 0 && r.手上[0] === r.手上[1], '一直左右甩就掙脫；剛掙脫時（0.6 秒內）按切換鈕不會換武器', { ...r, 甩了幾下: n }); }
  await p.evaluate(() => { __G.stick.L = null; }); await until(p, () => __G.P.freeT <= 0 && !document.getElementById('bSwap').disabled, null, 60000);   // 等保護時間過了、按鈕可以按
  await p.evaluate(() => document.getElementById('bSwap').click());
  t.check(await p.evaluate(() => __G.INV.hand) === 'gun', '再按一次切回槍');
  // 近戰範圍攻擊（T-027）：扇形裡的全部打到、由近到遠依序減少；軍刀只刺一隻；牆後打不到；不吸附；畫出來的扇形＝打得到的範圍
  await p.evaluate(() => { __G.INV.hand = 'melee'; });
  { const open = () => { const P = __G.P; Object.assign(P, { grabT: 0, grabBy: null, downT: 0, rootT: 0, dazeT: 0, st: 100 }); for (let x = 2.5; x < 40; x += .5) for (let z = 2.5; z < 40; z += .5) { let ok = !__G.solid(x, z); for (let g = -100; ok && g <= 100; g += 10) { const c = Math.cos(g * Math.PI / 180), sn = Math.sin(g * Math.PI / 180); ok = __G.los(x, z, x + c * 1.5, z + sn * 1.5) && !__G.solid(x + c * 1.2, z + sn * 1.2); } if (ok) return __G.tp(x, z); } };   // 找一塊前方 1.5 公尺都沒有牆的空地
    await p.evaluate(`window.__open = ${open}`);
    const mk = async (id, spec) => { await p.evaluate(id => { __G.equip(id); }, id); await until(p, () => __G.P.swapT <= 0 && __G.P.punchCd <= 0, null, 20000);
      return p.evaluate(([id, spec]) => { const P = __G.P; for (const e of __G.Z) e.dead = true; window.__open(); P.st = 100;
        const es = spec.map(([d, deg]) => { const e = __G.spawnEnemy('infected', P.x + Math.cos(deg * Math.PI / 180) * d, P.z + Math.sin(deg * Math.PI / 180) * d, { state: 'idle' }); e.hp = e.mhp = 999; return e; });
        const a = __G.aim; a.on = true; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; a.mhit = null; __G.fire(); a.on = false;
        return { 打到: (a.mhit || []).map(([eid, k]) => [es.findIndex(e => e.id === eid), k]), 扣血: es.map(e => 999 - e.hp) }; }, [id, spec]); };
    const ax = await mk('fireaxe', [[1.1, 10], [.5, -20], [.8, 40], [.7, 100]]);   // 第 4 隻在 100°：身體也碰不到扇形
    t.check(JSON.stringify(ax.打到) === '[[1,1],[2,0.6],[0,0.35]]' && ax.扣血[3] === 0 && ax.扣血[1] > ax.扣血[2] && ax.扣血[2] > ax.扣血[0], '消防斧橫掃：扇形裡 3 隻都打到，由近到遠 100%、60%、35%；扇形外那隻沒打到', ax);
    const kn = await mk('fieldKnife', [[.85, 0], [.45, 3], [.6, 25]]);
    t.check(JSON.stringify(kn.打到) === '[[1,1]]' && kn.扣血[0] === 0 && kn.扣血[2] === 0, '野戰軍刀用刺的：只打到最近的一隻，後面那隻和 25° 的都沒打到', kn);
    // 牆後打不到：找一個面前 0.6 公尺被牆擋住、但空地站得下的位置
    await until(p, () => __G.P.punchCd <= 0, null, 20000);
    const wall = await p.evaluate(() => { const P = __G.P; for (const e of __G.Z) e.dead = true;
      Object.assign(P, { grabT: 0, grabBy: null, downT: 0, rootT: 0, dazeT: 0 });
      for (let x = 2.5; x < 40; x += .25) for (let z = 2.5; z < 40; z += .25) { if (__G.solid(x, z) || __G.solid(x + .6, z) || __G.opaqueP(x, z) || __G.opaqueP(x + .6, z) || __G.los(x, z, x + .6, z)) continue;
        __G.tp(x, z); P.st = 100; const e = __G.spawnEnemy('infected', x + .6, z, { state: 'idle' }); e.hp = e.mhp = 999; const a = __G.aim; a.on = true; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; a.mhit = null; __G.fire(); a.on = false;
        return { 找到: true, 打到: a.mhit && a.mhit.length, 扣血: 999 - e.hp }; } return { 找到: false }; });
    t.check(wall.找到 && wall.打到 === 0 && wall.扣血 === 0, '隔著牆、敵人就在觸及距離內也打不到', wall);
    // 不吸附：就算有鎖定的目標（以前放開會轉過去揮），也照搖桿方向揮；敵人在正側面 0.5 公尺，拳頭的扇形碰不到
    await p.evaluate(() => { __G.INV.melee = 'fists'; }); await until(p, () => __G.P.punchCd <= 0, null, 20000);
    const sn = await p.evaluate(() => { const P = __G.P; for (const e of __G.Z) e.dead = true; window.__open(); P.st = 100; const e = __G.spawnEnemy('infected', P.x, P.z + .5, { state: 'idle' }); e.hp = e.mhp = 999;
      const a = __G.aim; a.on = true; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = e; a.mhit = null; __G.fire(); a.on = false; a.tgt = null; return { 面向: [+P.fx.toFixed(2), +P.fz.toFixed(2)], 打到: a.mhit && a.mhit.length, 扣血: 999 - e.hp }; });
    t.check(sn.面向[0] === 1 && sn.打到 === 0 && sn.扣血 === 0, '近戰不吸附：有鎖定的目標也照搖桿方向揮，不會轉過去打側面的敵人', sn);
    // 畫出來的扇形＝打得到的範圍：半角、半徑照武器，朝搖桿方向
    await until(p, () => __G.P.punchCd <= 0, null, 20000);
    await p.evaluate(() => { const P = __G.P; for (const e of __G.Z) e.dead = true; window.__open(); const a = __G.aim; a.on = true; a.tgt = null; });
    await gameTime(p, .3);
    const ns = await p.evaluate(() => { const a = __G.aim, m = __G.MELEE.fists, f = a.fan && { 半角: +a.fan.s.toFixed(4), 半徑: a.fan.L, 方向: +a.fan.a.toFixed(3) }, stk = +Math.atan2(a.rz, a.rx).toFixed(3), P = __G.P, q = __G.meleeFan.geometry.attributes.position, ds = []; for (let i = 0; i < q.count; i++) ds.push(Math.hypot(q.getX(i) - P.x, q.getZ(i) - P.z)); const vis = __G.meleeFan.visible; a.on = false; return { 搖桿方向: stk, 扇形: f, 拳頭: [+(m.arc * Math.PI / 180).toFixed(4), m.reach], 畫出來: { 看得到: vis, 最遠: +Math.max(...ds).toFixed(3), 最近: +Math.min(...ds).toFixed(3) } }; });
    t.check(ns.扇形 && ns.扇形.半角 === ns.拳頭[0] && ns.扇形.半徑 === ns.拳頭[1] && Math.abs(ns.扇形.方向 - ns.搖桿方向) < .02, '畫出來的扇形＝打得到的範圍（半角、半徑照武器，朝搖桿方向）', ns);
    t.check(ns.畫出來.看得到 && ns.畫出來.最遠 === ns.拳頭[1] && ns.畫出來.最近 === 0, '扇形的每個點都畫在人和觸及距離之間（沒有跑到範圍外的點）', ns.畫出來);
    await p.evaluate(() => { const P = __G.P; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); Object.assign(P, { bleed: 0, grabT: 0, grabBy: null, dazeT: 0, hurtLimb: 0, downT: 0, rootT: 0 }); });   // 靶被打到會反擊：清掉流血等狀態，後面的補血測試才準
    await p.evaluate(() => { __G.equip('championKnuckles'); }); await until(p, () => __G.P.swapT <= 0 && __G.P.punchCd <= 0, null, 20000);
    await p.evaluate(() => { __G.INV.hand = 'gun'; }); }
  // 爆頭不擲骰（T-017）：瞄準線合完那一槍打中鎖定的目標才爆頭（傷害兩倍）；沒合完打中只算身體。敵人貼在面前，兩槍都一定打中，不靠運氣
  {
    const shot = async full => {
      await until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0, null, 15000);
      const b = await p.evaluate(full => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; P.grab = null; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 5;
        const e = __G.spawnEnemy('infected', P.x + .9, P.z, { state: 'idle' }); e.hp = e.mhp = 5000; window.__he = e; a.on = true; a.t = full ? 99 : 0; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = e; __G.fire(); return I.mags.pistol; }, full);
      await until(p, b => __G.INV.mags.pistol < b, b, 10000);
      return p.evaluate(() => { const left = __G.aim.t; __G.aim.on = false; const d = 5000 - window.__he.hp; window.__he.dead = true; window.__left = left; return d; });
    };
    // 準心：鎖定目標、還沒合完時沒有準心；合完才出現黃色準心（原本還沒合完時有一個白圈，主人 2026-12-12 拿掉）
    // 這支測試前面用滑鼠點過按鈕，遊戲是電腦模式：瞄準方向每張畫面跟著滑鼠走，所以先把滑鼠移到敵人那一側（世界的 +x 在畫面上是右下）
    const mark = async tt => { await p.mouse.move(422 + 100, 195 + 63); await p.evaluate(tt => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; const e = __G.spawnEnemy('infected', P.x + .9, P.z, { state: 'idle' }); e.hp = e.mhp = 5000; e.stag = e.cd = 999; window.__me = e;   /* 僵直中、不會出手：被抱住時不能鎖定目標 */ a.on = true; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = e; window.__mt = tt; a.t = tt; }, tt);
      const ok = tt ? await until(p, () => { __G.aim.t = window.__mt; return !document.getElementById('aimH').hidden; }, null, 10000) : await until(p, () => { __G.aim.t = 0; return !!__G.aim.tgt; }, null, 10000);   // 還沒合完：等到真的鎖定目標再看
      const r = await p.evaluate(() => ({ 準心: !document.getElementById('aimH').hidden, 瞄準中: __G.aim.on, 有鎖定: !!__G.aim.tgt, 暫停: __G.paused, 被抓: +(__G.P.grabT || 0).toFixed(2), 手上: __G.INV.hand, 瞄準方向: [__G.aim.rx, __G.aim.rz], 敵人: [+__me.x.toFixed(2), +__me.z.toFixed(2), __me.dead], 玩家: [+__G.P.x.toFixed(2), +__G.P.z.toFixed(2)], 視線: __G.los(__G.P.x, __G.P.z, __me.x, __me.z), 樓層: __G.floor })); await p.evaluate(() => { __G.aim.on = false; window.__me.dead = true; }); return { ok, ...r }; };
    const m0 = await mark(0), m1 = await mark(99);
    t.check(m0.ok && m0.有鎖定 && !m0.準心, '瞄準鎖定的目標、還沒合完：沒有準心', m0);
    t.check(m1.ok && m1.準心, '瞄準線合完：目標頭上出現準心', m1);
    const dm = await p.evaluate(() => __G.WPN.pistol.dmg), body = await shot(false), head = await shot(true);
    t.check(body > 0 && body <= dm[1], '瞄準線沒合完就開槍：打中只算身體，不會爆頭', { 傷害: body, 手槍傷害: dm });
    t.check(head >= dm[0] * 2, '瞄準線合完才開槍：打中鎖定的目標就是爆頭（傷害兩倍）', { 傷害: head, 手槍傷害: dm });
    // 瞄準再久，進度也只累積到「合完」：開完一槍就掉回去，下一槍要重新合（獨立審查發現：原本瞄久一點，連發會好幾發都爆頭）
    { const r = await p.evaluate(() => ({ 開槍後的瞄準進度: +window.__left.toFixed(3), 合起時間: __G.WPN.pistol.aimTime }));
      t.check(r.開槍後的瞄準進度 < r.合起時間, '合完開一槍之後瞄準進度掉回去，下一槍不會再爆頭（瞄準時間不會無限累積）', r); }
    // 移動中開槍加重：邊走邊瞄，瞄準線合不起來（已經合的會退回去），而且比站著腰射還寬。不靠運氣：亂數固定，子彈一定偏在 0.8 倍半角
    { await until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0, null, 15000);
      await p.evaluate(() => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 5; a.on = true; a.tgt = null; a.t = 99; });
      await p.keyboard.down('KeyW'); const back = await until(p, () => __G.P.moveSpeed > .05 && __G.aim.on && __G.aim.t <= __G.aimLo() + 1e-6, null, 15000);   // 移動中勻速張回最寬（T-019）
      const m0 = await p.evaluate(() => { let n = 0; window.__rnd = Math.random; Math.random = () => (n++ % 2 ? .1 : .9); __G.fire(); return __G.INV.mags.pistol; });
      const shot = await until(p, m0 => __G.INV.mags.pistol < m0, m0, 10000); await p.keyboard.up('KeyW');
      const r = await p.evaluate(() => { Math.random = window.__rnd; __G.aim.on = false; const w = __G.WPN.pistol; return { 偏離角度: +Math.abs(__G.aim.off).toFixed(4), 站著腰射半角: w.spread[0], 移動多張開: __G.AIM.move }; });
      t.check(!!back, '邊走邊瞄：已經合完的瞄準線會張回最寬、合不起來', { 有張到最寬: !!back });
      t.check(shot && r.偏離角度 >= (r.站著腰射半角 + r.移動多張開) * .8 * .9, '邊走邊開槍：瞄準線比站著腰射多張開一大截（移動中開槍加重）', { ...r, 有開槍: !!shot }); }
  }
  // 後座力（T-019，主人 2026-12-12 定案）：每一槍照後座能量與力量擴張一段（最多到最寬），再勻速縮回。讀遊戲在開槍那一刻記下的後座力與前後寬度（aim.rec）；之後遊戲會照規則開始縮，事後讀寬度會差一點
  { const kick = async (gun, str) => {
      await until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0, null, 15000);
      const b = await p.evaluate(([gun, str]) => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; __G.tp(13.5, 9.5); __G.ST.CHAR.attr.str = str; I.firearm = gun; I.hand = 'gun'; I.mags[gun] = 3; P.swapT = 0; P.cyc = 0;
        a.tgt = null; a.rx = a.dx = 1; a.rz = a.dz = 0; a.t = __G.ST.aimT(__G.WPN[gun]); a.rec = null; a.on = true; __G.fire(); a.on = false; return I.mags[gun]; }, [gun, str]);
      const ok = await until(p, b => __G.INV.mags[__G.INV.firearm] < b, b, 10000);
      return p.evaluate(ok => { const w = __G.WPN[__G.INV.firearm], r = { 有開槍: !!ok, 開槍前寬度: +__G.aim.rec.w0.toFixed(4), 開槍後寬度: +__G.aim.rec.w1.toFixed(4), 最寬: +(w.spread[0] + __G.AIM.move).toFixed(4), 鏡頭震動: +__G.camShake.toFixed(3), 套用: __G.aim.rec }; __G.ST.CHAR.attr.str = 0; return r; }, ok); };
    const sw = await kick('sw_model500', 0), p0 = await kick('pistol', 0), p5 = await kick('pistol', 5), sw3 = await kick('sw_model500', 3);
    t.check(sw.有開槍 && sw.開槍後寬度 >= sw.最寬 - .001 && sw.鏡頭震動 > .3, 'S&W 500 合完開一槍：瞄準線一口氣撐到最寬、鏡頭震動', sw);
    t.check(p0.有開槍 && Math.abs(p0.開槍後寬度 - p0.開槍前寬度 - p0.套用.kick) < .002 && p0.鏡頭震動 < sw.鏡頭震動 / 3, '手槍開一槍：瞄準線照後座力擴張一段（不是撐到最寬）、鏡頭幾乎不震', p0);
    t.check(p5.套用 && p5.開槍後寬度 - p5.開槍前寬度 < (p0.開槍後寬度 - p0.開槍前寬度) * .85, '力量 5：每一槍擴張得比力量 0 少', { 力量0: p0, 力量5: p5 });
    t.check(sw3.套用 && sw.套用 && sw3.套用.kick < sw.套用.kick / 1.4, '沒達到力量需求就加重：S&W 500 力量 0 比力量 3（達到需求）擴張多很多', { 力量0: sw.套用, 力量3: sw3.套用 });
    // 勻速縮：站著瞄準時，每秒縮的量固定（＝(腰射－最細) ÷ 合起時間），不管目前多寬
    const rate = await (async () => { await p.evaluate(() => { const a = __G.aim; a.t = __G.aimLo(); a.tgt = null; a.on = true; });
      const one = async () => { const a = await p.evaluate(() => [__G.spread, __G.gt]); await gameTime(p, .2); const b = await p.evaluate(() => [__G.spread, __G.gt]); return +((a[0] - b[0]) / (b[1] - a[1])).toFixed(3); };
      const wide = await one(); await p.evaluate(() => { __G.aim.t = __G.ST.aimT(__G.WPN.pistol) * .3; }); const mid = await one(); await p.evaluate(() => { __G.aim.on = false; }); return { 最寬時每秒縮: wide, 中間每秒縮: mid }; })();
    const want = await p.evaluate(() => { const w = __G.WPN.pistol; return +((w.spread[0] - w.spread[1]) / __G.ST.aimT(w)).toFixed(3); });
    t.check(Math.abs(rate.最寬時每秒縮 - want) < want * .12 && Math.abs(rate.中間每秒縮 - want) < want * .12, '站著瞄準時勻速縮：最寬和中間每秒縮的量一樣', { ...rate, 應該是: want }); }
  // 命中判定照身體寬度（T-019，主人選 C；原本比身體寬 0.1 公尺）：子彈從身體旁邊 0.02 公尺擦過不算打中，身體邊緣往內 0.02 公尺算打中。亂數固定成 0.5，子彈正好沿瞄準方向飛（往西打：往東 1 公尺有薄牆）
  { const graze = async gap => {
      await until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0, null, 15000);
      const b = await p.evaluate(gap => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 3;
        const e = __G.spawnEnemy('infected', P.x - 2.5, P.z, { state: 'idle' }); e.z = P.z + e.r + gap; e.hp = e.mhp = 5000; e.stag = e.cd = 999; window.__ge = e;
        window.__rnd = Math.random; Math.random = () => .5; a.tgt = null; a.rx = a.dx = -1; a.rz = a.dz = 0; a.t = 0; a.on = true; __G.fire(); a.on = false; return I.mags.pistol; }, gap);
      await until(p, b => __G.INV.mags.pistol < b, b, 10000);
      return p.evaluate(() => { Math.random = window.__rnd; const e = window.__ge, r = { 打中: e.hp < 5000, 偏離角度: __G.aim.off, 身體半徑: e.r }; e.dead = true; return r; }); };
    const miss = await graze(.02), hit = await graze(-.02);
    t.check(!miss.打中 && hit.打中, '命中判定照身體寬度：身體旁邊 0.02 公尺擦過打不中、邊緣往內 0.02 公尺打中', { 旁邊002: miss, 往內002: hit }); }
  // 移動中不縮、勻速張回最寬；停下來的那一刻還是最寬，之後才開始勻速縮（T-019，主人 2026-12-12 定案）
  { await until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0, null, 15000);
    await p.evaluate(() => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; __G.tp(13.5, 9.5); I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 5; a.tgt = null; a.t = __G.ST.aimT(__G.WPN.pistol); a.on = true; });
    const t0 = await p.evaluate(() => [__G.aim.t, __G.gt]); await p.keyboard.down('KeyW');
    const walked = await until(p, () => __G.P.moveSpeed > .05, null, 10000), t1 = await p.evaluate(() => [__G.aim.t, __G.gt]);
    const widest = await until(p, () => __G.aim.t <= __G.aimLo() + 1e-6, null, 10000); await p.keyboard.up('KeyW');
    const stopped = await until(p, () => __G.P.moveSpeed < .01, null, 5000), s0 = await p.evaluate(() => ({ 寬度: +__G.spread.toFixed(4), 腰射: __G.WPN.pistol.spread[0], 移動多張開: __G.AIM.move }));
    t.check(walked && t1[0] < t0[0], '瞄準中開始走路：瞄準線不縮，反而張開', { 走之前: t0[0], 走了之後: t1[0] });
    t.check(widest && stopped && s0.寬度 > s0.腰射 + s0.移動多張開 * .7, '走一段路停下來的那一刻：瞄準線還是接近最寬（腰射＋移動），沒有瞬間收回（停下後才開始勻速縮）', s0);
    // 亂數固定成 0.9、0.1 輪流出，子彈偏在 0.8 倍半角：停下馬上開槍還是最寬
    const m0 = await p.evaluate(() => { const a = __G.aim; let n = 0; window.__rnd = Math.random; Math.random = () => (n++ % 2 ? .1 : .9); a.rx = a.dx = -1; a.rz = a.dz = 0; __G.fire(); a.on = false; return __G.INV.mags.pistol; });
    await until(p, m0 => __G.INV.mags.pistol < m0, m0, 10000);
    const sh = await p.evaluate(() => { Math.random = window.__rnd; const w = __G.WPN.pistol; return { 偏離角度: +Math.abs(__G.aim.off).toFixed(4), 腰射半角: w.spread[0], 移動多張開: __G.AIM.move }; });
    t.check(sh.偏離角度 > (sh.腰射半角 + sh.移動多張開 * .7) * .8, '停下來馬上開槍：還是接近最寬，比站穩的腰射散', sh);
    await gameTime(p, 2); const s9 = await p.evaluate(() => +__G.aim.t.toFixed(3));
    t.check(s9 === 0, '站著沒瞄準：比腰射寬的部分勻速收回腰射寬度', { 瞄準進度: s9 }); }
  // 五項屬性的底層（T-018）：基準 0 點，每點約 5%；改了屬性要真的接到遊戲裡的數值
  { const z = await p.evaluate(() => { const P = __G.P; __G.closeBag(); P.mhp = 1; P.hp = 1; __G.applyAttrs(); return { 生命上限: P.mhp, 屬性: { ...__G.ST.CHAR.attr } }; });
    t.check(z.生命上限 === 200 && Object.values(z.屬性).every(v => v === 0), '屬性全部 0 點：生命上限 200（測試角色的手感不變）', z);
    const c = await p.evaluate(() => { const P = __G.P, A = __G.ST.CHAR.attr; P.hp = 100; P.mhp = 200; A.con = 5; __G.applyAttrs(); return { 生命上限: P.mhp, 生命: P.hp }; });
    t.check(c.生命上限 === 250 && c.生命 === 125, '體質 5：生命上限 250，目前生命照比例變成 125', c);
    const b = await p.evaluate(() => { __G.ST.CHAR.attr.str = 10; __G.applyAttrs(); __G.openBag(); const n = document.querySelectorAll('#grid .slot').length, sz = [...document.querySelectorAll('#grid .slot')].reduce((a, e) => a + (+(e.style.gridColumn.match(/span (\d)/) || [0, 1])[1]), 0); __G.closeBag(); return { 排數: __G.INV.rows, 格數: sz }; });
    t.check(b.排數 === 9 && b.格數 === 45, '力量 10：背包變成 9 排（每 2 點加 1 排），畫面上有 45 格', b);
    const h = await p.evaluate(() => { const P = __G.P, A = __G.ST.CHAR.attr; A.int = 5; P.hp = 100; P.healT = 0; if (!__G.INV.items.some(i => i.id === 'med')) __G.INV.items.push({ id: 'med', n: 1 }); __G.useItem('med'); return { 治療秒數: P.healMax }; });
    t.check(h.治療秒數 === 2.4, '智力 5：急救敷料包從 3 秒變成 2.4 秒', h);
    await until(p, () => __G.P.healT <= 0, null, 30000);
    t.check(await p.evaluate(() => __G.P.hp) === 100 + Math.round(45 * 1.25), '智力 5：急救敷料包補 56（原本 45）');
    // 力量需求：消防斧要 3 點，力量 0 時揮得慢 30%；力量 3 就沒有懲罰、還多 15% 快
    const ax = async str => { await p.evaluate(s => { __G.ST.CHAR.attr.str = s; __G.equip('fireaxe'); }, str); await until(p, () => __G.P.swapT <= 0 && __G.P.punchCd <= 0, null, 20000);
      return p.evaluate(() => { const P = __G.P; P.st = 100; __G.punch(); return +P.punchCd.toFixed(3); }); };
    const a0 = await ax(0), a3 = await ax(3);
    t.check(a0 === +(0.95 * 1.3).toFixed(3) && a3 === +(0.95 / 1.15).toFixed(3), '消防斧力量需求 3：力量 0 揮完要等 1.235 秒，力量 3 只要 0.826 秒', { 力量0: a0, 力量3: a3 });
    // 敏捷 5：被抱住時每按一下掙脫得比較多（0.6 → 0.75）
    { await until(p, () => __G.P.punchCd <= 0, null, 20000);
      const g = await p.evaluate(() => { const P = __G.P; __G.ST.CHAR.attr.agi = 5; P.grabT = 2; P.grabBy = null; __G.punch(); const r = +P.grabT.toFixed(3); P.grabT = 0; __G.ST.CHAR.attr.agi = 0; return r; });
      t.check(g === 1.25, '敏捷 5：被抱住時按一下近戰，掙脫 0.75（原本 0.6）', g); }
    // 感知 5：瞄準進度最多累積到「合完」，合完的時間 ×0.8（瞄準線合得快）
    await p.evaluate(() => { __G.ST.CHAR.attr.per = 5; __G.equip('pistol'); }); await until(p, () => __G.P.swapT <= 0 && __G.P.moveSpeed < .01, null, 20000);
    await p.evaluate(() => { const a = __G.aim; a.on = true; a.t = 0; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; });
    await gameTime(p, 1);
    const pa = await p.evaluate(() => { const a = __G.aim, r = { 瞄準進度上限: +a.t.toFixed(3), 手槍合起秒數: __G.WPN.pistol.aimTime }; a.on = false; return r; });
    t.check(pa.瞄準進度上限 === +(pa.手槍合起秒數 * .8).toFixed(3), '感知 5：手槍瞄準線 0.48 秒就合完（原本 0.6 秒）', pa);
    // 智力 5：搜索時間 ×0.8
    { const si = await nearestSpot(p, true);
      if (si < 0) t.check(false, '找得到還沒搜過、有東西的搜索點（測智力的搜索速度）');
      else { await besideSpot(p, si); await until(p, () => __T.has('搜索'));
        const d = await p.evaluate(() => { __T.act(); const r = __G.srch?.dur; return r; });
        t.check(Math.abs(d - 1.6 * .8) < 1e-9, '智力 5：搜索從 1.6 秒變成 1.28 秒', d);
        await until(p, () => !document.getElementById('card').hidden, null, 30000); await p.evaluate(() => document.getElementById('cx').click()); } }
    await p.evaluate(() => { Object.assign(__G.ST.CHAR.attr, { str: 0, agi: 0, con: 0, per: 0, int: 0 }); __G.applyAttrs(); }); }
  // 槍械狀態與卡彈（T-020，主人選：照塔克夫用機率、分小故障與大故障、卡住先檢查、保養降最大狀態、過熱與大彈匣）
  // 不靠運氣：熱度設成 1（一定卡），再把亂數固定，就知道會卡哪一種（種類怎麼選由單元測試 tests/unit/jam.test.cjs 負責）
  // 等待上限都放寬：檢查 1 秒、排除 3.5 秒、保養 8 秒是遊戲時間，GitHub 慢機器上要好幾倍的真實時間
  { const ready = () => until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0 && __G.P.fixT <= 0 && __G.P.healT <= 0, null, 60000);
    const setup = (id, st, heat, rnd) => p.evaluate(([id, st, heat, rnd]) => { const P = __G.P, I = __G.INV, a = __G.aim; for (const e of __G.Z) e.dead = true; P.grabT = 0; __G.tp(13.5, 9.5); __G.equip(id); P.swapT = 0; I.mags[id] = 5; __G.setGunSt(id, st); I.heat[id] = heat;
      a.on = true; a.t = 0; a.rx = a.dx = 1; a.rz = a.dz = 0; a.tgt = null; if (rnd !== null) { window.__rnd = window.__rnd0 || Math.random; window.__rnd0 = window.__rnd; Math.random = () => rnd; } __G.fire(); }, [id, st, heat, rnd]);
    const done = () => p.evaluate(() => { if (window.__rnd0) Math.random = window.__rnd0; __G.aim.on = false; });
    const btn = () => p.textContent('#bRel');
    // 按鈕、彈藥欄每 0.15 秒（遊戲時間）才更新一次，慢機器上更久：等畫面跟上再讀（等不到也照樣讀，讓下面的檢查印出當時的畫面）
    const ui = (want, ammo) => until(p, ([w, a]) => (w.includes(document.getElementById('bRel').textContent)) && (!a || document.getElementById('ammo').textContent.includes(a)), [want, ammo], 60000);
    // 狀態 100%：開一槍照後座能量磨損、變燙，不會卡
    // 開槍那一張畫面就讀（熱度每秒會散，晚讀就散光了）
    await ready(); await setup('pistol', [100, 100, 0], 0, null);
    { const r = await snap(() => __G.INV.mags.pistol < 5, () => ({ 狀態: __G.INV.cond.pistol[0], 熱度: __G.INV.heat.pistol, 應扣: __G.JM.wearOf(__G.WPN.pistol), 卡住: !!__G.INV.jam.pistol })) || {}; await done();
      t.check(Math.abs(100 - r.狀態 - r.應扣) < 1e-6 && r.熱度 > 0 && r.熱度 <= .015 && !r.卡住, '狀態 100% 開一槍：照後座能量扣狀態、槍管變熱、不會卡', r); }
    // 大故障（供彈不良）：這發打出去、下一發卡住；裝填鈕變「檢查」，檢查完變「排除」，排除要比較久、會掉一發
    await ready(); await setup('pistol', [100, 100, 0], 1, .05); await until(p, () => !!__G.INV.jam.pistol, null, 60000); await done(); await ui(['檢查'], '卡彈');
    { const r = await p.evaluate(() => ({ 卡住: __G.INV.jam.pistol, 槍內: __G.INV.mags.pistol, 彈藥欄: document.getElementById('ammo').textContent })), b0 = await btn();
      t.check(r.卡住.k === 'feed' && !r.卡住.known && r.槍內 === 4 && b0 === '檢查' && r.彈藥欄.includes('卡彈'), '過熱卡到供彈不良：這發有打出去，裝填鈕變「檢查」、彈藥欄寫卡彈', { ...r, 按鈕: b0 }); }
    await gameTime(p, .4); await p.evaluate(() => { __G.aim.on = true; __G.fire(); }); await gameTime(p, .4); await done();
    t.check(await p.evaluate(() => __G.INV.mags.pistol) === 4, '卡住時扣扳機打不出去');
    { const t0 = await p.evaluate(() => { __G.reload(); return [__G.P.fixK, +__G.P.fixMax.toFixed(3)]; }); await until(p, () => __G.P.fixT <= 0, null, 120000); await ui(['排除']); const b1 = await btn(), k = await p.evaluate(() => __G.INV.jam.pistol);
      t.check(t0[0] === 'inspect' && t0[1] === 1 && k.known && b1 === '排除', '按「檢查」：花 1 秒，知道是供彈不良，按鈕變「排除」', { 開始: t0, 卡住: k, 按鈕: b1 });
      const t1 = await p.evaluate(() => { __G.reload(); return [__G.P.fixK, +__G.P.fixMax.toFixed(3)]; }); await until(p, () => !__G.INV.jam.pistol, null, 180000); await ui(['裝填']); const r = await p.evaluate(() => __G.INV.mags.pistol), b2 = await btn();
      t.check(t1[0] === 'clear' && t1[1] === 3.5 && r === 3 && b2 === '裝填', '按「排除」大故障：花 3.5 秒、掉一發，按鈕變回「裝填」', { 開始: t1, 槍內: r, 按鈕: b2 }); }
    // 小故障（不擊發）：子彈沒打出去；智力 6 不用檢查，直接「排除」（比較快、智力也讓它更快），退掉那一發
    await ready(); await p.evaluate(() => { __G.ST.CHAR.attr.int = 6; }); await setup('pistol', [100, 100, 0], 1, .3); await until(p, () => !!__G.INV.jam.pistol, null, 60000); await done(); await ui(['排除']);
    { const r = await p.evaluate(() => ({ 卡住: __G.INV.jam.pistol, 槍內: __G.INV.mags.pistol })), b0 = await btn();
      t.check(r.卡住.k === 'misfire' && r.卡住.known && r.槍內 === 5 && b0 === '排除', '不擊發：子彈沒打出去；智力 6 不用檢查，按鈕直接是「排除」', { ...r, 按鈕: b0 });
      const t1 = await p.evaluate(() => { __G.reload(); return +__G.P.fixMax.toFixed(3); }); await until(p, () => !__G.INV.jam.pistol, null, 120000); const m = await p.evaluate(() => __G.INV.mags.pistol);
      t.check(Math.abs(t1 - 1.2 / 1.3) < 1e-3 && m === 4, '排除小故障：1.2 秒（智力 6 再 ÷1.3），退掉那發', { 秒數: t1, 槍內: m }); }
    await p.evaluate(() => { __G.ST.CHAR.attr.int = 0; });
    // 左輪不擊發：不用排除，那一發就沒了、彈巢轉到下一發，也不會磨損
    await ready(); await setup('sw_model500', [80, 100, 0], 1, .3); await until(p, () => __G.INV.mags.sw_model500 < 5, null, 60000); await done(); await ui(['裝填']);
    { const r = await p.evaluate(() => ({ 卡住: !!__G.INV.jam.sw_model500, 故障: __G.aim.malf, 狀態: __G.INV.cond.sw_model500[0], 按鈕: document.getElementById('bRel').textContent }));
      t.check(r.故障 === 'misfire' && !r.卡住 && r.狀態 === 80 && r.按鈕 !== '檢查' && r.按鈕 !== '排除', 'S&W 500（左輪）不擊發：那一發沒了、不用排除、不磨損', r); }
    // 保養：背包點槍看得到狀態與卡彈，按「保養」用掉一份保養組、停下來 8 秒，狀態回到最大、最大狀態降 4、卡彈清掉
    // 保養途中受傷會中斷（遊戲本來就這樣）：先清掉敵人與地面危險、擺到同一個空地，免得被打斷（GitHub 第三輪在這裡被打斷過一次，本機慢速重現不出來）
    await ready(); await p.evaluate(() => { for (const e of __G.Z) e.dead = true; __G.clearHazards(); Object.assign(__G.P, { bleed: 0, burnT: 0, downT: 0, grabT: 0, grabBy: null }); __G.tp(13.5, 9.5); });
    await p.evaluate(() => { const I = __G.INV; I.items.push({ id: 'gunkit', n: 2 }); __G.setGunSt('pistol', [50, 100, 'bolt', 1]); __G.openBag(); const i = I.items.findIndex(x => x.id === 'pistol'); document.querySelector(`#grid button[data-i="${i}"]`).click(); });
    { const d = await p.textContent('#det'), acts = await p.evaluate(() => [...document.querySelectorAll('#det button[data-a]')].map(b => b.textContent));
      t.check(d.includes('狀態 50%') && d.includes('最大 100%') && d.includes('卡彈：卡殼') && acts.includes('保養'), '背包點槍：看得到狀態、最大狀態、卡住的種類，有「保養」', { 說明: d.slice(0, 160), 按鈕: acts });
      const h = await p.evaluate(() => { document.querySelector('#det button[data-a="service"]').click(); return [document.getElementById('bag').hidden, +__G.P.healT.toFixed(2)]; });
      await until(p, () => __G.P.healT <= 0, null, 300000); const r = await p.evaluate(() => ({ 保養還剩幾秒: +__G.P.healT.toFixed(2), 最後訊息: document.getElementById('msg').innerText.slice(-120), 狀態: __G.INV.cond.pistol, 卡住: !!__G.INV.jam.pistol, 保養組: __G.INV.items.filter(x => x.id === 'gunkit').reduce((a, x) => a + x.n, 0) }));
      t.check(h[0] && h[1] === 8 && JSON.stringify(r.狀態) === '[96,96]' && !r.卡住 && r.保養組 === 1, '保養：關上背包、停下來 8 秒，狀態 50% → 96%（最大降到 96%）、卡彈清掉、用掉一份', { 開始: h, ...r }); }
    // 槍丟在地上再撿回來：狀態、最大狀態、卡彈跟著槍走
    await ready(); await p.evaluate(() => { __G.equip('win_model70'); __G.P.swapT = 0; __G.setGunSt('pistol', [61.5, 77, 'eject', 0]); __G.dropItem(__G.INV.items.find(x => x.id === 'pistol')); });
    await until(p, () => __G.gi.some(g => g.id === 'pistol'), null, 30000);
    { const g = await p.evaluate(() => [JSON.stringify(__G.gi.find(g => g.id === 'pistol').st), __G.INV.cond.pistol === undefined]);
      await p.evaluate(() => { const g = __G.gi.find(g => g.id === 'pistol'); __G.tp(g.x + .05, g.z); }); await until(p, () => __T.has('撿起：貝瑞塔'), null, 60000);   // 確認互動鈕對準的是這把手槍才按（K-005 的教訓：旁邊有別的東西時會按錯）
      await pickUp(p, 'pistol');
      const r = await p.evaluate(() => [__G.INV.cond.pistol, __G.INV.jam.pistol]);
      t.check(g[0] === '[61.5,77,"eject",0]' && g[1] && JSON.stringify(r) === '[[61.5,77],{"k":"eject","known":false}]', '手槍丟在地上再撿回來：狀態、最大狀態、卡彈（還沒檢查）都跟著槍走', { 地上: g, 撿回來: r }); }
    // 保養中把那把槍丟到地上：保養中斷、保養組沒有用掉、地上那把狀態不變（審查員回報：原本照樣扣保養組，還替不在背包的槍憑空記一筆狀態）
    await ready(); await p.evaluate(() => { __G.setGunSt('pistol', [50, 100, 0]); __G.serviceGun('pistol'); __G.dropItem(__G.INV.items.find(x => x.id === 'pistol')); });
    await until(p, () => __G.P.healT <= 0, null, 300000);
    { const r = await p.evaluate(() => ({ 保養組: __G.INV.items.filter(x => x.id === 'gunkit').reduce((a, x) => a + x.n, 0), 背包記的狀態: __G.INV.cond.pistol ?? null, 地上: JSON.stringify(__G.gi.find(g => g.id === 'pistol')?.st) }));
      t.check(r.保養組 === 1 && r.背包記的狀態 === null && r.地上 === '[50,100,0,0]', '保養中把槍丟在地上：保養中斷、保養組沒用掉、地上那把狀態不變', r); }
    await p.evaluate(() => { const i = __G.gi.findIndex(g => g.id === 'pistol'); if (i >= 0) __G.gi.splice(i, 1); __G.INV.items.push({ id: 'pistol', n: 1 }); });
    // 畫面上的彈藥欄看得到「過熱」（不用打開背包；審查員回報原本只有背包看得到）
    await p.evaluate(() => { __G.setGunSt('pistol'); __G.equip('pistol'); __G.P.swapT = 0; __G.INV.heat.pistol = .95; });
    t.check(await until(p, () => document.getElementById('ammo').textContent.includes('過熱'), null, 60000), '槍管過熱時，畫面上的彈藥欄寫「過熱」');
    await p.evaluate(() => { __G.INV.heat.pistol = 0; }); }
  // 改裝（T-020 第二個 PR，主人選：欄位清單頁、這次只有雷射、不用工具；雷射讓腰射與移動時的瞄準線 ×0.7，合到最細不變）
  // 裝上、拆下要停下來（遊戲時間 6、3 秒），慢機器上等待上限放寬；先清敵人與地面危險，免得受傷中斷
  { const ready = () => until(p, () => __G.P.cyc <= 0 && __G.P.swapT <= 0 && __G.P.burst <= 0 && __G.P.relT <= 0 && __G.P.fixT <= 0 && __G.P.healT <= 0, null, 60000);
    const calm = () => p.evaluate(() => { for (const e of __G.Z) e.dead = true; __G.clearHazards(); Object.assign(__G.P, { bleed: 0, burnT: 0, downT: 0, grabT: 0, grabBy: null, hurtLimb: 0, dazeT: 0 }); __G.tp(13.5, 9.5); });
    const lasers = () => p.evaluate(() => __G.INV.items.filter(x => x.id === 'laser').reduce((a, x) => a + x.n, 0));
    await ready(); await calm();
    await p.evaluate(() => { const I = __G.INV; I.items.push({ id: 'laser', n: 1 }); __G.setGunSt('pistol'); __G.setGunSt('win_model70'); __G.equip('pistol'); __G.P.swapT = 0; __G.aim.t = 0; });
    const hip0 = await p.evaluate(() => __G.spread);
    // 背包點貝瑞塔：有「改裝」；打開改裝頁看得到「側面導軌：空」，點「選零件」列出雷射
    await p.evaluate(() => { __G.openBag(); const i = __G.INV.items.findIndex(x => x.id === 'pistol'); document.querySelector(`#grid button[data-i="${i}"]`).click(); });
    const acts = await p.evaluate(() => [...document.querySelectorAll('#det button[data-a]')].map(b => b.textContent));
    await p.evaluate(() => document.querySelector('#det button[data-a="mod"]')?.click());
    const pg = await p.evaluate(() => ({ 改裝頁: !document.getElementById('modp').hidden, 背包格子藏起來: document.getElementById('bb').hidden, 欄位: [...document.querySelectorAll('#modp .mrow')].map(r => r.textContent) }));
    await p.evaluate(() => document.querySelector('#modp [data-pick="side"]')?.click());
    const opt = await p.evaluate(() => [...document.querySelectorAll('#modp [data-on]')].map(b => b.textContent));
    t.check(acts.includes('改裝') && pg.改裝頁 && pg.背包格子藏起來 && pg.欄位.length === 2 && pg.欄位[0].includes('側面導軌') && pg.欄位[0].includes('空') && pg.欄位[1].includes('彈匣') && opt.length === 1 && opt[0] === '裝上雷射瞄準器（6 秒）', '背包點貝瑞塔按「改裝」：改裝頁列出「側面導軌：空」「彈匣」兩欄，選零件列出「裝上雷射瞄準器（6 秒）」', { 按鈕: acts, ...pg, 零件: opt });
    // 按「裝上」：關上背包、停下來 6 秒，裝好後雷射從背包拿走、記在槍上；腰射寬度 ×0.7，合到最細不變；瞄準時畫出雷射線
    const h = await p.evaluate(() => { document.querySelector('#modp [data-on="laser"]').click(); return [document.getElementById('bag').hidden, +__G.P.healT.toFixed(2)]; });
    await until(p, () => __G.P.healT <= 0, null, 300000);
    { const r = await p.evaluate(() => { const w = __G.WPN.pistol, a = __G.aim; a.t = 0; const hip = __G.spread; a.t = __G.ST.aimT(w); const fine = __G.spread; a.t = __G.aimLo(); const wide = __G.spread; a.t = 0; return { 改裝: JSON.stringify(__G.INV.mods.pistol), 腰射: +hip.toFixed(4), 最細: +fine.toFixed(4), 最寬: +wide.toFixed(4), 應為腰射: +(w.spread[0] * .7).toFixed(4), 應為最細: w.spread[1], 應為最寬: +((w.spread[0] + __G.AIM.move) * .7).toFixed(4) }; });
      t.check(h[0] && h[1] === 6 && r.改裝 === '{"side":"laser"}' && await lasers() === 0 && r.腰射 === r.應為腰射 && r.最細 === r.應為最細 && r.最寬 === r.應為最寬 && Math.abs(hip0 - r.應為腰射 / .7) < 1e-6, '裝上雷射：停下來 6 秒、雷射從背包拿走記在槍上；腰射寬度與移動時最寬都 ×0.7、最細不變', { 開始: h, 裝之前腰射: hip0, ...r }); }
    // 縮的速度不變（主人 2026-12-13 選，PR #27 審查發現原本裝了雷射從移動、後座回穩反而變慢）：從腰射合到最細比較快，從最寬合到最細也比沒裝快
    { const r = await p.evaluate(() => { const w = __G.WPN.pistol, sl = (w.spread[0] - w.spread[1]) / __G.ST.aimT(w), withL = { 腰射到最細: __G.aimFull(), 最寬到最細: __G.aimFull() - __G.aimLo() }; const m = __G.INV.mods.pistol; delete __G.INV.mods.pistol; const noL = { 腰射到最細: __G.aimFull(), 最寬到最細: __G.aimFull() - __G.aimLo() }; __G.INV.mods.pistol = m; return { 裝雷射: withL, 沒裝: noL, 應為: (w.spread[0] * .7 - w.spread[1]) / sl }; });
      t.check(Math.abs(r.裝雷射.腰射到最細 - r.應為) < 1e-9 && r.裝雷射.腰射到最細 < r.沒裝.腰射到最細 && r.裝雷射.最寬到最細 < r.沒裝.最寬到最細, '裝了雷射縮的速度不變：從腰射、從移動時最寬合到最細都比沒裝快', r); }
    await p.evaluate(() => { const a = __G.aim; a.on = true; a.rx = a.dx = 1; a.rz = a.dz = 0; });
    t.check(await until(p, () => __G.laserOn, null, 60000), '裝了雷射的貝瑞塔：瞄準時畫出雷射線');
    await p.evaluate(() => { __G.aim.on = false; __G.equip('win_model70'); __G.P.swapT = 0; __G.aim.on = true; });
    t.check(await gameTime(p, .3, 60000) && !(await p.evaluate(() => __G.laserOn)), '沒裝雷射的 Model 70：瞄準時沒有雷射線');
    await p.evaluate(() => { __G.aim.on = false; });
    // Model 70 照現實不能裝雷射：改裝頁沒有側面導軌；直接叫裝也裝不上
    await ready(); await p.evaluate(() => { __G.INV.items.push({ id: 'laser', n: 1 }); __G.openBag(); const i = __G.INV.items.findIndex(x => x.id === 'win_model70'); document.querySelector(`#grid button[data-i="${i}"]`).click(); document.querySelector('#det button[data-a="mod"]')?.click(); });
    { const rows = await p.evaluate(() => [...document.querySelectorAll('#modp .mrow .mn')].map(r => r.textContent)); await p.evaluate(() => { __G.closeBag(); __G.modJob('win_model70', 'side', 'laser'); });
      const r = await p.evaluate(() => [__G.P.healT, __G.INV.mods.win_model70 ?? null]);
      t.check(!rows.includes('側面導軌') && rows.includes('瞄具') && r[0] <= 0 && r[1] === null, 'Model 70 不能裝雷射：改裝頁沒有側面導軌，叫裝也不會開始', { 欄位: rows, 結果: r }); }
    // 槍丟在地上、連線傳過來：改裝跟著槍走；對不上的改裝（Model 70 的雷射）不收
    { const r = await p.evaluate(() => { const st = __G.gunSt('pistol'); __G.setGunSt('pistol', [100, 100]); const gone = __G.INV.mods.pistol ?? null; __G.setGunSt('pistol', st); __G.setGunSt('win_model70', [100, 100, 0, 0, { side: 'laser' }]); return { 狀態: JSON.stringify(st), 清掉: gone, 還原: JSON.stringify(__G.INV.mods.pistol), M70: __G.INV.mods.win_model70 ?? null }; });
      t.check(r.狀態 === '[100,100,0,0,{"side":"laser"}]' && r.清掉 === null && r.還原 === '{"side":"laser"}' && r.M70 === null, '改裝跟著槍的狀態走（丟在地上、連線）；對不上的改裝不收', r); }
    // 背包滿了（背包裡也沒有沒疊滿的雷射）：改裝頁的拆下鈕寫「背包滿了，拆不下來」、不能按（審查員回報：原本按了沒反應，訊息被背包蓋住）
    { const r = await p.evaluate(() => { const I = __G.INV, keep = I.items.filter(x => x.id === 'laser'); I.items = I.items.filter(x => x.id !== 'laser'); let n = 0; while (__G.invAdd('med', 1)) n++; __G.openBag(); const i = __G.INV.items.findIndex(x => x.id === 'pistol'); document.querySelector(`#grid button[data-i="${i}"]`).click(); document.querySelector('#det button[data-a="mod"]').click();
        const b = [...document.querySelectorAll('#modp .mrow button')].map(x => [x.textContent, x.disabled]); __G.closeBag(); __G.invTake('med', n); I.items.push(...keep); return { 按鈕: b, 塞了: n }; });
      t.check(r.塞了 > 0 && r.按鈕.some(([s, d]) => s === '背包滿了，拆不下來' && d) && !r.按鈕.some(([s]) => s.startsWith('拆下')), '背包滿了：拆下鈕寫「背包滿了，拆不下來」、不能按', r); }
    // 拆下：停下來 3 秒，雷射回到背包、腰射寬度恢復
    await ready(); await calm();
    await p.evaluate(() => { __G.equip('pistol'); __G.P.swapT = 0; __G.openBag(); const i = __G.INV.items.findIndex(x => x.id === 'pistol'); document.querySelector(`#grid button[data-i="${i}"]`).click(); document.querySelector('#det button[data-a="mod"]').click(); });
    { const n0 = await lasers(), b = await p.evaluate(() => document.querySelector('#modp [data-off="side"]')?.textContent);
      const h2 = await p.evaluate(() => { document.querySelector('#modp [data-off="side"]').click(); return +__G.P.healT.toFixed(2); }); await until(p, () => __G.P.healT <= 0, null, 300000);
      const r = await p.evaluate(() => { __G.aim.t = 0; return { 改裝: __G.INV.mods.pistol ?? null, 腰射: __G.spread }; });
      t.check(b === '拆下（3 秒）' && h2 === 3 && r.改裝 === null && await lasers() === n0 + 1 && Math.abs(r.腰射 - hip0) < 1e-9, '拆下雷射：停下來 3 秒，雷射回到背包、腰射寬度恢復', { 按鈕: b, 秒數: h2, ...r, 原本腰射: hip0 }); }
    await p.evaluate(() => { const I = __G.INV; for (let i = I.items.length - 1; i >= 0; i--) if (I.items[i].id === 'laser') I.items.splice(i, 1); __G.equip('win_model70'); __G.P.swapT = 0; }); }
  // 感知（T-021）：紅色箭頭只指前方視野角度內、沒有牆擋住的敵人；身邊 1 公尺內背後也指；隔牆的聲音才出現灰色箭頭，背後沒牆的不出現
  // 位置、朝向、檢查都在同一次 evaluate 裡做完，等兩張畫面讓遊戲畫一次箭頭就讀（慢機器上也不會中間跑掉）
  { const r = await p.evaluate(async () => {
      const P = __G.P, two = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res))), open = (x, z) => !__G.solid(x | 0, z | 0) && !__G.opaqueP(x, z);
      let spot = null, wall = null;
      for (let x = 2.5; x < 40 && !(spot && wall); x += .5) for (let z = 2.5; z < 40 && !(spot && wall); z += .5) { if (!open(x, z)) continue;
        if (!spot && open(x + 3, z) && open(x - .8, z) && open(x - 3, z) && __G.los(x, z, x + 3, z) && __G.los(x, z, x - .8, z) && __G.los(x, z, x - 3, z)) spot = [x, z];
        if (!wall) for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (open(x + dx, z + dz) && !__G.los(x, z, x + dx, z + dz)) { wall = [x, z, x + dx, z + dz]; break; } }
      if (!spot || !wall) return { 找不到位置: [spot, wall] };
      const [x, z] = spot, o = {}, e = __G.spawnEnemy('infected', x + 3, z, { state: 'idle' }); e.think = e.stag = e.cd = 1e9; e.hp = e.mhp = 9999;
      const look = async (fx, ex) => { __G.tp(x, z); P.fx = fx; P.fz = 0; e.x = ex; e.z = z; await two(); P.fx = fx; P.fz = 0; await two(); return __G.arrows.includes(e.id); };
      o.前方3公尺 = await look(1, x + 3); o.背後3公尺 = await look(-1, x + 3); o.背後08公尺 = await look(1, x - .8);
      e.mesh.removeFromParent(); e.bar.removeFromParent(); __G.Z.splice(__G.Z.indexOf(e), 1);
      const n0 = __G.cues.length; __G.tp(wall[0], wall[1]); __G.hear(wall[2], wall[3], 18); o.隔牆有灰色箭頭 = __G.cues.length === n0 + 1;
      __G.tp(x, z); P.fx = 1; P.fz = 0; const n1 = __G.cues.length; __G.hear(x - 3, z, 18); o.背後沒牆沒有灰色箭頭 = __G.cues.length === n1;
      return o; });
    t.check(r.前方3公尺 === true, '前方 3 公尺、沒有牆的敵人：腳邊有紅色箭頭', r);
    t.check(r.背後3公尺 === false, '同一隻敵人在背後 3 公尺（視野外）：沒有箭頭', r);
    t.check(r.背後08公尺 === true, '背後 0.8 公尺（身邊 1 公尺內）：有箭頭', r);
    t.check(r.隔牆有灰色箭頭 === true && r.背後沒牆沒有灰色箭頭 === true, '隔牆的聲音出現灰色箭頭，背後沒牆的聲音不出現', r); }
  // 經驗與升級（T-023）：打倒感染者 5、獵食者 10；到 100 升級、右上角「角色」變亮；角色頁加體質，最大生命跟著變
  { const r0 = await p.evaluate(() => { const X = __G.XV, P = __G.P; if (!document.getElementById('card').hidden) document.getElementById('cx').click(); __G.closeBag(); for (const e of __G.Z) e.dead = true; X.XP.xp = 0; X.XP.spent = 0; Object.assign(__G.ST.CHAR.attr, { con: 0 }); __G.applyAttrs();
      const kill = t => { const e = __G.spawnEnemy(t, P.x + 2, P.z, { state: 'idle' }); e.think = e.stag = e.cd = 1e9; __G.damage(e, 9999, 1, 0); return X.XP.xp; };
      const a = kill('infected'), b = kill('feral'); X.XP.xp = 95; const c = kill('infected');
      return { 感染者後: a, 獵食者後: b, 等級: X.level(), 點數: X.points(), 角色鈕變亮: document.getElementById('mChr').classList.contains('on'), 升級訊息: document.getElementById('msg').innerText.includes('升級了'), 經驗條: parseFloat(document.getElementById('xpb').style.width) }; });
    t.check(r0.感染者後 === 5 && r0.獵食者後 === 15, '打倒感染者拿 5、獵食者（精英）拿 10', r0);
    t.check(r0.等級 === 1 && r0.點數 === 1 && r0.角色鈕變亮 && r0.升級訊息 && r0.經驗條 === 0, '經驗到 100 升 1 級：跳出升級訊息、右上角「角色」變亮、經驗條從頭開始', r0);
    await p.evaluate(() => document.getElementById('mChr').click());
    const r1 = await p.evaluate(() => ({ 開著: !document.getElementById('chr').hidden, 暫停: __G.paused, 角色停下: __G.charOpen, 生命上限: __G.P.mhp, 加體質鈕: !document.querySelector('[data-up="con"]')?.disabled }));
    t.check(r1.開著 && r1.暫停 && r1.生命上限 === 200 && r1.加體質鈕, '按「角色」打開角色頁，角色停下；有 1 點可以加', r1);
    await p.evaluate(() => document.querySelector('[data-up="con"]').click());
    const r2 = await p.evaluate(() => ({ 體質: __G.ST.CHAR.attr.con, 生命上限: __G.P.mhp, 點數: __G.XV.points(), 加力量鈕停用: document.querySelector('[data-up="str"]').disabled, 角色鈕還亮: document.getElementById('mChr').classList.contains('on') }));
    t.check(r2.體質 === 1 && r2.生命上限 === 210 && r2.點數 === 0 && r2.加力量鈕停用 && !r2.角色鈕還亮, '加 1 點體質：最大生命 200 → 210，點數用完、按鈕停用、角色鈕不再亮', r2);
    await p.evaluate(() => document.getElementById('chrX').click());
    t.check(await p.evaluate(() => document.getElementById('chr').hidden && !__G.paused), '關閉角色頁，回到遊戲');
    // 上方列（T-028，主人 2026-12-13）：照文字版。左邊地點、中間時鐘與天氣、右邊按鈕（最右邊設定）；按鈕不能被時鐘擋到
    const tb = await p.evaluate(() => { const q = id => document.getElementById(id), r = e => e.getBoundingClientRect(), bs = [...document.querySelectorAll('#tb nav button')], br = bs.map(r), mid = r(document.querySelector('#tb .tbm')), lv = r(document.querySelector('#tb .tbl'));
      return { 地點: q('tbP').textContent, 小字: q('tbS').textContent, 時間: q('tbT').textContent, 天氣: q('tbW').textContent, 按鈕: bs.map(b => b.textContent), 反灰: bs.filter(b => b.classList.contains('soon')).map(b => b.textContent),
        設定最右: br.every(x => x.right <= br[br.length - 1].right) && br[br.length - 1].right <= innerWidth, 不重疊: mid.right <= br[0].left && lv.right <= mid.left && br.every((x, i) => !i || br[i - 1].right <= x.left), 時鐘寬: Math.round(r(q('tbSky')).width) }; });
    t.check(tb.地點 === '旅館 3 樓' && tb.小字 === '單人' && tb.時間 === '第 1 天・夜晚' && tb.天氣 === '下雨', '上方列：左邊地點「旅館 3 樓」與「單人」、中間「第 1 天・夜晚」、天氣「下雨」', tb);
    t.check(tb.按鈕.join() === '地圖,任務,備忘錄,狀態 ▾,裝備,角色,設定' && tb.反灰.join() === '地圖,任務,備忘錄' && tb.設定最右, '上方按鈕照文字版排：地圖、任務、備忘錄（還沒做，反灰）、狀態、裝備、角色、設定（最右邊）', tb);
    t.check(tb.不重疊 && tb.時鐘寬 >= 100, '上方列的地點、時鐘、按鈕互不重疊，時鐘留足空間', tb);
    await p.evaluate(() => document.querySelector('#tb [data-soon="地圖"]').click());
    t.check(await until(p, () => document.getElementById('msg').innerText.includes('地圖還沒做好')), '按反灰的「地圖」：說還沒做好');
    await p.evaluate(() => document.getElementById('tSt').click());
    const dd = await p.evaluate(() => ({ 開著: __G.ddOpen, 內容: document.getElementById('tdd').innerText, 暫停: __G.paused }));
    t.check(dd.開著 && dd.內容.includes('生命') && dd.內容.includes('體力') && dd.內容.includes('經驗') && dd.內容.includes('體質 1') && !dd.暫停, '按「狀態 ▾」往下展開：生命、體力、經驗、屬性；角色不會停下', dd);
    await p.mouse.click(300, 300);
    t.check(await until(p, () => !__G.ddOpen), '點下拉以外的地方，狀態下拉收起來');
    await p.evaluate(() => document.getElementById('tSet').click());
    const s0 = await p.evaluate(() => ({ 開著: __G.setOpen, 暫停: __G.paused, v0: __G.viewH, 手電筒: document.getElementById('mFl').textContent }));
    await p.evaluate(() => { document.getElementById('mFl').click(); document.getElementById('mRain').click(); document.getElementById('zIn').click(); });
    await until(p, () => document.getElementById('tbW').textContent === '多雲');
    const s1 = await p.evaluate(() => ({ 手電筒: document.getElementById('mFl').textContent, 手電筒亮: document.getElementById('mFl').classList.contains('on'), 天氣: document.getElementById('tbW').textContent, v1: __G.viewH, 背包打不開: (document.getElementById('bBag').click(), document.getElementById('bag').hidden) }));
    t.check(s0.開著 && s0.暫停 && s0.手電筒 === '開', '按「設定」打開設定，角色停下；手電筒顯示「開」', s0);
    t.check(s1.手電筒 === '關' && !s1.手電筒亮 && s1.天氣 === '多雲' && s1.v1 < s0.v0 && s1.背包打不開, '設定裡關手電筒、關雨（上方天氣變多雲）、拉近視野；設定開著時背包打不開', { s0, s1 });
    await p.evaluate(() => { document.getElementById('mFl').click(); document.getElementById('mRain').click(); document.getElementById('zOut').click(); document.getElementById('setX').click(); });
    t.check(await p.evaluate(() => !__G.setOpen && !__G.paused && document.getElementById('mFl').textContent === '開'), '關閉設定，回到遊戲');
    // 右下角的手電筒鈕（主人 2026-12-14：開關燈要夠即時）：按一下關、再按一下開，跟設定裡的顯示一致；排在切換和背包中間
    const fl = await p.evaluate(() => { const b = document.getElementById('bFl'), m = document.getElementById('mFl'), cx = id => { const r = document.getElementById(id).getBoundingClientRect(); return r.x + r.width / 2; }, st = () => [b.classList.contains('on'), m.textContent].join();
      const o = { 原本: st() }; b.click(); o.按一下 = st(); b.click(); o.再按一下 = st(); o.在切換和背包中間 = cx('bSwap') < cx('bFl') && cx('bFl') < cx('bBag');
      o.一樣大 = new Set([...document.querySelectorAll('#btns button')].map(x => Math.round(x.getBoundingClientRect().width))).size === 1; o.顆數 = document.querySelectorAll('#btns button').length; return o; });
    t.check(fl.原本 === 'true,開' && fl.按一下 === 'false,關' && fl.再按一下 === 'true,開' && fl.在切換和背包中間 && fl.一樣大 && fl.顆數 === 6, '右下角「手電」鈕：按一下關、再按一下開，跟設定裡一致；排在切換和背包中間；六顆圓形按鈕一樣大', fl);
    // 裝備頁（T-028，主人 2026-12-13）：照文字版是獨立的一頁，不是第二個背包；背包裡不再有裝備欄，兩頁上方互相切換
    const bagSnd = await p.evaluate(() => { __G.PLAYED.length = 0; document.getElementById('bBag').click(); const 開 = !document.getElementById('bag').hidden; document.getElementById('bagX').click(); return 開 && document.getElementById('bag').hidden ? [...__G.PLAYED] : ['背包沒有開關成功']; });
    await p.evaluate(() => document.getElementById('tEq').click());
    const eq = await p.evaluate(() => ({ 裝備頁: __G.equipOpen, 背包關著: document.getElementById('bag').hidden, 暫停: __G.paused, 欄位: [...document.querySelectorAll('#equ #eqc .erow .sl')].map(e => e.firstChild.textContent), 高: [...document.querySelectorAll('#equ #eqc .erow')].map(e => Math.round(e.getBoundingClientRect().height)), 沒寫手上: !document.getElementById('equ').innerText.includes('手上'), 改裝欄: [...document.querySelectorAll('#eqm .mr span')].map(e => e.textContent), 背包裡沒有裝備欄: !document.querySelector('#bag #eqc') }));
    t.check(eq.裝備頁 && eq.背包關著 && eq.暫停 && eq.欄位.join() === '槍,近戰' && eq.高.length === 2 && eq.高[0] === eq.高[1] && eq.沒寫手上 && eq.改裝欄.length > 0 && eq.背包裡沒有裝備欄, '按「裝備」打開裝備頁（不是背包）：左邊槍、近戰兩格一樣大、不寫「手上」，右邊這把槍的改裝欄位；背包裡不再有裝備欄', eq);
    // 點另一欄就換成手上拿那一把（主人 2026-12-13：不用「換手上的武器」鈕）
    const hd = await p.evaluate(() => { const r = k => document.querySelector(`#eqc [data-hand="${k}"]`), on = k => r(k).classList.contains('on'), o = { 沒有換武器鈕: !document.querySelector('#eqc [data-swap]'), 原本: __G.INV.hand };
      r('melee').click(); o.點近戰後 = __G.INV.hand; o.近戰標手上 = on('melee') && !on('gun'); __G.P.swapT = 0;
      r('gun').click(); o.點槍後 = __G.INV.hand; o.槍標手上 = on('gun') && !on('melee'); return o; });
    t.check(hd.沒有換武器鈕 && hd.原本 === 'gun' && hd.點近戰後 === 'melee' && hd.近戰標手上 && hd.點槍後 === 'gun' && hd.槍標手上, '裝備頁點「近戰」那一欄就換成手上拿近戰、點「槍」換回槍；沒有「換手上的武器」鈕', hd);
    await p.evaluate(() => { __G.PLAYED.length = 0; document.getElementById('equBag').click(); });
    const sw1 = await p.evaluate(() => ({ 背包: !document.getElementById('bag').hidden, 裝備頁: __G.equipOpen }));
    await p.evaluate(() => document.getElementById('bagEq').click());
    const swSnd = await p.evaluate(() => __G.PLAYED.join());
    const sw2 = await p.evaluate(() => ({ 背包: !document.getElementById('bag').hidden, 裝備頁: __G.equipOpen, 暫停: __G.paused }));
    t.check(sw1.背包 && !sw1.裝備頁 && !sw2.背包 && sw2.裝備頁 && sw2.暫停, '裝備頁的「背包」和背包的「裝備」互相切換', { sw1, sw2 });
    t.check(swSnd.split(',').includes('click') && !swSnd.includes('ui_click') && !swSnd.includes('zipper') && bagSnd.includes('click') && !bagSnd.includes('ui_click') && bagSnd.filter(k => k === 'zipper').length === 2, '介面按鈕聲是短的一聲（click），不再用文字版那個兩下的按鈕聲；背包、裝備頁互相切換不播拉鍊聲，真的打開、關上背包才各一聲拉鍊（主人 2026-12-14）', { 切換時: swSnd, 開關背包: bagSnd });
    t.check(await p.evaluate(() => !['bag', 'pick', 'chr', 'equ', 'set'].some(id => document.querySelector(`#${id} .bh`).innerText.includes('時間不會停'))), '背包、拾取、角色、裝備、設定的標題列不寫「時間不會停」（主人 2026-12-13）');
    await p.evaluate(() => { __G.PLAYED.length = 0; document.querySelector('#eqm [data-mod]').click(); });
    t.check(await p.evaluate(() => !__G.equipOpen && !document.getElementById('modp').hidden && document.getElementById('modp').innerText.includes('改裝：')), '裝備頁按「改裝」：直接到這把槍的改裝頁');
    { const snd = await p.evaluate(() => __G.PLAYED.join()); t.check(snd.split(',').includes('click') && !snd.includes('zipper'), '裝備頁按「改裝」也是切換頁面：只有按鈕聲，不播拉鍊聲', snd); }
    await p.evaluate(() => __G.closeBag());
    await p.evaluate(() => { document.getElementById('tEq').click(); document.getElementById('equX').click(); });
    t.check(await p.evaluate(() => !__G.equipOpen && !__G.paused), '關閉裝備頁，回到遊戲');
    // 背景音樂（T-028，主人 2026-12-13）：平常循環探索曲；Boss 在追你時換戰鬥曲，Boss 倒下後淡回探索曲；設定裡可以關
    await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } });   // 前面的測試留下的敵人（可能有 Boss 在追）先清掉
    await until(p, () => __G.musicState().mode === 'explore' && __G.musicState().playing.join() === 'explore', null, 60000);
    const m0 = await p.evaluate(() => __G.musicState());
    t.check(m0.on && m0.mode === 'explore' && m0.playing.join() === 'explore', '背景音樂：平常播探索曲', m0);
    const boss = await p.evaluate(() => { const P = __G.P, e = __G.spawnEnemy('owlchief', P.x + 6, P.z, { state: 'chase' }); e.think = e.stag = e.cd = 1e9; e.state = 'chase'; window.__boss = e; return e.type; });
    const toBoss = await until(p, () => __G.musicState().mode === 'boss' && __G.musicState().playing.includes('boss'), null, 30000);
    t.check(toBoss, 'Boss（梟首）在追你：換成戰鬥曲', await p.evaluate(() => __G.musicState()));
    await p.evaluate(() => { const e = window.__boss; e.dead = true; e.hp = -1; });
    const back = await until(p, () => __G.musicState().mode === 'explore' && __G.musicState().playing.join() === 'explore', null, 60000);
    t.check(back, 'Boss 倒下後淡回探索曲（戰鬥曲停掉）', await p.evaluate(() => __G.musicState()));
    // 分頁切到背景：瀏覽器不再畫畫面，音樂要靠 visibilitychange 自己停（PR #33 審查發現）；回來後接著播
    const bg = await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); return __G.musicState().playing.length; });
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    t.check(bg === 0 && await until(p, () => __G.musicState().playing.join() === 'explore', null, 20000), '分頁切到背景時音樂馬上停，回來後接著播探索曲', bg);
    await p.evaluate(() => { document.getElementById('tSet').click(); document.getElementById('mBgm').click(); });
    const off = await until(p, () => __G.musicState().playing.length === 0, null, 20000);
    await p.evaluate(() => { document.getElementById('mBgm').click(); document.getElementById('setX').click(); });
    t.check(off && await until(p, () => __G.musicState().playing.join() === 'explore', null, 20000), '設定裡關掉背景音樂就停，再打開又播探索曲', boss);
    // 火焰打倒的敵人不給經驗（主人 2026-12-13 PR #31 審查後選定：只有玩家打倒的才算殺敵）
    const fx = await p.evaluate(() => { const X = __G.XV, P = __G.P, x0 = X.XP.xp; const e = __G.spawnEnemy('infected', P.x + 3, P.z, { state: 'idle' }); e.think = e.stag = e.cd = 1e9; e.hp = 1; __G.landFire(e.x, e.z); return { 倒下: e.dead, 經驗增加: X.XP.xp - x0 }; });
    t.check(fx.倒下 && fx.經驗增加 === 0, '感染者被火燒死（不是玩家打的）：沒有經驗', fx);
    // 排除卡彈 1、保養 2：走真正的排除與保養流程
    const x1 = await p.evaluate(() => { const I = __G.INV; I.firearm = 'pistol'; I.hand = 'gun'; __G.setGunSt('pistol', [100, 100, 'misfire', 1]); __G.fixJam(); return __G.XV.XP.xp; });
    const jamOk = await until(p, x => __G.XV.XP.xp > x, x1, 60000);
    const x2 = await p.evaluate(() => { const X = __G.XV.XP.xp; __G.invAdd('gunkit', 1); __G.setGunSt('pistol', [50, 100]); __G.serviceGun('pistol'); return X; });
    const svcOk = await until(p, x => __G.XV.XP.xp > x, x2, 90000);
    const x3 = await p.evaluate(() => __G.XV.XP.xp);
    t.check(jamOk && x2 - x1 === 1, '排除卡彈：經驗 +1', { 等到: jamOk, 增加: x2 - x1 });
    t.check(svcOk && x3 - x2 === 2, '保養槍械：經驗 +2', { 等到: svcOk, 增加: x3 - x2 });
    await p.evaluate(() => { Object.assign(__G.ST.CHAR.attr, { con: 0 }); __G.XV.XP.xp = 0; __G.XV.XP.spent = 0; __G.applyAttrs(); });
  }
  // 拾取清單開著時換樓層：清單關掉，換樓層的淡出期間角色還是停著（PR #32 審查修正：原本清單一關就解除暫停）
  { await p.evaluate(() => { const I = __G.INV; if (!I.items.some(x => x.id === 'bandage')) __G.invAdd('bandage', 1); __G.dropItem(I.items.find(x => x.id === 'bandage')); });
    await until(p, () => __T.has('撿起'), null, 60000);
    await p.evaluate(() => __T.act()); const op = await until(p, () => __G.pickOpen, null, 60000);
    await p.evaluate(() => { const s = __G.stairs.find(s => s.to && s.to !== __G.floor); __G.enterFloor(s.to, s.ax, s.az, '換樓層'); });
    // 清單是下一張畫面才關（每張畫面檢查一次），在網頁裡等到清單關掉的那一張畫面就讀狀態（慢機器上 enterFloor 之後可能一張畫面都還沒跑）
    const r = await p.evaluate(() => new Promise(res => { const t0 = performance.now(), f = () => (__G.pickOpen && performance.now() - t0 < 60000) ? requestAnimationFrame(f) : res({ 換樓層中: __G.switching, 暫停: __G.paused, 清單開著: __G.pickOpen }); f(); }));
    t.check(op && r.換樓層中 && r.暫停 && !r.清單開著, '拾取清單開著時換樓層：清單關掉，換樓層期間角色還是停著', r);
    await until(p, () => !__G.switching, null, 60000); }
  // 版本號三處（開頭第一頁右下角、第二頁標題列、遊戲中左下角）：文字相同、是「v版本・Build 號・目前 commit 前 7 碼」；遊戲中的不壓到其他介面（主人 2026-12-11；2026-12-15 改格式、第二頁移到標題列）
  { const head = require('child_process').execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim(), fs = require('fs');
    // 截圖是給人看的，不是判斷對錯：加 ZC_SHOT=1 才拍（GitHub 測試機軟體繪圖，1280×720 的截圖 30 秒拍不出來，2026-12-11 因此整支測試中斷）
    const shot = async (q, name) => { if (process.env.ZC_SHOT !== '1') return; fs.mkdirSync('test-results', { recursive: true }); await q.screenshot({ path: `test-results/${name}.png`, timeout: 120000 }); };
    // 看得到：有顯示、不透明度大於 0、整個在畫面內
    const seen = (q, sel) => q.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { text: e.textContent.replace(/^版本\s*/, ''), ok: c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0 && r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }, sel);
    for (const [w, h] of [[844, 390], [1280, 720]]) {
      const tag = `${w}×${h}`, c = await t.newContext({ width: w, height: h }), q = await c.newPage(); q.on('pageerror', e => t.errs.push(e.message));
      await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 });
      const v1 = await seen(q, '#load > .ver'); await shot(q, `ver-${w}x${h}-1-gate1`);
      await q.click('#enterNoFs'); await q.waitForSelector('#gver', { timeout: 10000 });
      const g2 = await q.evaluate(() => document.getElementById('gate1').hidden && !document.getElementById('gate2').hidden), v2 = await seen(q, '#gver'), v2b = await seen(q, '#load > .ver');
      await shot(q, `ver-${w}x${h}-2-gate2`);
      await t.solo(q); await until(q, () => document.getElementById('ammo').getBoundingClientRect().width > 0, null, 10000);
      const v3 = await seen(q, '#hver'); await shot(q, `ver-${w}x${h}-3-game`);
      t.check(v1 && v1.ok && new RegExp(`^v\\d+\\.\\d+\\.\\d+・Build \\d+・${head}$`).test(v1.text), `${tag}：開頭第一頁右下角看得到版本號（v版本・Build 號・目前 commit 前 7 碼）`, [v1, head]);
      t.check(g2 && v2 && v2.ok && v2.text === v1.text, `${tag}：換到第二頁，標題列右上看得到版本號，文字相同`, [g2, v2]);
      t.check(v2b && !v2b.ok, `${tag}：第二頁右下角的版本號藏起來（不重複）`, v2b);
      t.check(v3 && v3.ok && v3.text === v1.text, `${tag}：遊戲中左下角看得到版本號，文字相同`, v3);
      const lay = await q.evaluate(() => { const v = document.getElementById('hver').getBoundingClientRect(), bad = [], got = [];
        for (const sel of ['#btns button', '#ammo', '#tl', '#hl']) for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; got.push(e.id); if (r.left < v.right && v.left < r.right && r.top < v.bottom && v.top < r.bottom) bad.push(e.id); }
        return { bad, got, sticks: [...document.querySelectorAll('.stick')].map(s => getComputedStyle(s).display), v: [v.left, v.top, v.right, v.bottom].map(Math.round) }; });
      t.check(!lay.bad.length && ['bAct', 'bSwap', 'bRel', 'bSneak', 'bBag', 'ammo', 'tl'].every(id => lay.got.includes(id)), `${tag}：遊戲中的版本號不壓到按鈕、彈藥欄、左上狀態列、左下提示`, lay);
      t.check(lay.sticks.every(d => d === 'none') && v3 && v3.ok, `${tag}：放開搖桿時版本號看得到`, lay);
      await c.close();
    } }
  // 第二頁（T-015，主人 2026-12-15：版面與流程全部照文字版，沒有的拿掉）：主頁、建立倖存者、加入房間的數字鍵盤、主頁的設定、遊玩次數
  { const c = await t.newContext(), q = await c.newPage(); q.on('pageerror', e => t.errs.push(e.message));
    const open = async () => { await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 }); };
    const views = () => q.evaluate(() => ['ghome', 'gcreate', 'gjoin', 'glob'].filter(id => !document.getElementById(id).hidden).join());
    await open();
    const home = await q.evaluate(() => ({ cats: [...document.querySelectorAll('#ghome .hcat')].map(b => [b.dataset.cat, b.disabled, b.querySelector('em')?.textContent || '']), foot: [...document.querySelectorAll('#ghome .hfoot button')].map(b => [b.firstChild.textContent, b.disabled]), runs: document.getElementById('gRuns').textContent, shard: document.getElementById('gShard').textContent,
      fit: [...document.querySelectorAll('#ghome .hcat,#ghome .hfoot button,#gAv,#gver')].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }) }));
    t.check(JSON.stringify(home.cats) === JSON.stringify([['custom', false, ''], ['story', true, '尚未開放'], ['guest', true, '尚未開放']]) && await views() === 'ghome', '第二頁主頁：倖存者能按，劇情角色、訪客停用並寫「尚未開放」', home);
    t.check(JSON.stringify(home.foot) === JSON.stringify([['頭像', false], ['開房間', false], ['加入房間', false], ['收藏與解鎖', true], ['設定', false]]), '第二頁主頁：底下一列照文字版的順序（頭像、開房間、加入房間、收藏與解鎖、設定），還沒有的停用（頭像 2026-12-16 做好了，可以按）', home.foot);
    t.check(home.fit && home.runs === '0' && home.shard === '0', '第二頁主頁：三張卡、底下一列、版本號都在畫面內；新裝置的遊玩次數與碎片是 0', home);
    await q.click('#ghome [data-g="set"]'); const setOk = await q.evaluate(() => { const x = document.getElementById('setX'), r = x.getBoundingClientRect(); return !document.getElementById('set').hidden && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x; });
    await q.click('#setX'); t.check(setOk && await q.evaluate(() => document.getElementById('set').hidden), '第二頁主頁：設定打得開、「關閉」按得到（沒有被開頭畫面蓋住），關得掉');
    // 設定裡照文字版搬過來的：音效開關、製作與授權；回到選單只有遊戲中才出現
    await q.click('#ghome [data-g="set"]');
    const s1 = await q.evaluate(() => { const r = {}; r.quit = document.getElementById('sQuit').hidden; document.getElementById('mSfx').click(); r.off = [__G.sfxState(), document.getElementById('mSfx').textContent].join(); document.getElementById('mSfx').click(); r.on = [__G.sfxState(), document.getElementById('mSfx').textContent].join();
      document.getElementById('sCred').click(); const c = document.getElementById('setC'); r.cred = !c.hidden && document.getElementById('setB').hidden && document.getElementById('setT').textContent === '製作與授權' && /Kevin MacLeod/.test(c.textContent) && /three\.js/.test(c.textContent);
      document.getElementById('setBack').click(); r.back = c.hidden && !document.getElementById('setB').hidden && document.getElementById('setT').textContent === '設定'; return r; });
    await q.click('#setX');
    t.check(s1.quit && s1.off === 'false,關' && s1.on === 'true,開' && s1.cred && s1.back, '設定（主頁打開）：音效可以開關；「製作與授權」點得進去、有要署名的作者、「← 回設定」回得來；還沒開始遊戲時沒有「回到選單」', s1);
    // 加入房間：數字鍵盤
    const jr = () => q.evaluate(() => [document.getElementById('mpCode').textContent, document.getElementById('mpGo').disabled].join());
    await q.click('#mpJoin'); const j0 = await jr();
    for (const d of '12345') await q.click(`#mpKeys [data-key="${d}"]`); const j1 = await jr();
    await q.click('#gjoin [data-key="del"]'); const j2 = await jr(), vj = await views();
    await q.click('#gback');
    t.check(vj === 'gjoin' && j0 === '____,true' && j1 === '1234,false' && j2 === '123_,true' && await views() === 'ghome', '加入房間頁：數字鍵盤輸入房號，最多四位、滿四位才能按「加入」，「刪除」退一位，「返回」回主頁', [vj, j0, j1, j2]);
    // 建立倖存者：名字、屬性配點（8 點、每項最高 5）
    await q.click('#ghome [data-cat="custom"]'); const tabs = await q.evaluate(() => [...document.querySelectorAll('#gcreate .ctabs button')].map(b => b.textContent));
    // 頭像（T-015，2026-12-16）：選一張圖片 → 主頁換成圖片、多一顆「移除」、存在裝置上；不是圖片會提示
    await q.click('#cBack');
    { const png = await q.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#2a6'; x.fillRect(0, 0, 240, 160); x.fillStyle = '#c33'; x.fillRect(90, 50, 60, 60); return c.toDataURL('image/png').split(',')[1]; });
      await q.setInputFiles('#gAvFile', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      const got = await until(q, () => !!document.querySelector('#gAv.pic img') && !!document.querySelector('#ghome [data-g="avdel"]'), null, 15000);
      const av = await q.evaluate(() => { const s = localStorage.getItem('zc-rt-avatar') || ''; return { 存了: s.startsWith('data:image/jpeg;base64,') && s.length < 9100, 在畫面內: [...document.querySelectorAll('#ghome .hfoot button,#gAv')].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }) }; });
      t.check(got && av.存了 && av.在畫面內, '頭像：選圖片後主頁換成圖片、多一顆「移除」，縮小後存在這台裝置，底下一列沒有超出畫面', av);
      await q.setInputFiles('#gAvFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
      t.check(await until(q, () => !document.getElementById('gtoast').hidden && document.getElementById('gtoast').textContent === '請選擇圖片檔。', null, 10000) && await q.evaluate(() => !!document.querySelector('#gAv.pic img')), '頭像：選到不是圖片的檔案會提示，原本的頭像還在'); }
    await q.click('#ghome [data-cat="custom"]');
    await q.fill('#cname', '測試員'); await q.click('#gcreate [data-ctab="st"]');
    const plus = k => q.evaluate(k => { const b = document.querySelector(`#gcreate [data-st="${k}"][data-d="1"]`); if (!b.disabled) b.click(); }, k);
    for (let i = 0; i < 6; i++) await plus('con'); for (let i = 0; i < 4; i++) await plus('str');
    const cr = await q.evaluate(() => ({ st: { ...__G.BD.CB.st }, foot: document.querySelector('#gcreate .cfoot').textContent, plus: [...document.querySelectorAll('#gcreate [data-d="1"]')].every(b => b.disabled), next: document.getElementById('go').textContent }));
    // 物品分頁（T-015，2026-12-16）：用點數挑開局帶的東西
    await q.click('#gcreate [data-ctab="ld"]');
    const ld = await q.evaluate(() => { const B = __G.BD, ids = Object.keys(B.LOADOUT), one = ids.find(k => B.LOADOUT[k].c === 1), two = ids.find(k => B.LOADOUT[k].c === 2 && __G.MELEE[k]); const hit = (k, d) => document.querySelector(`#gcreate [data-ld="${k}"][data-d="${d}"]`).click();
      for (let i = 0; i < 5; i++) { const b = document.querySelector(`#gcreate [data-ld="${one}"][data-d="1"]`); if (!b.disabled) b.click(); } hit(two, 1);
      return { one, two, items: { ...B.CB.items }, 滿三個不能再加: document.querySelector(`#gcreate [data-ld="${one}"][data-d="1"]`).disabled, foot: document.querySelector('#gcreate .cfoot').textContent, 剩: B.LOADOUT_PTS - B.loadUsed(B.CB), 存了: JSON.parse(localStorage.getItem('zc-rt-build')).items }; });
    t.check(ld.items[ld.one] === 3 && ld.items[ld.two] === 1 && ld.滿三個不能再加 && ld.foot.includes(`物品點數 剩 ${ld.剩}／10`) && JSON.stringify(ld.存了) === JSON.stringify(ld.items), '建立倖存者・物品：按「＋」加進清單、同一項最多 3 個、底下顯示剩餘點數，選的東西存在這台裝置', ld);
    t.check(tabs.join() === '角色,屬性,物品' && cr.st.con === 5 && cr.st.str === 3 && cr.plus && cr.foot.includes('剩 0／8') && cr.foot.includes('生命 250') && cr.next === '下一步', '建立倖存者：分頁是角色、屬性、物品（物品 2026-12-16 加的）；每項最高 5、總共 8 點，用完「＋」全部停用；底下顯示剩餘點數與生命', [tabs, cr]);
    await q.click('#go'); await until(q, () => !document.getElementById('load') && __G.gt > .1, null, 60000);
    const inGame = await q.evaluate(() => { const s = document.getElementById('set'); return { set: s.hidden && !s.classList.contains('top') && s.parentNode === document.getElementById('bag').parentNode, mhp: __G.P.mhp, con: __G.ST.CHAR.attr.con, str: __G.ST.CHAR.attr.str }; });
    { const bag = await q.evaluate(() => ({ items: Object.fromEntries(__G.INV.items.map(i => [i.id, i.n])), melee: __G.INV.melee, 頭像: document.getElementById('face').classList.contains('pic') && document.getElementById('face').src.startsWith('data:image/jpeg') }));
      t.check(bag.items[ld.one] === 3 && bag.items[ld.two] === 1 && bag.melee === ld.two && bag.items.fal === 1 && bag.頭像, '開始新的一局：背包裡有選的物品（原本的開局裝備也還在），帶的近戰武器直接拿在手上，左上角是自己的頭像', bag); }
    t.check(inGame.set && inGame.mhp === 250 && inGame.con === 5 && inGame.str === 3, '按「下一步」開始單人：配的點數生效（體質 5 → 生命 250），設定頁回到遊戲介面那一層', inGame);
    const s2 = await q.evaluate(() => { document.getElementById('tSet').click(); const b = document.getElementById('sQuit'), r = { 有: !b.hidden, 字: b.textContent, 說明: !document.getElementById('sQuitN').hidden }; document.getElementById('setX').click(); return r; });
    t.check(s2.有 && s2.字 === '回到選單' && s2.說明, '設定（遊戲中打開）：有「回到選單」，旁邊寫明這一局的進度會消失', s2);
    await open(); const again = await q.evaluate(() => ({ runs: document.getElementById('gRuns').textContent, name: __G.BD.CB.name, con: __G.BD.CB.st.con }));
    t.check(again.runs === '1' && again.name === '測試員' && again.con === 5, '重新開啟網頁：遊玩次數變成 1，名字與配點留在這台裝置', again);
    // 房間頁（測試用的同瀏覽器連線 ?net=bc，不碰正式 Firebase）：開房間、修改角色後名字同步到名單、離開回主頁、可以再開一次
    await q.goto(t.url + 'index.html?net=bc', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 });
    // 按了開房間、還在連線的時候馬上按倖存者：不能進建立倖存者（否則會變成單人在玩、房間卻開著；PR #38 審查）
    const race = await q.evaluate(() => { document.getElementById('mpHost').click(); const b = __G.mpBusy(); document.querySelector('#ghome [data-cat="custom"]').click(); document.getElementById('mpJoin').click(); return { 連線中: b, 沒進建角: document.getElementById('gcreate').hidden, 沒進加入: document.getElementById('gjoin').hidden }; });
    await q.waitForSelector('#mpBox .mpc b', { timeout: 15000 });
    const inRoom = await q.evaluate(() => { document.querySelector('#ghome [data-cat="custom"]').click(); document.getElementById('mpJoin').click(); document.getElementById('mpHost').click(); return { 在房間: __G.mpBusy() && !!__G.MP.net, 沒進建角: document.getElementById('gcreate').hidden, 沒進加入: document.getElementById('gjoin').hidden, 還在房間頁: !document.getElementById('glob').hidden }; });
    t.check(race.連線中 && race.沒進建角 && race.沒進加入 && inRoom.在房間 && inRoom.沒進建角 && inRoom.沒進加入 && inRoom.還在房間頁, '開房間連線中、以及人在房間裡的時候：按倖存者、加入房間、開房間都沒有反應', [race, inRoom]);
    const lob = await q.evaluate(() => ({ v: !document.getElementById('glob').hidden, role: document.getElementById('mpRole').textContent, code: /^\d{4}$/.test(document.querySelector('#mpBox .mpc b').textContent), rows: [...document.querySelectorAll('#mpBox .mpp b')].map(b => b.textContent), start: document.getElementById('mpStart').textContent, none: !/難度|倒數|準備/.test(document.getElementById('glob').textContent) }));
    t.check(lob.v && lob.role === '你是房主' && lob.code && lob.rows.join() === '測試員（你）' && lob.start === '開始（1 人）' && lob.none, '房間頁：四位房號、名單有自己（建立倖存者時取的名字）、房主有「開始（1 人）」，沒有難度、倒數、準備', lob);
    await q.click('#mpEdit'); const ed = await q.evaluate(() => ({ v: !document.getElementById('gcreate').hidden, room: document.querySelector('#gcreate .shard').textContent, done: document.getElementById('go').textContent }));
    await q.fill('#cname', '改名了'); const live = await until(q, () => __G.MP.net.roster.some(x => x.me && x.name === '改名了'), null, 15000);   // 還沒按「完成」名字就已經同步（房主可能先按開始）
    await q.click('#go');
    const renamed = await until(q, () => !document.getElementById('glob').hidden && [...document.querySelectorAll('#mpBox .mpp b')].some(b => b.textContent === '改名了（你）'), null, 15000);
    t.check(ed.v && /^房間 \d{4}（房主）$/.test(ed.room) && ed.done === '完成' && renamed, '房間頁「修改角色」：進建立倖存者（右上寫房號、按鈕寫「完成」），改完回房間，名單上的名字跟著變', [ed, renamed]);
    t.check(live, '房間頁「修改角色」：名字一改就同步給其他人，不用等按「完成」', live);
    await q.click('#mpLeave'); const left = await until(q, () => !document.getElementById('ghome').hidden && !__G.MP.net && !__G.MP.on && __G.MP.name === '' && !__G.mpBusy(), null, 10000);
    await q.click('#mpHost'); const again2 = await q.waitForSelector('#glob:not([hidden]) #mpStart', { timeout: 15000 }).then(() => true, () => false);
    t.check(left && again2, '房間頁「離開」：回到主頁、連線收掉；可以再開一次房間', [left, again2]);
    // 連線一直沒有回應（資料庫連不上）：連線中主頁先鎖住、提示一直留著、設定還能按；時間到就解除、顯示連不上，單人照樣能玩（PR #38 第二次審查）
    await q.click('#mpLeave'); await until(q, () => !document.getElementById('ghome').hidden && !__G.mpBusy(), null, 10000);
    const hang = await q.evaluate(() => new Promise(res => { const T = __G.mpTest, o = T.open; T.open = () => new Promise(() => { }); T.tmo = 1500; document.getElementById('mpHost').click();
      const tip = document.getElementById('gtoast'), set = document.querySelector('#ghome [data-g="set"]'), r = { 連線中: __G.mpBusy(), 鎖住: document.getElementById('ghome').classList.contains('wait'), 提示: tip.textContent, 設定能按: getComputedStyle(set).pointerEvents !== 'none' };
      setTimeout(() => { r.一秒後提示還在 = !tip.hidden; }, 1000);
      const t0 = performance.now(), f = () => (!__G.mpBusy() || performance.now() - t0 > 20000) ? (T.open = o, T.tmo = 15000, res(Object.assign(r, { 解除了: !__G.mpBusy(), 不鎖了: !document.getElementById('ghome').classList.contains('wait'), 後來的提示: tip.hidden ? '' : tip.textContent, 沒有連線: !__G.MP.net }))) : setTimeout(f, 50); f(); }));
    await q.click('#ghome [data-cat="custom"]'); const canSolo = await q.evaluate(() => !document.getElementById('gcreate').hidden);
    t.check(hang.連線中 && hang.鎖住 && hang.提示 === '開房間中……' && hang.一秒後提示還在 && hang.設定能按 && hang.解除了 && hang.不鎖了 && hang.沒有連線 && /連不上/.test(hang.後來的提示) && canSolo, '連線一直沒回應：連線中提示留著、設定還能按；時間到解除鎖定並顯示連不上，之後可以進建立倖存者玩單人', [hang, canSolo]);
    await c.close(); }
  // 瀏覽器擋住儲存功能（localStorage 一讀就出錯）：第二頁照樣出來、沒有程式錯誤，遊玩次數顯示 0（PR #38 審查）
  { const c = await t.newContext(), q = await c.newPage(), errs = []; q.on('pageerror', e => errs.push(e.message));
    await q.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('denied'); }; Storage.prototype.setItem = () => { throw new Error('denied'); }; });
    await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 });
    const r = await q.evaluate(() => ({ runs: document.getElementById('gRuns').textContent, home: !document.getElementById('ghome').hidden }));
    t.check(!errs.length && r.home && r.runs === '0', '儲存功能被擋住時：第二頁照樣出來、沒有程式錯誤，遊玩次數顯示 0', [errs, r]);
    await c.close(); }
});
