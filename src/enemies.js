// 敵人：11 種，名稱、血量、傷害、特性沿用舊版 enemy-registry；
// 即時行為是把回合制規則換算成秒（「每回合行動 2 次」→ 攻擊間隔減半，「裝填一回合」→ 停頓約 2.5 秒）。
import * as THREE from 'three';
import DATA from './gamedata.json';
import { stepRange } from './sense.js';
export const EDEF = DATA.enemies;
const rnd = (a, b) => a + Math.random() * (b - a), rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// 命中率：舊版 weapon-registry 的 enemyHitChance（以格計距離）；d 為超出表格時的值
const HIT = {
  rev: { 1: .8, 2: .75, 3: .7, 4: .65, 5: .55, d: .45 },
  topper: { 1: .85, 2: .7, 3: .65, 4: .6, d: .4 },
  m70: { 1: .5, 2: .55, 3: .6, 4: .65, 5: .7, 6: .75, 7: .8, d: .8 },
  b92: { 1: .8, 2: .75, 3: .7, 4: .65, 5: .6, d: .5 },
};
// walk／run：每秒格數（玩家走 0.95、跑 1.75）；sight：視野格數；hear：聽覺倍率
export const RT = {
  infected: { walk: .5, run: .85, sight: 4, hear: 1.35, bite: .4, infect: 5, melee: { reach: .75, wind: .45, cd: 1.3, snd: 'claw', hit: 'bite' } },
  feral: { walk: .9, run: 2.3, sight: 6, hear: 1.5, bite: .5, infect: 8, vault: true, melee: { reach: .8, wind: .25, cd: .7, snd: 'claw', hit: 'bite' } },
  experiment: { walk: .4, run: .62, sight: 4, hear: 1.2, armor: 3, r: .36, melee: { reach: 1.7, wind: 1, cd: 2.2, snd: 'exp_atk', hit: 'flesh', daze: 2 } },
  harvester: { walk: .55, run: .95, sight: 6, hear: 1.4, frenzy: true, melee: { reach: 2.6, wind: .7, cd: 1.8, snd: 'acid', hit: 'flesh', injure: true } },
  incubator: { walk: .4, run: .55, sight: 7, hear: 1.5, keep: [3.5, 5.5], lob: { range: 5.5, lock: 1.4, cd: 6 }, melee: { reach: .7, wind: .6, cd: 1.5, snd: 'claw', hit: 'flesh' } },
  knife: { human: true, ambush: true, walk: .85, run: 1.55, sight: 6, hear: 1, melee: { reach: .75, wind: .25, cd: 1, snd: 'knife', hit: 'flesh', bleed: true, dbl: true } },
  pistol: { human: true, walk: .8, run: 1.3, sight: 8, hear: 1, keep: [4, 5.5], gun: { cap: 6, aim: .55, cd: .5, rl: 2.6, rlSnd: 'rev_cock', snd: 'rev_fire', hit: HIT.rev, double: 3, noise: 13, range: 6.5 } },
  shotgun: { human: true, walk: .7, run: 1.15, sight: 7, hear: 1, keep: [2, 4], gun: { cap: 1, aim: .8, cd: .4, rl: 2.4, rlSnd: 'sg_shell', snd: 'sg_fire', hit: HIT.topper, pel: 8, injure: .25, noise: 17, range: 5 } },
  owlchief: { human: true, walk: .75, run: 1.25, sight: 6, hear: 1, keep: [3, 5], radio: true, reinf: 3, gun: { cap: 15, aim: .6, cd: .9, rl: 2, rlSnd: 'beretta_rl', snd: 'pistol_fire', hit: HIT.b92, shots: 2, noise: 14, range: 6.5 } },
  arsonist: { human: true, walk: .75, run: 1.2, sight: 7, hear: 1, keep: [3, 5], lob: { range: 5.5, lock: 1.2, cd: 7, fire: true }, melee: { reach: .75, wind: .3, cd: 1.2, snd: 'knife', hit: 'flesh' } },
  oldhunter: { human: true, walk: .7, run: 1.1, sight: 10, confirm: 7, hear: 1.1, keep: [5, 7], gun: { cap: 5, aim: 1.5, cd: 1.5, fast: .35, rl: 3.2, rlSnd: 'hunt_bolt', cyc: 'hunt_bolt', snd: 'hunt_fire', hit: HIT.m70, noise: 20, range: 11, laser: true } },
};
const HITMSG = {
  infected: '感染者撲上來咬住你。', feral: '獵食者從側面撲倒你，一口咬下。', experiment: '巨噬者的異變手臂橫掃過來。',
  harvester: '收割者延伸的肢體撕開了你的皮肉。', incubator: '孵化者腫脹的手臂抓傷了你。', knife: '割喉者一刀劃過你的手臂。', arsonist: '縱火客抽出小刀朝你劃來。',
};
// 即時版特性說明（舊版是回合制寫法）
const RT_TRAIT = {
  infected: '沒有特殊能力。聽覺靈敏，咬傷可能造成流血與感染。',
  feral: '速度比你跑步還快，攻擊間隔極短；能直接翻過車輛、圍欄等矮障礙。',
  experiment: '動作遲緩但手臂能打到兩格遠；重擊會讓你暈眩減速。硬化組織使前 3 次受到的傷害降低 30%。',
  harvester: '肢體能在 3 格內撕裂目標，命中必定造成重傷；你身上帶有任何負面狀態時，它會變得更快、更兇。',
  incubator: '先鎖定你的位置並顯示綠圈，約 1.4 秒後投出腐殖囊：落點會留下黏液，減速並增加感染。',
  knife: '埋伏不動，貼身時才出手。每刀必定流血；你已有負面狀態時傷害加倍。',
  pistol: '6 發左輪，保持 4～5 格距離；3 格內會連開兩槍。打空後要花約 2.6 秒裝填。',
  shotgun: '單管霰彈槍 8 顆彈丸，近距離極致命；每開一槍都要重新裝填，可能打傷手腳。',
  owlchief: '發現你後用對講機通報全區劫匪，並召來 3 名增援。每次射擊連開兩槍。',
  arsonist: '鎖定你腳下的位置（紅圈），約 1.2 秒後丟出燃燒瓶。火焰 3 秒後蔓延成十字，再燒 3 秒熄滅，也會燒到其他敵人。',
  oldhunter: '視野 10 格，遠距離更準。瞄準時會出現紅色雷射，約 1.5 秒後開槍——躲到牆後就能避開。',
};
for (const k in RT_TRAIT) if (EDEF[k]) EDEF[k].rt = RT_TRAIT[k];
const LIMB = { arm: '手臂', leg: '腿', torso: '軀幹' };

let G = null, fireTex = null, EIDN = 0, TIDN = 0;
const HAZ = [], LOBS = [], MARKS = [];
export function initEnemies(g) {
  G = g; fireTex = new THREE.TextureLoader().load('assets/fire.webp'); fireTex.colorSpace = THREE.SRGBColorSpace; fireTex.repeat.set(.25, .5);
}
const blkVault = (x, z) => !G.inb(x, z) || (G.SOLID[G.I(x, z)] === 1 && G.OPQ[G.I(x, z)] === 1);   // 獵食者：只有牆和關著的門擋得住
export const negStatus = () => { const P = G.P; return !!(P.bleed || P.hurtLimb || P.dazeT > 0 || P.infect >= 25 || P.burnT > 0); };

/* ---------------- 生成與模型 ---------------- */
const ZC = [[0x4a4a3e, 0x2a2a30], [0x6a2a24, 0x30302c], [0x3a4a5a, 0x222428], [0x8a8070, 0x3a3428], [0x2a3a2a, 0x2a2622], [0x7a7a80, 0x1a1a22]];
export function spawnEnemy(type, x, z, opt = {}) {
  const def = EDEF[type] || EDEF.infected, t = RT[type] || RT.infected, a = Math.random() * 6.283;
  const e = { type, t, def, name: def.name, x, z, hp: def.hp, mhp: def.hp, fx: Math.cos(a), fz: Math.sin(a), r: t.r || .22, isZ: !t.human,
    state: opt.state || (t.human || t.ambush || t.lob ? 'idle' : Math.random() < .35 ? 'wander' : 'idle'),
    cd: 0, windup: 0, stag: 0, path: null, pathT: 0, think: Math.random() * .3, tgt: null, lostT: 0, aimT: 0, wanderT: 0, groanT: rnd(2, 8),
    dead: false, deadT: 0, alert: 0, mag: t.gun ? t.gun.cap : 0, relT: 0, shotQ: 0, shotT: 0, shotN: 0, armor: t.armor || 0, lockT: 0,
    strafe: 1, strafeT: 0, blk: t.vault ? blkVault : null, variant: opt.variant ?? (def.img.length > 1 ? (Math.random() * def.img.length | 0) : 0), moveSpeed: 0, id: opt.id ?? ++EIDN };
  e.mesh = buildModel(e); G.scene.add(e.mesh); e.bar = makeBar(e);
  G.Z.push(e); return e;
}
function buildModel(e) {
  const T = e.type, c = ZC[Math.random() * ZC.length | 0];
  const o = {
    infected: { pants: c[1], shirt: c[0], skin: 0x9aa08a, hair: 0x2a2620, blood: true, longHair: e.variant === 1, rig: true, model: e.variant === 1 ? 'female_b' : 'male_a', veins: true },
    feral: { pants: 0x6a4038, shirt: 0x7a4a44, skin: 0x9a6a60, hair: 0x5a3030, blood: true, rig: true, model: 'male_a', veins: true, spikes: true },
    experiment: { pants: 0x3a3a2e, shirt: 0x7a4a44, skin: 0x8a5a50, hair: 0x5a3030, blood: true, rig: true, model: 'brute', veins: true, tw: 1.4, td: 1.4, hump: true, bones: { upperarm_r: 1.7 } },
    harvester: { pants: 0x3a3a34, shirt: 0x4a4a48, skin: 0xa09a98, hair: 0x3a3a3a, blood: true, rig: true, model: 'thin', veins: true, tw: .82, armW: .72, mask: 0x3a3a38, bones: { upperarm_l: 1.25, upperarm_r: 1.25 } },
    incubator: { pants: 0x5a3a34, shirt: 0x8a5a52, skin: 0x9a6a60, hair: 0x4a2a28, blood: true, rig: true, model: 'fat', veins: true, tw: 1.35, td: 1.6, belly: 1.5, sacs: true },
    knife: { pants: 0x2a2a2e, shirt: 0x4a4038, skin: 0xd8b49a, hair: 0x2a1a10, knife: true, rig: true, model: 'male_a' },
    pistol: { pants: 0x3a4250, shirt: 0x4a5040, skin: 0xd8b49a, hair: 0x2a1a10, gun: true, rig: true, model: 'male_b' },
    shotgun: { pants: 0x2a2620, shirt: 0x3a3028, skin: 0xc8a48a, hair: 0x1a1410, gun: true, rig: true, model: 'male_b' },
    owlchief: { pants: 0x2a2420, shirt: 0x4a3426, skin: 0xd0a88a, hair: 0x1a1410, gun: true, rig: true, model: 'boss', vest: 0x3a2a1e },
    arsonist: { pants: 0x3a4048, shirt: 0x4a4436, skin: 0xe0b89c, hair: 0x5a3a24, longHair: true, rig: true, model: 'female_b', bottle: true },
    oldhunter: { pants: 0x4a4434, shirt: 0x5a5440, skin: 0xc8a088, hair: 0x9a9690, gun: true, rig: true, model: 'hunter', hat: 0x4a3a28 },
  }[T] || {};
  const g = G.makeHuman(o), d = g.userData;
  if (d.gun) d.gun.userData.wid = { pistol: 'sw_model500', owlchief: 'pistol', shotgun: 'remington870', oldhunter: 'win_model70' }[T];   // 新身體拿的槍（src/body.js 的 GUNS）
  const add = (w, h, dd, col, x, y, z, par, em) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), new THREE.MeshStandardMaterial(em ? { color: col, emissive: em, emissiveIntensity: 2.5 } : { color: col, roughness: .85 })); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };
  if (d.gun && (T === 'pistol' || T === 'owlchief')) d.gun.scale.z = .3;
  if (T === 'shotgun') d.gun.scale.z = .85;
  if (T === 'experiment') { g.scale.setScalar(1.45); d.torso.scale.set(1.5, 1.1, 1.5); d.armR.scale.set(2.4, 1.25, 2.4); add(.34, .26, .3, 0x6a3a34, 0, 1.42, -.1, d.body); }
  if (T === 'harvester') { d.armL.scale.set(.8, 2.1, .8); d.armR.scale.set(.8, 2.1, .8); d.torso.scale.x = .8; add(.27, .32, .29, 0x3a3a38, 0, 1.66, -.02, d.body); }
  if (T === 'incubator') { d.torso.scale.set(1.6, 1.2, 1.9); d.sac = [add(.3, .3, .3, 0x9a5a4a, .12, 1.25, .2, d.body), add(.22, .22, .22, 0x8a4a40, -.15, 1.05, .18, d.body)]; }
  if (T === 'feral') { g.scale.setScalar(.95); for (let i = 0; i < 3; i++) add(.05, .22, .05, 0x5a3430, 0, 1.15 + i * .12, -.15, d.body).rotation.x = -.6; }
  if (T === 'oldhunter') { add(.4, .03, .4, 0x4a3a28, 0, 1.78, 0, d.body); add(.25, .11, .27, 0x4a3a28, 0, 1.84, 0, d.body); }
  if (T === 'owlchief') { add(.46, .52, .27, 0x3a2a1e, 0, .74, -.01, d.body); g.scale.setScalar(1.06); }
  if (T === 'arsonist') { add(.07, .18, .07, 0x3a6a30, 0, -.76, .05, d.armR); add(.04, .06, .04, 0xffa040, 0, -.64, .05, d.armR, 0xff6010); }
  return g;
}
const barGeo = new THREE.PlaneGeometry(1, 1);
function makeBar(e) {
  const g = new THREE.Group(), mat = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthTest: false, depthWrite: false, toneMapped: false });
  const bg = new THREE.Mesh(barGeo, mat(0x000000, .65)), fg = new THREE.Mesh(barGeo, mat(e.def.boss ? 0xe09040 : 0xd03028, .95));
  bg.scale.set(.62, .075, 1); fg.scale.set(.58, .045, 1); fg.position.z = .002; bg.renderOrder = 998; fg.renderOrder = 999;
  g.add(bg, fg); g.visible = false; g.userData.fg = fg; G.scene.add(g); return g;
}

/* ---------------- 察覺 ---------------- */
function alertTo(o, x, z) { if (o.dead || o.state === 'chase') return; o.state = 'investigate'; o.tgt = [x + rnd(-1, 1), z + rnd(-1, 1)]; o.path = null; o.pathT = 0; }
export function hearNoise(e, x, z, r) { const d = Math.hypot(e.x - x, e.z - z); if (d > r * (e.t.hear || 1)) return; if (e.state !== 'chase') alertTo(e, x, z); }
export function provoke(e) { if (!e.dead) engage(e); }
function engage(e) {
  const P = G.P, first = e.state !== 'chase';
  e.state = 'chase'; e.tgt = [P.x, P.z]; e.lostT = 0; e.alert = 1;
  if (!first) return;
  if (G.visibleAt(e.x, e.z)) G.log(`${e.name}發現你了。`, '#e06a5a');
  if (e.isZ && e.type !== 'incubator') G.groan(1, e.x, e.z);
  if (e.t.human) for (const o of G.Z) if (o !== e && o.t.human && Math.hypot(o.x - e.x, o.z - e.z) < 7) alertTo(o, P.x, P.z);   // 喊同伴
  if (e.t.radio && !e.radioed) radio(e);
}
function radio(e) {
  const P = G.P; e.radioed = true;
  G.play('boss_in', .9); G.play('radio', 1, e.x, e.z, { range: 40, delay: 1.4 });
  G.log(`${e.name}按下對講機：「都過來，人在這裡。」`, '#e0a46a');
  for (const o of G.Z) if (o !== e && o.t.human) alertTo(o, P.x, P.z);
  const pool = ['knife', 'pistol', 'shotgun', 'oldhunter', 'arsonist']; let n = 0;
  for (let k = 0; k < 120 && n < e.t.reinf; k++) {
    const a = Math.random() * 6.283, r = rnd(3, 7), cx = Math.floor(e.x + Math.cos(a) * r), cz = Math.floor(e.z + Math.sin(a) * r), x = cx + .5, z = cz + .5;
    if (G.solidAt(cx, cz) || G.visibleAt(x, z) || Math.hypot(x - P.x, z - P.z) < 4 || !G.astar(e.x, e.z, x, z)) continue;
    alertTo(spawnEnemy(pool[Math.random() * pool.length | 0], x, z, { state: 'idle' }), P.x, P.z); n++;
  }
  if (n) G.log(`街角傳來雜亂的腳步聲——增援來了。（${n} 人）`, '#e06a5a');
}
function think(e, d, dx, dz) {
  const P = G.P, t = e.t;
  let R = t.sight * (e.state === 'idle' ? .8 : e.state === 'chase' ? 1.4 : 1);
  if (G.pLit()) R *= 1.5; if (G.flOn() && (-dx * P.fx - dz * P.fz) / d > .7) R = Math.max(R, 13); if (P.sneak || P.sleep) R *= .6;   // 躺著睡覺的人跟潛行一樣不顯眼（T-024）
  const inCone = (dx * e.fx + dz * e.fz) / d > -.2 || d < 1.2;
  const vis = d < R && inCone && G.los(e.x, e.z, P.x, P.z);
  if (vis) {
    if (e.state === 'chase') { e.tgt = [P.x, P.z]; e.lostT = 0; }
    else {
      e.alert += .25 * (t.human ? 2.2 : 3.5) * Math.max(.25, 1.3 - d / R) * (t.confirm && d > t.confirm ? .5 : 1);
      if (e.alert >= 1) engage(e); else if (e.alert > .3) { e.fx = dx / d; e.fz = dz / d; }
    }
  } else {
    e.alert = Math.max(0, e.alert - .08);
    if (e.state === 'chase') { e.lostT += .25; if (e.lostT > (t.human ? 8 : 5)) e.state = 'investigate'; }
  }
  e.sees = vis && e.state === 'chase';
  if (!e.sk && e.stag <= 0 && !(e.windup > 0) && !(e.aimT > 0) && !(e.shotQ > 0) && !(e.lockT > 0) && (e.sees || (e.state === 'chase' && SK[e.type]?.some(s => s.react)))) trySkill(e, d, dx, dz);
  if ((e.state === 'chase' || e.state === 'investigate') && e.tgt) {
    const [tx, tz] = e.sees ? [P.x, P.z] : e.tgt;
    // 直線「走得過去」才直衝；看得到但中間有車、櫃台、家具擋著時，改用 A* 繞路
    e.forceA = Math.max(0, (e.forceA || 0) - .25);
    if (!e.forceA && walkClear(e, tx, tz)) e.path = [[tx, tz]];
    else if ((e.pathT -= .25) <= 0 || !e.path || e.path.length === 1 && !e.forceA) { const pth = G.astar(e.x, e.z, tx, tz, navBlk(e)); e.pathT = .75; if (pth) e.path = pth; else if (!e.forceA) e.path = null; }
  }
}

// 用身體寬度檢查一段直線上有沒有擋路的格子（看得到不代表走得過去）
function walkClear(e, tx, tz) {
  const solid = navBlk(e), dx = tx - e.x, dz = tz - e.z, L = Math.hypot(dx, dz), n = Math.ceil(L / .15), r = e.r * .9, tcx = Math.floor(tx), tcz = Math.floor(tz);
  for (let i = 1; i <= n; i++) { const x = e.x + dx * i / n, z = e.z + dz * i / n;
    for (const [ox, oz] of [[r, r], [r, -r], [-r, r], [-r, -r]]) { const cx = Math.floor(x + ox), cz = Math.floor(z + oz); if (cx === tcx && cz === tcz) continue; if (solid(cx, cz)) return false; } }
  return true;
}
/* ---------------- 攻擊 ---------------- */
function injure(part) {
  const P = G.P; part = part || ['arm', 'leg', 'torso'][Math.random() * 3 | 0]; P.hurtLimb = part;
  G.log(`你的${LIMB[part]}受了重傷。（打開背包用夾板固定）`, '#e06a5a');
}
function startBleed() { const P = G.P; if (P.bleed) return; P.bleed = 1; P.bleedT = 1.5; G.log('傷口在流血。打開背包用繃帶包紮。', '#e06a5a'); }
function meleeHit(e, d) {
  const t = e.t, m = t.melee, P = G.P, fr = t.frenzy && negStatus();
  e.cd = m.cd * (fr ? .5 : 1);
  if (d > m.reach + .15 || (m.reach > 1.2 && !G.los(e.x, e.z, P.x, P.z))) { if (G.visibleAt(e.x, e.z)) G.log(`${e.name}撲了個空。`); return; }
  const dbl = m.dbl && negStatus(), dm = rint(...e.def.dmg) * (dbl ? 2 : 1);
  G.play(m.hit, 1, e.x, e.z);
  G.hurt(dm, dbl ? `${e.name}看準你的傷口，狠狠補上一刀。` : HITMSG[e.type] || `${e.name}打中了你。`);
  if (m.bleed || (t.bite && Math.random() < t.bite)) startBleed();
  if (t.infect) P.infect = Math.min(100, P.infect + t.infect);
  if (m.injure) injure();
  if (m.daze) { P.dazeT = m.daze; G.log('重擊震得你眼前發黑，腳步不穩。', '#e06a5a'); }
}
function startAim(e, d) {
  const g = e.t.gun; e.aimT = g.aim * (d < 3 ? .8 : 1);
  if (G.visibleAt(e.x, e.z) && (e.warnT || 0) <= 0) { e.warnT = 4; G.log(g.laser ? `${e.name}的槍口對準了你——快躲到掩體後面！` : `${e.name}舉槍瞄準你——`, '#e06a5a'); }
}
function startReload(e) { const g = e.t.gun; e.relT = g.rl; G.play(g.rlSnd, .8, e.x, e.z, { delay: .1, range: 14 }); if (G.visibleAt(e.x, e.z)) G.log(`${e.name}正在裝填。`, '#9fc7e0'); }
function enemyShot(e, d) {
  const g = e.t.gun, P = G.P; e.mag--; e.shotQ--; e.shotN++;
  G.play(g.snd, 1, e.x, e.z, { range: 34, jit: .06 }); G.makeNoise(e.x, e.z, g.noise, e); G.muzzle(e.x + e.fx * .45, e.z + e.fz * .45);
  let p = g.hit[Math.max(1, Math.ceil(d))] ?? g.hit.d; if (e.shotN > 1) p -= .15;
  if (P.moveSpeed > 1.3) p *= .7; else if (P.moveSpeed > .6) p *= .88;
  const ok = G.los(e.x, e.z, P.x, P.z) && d <= g.range * 1.25;
  if (g.pel) {
    let n = 0, dm = 0; for (let i = 0; i < g.pel; i++) if (ok && Math.random() < p) { n++; dm += rint(...e.def.dmg); }
    for (let i = 0; i < 4; i++) G.tracer(e.x, e.z, P.x + rnd(-.5, .5), P.z + rnd(-.5, .5), 0xffa070);
    if (n) { G.hurt(dm, `${e.name}的霰彈打中你 ${n} 顆。`); if (Math.random() < g.injure) injure(Math.random() < .5 ? 'arm' : 'leg'); } else G.log('霰彈從你身邊掃過去。');
  } else {
    const hit = ok && Math.random() < p;
    G.tracer(e.x, e.z, P.x + (hit ? 0 : rnd(-.7, .7)), P.z + (hit ? 0 : rnd(-.7, .7)), 0xffa070);
    if (hit) G.hurt(rint(...e.def.dmg), `${e.name}${e.shotN > 1 ? '的第二槍' : ''}打中了你。`); else if (e.shotN === 1) G.log('子彈擦過你身邊。');
  }
  if (e.shotQ > 0) { e.shotT = .2; return; }
  if (e.mag <= 0) startReload(e);
  else { const fast = g.fast && Math.random() < g.fast; e.cd = fast ? .35 : g.cd; if (g.cyc && !fast) G.play(g.cyc, .7, e.x, e.z, { delay: .35, range: 14 }); }
}
function addMark(x, z, col, r) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * .78, r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .04, z); m.userData = { id: ++TIDN, kind: 'ring', p: { r, col } }; G.scene.add(m); MARKS.push(m); return m;
}
function dropMark(m) { if (!m) return; G.scene.remove(m); m.geometry.dispose(); m.material.dispose(); const i = MARKS.indexOf(m); if (i >= 0) MARKS.splice(i, 1); }
function startLock(e) {
  const P = G.P, L = e.t.lob; e.lockT = L.lock;
  if (L.fire) { e.lockX = Math.floor(P.x) + .5; e.lockZ = Math.floor(P.z) + .5; } else { e.lockX = P.x; e.lockZ = P.z; }
  e.mark = addMark(e.lockX, e.lockZ, L.fire ? 0xff5020 : 0x80ff40, L.fire ? .62 : 1.1);
  G.log(L.fire ? `${e.name}點燃了燃燒瓶，盯著你腳下——快離開那裡！` : `${e.name}的身體鼓脹起來，鎖定了你的位置——快離開那裡！`, '#e06a5a');
}
function throwLob(e) {
  const L = e.t.lob; e.cd = L.cd;
  G.play(L.fire ? 'molo_throw' : 'inc_throw', 1, e.x, e.z);
  const m = new THREE.Mesh(new THREE.SphereGeometry(L.fire ? .07 : .12, 8, 6), new THREE.MeshStandardMaterial(L.fire ? { color: 0x3a6a30, emissive: 0xff6010, emissiveIntensity: 2 } : { color: 0x7a8a40, emissive: 0x405010, emissiveIntensity: .8 }));
  G.scene.add(m); LOBS.push({ m, ax: e.x, az: e.z, bx: e.lockX, bz: e.lockZ, t: 0, T: .75, fire: L.fire, mark: e.mark, src: e }); e.mark = null;
  G.onHaz?.('lob', [e.x, e.z, e.lockX, e.lockZ, L.fire ? 1 : 0]);
}
// 連線：隊友畫面上只有拋物線動畫，落地效果等房主通知
export function lobVis(ax, az, bx, bz, fire) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(fire ? .07 : .12, 8, 6), new THREE.MeshStandardMaterial(fire ? { color: 0x3a6a30, emissive: 0xff6010, emissiveIntensity: 2 } : { color: 0x7a8a40, emissive: 0x405010, emissiveIntensity: .8 }));
  G.play(fire ? 'molo_throw' : 'inc_throw', 1, ax, az, { local: 1 });
  G.scene.add(m); LOBS.push({ m, ax, az, bx, bz, t: 0, T: .75, fire, mark: null, src: null, vis: true });
}

/* ---------------- 地面危險：火、腐殖 ---------------- */
function fireSprite(h, cx, cz) {
  const tex = fireTex.clone(); tex.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: new THREE.Color(1.6, 1.4, 1.2) }));
  m.position.set(cx + .5, .42, cz + .5); m.userData.ph = Math.random() * 8; G.scene.add(m); h.sprites.push(m);
}
export function landFire(x, z, src, vis, handled) {   // vis：隊友端只畫效果；handled：房主已經替這位隊友算過落地傷害
  const P = G.P, cx = Math.floor(x), cz = Math.floor(z);
  if (!vis) { G.onHaz?.('fire', [x, z, P.remote ? P.id : 0]); G.play('molo_hit', 1, x, z, { range: 28 }); G.makeNoise(x, z, 8, src); } else G.play('molo_hit', 1, x, z, { range: 28, local: 1 });
  const h = { k: 'fire', cells: [[cx, cz]], t: 0, sprites: [], spread: false, round: 0 };
  fireSprite(h, cx, cz);
  h.light = { x: cx + .5, y: .8, z: cz + .5, col: new THREE.Color(1, .55, .2), int: 12, range: 5, k: 'fire', ph: Math.random() * 6 }; G.LIGHTS.push(h.light);
  for (const u of [P, ...(G.isClient ? [] : G.Z)]) { if (u.dead || Math.floor(u.x) !== cx || Math.floor(u.z) !== cz) continue; const dm = rint(15, 25); u.fireKey = cx + ',' + cz; if (vis && handled) continue; if (u === P) { G.hurt(dm, '燃燒瓶在你腳邊炸開，火舌捲上身。'); P.burnT = 2; } else G.damage(u, dm, 0, 0); }
  HAZ.push(h);
}
export function landGoo(x, z, src, vis, handled) {
  const P = G.P; if (!vis) G.onHaz?.('goo', [x, z, P.remote ? P.id : 0]); G.play('inc_fall', 1, x, z, vis ? { local: 1 } : undefined); G.play('acid', .7, x, z, { delay: .15, local: vis ? 1 : 0 });
  if (!(vis && handled) && Math.hypot(P.x - x, P.z - z) < 1.1) { G.hurt(rint(...EDEF.incubator.dmg), '腐殖囊在你身邊炸開，黏液灼燒著皮膚。'); P.infect = Math.min(100, P.infect + 5); if (Math.random() < .35) injure('torso'); }
  const m = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), new THREE.MeshStandardMaterial({ color: 0x4a6018, emissive: 0x1a3004, emissiveIntensity: .5, transparent: true, opacity: .6, roughness: .2, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, .03, z); G.scene.add(m);
  HAZ.push({ k: 'goo', x, z, r: 1.1, t: 0, m });
}
export const inGoo = () => HAZ.some(h => h.k === 'goo' && Math.hypot(G.P.x - h.x, G.P.z - h.z) < h.r);
function updateHazards(dt) {
  const P = G.P;
  for (let i = LOBS.length - 1; i >= 0; i--) {
    const l = LOBS[i]; l.t += dt; const k = Math.min(1, l.t / l.T);
    l.m.position.set(l.ax + (l.bx - l.ax) * k, .9 + 2.4 * k * (1 - k), l.az + (l.bz - l.az) * k); l.m.rotation.x += dt * 12;
    if (k >= 1) { G.scene.remove(l.m); dropMark(l.mark); LOBS.splice(i, 1); if (!l.vis) (l.fire ? landFire : landGoo)(l.bx, l.bz, l.src); }
  }
  for (let i = HAZ.length - 1; i >= 0; i--) {
    const h = HAZ[i]; h.t += dt;
    if (h.k === 'fire') {
      // 舊版：落地單格 → 下一輪蔓延成十字 → 再維持一輪後一起熄滅；一輪換算成 3 秒
      if (!h.spread && h.t >= 3) { h.spread = true; const [x0, z0] = h.cells[0]; for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = x0 + ox, z = z0 + oz; if (!G.inb(x, z) || G.opaqueAt(x, z)) continue; h.cells.push([x, z]); fireSprite(h, x, z); } }
      const round = h.t >= 6 ? 2 : h.t >= 3 ? 1 : 0, tick = round > h.round; h.round = round;
      for (const u of [P, ...(G.isClient ? [] : G.Z)]) {
        if (u.dead) continue; const cx = Math.floor(u.x), cz = Math.floor(u.z), on = h.cells.some(c => c[0] === cx && c[1] === cz), key = on ? cx + ',' + cz : null;
        if (on) { if (u.fireKey !== key || tick) { if (u === P) { G.hurt(15, tick ? '火焰還在燒，你被燙傷了。' : '你踩進火裡。'); P.burnT = 2; } else G.damage(u, 15, 0, 0); } u.fireKey = key; }
        else if (h.cells.some(c => u.fireKey === c[0] + ',' + c[1])) u.fireKey = null;
      }
      h.light.int = h.t > 5.4 ? 12 * (6 - h.t) / .6 : 12;
      if (h.t >= 6) { for (const s of h.sprites) { G.scene.remove(s); s.material.map.dispose(); s.material.dispose(); s.geometry.dispose(); } G.LIGHTS.splice(G.LIGHTS.indexOf(h.light), 1); HAZ.splice(i, 1); for (const u of [P, ...G.Z]) u.fireKey = null; }
    } else if (h.k === 'goo') {
      if (Math.hypot(P.x - h.x, P.z - h.z) < h.r) P.infect = Math.min(100, P.infect + 2 * dt);
      h.m.material.opacity = .6 * Math.min(1, (6 - h.t) / 1.5);
      if (h.t >= 6) { G.scene.remove(h.m); h.m.geometry.dispose(); h.m.material.dispose(); HAZ.splice(i, 1); }
    }
  }
}


/* ================= 門：感染者撞門、人類開門 ================= */
const BASH = { infected: { cd: 1.3, dmg: 14 }, feral: { cd: .7, dmg: 18 }, experiment: { cd: 1.5, dmg: 70 }, harvester: { cd: 1.2, dmg: 24 }, incubator: { cd: 1.6, dmg: 8 } };
const DOOR_HP = { door: 110, auto: 35, shutter: 500 };
// 打不破的門（主人 2026-12-17 定案，docs/DESIGN.md「打不打得破，看門就知道」）：寫在地圖資料的 tough（tools/hotel/spec.cjs）——iron 鐵門、jam 裡面用家具頂住的木門、wreck 卡死的；沒寫的木門和玻璃都打得破。玩家、感染者都一樣。
export const doorTough = d => d.o.variant === 'shutter' || !!d.o.tough;
const doorHeld = d => doorTough(d) && !!d.o.locked;   // 又鎖著又打不破：誰都過不去
// 預留（主人 2026-12-17：201、206 之後要能真的打破、有後果）：把地圖裡那扇門的 tough 拿掉就打得破，破掉的那一刻呼叫 FORCED['201'](門, 誰撞的；玩家打的是 null)
export const FORCED = {};
const TOUGH = { iron: '這是鐵門，只留下一道白痕。打不破。', jam: '裡面用家具頂死了，這樣打不開。', wreck: '整扇門卡死了，打不開。' };
// 打在打不破的門上：馬上說原因（第一下就說，之後隔一陣子才再說）；頂住的門會裂得更開
export function toughHit(d) {
  const now = performance.now(); if (d.o.tough === 'jam' && !d.cracked) { d.cracked = true; G.doorLook(d); d.toughAt = 0; }
  if (now - (d.toughAt || -1e9) > 6000 && Math.hypot(G.P.x - d.x - .5, G.P.z - d.y - .5) < 12) { d.toughAt = now; G.log(d.o.toughText || TOUGH[d.o.tough] || TOUGH.iron, '#e0a46a'); }
}
// 打在門上是什麼聲音：玻璃、鐵、被家具頂住的木門、一般木門
const hitSnd = d => d.o.variant === 'auto' ? 'glass_hit' : d.o.tough === 'iron' || d.o.variant === 'shutter' ? 'iron_hit' : d.o.tough === 'jam' ? 'jam_crack' : 'wood_hit';
// 打中窗戶（'p'）或門（'d'）：i 是 PANES、DOORS 裡的第幾個；只在房主（單人就是自己）處理，隊友送 ['brk', …] 過來
export function hitThing(k, i, dmg) {
  if (k === 'p') { const p = G.PANES[i]; if (!p || p.broken) return; p.hp -= dmg; if (p.hp <= 0) breakPane(p); else G.play('glass_hit', .5, p.x + .5, p.y + .5, { range: 14 }); return; }
  const d = G.DOORS[i]; if (!d || d.open || d.broken) return; const cx = d.x + .5, cz = d.y + .5, glass = d.o.variant === 'auto';
  if (doorTough(d)) { G.play(hitSnd(d), .9, cx, cz, { range: 24 }); G.makeNoise(cx, cz, 7, null); toughHit(d); return; }
  d.hp ??= DOOR_HP[d.o.variant] ?? 110; d.hp -= dmg; d.shakeT = .3; G.play(hitSnd(d), .9, cx, cz, { range: 24 }); G.makeNoise(cx, cz, 7, null);
  if (d.hp <= 0) breakDoor(d, null);
}
export function breakPane(p, vis) {
  if (p.broken) return; G.paneBroken(p); if (vis) return;
  const cx = p.x + .5, cz = p.y + .5; G.play('glass', 1, cx, cz, { range: 30 }); G.makeNoise(cx, cz, 10, null); G.decal('glass', p.ix ?? cx, p.iz ?? cz);
  if (Math.hypot(G.P.x - cx, G.P.z - cz) < 12) G.log('窗戶玻璃碎了一地。', '#c0b0a0');
}
// 敵人的子彈、長肢體、噴出來的東西穿過玻璃：玻璃會破
const shatter = (x, z, tx, tz) => { if (!G.isClient && G.los(x, z, tx, tz)) for (const g of G.glassOn(x, z, tx, tz)) { const i = G.PANES.indexOf(g); i >= 0 ? hitThing('p', i, 99) : hitThing('d', G.DOORS.indexOf(g), 99); } };
const closedDoorAt = (x, z) => { for (const d of G.DOORS) if (d.x === x && d.y === z) return d.open ? null : d; return null; };
// 尋路時把「關著的門」當成可以通過（到了門前再撞開或打開）；人類打不開上鎖的門
function navBlk(e) {
  if (e._nav) return e._nav; const base = e.blk || G.solidAt;
  return e._nav = (x, z) => { if (!base(x, z)) return false; const d = closedDoorAt(x, z); return !d || doorHeld(d) || (e.t.human && !!d.o.locked); };
}
export function doorAhead(e) {
  const tgt = e.path?.[0] || (e.sees ? [G.P.x, G.P.z] : e.tgt); if (!tgt) return null;
  let dx = tgt[0] - e.x, dz = tgt[1] - e.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  for (const k of [.35, .7]) { const d = closedDoorAt(Math.floor(e.x + dx * k), Math.floor(e.z + dz * k)); if (d) return doorHeld(d) ? null : d; }   // 鎖著的鐵門、頂住的門：撞不開，不去撞
  return null;
}
const pushOpen = (d, e) => { d.hp = null; d.open = true; d.a = d.a || 0; G.applyDoors(); G.play('iron_hit', 1, d.x + .5, d.y + .5, { range: 24 }); G.play('door_open', 1, d.x + .5, d.y + .5, { range: 20 }); G.makeNoise(d.x + .5, d.y + .5, 7, e); if (Math.hypot(G.P.x - d.x - .5, G.P.z - d.y - .5) < 12) G.log(`${d.o.name || '門'}被推開了！`, '#e06a5a'); };   // 沒鎖的鐵門：撞不破，但是會被推開
function doorWork(e, d, dt) {
  const cx = d.x + .5, cz = d.y + .5; e.fx = cx - e.x; e.fz = cz - e.z;
  if (e.t.human) {
    if (d.o.locked) return; e.doorT = (e.doorT || 0) + dt;
    if (e.doorT > .7) { e.doorT = 0; d.open = true; d.a = d.a || 0; G.applyDoors(); G.play('door_open', .9, cx, cz, { range: 16 }); if (Math.hypot(G.P.x - cx, G.P.z - cz) < 9) G.log(`有人推開了${d.o.name || '門'}。`, '#e0a46a'); }
    return;
  }
  e.bashAnim = .3; e.bashT = (e.bashT ?? .3) - dt; if (e.bashT > 0) return;
  const B = BASH[e.type] || BASH.infected, glass = d.o.variant === 'auto'; e.bashT = B.cd;
  d.hp ??= DOOR_HP[d.o.variant] ?? 110; d.hp -= B.dmg; d.shakeT = .3;
  G.play(glass || d.o.tough ? hitSnd(d) : 'door_bang', 1, cx, cz, { range: 24 }); G.makeNoise(cx, cz, 7, e);
  if (!d.warned && Math.hypot(G.P.x - cx, G.P.z - cz) < 10) { d.warned = true; G.log(`有東西在撞${d.o.name || '門'}……`, '#e0a46a'); }
  if (d.hp <= 0) doorTough(d) ? pushOpen(d, e) : breakDoor(d, e);
}
export function breakDoor(d, e, vis) {
  const cx = d.x + .5, cz = d.y + .5, glass = d.o.variant === 'auto';
  d.open = true; d.broken = true; d.a = 1; G.applyDoors(); if (d.o.who && !vis) FORCED[d.o.who]?.(d, e);
  if (!vis) { G.play(glass ? 'glass' : 'crack', 1, cx, cz, { range: 30 }); G.makeNoise(cx, cz, 10, e); }
  if (d.mesh) { d.mesh.leaf.visible = false; if (G.indoor && !glass) G.doorWreck(d); else if (!glass) { const b = new THREE.Mesh(new THREE.BoxGeometry(.85, .05, .45), new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: .9 })); b.position.set(cx + rnd(-.2, .2), .03, cz + rnd(-.2, .2)); b.rotation.y = rnd(0, 3); b.castShadow = true; G.scene.add(b); } }
  if (glass && !vis) G.decal('glass', cx, cz);
  if (Math.hypot(G.P.x - cx, G.P.z - cz) < 12) G.log(glass ? (e ? `玻璃門被撞得粉碎！` : '玻璃門碎了一地！') : `${d.o.name || '門'}被${e ? '撞' : '打'}爛了！`, '#e06a5a');
}

/* ================= 玩家受控狀態 ================= */
function knockdown(t, msg) { const P = G.P; P.downT = Math.max(P.downT || 0, t); P.healT = 0; P.burst = 0; G.play('thud', 1); G.shake(.25); if (msg) G.log(msg, '#e06a5a'); }
function knockback(dx, dz, dist) { const l = Math.hypot(dx, dz) || 1; G.moveUnit(G.P, dx / l * dist, dz / l * dist); }
const inCone = (e, s, x, z, r, ang) => { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d > r) return false; if (d < .3) return true; return (dx * s.ax + dz * s.az) / d > Math.cos(ang); };
const inLine = (e, s, x, z, len, w) => { const dx = x - s.ox, dz = z - s.oz, along = dx * s.ax + dz * s.az, side = Math.abs(-dx * s.az + dz * s.ax); return along > -.3 && along < len + .3 && side < w / 2 + .2; };

/* ================= 預警範圍（地上的紅色區域） ================= */
const TELES = [];
// 連線：地面預警（紅色範圍、鎖定圈）的形狀，給隊友的畫面照著畫
export function markerGeo(kind, p) {
  let geo;
  if (kind === 'ring') { geo = new THREE.RingGeometry(p.r * .78, p.r, 40); geo.rotateX(-Math.PI / 2); return geo; }
  if (kind === 'line') { geo = new THREE.PlaneGeometry(p.len, p.w); geo.translate(p.len / 2, 0, 0); }
  else if (kind === 'circle') geo = new THREE.CircleGeometry(p.r, 40);
  else geo = new THREE.CircleGeometry(p.r, 24, -p.ang, p.ang * 2);
  geo.rotateX(-Math.PI / 2); return geo;
}
export function markerList(near) {
  const out = [];
  for (const m of TELES) if (m.parent && near(m.position.x, m.position.z)) out.push({ i: m.userData.id, k: m.userData.kind, p: m.userData.p, x: +m.position.x.toFixed(2), z: +m.position.z.toFixed(2), ry: +m.rotation.y.toFixed(3) });
  for (const m of MARKS) if (m.parent && near(m.position.x, m.position.z)) out.push({ i: m.userData.id, k: 'ring', p: m.userData.p, x: +m.position.x.toFixed(2), z: +m.position.z.toFixed(2), ry: 0 });
  return out;
}
function tele(kind, e, s, p) {
  let geo;
  if (kind === 'line') { geo = new THREE.PlaneGeometry(p.len, p.w); geo.translate(p.len / 2, 0, 0); }
  else if (kind === 'circle') geo = new THREE.CircleGeometry(p.r, 40);
  else geo = new THREE.CircleGeometry(p.r, 24, -p.ang, p.ang * 2);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: p.col || 0xff3a1a, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.renderOrder = 5; m.userData = { e, s, kind, at: p.at, p: { len: p.len, w: p.w, r: p.r, ang: p.ang, col: p.col }, id: ++TIDN }; G.scene.add(m); TELES.push(m); placeTele(m); return m;
}
function placeTele(m) { const { e, s, kind, at } = m.userData; const x = at ? at[0] : kind === 'circle' ? e.x : e.x, z = at ? at[1] : e.z; m.position.set(x, .045, z); m.rotation.y = -Math.atan2(s.az, s.ax); }
function dropTele(m) { if (!m) return; m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); const i = TELES.indexOf(m); if (i >= 0) TELES.splice(i, 1); }

/* ================= 技能 ================= */
// 每招：name 招式名、min／max 發動距離、p 每 0.25 秒判定的機率、cd 冷卻、wind 蓄力（預警）秒數、
// tele 預警形狀、go 蓄力完成時、act 之後持續的動作（回傳 true 結束）
const sayLog = (e, txt) => { if (G.visibleAt(e.x, e.z) || Math.hypot(G.P.x - e.x, G.P.z - e.z) < 7) G.log(txt, '#ff9a6a'); };
function dash(e, s, dt, spd, onHit, onWall) {
  const sx = e.x, sz = e.z, step = spd * dt; G.moveUnit(e, s.ax * step, s.az * step); s.dist = (s.dist || 0) + step; e.moveSpeed = spd;
  const P = G.P; if (!s.hit && Math.hypot(P.x - e.x, P.z - e.z) < e.r + P.r + .15) { s.hit = true; onHit(); return true; }
  if (Math.hypot(e.x - sx, e.z - sz) < step * .35) { const d = closedDoorAt(Math.floor(e.x + s.ax * .5), Math.floor(e.z + s.az * .5)); if (d && s.smash && !doorHeld(d)) { doorTough(d) ? pushOpen(d, e) : breakDoor(d, e); return false; } onWall?.(); return true; }
  return s.dist >= s.max;
}
function gunShot(e, p, dmg, msg) { const P = G.P; shatter(e.x, e.z, P.x, P.z); const g = e.t.gun, ok = G.los(e.x, e.z, P.x, P.z) && Math.random() < p; G.play(g.snd, 1, e.x, e.z, { range: 34, jit: .06 }); G.makeNoise(e.x, e.z, g.noise, e); G.muzzle(e.x + e.fx * .45, e.z + e.fz * .45); G.tracer(e.x, e.z, P.x + (ok ? 0 : rnd(-.8, .8)), P.z + (ok ? 0 : rnd(-.8, .8)), 0xffa070); if (ok) G.hurt(dmg, msg); else G.log('子彈從你身邊擦過。'); return ok; }
const SK = {
  infected: [
    { id: 'grab', name: '撲抱', min: 0, max: 1.4, p: .3, cd: 7, wind: .5, tele: (e, s) => tele('line', e, s, { len: 1.5, w: .6 }), say: '張開雙臂撲了過來——',
      act(e, s, dt) {
        const P = G.P;
        if (!s.hold) return dash(e, s, dt, 4, () => { s.hold = true; s.bt = .7; P.grabT = 2.4; P.grabBy = e; G.hurt(rint(6, 9), '感染者撲上來死死抱住你！（左搖桿左右甩動掙脫，或直接開槍）'); G.play('bite', 1, e.x, e.z); }) && !s.hold;
        if (P.grabBy !== e || P.grabT <= 0 || e.stag > 0) { if (P.grabBy === e) { P.grabT = 0; P.grabBy = null; G.log('你掙脫了感染者。', '#9fc79a'); } return true; }
        const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; e.fx = dx / d; e.fz = dz / d; if (d > .5) G.moveUnit(e, dx / d * (d - .45), dz / d * (d - .45));
        if ((s.bt -= dt) <= 0) { s.bt = .8; G.hurt(rint(5, 8), '感染者死命往你脖子咬。'); P.infect = Math.min(100, P.infect + 2); G.play('bite', .8, e.x, e.z); }
        return false;
      } },
    { id: 'call', name: '嘶吼召集', min: 0, max: 8, p: .25, cd: 999, wind: .9, need: e => G.Z.some(o => o !== e && !o.dead && !o.t.human && o.state !== 'chase' && Math.hypot(o.x - e.x, o.z - e.z) < 10), say: '仰起頭，喉嚨裡擠出長長的嘶吼——',
      start: e => G.play('roar', 1, e.x, e.z, { range: 30, rate: rnd(.9, 1.1) }),
      go(e) { let n = 0; for (const o of G.Z) if (o !== e && !o.dead && !o.t.human && Math.hypot(o.x - e.x, o.z - e.z) < 10) { alertTo(o, G.P.x, G.P.z); n++; } G.makeNoise(e.x, e.z, 10, e); if (n) G.log(`附近有 ${n} 隻感染者被嘶吼聲吸引過來。`, '#e06a5a'); } },
  ],
  feral: [
    { id: 'pounce', name: '飛撲', min: 2.2, max: 5.5, p: .4, cd: 6, wind: .6, need: e => walkClear(e, G.P.x, G.P.z), tele: (e, s) => tele('line', e, s, { len: s.d0 + .8, w: .7 }), say: '伏低身體，後腿繃緊——',
      start: e => G.play('roar', .7, e.x, e.z, { rate: 1.6 }),
      act: (e, s, dt) => dash(e, s, dt, 7.5, () => { G.hurt(rint(25, 35), '獵食者整個撲上來，把你撞倒在地！'); knockdown(1.4); knockback(s.ax, s.az, .5); if (Math.random() < .5) startBleed(); }, () => { e.stag = .6; }) },
    { id: 'flurry', name: '連爪', min: 0, max: .95, p: .35, cd: 5, wind: .3, tele: (e, s) => tele('cone', e, s, { r: 1.1, ang: .9 }), say: '揚起兩隻前爪——',
      act(e, s, dt) { s.k = (s.k || 0) + dt; s.n ??= 0; if (s.k < .18) return false; s.k = 0; s.n++; const P = G.P; G.play('claw', .9, e.x, e.z, { rate: 1 + s.n * .1 });
        if (inCone(e, s, P.x, P.z, 1.15, .9)) { G.hurt(rint(9, 14), `獵食者連續撕抓（${s.n}/3）。`); if (s.n === 2) startBleed(); } return s.n >= 3; } },
  ],
  experiment: [
    { id: 'charge', name: '蓄力衝撞', min: 2.5, max: 7, p: .35, cd: 9, wind: 1.3, track: .9, tele: (e, s) => tele('line', e, s, { len: 6.2, w: 1.1 }), say: '壓低肩膀，地面被它踩得發顫——要衝過來了！',
      start: e => G.play('roar', 1, e.x, e.z, { range: 26, rate: .7 }),
      act: (e, s, dt) => { s.smash = true; return dash(e, s, dt, 6, () => { G.hurt(rint(45, 55), '巨噬者整個撞上來，你被撞飛出去！'); knockback(s.ax, s.az, 1.6); knockdown(2.2); G.P.dazeT = 2; }, () => { G.play('bang', 1, e.x, e.z); G.shake(.3); e.stag = 1.8; sayLog(e, '巨噬者一頭撞上障礙，暫時動不了——趁現在！'); }); } },
    { id: 'slam', name: '地裂踐踏', min: 0, max: 2.1, p: .3, cd: 8, wind: 1.1, tele: (e, s) => tele('circle', e, s, { r: 2.3 }), say: '高高舉起雙臂——',
      go(e) { const P = G.P, d = Math.hypot(P.x - e.x, P.z - e.z); G.play('boom', .8, e.x, e.z, { rate: 1.4 }); G.play('bang', 1, e.x, e.z); G.shake(.35); G.makeNoise(e.x, e.z, 9, e);
        if (d < 2.3) { G.hurt(rint(28, 38), '巨噬者重重踏地，衝擊把你震了出去。'); knockback(P.x - e.x, P.z - e.z, 1.2); P.dazeT = 2.5; if (d < 1.2) knockdown(1.2); } } },
  ],
  harvester: [
    { id: 'hook', name: '鉤拽', min: 2.6, max: 4.8, p: .35, cd: 7, wind: .75, track: .5, need: e => G.los(e.x, e.z, G.P.x, G.P.z), tele: (e, s) => tele('line', e, s, { len: 5, w: .45 }), say: '肢體像鞭子一樣甩向後方——',
      go(e, s) { const P = G.P; G.play('whoosh', 1, e.x, e.z); if (inLine(e, s, P.x, P.z, 5, .45) && G.los(e.x, e.z, P.x, P.z)) shatter(e.x, e.z, P.x, P.z); if (!inLine(e, s, P.x, P.z, 5, .45) || !G.los(e.x, e.z, P.x, P.z)) { sayLog(e, '收割者的肢體擦過你身邊。'); return; }
        const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); G.moveUnit(P, dx / d * (d - 1), dz / d * (d - 1)); G.hurt(rint(12, 18), '收割者的肢體勾住你，把你硬拖過去！'); P.dazeT = Math.max(P.dazeT, .8); G.play('flesh', 1); } },
    { id: 'sweep', name: '旋斬', min: 0, max: 1.9, p: .3, cd: 6, wind: .65, tele: (e, s) => tele('circle', e, s, { r: 2 }), say: '身體扭轉，肢體繞著它甩開——',
      go(e) { const P = G.P; G.play('whoosh', 1, e.x, e.z, { rate: .8 }); if (Math.hypot(P.x - e.x, P.z - e.z) < 2) { G.hurt(rint(20, 28), '收割者的旋斬劃開了你的身體。'); startBleed(); } } },
  ],
  incubator: [
    { id: 'spit', name: '孢子噴吐', min: 0, max: 3, p: .35, cd: 6, wind: .6, tele: (e, s) => tele('cone', e, s, { r: 3, ang: .45, col: 0x80ff40 }), say: '鼓起脖子，嘴裡溢出黃綠色的霧——',
      go(e, s) { const P = G.P; G.play('acid', .9, e.x, e.z); if (inCone(e, s, P.x, P.z, 3, .45) && G.los(e.x, e.z, P.x, P.z) && !G.glassOn(e.x, e.z, P.x, P.z).size) { G.hurt(rint(8, 12), '孢子噴在你臉上，嗆得你睜不開眼。'); P.infect = Math.min(100, P.infect + 8); P.dazeT = Math.max(P.dazeT, 1.2); } } },
  ],
  knife: [
    { id: 'lunge', name: '突刺', min: 1.4, max: 3.4, p: .4, cd: 5, wind: .35, need: e => walkClear(e, G.P.x, G.P.z), tele: (e, s) => tele('line', e, s, { len: s.d0 + .5, w: .5 }), say: '反手握刀，猛地往前一竄——',
      act: (e, s, dt) => dash(e, s, dt, 6, () => { G.play('knife', 1, e.x, e.z); G.hurt(rint(25, 32) * (negStatus() ? 2 : 1), '割喉者的刀一下捅進你身體。'); startBleed(); }) },
    { id: 'trip', name: '絆摔', min: 0, max: .95, p: .3, cd: 7, wind: .3, tele: (e, s) => tele('cone', e, s, { r: 1.1, ang: .7 }), say: '壓低重心——',
      go(e, s) { const P = G.P; G.play('whoosh', .8, e.x, e.z); if (inCone(e, s, P.x, P.z, 1.15, .7)) { G.hurt(rint(5, 8), '割喉者一腳掃過你的腳踝，你重重摔在地上。'); knockdown(1.3); } } },
  ],
  pistol: [
    { id: 'fan', name: '扇擊連射', min: 0, max: 4, p: .3, cd: 10, wind: .4, need: e => e.mag >= 3 && e.relT <= 0 && G.los(e.x, e.z, G.P.x, G.P.z), say: '左手掌連拍擊鎚——',
      act(e, s, dt) { s.k = (s.k ?? 0) - dt; if (s.k > 0) return false; s.k = .13; e.fx = G.P.x - e.x; e.fz = G.P.z - e.z; e.mag--; gunShot(e, .42, rint(...e.def.dmg), '快槍手的連射打中你。'); return e.mag <= 0 || (s.n = (s.n || 0) + 1) >= 4; } },
    { id: 'roll', name: '翻滾閃避', min: 0, max: 9, p: .5, cd: 6, wind: 0, react: true, need: e => G.aimTgt() === e && G.aimT() > .2,
      start(e, s) { const sd = Math.random() < .5 ? 1 : -1; s.ax2 = -s.az * sd; s.az2 = s.ax * sd; s.ax = s.ax2; s.az = s.az2; e.inv = true; G.play('whoosh', .7, e.x, e.z); },
      act: (e, s, dt) => { const done = dash(e, s, dt, 5, () => { }, null) || s.dist >= 1.6; if (done) e.inv = false; return done; }, say: '察覺你在瞄準，往旁邊一滾——' },
  ],
  shotgun: [
    { id: 'bash', name: '槍托重擊', min: 0, max: 1.3, p: .6, cd: 5, wind: .35, tele: (e, s) => tele('cone', e, s, { r: 1.4, ang: .6 }), say: '倒轉槍身——',
      go(e, s) { const P = G.P; G.play('fist', 1, e.x, e.z); if (inCone(e, s, P.x, P.z, 1.45, .6)) { G.hurt(rint(12, 18), '索命客用槍托砸在你臉上。'); knockback(P.x - e.x, P.z - e.z, 1.1); P.dazeT = Math.max(P.dazeT, 1.2); } } },
    { id: 'slug', name: '獨頭彈', min: 2.5, max: 7.5, p: .3, cd: 12, wind: 1.4, track: 1.1, need: e => G.los(e.x, e.z, G.P.x, G.P.z), tele: (e, s) => tele('line', e, s, { len: 8, w: .22 }), say: '退出霰彈、塞進一發獨頭彈，穩穩舉槍——',
      start: e => { e.relT = 0; G.play('sg_shell', .8, e.x, e.z); },
      go(e, s) { const P = G.P; e.mag = 0; const ok = inLine(e, s, P.x, P.z, 8, .22) && gunShot(e, .85, rint(45, 55), '獨頭彈正中你身體，衝擊把你打倒在地！'); if (ok) { knockdown(1); if (Math.random() < .4) injure(); } } },
  ],
  owlchief: [
    { id: 'nade', name: '手榴彈', min: 3, max: 7, p: .25, cd: 14, wind: .6, say: '拔掉保險插銷——',
      go(e) { const P = G.P; G.play('whoosh', .9, e.x, e.z); const bx = P.x + rnd(-.4, .4), bz = P.z + rnd(-.4, .4); G.onHaz?.('nade', [e.x, e.z, bx, bz]); nadeAdd(e.x, e.z, bx, bz, e); } },
  ],
  arsonist: [
    { id: 'wall', name: '火牆', min: 2, max: 5, p: .3, cd: 12, wind: .8, need: e => G.los(e.x, e.z, G.P.x, G.P.z), say: '把燃燒瓶往你們中間一甩——',
      tele: (e, s) => tele('line', e, s, { len: 3, w: .9, at: wallCells(e, s).mid }),
      start(e, s) { const w = wallCells(e, s); s.cells = w.cells; },
      go(e, s) { G.play('molo_hit', 1, e.x, e.z, { range: 28 }); addFire(s.cells.filter(([x, z]) => !G.solidAt(x, z))); } },
    { id: 'spray', name: '噴火', min: 0, max: 2.2, p: .35, cd: 7, wind: .5, tele: (e, s) => tele('cone', e, s, { r: 2.4, ang: .4 }), say: '舉起噴霧罐和打火機——',
      go(e, s) { const P = G.P; G.play('molo_throw', .9, e.x, e.z, { rate: .7 }); G.muzzle(e.x + s.ax, e.z + s.az); if (inCone(e, s, P.x, P.z, 2.4, .4) && G.los(e.x, e.z, P.x, P.z) && !G.glassOn(e.x, e.z, P.x, P.z).size) { G.hurt(rint(10, 16), '火舌捲過你的手臂和衣服。'); P.burnT = Math.max(P.burnT, 3); } } },
  ],
  oldhunter: [
    { id: 'leg', name: '瞄腿射擊', min: 3, max: 11, p: .25, cd: 12, wind: 1.8, track: 1.6, laser: true, need: e => G.los(e.x, e.z, G.P.x, G.P.z), say: '把槍口壓低，瞄準你的腿——',
      go(e) { if (gunShot(e, .75, rint(22, 30), '老獵人一槍打穿你的腿。')) { injure('leg'); G.P.rootT = Math.max(G.P.rootT || 0, .6); } } },
    { id: 'trap', name: '捕獸夾', min: 2, max: 9, p: .3, cd: 15, wind: 1, need: () => HAZ.filter(h => h.k === 'trap').length < 2, say: '蹲下來，在地上擺弄著什麼——',
      go(e, s) { for (const f of [.5, .4, .6, .3]) { const x = Math.floor(e.x + (G.P.x - e.x) * f), z = Math.floor(e.z + (G.P.z - e.z) * f); if (G.solidAt(x, z) || HAZ.some(h => h.k === 'trap' && h.cx === x && h.cz === z)) continue; addTrap(x, z); break; } } },
  ],
};
// 招式說明（第一次遇到時的介紹卡用）
export const MOVES = {
  infected: ['撕咬：貼身咬人，可能流血、感染', '撲抱：撲上來抱住你，不能移動並持續被咬；連按「近戰」或開槍掙脫', '嘶吼召集：引來附近的感染者；也會撞門'],
  feral: ['撲咬：極快的近身攻擊', '飛撲：伏低蓄力後直線撲來，命中會倒地', '連爪：貼身三連抓，第二下必定流血；能翻越矮障礙'],
  experiment: ['震盪重擊：兩格內重擊，暈眩', '蓄力衝撞：紅色長條預警後直線衝刺，撞到倒地並被撞飛；撞牆會自己暈住', '地裂踐踏：紅圈範圍內震傷、擊退，太近會倒地'],
  harvester: ['延伸撕裂：3 格內攻擊，必定重傷', '鉤拽：細長預警線，被勾中會拖到它身邊', '旋斬：周圍一圈範圍攻擊，必定流血'],
  incubator: ['腐殖囊：鎖定位置後投擲黏液', '孢子噴吐：前方扇形，感染＋暈眩', '臨死爆裂：死掉時會炸開，離遠一點'],
  knife: ['撕裂：每刀必定流血', '突刺：直線竄過來捅一刀', '絆摔：貼身掃腿，讓你倒地'],
  pistol: ['雙連射：3 格內連開兩槍', '扇擊連射：快速打空彈巢，準度低', '翻滾閃避：被你瞄準時會翻滾躲開，翻滾中打不到'],
  shotgun: ['霰彈：近距離極致命', '槍托重擊：貼身擊退＋暈眩', '獨頭彈：細紅線預警後遠距離重擊，命中倒地'],
  owlchief: ['雙發速射：每次兩槍', '手榴彈：落地後閃爍約 1.2 秒才爆炸，快跑出紅圈', '號令增援：對講機召來 3 名劫匪'],
  arsonist: ['燃燒瓶：鎖定腳下丟火', '火牆：在你和它之間點起一排火擋路', '噴火：近距離扇形燒傷'],
  oldhunter: ['精準射擊：紅色雷射瞄準後開槍', '瞄腿射擊：打中必定腿部重傷，暫時定住', '捕獸夾：在路上放夾子，踩到會受傷、腿傷並被夾住'],
};
for (const k in MOVES) if (EDEF[k]) EDEF[k].moves = MOVES[k];
function wallCells(e, s) { const P = G.P, mx = (e.x + P.x) / 2, mz = (e.z + P.z) / 2, px = -s.az, pz = s.ax; return { mid: [mx - px * 1.5, mz - pz * 1.5], cells: [-1, 0, 1].map(k => [Math.floor(mx + px * k), Math.floor(mz + pz * k)]) }; }
export function addFire(cells, vis) {
  if (!cells.length) return; const [cx, cz] = cells[0]; if (!vis) G.onHaz?.('wall', cells);
  const h = { k: 'fire', cells, t: 0, sprites: [], spread: true, round: 0 };
  for (const [x, z] of cells) fireSprite(h, x, z);
  h.light = { x: cx + .5, y: .8, z: cz + .5, col: new THREE.Color(1, .55, .2), int: 12, range: 5, k: 'fire', ph: Math.random() * 6 }; G.LIGHTS.push(h.light); HAZ.push(h);
}
export function addTrap(x, z, at) {
  const g = new THREE.Group(), mt = new THREE.MeshStandardMaterial({ color: 0x5a5650, metalness: .7, roughness: .5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.14, .015, 6, 16), mt); ring.rotation.x = Math.PI / 2; g.add(ring);
  for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.015, .05, 4), mt); const a = i / 8 * 6.283; t.position.set(Math.cos(a) * .13, .02, Math.sin(a) * .13); g.add(t); }
  g.position.set(at ? at[0] : x + .5 + rnd(-.15, .15), .01, at ? at[1] : z + .5 + rnd(-.15, .15)); G.scene.add(g); if (!at) G.onHaz?.('trap', [x, z, g.position.x, g.position.z]);
  HAZ.push({ k: 'trap', cx: x, cz: z, x: g.position.x, z: g.position.z, m: g, t: 0 });
}
const NADES = [];
export function nadeAdd(ax, az, bx, bz, src) { const m = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3a4a2a })); G.scene.add(m); NADES.push({ m, ax, az, bx, bz, t: 0, T: .8, fuse: 1.2, src }); }
function updateSkillHazards(dt) {
  const P = G.P;
  for (let i = NADES.length - 1; i >= 0; i--) {
    const n = NADES[i]; n.t += dt; const k = Math.min(1, n.t / n.T);
    if (k < 1) n.m.position.set(n.ax + (n.bx - n.ax) * k, .9 + 2 * k * (1 - k), n.az + (n.bz - n.az) * k);
    else {
      if (!n.tele) { n.m.position.set(n.bx, .07, n.bz); G.play('bang', .4, n.bx, n.bz, { rate: 2.2 }); n.tele = tele('circle', { x: n.bx, z: n.bz }, { ax: 1, az: 0 }, { r: 2, at: [n.bx, n.bz] }); n.tele.userData.nade = true; }
      n.fuse -= dt; n.tele.material.opacity = .2 + .3 * ((n.fuse * 8 | 0) % 2);
      if (n.fuse <= 0) {
        dropTele(n.tele); n.m.removeFromParent(); NADES.splice(i, 1); G.play('boom', 1, n.bx, n.bz, { range: 40 }); G.shake(.5); G.makeNoise(n.bx, n.bz, 22, n.src); G.muzzle(n.bx, n.bz); G.decal('oil', n.bx, n.bz); G.decal('debris', n.bx + .3, n.bz - .2);
        for (const u of [P, ...(G.isClient ? [] : G.Z)]) { if (u.dead) continue; const d = Math.hypot(u.x - n.bx, u.z - n.bz); if (d > 2.2 || !G.los(n.bx, n.bz, u.x, u.z)) continue; const dm = Math.round(rint(35, 50) * (1 - d / 2.6));
          if (u === P) { G.hurt(dm, '手榴彈在你身邊爆炸，破片打進身體。'); knockback(P.x - n.bx, P.z - n.bz, 1); if (d < 1.5) knockdown(1.5); if (Math.random() < .5) injure(); } else G.damage(u, dm, (u.x - n.bx) / (d || 1), (u.z - n.bz) / (d || 1)); }
      }
    }
  }
  for (let i = HAZ.length - 1; i >= 0; i--) {
    const h = HAZ[i]; if (h.k !== 'trap') continue;
    h.m.visible = G.visibleAt(h.x, h.z) && Math.hypot(P.x - h.x, P.z - h.z) < 4.5;
    if (Math.hypot(P.x - h.x, P.z - h.z) < .35) { G.play('trap', 1, h.x, h.z); G.hurt(rint(25, 35), '捕獸夾猛地咬住你的腳踝！'); injure('leg'); startBleed(); P.rootT = Math.max(P.rootT || 0, 2.5); h.m.removeFromParent(); HAZ.splice(i, 1); G.onHaz?.('trapRm', [h.x, h.z]); }
  }
  for (const m of TELES) { if (m.userData.nade) continue; placeTeleTrack(m); m.material.opacity = .22 + .18 * Math.sin(performance.now() / 70); }
}
function placeTeleTrack(m) { const { e } = m.userData; if (m.userData.at) return; m.position.set(e.x, .045, e.z); m.rotation.y = -Math.atan2(m.userData.s.az, m.userData.s.ax); }
// 臨死爆裂（孵化者）
function deathBurst(e, dt) {
  if (e.burstDone) return; e.burstT ??= .9;
  if (!e.burstTele) { e.burstTele = tele('circle', e, { ax: 1, az: 0 }, { r: 1.7, col: 0x80ff40, at: [e.x, e.z] }); sayLog(e, '孵化者倒下的身體還在鼓脹——快離開！'); }
  if ((e.burstT -= dt) > 0) return; e.burstDone = true; dropTele(e.burstTele);
  landGoo(e.x, e.z, e); const P = G.P; if (Math.hypot(P.x - e.x, P.z - e.z) < 1.7) { G.hurt(rint(12, 18), '孵化者的屍體爆開，腐液濺了你一身。'); P.infect = Math.min(100, P.infect + 6); }
}
function trySkill(e, d, dx, dz) {
  const list = SK[e.type]; if (!list) return; e.skCd ||= {};
  for (const sd of [...list].sort(() => Math.random() - .5)) {
    if ((e.skCd[sd.id] ?? (e.skCd[sd.id] = rnd(1.5, 4))) > 0) continue;
    if (d < sd.min || d > sd.max || (sd.need && !sd.need(e, d)) || Math.random() > sd.p) continue;
    const s = e.sk = { def: sd, t: 0, ph: 'wind', ax: dx / d, az: dz / d, d0: d, ox: e.x, oz: e.z, max: sd.max0 || sd.max };
    if (sd.id === 'pounce' || sd.id === 'lunge') s.max = d + .8; if (sd.id === 'charge') s.max = 6; if (sd.id === 'roll') s.max = 1.6;
    e.fx = s.ax; e.fz = s.az; e.windup = 0;
    sd.start?.(e, s); if (sd.tele) s.m = sd.tele(e, s); if (sd.say) sayLog(e, `${e.name}${sd.say}【${sd.name}】`);
    return true;
  }
}
function runSkill(e, dt) {
  const s = e.sk, sd = s.def, P = G.P; s.t += dt; e.moveSpeed = 0;
  if (s.ph === 'wind') {
    if (sd.track && s.t < sd.track) { const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; s.ax = dx / d; s.az = dz / d; s.ox = e.x; s.oz = e.z; }
    e.fx = s.ax; e.fz = s.az;
    if (s.t < sd.wind) return; s.ph = 'act'; s.t = 0; s.ox = e.x; s.oz = e.z; sd.go?.(e, s); if (!sd.act) return endSkill(e);
  }
  if (sd.act(e, s, dt)) endSkill(e);
}
function endSkill(e) { const s = e.sk; if (!s) return; dropTele(s.m); e.skCd[s.def.id] = s.def.cd; e.cd = Math.max(e.cd, .5); e.inv = false; e.sk = null; }

/* ---------------- 每幀更新 ---------------- */
function keepMove(e, d, dx, dz, dt) {
  const [a, b] = e.t.keep;
  if (d < a) return { x: -dx / d, z: -dz / d, spd: e.t.walk * 1.1, back: true };
  if (d > b) return null;
  e.strafeT -= dt; if (e.strafeT <= 0) { e.strafeT = rnd(1.2, 2.5); e.strafe = Math.random() < .3 ? 0 : Math.random() < .5 ? 1 : -1; }
  return e.strafe ? { x: -dz / d * e.strafe, z: dx / d * e.strafe, spd: e.t.walk * .7, back: true } : { x: 0, z: 0, spd: 0, back: true };
}
function followPath(e, fr) {
  if (!e.path || !e.path.length) return null;
  const [tx, tz] = e.path[0], ddx = tx - e.x, ddz = tz - e.z, dd = Math.hypot(ddx, ddz);
  if (dd < .2) { e.path.shift(); if (!e.path.length && e.state === 'investigate') { e.state = 'wander'; e.wanderT = 3; } return null; }
  return { x: ddx / dd, z: ddz / dd, spd: (e.state === 'chase' ? e.t.run : e.t.walk) * (fr ? 1.3 : 1) };
}
function tick(e, dt) {
  const P = G.P, t = e.t;
  if (e.dead) { e.deadT += dt; if (e.mark) { dropMark(e.mark); e.mark = null; } if (e.sk) endSkill(e); if (e.type === 'incubator') deathBurst(e, dt); return; }
  if (e.skCd) for (const k in e.skCd) e.skCd[k] -= dt;
  e.cd = Math.max(0, e.cd - dt); e.stag = Math.max(0, e.stag - dt); e.warnT = (e.warnT || 0) - dt;
  const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1e-4;
  e.think -= dt; if (e.think <= 0 && !P.dead) { e.think = .25; think(e, d, dx, dz); }
  const face = () => { e.fx = dx / d; e.fz = dz / d; }, fr = t.frenzy && negStatus();
  let mv = null, busy = false;
  if (e.sk) { busy = true; runSkill(e, dt); }
  else if (t.gun) {
    if (e.relT > 0) { e.relT -= dt; if (e.relT <= 0) e.mag = t.gun.cap; }
    if (e.shotQ > 0) { face(); busy = true; e.shotT -= dt; if (e.shotT <= 0) enemyShot(e, d); }
    else if (e.aimT > 0) { face(); busy = true; if (!e.sees || e.stag > 0) e.aimT = 0; else if ((e.aimT -= dt) <= 0) { e.shotQ = t.gun.shots || (t.gun.double && d <= t.gun.double ? 2 : 1); e.shotN = 0; e.shotT = 0; } }
  }
  if (busy || e.stag > 0) { }
  else if (e.windup > 0) { face(); if ((e.windup -= dt) <= 0) meleeHit(e, d); }
  else if (e.lockT > 0) { face(); if ((e.lockT -= dt) <= 0) throwLob(e); }
  else if (e.state === 'chase' || e.state === 'investigate') {
    const on = e.state === 'chase' && e.sees, m = t.melee, dr = doorAhead(e);
    if (dr) doorWork(e, dr, dt);
    else if (on && m && d < m.reach && e.cd <= 0 && (m.reach < 1.2 || G.los(e.x, e.z, P.x, P.z))) { e.windup = m.wind * (fr ? .7 : 1); G.play(m.snd, .8, e.x, e.z); if (m.reach > 1.2 && G.visibleAt(e.x, e.z)) G.log(`${e.name}${e.type === 'harvester' ? '的肢體猛然伸長——' : '掄起手臂——'}`, '#e06a5a'); }
    else if (on && t.gun && e.relT <= 0 && e.cd <= 0 && d <= t.gun.range) { if (e.mag <= 0) startReload(e); else startAim(e, d); }
    else if (on && t.lob && e.cd <= 0 && d <= t.lob.range) startLock(e);
    else if (on && t.keep) { mv = keepMove(e, d, dx, dz, dt) || followPath(e, fr); if (mv?.back) face(); }
    else if (e.state === 'chase' && t.gun && e.relT > 0 && d < t.keep[1]) { mv = { x: -dx / d, z: -dz / d, spd: t.walk, back: true }; }   // 裝填時往後退
    else mv = followPath(e, fr);
  } else if (e.state === 'wander') {
    e.wanderT -= dt; if (e.wanderT <= 0) { e.wanderT = rnd(2, 5); const a = Math.random() * 6.28; e.fx = Math.cos(a); e.fz = Math.sin(a); e.wstop = Math.random() < .35; }
    if (!e.wstop) mv = { x: e.fx, z: e.fz, spd: t.walk * .6 };
  }
  let spd = 0;
  if (mv && mv.spd) {
    spd = mv.spd; const sx = e.x, sz = e.z;
    if (!mv.back) { e.fx += (mv.x - e.fx) * Math.min(1, dt * 6); e.fz += (mv.z - e.fz) * Math.min(1, dt * 6); const l = Math.hypot(e.fx, e.fz) || 1; G.moveUnit(e, e.fx / l * spd * dt, e.fz / l * spd * dt); }
    else G.moveUnit(e, mv.x * spd * dt, mv.z * spd * dt);
    const moved = Math.hypot(e.x - sx, e.z - sz);
    if (moved < spd * dt * .3) { if (e.state === 'wander') e.wanderT = 0; if (mv.back) e.strafe = -e.strafe || 1;
      // 卡住超過 0.4 秒：接下來 2 秒強制用 A* 找路
      else if ((e.stuckT = (e.stuckT || 0) + dt) > .4) { e.stuckT = 0; e.forceA = 2; e.pathT = 0; e.path = G.astar(e.x, e.z, ...(e.sees ? [G.P.x, G.P.z] : e.tgt || [G.P.x, G.P.z]), navBlk(e)) || e.path; } }
    else e.stuckT = 0;
    spd = moved / dt;
  }
  const fl = Math.hypot(e.fx, e.fz) || 1; e.fx /= fl; e.fz /= fl;
  e.moveSpeed = spd;
  if (spd > .3 && (e.stepT = (e.stepT || 0) - dt * spd) <= 0) { e.stepT = t.vault ? .3 : .45; const sr = stepRange(spd, t.walk); if (G.visibleAt(e.x, e.z) || d < sr) G.play(t.human ? 'step' : 'zstep', .4, e.x, e.z, { range: sr }); }   // 腳步聲：走路 9 公尺、奔跑 15 公尺內發出（原本一律 6 公尺；T-021 主人 2026-12-13 選）
  for (const o of G.Z) { if (o === e || o.dead) continue; const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), mn = e.r + o.r - .02; if (od < mn && od > 1e-4) { const p = (mn - od) / 2; e.x += ox / od * p; e.z += oz / od * p; } }
  const mn = e.r + P.r - .04; if (d < mn) { e.x -= dx / d * (mn - d); e.z -= dz / d * (mn - d); }
  G.collide(e);
  if ((e.type === 'infected' || e.type === 'feral') && e.state === 'chase' && (e.groanT -= dt) <= 0) { e.groanT = rnd(3, 7); G.groan(.7, e.x, e.z); }
}
export function updateEnemies(dt) {
  for (const e of G.Z) { if (G.asP) G.asP(e, () => tick(e, dt)); else tick(e, dt); }
  updateHazards(dt); updateSkillHazards(dt);
}

/* ---------------- 繪製 ---------------- */
const laserMat = new THREE.LineBasicMaterial({ color: 0xff2010, transparent: true, opacity: .55, toneMapped: false });
function postAnim(e, now) {
  const d = e.mesh.userData, T = e.type, sw = Math.sin(d.phase) * .7 * Math.min(1, e.moveSpeed * 1.4);
  if (T === 'feral') {
    d.body.rotation.x = .95; d.body.position.y = .2; d.legL.rotation.x = -.95 + sw * .8; d.legR.rotation.x = -.95 - sw * .8;
    d.armL.rotation.x = -.95 - sw * .8 - (e.windup > 0 ? .9 : 0); d.armR.rotation.x = -.95 + sw * .8 - (e.windup > 0 ? .9 : 0); d.body.rotation.z = 0;
  }
  if (T === 'experiment' && e.windup > 0) d.armR.rotation.x = -2.7 + (1 - e.windup) * 1.5;
  if (T === 'harvester' && e.windup > 0) { d.armL.rotation.x = d.armR.rotation.x = -1.55; }
  if (T === 'incubator') { const k = e.lockT > 0 ? 1 + .12 * Math.sin(now / 70) : 1; for (const s of d.sac) s.scale.setScalar(k); }
  if (T === 'arsonist') d.armR.rotation.x = e.lockT > 0 ? 2.6 : d.armR.rotation.x;
  if (e.bashAnim > 0) { e.bashAnim -= .016; d.armL.rotation.x = d.armR.rotation.x = -1.6 + Math.sin(now / 60) * .4; }
  if (e.sk) { const k = Math.min(1, e.sk.t / Math.max(.01, e.sk.def.wind)); if (e.sk.ph === 'wind') { d.body.rotation.x = .25 * k; d.armL.rotation.x = d.armR.rotation.x = -.6 - 1.2 * k; } }
  if (e.t.gun && (e.shotQ > 0 || e.aimT > 0)) { d.armL.rotation.x = d.armR.rotation.x = -1.4; d.armL.rotation.y = .45; if (d.gun) d.gun.rotation.x = 0; }
  else if (d.armL) d.armL.rotation.y = 0;
}
export function renderEnemies(dt, now) {
  const cam = G.cam, P = G.P;
  for (const e of G.Z) {
    const vault = e.blk && G.solidAt(Math.floor(e.x), Math.floor(e.z));
    e.mesh.position.set(e.x, vault ? .32 : 0, e.z); e.mesh.rotation.y = Math.atan2(e.fx, e.fz);
    const vis = G.visibleAt(e.x, e.z); e.mesh.visible = vis || (e.dead && G.seenAt(e.x, e.z));
    if (e.dead && e.mesh.userData.rig) G.updateBody(e, dt);   // 新身體：播倒地動作
    else if (e.dead) { const k = Math.min(1, e.deadT * 3); e.mesh.rotation.order = 'YXZ'; e.mesh.rotation.x = -Math.PI / 2 * k; e.mesh.position.y = .1 * k; }
    else { G.animHuman(e, dt); postAnim(e, now); G.updateBody(e, dt); if (vis) G.firstSight(e); }
    const b = e.bar; b.visible = vis && !e.dead && (e.hp < e.mhp || !!e.def.boss);
    if (b.visible) { const k = Math.max(0, e.hp / e.mhp), s = e.mesh.scale.y; b.position.set(e.x, (e.type === 'feral' ? .62 : 1.08) * s + .12, e.z); b.quaternion.copy(cam.quaternion); b.userData.fg.scale.x = .58 * k; b.userData.fg.position.x = -.29 * (1 - k); }
    if (e.t.gun?.laser) {
      const on = vis && !e.dead && (e.aimT > 0 || !!e.sk?.def.laser);
      if (on && !e.laser) { e.laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), laserMat); G.scene.add(e.laser); }
      if (e.laser) { e.laser.visible = on; if (on) { const p = e.laser.geometry.attributes.position; p.setXYZ(0, e.x + e.fx * .4, .72, e.z + e.fz * .4); p.setXYZ(1, P.x, .72, P.z); p.needsUpdate = true; e.laser.geometry.computeBoundingSphere(); laserMat.opacity = e.sk?.def.laser ? .35 + .4 * Math.min(1, e.sk.t / e.sk.def.wind) : .35 + .4 * (1 - e.aimT / e.t.gun.aim); } }
    }
  }
  for (const h of HAZ) if (h.k === 'fire') for (const s of h.sprites) { s.quaternion.copy(cam.quaternion); const f = Math.floor(now / 90 + s.userData.ph) % 8; s.material.map.offset.set((f % 4) * .25, f < 4 ? .5 : 0); }
  for (const m of MARKS) m.material.opacity = .45 + .4 * Math.sin(now / 90);
  for (const d of G.DOORS) if (d.mesh && !d.broken) { if (d.shakeT > 0) { d.shakeT -= dt; d.mesh.leaf.rotation.z = rnd(-.04, .04); } else d.mesh.leaf.rotation.z = 0; }
}
export const hazards = () => ({ fires: HAZ.filter(h => h.k === 'fire').length, goo: HAZ.filter(h => h.k === 'goo').length, lobs: LOBS.length });
// 換樓層：清掉地上的火、黏液、飛行中的投擲物（要在切換樓層「之前」呼叫，才會從舊樓層的光源表移除）
export const skillDef = (t, id) => SK[t]?.find(s => s.id === id);
export function dropEnemy(e) { e.mesh.removeFromParent(); e.bar.removeFromParent(); const i = G.Z.indexOf(e); if (i >= 0) G.Z.splice(i, 1); }
export function trapRemove(x, z) { const i = HAZ.findIndex(h => h.k === 'trap' && Math.hypot(h.x - x, h.z - z) < .05); if (i >= 0) { HAZ[i].m.removeFromParent(); HAZ.splice(i, 1); } }
// 連線（隊友端）：不跑敵人 AI，只更新地面危險的動畫與自己的受傷判定
export function updateHazardsOnly(dt) { updateHazards(dt); updateSkillHazards(dt); }
export function clearHazards() {
  for (const l of LOBS) l.m.removeFromParent(); LOBS.length = 0;
  for (const m of [...TELES]) dropTele(m); for (const n of NADES) n.m.removeFromParent(); NADES.length = 0;
  for (const h of HAZ) { if (h.k === 'fire') { for (const s of h.sprites) s.removeFromParent(); const i = G.LIGHTS.indexOf(h.light); if (i >= 0) G.LIGHTS.splice(i, 1); } else h.m.removeFromParent(); } HAZ.length = 0;
  for (const m of MARKS) m.removeFromParent(); MARKS.length = 0;
  for (const u of [G.P, ...G.Z]) { u.fireKey = null; if (u.mark) u.mark = null; u.lockT = 0; if (u.sk) { u.sk = null; u.inv = false; } u.burstTele = null; }
}
