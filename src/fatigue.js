// 時間與疲勞（T-024 第一個 PR，主人 2026-12-14 定案，細節見 docs/DESIGN.md「疲勞」）
// 時間：現實 1 秒＝遊戲 30 秒，從第 1 天 20:00 開始走。連線時房主說了算（畫面訊息帶著 NOW.s），疲勞各算各的。
// 疲勞：0～100%，醒著越久、做越多事越累，不受屬性影響；越累懲罰越重（分段），逼玩家一定要休息。
// 休息（睡覺把疲勞降回來）、短暫失神、營火在 rest.js（T-024 第二個 PR）。
// 這個檔只放資料與換算，不碰畫面，單元測試直接 import。數值都是暫定，試玩再調。
export const TIME = { scale: 30, day0: 1, hour0: 20 };
export const NOW = { s: 0 };   // 開場後過了幾秒（遊戲時間）
export const advance = dt => { NOW.s += dt * TIME.scale; };
export const clockOf = (s = NOW.s) => { const h = TIME.hour0 + s / 3600; return { day: TIME.day0 + Math.floor(h / 24), hour: h % 24 }; };
export const hhmm = (s = NOW.s) => { const m = Math.floor(clockOf(s).hour * 60 + 1e-6); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
export const setHour = h => { NOW.s = (((h - TIME.hour0) % 24) + 24) % 24 * 3600; };   // 測試與試玩工具用

// 天色：只影響光線（主人選），黑暗相關的規則不跟著變
// daylight：0＝夜晚、1＝白天，清晨 05～08 漸亮、黃昏 17～20 漸暗；warm：日出、日落前後偏橘（0～1）
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
export const daylight = h => Math.min(ramp(h, 5, 8), 1 - ramp(h, 17, 20));
export const warm = h => { const d = daylight(h); return 4 * d * (1 - d); };

// 疲勞
// full：什麼都不做，醒幾小時到 100%（24：醒 16 小時約 67%）；move、run：走路、跑步時累積快幾成；swing：近戰每揮一下加多少 %
export const FAT = { full: 24, move: .3, run: .6, swing: .1 };
// 分段：from＝疲勞到多少 % 進入這一段
// slow：瞄準線合起來、換彈、換槍、排除卡彈的時間倍率；work：搜索、用醫療用品、保養、急救隊友的時間倍率；
// move：走路速度倍率（跑步速度不受疲勞影響）；stam：跑步消耗體力的倍率（再累都能跑、速度一樣，只是體力掉得很快；主人 2026-12-14 選）；spread：瞄準線寬度倍率（子彈更散）；vig：畫面邊緣變暗（0～1）
export const TIERS = [
  { from: 0, name: '清醒', slow: 1, work: 1, move: 1, stam: 1, spread: 1, vig: 0 },
  { from: 50, name: '疲倦', slow: 1.15, work: 1.25, move: 1, stam: 1, spread: 1, vig: 0 },
  { from: 75, name: '很累', slow: 1.35, work: 1.5, move: .9, stam: 1.25, spread: 1.25, vig: 0 },
  { from: 90, name: '精疲力竭', slow: 1.6, work: 2, move: .8, stam: 1.5, spread: 1.5, vig: .6 },
  { from: 100, name: '撐不住了', slow: 2, work: 3, move: .65, stam: 2, spread: 2, vig: 1 },
];
export const TIRED = { v: 0 };   // 目前角色的疲勞（%）
export const tierIx = (v = TIRED.v) => { let i = 0; for (let k = 0; k < TIERS.length; k++) if (v >= TIERS[k].from) i = k; return i; };
export const tier = (v = TIRED.v) => TIERS[tierIx(v)];
// 每遊戲小時累積多少 %：act＝'' 站著、'move' 走路、'run' 跑步
export const rate = act => 100 / FAT.full * (1 + (act === 'run' ? FAT.run : act === 'move' ? FAT.move : 0));
// 過了 dt 秒（現實時間）；回傳有沒有跨進更累的一段（畫面用來提示）
export function tire(dt, act) { const a = tierIx(); TIRED.v = Math.min(100, TIRED.v + rate(act) * NEED.tire * dt * TIME.scale / 3600); return tierIx() > a; }
export function swing() { const a = tierIx(); TIRED.v = Math.min(100, TIRED.v + FAT.swing); return tierIx() > a; }
// 疲勞以外、暫時疊上去的倍率（T-024 第二個 PR）：剛被驚醒的幾秒動作遲鈍、睡地板醒來痠痛（瞄準線變粗）；由 rest.js 的 afterTick 設定
export const EXTRA = { slow: 1, move: 1, spread: 1 };
// 飢餓與口渴（T-031）的懲罰倍率，由 food.js 的 apply 寫入；tire：很渴或很餓時疲勞累積快 ×1.5
export const NEED = { slow: 1, work: 1, move: 1, spread: 1, tire: 1 };
export const slowK = () => tier().slow * EXTRA.slow * NEED.slow, workK = () => tier().work * NEED.work, moveK = () => tier().move * EXTRA.move * NEED.move, stamK = () => tier().stam, spreadK = () => tier().spread * EXTRA.spread * NEED.spread, vig = () => tier().vig;
// 跨進每一段時的提示
export const TIER_MSG = ['', '你開始覺得累了，手上的動作慢了一點。', '你很累了：瞄不穩，腳步也變重。', '你精疲力竭，眼前發黑。該找地方休息了。', '你快撐不住了，連槍都舉不穩。'];
