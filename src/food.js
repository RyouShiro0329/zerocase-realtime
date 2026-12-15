// 飢餓與口渴（T-031，主人 2026-12-15 定案；docs/DESIGN.md「飢餓與口渴」）：0～100 點，100＝不渴、吃飽，越低越渴越餓。
// 消耗照遊戲時間＋活動算（跟疲勞一樣越動越快），分段懲罰透過 fatigue.js 的 NEED 倍率接到動作速度、走路、瞄準線。
// 接線在 main.js：needTick（每張畫面）、FOODUSE（吃喝）、洗手台。數值都是暫定，試玩再調。
import { NEED } from './fatigue.js';

// thi、hun：站著不動每小時（遊戲時間）掉幾點；move、run：走路、跑步快幾成；swing：近戰每揮一下口渴再掉幾點；sleep：睡著時的倍率
// start：開場的值；thirstHp／hungerHp：見底後每 thirstEvery／hungerEvery 秒（遊戲時間）扣多少生命
export const NEEDS = { thi: 6, hun: 3, move: .3, run: 1, swing: .2, sleep: .5, start: 80, thirstHp: 20, thirstEvery: 3600, hungerHp: 20, hungerEvery: 21600 };
export const HT = { thi: NEEDS.start, hun: NEEDS.start, dThi: 0, dHun: 0 };   // dThi／dHun：見底以後累積了幾秒，到了就扣一次生命

// 分段（from 以上就是這一段，跟疲勞的 TIERS 反過來：數值越低越糟）
// slow：瞄準線合起來、換彈、換槍、排除卡彈；work：搜索、醫療用品、保養、急救隊友；move：走路；spread：瞄準線寬度；tire：疲勞累積
export const THIRST = [
  { from: 70, name: '不渴', slow: 1, work: 1, move: 1, spread: 1, tire: 1 },
  { from: 30, name: '還好', slow: 1, work: 1, move: 1, spread: 1, tire: 1 },
  { from: 10, name: '很渴', slow: 1.1, work: 1.1, move: 1, spread: 1, tire: 1.5 },
  { from: 0, name: '快脫水', slow: 1.25, work: 1.25, move: .9, spread: 1.15, tire: 1.5 },
];
export const HUNGER = [
  { from: 70, name: '吃飽', tire: 1, melee: 1 },
  { from: 30, name: '還好', tire: 1, melee: 1 },
  { from: 0, name: '肚子餓', tire: 1.5, melee: 1 },
];
// 見底（0）另外算一段：口渴「脫水」照快脫水的懲罰再加扣生命；飢餓「餓壞了」近戰傷害、打退 −10%，加扣生命
export const EMPTY = { thi: '脫水', hun: '餓壞了', melee: .9 };
const ix = (L, v) => { for (let i = 0; i < L.length; i++) if (v >= L[i].from) return i; return L.length - 1; };
// 段落編號：0、1 沒事，越大越糟；見底再多一段
export const thiIx = (v = HT.thi) => v <= 0 ? THIRST.length : ix(THIRST, v);
export const hunIx = (v = HT.hun) => v <= 0 ? HUNGER.length : ix(HUNGER, v);
export const thiName = (v = HT.thi) => v <= 0 ? EMPTY.thi : THIRST[ix(THIRST, v)].name;
export const hunName = (v = HT.hun) => v <= 0 ? EMPTY.hun : HUNGER[ix(HUNGER, v)].name;
const thiT = (v = HT.thi) => THIRST[Math.min(ix(THIRST, v), THIRST.length - 1)];
const hunT = (v = HT.hun) => HUNGER[Math.min(ix(HUNGER, v), HUNGER.length - 1)];
// 近戰傷害、打退的倍率（餓壞了 −10%）
export const meleeK = () => HT.hun <= 0 ? EMPTY.melee : 1;
// 把目前的懲罰寫進 fatigue.js 的 NEED（疲勞那邊的 slowK、workK、moveK、spreadK、累積速度會乘上它）
export function apply() {
  const t = thiT(), h = hunT();
  NEED.slow = t.slow; NEED.work = t.work; NEED.move = t.move; NEED.spread = t.spread;
  NEED.tire = Math.max(t.tire, h.tire);   // 很渴又很餓：只算一次（文字版「合計只扣一次」）
}

// 每小時掉幾點（act：''、'move'、'run'；sleep：是不是睡著）
export const rateOf = (k, act, sleep) => NEEDS[k] * (1 + (act === 'run' ? NEEDS.run : act === 'move' ? NEEDS.move : 0)) * (sleep ? NEEDS.sleep : 1);
// 過了 sec 秒遊戲時間：扣兩條、算見底的生命損失。回傳 { up: [跨進更糟一段的提示], hp: 要扣的生命, why: 原因 }
export function tick(sec, act, sleep) {
  const out = { up: [], hp: 0, why: [] }; if (!(sec > 0)) return out;
  const t0 = thiIx(), h0 = hunIx();
  HT.thi = Math.max(0, HT.thi - rateOf('thi', act, sleep) * sec / 3600);
  HT.hun = Math.max(0, HT.hun - rateOf('hun', act, sleep) * sec / 3600);
  if (thiIx() > t0) out.up.push(THI_MSG[thiIx()]);
  if (hunIx() > h0) out.up.push(HUN_MSG[hunIx()]);
  if (HT.thi <= 0) { HT.dThi += sec; while (HT.dThi >= NEEDS.thirstEvery) { HT.dThi -= NEEDS.thirstEvery; out.hp += NEEDS.thirstHp; out.why.push('thi'); } } else HT.dThi = 0;
  if (HT.hun <= 0) { HT.dHun += sec; while (HT.dHun >= NEEDS.hungerEvery) { HT.dHun -= NEEDS.hungerEvery; out.hp += NEEDS.hungerHp; out.why.push('hun'); } } else HT.dHun = 0;
  apply(); return out;
}
// 近戰每揮一下
export function swing() { const a = thiIx(); HT.thi = Math.max(0, HT.thi - NEEDS.swing); apply(); return thiIx() > a ? THI_MSG[thiIx()] : ''; }
// 吃喝：加上去（最多 100），回傳實際變化
export function gain(thi = 0, hun = 0) {
  const a = HT.thi, b = HT.hun;
  HT.thi = Math.max(0, Math.min(100, HT.thi + thi)); HT.hun = Math.max(0, Math.min(100, HT.hun + hun));
  if (HT.thi > 0) HT.dThi = 0; if (HT.hun > 0) HT.dHun = 0; apply();
  return { thi: HT.thi - a, hun: HT.hun - b };
}
export function reset(thi = NEEDS.start, hun = NEEDS.start) { HT.thi = thi; HT.hun = hun; HT.dThi = HT.dHun = 0; apply(); }

// 跨進更糟一段時的提示（照文字版的句子）
export const THI_MSG = ['', '', '你的喉嚨乾得發痛。需要喝水。', '你的嘴唇裂開了，頭一陣一陣地痛。', '你嚴重脫水，眼前一陣陣發黑。'];
export const HUN_MSG = ['', '', '你的胃在抽痛。需要吃點東西。', '你餓得手腳發軟。'];
export const HP_MSG = { thi: '你嚴重脫水，眼前一陣陣發黑。', hun: '你餓得手腳發軟。' };

// 食物與水：thi、hun 是加多少（負的是更渴）；inf：感染加多少；t：要停下來幾秒；leaves：吃完留下什麼；verb：喝或吃
export const FOOD = {
  water: { thi: 25, t: 3, leaves: 'bottle', verb: '喝' },
  water15: { thi: 60, t: 5, leaves: 'bottle15', verb: '喝' },
  tap: { thi: 25, inf: 4, t: 3, leaves: 'bottle', verb: '喝' },
  tap15: { thi: 60, inf: 4, t: 5, leaves: 'bottle15', verb: '喝' },
  cola: { thi: 13, hun: 4, t: 3, verb: '喝' },
  coffee: { thi: 10, t: 3, verb: '喝' },
  bar: { hun: 6, t: 3, verb: '吃' },
  nuts: { hun: 8, t: 4, verb: '吃' },
  cookie: { hun: 10, thi: -4, t: 5, verb: '吃' },
  noodle: { hun: 11, thi: -8, t: 6, verb: '吃' },
  chips: { hun: 12, thi: -4, t: 5, verb: '吃' },
  // 罐頭（T-031 第二個 PR）：冷吃就可以，但要用開罐器或刀打開（open：開罐器的秒數；刀要 knifeT 秒）；吃完留下空罐
  can_stew: { hun: 10, t: 4, open: true, leaves: 'tin', verb: '吃' },
  can_beans: { hun: 10, t: 4, open: true, leaves: 'tin', verb: '吃' },
};
FOOD.cola.leaves = 'tin';   // 可樂罐也能當煮水的容器（主人 2026-12-15）
// 開罐頭：開罐器（不會用掉）或野戰軍刀（比較慢）
export const OPEN = { opener: 'opener', knives: ['fieldKnife'], knifeT: 10 };
// 營火煮食（T-031 第二個 PR，主人選 A＋B）：營火旁、身上有容器才能煮。鍋子不會用掉；空罐只能煮水，而且比較慢
// boil：把一瓶生水煮沸變成乾淨的水；pasta、rice：一定要煮才能吃，用掉一瓶水（生水也行，煮過就乾淨了），飢餓 +30
export const COOK = {
  boil: { name: '把生水煮沸', t: 10, pots: ['pot', 'tin'] },
  pasta: { name: '煮義大利麵', t: 15, hun: 30, item: 'pasta', pots: ['pot'] },
  rice: { name: '煮白米飯', t: 20, hun: 30, item: 'rice', pots: ['pot'] },
};
export const TIN_SLOW = 1.5;                                   // 用空罐煮水要多花的倍數
export const CLEAN = { tap: 'water', tap15: 'water15' };       // 煮沸：生水 → 乾淨的水（瓶子大小不變）
export const COOK_WATER = ['tap', 'water', 'tap15', 'water15']; // 煮麵煮飯用掉哪一瓶水（先用生水）
export const BOTTLE_OF = { water: 'bottle', tap: 'bottle', water15: 'bottle15', tap15: 'bottle15' };
// 這一道能不能煮：has(id) 回傳背包裡有幾個。回傳 { ok, pot, why, t }
export function cookCheck(k, has) {
  const c = COOK[k], pot = c.pots.find(id => has(id) > 0);
  if (!pot) return { ok: false, why: c.pots.length > 1 ? '要有鍋子或空罐' : '要有鍋子' };
  if (k === 'boil') { if (!Object.keys(CLEAN).some(id => has(id) > 0)) return { ok: false, why: '身上沒有沒消毒的水' }; }
  else { if (!(has(c.item) > 0)) return { ok: false, why: '身上沒有' + (k === 'pasta' ? '義大利麵' : '白米') }; if (!COOK_WATER.some(id => has(id) > 0)) return { ok: false, why: '要一瓶水' }; }
  return { ok: true, pot, t: c.t * (pot === 'tin' ? TIN_SLOW : 1) };
}
// 洗手台（主人 2026-12-15）：直接喝一次；有空瓶時可以裝成沒消毒的自來水帶走
export const SINK = { thi: 10, inf: 4, t: 3, fill: { bottle: 'tap', bottle15: 'tap15' } };
// 吃喝的結算文字（照文字版「口渴 +25　飢餓 +4」的格式）
export const sumLine = (d, inf) => [d.thi && `口渴 ${d.thi > 0 ? '+' : ''}${Math.round(d.thi)}`, d.hun && `飢餓 ${d.hun > 0 ? '+' : ''}${Math.round(d.hun)}`, inf && `感染 +${inf}`].filter(Boolean).join('　');
// 會不會白吃：只加口渴的已經不渴、只加飢餓的已經吃飽
export const wasted = f => (f.thi > 0 && !(f.hun > 0) && HT.thi >= 100) || (f.hun > 0 && !(f.thi > 0) && HT.hun >= 100) || (f.thi > 0 && f.hun > 0 && HT.thi >= 100 && HT.hun >= 100);
apply();
