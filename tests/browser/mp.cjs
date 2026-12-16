// 兩人連線（BroadcastChannel 開房，不連正式 Firebase）。參數 relay：強制走轉送。
const { run, sum, besideSpot, nearestSpot, until, untilDo, settle, gameTime, pickUp } = require('../helpers/game.cjs');
const relay = process.argv[2] === 'relay', Q = 'net=bc&norender=1' + (relay ? '&p2p=0' : '');   // norender：只測邏輯與連線，不畫 3D（測試機上兩頁同時軟體算圖會把 CPU 吃光）
// K-005：互動有時按了沒反應，原因待查。下面三個只用來在失敗時多印資訊，不影響檢查
// 隊友現在會不會擋住互動的狀態（在頁面裡執行）
const nowState = () => { const P = __G.P, q = __G.srch, r2 = v => Math.round((v || 0) * 100) / 100;
  return { 暫停: __G.paused, 卡片開著: !document.getElementById('card').hidden, 背包開著: !document.getElementById('bag').hidden, 換樓層中: __G.switching, 搜索中: q ? q.k + ' ' + r2(q.t) + '/' + q.dur : null,
    被抓住: r2(P.grabT), 抓住的是: P.grabBy ? P.grabBy.type || P.grabBy.id || true : null, 倒地: r2(P.downT), 死亡: !!P.dead, 補血中: r2(P.healT), 被纏住: r2(P.rootT), 暈眩: r2(P.dazeT), 換武器中: r2(P.swapT), 血量: Math.round(P.hp),
    按著的方向鍵: Object.keys(__G.keys).filter(k => __G.keys[k]), 左搖桿: __G.stick.L ? [r2(__G.stick.L.x), r2(__G.stick.L.y)] : null, 活著的敵人: __G.Z.filter(e => !e.dead).length, 最後訊息: document.getElementById('msg').innerText.slice(-160) }; };
// 記下按下那一刻的狀態，然後按互動鈕（同一次執行，中間不會隔一張畫面）。door：要開關的門是第幾扇（記離門多遠；離開著的門中心不到 0.45 格時遊戲不讓關）
const pressState = eval(`(door => { const nowState = ${nowState}; const b = document.getElementById('bAct'), P = __G.P, r2 = v => Math.round(v * 100) / 100, d = door == null ? null : __G.doors[door];
  const st = Object.assign({ 按鈕文字: b.textContent, 按鈕對準的目標: b.dataset.l || '', 按鈕停用: b.disabled, 附近地上物品: __G.gi.map(g => [g.id, r2(Math.hypot(g.x - P.x, g.z - P.z))]).sort((a, b) => a[1] - b[1]).slice(0, 4) }, d ? { 離門中心: r2(Math.hypot(P.x - d.x - .5, P.z - d.y - .5)) } : {}, nowState());
  __T.act(); return st; })`);
// 執行一段等待，回傳有沒有等到、等了幾秒
const timed = async f => { const t0 = Date.now(), ok = await f(); return { 等到: !!ok, 秒: Math.round((Date.now() - t0) / 100) / 10 }; };
run('兩人連線' + (relay ? '（轉送）' : '（直連）'), async t => {
  const ctx = await t.newContext(); const h = await t.page(Q, null, ctx), c = await t.page(Q, null, ctx);
  // 頭像（T-015，2026-12-16）：兩邊各選一張不同顏色的，進房間後互相看得到、而且沒有配錯人（隊友送房主、房主回隊友），連線照常
  const avSrc = {};
  for (const [q, who, col] of [[h, '房主', '#36a'], [c, '隊友', '#a63']]) {
    const png = Buffer.from(await q.evaluate(col => { const k = document.createElement('canvas'); k.width = k.height = 120; const x = k.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 120, 120); return k.toDataURL('image/png').split(',')[1]; }, col), 'base64');
    await q.evaluate(() => document.querySelector('#gAv img')?.remove()); await q.setInputFiles('#gAvFile', { name: 'a.png', mimeType: 'image/png', buffer: png }); await until(q, () => !!document.querySelector('#gAv.pic img'), null, 15000);
    avSrc[who] = await q.evaluate(() => document.querySelector('#gAv img').src); }
  await t.room([h, c]);
  { const want = [avSrc.房主, avSrc.隊友];   // 名單第一列是房主、第二列是隊友
    const pics = q => until(q, w => { const r = [...document.querySelectorAll('#mpBox .prow')]; return r.length === 2 && r.every((x, i) => x.querySelector('.av.pic img')?.src === w[i]); }, want, 20000);
    const a = await pics(h), b = await pics(c);
    t.check(avSrc.房主 !== avSrc.隊友 && a && b, '房間名單：房主看得到隊友的頭像，隊友也看得到房主的，各自配對正確', { 兩張不同: avSrc.房主 !== avSrc.隊友, 房主這邊: a, 隊友這邊: b, 房主名單: await h.evaluate(() => document.getElementById('mpBox').innerText.slice(0, 120)) }); }
  await until(h, r => [...__G.MP.net.links.values()].some(l => r ? l.relay : l.direct), relay, 30000);
  const link = await h.evaluate(() => [...__G.MP.net.links.values()].map(l => l.direct ? 'direct' : l.relay ? 'relay' : '?'));
  t.check(link.length === 1 && link[0] === (relay ? 'relay' : 'direct'), relay ? '走轉送' : '點對點直連成功', link);
  t.check((await c.textContent('#mpRole')).includes('等待房主開始'), '隊友在大廳等房主');
  await h.click('#mpStart'); await until(c, () => __G.MP.started && !__G.switching, null, 20000); await until(h, () => __G.MP.started && !__G.switching, null, 20000);
  t.check(await c.evaluate(() => __G.MP.started) && await c.evaluate(() => __G.floor) === await h.evaluate(() => __G.floor), '房主開始後隊友進到同一層');
  console.log(`  （等畫面穩定：${(await settle([h, c])).map(v => (v / 1000).toFixed(1) + ' 秒').join('、')}）`);
  for (const p of [h, c]) await p.evaluate(() => { __G.P.hp = __G.P.mhp = 5000; for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.INV.rows = 8; __G.giveTestKit(); });
  // 手電筒開關同步給對方（T-021：隊友手電筒照到的敵人也算在亮處，紅色箭頭的範圍不減半）
  { const fl = p => p.evaluate(() => [...__G.MP.R.values()].map(R => !!R.fl));
    const on0 = await until(c, () => [...__G.MP.R.values()].some(R => R.fl), null, 20000) && await until(h, () => [...__G.MP.R.values()].some(R => R.fl), null, 20000);
    await h.evaluate(() => document.getElementById('mFl').click());
    const off = await until(c, () => [...__G.MP.R.values()].every(R => !R.fl), null, 20000);
    await h.evaluate(() => document.getElementById('mFl').click());
    const on1 = await until(c, () => [...__G.MP.R.values()].some(R => R.fl), null, 20000);
    t.check(on0 && off && on1, '手電筒開關同步給對方：開著、房主關掉、再打開，隊友那邊都跟著變', { 隊友看房主: await fl(c), 房主看隊友: await fl(h) }); }
  // 時間以房主為準、「是不是在跑」同步給對方（T-024）
  { await h.evaluate(() => { __G.FT.NOW.s += 7200; });
    const synced = await until(c, () => __G.FT.clockOf().hour >= 21.9 && __G.FT.clockOf().hour < 23, null, 20000);
    t.check(synced, '時間以房主為準：房主的時間往後 2 小時，隊友那邊跟著對時', [await h.evaluate(() => __G.FT.NOW.s), await c.evaluate(() => __G.FT.NOW.s)]);
    await h.evaluate(() => { __G.FT.NOW.s -= 7200; }); await until(c, () => __G.FT.clockOf().hour < 21, null, 20000);
    // 隊友暈眩時跑步（速度 0.875，光看速度會以為在走路）：房主那邊收到的是「在跑」
    const p0 = await c.evaluate(() => { const P = __G.P, r = [P.x, P.z]; P.dazeT = 600; P.st = 100; __G.keys.ShiftLeft = true; __G.keys.KeyD = true; return r; });
    const seen = await until(h, () => { const R = [...__G.MP.R.values()][0]; return !!R && R.run === true && R.moveSpeed < 1.3; }, null, 20000);
    const sent = await c.evaluate(() => [__G.P.run, __G.P.moveSpeed]);
    await c.evaluate(p0 => { const P = __G.P; __G.keys.ShiftLeft = false; __G.keys.KeyD = false; P.dazeT = 0; P.st = 100; P.winded = false; __G.tp(p0[0], p0[1]); }, p0);
    const stop = await until(h, () => { const R = [...__G.MP.R.values()][0]; return !!R && R.run === false && R.moveSpeed < .05; }, null, 20000);
    t.check(seen && stop, '「是不是在跑」同步給對方：隊友暈眩中跑步（速度不到 1.3），房主那邊看到的是在跑；放開就不是', { 隊友自己: sent, 房主看隊友: await h.evaluate(() => { const R = [...__G.MP.R.values()][0]; return R && [R.run, R.moveSpeed]; }) }); }

  // 敵人由房主計算，會去打隊友
  const cp = await c.evaluate(() => [__G.P.x, __G.P.z]);
  await h.evaluate(([x, z]) => {
    // 房主先走遠，敵人才會選隊友當目標
    for (let k = 0; k < 4000; k++) { const X = 1.5 + Math.random() * 40, Z = 1.5 + Math.random() * 40; if (Math.hypot(X - x, Z - z) > 10 && !__G.solid(Math.floor(X), Math.floor(Z)) && !__G.opaqueP(X, Z)) { __G.tp(X, Z); break; } }
    let ex = x + 1, ez = z;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!__G.solid(Math.floor(x + dx), Math.floor(z + dz)) && !__G.opaqueP(x + dx, z + dz) && __G.los(x, z, x + dx, z + dz)) { ex = x + dx; ez = z + dz; break; }
    // 生在隊友旁邊、面向隊友（背對的話看不到人，不會出手）
    const e = __G.spawnEnemy('infected', ex, ez); e.hp = e.mhp = 9999; e.state = 'chase'; e.alert = 1; e.fx = (x - ex); e.fz = (z - ez); e.tgt = [x, z]; window.__te = e;
  }, cp);
  const tid = await h.evaluate(() => __te.id);
  { const ok = await until(c, id => __G.Z.some(e => e.id === id), tid, 8000); t.check(ok, '隊友看得到房主那邊的敵人', ok ? undefined : await c.evaluate(() => ({ Z: __G.Z.length, floor: __G.floor, started: __G.MP.started, card: document.getElementById('card').hidden ? '' : document.getElementById('ch').textContent }))); }
  await until(c, () => __G.P.hp < 5000, null, 15000);
  const rate = p => p.evaluate(() => new Promise(r => { let n = 0, mx = 0, lt = performance.now(); const t0 = lt; const f = () => { n++; const t = performance.now(); mx = Math.max(mx, t - lt); lt = t; if (t - t0 < 3000) requestAnimationFrame(f); else r(`${(n / 3).toFixed(1)} 張／秒，最久 ${mx | 0} 毫秒`); }; requestAnimationFrame(f); setTimeout(() => r(`3.5 秒內 ${n} 張`), 3500); }));
  if (await c.evaluate(() => __G.P.hp) >= 5000) console.log('  （實測）房主', await rate(h), '／隊友', await rate(c));
  t.check(await c.evaluate(() => __G.P.hp) < 5000, '敵人打得到隊友（房主算傷害送給隊友）', [await c.evaluate(() => [__G.P.hp, +__G.P.x.toFixed(1), +__G.P.z.toFixed(1), __G.floor, __G.MP.started, __G.paused, document.visibilityState, __G.fps]), await h.evaluate(() => [document.visibilityState, __G.fps, __G.paused]), await h.evaluate(() => [__te.tp?.name || '房主', __te.state, { sees: __te.sees, windup: __te.windup, cd: +__te.cd.toFixed(2), stag: +__te.stag.toFixed(2), door: __G.doorAhead(__te)?.o.name || '', path: (__te.path || []).slice(0, 2), think: +__te.think.toFixed(2), alert: __te.alert }, +__te.x.toFixed(1), +__te.z.toFixed(1), [...__G.MP.R.values()].map(r => [r.name, +r.x.toFixed(1), +r.z.toFixed(1), r.f, r.hp, r.lastSt ? Math.round(performance.now() - r.lastSt) + 'ms 前' : '從沒收到']), __G.fps])]);

  // 隊友開槍，房主那邊的敵人扣血
  const hp0 = await h.evaluate(() => __te.hp);
  await c.evaluate(id => { const e = __G.Z.find(e => e.id === id), P = __G.P, a = __G.aim; a.on = true; a.t = 5; const dx = e.x - P.x, dz = e.z - P.z, l = Math.hypot(dx, dz); a.rx = a.dx = dx / l; a.rz = a.dz = dz / l; a.tgt = e; __G.fire(); }, tid);
  await until(h, hp0 => __te.hp < hp0, hp0, 10000);
  t.check(await h.evaluate(() => __te.hp) < hp0, '隊友開槍打中，房主那邊的敵人扣血');
  await c.evaluate(() => { __G.aim.on = false; });
  await h.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } });   // 清掉所有敵人，後面的搜刮才不會被打斷
  await until(c, () => __G.Z.every(e => e.dead), null, 10000);   // 等隊友那邊也同步到敵人都倒了
  // 經驗（T-023）：隊友打倒感染者由房主判定，同一層兩個人平分（各 2.5）；隊友自己排除卡彈（1）先告訴房主，也是平分（各 0.5）
  { const xp = () => Promise.all([h, c].map(p => p.evaluate(() => __G.XV.XP.xp))), x0 = await xp();
    const id = await h.evaluate(() => { const P = __G.P, e = __G.spawnEnemy('infected', P.x + 1, P.z, { state: 'idle' }); e.think = e.stag = e.cd = 1e9; e.hp = e.mhp = 1; return e.id; });
    await until(c, id => __G.Z.some(e => e.id === id && !e.dead), id, 20000);
    await c.evaluate(id => __G.damage(__G.Z.find(e => e.id === id), 50, 1, 0), id);
    await until(h, x => __G.XV.XP.xp >= x + 2.5, x0[0], 20000); await until(c, x => __G.XV.XP.xp >= x + 2.5, x0[1], 20000);
    const x1 = await xp(); t.check(x1[0] - x0[0] === 2.5 && x1[1] - x0[1] === 2.5, '隊友打倒感染者（一般 5）：房主、隊友各分到 2.5', { 房主: x1[0] - x0[0], 隊友: x1[1] - x0[1] });
    await c.evaluate(() => __G.xpGive('jam'));
    await until(h, x => __G.XV.XP.xp >= x + .5, x1[0], 20000); await until(c, x => __G.XV.XP.xp >= x + .5, x1[1], 20000);
    const x2 = await xp(); t.check(x2[0] - x1[0] === .5 && x2[1] - x1[1] === .5, '隊友排除卡彈（1）：先告訴房主，兩個人各分到 0.5', { 房主: x2[0] - x1[0], 隊友: x2[1] - x1[1] });
  }

  // 搜刮：兩人同時搜同一個櫃子，只有一人拿到
  // 挑一個附近（2.5 格內）沒有其他搜索點的櫃子：新旅館的客房裡床頭櫃、書桌、迷你吧靠得很近，兩人可能各自對到不同的櫃子
  const si = await h.evaluate(() => { const P = __G.P, S = __G.spots; let bi = -1, bd = 1e9; S.forEach((s, i) => { if (s.done || !s.rewards.length) return; if (S.some((o, j) => j !== i && !o.done && Math.hypot(o.x - s.x, o.y - s.y) < 2.5)) return; const d = Math.hypot(s.x + .5 - P.x, s.y + .5 - P.z); if (d < bd) { bd = d; bi = i; } }); return bi; });
  t.check(si >= 0, '找得到附近沒有其他搜索點的櫃子');
  await besideSpot(h, si); await besideSpot(c, si);
  for (const p of [h, c]) await until(p, () => __T.has('搜索'));
  const names = await Promise.all([h, c].map(p => p.evaluate(() => __T.txt())));
  t.check(names[0] === names[1], '兩人對到同一個櫃子', names);
  const xpOf = () => Promise.all([h, c].map(p => p.evaluate(() => __G.XV.XP.xp))), sx0 = await xpOf();   // 經驗（T-023）：搜完一個點 2，兩個人各 1
  await Promise.all([h, c].map(p => p.evaluate(() => __T.act())));
  const seen = await Promise.all([h, c].map(p => until(p, () => [...__G.MP.R.values()][0].sr > 0, null, 8000)));
  const st = p => p.evaluate(() => ({ R: [...__G.MP.R.values()].map(r => [r.name, r.sr]), srch: !!__G.srch, card: document.getElementById('card').hidden ? '' : document.getElementById('ch').textContent, msg: document.getElementById('msg').innerText.split('\n').slice(-3).join('／') }));
  t.check(seen[0], '房主看得到隊友的搜索進度', seen[0] ? undefined : [await st(h), await st(c)]);
  t.check(seen[1], '隊友看得到房主的搜索進度');
  for (const p of [h, c]) await until(p, () => !__G.srch);
  // 等結果出來：一人跳出搜到東西的卡片，另一人的訊息出現「隊友先搜走了」
  await untilDo(async () => { const r = await Promise.all([h, c].map(p => p.evaluate(() => [!document.getElementById('card').hidden, document.getElementById('msg').innerText.includes('隊友先搜走了')]))); return r.some(x => x[0]) && r.some(x => x[1]); }, 10000);
  { await until(h, x => __G.XV.XP.xp >= x + 1, sx0[0], 20000); await until(c, x => __G.XV.XP.xp >= x + 1, sx0[1], 20000); const r = await xpOf(); t.check(r[0] - sx0[0] === 1 && r[1] - sx0[1] === 1, '搜完一個點（2）：只算一次，房主、隊友各分到 1', { 房主: r[0] - sx0[0], 隊友: r[1] - sx0[1] }); }
  const won = [];
  for (const p of [h, c]) won.push(await p.evaluate(() => { const open = !document.getElementById('card').hidden; if (open) { if (!/^搜索|：/.test(document.getElementById('ch').textContent) && !__G.spots.some(s => s.name === document.getElementById('ch').textContent)) console.log('非搜索卡片：' + document.getElementById('ch').textContent); document.getElementById('cx').click(); } return open; }));
  const lost = [];
  for (const p of [h, c]) lost.push(await p.evaluate(() => document.getElementById('msg').innerText.includes('隊友先搜走了')));
  t.check(won.filter(Boolean).length === 1 && lost.filter(Boolean).length === 1 && won.findIndex(Boolean) !== lost.findIndex(Boolean), '同一個櫃子只有一人拿到，另一人看到「隊友先搜走了」', { won, lost });
  t.check(await h.evaluate(i => __G.spots[i].done, si) && await c.evaluate(i => __G.spots[i].done, si), '兩邊都顯示已搜過');

  // 隊友丟彈藥，房主撿
  const n = await c.evaluate(() => { const it = __G.INV.items.find(i => i.id === 'ammo9'); __G.dropItem(it); return it.n; });
  await until(h, () => __G.gi.some(g => g.id === 'ammo9')); await until(c, () => __G.gi.some(g => g.id === 'ammo9'));
  t.check((await h.evaluate(() => __G.gi.map(g => g.id))).includes('ammo9') && (await c.evaluate(() => __G.gi.map(g => g.id))).includes('ammo9'), '隊友丟的東西兩邊地上都看得到');
  const hb = await sum(h, 'ammo9');
  await h.evaluate(() => { const g = __G.gi.find(g => g.id === 'ammo9'); __G.tp(g.x + .05, g.z); }); await until(h, () => __T.has('撿起'));
  await pickUp(h, 'ammo9'); await untilDo(async () => await sum(h, 'ammo9') === hb + n, 10000); await until(c, () => !__G.gi.some(g => g.id === 'ammo9'), null, 10000);
  t.check(await sum(h, 'ammo9') === hb + n, '房主撿到隊友丟的彈藥', [hb, n, await sum(h, 'ammo9')]);
  t.check(!(await c.evaluate(() => __G.gi.some(g => g.id === 'ammo9'))), '撿走後隊友那邊地上也沒了');

  // 房主丟手槍（槍裡 7 發），隊友撿（隊友先把自己的手槍拿掉）
  // K-005（2026-12-11 本機偶發失敗，原因待查）：檢查內容和等待上限都沒改，只把每一段「有沒有等到、等了幾秒」和按下那一刻的狀態記下來，失敗時印出來
  const w1 = await timed(async () => { await h.evaluate(() => { __G.INV.mags.pistol = 7; __G.setGunSt('pistol', [64.5, 80, 'feed', 1]); __G.dropItem(__G.INV.items.find(i => i.id === 'pistol')); }); return until(c, () => __G.gi.some(g => g.id === 'pistol'), null, 10000); });
  await c.evaluate(() => { const L = __G.INV.items, k = L.findIndex(i => i.id === 'pistol'); if (k >= 0) L.splice(k, 1); __G.INV.mags.pistol = 0; const g = __G.gi.find(g => g.id === 'pistol'); __G.tp(g.x + .05, g.z); });
  const w2 = await timed(() => until(c, () => __T.has('撿起'))); const pickAt = await c.evaluate(pressState);
  // 拾取清單（T-029）：按「撿起」跳出清單，在清單裡點那把手槍（不再撿「互動鈕對準的那一個」，K-005 撿錯東西的漏洞跟著消失）
  let rowFound = false; const w3 = await timed(async () => { await until(c, () => __G.pickOpen, null, 10000); rowFound = await until(c, () => { const el = [...document.querySelectorAll('#pkL [data-g]')].find(b => __G.gi.find(g => g.gid === +b.dataset.g)?.id === 'pistol'); if (el) el.click(); return !!el; }, null, 60000); return until(c, () => __G.INV.items.some(i => i.id === 'pistol')); });
  await c.evaluate(() => document.getElementById('pickX').click());
  { const got = await c.evaluate(() => [!!__G.INV.items.find(i => i.id === 'pistol'), __G.INV.mags.pistol]), onC = await c.evaluate(() => __G.gi.some(g => g.id === 'pistol')), onH = await h.evaluate(() => __G.gi.some(g => g.id === 'pistol'));
    t.check(JSON.stringify(got) === '[true,7]', '隊友撿到手槍，槍裡還是 7 發', { 隊友有手槍: got[0], 槍裡幾發: got[1], 地上那把還在: { 隊友這邊: onC, 房主那邊: onH },
      等待: { 等槍出現在隊友地上: w1, 等互動鈕變成撿起: w2, 等手槍進背包: w3 }, 隊友按下時: pickAt, 隊友現在: await c.evaluate(nowState),
      判讀: !w1.等到 ? '房主丟的槍沒同步到隊友這邊' : !w2.等到 ? '互動鈕沒有變成「撿起」' : !rowFound ? '拾取清單裡找不到那把手槍' : !got[0] && onC ? '按了撿起但沒撿到（地上的槍還在）' : !got[0] ? '地上的槍不見了但背包沒有' : '撿到了但子彈數不對' }); }
  // 槍械狀態跟著槍走（T-020）：房主丟的手槍狀態 64.5%（最大 80%）、卡著供彈不良（檢查過），隊友撿起來一樣
  { const st = await c.evaluate(() => [__G.INV.cond.pistol, __G.INV.jam.pistol]); t.check(JSON.stringify(st) === '[[64.5,80],{"k":"feed","known":true}]', '隊友撿到的手槍，狀態和卡彈跟房主丟的時候一樣', st); }

  // 門：隊友開關門，房主同步（鎖著的門打不開，挑最近一扇沒鎖的）
  const di = await c.evaluate(() => { const P = __G.P; let bi = -1, bd = 1e9; __G.doors.forEach((d, i) => { const dd = Math.hypot(d.x + .5 - P.x, d.y + .5 - P.z); if (dd < bd && !d.broken && !d.o.locked) { bd = dd; bi = i; } }); const d = __G.doors[bi]; const side = __G.solid(d.x + 1, d.y); __G.tp(d.x + .5 + (side ? 0 : .9), d.y + .5 + (side ? .9 : 0)); return [bi, d.open, (d.open ? '關上' : '打開') + (d.o.name || '門')]; });
  // 等互動鈕的目標真的是這扇門才按（原本只看按鈕上有沒有「門」字；新旅館有電梯門、鎖著的房門等名字帶「門」的目標，2026-12-11 GitHub 上因此按錯）
  const doorAimed = await until(c, w => __T.is(w), di[2]); const doorLabel = await c.evaluate(() => __T.txt());
  const doorAt = await c.evaluate(pressState, di[0]); await until(h, a => __G.doors[a[0]].open === !a[1], di, 8000);   // pressState：記下狀態後按互動鈕（K-005，只加輸出）
  { const co = await c.evaluate(i => __G.doors[i].open, di[0]), ho = await h.evaluate(i => __G.doors[i].open, di[0]);
    t.check(co === !di[1] && ho === !di[1], '隊友開關門，房主那邊同步', { 要按: di[2], 按下時按鈕實際是: doorLabel, 按鈕對準目標: doorAimed, 門原本開著: di[1], 隊友這邊開著: co, 房主那邊開著: ho, 隊友按下時: doorAt, 隊友現在: await c.evaluate(nowState), 判讀: !doorAimed ? '按錯目標' : co !== !di[1] ? '按對了但隊友這邊門沒動' : '隊友這邊門動了、房主沒同步' }); }

  // 打得破的窗戶（這批新做的）：隊友打破一片玻璃，送給房主算，兩邊都變成破的
  { const pi = await c.evaluate(() => __G.panes.findIndex(p => !p.broken)); await c.evaluate(i => __G.hitObj(__G.panes[i], 9999), pi);
    const hb = await until(h, i => __G.panes[i].broken, pi, 10000), cb = await until(c, i => __G.panes[i].broken, pi, 10000);
    t.check(pi >= 0 && hb && cb, '隊友打破窗戶玻璃，房主那邊也破了，隊友這邊跟著顯示破的', { 第幾片: pi, 房主: hb, 隊友: cb }); }

  // 換樓層：房主下樓，隊友跟著
  const to = await h.evaluate(() => { const s = __G.stairs.find(s => s.to && s.to !== __G.floor); __G.enterFloor(s.to, s.ax, s.az, '下樓'); return s.to; });
  await until(c, to => __G.floor === to && !__G.switching, to, 15000);
  t.check(await c.evaluate(() => __G.floor) === to, '房主換樓層，隊友跟著到同一層', to);

  // 連線時倒下：背包掉在地上
  await until(h, to => __G.floor === to && !__G.switching, to, 15000);   // 房主那邊也換完樓層
  const bag = await sum(c); await c.evaluate(() => __G.hurt(999999, '測試')); await until(h, n => __G.gi.reduce((a, g) => a + g.n, 0) === n, bag, 10000);
  const ground = await h.evaluate(() => __G.gi.reduce((a, g) => a + g.n, 0));
  t.check(await sum(c) === 0 && ground === bag, '隊友倒下，背包東西全部掉在地上（房主看得到）', [bag, ground]);

  // T-022 瀕死與救援
  t.check(await until(h, () => [...__G.MP.R.values()].some(R => R.dead), null, 10000), '隊友瀕死，房主那邊看得到');
  t.check(await c.evaluate(() => __G.P.dead && document.getElementById('ch').textContent === '你倒下了'), '隊友那邊跳出「你倒下了」');
  await c.evaluate(() => document.getElementById('cx').click());
  // 瀕死只能慢慢爬：按著方向鍵一段遊戲時間，移動的距離不超過 0.5 公尺／秒（多留一點誤差）
  { const p0 = await c.evaluate(() => [__G.P.x, __G.P.z, __G.gt]);
    await c.evaluate(() => { __G.keys.KeyD = true; }); await gameTime(c, 1.5, 60000); await c.evaluate(() => { __G.keys.KeyD = false; __G.keys.KeyW = true; }); await gameTime(c, 1.5, 60000);
    const p1 = await c.evaluate(() => { __G.keys.KeyW = false; return [__G.P.x, __G.P.z, __G.gt]; });
    const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), gt = p1[2] - p0[2];
    t.check(d > .1 && d <= .5 * gt + .2, '瀕死只能慢慢爬（不超過 0.5 公尺／秒）', { 爬了: Math.round(d * 100) / 100, 遊戲秒數: Math.round(gt * 10) / 10 }); }
  t.check(await c.evaluate(() => !__G.INV.firearm && __G.INV.melee === 'fists'), '倒下時手上的槍和近戰武器也一起掉了（救起來不會拿著不存在的槍）');
  // 瀕死不能開槍、不能用東西：先塞回一把裝滿的手槍、一包急救敷料，才驗得到（審查指出：背包掉光後本來就沒東西可用）
  { const r = await c.evaluate(() => { const I = __G.INV; __G.invAdd('pistol', 1); __G.invAdd('med', 1); I.mags.pistol = 15; I.firearm = 'pistol'; I.hand = 'gun';
      __G.fire(); __G.useItem('med'); const o = { 槍內: I.mags.pistol, 連發: __G.P.burst, 補血中: __G.P.healT, 瀕死: __G.P.dead };
      __G.invTake('pistol', 1); __G.invTake('med', 1); I.firearm = null; I.hand = 'melee'; return o; });
    t.check(r.槍內 === 15 && !(r.連發 > 0) && !(r.補血中 > 0) && r.瀕死, '瀕死不能開槍、不能用東西', r); }
  // 瀕死只能爬：站在門邊、樓梯邊，互動鈕都是停用的，按了門也不會動（主人 2026-12-13）
  { const r = await c.evaluate(() => { const P = __G.P, out = [];
      const near = (x, z) => { for (const [dx, dz] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5]]) { const X = x + dx, Z = z + dz; if (!__G.solid(Math.floor(X), Math.floor(Z)) && !__G.opaqueP(X, Z)) { __G.tp(X, Z); return true; } } return false; };
      const d = __G.doors.find(d => !d.broken && !d.o.locked && near(d.x + .5, d.y + .5)); if (d) out.push(['門', __G.doors.indexOf(d), d.open]);
      return { x: P.x, z: P.z, door: out[0] || null }; });
    const ok1 = await gameTime(c, .3) && await c.evaluate(i => { const b = document.getElementById('bAct'), d = __G.doors[i], o = d.open; b.click(); return b.disabled && d.open === o; }, r.door ? r.door[1] : 0);
    const s = await c.evaluate(() => { const s = __G.stairs.find(s => s.to); if (!s) return null; for (const [dx, dz] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) { const X = s.x + dx, Z = s.z + dz; if (!__G.solid(Math.floor(X), Math.floor(Z))) { __G.tp(X, Z); return __G.floor; } } return null; });
    const ok2 = s && await gameTime(c, .3) && await c.evaluate(f => { const b = document.getElementById('bAct'); b.click(); return b.disabled && __G.floor === f && !__G.switching; }, s);
    t.check(!!r.door && ok1 && ok2, '瀕死時門邊、樓梯邊的互動鈕都停用，開不了門、走不了樓梯', { 門: r.door, 門邊: ok1, 樓梯邊: ok2 }); }
  // 房主走到隊友旁邊；沒有急救包救不起來
  const cpos = await until(h, () => { const R = [...__G.MP.R.values()][0]; return R && R.dead; }, null, 5000) && await h.evaluate(() => { const R = [...__G.MP.R.values()][0];
    for (const [dx, dz] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5], [.4, .4], [-.4, -.4]]) { const x = R.x + dx, z = R.z + dz; if (!__G.solid(Math.floor(x), Math.floor(z)) && !__G.opaqueP(x, z)) { __G.tp(x, z); break; } }
    __G.invTake('ifak', 99); return '急救：' + R.name; });
  const noKit = await until(h, l => __T.is(l), cpos, 10000) && await h.evaluate(() => { __T.act(); return !__G.rev && document.getElementById('msg').innerText.includes('救不起'); });
  t.check(noKit, '沒有單兵急救包：救不起來，會說原因', cpos);
  // 有急救包：蹲著救（測試把秒數縮短成 2 秒），救起來剩 30%，流血止住，急救包用掉一份
  await h.evaluate(() => { __G.RS.REV.t = 2; __G.invAdd('ifak', 1); });
  await c.evaluate(() => { __G.P.bleed = 1; });
  // 急救中開槍、用醫療用品都會中斷，急救包沒有用掉（主人 2026-12-13 PR #30 審查後選定）
  { const ok0 = await until(h, l => __T.is(l), cpos, 10000);
    const r = ok0 && await h.evaluate(async () => { const I = __G.INV, P = __G.P, b = document.getElementById('bAct'), kit = () => I.items.filter(i => i.id === 'ifak').length;
      I.firearm = 'pistol'; I.hand = 'gun'; I.mags.pistol = 15; P.cyc = P.swapT = P.relT = P.fixT = 0;
      __T.act('急救'); const a1 = !!__G.rev; __G.fire(); const shot = !__G.rev && __G.P.burst > 0;
      P.cyc = P.swapT = 0; P.burst = 0; __T.act('急救'); const a2 = !!__G.rev, st2 = a2 ? '' : JSON.stringify([__G.actList, __G.actMenu, __G.paused, P.relT, P.fixT, P.healT, !!P.srch, document.getElementById('card').hidden, document.getElementById('msg').innerText.slice(-80)]); P.hp = P.mhp - 100; __G.useItem('med');
      await new Promise(res => { const t0 = __G.gt; const f = () => __G.gt - t0 > .3 ? res() : requestAnimationFrame(f); f(); });
      const healed = !__G.rev; P.healT = 0; P.hp = P.mhp; I.firearm = 'win_model70'; return { 開始救1: a1, 開槍中斷: shot, 開始救2: a2, 沒開始時的狀態: st2, 用藥中斷: healed, 急救包: kit() }; });
    t.check(r && r.開始救1 && r.開槍中斷 && r.開始救2 && r.用藥中斷 && r.急救包 === 1, '急救中開槍、用醫療用品都會中斷，急救包沒有用掉', r); }
  const aimed = await until(h, l => __T.is(l), cpos, 10000), rx0 = await xpOf();   // 經驗（T-023）：救起隊友 10，同一層兩個人（瀕死的也算）各 5
  const started = aimed && await h.evaluate(() => { __T.act(); return !!__G.rev; });
  const up = started && await until(c, () => !__G.P.dead, null, 60000);
  const rv = await c.evaluate(() => ({ hp: __G.P.hp, mhp: __G.P.mhp, bleed: __G.P.bleed, card: !document.getElementById('card').hidden }));
  t.check(up && rv.hp === Math.round(rv.mhp * .3) && !rv.bleed, '房主用單兵急救包把隊友救起來：剩 30% 生命、流血止住', { 按得到: aimed, 開始救: started, 隊友: rv });
  t.check(await h.evaluate(() => __G.INV.items.filter(i => i.id === 'ifak').reduce((a, i) => a + i.n, 0)) === 0, '急救包用掉一份');
  { await until(c, x => __G.XV.XP.xp >= x + 5, rx0[1], 20000); const r = await xpOf(); t.check(r[0] - rx0[0] === 5 && r[1] - rx0[1] === 5, '救起隊友（10）：房主、被救的隊友各分到 5', { 房主: r[0] - rx0[0], 隊友: r[1] - rx0[1] }); }
  t.check(await until(h, () => [...__G.MP.R.values()].every(R => !R.dead), null, 10000), '房主那邊看到隊友站起來了');
  // 反過來：房主倒下，隊友救房主（隊友的急救要房主判定，房主說成功才用掉急救包）
  await h.evaluate(() => { __G.hurt(999999, '測試'); document.getElementById('cx').click(); });
  const hpos = await until(c, () => [...__G.MP.R.values()].some(R => R.dead), null, 10000) && await c.evaluate(() => { const R = [...__G.MP.R.values()].find(R => R.dead);
    for (const [dx, dz] of [[.5, 0], [-.5, 0], [0, .5], [0, -.5], [.4, .4], [-.4, -.4]]) { const x = R.x + dx, z = R.z + dz; if (!__G.solid(Math.floor(x), Math.floor(z)) && !__G.opaqueP(x, z)) { __G.tp(x, z); break; } }
    __G.RS.REV.t = 2; __G.invAdd('ifak', 1); return '急救：' + R.name; });
  const cAimed = await until(c, l => __T.is(l), hpos, 10000);
  const cStarted = cAimed && await c.evaluate(() => { __T.act(); return !!__G.rev; });
  const hUp = cStarted && await until(h, () => !__G.P.dead, null, 60000);
  const used = await until(c, () => !__G.INV.items.some(i => i.id === 'ifak'), null, 10000);
  t.check(hUp && used && await h.evaluate(() => __G.P.hp === Math.round(__G.P.mhp * .3)), '隊友救起房主：房主剩 30% 生命，隊友的急救包等房主確認後用掉', { 按得到: cAimed, 開始救: cStarted, 房主站起來: hUp, 急救包用掉: used });
  // 隊友瀕死時房主換樓層：隊友就算死亡，不能再救，改成觀戰（主人 2026-12-13：免得沒人有急救包又換不了樓層而卡死）
  await c.evaluate(() => { __G.hurt(999999, '測試'); document.getElementById('cx').click(); });
  await until(h, () => [...__G.MP.R.values()].some(R => R.dead), null, 10000);
  const f2 = await h.evaluate(() => { const s = __G.stairs.find(s => s.to && s.to !== __G.floor); __G.enterFloor(s.to, s.ax, s.az, '換樓層'); return s.to; });
  const moved = await until(c, f => __G.floor === f && !__G.switching, f2, 20000) && await until(h, f => __G.floor === f && !__G.switching, f2, 20000);
  const cOut = await c.evaluate(() => ({ 死亡: !!__G.P.out, 瀕死: __G.P.dead, 卡片: document.getElementById('ch').textContent }));
  t.check(moved && cOut.死亡 && cOut.瀕死 && cOut.卡片 === '你死了', '隊友瀕死時房主換樓層：隊友就算死亡，跳出「你死了」', cOut);
  // 不能再救：房主拿著急救包站到隊友的位置，互動鈕不會是「急救」；隊友的身體不顯示，鏡頭跟著房主（觀戰）
  await c.evaluate(() => document.getElementById('cx').click());
  const spect = await until(c, () => { const R = [...__G.MP.R.values()].find(R => !R.dead); return R && Math.hypot(__G.P.x - R.x, __G.P.z - R.z) < .3; }, null, 10000);
  await until(h, () => [...__G.MP.R.values()].some(R => R.out), null, 10000);
  const noRev = await h.evaluate(async () => { __G.invAdd('ifak', 1); const R = [...__G.MP.R.values()][0]; __G.tp(R.x, R.z);
    await new Promise(res => { const t0 = __G.gt; const f = () => __G.gt - t0 > .3 ? res() : requestAnimationFrame(f); f(); });
    return { 互動鈕: __T.txt(), 身體顯示: R.mesh.visible, 死亡: !!R.out }; });
  t.check(spect && noRev.死亡 && !noRev.互動鈕.startsWith('急救') && !noRev.身體顯示, '死亡的隊友不能再救、身體不顯示，鏡頭跟著還活著的隊友（觀戰）', { 觀戰: spect, 房主: noRev });
  // 全隊瀕死：這一局結束
  await h.evaluate(() => __G.hurt(999999, '測試')); await c.evaluate(() => __G.hurt(999999, '測試'));   // 隊友已經死亡，房主倒下就是全隊倒下
  const over = await until(h, () => document.getElementById('ch').textContent === '全隊倒下了', null, 15000) && await until(c, () => document.getElementById('ch').textContent === '全隊倒下了', null, 15000);
  t.check(over, '全隊瀕死：兩邊都跳出「全隊倒下了」');
});
