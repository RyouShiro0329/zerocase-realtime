// 旅館第一次造訪的流程（2026-12-11 新旅館）：鐵撬的巨響引出 310 的感染者、調查可以再看一次、逃生梯回不來、
// 204 的子彈、健身房的貝瑞塔剩 7 發、主樓梯下 1 樓、讀卡鐵門看得到、西側門走到街區
const { run, until, gameTime } = require('../helpers/game.cjs');
run('旅館第一次造訪的流程', async t => {
  const p = await t.page(); await p.click('#go'); await until(p, () => !document.getElementById('load') && __G.gt > .3, null, 60000);
  // 目前開局背包是滿的（HANDOFF D-011）；這裡清成空手，才測得到「在旅館裡找武器」
  await p.evaluate(() => { const I = __G.INV; I.items.length = 0; I.firearm = null; I.melee = 'fists'; I.hand = 'melee'; for (const k in I.mags) I.mags[k] = 0; __G.P.hp = __G.P.mhp = 99999; });
  const act = async (name, verb = '搜索') => {
    const ok = await p.evaluate(n => { const s = __G.spots.find(s => s.name === n); if (!s) return false; const x = s.x + .5, z = s.y + .5; for (const [dx, dz] of [[.7, 0], [-.7, 0], [0, .7], [0, -.7]]) if (!__G.solid(Math.floor(x + dx), Math.floor(z + dz))) { __G.tp(x + dx, z + dz); return true; } return false; }, name);
    if (!ok) return '找不到位置';
    // 等互動鈕的目標真的是這個調查點才按（慢的機器上按鈕可能還停在上一個目標；2026-12-11 GitHub 上因此按錯）
    const want = verb + '：' + name, label = () => p.evaluate(() => document.getElementById('bAct').dataset.l || '');
    if (!await until(p, w => document.getElementById('bAct').dataset.l === w, want, 8000)) return `按錯目標：要按「${want}」，按鈕實際是「${await label()}」`;
    await p.evaluate(() => document.getElementById('bAct').click());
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
  // 逃生梯：下去回不來
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.tp(2.2, 8.7); });
  await until(p, () => document.getElementById('bAct').textContent.includes('2 樓'), null, 8000);
  await p.evaluate(() => document.getElementById('bAct').click());
  await until(p, () => __G.floor === 'hotel_2f' && !__G.switching, null, 60000);
  const lg = await p.evaluate(() => document.body.innerText);
  t.check(/沒有門把/.test(lg), '下到 2 樓，畫面提示門回不去', lg.slice(-200));
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } });
  const t3 = await act('204 衣櫃'); t.check(/你找到.*×12/.test(t3), '204 拿到 12 發 9mm', t3);
  const t4 = await act('握著槍的男人'); t.check(/貝瑞塔/.test(t4), '健身房拿到貝瑞塔', t4);
  t.check(await p.evaluate(() => __G.INV.mags.pistol) === 7, '彈匣剩 7 發', await p.evaluate(() => __G.INV.mags.pistol));
  await p.evaluate(() => __G.tp(27.2, 8.7)); await until(p, () => document.getElementById('bAct').textContent.includes('1 樓'), null, 8000);
  await p.evaluate(() => document.getElementById('bAct').click());
  await until(p, () => __G.floor === 'hotel_1f' && !__G.switching, null, 60000); await p.evaluate(() => { const c = document.getElementById('card'); if (!c.hidden) document.getElementById('cx').click(); });
  t.check(await p.evaluate(() => __G.floor) === 'hotel_1f', '主樓梯下到 1 樓');
  t.check(await p.evaluate(() => __G.Z.filter(e => !e.dead).length) === 7, '1 樓有 7 隻感染者');
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.tp(13.5, 9.5); });
  // 讀卡鐵門
  await p.evaluate(() => __G.tp(14.5, 7.6)); await until(p, () => document.getElementById('bAct').textContent.includes('查看'), null, 8000);
  t.check((await p.textContent('#bAct')).includes('查看'), '讀卡鐵門可以查看', await p.textContent('#bAct'));
  // 出口
  await p.evaluate(() => __G.tp(1.6, 22.5)); await until(p, () => __G.floor === 'district_street' || !document.getElementById('card').hidden, null, 30000);
  t.check(await p.evaluate(() => __G.floor) === 'district_street', '走出西側門就到街區', await p.evaluate(() => __G.floor));
});
