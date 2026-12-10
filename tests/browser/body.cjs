// 人物模型（?body=mix）：程式產生的身體建在動作庫的骨架上、播放動作庫的動作；槍是程式產生的模型，雙手抓在槍上；不加參數時維持方塊人
const { run } = require('../helpers/game.cjs');
run('人物模型', async t => {
  const spawn = p => p.evaluate(() => { window.__forceVis = 1; const P = __G.P, e = __G.spawnEnemy('infected', P.x + 1, P.z); e.state = 'idle'; e.think = 1e9; });
  const kind = p => p.evaluate(() => ({ p: __G.P.mesh.userData.rig?.kind || null, z: __G.Z.find(e => !e.dead)?.mesh.userData.rig?.kind || null }));
  // 按住方向鍵走路（四個方向輪流試，避免剛好被牆擋住），期間只要有一張畫面符合條件就算過
  const walk = async (p, fn) => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) { await p.keyboard.down(k); const ok = await p.waitForFunction(fn, null, { timeout: 2500 }).then(() => true, () => false); await p.keyboard.up(k); if (ok) return true; } return false; };
  // 右手到槍的握把、左手到槍的護木各差多遠（世界座標；一個人高約 0.9）
  const grip = p => p.evaluate(() => { const r = __G.P.mesh.userData.rig, V = r.b.hand_r.position.constructor, w = o => o.getWorldPosition(new V()), g = r.gunMesh; if (!g) return null; g.updateWorldMatrix(true, false); const at = (x, y, z) => g.localToWorld(new V(x, y, z)); return { wid: r.wid, right: +w(r.b.hand_r).distanceTo(at(0, -.03, -.07)).toFixed(3), left: +w(r.b.hand_l).distanceTo(at(.02, -.055, .21)).toFixed(3), tri: g.geometry.attributes.position.count / 3 }; });
  let p = await t.page(); await t.solo(p); await spawn(p); await p.waitForTimeout(800);
  let i = await kind(p); t.check(i.p === null && i.z === null, '不加參數：玩家和感染者都還是方塊人', i); await p.close();

  p = await t.page('body=mix'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig?.cur && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await kind(p); t.check(i.p === 'mix' && i.z === 'mix', 'body=mix：玩家和感染者換成新的身體', i);
  const mix = await p.evaluate(() => { let n = 0, bones = 0, tri = 0; __G.P.mesh.traverse(x => { if (x.isSkinnedMesh) { n++; bones = x.skeleton.bones.length; tri = x.geometry.index.count / 3; } }); return { n, bones, tri }; });
  t.check(mix.n === 1 && mix.bones === 22 && mix.tri > 500, '一個人只有一塊模型、22 根骨頭（沒有手指骨頭）', mix);
  await p.waitForTimeout(600);
  let g = await grip(p); t.check(g && g.wid === 'win_model70' && g.tri > 60 && g.right < .03 && g.left < .03, '拿步槍：槍換成程式產生的模型，雙手都抓在槍上', g);
  await p.evaluate(() => { __G.INV.firearm = 'pistol'; __G.setGunLook(); }); await p.waitForTimeout(600);
  g = await grip(p); t.check(g && g.wid === 'pistol' && g.right < .03, '換成手槍：槍的模型跟著換，右手抓在握把上', g);
  await p.evaluate(() => { __G.INV.firearm = 'win_model70'; __G.setGunLook(); });
  const seen = await walk(p, () => /Walk_Loop|Jog_Fwd_Loop/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, '玩家走路時播放動作庫的走路動作');
  // 感染者追人時雙手往前伸：手要比骨盆高、而且在身體前方
  await p.evaluate(() => { const e = __G.Z.find(e => !e.dead); e.think = 0; e.state = 'chase'; e.tgt = __G.P; });
  const reach = await p.waitForFunction(() => { const e = __G.Z.find(e => !e.dead), r = e?.mesh.userData.rig; if (!r || e.state !== 'chase') return false; const V = r.b.hand_l.position.constructor, h = r.b.hand_l.getWorldPosition(new V()), c = r.b.pelvis.getWorldPosition(new V()); const f = (h.x - c.x) * e.fx + (h.z - c.z) * e.fz; return h.y > c.y + .1 && f > .15; }, null, { timeout: 6000 }).then(() => true, () => false);
  t.check(reach, '感染者追人時雙手往前伸'); await p.close();
});
