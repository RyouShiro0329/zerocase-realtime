// 人物模型驗證（?body=proc 程式自製人形、?body=kay KayKit 模型）：新身體有接上、會跟著姿勢動、不加參數時維持方塊人
const { run } = require('../helpers/game.cjs');
run('人物模型', async t => {
  const spawn = p => p.evaluate(() => { window.__forceVis = 1; const P = __G.P, e = __G.spawnEnemy('infected', P.x + 1, P.z); e.state = 'idle'; e.think = 1e9; e.moveSpeed = .5; });
  const info = p => p.evaluate(() => { const r = u => { const g = u.mesh.userData.rig; return g ? { kind: g.proc ? 'proc' : g.kind, knee: g.b ? Math.max(g.b.llL.rotation.x, g.b.llR.rotation.x) : 0, anim: g.cur ? g.cur.getClip().name : '' } : null; }; return { p: r(__G.P), z: r(__G.Z.find(e => !e.dead)) }; });
  // 按住方向鍵走路（四個方向輪流試，避免剛好被牆擋住），期間只要有一張畫面符合條件就算過
  const walk = async (p, fn) => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) { await p.keyboard.down(k); const ok = await p.waitForFunction(fn, null, { timeout: 2500 }).then(() => true, () => false); await p.keyboard.up(k); if (ok) return true; } return false; };
  let p = await t.page(); await t.solo(p); await spawn(p); await p.waitForTimeout(800);
  let i = await info(p); t.check(i.p === null && i.z === null, '不加參數：玩家和感染者都還是方塊人', i); await p.close();
  p = await t.page('body=proc'); await t.solo(p); await spawn(p); await p.waitForTimeout(1200);
  i = await info(p); t.check(i.p?.kind === 'proc' && i.z?.kind === 'proc', 'body=proc：玩家和感染者換成程式自製人形', i);
  let seen = await walk(p, () => { const b = __G.P.mesh.userData.rig.b; return Math.max(b.llL.rotation.x, b.llR.rotation.x) > .5; });
  t.check(seen, 'body=proc：玩家走路時膝蓋會彎'); await p.close();
  p = await t.page('body=kay'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await info(p); t.check(i.p?.kind === 'kay' && i.z?.kind === 'kay', 'body=kay：模型載入完成，玩家和感染者換成 KayKit 模型', i);
  seen = await walk(p, () => /Walking_A|Running_A/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, 'body=kay：玩家走路時播放走路動作'); await p.close();
  p = await t.page('body=ual'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await info(p); t.check(i.p?.kind === 'ual' && i.z?.kind === 'ual', 'body=ual：模型載入完成，玩家和感染者換成 Quaternius 假人', i);
  seen = await walk(p, () => /Walk_Loop|Jog_Fwd_Loop/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, 'body=ual：玩家走路時播放走路動作'); await p.close();
  p = await t.page('body=ubc'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await info(p); t.check(i.p?.kind === 'ubc' && i.z?.kind === 'ubc', 'body=ubc：模型載入完成，玩家和感染者換成 Quaternius 寫實人物', i);
  seen = await walk(p, () => /Walk_Loop|Jog_Fwd_Loop/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, 'body=ubc：玩家走路時播放動作庫的走路動作（動作來自另一個模型檔）'); await p.close();
  p = await t.page('body=mix'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await info(p); t.check(i.p?.kind === 'mix' && i.z?.kind === 'mix', 'body=mix：玩家和感染者換成「程式自製的身體＋動作庫的骨架」', i);
  const mix = await p.evaluate(() => { let n = 0, bones = 0, tri = 0; __G.P.mesh.traverse(x => { if (x.isSkinnedMesh) { n++; bones = x.skeleton.bones.length; tri = x.geometry.index.count / 3; } }); return { n, bones, tri }; });
  t.check(mix.n === 1 && mix.bones === 22 && mix.tri > 500, 'body=mix：一個人只有一塊模型、22 根骨頭（沒有手指骨頭）', mix);
  seen = await walk(p, () => /Walk_Loop|Jog_Fwd_Loop/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, 'body=mix：玩家走路時播放動作庫的走路動作'); await p.close();
});
