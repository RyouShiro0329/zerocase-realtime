// 舊版遊戲的道具、武器、背包與音效（資料由 prep.cjs 從 zerocase-tactics 取出）
import DATA from './gamedata.json';
import SOUNDS from './sounds.json';   // 從文字版搬來的音效（tools/sfx/list.cjs 產生）：代號 → 好幾個版本，隨機播
import { WCLS, ICLS_NAME, short as strShort, pt as attrPt } from './stats.js';
import { MALF, JAM, condWord, condColor } from './jam.js';
export const ITEMS = DATA.items;
// 戰術版沒有、即時版自己加的道具（gamedata.json 由 tools/prep-from-tactics.cjs 整份產生，不要手改，所以寫在這裡）
// 槍械保養組（T-020）：在背包點槍按「保養」用掉一份
ITEMS.gunkit = { id: 'gunkit', name: '槍械保養組', cat: 'tool', w: 1, stack: 5, desc: '通條、刷子、槍油和擦拭布。在背包點槍，按「保養」用掉一份，把槍的狀態恢復到最大；每保養一次，最大狀態會降一點。', use: '保養', weaponId: null, ammoLabel: '', icon: '' };
// 雷射瞄準器（T-020 第二個 PR）：改裝零件，在背包點槍按「改裝」打開改裝頁，裝在「側面導軌」那一欄
ITEMS.laser = { id: 'laser', name: '雷射瞄準器', cat: 'tool', w: 1, stack: 3, desc: '夾在槍上的紅色雷射。沒時間好好瞄準的時候（腰射、邊走邊打）槍口指哪裡一眼就知道，瞄準線張得沒那麼開；停下來瞄準合到最細時沒有幫助。在背包點槍，按「改裝」裝上。', weaponId: null, ammoLabel: '', icon: '' };
// 單兵急救包（T-022）：連線時蹲在瀕死的隊友旁邊用掉一份，把人救起來（不能自己用）
ITEMS.ifak = { id: 'ifak', name: '單兵急救包', cat: 'healing', w: 1, stack: 1, desc: '軍警用的個人急救包：止血帶、止血紗布、加壓繃帶。連線時隊友倒下，走到旁邊按「急救」用掉一份，就能把人救起來（救起來血很少，流血會一起止住）。不能自己用。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
const $ = id => document.getElementById(id);

/* ================= 音效：解碼成 WebAudio 緩衝，有距離衰減與左右聲道 ================= */
let AC = null, loading = false, master = 1;
const BUF = {}, ALT = {};   // ALT：有好幾個版本的聲音，播的時候隨機挑、不連續重複同一個
export function initAudio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (AC.state === 'suspended') AC.resume();
  if (!loading) { synthAll(); loading = true; const load = (k, u, put) => fetch(u).then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(buf => { put(buf); if ((k === 'rain' || k === 'rain_in') && rainWanted) rain(true, rainIn); }).catch(() => { });
    for (const [k, u] of Object.entries(DATA.sfx)) if (!SOUNDS[k]) load(k, u, b => BUF[k] = b);
    for (const [k, L] of Object.entries(SOUNDS)) for (const u of L) load(k, u, b => { (ALT[k] ||= []).push(b); BUF[k] = b; }); }
  return AC;
}
// 切到別的程式、關掉網頁的那一刻就停掉所有聲音（雨聲、音效），不會被切斷成爆音，也不會在背景繼續響；回來再接著播（主人 2026-12-17）
if (typeof window !== 'undefined' && window.addEventListener) { for (const [t, ev] of [[document, 'visibilitychange'], [window, 'pagehide']]) t.addEventListener(ev, e => { if (!AC) return; if (document.hidden || e.type === 'pagehide') AC.suspend().catch(() => { }); else AC.resume().catch(() => { }); });
window.addEventListener('pageshow', () => { if (AC && !document.hidden) AC.resume().catch(() => { }); }); }
// 舊版沒有的聲音用程式合成：撞門、木門碎裂、玻璃、爆炸、嘶吼、捕獸夾、揮擊破風、倒地
function synthAll() {
  const R = AC.sampleRate, mk = (sec, f) => { const n = Math.floor(sec * R), b = AC.createBuffer(1, n, R), d = b.getChannelData(0); let lp = 0, ph = 0; for (let i = 0; i < n; i++) { const t = i / R; const r = f(t, Math.random() * 2 - 1, v => (lp += (v - lp) * .08), dph => (ph += dph / R)); d[i] = r; } let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .89 / (m || 1); return b; };
  const env = (t, a, k) => (t < a ? t / a : Math.exp(-(t - a) * k));
  // 撞門：低頻悶響＋木頭共鳴
  BUF.bang = mk(.45, (t, w, lp, ph) => { const p = ph(70 * Math.exp(-t * 6) + 45); return (Math.sin(p * 6.283) * .9 + lp(w) * 1.6 + Math.sin(ph(0) * 6.283 * 3.1) * .2) * env(t, .004, 11); });
  // 木門碎裂：多次短促的劈裂聲
  BUF.crack = mk(.9, (t, w, lp) => { let s = 0; for (const c of [0, .05, .11, .2, .32]) if (t > c) s += w * Math.exp(-(t - c) * 40) * (1 - c); return s + lp(w) * 1.4 * env(t, .005, 5); });
  // 玻璃碎裂：高頻噪音＋許多隨機叮噹
  const tones = Array.from({ length: 14 }, () => [.02 + Math.random() * .5, 2500 + Math.random() * 5000]);
  BUF.glass = mk(1.1, (t, w) => { let s = w * .9 * env(t, .002, 14) * (w > 0 ? 1 : .6); for (const [c, f] of tones) if (t > c) s += Math.sin((t - c) * f * 6.283) * .22 * Math.exp(-(t - c) * 28); return s; });
  // 爆炸：低通噪音長尾
  BUF.boom = mk(1.8, (t, w, lp, ph) => (lp(w) * 2.4 + Math.sin(ph(50 * Math.exp(-t * 3) + 25) * 6.283) * .9) * env(t, .006, 2.6));
  // 嘶吼：鋸齒波＋顫動
  BUF.roar = mk(1.4, (t, w, lp, ph) => { const p = ph(95 + 25 * Math.sin(t * 31) + 18 * Math.sin(t * 7)); return ((p % 1) * 2 - 1) * .6 * Math.min(1, t * 8) * Math.min(1, (1.4 - t) * 3) + w * .35 * Math.min(1, (1.4 - t) * 3); });
  // 捕獸夾：金屬咬合
  BUF.trap = mk(.6, (t, w) => (Math.sin(t * 1870 * 6.283) * .5 + Math.sin(t * 2730 * 6.283) * .35 + w * .6 * Math.exp(-t * 60)) * env(t, .001, 9));
  // 揮擊破風
  BUF.whoosh = mk(.4, (t, w, lp) => lp(w) * 3 * Math.sin(Math.min(1, t / .4) * Math.PI));
  // 倒地
  BUF.thud = mk(.35, (t, w, lp, ph) => (Math.sin(ph(60 * Math.exp(-t * 8) + 35) * 6.283) + lp(w) * 1.2) * env(t, .003, 14));
}
export const hasSnd = k => !!BUF[k];
// 總線：輕度壓縮，避免多個聲音疊在一起時爆音
let OUT = null;
function out() { if (!OUT) { OUT = AC.createDynamicsCompressor(); OUT.threshold.value = -12; OUT.knee.value = 8; OUT.ratio.value = 4; OUT.attack.value = .003; OUT.release.value = .2; OUTG = AC.createGain(); OUTG.gain.value = sfxOn ? .9 : 0; OUT.connect(OUTG); OUTG.connect(AC.destination); } return OUT; }
// 設定裡的「音效」開關（照文字版；主人 2026-12-15）：關掉時所有音效（含雨聲、嘶吼）靜音，背景音樂另外開關
let OUTG = null, sfxOn = true;
export const sfxState = () => sfxOn;
export function setSfx(on) { sfxOn = !!on; if (OUTG) OUTG.gain.value = sfxOn ? .9 : 0; }
export const audioReady = k => !!BUF[k];
export const audioCtx = () => AC;   // 測試用：效能記錄會暫停聲音比較
const L = { x: 0, z: 0 };
export function setListener(x, z) { L.x = x; L.z = z; }
export const PLAYED = [];   // 最近要求播放的音效名稱（瀏覽器測試用；沒有音效裝置時也照記）
export function play(k, vol = 1, x, z, opt = {}) {
  PLAYED.push(k); if (PLAYED.length > 40) PLAYED.shift();
  if (!AC || !BUF[k] || document.hidden) return null;
  if (x !== undefined) { const d = Math.hypot(x - L.x, z - L.z), R = opt.range || 18; vol *= Math.max(0, 1 - d / R) ** 1.3; if (vol < .01) return null; }
  let b = BUF[k]; const A = ALT[k]; if (A && A.length > 1) { const l = A.indexOf(A.last); let i = Math.random() * (A.length - (l >= 0)) | 0; if (l >= 0 && i >= l) i++; b = A.last = A[i]; }   /* 一次就挑好、跳過上一個；不要用「重抽到不一樣」，亂數固定時會卡死 */
  const s = AC.createBufferSource(); s.buffer = b; s.loop = !!opt.loop;
  s.playbackRate.value = opt.rate || (1 + (Math.random() - .5) * (opt.jit ?? .08));
  const g = AC.createGain(); g.gain.value = vol * master; s.connect(g);
  if (x !== undefined && AC.createStereoPanner) { const p = AC.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, ((x - L.x) - (z - L.z)) * .07)); g.connect(p); p.connect(out()); }
  else g.connect(out());
  s.start(AC.currentTime + (opt.delay || 0), opt.from || 0); return { s, g };
}
let rainNode = null, rainWanted = false, rainIn = false, rainKey = '';
// 雨聲：inside＝在室內（悶的、小聲的雨聲），走出去換成街上的雨聲
export function rain(on, inside = false) { rainWanted = on; rainIn = !!inside; const k = !on ? '' : rainIn ? (BUF.rain_in ? 'rain_in' : '') : BUF.rain ? 'rain' : ''; if (rainNode && k !== rainKey) { try { rainNode.s.stop(); } catch (e) { } rainNode = null; } if (k && !rainNode) { rainNode = play(k, k === 'rain' ? .12 : .09, undefined, undefined, { loop: true, rate: 1 }); rainKey = k; } }
// 遠處的烏鴉（白天在街區，很小聲地循環）
let crowNode = null;
export function crow(on) { if (!on && crowNode) { try { crowNode.s.stop(); } catch (e) { } crowNode = null; } else if (on && !crowNode) crowNode = play('crow', .07, undefined, undefined, { loop: true, rate: 1 }); }
// 沒有素材的聲音（感染者低吼）用合成
export function groan(vol, x, z) {
  if (!AC) return; const d = Math.hypot(x - L.x, z - L.z); vol *= Math.max(0, 1 - d / 16); if (vol < .02) return;
  const t = AC.currentTime, o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(), b = 60 + Math.random() * 45;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * .68, t + 1.2); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 2.5;
  o.connect(f); f.connect(g); g.connect(out()); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32 * vol, t + .25); g.gain.linearRampToValueAtTime(0, t + 1.3); o.start(t); o.stop(t + 1.35);
}

/* ================= 武器（數值沿用舊版 weapon-registry；射速、裝填時間是即時制新增） ================= */
// spread：[腰射, 完全瞄準] 的半角（弧度），子彈在這個範圍內平均分布；range：有效射程（格）
// 移動中開槍（T-017，主人 2026-12-11：停下來花時間瞄準才是槍的正確用法，邊走邊打只有很近才稍微打得中）
// cls：武器類別（stats.js 的 WCLS）；manual：手動上膛（拉栓、泵動吃敏捷）；str：力量需求（沒達到換彈、切換變慢；T-018，數值試玩再調）
// rec：自由後座能量（焦耳，照真實資料估的約略值：槍重、彈頭重與初速、火藥量；T-019）。後座力怎麼換算見 stats.js 的 recoil
//   MP5 約 3（槍重 2.5 公斤吃掉大半）、手槍約 6、FAL 約 15、Model 70 約 18、870 一發鹿彈約 35、S&W 500 約 65（手槍裡最猛的）
// move：移動時瞄準線比腰射多張開的半角（弧度）
// 瞄準線只有一個寬度（T-019，主人 2026-12-12 定案）：站著瞄準時勻速縮（縮到最細的時間＝aimTime，感知越高越快），縮滿＝準心出現＝打中鎖定的目標必定爆頭；
//   只要在移動就不縮，而且勻速張回最寬（腰射＋move）；每開一槍照後座能量擴張一段（stats.js 的 recoil），再勻速縮回
// open：移動時從最細張回最寬要幾秒；drop：沒在瞄準、站著時，從最細放回腰射寬度要幾秒（開槍後放開，很快再按下去可以接著縮）
export const AIM = { move: .17, open: .5, drop: 1 };
// 槍械狀態與卡彈（T-020，jam.js）：heat＝每開一發加的熱度（連射太久會過熱卡彈）；revolver＝左輪（只會不擊發，再扣一次扳機就轉到下一發）
export const WPN = {
  win_model70: { cls: 'heavyGun', manual: 1, str: 2, ammo: 'ammo308', cap: 5, mode: 'bolt', cycle: 1.15, reload: 'single', rt: .6, dmg: [150, 250], pel: 1, spread: [.26, .008], aimTime: 2, range: 28, noise: 17, fire: 'm70_fire', cyc: 'm70_bolt', cycDelay: .35, rlEach: 'click', rlEnd: 'm70_bolt', shell: 'casing', pen: 2, rec: 18, heat: .04 },
  pistol: { cls: 'lightGun', ammo: 'ammo9', cap: 15, mode: 'semi', cycle: .2, reload: 'mag', rt: 1.7, dmg: [30, 40], pel: 1, spread: [.12, .04], aimTime: .6, range: 15, noise: 13, fire: 'pistol_fire', rl: 'pistol_reload', shell: 'casing9', rec: 6, heat: .015 },
  mp5: { cls: 'lightGun', ammo: 'ammo9', cap: 30, mode: 'burst', burst: 5, bi: .075, cycle: .4, reload: 'mag', rt: 2.3, dmg: [29, 41], pel: 1, spread: [.16, .05], aimTime: .8, range: 17, noise: 15, fire: 'mp5_fire', rl: 'mp5_reload', shell: 'casing9', rec: 3, heat: .02 },
  fal: { cls: 'heavyGun', str: 2, ammo: 'ammo762', cap: 20, mode: 'burst', burst: 3, bi: .12, cycle: .55, reload: 'mag', rt: 2.6, dmg: [58, 72], pel: 1, spread: [.2, .03], aimTime: 1.2, range: 25, noise: 17, fire: 'fal_fire', rl: 'fal_reload', shell: 'casing', rec: 15, heat: .035 },
  sw_model500: { cls: 'heavyGun', str: 3, ammo: 'ammo500', cap: 5, mode: 'semi', cycle: .75, reload: 'mag', rt: 2.8, dmg: [98, 132], pel: 1, spread: [.17, .035], aimTime: 1, range: 15, noise: 17, fire: 'm500_fire', rl: 'm500_reload', pen: 2, rec: 65, heat: .03, revolver: 1 },
  remington870: { cls: 'heavyGun', manual: 1, ammo: 'shell', cap: 8, mode: 'pump', cycle: .8, reload: 'single', rt: .55, dmg: [19, 35], pel: 8, pelSpread: .12, spread: [.14, .06], aimTime: .5, range: 11, noise: 17, fire: 'sg_fire', cyc: 'sg_pump', cycDelay: .3, rlEach: 'sg_shell', rec: 35, heat: .04 },
};
// 改裝（T-020 第二個 PR，主人 2026-12-13 定案：欄位清單頁，參考生存遊戲的改裝介面，不用工具）
// SLOT＝欄位名稱；WPN 的 slots＝這把槍有哪些欄位（照現實構造）；INV.mods[槍]＝{ 欄位: 零件 }
// PART＝零件：slot 裝在哪一欄、guns 哪些槍裝得上、t／off 裝上／拆下要幾秒（屬性 0，吃智力）、hip 腰射與移動時瞄準線的倍率
export const SLOT = { muzzle: '槍口', optic: '瞄具', side: '側面導軌', under: '下掛', mag: '彈匣', stock: '槍托' };   // 彈匣欄之後放擴容彈匣（跟卡彈的大彈匣規則接起來），目前沒有零件
export const PART = {
  // 雷射（主人選「腰射與移動更準」）：腰射寬度與移動時多張開的部分 ×0.7，合到最細的寬度與時間不變（數值暫定，試玩再調）
  // 照現實（主人選）：貝瑞塔用扳機護弓夾式、S&W 500 用握把式、MP5／FAL／雷明頓 870 用導軌或護木夾具；Model 70 是裝瞄準鏡的獵槍，不裝
  laser: { slot: 'side', guns: ['pistol', 'mp5', 'fal', 'sw_model500', 'remington870'], t: 6, off: 3, hip: .7 },
};
// 彈匣欄：可拆彈匣的槍（貝瑞塔、MP5、FAL）和雷明頓 870（彈倉延長管）；Model 70 是固定彈倉、S&W 500 是左輪，沒有
export const SLOTS = { win_model70: ['optic', 'stock'], pistol: ['side', 'mag'], mp5: ['muzzle', 'optic', 'side', 'under', 'mag', 'stock'], fal: ['muzzle', 'optic', 'side', 'under', 'mag', 'stock'], sw_model500: ['optic', 'side'], remington870: ['optic', 'side', 'mag', 'stock'] };
for (const k in SLOTS) WPN[k].slots = SLOTS[k];
// T-037 第 2 批（主人 2026-12-26 同意，數值與試算見 docs/proposals/PROPOSAL_weapons.md 第三節）：只有 Godot 版拿得到，所以不放進 WPN（網頁版逐把走訪它）
// draw＝要自己拉著弦：瞄準一半吃力量、一半吃感知（弓弩的 cls 都是 bow，射完瞄準從頭來、搭箭時不能瞄準、沒有狀態），沒拉滿放開不會射出去，射完自動搭下一發
// nock＝裝填叫什麼、unit＝彈藥怎麼數、fly＝飛出去的東西多長（公尺；有寫的沒有槍口火光）、top＝最大狀態（沒寫是 100）、dud＝故障只會不擊發、said＝[裝填時、排除時] 說的話
// 雷明頓 700 的數值也在提案裡，等 A.C.R.U.（T-007）掉得出來再放進來
export const RANGED = {
  slingshot: { cls: 'bow', draw: 1, ammo: 'steelShot', cap: 1, mode: 'one', cycle: .3, reload: 'single', rt: .8, dmg: [12, 18], pel: 1, spread: [.16, .05], aimTime: 1, range: 10, noise: 1.5, fire: 'bow_fire', rlEnd: 'click', nock: '裝填', unit: '顆', fly: .1, rec: 0, heat: 0 },
  pvcBow: { cls: 'bow', draw: 1, str: 1, ammo: 'arrow', cap: 1, mode: 'one', cycle: .3, reload: 'single', rt: 1.3, dmg: [40, 55], pel: 1, spread: [.2, .035], aimTime: 2, range: 14, noise: 2, pull: 'bow_draw', fire: 'bow_fire', rlEnd: 'click', nock: '搭箭', unit: '支', fly: .7, rec: 0, heat: 0 },
  compBow: { cls: 'bow', draw: 1, str: 2, ammo: 'arrow', cap: 1, mode: 'one', cycle: .3, reload: 'single', rt: 1.3, dmg: [60, 80], pel: 1, spread: [.18, .015], aimTime: 1.7, range: 22, noise: 2, pull: 'bow_draw', fire: 'bow_fire', rlEnd: 'click', nock: '搭箭', unit: '支', fly: .7, rec: 0, heat: 0 },
  crossbow: { cls: 'bow', str: 2, ammo: 'crossBolt', cap: 1, mode: 'one', cycle: .3, reload: 'single', rt: 4.5, dmg: [105, 135], pel: 1, pen: 2, spread: [.15, .012], aimTime: 1.2, range: 24, noise: 3, fire: 'xbow_fire', rl: 'bow_draw', rlEnd: 'click', nock: '上弦', unit: '支', fly: .45, rec: 0, heat: 0, said: ['你踩住弓頭，兩手把弦往上拉到扣住。', ''] },
  pipeGun: { cls: 'heavyGun', str: 1, ammo: 'shell', cap: 1, mode: 'one', cycle: .3, reload: 'single', rt: 3.5, dmg: [17, 30], pel: 8, pelSpread: .16, spread: [.2, .08], aimTime: .7, range: 7, noise: 17, fire: 'sg_fire', rl: 'pipe_open', rlEnd: 'pipe_close', rec: 45, heat: .04, top: 60, dud: 1, said: ['你把鐵管拆開，退掉空殼，塞進一發霰彈。', '你把鐵管拆開，摳出那發沒擊發的霰彈……'] },
};
// T-037 第 3 批 投擲（主人 2026-12-26 同意，數值見 docs/proposals/PROPOSAL_weapons.md 第四節）：一樣只有 Godot 版丟得出去
// range＝丟多遠（力量每點多 5%）、cd＝丟完隔幾秒才能再丟、noise＝落地的聲音傳多遠、keep＝丟出去還撿得回來（玻璃會碎）
export const THROW = {
  stone: { range: 10, dmg: [8, 12], noise: 7, cd: .8, keep: 1, tip: '丟到遠一點的地方，附近的感染者會過去看。落地以後撿得回來。' },
  tin: { range: 10, dmg: [2, 4], noise: 8, cd: .8, keep: 1, tip: '丟出去匡啷一聲，比石頭響，砸在身上不太痛。落地以後撿得回來。' },
  glassBottle: { range: 10, dmg: [8, 12], noise: 10, cd: .8, tip: '丟出去就碎了，聲音傳得最遠。' },
  molotov: { range: 8, dmg: [15, 25], noise: 8, cd: 1, fire: 1, tip: '落地就燒起來，過幾秒火會往旁邊蔓延，自己站太近一樣會燒傷。火很快就熄了，但是燒到的感染者身上會一直著火。' },
};
// 地上的火（照縱火客的火，src/enemies.js）：fly＝飛多久（秒，丟得近就短）、spread＝幾秒後蔓延成十字、end＝幾秒熄滅、每 every 秒燒一次 dmg；
// burn＝感染者身上著火每秒扣多少、離開火以後還會燒 burnT 秒；stag＝被燃燒瓶直接砸中，站不穩幾秒
export const BLAZE = { fly: .75, spread: 3, end: 6, every: 3, dmg: 15, burn: 8, burnT: 8, stag: 1.7 };
export const fits = (part, gun) => !!PART[part] && !!WPN[gun]?.slots?.includes(PART[part].slot) && PART[part].guns.includes(gun);
export const modsOf = id => INV.mods[id] || {};
export const partIn = (id, slot) => modsOf(id)[slot] || null;
// cls：徒手類／輕型近戰／重型近戰／長柄；str：力量需求（沒達到揮得慢、傷害少，所以力量 0 的實際傷害比 dmg 低）
// 範圍攻擊（T-027，主人 2026-12-12 定案）：reach＝觸及距離（公尺，從人的中心量到敵人身體邊緣）、arc＝扇形半角（度）；
// 扇形碰到身體就打到，由近到遠依序吃 fall 的倍率（最後一個倍率給之後全部；0＝打不到：用刺的只打最近的一隻）
// T-037（主人 2026-12-26 同意，數值與試算見 docs/proposals/PROPOSAL_weapons.md）：door＝砸木門的倍率（沒寫是 DOOR_K）；
// dur＝耐久，打中才扣 1（沒寫＝不會壞）；left＝壞了剩下什麼 [代號, 數量]，剩下的是武器時耐久剩一半。耐久只做在 Godot 版
export const DOOR_K = .35;
const SPLIT = [1, .6, .35], STAB = [1, 0];   // 橫掃、用刺的
export const MELEE = {
  fists: { cls: 'unarmed', dmg: [8, 12], cd: .5, reach: .7, arc: 30, fall: SPLIT, snd: 'fist', stag: .6, st: 7, door: .75, verb: '你一拳打在', name: '徒手' },
  championKnuckles: { cls: 'unarmed', dmg: [22, 30], cd: .55, reach: .75, arc: 30, fall: SPLIT, snd: 'fist', stag: .9, st: 8, door: .5, verb: '冠軍指虎打在' },
  // 消防斧：很重，一下就能劈開骨頭，揮得慢、耗體力；鐵撬：沉重耐用（數值依文字版的傷害骰換算）
  fireaxe: { cls: 'heavyMelee', str: 3, dmg: [40, 63], cd: .95, reach: 1.2, arc: 70, fall: SPLIT, snd: 'axe', stag: 1, st: 14, door: 1.6, dur: 270, left: [['firewood', 1], ['metal_parts', 1]], verb: '消防斧劈進' },
  crowbar: { cls: 'heavyMelee', str: 2, dmg: [23, 33], cd: .7, reach: 1, arc: 60, fall: SPLIT, snd: 'fist', stag: 1, st: 10, door: 1.7, dur: 600, left: [['metal_parts', 2]], verb: '鐵撬砸在' },
  fieldKnife: { cls: 'lightMelee', dmg: [28, 38], cd: .6, reach: .9, arc: 12, fall: STAB, snd: 'stab', stag: .45, st: 7, verb: '野戰軍刀刺進' },
  screwdriver: { cls: 'lightMelee', dmg: [10, 14], cd: .5, reach: .8, arc: 12, fall: STAB, snd: 'stab', stag: .35, st: 5, dur: 40, left: [['metal_parts', 1]], verb: '螺絲起子刺進' },
  kitchenKnife: { cls: 'lightMelee', dmg: [12, 16], cd: .55, reach: .85, arc: 30, fall: SPLIT, snd: 'stab', stag: .4, st: 6, dur: 40, left: [['metal_parts', 1]], verb: '菜刀砍在' },
  machete: { cls: 'lightMelee', dmg: [40, 56], cd: .65, reach: 1, arc: 50, fall: SPLIT, snd: 'axe', stag: .6, st: 8, door: .5, dur: 200, left: [['metal_parts', 1]], verb: '開山刀劈進' },
  pan: { cls: 'heavyMelee', dmg: [14, 20], cd: .7, reach: .85, arc: 45, fall: SPLIT, snd: 'fist', stag: 1, st: 9, door: .5, dur: 80, left: [['metal_parts', 1]], verb: '平底鍋拍在' },
  hammer: { cls: 'heavyMelee', dmg: [16, 22], cd: .65, reach: .85, arc: 40, fall: SPLIT, snd: 'fist', stag: .9, st: 8, door: .9, dur: 180, left: [['metal_parts', 1]], verb: '鐵鎚敲在' },
  baton: { cls: 'heavyMelee', dmg: [18, 24], cd: .6, reach: 1, arc: 50, fall: SPLIT, snd: 'fist', stag: .8, st: 7, door: .5, dur: 180, left: [['metal_parts', 1]], verb: '警棍打在' },
  pipe: { cls: 'heavyMelee', str: 1, dmg: [22, 31], cd: .8, reach: 1.05, arc: 60, fall: SPLIT, snd: 'fist', stag: 1, st: 11, door: .8, dur: 180, left: [['metal_parts', 1]], verb: '鐵管砸在' },
  bat: { cls: 'heavyMelee', str: 1, dmg: [22, 31], cd: .75, reach: 1.15, arc: 65, fall: SPLIT, snd: 'fist', stag: 1, st: 10, door: .8, dur: 180, left: [['firewood', 1]], verb: '球棒打在' },
  nailBat: { cls: 'heavyMelee', str: 1, dmg: [29, 38], cd: .8, reach: 1.15, arc: 65, fall: SPLIT, snd: 'fist', stag: 1, st: 11, door: .6, dur: 90, left: [['bat', 1]], verb: '釘棒砸在' },
  // 長柄：傷害、打退吃力量，揮速吃敏捷
  woodSpear: { cls: 'polearm', dmg: [24, 32], cd: .85, reach: 1.6, arc: 8, fall: STAB, snd: 'stab', stag: .9, st: 9, dur: 40, left: [['firewood', 1]], verb: '木矛刺進' },
  spear: { cls: 'polearm', dmg: [26, 36], cd: .85, reach: 1.7, arc: 8, fall: STAB, snd: 'stab', stag: .9, st: 10, dur: 60, left: [['kitchenKnife', 1]], verb: '長矛刺進' },
};

// 一揮打到哪些敵人（T-027）：身體（半徑 r）碰到扇形（距離 reach、半角 arc）就算，牆後的不算（see＝看不看得到）；
// 回傳由近到遠的 [敵人, 傷害倍率]，倍率 0 的不列（畫出來的扇形就是這個範圍）
export function meleeTargets(m, px, pz, fx, fz, list, see) {
  const fa = Math.atan2(fz, fx), arc = m.arc * Math.PI / 180, out = [];
  for (const e of list) {
    if (e.dead) continue; const dx = e.x - px, dz = e.z - pz, d = Math.hypot(dx, dz), r = e.r || .22;
    if (d - r > m.reach) continue;
    let da = Math.atan2(dz, dx) - fa; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    if (Math.abs(da) > arc) {   // 中心在扇形角度外：身體要碰到比較近的那條直邊（從人到觸及距離的線段），扇形的角落才算準
      const ea = fa + Math.sign(da) * arc, c = Math.cos(ea), sn = Math.sin(ea), t = Math.max(0, Math.min(m.reach, dx * c + dz * sn));
      if (Math.hypot(dx - c * t, dz - sn * t) > r) continue; }
    if (see && !see(e)) continue; out.push([e, d]);
  }
  out.sort((a, b) => a[1] - b[1]);
  return out.map(([e], i) => [e, m.fall[Math.min(i, m.fall.length - 1)]]).filter(h => h[1] > 0);
}

// 新近戰武器（T-037）：Godot 版才拿得到。圖示來源見 docs/CREDITS.md
const MELEEI = (id, name, desc, w = 1) => { ITEMS[id] = { id, name, cat: 'melee-weapon', w, stack: 1, desc, use: '檢視', weaponId: null, ammoLabel: '', icon: `assets/icons/${id}.webp` }; };
MELEEI('screwdriver', '螺絲起子', '一字螺絲起子。刺得很快，可是刺得淺，只能打到最近的一隻。沒有別的東西時才拿它打。');
MELEEI('kitchenKnife', '菜刀', '廚房的剁刀。刀刃薄，砍在骨頭上很快就捲口。綁在長桿上當矛頭比拿在手上有用。');
MELEEI('machete', '開山刀', '砍樹枝用的長刀，刀身厚、重心在前面，兩三下就能放倒一隻。');
MELEEI('pan', '平底鍋', '鑄鐵平底鍋。拍下去能把對方打得站不穩，但是很短。');
MELEEI('hammer', '鐵鎚', '羊角鎚。短，但是耐用，砸門也算順手。');
MELEEI('baton', '警棍', '保全用的伸縮警棍。輕，揮得快，力氣小的人也用得順。');
MELEEI('pipe', '鐵管', '一截鍍鋅水管。重，揮起來比球棒慢一點。');
MELEEI('bat', '球棒', '木頭球棒。夠長，一揮能掃到前面好幾隻。');
MELEEI('nailBat', '釘棒', '球棒頭釘滿了長釘。打得比較痛，可是釘子會彎、木頭會裂，不耐用。');
MELEEI('woodSpear', '木矛', '一端削尖的長木桿。刺得到遠處的一隻，尖端很快就鈍了。邊退邊刺，不要被圍住。', 2);
MELEEI('spear', '長矛', '用膠帶把菜刀綁在長木桿上。刺得最遠，一次只能刺一隻。', 2);
// 新遠程武器與彈藥（T-037 第 2 批）：一樣只有 Godot 版拿得到
const RANGEDI = (id, name, cat, w, stack, desc) => { ITEMS[id] = { id, name, cat, w, stack, desc, use: '檢視', weaponId: null, ammoLabel: '', icon: `assets/icons/${id}.webp` }; };
RANGEDI('slingshot', '彈弓', 'firearm', 1, 1, '衣架彎成 Y 字，綁上止血帶。幾乎沒有聲音，但是打不太痛，要拉滿、瞄準頭才有用。');
RANGEDI('pvcBow', '自製弓', 'firearm', 2, 1, '用火烤軟水管彎成弓臂，繩子當弦。幾乎沒有聲音。要站著拉滿才射得出去，力氣越大拉得越快。');
RANGEDI('compBow', '複合弓', 'firearm', 2, 1, '打獵用的複合弓，弓臂兩端有滑輪。比自製弓準、射得遠，幾乎沒有聲音，但是弦很重。');
RANGEDI('crossbow', '十字弓', 'firearm', 2, 1, '弦扣住以後不用一直拉著，隨時可以射，一箭能穿過兩隻。射完要花好幾秒重新上弦。');
RANGEDI('pipeGun', '鐵管霰彈槍', 'firearm', 2, 1, '兩截水管套起來、鐵釘當撞針的單發霰彈槍。後座很大，貼近了才有用，有時候不會擊發，再怎麼保養也好不到哪裡去。');
RANGEDI('steelShot', '鋼珠與螺帽', 'ammunition', 1, 99, '彈弓用的鋼珠和螺帽。打出去就找不回來了。');
RANGEDI('arrow', '箭', 'ammunition', 1, 20, '弓用的箭。射出去就收不回來了。');
RANGEDI('crossBolt', '弩箭', 'ammunition', 1, 20, '十字弓用的短箭，比弓的箭粗。射出去就收不回來了。');
// 投擲物（T-037 第 3 批）；空罐在下面食物那一段（吃喝完留下的）
RANGEDI('stone', '石頭', 'material', 1, 3, '拳頭大的水泥塊，邊角還帶著一點鋼筋鏽。');
RANGEDI('glassBottle', '玻璃瓶', 'material', 1, 3, '空的酒瓶，瓶口缺了一小塊。');
RANGEDI('molotov', '燃燒瓶', 'material', 1, 2, '酒瓶裡裝了燃料，瓶口塞著一截浸透的布條。');
// 道具類別（stats.js 的 ICLS_NAME）：新增道具時填這裡，效果自動套用（醫療吃智力）。材料、彈藥不屬於這四類
// 營火的材料（T-024 第二個 PR，主人 2026-12-14：自己生火；配方最多三樣，因為之後的合成只有三格）：木柴＋打火機，打火機不會用掉
ITEMS.firewood = { id: 'firewood', name: '木柴', cat: 'material', w: 1, stack: 5, desc: '拆下來的椅腳、抽屜板、棧板條，乾的。身上有打火機時，在背包按「生火」就在腳邊生一堆營火，一份大約燒 4 小時；走到營火旁可以再添。火會照亮周圍，睡在火邊的地板比較好睡，但火光也會把遠處的東西引過來。', use: '生火', weaponId: null, ammoLabel: '', icon: '' };
ITEMS.lighter = { id: 'lighter', name: '打火機', cat: 'tool', w: 1, stack: 1, desc: '拋棄式打火機，還有大半瓶瓦斯。生營火、重新點燃熄掉的營火都要用到，不會用掉。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
// 食物與水（T-031，主人 2026-12-15 定案；效果數值在 food.js 的 FOOD，圖示之後補）
const FOODI = (id, name, stack, desc, use) => { ITEMS[id] = { id, name, cat: 'food', w: 1, stack, desc, use, weaponId: null, ammoLabel: '', icon: '' }; };
FOODI('water', '礦泉水', 3, '600 毫升瓶裝水。口渴 +25，喝完留下空瓶。', '喝');
FOODI('water15', '大瓶礦泉水', 1, '1.5 公升瓶裝水，有點重。口渴 +60，喝完留下大空瓶。', '喝');
FOODI('tap', '沒消毒的自來水', 3, '在洗手台裝的 600 毫升自來水，聞得到一點鐵鏽味，沒有消毒過。口渴 +25，但喝下去感染 +4。之後可以用營火煮沸。', '喝');
FOODI('tap15', '沒消毒的自來水（大瓶）', 1, '在洗手台裝的 1.5 公升自來水，沒有消毒過。口渴 +60，但喝下去感染 +4。', '喝');
FOODI('cola', '可樂', 4, '一罐 330 毫升，停電以後就是常溫的。口渴 +13、飢餓 +4，喝完留下空罐。', '喝');
FOODI('coffee', '罐裝咖啡', 4, '微糖罐裝咖啡。口渴 +10。', '喝');
FOODI('bar', '能量棒', 6, '巧克力口味的能量棒，甜得發膩。飢餓 +6。', '吃');
FOODI('nuts', '綜合堅果', 4, '迷你吧的小包綜合堅果。飢餓 +8。', '吃');
FOODI('cookie', '蘇打餅乾', 3, '一包蘇打餅乾，很乾。飢餓 +10、口渴 −4。', '吃');
FOODI('noodle', '泡麵', 3, '杯裝泡麵，沒有熱水只能乾吃。飢餓 +11、口渴 −8。', '吃');
FOODI('chips', '洋芋片', 2, '大包洋芋片，鹹的，打開的聲音很響。飢餓 +12、口渴 −4。', '吃');
FOODI('can_stew', '燉肉罐頭', 3, '牛肉燉馬鈴薯，已經煮熟了，冷吃也可以，拉開拉環就能吃。飢餓 +10，吃完留下空罐。', '吃');
FOODI('can_beans', '焗豆罐頭', 3, '番茄醬焗豆，冷吃也可以，拉開拉環就能吃。飢餓 +10，吃完留下空罐。', '吃');
FOODI('pasta', '乾燥義大利麵', 2, '一包 500 公克的直麵，生的不能吃。要在燒著的營火旁、用鍋子加一瓶水煮。煮好飢餓 +30。', '檢視');
FOODI('rice', '白米', 2, '一小包真空包裝的白米，生的不能吃。要在燒著的營火旁、用鍋子加一瓶水煮。煮好飢餓 +30。', '檢視');
ITEMS.tin = { id: 'tin', name: '空罐', cat: 'material', w: 1, stack: 3, desc: '洗乾淨的空罐。在燒著的營火旁可以拿來把生水煮沸，比鍋子慢；太小，煮不了麵和飯。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
ITEMS.pot = { id: 'pot', name: '鍋子', cat: 'tool', w: 1, stack: 1, desc: '不鏽鋼的內鍋。在燒著的營火旁可以煮沸生水、煮義大利麵和白米，不會用掉。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
ITEMS.bottle = { id: 'bottle', name: '空瓶', cat: 'material', w: 1, stack: 5, desc: '600 毫升的空寶特瓶。站在洗手台旁邊可以裝自來水。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
ITEMS.bottle15 = { id: 'bottle15', name: '大空瓶', cat: 'material', w: 1, stack: 2, desc: '1.5 公升的空寶特瓶。站在洗手台旁邊可以裝自來水。', use: '檢視', weaponId: null, ammoLabel: '', icon: '' };
export const ICLS = { ifak: 'medical', med: 'medical', bandage: 'medical', painkiller: 'medical', splint: 'medical', antibiotic: 'medical', gunkit: 'tool', laser: 'tool', lighter: 'tool', pot: 'tool' };
// 背包、詳細說明用的一行：類別、手動上膛、力量需求（沒達到時寫出需要多少、目前多少）
export function clsLine(id) {
  const w = WPN[id] || MELEE[id], ic = ICLS[id]; if (!w) return ic ? ICLS_NAME[ic] : '';
  let s = WCLS[w.cls] + (w.manual ? '、手動上膛' : '');
  if (w.str) s += strShort(w) ? `<br><b style="color:#e0a46a">力量需求 ${w.str}，你目前 ${attrPt('str')}（${w.ammo ? '換彈、換槍變慢' : '揮得慢、傷害變小'}）</b>` : `<br>力量需求 ${w.str}`;
  return s;
}

/* ================= 背包：5 欄，排數看力量（力量 0～1 是 4 排，每 2 點加 1 排），步槍類佔兩格 ================= */
// 裝備欄兩格：槍、近戰（2026-12-10 主人定案）；hand＝現在拿在手上的是哪一格（gun／melee）
// mods＝改裝（{ 欄位: 零件 }，T-020 第二個 PR）
// 槍械狀態（T-020）：cond＝狀態 [目前, 最大]（%）、heat＝熱度（0～1）、jam＝卡住的故障 { k: 種類, known: 檢查過了沒 }；跟 mags 一樣以槍的代號為鍵（一種槍只帶一把）
export const INV = { cols: 5, rows: 4, items: [], firearm: null, melee: 'fists', hand: 'melee', mags: {}, cond: {}, heat: {}, jam: {}, mods: {} };
const ORDER = ['firearm', 'melee-weapon', 'healing', 'treatment', 'food', 'tool', 'ammunition', 'material'];
export function layout(list) {
  const occ = Array.from({ length: INV.rows }, () => new Array(INV.cols).fill(null)), pos = [];
  const sorted = list.map((it, i) => ({ it, i })).sort((a, b) => ORDER.indexOf(ITEMS[a.it.id].cat) - ORDER.indexOf(ITEMS[b.it.id].cat) || a.i - b.i);
  for (const { it } of sorted) {
    const w = ITEMS[it.id].w; let ok = false;
    for (let r = 0; r < INV.rows && !ok; r++) for (let c = 0; c + w <= INV.cols && !ok; c++) { let free = true; for (let k = 0; k < w; k++) if (occ[r][c + k]) free = false; if (free) { for (let k = 0; k < w; k++) occ[r][c + k] = it; pos.push({ it, r, c, w }); ok = true; } }
    if (!ok) return null;
  }
  return { pos, occ };
}
// 改背包排數（力量變了）：放不下現有物品就不縮
export function setRows(n) { const o = INV.rows; INV.rows = n; if (!layout(INV.items)) INV.rows = o; return INV.rows; }
export const count = id => INV.items.filter(i => i.id === id).reduce((a, i) => a + i.n, 0);
export function add(id, n = 1) {
  const d = ITEMS[id]; if (!d) return 0; let left = n;
  for (const it of INV.items) if (it.id === id && it.n < d.stack && left > 0) { const k = Math.min(d.stack - it.n, left); it.n += k; left -= k; }
  while (left > 0) { const k = Math.min(d.stack, left), it = { id, n: k }; INV.items.push(it); if (!layout(INV.items)) { INV.items.pop(); break; } left -= k; }
  return n - left;
}
export function take(id, n = 1) {
  let left = n; for (let i = INV.items.length - 1; i >= 0 && left > 0; i--) { const it = INV.items[i]; if (it.id !== id) continue; const k = Math.min(it.n, left); it.n -= k; left -= k; if (it.n <= 0) INV.items.splice(i, 1); }
  return n - left;
}
export function usedCells() { const l = layout(INV.items); return l ? l.pos.reduce((a, p) => a + p.w, 0) : INV.cols * INV.rows; }

/* ================= 背包介面 ================= */
let sel = null, hooks = {};
export function bindBag(h) { hooks = h; $('bagX').onclick = closeBag; $('bag').addEventListener('pointerdown', e => { if (e.target.id === 'bag') closeBag(); }); }
export const bagOpen = () => !$('bag').hidden;
// 改裝頁（T-020 第二個 PR）：modGun＝正在看哪一把槍、modOpen＝展開了哪一欄的零件清單
let modGun = null, modOpen = null;
export const modPage = () => modGun;
// 背包說明裡的一行：裝了哪些改裝
export function modLine(id) { const m = Object.values(modsOf(id)); return m.length ? `<br>改裝：${m.map(k => ITEMS[k]?.name || k).join('、')}` : ''; }
// 這把槍改裝後的效果（給玩家看的一句話）
function modEffect(id) {
  const out = []; for (const k of Object.values(modsOf(id))) { const pt = PART[k]; if (pt?.hip) out.push(`${ITEMS[k].name}：腰射與移動時的瞄準線 ×${pt.hip}（最細不變；縮的速度不變，所以從腰射合到最細比較快）`); }
  return out.length ? out.join('<br>') : '沒有改裝。';
}
function renderMod() {
  const id = modGun, d = ITEMS[id], wd = WPN[id], M = $('modp'), T = (k, on) => hooks.modT?.(k, on) ?? (on ? PART[k].t : PART[k].off);
  let rows = '';
  for (const sl of wd.slots) {
    const cur = partIn(id, sl), open = modOpen === sl;
    rows += `<div class="mrow${open ? ' open' : ''}" data-slot="${sl}"><span class="mn">${SLOT[sl]}</span><b class="${cur ? '' : 'none'}">${cur ? esc(ITEMS[cur].name) : '空'}</b>`
      + (cur ? (hooks.room && !hooks.room(cur) ? '<button disabled>背包滿了，拆不下來</button>' : `<button data-off="${sl}">拆下（${T(cur, false)} 秒）</button>`) : `<button data-pick="${sl}">${open ? '收起' : '選零件'}</button>`) + '</div>';
    if (open && !cur) {
      const ps = [...new Set(INV.items.map(i => i.id))].filter(k => PART[k]?.slot === sl);
      rows += '<div class="mlist">' + (ps.length ? ps.map(k => fits(k, id) ? `<button data-on="${k}">裝上${esc(ITEMS[k].name)}（${T(k, true)} 秒）</button>` : `<span class="no">${esc(ITEMS[k].name)}：這把槍裝不上</span>`).join('')
        : '<span class="no">背包裡沒有能裝在這一欄的零件。</span>') + '</div>';
    }
  }
  M.innerHTML = `<div class="mh"><button data-back>‹ 返回背包</button><b>改裝：${esc(d.name)}</b><small>${condHtml(id)}</small></div>`
    + `<div class="mb"><div class="mg">${d.icon ? `<img src="${d.icon}" alt="">` : ''}<p>${modEffect(id)}</p><p class="hint2">裝上、拆下時要停下來，不能移動；受傷會中斷，零件不會不見。</p></div><div class="ms">${rows}</div></div>`;
  M.querySelector('[data-back]').onclick = () => { modGun = null; play('click', .6); renderBag(); };
  M.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { modOpen = modOpen === b.dataset.pick ? null : b.dataset.pick; play('click', .6); renderBag(); });
  M.querySelectorAll('[data-on]').forEach(b => b.onclick = () => { const k = b.dataset.on; modOpen = null; hooks.mod?.(id, PART[k].slot, k); if (bagOpen()) renderBag(); });
  M.querySelectorAll('[data-off]').forEach(b => b.onclick = () => { hooks.mod?.(id, b.dataset.off, null); if (bagOpen()) renderBag(); });
}
// 從裝備頁按「改裝」：直接打開那把槍的改裝頁（T-028）
// quiet === true：從裝備頁切換過來，不算真的打開、關上背包，不播開關背包的聲音（主人 2026-12-14）；按鈕直接綁 closeBag 時傳進來的是事件，不算
export function openMod(id, quiet) { modGun = id; modOpen = null; openBag(quiet); }
// 打開背包的聲音前半秒很小聲，最大聲的一段常常落在按「關閉」的那一刻，聽起來像關閉鈕自己有聲音（主人 2026-12-17 錄影）：跳過空白、關背包時把它停掉
let zipH = null;
function stopZip() { if (!zipH || !AC) return; const { s, g } = zipH, t = AC.currentTime; zipH = null; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .03); s.stop(t + .04); } catch (e) { } }
export function openBag(quiet) { if (quiet !== true) { stopZip(); zipH = play('zipper', .7, undefined, undefined, { from: .28 }); } $('bag').hidden = false; sel = sel && INV.items.includes(sel) ? sel : null; renderBag(); hooks.onOpen?.(); }
export function closeBag() {   // 關背包不出聲（主人 2026-12-17）
  modGun = null; modOpen = null; if ($('bag').hidden) return; stopZip(); $('bag').hidden = true; hooks.onClose?.(); }
function esc(s) { return String(s).replace(/[<>&"]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m])); }
const equipped = id => INV.firearm === id || INV.melee === id;
export function renderBag() {
  if (modGun && !INV.items.some(i => i.id === modGun)) modGun = null;   // 那把槍不在背包了（丟掉、被搶）：回到背包
  $('bb').hidden = !!modGun; $('modp').hidden = !modGun; if (modGun) { $('bagCap').textContent = `${usedCells()} / ${INV.cols * INV.rows} 格`; return renderMod(); }
  const L = layout(INV.items), g = $('grid'); let h = ''; g.style.gridTemplateRows = `repeat(${INV.rows},var(--cell,62px))`;
  for (let r = 0; r < INV.rows; r++) for (let c = 0; c < INV.cols; c++) if (!L.occ[r][c]) h += `<div class="slot empty" style="grid-row:${r + 1};grid-column:${c + 1}"></div>`;
  L.pos.forEach(p => {
    const d = ITEMS[p.it.id], idx = INV.items.indexOf(p.it), wd = d.weaponId ? WPN[p.it.id] : null;
    const badge = wd ? `${INV.mags[p.it.id] ?? 0}/${wd.cap}` : d.stack > 1 ? '×' + p.it.n : '';
    h += `<button class="slot${sel === p.it ? ' sel' : ''}${equipped(p.it.id) ? ' eq' : ''}" data-i="${idx}" style="grid-row:${p.r + 1};grid-column:${p.c + 1}/span ${p.w}">${d.icon ? `<img src="${d.icon}" alt="">` : `<span class="noimg">${esc(d.name)}</span>`}${badge ? `<i>${badge}</i>` : ''}${equipped(p.it.id) ? '<em>裝備中</em>' : ''}</button>`;
  });
  g.innerHTML = h;
  g.querySelectorAll('button.slot').forEach(b => b.onclick = () => { sel = INV.items[+b.dataset.i]; play('click', .6); renderBag(); });
  $('bagCap').textContent = `${usedCells()} / ${INV.cols * INV.rows} 格`;
  renderDetail();
}
// 裝備欄（參考文字版：欄位名稱、圖示、名字與一行說明、收起）；手上那一格標金色。點另一欄就換成手上拿那一把（T-028，主人 2026-12-13：不用「換手上的武器」鈕）
export function renderEquip() {
  const E = $('eqc'); if (!E) return; const gun = INV.firearm, mel = INV.melee, wd = gun && WPN[gun], m = MELEE[mel];
  const ico = id => ITEMS[id]?.icon ? `<img src="${ITEMS[id].icon}" alt="">` : '<span class="noico"></span>';
  const row = (k, lab, id, name, sub, canOff) => `<div class="erow${INV.hand === k ? ' on' : ''}" data-hand="${k}"><span class="sl">${lab}</span>${ico(id)}<div class="in"><b>${esc(name)}</b><small>${sub}</small></div>${canOff ? `<button data-off="${k}">收起</button>` : ''}</div>`;
  E.innerHTML = '<div class="cat">裝備</div>' + row('gun', '槍', gun, gun ? ITEMS[gun].name : '沒有', wd ? `槍內 ${INV.mags[gun] ?? 0} / ${wd.cap}　備用 ${count(wd.ammo)}<br>${condHtml(gun, 1)}` : '在背包點槍，按「裝備」', !!gun)
    + row('melee', '近戰', mel, ITEMS[mel]?.name || m?.name || '徒手', m ? `傷害 ${m.dmg[0]}～${m.dmg[1]}` : '', mel !== 'fists');
  E.querySelectorAll('button[data-off]').forEach(b => b.onclick = () => { hooks.unequip?.(b.dataset.off); hooks.equipChanged?.(); });
  E.querySelectorAll('[data-hand]').forEach(r => r.onclick = e => { if (e.target.closest('button') || INV.hand === r.dataset.hand || (r.dataset.hand === 'gun' && !gun)) return; play('click', .6); hooks.swap?.(r.dataset.hand); hooks.equipChanged?.(); });
}
// 槍的狀態一行（T-020）：狀態 xx%／最大 yy%、卡住了什麼、過熱；short＝裝備欄用的短版（手機橫向很窄）
export function condHtml(id, short) {
  const c = INV.cond[id] || [100, 100], j = INV.jam[id], h = INV.heat[id] || 0;
  let s = `<b style="color:${condColor(c[0])}">狀態 ${Math.round(c[0])}%</b>${short ? '' : `／最大 ${Math.round(c[1])}%（${condWord(c[0])}）`}`;
  if (j) s += ` <b style="color:#e06a5a">${short ? '卡彈' : '卡彈' + (j.known ? '：' + MALF[j.k].name : '（還沒檢查）')}</b>`;
  if (h > JAM.heatHot) s += ` <b style="color:#e0a46a">${short ? '過熱' : '槍管過熱'}</b>`;
  return s;
}
function renderDetail() {
  const D = $('det'); if (!sel) { D.innerHTML = `<p class="hint2">點一個物品查看。</p>${hooks.statusHtml?.() || ''}`; return; }
  const d = ITEMS[sel.id], wd = WPN[sel.id], m = MELEE[sel.id];
  let info = '', acts = [];
  if (wd || m) info = clsLine(sel.id) + (wd ? '<br>' : '');
  if (wd) { info += `槍內 ${INV.mags[sel.id] ?? 0} / ${wd.cap} 發　・　備用 ${count(wd.ammo)} 發<br>${{ bolt: '栓動，每發手動拉槍機', semi: '半自動', burst: wd.burst + ' 發點放', pump: '泵動，每發手動上膛' }[wd.mode]}　・　${wd.reload === 'single' ? '逐發填彈' : '更換彈匣'}`; info += '<br>' + condHtml(sel.id) + modLine(sel.id); if (INV.firearm !== sel.id) acts.push(['equip', '裝備']); if (hooks.service && count('gunkit')) acts.push(['service', '保養']); if (hooks.mod && wd.slots?.length) acts.push(['mod', '改裝']); }
  else if (m) { if (INV.melee !== sel.id) acts.push(['equip', '裝備']); }
  else if (d.cat === 'ammunition') { const who = Object.entries(WPN).filter(([, w]) => w.ammo === sel.id).map(([k]) => ITEMS[k]?.name).filter(Boolean); info = `${count(sel.id)} 發${who.length ? '　・　' + who.join('、') + ' 使用' : ''}`; }
  else if (PART[sel.id]) { const pt = PART[sel.id]; info = `改裝零件（${SLOT[pt.slot]}）　・　${count(sel.id)} 個<br>裝得上：${pt.guns.map(g => ITEMS[g]?.name).filter(Boolean).join('、')}`; }
  else { info = (ICLS[sel.id] ? clsLine(sel.id) + '　・　' : '') + (d.stack > 1 ? `${count(sel.id)} 個` : ''); const u = hooks.useLabel?.(sel.id); if (u) acts.push(['use', u]); }
  if (hooks.drop && !equipped(sel.id)) acts.push(['drop', '丟在地上']);
  D.innerHTML = `<div class="dh">${d.icon ? `<img src="${d.icon}" alt="">` : ''}<div><b>${esc(d.name)}</b><small>${info}</small></div></div><p>${esc(d.desc || '')}</p><div class="acts">${acts.map(([k, t]) => `<button data-a="${k}">${t}</button>`).join('')}</div>`;
  D.querySelectorAll('button[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a, id = sel.id; if (a === 'equip') hooks.equip?.(id); if (a === 'use') hooks.use?.(id); if (a === 'service') hooks.service?.(id); if (a === 'mod') { modGun = id; modOpen = null; } if (a === 'drop') hooks.drop?.(sel); if (!INV.items.includes(sel)) sel = null; if (!bagOpen()) return; renderBag(); });
}
