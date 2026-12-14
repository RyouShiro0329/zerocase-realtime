// 四人連線：大廳、全員直連、開始後每個人看得到其他三人與房主的敵人
const { run, until, settle } = require('../helpers/game.cjs');
run('四人連線', async t => {
  const ctx = await t.newContext(), ps = [];
  for (let i = 0; i < 4; i++) ps.push(await t.page('net=bc&norender=1', null, ctx)   /* 不畫 3D，見 mp.cjs */);
  // 名字現在是建立倖存者時取的（存在裝置上）：測試直接寫進去，再重新讀一次角色資料
  const setName = (p, n) => p.evaluate(n => { __G.BD.CB.name = n; __G.BD.save(); }, n);
  await setName(ps[0], '房主'); for (let i = 1; i < 4; i++) await setName(ps[i], '隊友' + i);
  await t.room(ps, 7000);
  await until(ps[0], () => document.querySelectorAll('#mpBox .mpp').length === 4 && [...__G.MP.net.links.values()].filter(l => l.direct).length === 3, null, 30000);
  t.check((await ps[0].$$('#mpBox .mpp')).length === 4, '房主大廳有 4 人');
  const links = await ps[0].evaluate(() => [...__G.MP.net.links.values()].map(l => l.direct));
  t.check(links.length === 3 && links.every(Boolean), '三位隊友都直連房主', links);
  await ps[0].click('#mpStart');
  for (const p of ps) await until(p, () => __G.MP.started, null, 30000);
  console.log(`  （等畫面穩定：${(await settle(ps)).map(v => (v / 1000).toFixed(1) + ' 秒').join('、')}）`);
  for (const p of ps) await until(p, () => __G.MP.started && __G.MP.R.size === 3, null, 20000);
  for (const [i, p] of ps.entries()) t.check(await p.evaluate(() => __G.MP.started && __G.MP.R.size === 3), `第 ${i + 1} 人開始遊戲，看得到其他 3 人`);
  const ex = await ps[0].evaluate(() => { const P = __G.P, e = __G.spawnEnemy('infected', P.x + 3, P.z); e.state = 'chase'; e.alert = 1; return e.id; });
  for (const p of ps.slice(1)) await until(p, id => __G.Z.some(e => e.id === id), ex, 10000);
  for (const [i, p] of ps.slice(1).entries()) t.check(await p.evaluate(id => __G.Z.some(e => e.id === id), ex), `隊友 ${i + 1} 看得到房主生出的敵人`);
});
