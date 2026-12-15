// 休息、短暫失神、營火（T-024 第二個 PR，主人 2026-12-14 定案，細節見 docs/DESIGN.md「疲勞」的「休息」）
// 沒有安全區，哪裡都能睡。睡覺時畫面變黑、時間快轉，世界照樣運作：同一層的敵人照原本的 AI 以幾十倍速度真的走動（主人選「真的加速模擬」）。
// 恢復量照「睡了多少遊戲時間」算，所以被吵醒只拿到一部分；連線時有人沒睡就不快轉，躺著的人照正常的時間流速慢慢恢復。
// 這個檔只放資料與換算，不碰畫面，單元測試直接 import。數值都是暫定，試玩再調。
import { NOW, EXTRA, TIRED, daylight } from './fatigue.js';

// nap、deep：h＝睡幾小時（遊戲時間）、rec＝在床上睡滿恢復多少 % 疲勞
// place：睡的地方的恢復倍率；fireFloor：睡在燒著的營火旁邊的地板
// ff：快轉倍率（48 倍：小睡 4 小時約等 10 秒、深睡 8 小時約 20 秒）；step：快轉時每一步模擬幾秒；budget：每張畫面最多花幾毫秒模擬（手機慢就睡久一點，不會卡死）
// reach：離床、沙發多近算睡在上面；aware：這個距離內有正過來查看的敵人就不能睡（在追的不看距離）；napWake：小睡時敵人靠近到這個距離就醒；bangWake：深睡時這個距離內有撞門、破門聲就醒
// grog：被驚醒後動作遲鈍幾秒（現實時間）；soreH：睡地板醒來痠痛幾小時（遊戲時間），至少要睡 soreMin 小時才會痠痛；wakeFade：驚醒時眼睛花幾秒才完全睜開（中間會闔上兩次）；wakeSoft：自己醒來時睜眼的秒數
export const REST = {
  nap: { name: '小睡片刻', h: 4, rec: 35 }, deep: { name: '深層睡眠', h: 8, rec: 100 },
  place: { bed: 1, sofa: .8, floor: .6 }, placeName: { bed: '床', sofa: '沙發', floor: '地板' }, fireFloor: .8,
  ff: 48, step: .1, budget: 10, reach: 1, aware: 20, napWake: 5, bangWake: 10,
  grog: 4, grogSlow: 1.5, grogMove: .6, soreH: 2, soreMin: 1, soreSpread: 1.25, wakeFade: 2.8, wakeSoft: 1,
};
export const placeK = (place, fire) => place === 'floor' && fire ? REST.fireFloor : REST.place[place];
// 睡滿可以恢復多少 % 疲勞
export const recover = (kind, place, fire) => REST[kind].rec * placeK(place, fire);
// 開始休息：回傳這一次睡眠的狀態（from：開始時的疲勞；end：睡滿的時刻；per：每遊戲秒恢復多少 %）
export function begin(kind, place, fire, now = NOW.s) {
  const sec = REST[kind].h * 3600;
  return { kind, place, fire: !!fire, t0: now, last: now, end: now + sec, per: recover(kind, place, fire) / sec, from: TIRED.v };
}
// 睡覺中每張畫面呼叫：照經過的遊戲時間恢復疲勞；回傳是不是睡滿了
export function restTick(S, now = NOW.s) {
  const t = Math.min(now, S.end), d = Math.max(0, t - S.last); S.last = Math.max(S.last, t);
  TIRED.v = Math.max(0, TIRED.v - S.per * d);
  return now >= S.end;
}
// 能不能開始休息：回傳不能的原因（可以就回傳空字串）。條件（主人定案）：附近沒有察覺到你的感染者、沒有在流血
export function blocked(P, enemies) {
  if (P.dead) return '你現在站不起來，更別說好好休息。';
  if (P.grabT > 0 || P.downT > 0 || P.rootT > 0 || P.burnT > 0) return '現在不是休息的時候。';
  if (P.bleed) return '你還在流血。先包紮，不然睡下去就醒不來了。';
  if (enemies.some(e => !e.dead && e.state === 'chase')) return '這一層有東西正在追人，遲早會找過來，現在睡不得。';   // 在追的不看距離、不看追的是誰（主人 2026-12-14）
  if (aware(P, enemies)) return '附近有東西察覺到你了，現在睡不得。';
  return '';
}
// 有沒有察覺到你的敵人：這一層有任何一隻在追（不管多遠、追的是誰：牠終究會追過來，主人 2026-12-14），或 aware 公尺內有正在過來查看的
export const aware = (P, enemies) => enemies.some(e => !e.dead && (e.state === 'chase' || (e.state === 'investigate' && Math.hypot(e.x - P.x, e.z - P.z) <= REST.aware)));
// 小睡（淺眠）：有東西走近、或已經在追你，就醒；站著不動的不算（不然隔壁房間站著一隻就永遠睡不著）
export const napWake = (P, enemies) => enemies.some(e => !e.dead && Math.hypot(e.x - P.x, e.z - P.z) <= REST.napWake && (e.state === 'chase' || (e.moveSpeed || 0) > .05));
// 深睡（睡得沉）：撞門、破門、砸玻璃的聲音在一段距離內才醒（被打到另外算，一定醒）
const BANG = new Set(['bang', 'crack', 'glass']);
export const isBang = k => BANG.has(k);
export const bangWake = (P, kind, x, z) => BANG.has(kind) && Math.hypot(x - P.x, z - P.z) <= REST.bangWake;

// 醒來之後：驚醒的幾秒動作遲鈍；睡地板痠痛一陣子（旁邊有營火也一樣，地板還是地板）
export const AFTER = { grogT: 0, soreS: -1 };
export function wake(S, startled, now = NOW.s) {
  if (startled) AFTER.grogT = REST.grog;
  const sore = S.place === 'floor' && now - S.t0 >= REST.soreMin * 3600; if (sore) AFTER.soreS = now + REST.soreH * 3600;
  return { hours: (now - S.t0) / 3600, from: S.from, to: TIRED.v, sore };
}
export const groggy = () => AFTER.grogT > 0, sore = (now = NOW.s) => now < AFTER.soreS;
export function afterTick(dt, now = NOW.s) {
  AFTER.grogT = Math.max(0, AFTER.grogT - dt);
  EXTRA.slow = groggy() ? REST.grogSlow : 1; EXTRA.move = groggy() ? REST.grogMove : 1; EXTRA.spread = sore(now) ? REST.soreSpread : 1;
}

// 半夢半醒聽到的動靜（主人 2026-12-15 選，T-024 第三個 PR）：睡覺的黑畫面上，用淡淡的字寫出快轉時真的發生、而且聽得到的聲音（聽不聽得到照 sense.js，跟平常一樣）。
// 只寫聲音，不寫看到的東西；遠近照距離，隔著牆的另外說。同一句話 DREAM.same 秒（現實時間）內不重複，畫面上最多 DREAM.max 句，每句留 DREAM.life 秒。
export const DREAM = { near: 5, mid: 10, same: 3, max: 3, life: 6, rainEvery: 3 * 3600 };
const DREAM_SND = [[/^(bang)$/, '有東西在撞門'], [/^(crack)$/, '木頭裂開的聲音'], [/^(glass)$/, '玻璃碎了一地'], [/^(zstep)$/, '拖著腳步的聲音'], [/^(step)$/, '有人走動的腳步聲'],
  [/^(groan)$/, '低低的呻吟'], [/^(door_open)$/, '門被推開的聲音'], [/^(door_close)$/, '門關上的聲音'], [/_fire$/, '槍響'], [/^(boom)$/, '一聲爆炸'], [/^(claw|bite|exp_atk)$/, '扭打的聲音']];
// 回傳要寫在黑畫面上的那一句；這種聲音不寫就回傳 null。d：離你多遠（公尺換算前的格數），wall：中間隔著牆
export function dreamLine(kind, d, wall) {
  const m = DREAM_SND.find(([re]) => re.test(kind || '')); if (!m) return null;
  return `${wall ? '隔著牆，' : ''}${d <= DREAM.near ? '就在附近' : d <= DREAM.mid ? '不遠處' : '遠處'}${m[1].startsWith('有') ? m[1] : '傳來' + m[1]}。`;
}
// 雨聲：睡著時每 rainEvery 遊戲秒提一次（室內打在窗上，戶外打在身上）
export const rainLine = indoor => indoor ? '雨一直打在窗上。' : '雨水打在身上，冷得發抖。';

// 躺下時慢慢闔上眼（主人 2026-12-15）：用失神同一個橢圓形的眼睛，CLOSE.t 秒（現實時間）闔上，中間眼皮輕輕抬一下；闔上之後才變黑畫面、開始快轉
export const CLOSE = { t: 2.4 };
const SHUT = [[0, 0], [.45, .62], [.58, .5], [1, 1]];

// 短暫失神（主人 2026-12-14 選）：只在「撐不住了」（疲勞 100%）才有，每 60 秒一次，不用機率。
// 畫面照主人給的參考影片（第一人稱睜眼、閉眼）：眼睛是寬寬的杏仁形開口、邊緣柔和，半閉時畫面是糊的。
// 快睡著：眼皮垂下來、撐開、又垂下來，最後撐不住闔上（warn 秒），闔著 dark 秒，再用 open 秒睜開；操作不中斷，只是看不到。疲勞降到 100% 以下就重新計時。
// 驚醒：睜開一條縫、又闔上、睜大一點、眨一下、才完全睜開（REST.wakeFade 秒）。
export const FAINT = { every: 60, warn: 3, dark: 1, open: .6, t: 0 };
// 關鍵格 [進度 0～1, 眼睛閉了多少 0～1]，中間用平滑曲線接
const DROOP = [[0, 0], [.28, .5], [.42, .15], [.68, .8], [.8, .45], [1, 1]];
const STARTLE = [[0, 1], [.18, .72], [.32, 1], [.6, .3], [.72, .82], [1, 0]];
const curve = (ks, p) => { p = Math.max(0, Math.min(1, p)); for (let i = 1; i < ks.length; i++) if (p <= ks[i][0]) { const [a, va] = ks[i - 1], [b, vb] = ks[i], t = (p - a) / (b - a); return va + (vb - va) * t * t * (3 - 2 * t); } return ks[ks.length - 1][1]; };
export const droopCurve = p => curve(DROOP, p), wakeCurve = p => curve(STARTLE, p), closeCurve = p => curve(SHUT, p);
// 眼睛的形狀：橢圓形的開口。v＝閉了多少。上下的半徑（畫面高的 %）照睜開多少變大；左右的半徑（畫面寬的 %）平常是 EYE.rx（眼角剛好在畫面兩邊外面一點），
// 快全睜時兩個半徑都再放大，全睜時整個畫面都在開口裡。邊緣從半徑的 EYE.edge 成開始變暗（柔和的邊）
export const EYE = { rx: 62, ry: 85, edge: .45, wide: .7 };
const wideK = v => { const o = 1 - Math.max(0, Math.min(1, v)), k = Math.max(0, (o - EYE.wide) / (1 - EYE.wide)); return k * k; };
export const eyeRx = v => +(EYE.rx + 250 * wideK(v)).toFixed(1);
export const eyeRy = v => +(EYE.ry * (1 - Math.max(0, Math.min(1, v))) + 200 * wideK(v)).toFixed(1);
// 回傳眼睛閉了多少（0＝睜開、1＝全閉）
export function faintTick(dt, on) {
  if (!on) { FAINT.t = 0; return 0; }
  FAINT.t += dt; const a = FAINT.every - FAINT.warn, end = FAINT.every + FAINT.dark;
  if (FAINT.t >= end + FAINT.open) { FAINT.t = 0; return 0; }
  if (FAINT.t >= end) { const t = (FAINT.t - end) / FAINT.open; return 1 - t * t * (3 - 2 * t); }
  return FAINT.t >= FAINT.every ? 1 : FAINT.t > a ? droopCurve((FAINT.t - a) / FAINT.warn) : 0;
}

// 營火（主人 2026-12-14 選「自己生火」；配方最多三樣，因為之後的合成只有三格）：木柴＋打火機，打火機不會用掉
// build：生火要幾秒；burnH：一份木柴燒幾小時（遊戲時間）；maxH：最多疊到幾小時；warm：離多近睡地板算「睡在營火旁」；lit：照亮半徑（算亮處）
// lure：火光把多遠的敵人引過來（要看得到火）；lureDay：白天在戶外火光不顯眼，範圍打幾折；lureEvery：每隔幾秒（遊戲時間）引一次
export const CAMP = { fuel: 'firewood', tool: 'lighter', build: 6, burnH: 4, maxH: 12, warm: 3, lit: 4, lure: 16, lureDay: .5, lureEvery: 600 };
export const burning = (c, now = NOW.s) => c.until > now;
export const hoursLeft = (c, now = NOW.s) => Math.max(0, c.until - now) / 3600;
// 添一份木柴：還在燒就往後加，熄了就從現在算；最多 maxH 小時
export function addFuel(c, now = NOW.s) { c.until = Math.min(now + CAMP.maxH * 3600, Math.max(c.until, now) + CAMP.burnH * 3600); return c; }
export const lureR = (hour, indoor) => CAMP.lure * (!indoor && daylight(hour) >= .5 ? CAMP.lureDay : 1);
export const nearFire = (camps, x, z, r, now = NOW.s) => camps.some(c => burning(c, now) && Math.hypot(c.x - x, c.z - z) <= r);
