/* ================= 多人連線（第一階段） =================
   房主說了算：敵人 AI、門、地面危險都由房主的手機計算，每秒 15 次把畫面狀態送給隊友。
   隊友：自己的移動、瞄準、開槍在自己手機上算（手感不延遲），打中敵人時把傷害送給房主結算。
   敵人打隊友：房主算出傷害與效果（倒地、抱住、流血…），送給那位隊友套用。
   第二階段：搜刮與地上物品由房主判定（先到先得），每人各自一個背包，搜索進度條隊友看得到。
   第三階段（T-022）：連線瀕死與救援：急救由房主判定（同一個人兩個人同時救只算一次），成功才用掉急救包；房主換樓層時還瀕死的隊友就算死亡（觀戰）；全隊瀕死由房主宣告結束。
   還沒做：隊友自己換樓層、房主斷線接任。 */
import * as THREE from 'three';
import { openNet } from './net.js';
import { devId } from './save.js';
import { AV, avOk, setPeer as avPeer, avHtml } from './avatar.js';
import { markerGeo, markerList, lobVis, landFire, landGoo, addFire, addTrap, nadeAdd, trapRemove, spawnEnemy, dropEnemy, skillDef, breakDoor, breakPane, hitThing, updateHazardsOnly } from './enemies.js';

export const MP = { dev: new Map(), startMsg: new Map(), on: false, host: false, client: false, net: null, name: '', R: new Map(), cur: null, started: false, bq: [], q: new Map(), sendT: 0, syncT: 0, doorHold: new Map(), lastSnap: 0, order: [] };
let H = null;
export function initMP(h) { H = h; }
const MAXP = 4, RATE = 1 / 15;
const COLS = [0x34507a, 0x7a3434, 0x34704a, 0x7a6530];
const EK = ['bleed', 'bleedT', 'burnT', 'dazeT', 'downT', 'grabT', 'hurtLimb', 'infect', 'rootT', 'healT', 'burst'];
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const testNet = /[?&]net=bc\b/.test(location.search);

/* ---------- 隊友角色 ---------- */
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 56; const g = c.getContext('2d');
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(text, 128, 28); g.fillStyle = '#e8f0ff'; g.fillText(text, 128, 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })); s.scale.set(1.5, .33, 1); s.renderOrder = 1000; return s;
}
function remote(id, name) {
  let R = MP.R.get(id); if (R) { if (name && R.name !== name) { R.name = name; R.tag.removeFromParent(); R.tag = nameTag(name); H.scene.add(R.tag); } return R; }
  const idx = MP.R.size + 1;
  R = { id, name: name || '隊友', x: H.P.x, z: H.P.z, vx: H.P.x, vz: H.P.z, fx: 1, fz: 0, moveSpeed: 0, aimT: 0, hp: 200, mhp: 200, dead: false, downT: 0, grabT: 0, grabBy: null, rootT: 0, bleed: 0, bleedT: 0, burnT: 0, dazeT: 0, hurtLimb: 0, infect: 0, healT: 0, burst: 0, sneak: false, fl: true, r: .22, remote: true, isPlayer: true, f: H.floor(), at: 0, downA: 0 };
  R.mesh = H.makeHuman({ pants: 0x262626, shirt: COLS[idx % COLS.length], skin: 0xd8b49a, hair: 0x2a2018, gun: true, rig: true, pack: true, model: 'male_b' }); H.scene.add(R.mesh);
  R.tag = nameTag(R.name); H.scene.add(R.tag);
  R.pb = progBar(); H.scene.add(R.pb);
  MP.R.set(id, R); return R;
}
function progBar() {
  const g = new THREE.Group(), mk = (c, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ color: c, opacity: o, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.renderOrder = 1001; m.center.set(0, .5); return m; };
  const bg = mk(0x000000, .6), fg = mk(0xe6e0d4, 1); bg.scale.set(.8, .07, 1); bg.position.x = -.4; fg.scale.set(.001, .045, 1); fg.position.x = -.39; g.add(bg, fg); g.userData.fg = fg; g.visible = false; return g;
}
function dropRemote(id) { const R = MP.R.get(id); if (!R) return; R.mesh.removeFromParent(); R.tag.removeFromParent(); R.pb.removeFromParent(); MP.R.delete(id); }
export function renderRemotes(dt) {
  const k = Math.min(1, (dt || .016) * 12);
  for (const R of MP.R.values()) {
    const here = R.f === H.floor() && !R.out; R.mesh.visible = R.tag.visible = here; if (!here) { R.pb.visible = false; continue; }   // 死亡的隊友（觀戰中）不顯示
    R.vx += (R.x - R.vx) * k; R.vz += (R.z - R.vz) * k;
    if (Math.hypot(R.x - R.vx, R.z - R.vz) > 3) { R.vx = R.x; R.vz = R.z; }
    const m = R.mesh; m.position.set(R.vx, 0, R.vz); m.rotation.y = Math.atan2(R.fx, R.fz);
    m.userData.body.position.y = R.sneak ? -.08 : 0; m.userData.body.scale.y = R.sneak ? .44 : .5;
    H.animHuman(R, dt || .016); H.updateBody(R, dt || .016);
    if (R.dead && !m.userData.rig) { m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2 * .95; m.position.y = .12; }
    else { R.downA += ((R.downT > 0 || R.sleep ? 1 : 0) - R.downA) * Math.min(1, (dt || .016) * 10); m.rotation.order = 'YXZ'; m.rotation.x = -1.4 * R.downA; m.position.y = .1 * R.downA; }
    R.tag.position.set(R.vx, 1.25, R.vz);
    R.pb.visible = here && !R.dead && R.sr > 0; if (R.pb.visible) { R.pb.position.set(R.vx, 1.43, R.vz); R.pb.userData.fg.scale.x = Math.max(.001, .78 * Math.min(1, R.sr)); }
  }
}
// 敵人挑目標：最近、還活著、同一層的玩家；追擊中的目標不輕易換
function players() { const a = []; if (!H.P.dead) a.push(H.P); for (const R of MP.R.values()) if (!R.dead && R.f === H.floor()) a.push(R); return a; }
function pickTgt(e) {
  const c = players(); if (!c.length) return H.P;
  let best = null, bd = 1e9; for (const u of c) { const d = Math.hypot(u.x - e.x, u.z - e.z); if (d < bd) { bd = d; best = u; } }
  const cur = c.find(u => u === e.tp);
  if (cur && e.state === 'chase') { const d0 = Math.hypot(cur.x - e.x, cur.z - e.z); if (!(best !== cur && bd < d0 * .6 - .5)) best = cur; }
  e.tp = best; return best;
}
export function asP(e, fn) {
  if (!MP.host || !MP.R.size) return fn();
  const t = pickTgt(e); if (t === H.P) return fn();
  const before = EK.map(k => t[k]), gb = t.grabBy, x0 = t.x, z0 = t.z;
  MP.cur = t; try { fn(); } finally { MP.cur = null; }
  const v = {}; let ch = false; EK.forEach((k, i) => { if (t[k] !== before[i]) { v[k] = t[k]; ch = true; } });
  if (t.grabBy !== gb) { v.gb = t.grabBy ? t.grabBy.id : 0; ch = true; }
  if (Math.abs(t.x - x0) > .001 || Math.abs(t.z - z0) > .001) { v.dx = r3(t.x - x0); v.dz = r3(t.z - z0); ch = true; }
  if (ch) toP(t, ['pfx', v]);
}
export function hostOut(ev) { if (MP.host && MP.started) MP.bq.push(ev); }
const toP = (R, ev) => { if (!R || !R.remote) return; let a = MP.q.get(R.id); if (!a) MP.q.set(R.id, a = []); a.push(ev); };
// 房主：敵人的效果要不要轉給隊友
export const curRemote = () => MP.cur && MP.cur.remote ? MP.cur : null;
export function relay(ev, target) { if (!MP.host || !MP.net) return; if (target) toP(target, ev); else MP.bq.push(ev); }

/* ---------- 每幀：送出狀態 ---------- */
export function tick(dt) {
  if (!MP.on || !MP.started) return;
  MP.sendT -= dt; const due = MP.sendT <= 0; if (due) MP.sendT = RATE;
  if (MP.host) {
    if (due && MP.R.size) MP.net.bcast(snapshot(), true);
    if (MP.bq.length) { MP.net.bcast({ k: 'ev', a: MP.bq }); MP.bq = []; }
    for (const [id, a] of MP.q) if (a.length) { MP.net.send(id, { k: 'ev', a }); MP.q.set(id, []); }
  } else if (MP.client) {
    if (due) MP.net.send(MP.net.hostId, myState(), true);
    if (MP.bq.length) { MP.net.send(MP.net.hostId, { k: 'ev', a: MP.bq }); MP.bq = []; }
  }
}
function myState() {
  const P = H.P, a = H.aim;
  return { k: 'st', f: H.floor(), x: r2(P.x), z: r2(P.z), fx: r2(P.fx), fz: r2(P.fz), ms: r2(P.moveSpeed), rn: P.run ? 1 : 0, a: a.on ? 1 : 0, at: a.on && a.tgt ? a.tgt.id : 0, aT: r2(a.t), hp: Math.round(P.hp), mh: P.mhp, d: P.dead ? 1 : 0, o: P.out ? 1 : 0,
    dn: r2(P.downT), gb: r2(P.grabT), gbi: P.grabBy ? P.grabBy.id : 0, rt: r2(P.rootT), bl: P.bleed ? 1 : 0, inf: r2(P.infect), hl: P.hurtLimb || 0, sn: P.sneak ? 1 : 0, fl: H.flOn() ? 1 : 0, bu: r2(P.burnT), dz2: r2(P.dazeT), hT: r2(P.healT), sr: r2(H.srch()), sl: P.sleep && !P.sleep.closing ? 1 : 0 };   // sl：躺下休息了（T-024：全隊都躺下房主才快轉）
}
function snapshot() {
  const P = H.P, a = H.aim, ps = [{ i: MP.net.me, n: MP.name, f: H.floor(), x: r2(P.x), z: r2(P.z), fx: r2(P.fx), fz: r2(P.fz), ms: r2(P.moveSpeed), rn: P.run ? 1 : 0, a: a.on ? 1 : 0, hp: Math.round(P.hp), mh: P.mhp, d: P.dead ? 1 : 0, dn: r2(P.downT), sn: P.sneak ? 1 : 0, sr: r2(H.srch()), fl: H.flOn() ? 1 : 0, sl: P.sleep && !P.sleep.closing ? 1 : 0 }];   // fl：手電筒開著（T-021：隊友照到的敵人也算在亮處）
  for (const R of MP.R.values()) ps.push({ i: R.id, n: R.name, f: R.f, x: r2(R.x), z: R.z, fx: R.fx, fz: R.fz, ms: R.moveSpeed, rn: R.run ? 1 : 0, a: R.aimT > 0 ? 1 : 0, hp: R.hp, mh: R.mhp, d: R.dead ? 1 : 0, o: R.out ? 1 : 0, dn: R.downT, sn: R.sneak ? 1 : 0, sr: R.sr || 0, fl: R.fl ? 1 : 0, sl: R.sleep ? 1 : 0 });
  const pl = players().concat(H.P.dead ? [H.P] : []);
  const near = (x, z) => pl.some(u => Math.hypot(u.x - x, u.z - z) < 24);
  const es = [];
  for (const e of H.Z) {
    if (!near(e.x, e.z)) continue;
    es.push({ i: e.id, t: e.type, x: r2(e.x), z: r2(e.z), fx: r2(e.fx), fz: r2(e.fz), h: Math.round(e.hp), m: e.mhp, d: e.dead ? 1 : 0, dT: r2(e.deadT || 0), s: e.state, ms: r2(e.moveSpeed || 0), w: r2(e.windup || 0),
      sk: e.sk ? [e.sk.def.id, e.sk.ph, r2(e.sk.t)] : 0, at: r2(e.aimT || 0), sq: e.shotQ || 0, lk: r2(e.lockT || 0), ba: r2(e.bashAnim || 0), sg: r2(e.stag || 0), iv: e.inv ? 1 : 0, v: e.variant, ar: e.armor || 0 });
  }
  const lt = (MP.syncT -= RATE) <= 0 ? (MP.syncT = 1, H.lootSync()) : 0;
  return { k: 'sn', gt: Math.round(H.FT.NOW.s), ff: H.ff() ? 1 : 0, f: H.floor(), ps, es, lt, dr: H.DOORS().map(d => d.broken ? 2 : d.open ? 1 : d.cracked ? 3 : 0).join(''), pn: H.PANES().some(p => p.broken) ? H.PANES().map(p => p.broken ? 1 : 0).join('') : '', mk: markerList(near) };
}

/* ---------- 隊友端：套用房主的畫面 ---------- */
const MK = new Map();
function applySnap(s) {
  MP.ff = !!s.ff;   // 房主正在快轉（全隊都在睡，T-024）：時間直接跟著房主跳
  if (s.gt != null && (s.ff || Math.abs(s.gt - H.FT.NOW.s) > 20)) H.FT.NOW.s = s.gt;   // 時間以房主為準（T-024）：差超過 20 遊戲秒才對時，免得時鐘抖動
  if (s.f !== H.floor() || H.switching()) return;
  MP.lastSnap = performance.now();
  // 玩家
  const seen = new Set();
  for (const p of s.ps) { if (p.i === MP.net.me) continue; seen.add(p.i); const R = remote(p.i, p.n);
    Object.assign(R, { f: p.f, x: p.x, z: p.z, fx: p.fx, fz: p.fz, moveSpeed: p.ms, run: !!p.rn, aimT: p.a ? 1 : 0, hp: p.hp, mhp: p.mh, dead: !!p.d, out: !!p.o, downT: p.dn, sneak: !!p.sn, sr: p.sr || 0, fl: !!p.fl, sleep: !!p.sl }); }
  for (const id of [...MP.R.keys()]) if (!seen.has(id)) dropRemote(id);
  // 敵人
  const now = performance.now(), byId = new Map(H.Z.map(e => [e.id, e]));
  for (const q of s.es) {
    let e = byId.get(q.i);
    if (!e) { e = spawnEnemy(q.t, q.x, q.z, { id: q.i, variant: q.v }); e.ex = q.x; e.ez = q.z; }
    e.nx = q.x; e.nz = q.z; e.fx = q.fx; e.fz = q.fz; e.hp = q.h; e.mhp = q.m; e.state = q.s; e.moveSpeed = q.ms; e.windup = q.w; e.aimT = q.at; e.shotQ = q.sq; e.lockT = q.lk; e.bashAnim = q.ba; e.stag = q.sg; e.inv = !!q.iv; e.armor = q.ar; e.snapAt = now;
    if (q.d && !e.dead) { e.dead = true; e.deadT = q.dT; e.moveSpeed = 0; } else if (!q.d) e.dead = false;
    if (q.sk) { const def = skillDef(e.type, q.sk[0]); e.sk = def ? { def, ph: q.sk[1], t: q.sk[2] } : null; } else e.sk = null;
  }
  for (const e of [...H.Z]) if (now - (e.snapAt || 0) > 1500) dropEnemy(e);
  if (s.lt) H.applyLootSync(s.lt);
  // 門
  const D = H.DOORS(); let ch = false;
  for (let i = 0; i < D.length && i < s.dr.length; i++) { const d = D[i], v = +s.dr[i]; if ((MP.doorHold.get(i) || 0) > now) continue;
    if (v === 3 && !d.cracked) { d.cracked = true; H.doorLook(d); }   // 頂住的門被打裂了
    if (v === 2 && !d.broken) breakDoor(d, null, true); else if (v !== 2 && (v === 1) !== !!d.open) { d.open = v === 1; ch = true; } }
  if (ch) H.applyDoors();
  for (let i = 0; i < (s.pn || '').length; i++) if (s.pn[i] === '1') { const p = H.PANES()[i]; if (p && !p.broken) breakPane(p, true); }
  // 地面預警
  const ids = new Set();
  for (const m of s.mk) { ids.add(m.i); let o = MK.get(m.i);
    if (!o) { o = new THREE.Mesh(markerGeo(m.k, m.p), new THREE.MeshBasicMaterial({ color: m.p.col || (m.k === 'ring' ? 0xff5020 : 0xff3a1a), transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); o.renderOrder = 5; o.userData.k = m.k; H.act().add(o); MK.set(m.i, o); }
    o.position.set(m.x, m.k === 'ring' ? .04 : .045, m.z); o.rotation.y = m.ry; }
  for (const [i, o] of MK) if (!ids.has(i)) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); MK.delete(i); }
}
function clearMarkers() { for (const o of MK.values()) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } MK.clear(); }
// 隊友端每幀：敵人平滑移動、地面危險動畫
export function clientUpdate(dt) {
  const k = Math.min(1, dt * 12);
  for (const e of H.Z) { if (e.nx === undefined) continue; e.x += (e.nx - e.x) * k; e.z += (e.nz - e.z) * k; if (Math.hypot(e.nx - e.x, e.nz - e.z) > 3) { e.x = e.nx; e.z = e.nz; } if (e.dead) e.deadT = (e.deadT || 0) + dt; }
  const t = performance.now() / 70; for (const o of MK.values()) o.material.opacity = o.userData.k === 'ring' ? .8 : .22 + .18 * Math.sin(t);
  updateHazardsOnly(dt);
  if (MP.started && MP.lastSnap && performance.now() - MP.lastSnap > 8000 && !MP.lostWarn) { MP.lostWarn = true; H.log('和房主的連線不太穩……', '#e0a46a'); }
  if (performance.now() - MP.lastSnap < 1000) MP.lostWarn = false;
}

/* ---------- 收到訊息 ---------- */
function onMsg(from, o) {
  if (o.k === 'sn') { if (MP.client && from === MP.net.hostId) applySnap(o); return; }
  if (o.k === 'st') { if (!MP.host) return; const R = remote(from, (MP.net.roster.find(x => x.id === from) || {}).name);
    Object.assign(R, { f: o.f, x: o.x, z: o.z, fx: o.fx, fz: o.fz, moveSpeed: o.ms, run: !!o.rn, aimT: o.a ? 1 : 0, at: o.at, aT: o.aT, hp: o.hp, mhp: o.mh, dead: !!o.d, out: !!o.o || R.out && !!o.d, downT: o.dn, grabT: o.gb, rootT: o.rt, bleed: o.bl, infect: o.inf, hurtLimb: o.hl, sneak: !!o.sn, fl: !!o.fl, burnT: o.bu, dazeT: o.dz2, healT: o.hT, sr: o.sr || 0, sleep: !!o.sl });
    R.grabBy = o.gbi ? H.Z.find(e => e.id === o.gbi) || null : null; R.lastSt = performance.now(); return; }   // lastSt：最後一次收到隊友狀態的時間（測試失敗時印出來看）
  if (o.k === 'ev') { for (const ev of o.a) try { MP.host ? hostEv(from, ev) : clientEv(ev); } catch (e) { console.error(e); } return; }
  if (o.k === 'start' && MP.client) return startClient(o);
  if (o.k === 'full') { H.card('房間已滿', `這個房間已經有 ${MAXP} 個人了。`, '回到選單').then(() => location.reload()); }
  if (o.k === 'av') return onAv(from, o);
  if (o.k === 'hello' && MP.host) { if (typeof o.dev === 'string') MP.dev.set(from, o.dev.slice(0, 24)); if (MP.started) sendStart(from); }   // dev：裝置編號，讀檔時認出上次的隊友（T-024 第三個 PR）
}
// 頭像（T-015，照文字版）：隊友連上房主時把自己的頭像送過去（沒有就送 null）；房主記下來、轉給其他人，再把手上所有人的頭像（含自己的）回給他。
// 由隊友先開口、房主才回：轉送模式下連線可能比 bindNet 還早建立，房主在連上那一刻主動送的話隊友還沒開始聽，會收不到（2026-12-16 mp-relay 測試發現）
function onAv(from, o) {
  if (o.d != null && !avOk(o.d)) return;
  if (MP.host) { avPeer(from, o.d); MP.net.bcast({ k: 'av', id: from, d: o.d || null }, false, from);
    if (AV.mine) MP.net.send(from, { k: 'av', id: MP.net.me, d: AV.mine });
    for (const [pid, d] of AV.peers) if (pid !== from) MP.net.send(from, { k: 'av', id: pid, d }); }
  else if (from === MP.net.hostId && typeof o.id === 'string' && o.id !== MP.net.me) avPeer(o.id, o.d);
  else return;
  if (!MP.started) { el('mpBox').dataset.h = ''; lobby(); }
}
function avHello(id) { if (MP.client && MP.net && id === MP.net.hostId) MP.net.send(id, { k: 'av', d: AV.mine || null }); }
function hostEv(from, ev) {
  const R = MP.R.get(from), [t] = ev;
  if (t === 'dmg') { const [, id, dm, dx, dz, head, stag, push] = ev, e = H.Z.find(e => e.id === id); if (!e || e.dead) return; MP.cur = R || null; try { H.damage(e, dm, dx, dz, head, { stag, push }); } finally { MP.cur = null; } }
  else if (t === 'noise') H.makeNoise(ev[1], ev[2], ev[3]);
  else if (t === 'door') { const d = H.DOORS()[ev[1]]; if (d && !d.broken) { d.open = !!ev[2]; H.applyDoors(); H.play(d.open ? 'door_open' : 'door_close', .9, d.x + .5, d.y + .5); } }
  else if (t === 'brk') hitThing(ev[1], ev[2], +ev[3] || 0);   // 隊友打中窗戶或門
  else if (t === 'shot') { showShot(ev[1], ev[2], ev[3], R); for (const o of MP.R.values()) if (o.id !== from) toP(o, ['shot', from, ev[1], ev[2], ev[3]]); }
  else if (t === 'hz' && ev[1] === 'trapRm') { trapRemove(...ev[2]); for (const o of MP.R.values()) if (o.id !== from) toP(o, ev); }
  else if (t === 'loot' || t === 'gpick' || t === 'gdrop') { const r = H.hostLoot(ev); if (r && R) toP(R, r); }
  else if (t === 'xpE') { if (ev[1] === 'jam' || ev[1] === 'service') H.xpGive(ev[1]); }   // 隊友自己做完會給經驗的事（T-023，只有排除卡彈、保養；殺敵、搜索、急救由房主自己判定）：房主照同一層的人數平分
  else if (t === 'camp' || t === 'campF') H.hostCamp(ev);   // 隊友生火、添柴（T-024）：營火由房主記著，跟地上物品一起同步給大家
  else if (t === 'chr') H.teamChar(R, ev[1], ev[2]);   // 隊友躺下那一刻的角色（T-024 第三個 PR）：全隊都躺下時房主一起存
  else if (t === 'rev') H.hostRevive(from, ev[1]);   // 隊友救好了某人（T-022）：房主判定，結果回給動手的人
  else if (t === 'free') { const e = H.Z.find(e => e.id === ev[1]); if (e && !e.dead) { e.stag = .9; H.moveUnit(e, ev[2], ev[3]); } }
}
function clientEv(ev) {
  const [t] = ev;
  if (t === 'snd') { H.play(ev[1], ev[2], ev[3] ?? undefined, ev[4] ?? undefined, ev[5] || undefined); if (ev[3] != null) H.hear(ev[3], ev[4], ev[5]?.range || 18, ev[1]); }   // 敵人那邊的聲音：隔牆時腳邊出現灰色箭頭（T-021，各自算自己的）
  else if (t === 'gr') { H.groan(ev[1], ev[2], ev[3]); H.hear(ev[2], ev[3], 16, 'groan'); }
  else if (t === 'tr') H.tracer(ev[1], ev[2], ev[3], ev[4], ev[5]);
  else if (t === 'mz') H.muzzleAt(ev[1], ev[2]);
  else if (t === 'dc') H.decal(ev[1], ev[2], ev[3]);
  else if (t === 'log') H.log(ev[1], ev[2]);
  else if (t === 'hurt') H.hurt(ev[1], ev[2]);
  else if (t === 'shk') H.shake(ev[1]);
  else if (t === 'pfx') { const v = ev[1], P = H.P; for (const k of EK) if (k in v) P[k] = v[k]; if ('gb' in v) P.grabBy = v.gb ? H.Z.find(e => e.id === v.gb) || null : null; if (v.dx || v.dz) H.moveUnit(P, v.dx || 0, v.dz || 0); }
  else if (t === 'shot') { const R = MP.R.get(ev[1]); showShot(ev[2], ev[3], ev[4], R); }
  else if (t === 'xp') H.xpGot(ev[1]);   // 分到的經驗（T-023）
  else if (t === 'revd') H.revivedBy(ev[1]);   // 被救起來了（T-022）
  else if (t === 'revR') H.revDone(!!ev[1], ev[2]);   // 自己的急救：房主說成功才用掉急救包
  else if (t === 'wipe') H.teamWipe();   // 全隊瀕死，這一局結束
  else if (t === 'hz') { const [, k, a] = ev;
    if (k === 'fire') landFire(a[0], a[1], null, true, a[2] === MP.net.me); else if (k === 'goo') landGoo(a[0], a[1], null, true, a[2] === MP.net.me); else if (k === 'wall') addFire(a, true);
    else if (k === 'trap') addTrap(a[0], a[1], [a[2], a[3]]); else if (k === 'trapRm') trapRemove(a[0], a[1]); else if (k === 'nade') nadeAdd(a[0], a[1], a[2], a[3], null); else if (k === 'lob') lobVis(a[0], a[1], a[2], a[3], !!a[4]); }
  else if (t === 'spot' || t === 'gadd' || t === 'grm' || t === 'lootR' || t === 'gpickR') H.clientLoot(ev);
  else if (t === 'floor') { const [, id, ax, az, text] = ev; if (H.P.dead) H.dieOut();   // 瀕死時房主換樓層：就算死亡（T-022）
    const o = MP.order.indexOf(MP.net.me), off = [[.5, 0], [0, .5], [-.5, 0], [0, -.5]][Math.max(0, o) % 4]; clearMarkers(); H.enterFloor(id, ax + off[0], az + off[1], text, true); }
}
function showShot(snd, trs, mz, R) {
  for (const t of trs || []) H.tracer(...t);
  if (mz) H.muzzleAt(mz[0], mz[1]);
  if (snd && R) H.play(snd, 1, R.x, R.z, { range: 40 });
}

/* ---------- 自己這邊的動作，轉給房主 ---------- */
export const out = ev => { if (MP.client) MP.bq.push(ev); };
export function myShot(snd, trs, mz) {
  if (!MP.on || !MP.started) return;
  if (MP.client) MP.bq.push(['shot', snd, trs, mz]);
  else MP.bq.push(['shot', MP.net.me, snd, trs, mz]);
}
export function hostFloor(id, ax, az, text) { if (MP.host && MP.started) MP.bq.push(['floor', id, ax, az, text]); }

/* ---------- 開始遊戲 ---------- */
// 送「開始」給一位隊友。讀檔要先知道他的裝置編號（hello 帶來的）才能把上次的角色交給他，所以還沒收到 hello 時先等（PR #39 審查：房主先開始、隊友晚到或重連時，
// link 比 hello 先到，原本會直接用新角色開始）；最多等 WAIT_HELLO 毫秒，還是沒有就照新角色開始。同一位隊友已經送過的，重送同一份（不再認領一次）
const WAIT_HELLO = 5000;
function sendStart(id, force) {
  if (!MP.net) return; const sent = MP.startMsg.get(id); if (sent) { MP.net.send(id, sent); return; }
  if (!MP.dev.has(id) && !force) { setTimeout(() => { if (MP.net && MP.started && !MP.startMsg.has(id) && MP.net.roster.some(x => x.id === id)) sendStart(id, true); }, WAIT_HELLO); return; }
  const P = H.P; MP.order = [MP.net.me, ...MP.net.roster.filter(x => !x.host).map(x => x.id)];
  const dev = MP.dev.get(id), me = H.claimFor(id, dev), R = remote(id, (MP.net.roster.find(x => x.id === id) || {}).name); if (dev) { R.dev = dev; if (me) R.ch = me.ch; }   // 讀檔：這位隊友上次的角色與位置
  const msg = { k: 'start', f: H.floor(), x: P.x, z: P.z, order: MP.order, me: me && me.f === H.floor() ? me : me ? { ch: me.ch } : null };
  MP.startMsg.set(id, msg); MP.net.send(id, msg);
}
function startClient(o) {
  if (MP.started) return; MP.started = true; MP.order = o.order || [];
  const i = Math.max(1, MP.order.indexOf(MP.net.me)), off = [[0, 0], [.5, 0], [0, .5], [-.5, 0]][i % 4];
  H.begin(o.me);
  const back = o.me && typeof o.me.x === 'number', bx = back ? o.me.x : o.x + off[0], bz = back ? o.me.z : o.z + off[1];   // 讀檔接回角色：站回上次躺下的地方
  const go = () => { const P = H.P; if (!H.solidAt(Math.floor(bx), Math.floor(bz))) { P.x = bx; P.z = bz; } else { P.x = o.x; P.z = o.z; } };
  if (o.f !== H.floor()) H.enterFloor(o.f, bx, bz, '', true); else go();
  H.log(o.me ? '已連上房主。你接回了上次的角色。' : '已連上房主。', '#9fc79a');
}

/* ---------- 選單與大廳 ---------- */
const esc = s => String(s).replace(/[<>&"']/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[m]));
// 第二頁的連線部分照文字版（主人 2026-12-15）：主頁底下一列的「開房間」「加入房間」→ 加入房間頁（數字鍵盤）→ 房間頁（房號、名單、開始）。
// 文字版的難度、倒數、準備、多人存檔即時版沒有，不放；「修改角色」照文字版，改完名字會同步給其他人（rename）。
// view(名稱)：main.js 給的換頁函式（'home'／'join'／'lob'）
let view = () => { }, JOIN = '', toastT = 0;
// 正在開房間、加入房間，或已經在房間裡還沒開始：這段時間不能再開房、加入，也不能去玩單人（PR #38 審查：連線中的一兩秒按了單人，會變成單人在玩、房間卻還開著）
export const busy = () => !!(hostRoom.busy || joinRoom.busy || (MP.net && !MP.started));
const wait = on => { for (const id of ['ghome', 'gjoin']) document.getElementById(id)?.classList.toggle('wait', on); };
const editing = () => { const c = document.getElementById('gcreate'); return !!c && !c.hidden && !!MP.net; };   // 正在房間裡改角色：名單有變動也不要把畫面搶回房間頁
const el = id => document.getElementById(id);
let myName = () => '倖存者', editChar = () => { };
function toast(t, keep) { const e = el('gtoast'); if (!e) return; e.textContent = t; e.hidden = !t; clearTimeout(toastT); if (t && !keep) toastT = setTimeout(() => { e.hidden = true; }, 4000); }   // keep：一直留著（連線中），到下一次 toast 才換掉
// 開房、加入最多等 15 秒（PR #38 第二次審查：資料庫連不上時連線不會成功也不會失敗，主頁會一直鎖著）。時間到就當成連不上；晚到的連線自己關掉
const T = { tmo: 15000, open: openNet };   // 測試可以換掉（window.__G.mpTest）
export const mpTest = T;
const openT = o => new Promise((res, rej) => { let late = false; const t = setTimeout(() => { late = true; rej(new Error('timeout')); }, T.tmo);
  Promise.resolve().then(() => T.open(o)).then(n => { if (late) { try { Promise.resolve(n.close()).catch(() => { }); } catch (e) { } return; } clearTimeout(t); res(n); }, e => { if (late) return; clearTimeout(t); rej(e); }); });
function drawJoin() { el('mpCode').textContent = (JOIN + '____').slice(0, 4); el('mpGo').disabled = JOIN.length !== 4; }
function joinKey(k) { if (k === 'del') JOIN = JOIN.slice(0, -1); else if (JOIN.length < 4) JOIN += k; el('mpMsg').textContent = ''; drawJoin(); }
export function menu(setView, o) {
  view = setView; myName = o.name; editChar = o.edit;
  el('mpKeys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => `<button data-key="${n}">${n}</button>`).join('');
  el('gjoin').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (b) joinKey(b.dataset.key); });
  addEventListener('keydown', e => { if (!el('gjoin') || el('gjoin').hidden || el('gate2').hidden) return; if (/^\d$/.test(e.key)) joinKey(e.key); else if (e.key === 'Backspace') joinKey('del'); else if (e.key === 'Enter' && JOIN.length === 4) el('mpGo').click(); });
  el('mpHost').onclick = () => { if (busy()) return; if (o.beforeHost) o.beforeHost(() => hostRoom(myName())); else hostRoom(myName()); };   // 有存檔時先問繼續或新的一局（T-024 第三個 PR）
  el('mpJoin').onclick = () => { if (busy()) return; JOIN = ''; el('mpMsg').textContent = ''; drawJoin(); view('join'); };
  el('mpGo').onclick = () => joinRoom(myName(), JOIN);
  el('mpLeave').onclick = () => leaveRoom();
}
const say = t => { const m = el('glob') && !el('glob').hidden ? el('mpLMsg') : el('gjoin') && !el('gjoin').hidden ? el('mpMsg') : null; if (m) m.textContent = t; else toast(t); };
const AVC = ['#c8ad70', '#8fbf98', '#9db4d6', '#d6a08f'];
function lobby() {
  const b = el('mpBox'); if (!b) return; const n = MP.net; if (!n) return;
  el('mpRole').textContent = MP.host ? '你是房主' : '等待房主開始'; if (editing()) return; view('lob');
  const st = x => x.host ? '房主' : x.me ? (n.state(n.hostId) || '連線中') : MP.host ? (n.state(x.id) || '連線中') : '隊友';
  const rows = [...n.roster].sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0)).map((x, i) => `<div class="prow mpp">${avHtml(x.me ? AV.mine : AV.peers.get(x.id), x.name, AVC[i % AVC.length])}<b>${esc(x.name)}${x.me ? '（你）' : ''}</b><small class="${x.host || st(x) === '已連線' ? 'ok' : ''}">${i >= MAXP ? '房間滿了' : st(x)}</small></div>`).join('');
  const html = `<div><p class="note ct">把這組房號告訴隊友</p><div class="code mpc"><b>${n.code}</b></div>${MP.client && !n.hostId ? '<p class="note ct" style="color:#d9918b">還沒找到房主。請確認房號。</p>' : ''}<p class="note ct" id="mpLMsg"></p></div>`
    + `<div><div class="plist mpl">${rows}</div><p class="note">最多 ${MAXP} 人。${MP.host ? '隊友在「加入房間」輸入房號；人到齊了按「開始」。' : '等房主按「開始」。'}</p>`
    + `<div class="seg">${MP.host && H.cont?.() ? '' : '<button id="mpEdit">修改角色</button>'}${MP.host ? `<button id="mpStart">開始（${Math.min(n.roster.length, MAXP)} 人）</button>` : ''}</div></div>`;
  if (b.dataset.h === html) return; b.dataset.h = html;
  const msg = el('mpLMsg')?.textContent || '';
  b.innerHTML = html; el('mpLMsg').textContent = msg; if (el('mpEdit')) el('mpEdit').onclick = () => editChar();   // 房主讀檔時用存檔裡的角色，不能改
  if (MP.host) el('mpStart').onclick = () => startHost();
}
// 在房間裡改完角色：名字同步給其他人，回到房間頁
export function rename() { if (!MP.net || MP.started) return; MP.name = myName(); MP.net.presence({ name: MP.name }); el('mpBox').dataset.h = ''; view('lob'); lobby(); }
// 在房間裡改名字時每打一個字就同步（房主可能在隊友按「完成」之前就按開始）
export function nameSync() { if (!MP.net || MP.started) return; MP.name = myName(); MP.net.presence({ name: MP.name }); }
export const roomLabel = () => MP.net ? `房間 ${MP.net.code}${MP.host ? '（房主）' : ''}` : '';
async function leaveRoom() { const n = MP.net; if (!n || MP.started) return; MP.net = null; MP.on = false; MP.host = false; MP.client = false; MP.name = ''; el('load')?.classList.remove('lob'); el('mpBox').dataset.h = ''; view('home'); try { await n.close(); } catch (e) { console.error(e); } }
function bindNet(net) {
  AV.peers.clear(); MP.net = net; MP.on = true; document.getElementById('load')?.classList.add('lob');
  net.on('msg', onMsg);
  net.on('peers', () => { if (MP.net !== net) return; if (!MP.started) lobby();
    if (MP.host) { const others = net.roster.filter(x => !x.me); others.slice(MAXP - 1).forEach(x => net.send(x.id, { k: 'full' })); for (const x of others) if (MP.R.has(x.id)) remote(x.id, x.name); } });
  net.on('link', id => { if (MP.net !== net) return; if (!MP.started) lobby(); if (MP.client && id === net.hostId) net.send(id, { k: 'hello', dev: devId() }); avHello(id); if (MP.host && MP.started) sendStart(id); });
  net.on('leave', id => { if (MP.net !== net) return; avPeer(id, null);
    if (MP.client && (id === net.hostId || !net.hostId)) { if (MP.started) H.card('房主離線了', '和房主的連線中斷，這一局結束。', '回到選單').then(() => location.reload()); else say('房主離開了房間。'); return; }
    const R = MP.R.get(id); if (R) { if (MP.started) H.log(`${R.name} 離開了。`, '#e0a46a'); dropRemote(id); }
    if (!MP.started) lobby();
  });
  if (MP.client) for (const l of net.links.values()) if (l.direct || l.relay) avHello(l.id);   // 進到這裡之前就已經連上的（轉送模式）：補送一次
}
async function hostRoom(name) {
  if (busy()) return; hostRoom.busy = true; wait(true); try { await hostRoom2(name); } finally { hostRoom.busy = false; wait(false); }
}
async function hostRoom2(name) {
  toast('開房間中……', true);
  for (let k = 0; k < 6; k++) {
    const code = String(1000 + Math.random() * 9000 | 0);
    try { const net = await openT({ code, host: true, name, test: testNet }); MP.host = true; MP.name = name; bindNet(net); toast(''); lobby(); return; }
    catch (e) { if (e.message !== 'busy') { console.error(e); say('連不上房間功能。這個網頁可能不允許連線，請用網站版開啟。'); return; } }
  }
  say('暫時找不到空房間，請再試一次。');
}
async function joinRoom(name, code) {
  if (code.length !== 4) { say('請輸入四位數字的房號。'); return; }
  if (busy()) return; joinRoom.busy = true; wait(true); try { await joinRoom2(name, code); } finally { joinRoom.busy = false; wait(false); }
}
async function joinRoom2(name, code) {
  say('連線中……');
  try { const net = await openT({ code, host: false, name, test: testNet }); MP.client = true; MP.name = name; bindNet(net); lobby(); }
  catch (e) { console.error(e); say(e.message === 'nohost' ? '找不到這個房間，請確認房號。' : '連不上房間功能。這個網頁可能不允許連線，請用網站版開啟。'); }
}
function startHost() {
  MP.started = true; MP.order = [MP.net.me, ...MP.net.roster.filter(x => !x.host).map(x => x.id)];
  H.begin();   // 先開始（讀檔時先把世界放回去），送給隊友的開始位置才是對的
  for (const x of MP.net.roster) if (!x.me) { remote(x.id, x.name); sendStart(x.id); }
  MP.net.presence({ started: 1 });
}
