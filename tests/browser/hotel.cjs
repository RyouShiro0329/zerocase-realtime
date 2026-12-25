// 旅館第一次造訪的流程（2026-12-11 新旅館）：鐵撬的巨響引出 310 的感染者、調查可以再看一次、逃生梯可以來回走（T-030）、
// 204 的子彈、健身房的貝瑞塔剩 7 發、2 樓的門打不打得破、主樓梯下 1 樓、讀卡鐵門看得到、西側門走到街區、從街區走回旅館（T-030）
const { run, until, gameTime } = require('../helpers/game.cjs');
run('旅館第一次造訪的流程', async t => {
  const p = await t.page(); await p.click('#ghome [data-cat="custom"]'); await p.click('#go'); await until(p, () => !document.getElementById('load') && __G.gt > .3, null, 60000);
  // 目前開局背包是滿的（HANDOFF D-011）；這裡清成空手，才測得到「在旅館裡找武器」
  await p.evaluate(() => { const I = __G.INV; I.items.length = 0; I.firearm = null; I.melee = 'fists'; I.hand = 'melee'; for (const k in I.mags) I.mags[k] = 0; __G.P.hp = __G.P.mhp = 99999; });
  // 家具照模型實際的範圍擋（這批新做的）：找一件旁邊站得住的家具，從旁邊往它正中間走，會被擋在外面
  { const r = await p.evaluate(() => { const G = __G, P = G.P, x0 = P.x, z0 = P.z, seen = new Set(); let tried = 0;
      for (const L of G.FRN) for (const q of L || []) { if (seen.has(q) || q[2] - q[0] < .4 || q[3] - q[1] < .4) continue; seen.add(q); const cz = (q[1] + q[3]) / 2, sx = q[0] - .5;
        if (!G.roomy(sx, cz, .3)) continue; tried++; G.tp(sx, cz); G.moveUnit(P, (q[0] + q[2]) / 2 - sx, 0); const inside = P.x > q[0] && P.x < q[2] && P.z > q[1] && P.z < q[3], out = { 家具: q.map(v => +v.toFixed(2)), 停在: [+P.x.toFixed(2), +P.z.toFixed(2)], 進到裡面: inside };
        G.tp(x0, z0); return out; }
      return { 找不到: tried }; });
    t.check(r.家具 && !r.進到裡面, '走向家具會被擋在外面，不會穿進去', r); }
  // 旅館停電（這批新做的）：室內不再有窗邊的月光
  t.check(await p.evaluate(() => !__G.lights.some(L => L.k === 'moon')), '旅館停電：3 樓沒有窗邊的月光', await p.evaluate(() => [...new Set(__G.lights.map(L => L.k))]));
  // 搜索點的亮光（這批新做的）：站到看得到的地方會閃，搜過以後不再閃
  { const i = await p.evaluate(() => __G.spots.findIndex(s => !s.done && s.m && s.vx != null)), x0 = await p.evaluate(() => [__G.P.x, __G.P.z]);
    await p.evaluate(i => { const s = __G.spots[i]; __G.tp(s.vx, s.vz); }, i);
    const flash = await until(p, i => __G.spots[i].m.visible, i, 15000);
    await p.evaluate(i => __G.spotDone(__G.floor, i), i);
    const off = await p.evaluate(i => new Promise(r => { let on = false, n = 0; const f = () => { on ||= __G.spots[i].m.visible; if (++n < 300) requestAnimationFrame(f); else r(!on); }; f(); }), i);
    await p.evaluate(([i, x, z]) => { __G.spots[i].done = false; __G.tp(x, z); }, [i, ...x0]);   // 還原：後面的流程還要搜這個點
    t.check(i >= 0 && flash && off, '搜索點：站到看得到的地方會閃一下亮光，搜過以後不再閃', { 第幾個: i, 有閃: flash, 搜過後不閃: off }); }
  const act = async (name, verb = '搜索') => {
    const ok = await p.evaluate(n => { const s = __G.spots.find(s => s.name === n); if (!s) return false; const x = s.x + .5, z = s.y + .5; for (const [dx, dz] of [[.7, 0], [-.7, 0], [0, .7], [0, -.7]]) if (!__G.solid(Math.floor(x + dx), Math.floor(z + dz))) { __G.tp(x + dx, z + dz); return true; } return false; }, name);
    if (!ok) return '找不到位置';
    // 等互動鈕的目標真的是這個調查點才按（慢的機器上按鈕可能還停在上一個目標；2026-12-11 GitHub 上因此按錯）
    const want = verb + '：' + name, label = () => p.evaluate(() => __T.txt());
    if (!await until(p, w => __T.is(w), want, 8000)) return `按錯目標：要按「${want}」，按鈕實際是「${await label()}」`;
    await p.evaluate(() => __T.act());
    if (!await until(p, () => !document.getElementById('card').hidden, null, 30000)) return `卡片沒出現：要按「${want}」，按鈕實際是「${await label()}」`;
    const title = await p.textContent('#ch'), txt = await p.textContent('#cb'); await p.click('#cx');
    return title === name ? txt : `卡片不是這個目標：要「${name}」，實際是「${title}」：${txt}`;
  };
  const e310 = await p.evaluate(() => { const e = __G.Z.find(e => Math.abs(e.x - 21.5) < 1 && Math.abs(e.z - 17.5) < 1); return e ? e.state : null; });
  t.check(e310 === 'idle', '310 裡的感染者一開始是靜止的', e310);
  const t1 = await act('電梯門'); t.check(/鐵撬/.test(t1) && /你找到/.test(t1), '電梯門拿到鐵撬', t1);
  t.check(await p.evaluate(() => __G.INV.melee) === 'crowbar', '鐵撬直接拿在手上');
  await gameTime(p, .3);
  const st = await p.evaluate(() => __G.Z.map(e => [Math.round(e.x), Math.round(e.z), e.state]));
  t.check(st.some(([x, z, s]) => x > 19 && x < 25 && s !== 'idle'), '巨響驚動 310 的感染者', st);
  t.check(st.filter(([x, z, s]) => x < 15 && s === 'idle').length === 2, '走廊啃屍體的兩隻沒被驚動', st);
  // 感染者會自己把 310 的房門撞破出來
  const broke = await until(p, () => { const d = __G.doors.find(d => d.x === 21 && d.y === 15); return !!d && (d.broken || d.open); }, null, 180000);
  t.check(broke, '310 的感染者把房門撞破');
  const t2 = await act('電梯門', '再看一次'); t.check(/鐵撬卡在門縫/.test(t2) && !/你找到/.test(t2), '電梯門可以再看一次，不會再拿到東西', t2);
  // 逃生梯：下去 2 樓
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.tp(2.2, 8.7); });
  await until(p, () => __T.inc('2 樓'), null, 8000);
  await p.evaluate(() => __T.act());
  await until(p, () => __G.floor === 'hotel_2f' && !__G.switching, null, 60000);
  // T-030（主人 2026-12-14）：從哪座樓梯下去，就能從那座走回來
  const goStairs = async (x, z, word, floor) => { await p.evaluate(([x, z]) => __G.tp(x, z), [x, z]); const ok = await until(p, w => __T.inc(w) && !__G.switching, word, 20000);
    if (ok) await p.evaluate(() => __T.act()); await until(p, f => __G.floor === f && !__G.switching, floor, 60000); return p.evaluate(() => __G.floor); };
  const lg = await p.evaluate(() => document.body.innerText);
  const back3 = await goStairs(2.2, 8.7, '往上：3 樓', 'hotel_3f');
  const back3ok = back3 === 'hotel_3f' && await p.evaluate(() => { __G.tp(2.2, 8.7); return true; }) && await until(p, () => __T.inc('往下：2 樓'), null, 20000);
  t.check(!/沒有門把/.test(lg) && back3ok, '西側逃生梯下到 2 樓後可以走回 3 樓，回到 3 樓還能再下去（不再提示門回不去）', { back3, 文字: lg.slice(-120) });
  await goStairs(2.2, 8.7, '往下：2 樓', 'hotel_2f');
  // 等互動鈕出現「查看樓梯」要確認有等到（PR #47 在 GitHub 上連兩次在這裡失敗，原本沒檢查、上限 20 秒）；沒等到就記失敗並印出判讀資料
  const look = () => p.evaluate(() => ({ 樓層: __G.floor, 換樓層中: __G.switching, 暫停: __G.paused, 位置: [+__G.P.x.toFixed(2), +__G.P.z.toFixed(2)], 按鈕文字: document.getElementById('bAct').textContent, 按鈕停用: document.getElementById('bAct').disabled, 身邊可以互動: __G.actList, 卡片: document.getElementById('card').hidden ? '' : document.getElementById('ch').textContent }));
  await p.evaluate(() => __G.tp(4.0, 8.7)); const seeOk = await until(p, () => __T.inc('查看樓梯'), null, 60000);
  t.check(seeOk, '2 樓逃生梯旁邊，互動鈕出現「查看樓梯」', seeOk ? undefined : await look());
  if (seeOk) await p.evaluate(() => __T.act());
  const redOk = await until(p, () => /鮮紅色/.test(document.body.innerText) && __G.floor === 'hotel_2f', null, 60000);
  t.check(redOk, '2 樓逃生梯往下照樣被菌絲堵住（只能查看）', redOk ? undefined : await look());
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } });
  const t3 = await act('204 衣櫃'); t.check(/你找到.*×12/.test(t3), '204 拿到 12 發 9mm', t3);
  const t4 = await act('握著槍的男人'); t.check(/貝瑞塔/.test(t4), '健身房拿到貝瑞塔', t4);
  t.check(await p.evaluate(() => __G.INV.mags.pistol) === 7, '彈匣剩 7 發', await p.evaluate(() => __G.INV.mags.pistol));
  // 2 樓的門（這批新做的，docs/DESIGN.md「打不打得破，看門就知道」）：感染者不去撞又鎖著又打不破的門（201 頂住了），一般木門照樣撞；
  // 鐵門打不破、201 頂住的門打了只會裂開、一般木門打得破
  { const r = await p.evaluate(() => { const G = __G, D = G.doors, by = n => D.find(d => d.o.name === n), iron = by('員工專用'), jam = by('201 房門'), wood = by('203 房門');
      if (!iron || !jam || !wood) return { 找不到: { 員工專用: !!iron, 201: !!jam, 203: !!wood } };
      const ahead = d => { const e = { x: d.x + .5, z: d.y + 1.1, path: [[d.x + .5, d.y - 1]] }; return G.doorAhead(e) === d; };   // 站在門外（南邊）要走進房間（北邊）
      const out = { 感染者去撞_201: ahead(jam), 感染者去撞_203: ahead(wood) };
      for (const d of [iron, jam, wood]) G.hitThing('d', D.indexOf(d), 9999);
      Object.assign(out, { 鐵門破了: iron.broken || iron.open, 房間201破了: jam.broken || jam.open, 房間201裂開: !!jam.cracked, 房間203破了: !!wood.broken });
      return out; });
    t.check(r.感染者去撞_201 === false && r.感染者去撞_203 === true, '2 樓：感染者不去撞又鎖著又打不破的 201，一般木門（203）照樣會去撞', r);
    t.check(r.鐵門破了 === false && r.房間201破了 === false && r.房間201裂開 === true && r.房間203破了 === true, '2 樓：鐵門（員工專用）打不破、201 頂住的門打了只裂開不會破、一般木門（203）打得破', r); }
  await p.evaluate(() => __G.tp(27.2, 8.7)); await until(p, () => __T.inc('1 樓'), null, 8000);
  await p.evaluate(() => __T.act());
  await until(p, () => __G.floor === 'hotel_1f' && !__G.switching, null, 60000); await p.evaluate(() => { const c = document.getElementById('card'); if (!c.hidden) document.getElementById('cx').click(); });
  t.check(await p.evaluate(() => __G.floor) === 'hotel_1f', '主樓梯下到 1 樓');
  t.check(await p.evaluate(() => __G.Z.filter(e => !e.dead).length) === 7, '1 樓有 7 隻感染者');
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.tp(13.5, 9.5); });
  // 旋轉門（1 樓新家具）：門前有推車和行李擋著、走不到門邊，站在門前就要按得到
  await p.evaluate(() => __G.tp(13.5, 26.4));
  t.check(await until(p, () => __T.inc('旋轉門'), null, 8000), '1 樓：旋轉門前有東西擋著，站在門前也按得到「查看」', await p.evaluate(() => __T.txt()));
  // 讀卡鐵門
  await p.evaluate(() => __G.tp(14.5, 7.4)); await until(p, () => __T.inc('查看'), null, 8000);
  t.check((await p.evaluate(() => __T.txt())).includes('查看'), '讀卡鐵門可以查看', await p.evaluate(() => __T.txt()));
  // 查看鎖著的門：播鎖門聲（主人 2026-12-15 提供的音檔 D_GACHA.WAV），並出現門鎖著的訊息
  { const r = await p.evaluate(() => new Promise(res => { __G.PLAYED.length = 0; __T.act('查看'); const t0 = performance.now(), f = () => (__G.PLAYED.includes('door_locked') && __G.hasSnd('door_locked') || performance.now() - t0 > 8000) ? res({ 播了: __G.PLAYED.join(), 訊息: document.getElementById('msg').textContent, 有這段聲音: __G.hasSnd('door_locked') }) : requestAnimationFrame(f); f(); }));
    t.check(r.播了.split(',').includes('door_locked') && !r.播了.split(',').includes('click') && r.訊息.length > 0 && r.有這段聲音, '查看鎖著的門：播鎖門聲（不是一般的按鍵聲），音檔有載入，並顯示門鎖著的訊息', r); }
  // 音效有好幾個版本的（這批新做的）：輪流播、不連續重複同一個；亂數固定時也不會卡住（98c2ed2 修過的漏洞）
  { const loaded = await until(p, () => __G.hasSnd('wood_hit'), null, 30000); await new Promise(r => setTimeout(r, 1500));   // 等四個版本都載入
    const r = await p.evaluate(() => { const R = Math.random, B = []; Math.random = () => 0; try { for (let k = 0; k < 6; k++) B.push(__G.play('wood_hit', .01)?.s.buffer || null); } finally { Math.random = R; }
      return { 每次都有播: B.every(Boolean), 連續重複: B.some((b, i) => i && b === B[i - 1]), 不同版本: new Set(B).size }; });
    t.check(loaded && r.每次都有播 && !r.連續重複 && r.不同版本 >= 2, '有好幾個版本的音效（打木門）：亂數固定時也照樣播、不連續重複同一個版本', { 載入: loaded, ...r }); }
  // 出口
  await p.evaluate(() => __G.tp(1.6, 22.5)); await until(p, () => __G.floor === 'district_street' || !document.getElementById('card').hidden, null, 30000);
  t.check(await p.evaluate(() => __G.floor) === 'district_street', '走出西側門就到街區', await p.evaluate(() => __G.floor));
  // T-030：出去後還能回旅館，回來不會馬上又被送出去
  await until(p, () => !__G.switching, null, 30000);
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.tp(8.5, 29.4); });
  const canBack = await until(p, () => __T.inc('進去：旅館'), null, 20000);
  if (canBack) await p.evaluate(() => __T.act());
  await until(p, () => __G.floor === 'hotel_1f' && !__G.switching, null, 60000);
  await gameTime(p, 1.5);
  const bk = await p.evaluate(() => ({ 樓層: __G.floor, 換樓層中: __G.switching, 文字: /回到旅館的大廳/.test(document.body.innerText) }));
  t.check(canBack && bk.樓層 === 'hotel_1f' && !bk.換樓層中 && bk.文字, '街區的旅館門口可以走回旅館 1 樓，進門後不會馬上又被送到街上', { canBack, ...bk });
  await p.evaluate(() => __G.tp(1.6, 22.5));
  t.check(await until(p, () => __G.floor === 'district_street' && !__G.switching, null, 60000), '回到旅館後，走到西側門還是出得去');
});
