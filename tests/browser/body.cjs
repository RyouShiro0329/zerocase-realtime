// 人物模型（預設）：Blender（MakeHuman）產生的模型綁在動作庫的骨架上、播放動作庫的動作；槍是程式產生的模型，雙手抓在槍上；?body=proc 是程式產生的身體、?body=box 是原本的方塊人（備用）
const { run, until, untilDo, gameTime } = require('../helpers/game.cjs');
run('人物模型', async t => {
  const spawn = p => p.evaluate(() => { window.__forceVis = 1; const P = __G.P, e = __G.spawnEnemy('infected', P.x + 1, P.z); e.state = 'idle'; e.think = 1e9; });
  const kind = p => p.evaluate(() => ({ p: __G.P.mesh.userData.rig?.kind || null, z: __G.Z.find(e => !e.dead)?.mesh.userData.rig?.kind || null }));
  // 按住方向鍵走路（四個方向輪流試，避免剛好被牆擋住），期間只要有一張畫面符合條件就算過
  const walk = async (p, fn) => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) { await p.keyboard.down(k); const ok = await p.waitForFunction(fn, null, { timeout: 2500 }).then(() => true, () => false); await p.keyboard.up(k); if (ok) return true; } return false; };
  // 右手到槍的握把、左手到槍的護木各差多遠（世界座標；一個人高約 0.9）
  const grip = p => p.evaluate(() => { const r = __G.P.mesh.userData.rig, V = r.b.hand_r.position.constructor, w = o => o.getWorldPosition(new V()), g = r.gunMesh; if (!g) return null; g.updateWorldMatrix(true, false); const at = (x, y, z) => g.localToWorld(new V(x, y, z)); return { wid: r.wid, right: +w(r.b.hand_r).distanceTo(at(0, -.03, -.07)).toFixed(3), left: +w(r.b.hand_l).distanceTo(at(.02, -.055, .21)).toFixed(3), tri: g.geometry.attributes.position.count / 3 }; });
  let p = await t.page('body=box'); await t.solo(p); await spawn(p); await gameTime(p, .5);   // 過半秒遊戲時間，確認一直沒有換成新身體
  let i = await kind(p); t.check(i.p === null && i.z === null, 'body=box：玩家和感染者是原本的方塊人', i); await p.close();

  p = await t.page(); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig?.cur && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await kind(p); t.check(i.p === 'mh' && i.z === 'mh', '不加參數：玩家和感染者都是 Blender 產生的模型', i);
  const mix = await p.evaluate(() => { let n = 0, bones = 0, tri = 0; __G.P.mesh.traverse(x => { if (x.isSkinnedMesh) { n++; bones = x.skeleton.bones.length; tri = x.geometry.index.count / 3; } }); return { n, bones, tri }; });
  t.check(mix.n === 1 && mix.bones === 22 && mix.tri > 3000 && mix.tri < 6500, '一個人只有一塊模型（含背包）、22 根骨頭、三角形數在預算內', mix);
  let g; await untilDo(async () => { g = await grip(p); return g && g.wid === 'win_model70' && g.right < .03 && g.left < .03; }, 10000); t.check(g && g.wid === 'win_model70' && g.tri > 60 && g.right < .03 && g.left < .03, '拿步槍：槍換成程式產生的模型，雙手都抓在槍上', g);
  await p.evaluate(() => { __G.INV.firearm = 'pistol'; __G.setGunLook(); }); await untilDo(async () => { g = await grip(p); return g && g.wid === 'pistol' && g.right < .03; }, 10000); t.check(g && g.wid === 'pistol' && g.right < .03, '換成手槍：槍的模型跟著換，右手抓在握把上', g);
  await p.evaluate(() => { __G.INV.firearm = 'win_model70'; __G.setGunLook(); });
  const seen = await walk(p, () => /Walk_Loop|Jog_Fwd_Loop/.test(__G.P.mesh.userData.rig.cur?.getClip().name));
  t.check(seen, '玩家走路時播放動作庫的走路動作');
  // 感染者追人時雙手往前伸：手要比骨盆高、而且在身體前方
  await p.evaluate(() => { const e = __G.Z.find(e => !e.dead); e.think = 0; e.state = 'chase'; e.tgt = __G.P; });
  const reach = await p.waitForFunction(() => { const e = __G.Z.find(e => !e.dead), r = e?.mesh.userData.rig; if (!r || e.state !== 'chase') return false; const V = r.b.hand_l.position.constructor, h = r.b.hand_l.getWorldPosition(new V()), c = r.b.pelvis.getWorldPosition(new V()); const f = (h.x - c.x) * e.fx + (h.z - c.z) * e.fz; return h.y > c.y + .1 && f > .15; }, null, { timeout: 6000 }).then(() => true, () => false);
  t.check(reach, '感染者追人時雙手往前伸');
  // 體力見底時繼續按著跑：動作不能一直從頭播放（主人 2026-12-11 回報「跑步動畫卡住」）。2026-12-14 起跑到沒體力會改成走路、體力慢慢回（原本卡在 5），回到 30 才能再跑，所以這裡的體力條件從「15 以下」改成「30 以下」
  await p.evaluate(() => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.P.st = 6; window.__sw = 0; let last = null; const f = () => { const c = __G.P.mesh.userData.rig.cur; if (c !== last) { window.__sw++; last = c; } window.__swStop || requestAnimationFrame(f); }; f(); });
  let tired = null; await p.keyboard.down('ShiftLeft'); for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) { await p.keyboard.down(k); await gameTime(p, 1.5); tired = await p.evaluate(() => ({ sw: window.__sw, clip: __G.P.mesh.userData.rig.cur.getClip().name, t: __G.P.mesh.userData.rig.cur.time, st: Math.round(__G.P.st), ms: __G.P.moveSpeed })); await p.keyboard.up(k); if (tired.ms > .5) break; await p.evaluate(() => { window.__sw = 0; __G.P.st = 6; }); }
  await p.keyboard.up('ShiftLeft'); await p.evaluate(() => { window.__swStop = 1; });
  t.check(tired.ms > .5 && tired.st < 30 && tired.sw <= 8 && tired.clip === 'Walk_Loop', '體力見底時按著跑：動作停在走路、沒有一直重播', tired);
  // 11 種敵人都有新身體；打倒後播倒地動作，整個人不再往後轉
  await p.evaluate(() => { const P = __G.P, T = ['infected', 'feral', 'experiment', 'harvester', 'incubator', 'knife', 'pistol', 'shotgun', 'owlchief', 'arsonist', 'oldhunter']; window.__es = T.map((ty, i) => { const e = __G.spawnEnemy(ty, P.x + 1 + i * .1, P.z + 1); e.state = 'idle'; e.think = 1e9; return e; }); });
  await until(p, () => __es.every(e => e.mesh.userData.rig && (!e.mesh.userData.gun || e.mesh.userData.rig.gunMesh)), null, 20000);   // 等模型都讀完、拿槍的都拿到槍
  const all = await p.evaluate(() => { const es = __es; return { noRig: es.filter(e => e.mesh.userData.rig?.kind !== 'mh').map(e => e.type), tris: Math.max(...es.map(e => { let n = 0; e.mesh.traverse(x => { if (x.isSkinnedMesh) n = x.geometry.index.count / 3; }); return n; })), guns: es.filter(e => e.mesh.userData.rig?.gunMesh).map(e => e.type + ':' + e.mesh.userData.rig.wid).join() }; });
  await p.evaluate(() => { const v = __es[0]; v.dead = true; v.hp = -1; v.deadT = 0; });
  await until(p, () => __es[0].mesh.userData.rig.cur?.getClip().name === 'Death01', null, 10000);
  Object.assign(all, await p.evaluate(() => { const v = __es[0], o = { dead: v.mesh.userData.rig.cur.getClip().name, rotX: v.mesh.rotation.x }; for (const e of __es) { e.dead = true; e.hp = -1; } return o; }));
  t.check(all.noRig.length === 0, '11 種敵人都是 Blender 產生的模型', all.noRig);
  t.check(all.tris > 2500 && all.tris < 4200, '敵人的模型每個不超過約 4,000 個三角形', all.tris);
  t.check(all.guns === 'pistol:sw_model500,shotgun:remington870,owlchief:pistol,oldhunter:win_model70', '拿槍的敵人各自拿對應的槍', all.guns);
  t.check(all.dead === 'Death01' && all.rotX === 0, '敵人倒下時播倒地動作', all); await p.close();
  // 備用：?body=proc 是程式產生的身體（模型檔讀不到時也會用到），骨架與握槍照常
  p = await t.page('body=proc'); await t.solo(p); await spawn(p);
  await p.waitForFunction(() => __G.P.mesh.userData.rig?.cur && __G.Z.find(e => !e.dead)?.mesh.userData.rig?.cur, null, { timeout: 20000 }).catch(() => {});
  i = await kind(p); t.check(i.p === 'mix' && i.z === 'mix', 'body=proc：玩家和感染者是程式產生的身體', i);
  await untilDo(async () => { g = await grip(p); return g && g.right < .03 && g.left < .05; }, 10000); t.check(g && g.right < .03 && g.left < .05, 'body=proc：雙手抓在槍上', g); await p.close();
});
