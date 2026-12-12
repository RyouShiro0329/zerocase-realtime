// 槍械狀態與卡彈（T-020，主人 2026-12-12 定案：照《逃離塔克夫》的做法用機率，分小故障與大故障）
// 細節見 docs/DESIGN.md「槍械狀態與卡彈」。這個檔只放資料與換算，不碰畫面，單元測試直接 import。
import * as ST from './stats.js';

// 數值都是暫定（試玩再調）
export const JAM = {
  safe: 93,        // 狀態 93% 以上不會機械故障（塔克夫的門檻）
  p30: .05,        // 狀態 30% 時每發卡彈的機率（曲線：p30 ×（(93－狀態)÷63）^1.5；85% 約 0.2%、60% 約 1.9%、30% 5%、0% 約 9%）
  curve: 1.5,
  majorMin: .1,    // 卡到大故障的比例：狀態 93% 時 10%，越低越高，0% 時 60%
  majorMax: .6,
  magBase: 15,     // 大彈匣比較容易供彈不良：彈匣超過 15 發，每多 30 發機率多 1 倍（MP5 30 發 ×1.5、FAL 20 發 ×1.17），多出來的都算供彈不良
  magPer: 30,
  wear: .008,      // 每開一發扣的狀態＝後座能量（焦耳）× wear（S&W 500 每發 0.52%、MP5 0.024%）
  heatHot: .6,     // 過熱：熱度 0.6 以上開始加機率，到 1 一定卡
  cool: .08,       // 每秒散熱
  inspectT: 1,     // 檢查要幾秒（屬性 0）
  minorT: 1.2,     // 排除小故障（拉槍機）
  majorT: 3.5,     // 排除大故障（拔彈匣、清膛、重新裝回）
  skipInt: 6,      // 智力達到這個數字，卡住時不用檢查就知道是哪一種（建角最高 5，要升級才有）
  serviceT: 8,     // 保養要幾秒（屬性 0）
  serviceLoss: 4,  // 每保養一次，最大狀態降多少（智力越高降得越少：÷（1＋0.05×智力））
};

// 故障種類：小故障（不擊發、退殼不良）拉一次槍機排除；大故障（供彈不良、卡殼）要拔彈匣、清膛、重新裝回
export const MALF = {
  misfire: { name: '不擊發', major: 0, fired: 0, lose: 1, tip: '扣下扳機只聽到「喀」一聲，子彈沒有擊發。拉一次槍機退掉那發彈。' },
  eject: { name: '退殼不良', major: 0, fired: 1, lose: 0, tip: '彈殼卡在拋殼口沒有退出去。拉一次槍機把它清掉。' },
  feed: { name: '供彈不良', major: 1, fired: 1, lose: 1, tip: '兩發子彈同時擠進槍膛（雙進彈）。要拔掉彈匣、清空槍膛再裝回去，會掉一發。' },
  bolt: { name: '卡殼', major: 1, fired: 1, lose: 0, tip: '彈殼卡死在槍膛裡，槍機拉不動。要拔掉彈匣、把彈殼摳出來再裝回去。' },
};
// 每把槍可能出現的故障：左輪（S&W 500）只會不擊發，而且再扣一次扳機就轉到下一發，不用排除；栓動、泵動沒有大故障
export const kinds = w => w.revolver ? ['misfire'] : w.manual ? ['misfire', 'eject'] : ['misfire', 'eject', 'feed', 'bolt'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 狀態造成的機率（每發）
export const condP = c => c >= JAM.safe ? 0 : JAM.p30 * Math.pow((JAM.safe - Math.max(0, c)) / (JAM.safe - 30), JAM.curve);
// 大彈匣加的供彈不良機率
export const magP = (w, c) => w.reload === 'mag' && !w.revolver && w.cap > JAM.magBase ? condP(c) * (w.cap - JAM.magBase) / JAM.magPer : 0;
// 過熱造成的機率（熱度 1 一定卡）
export const heatP = h => h >= 1 ? 1 : h <= JAM.heatHot ? 0 : Math.pow((h - JAM.heatHot) / (1 - JAM.heatHot), 2);
export const majorShare = c => JAM.majorMin + (JAM.majorMax - JAM.majorMin) * clamp((JAM.safe - c) / JAM.safe, 0, 1);
// 這一發總共的卡彈機率
export const chance = (w, c, h = 0) => { const pm = Math.min(1, condP(c) + magP(w, c)); return 1 - (1 - pm) * (1 - heatP(h)); };
// 扣一次扳機：回傳 null（正常）或故障種類。rnd 是亂數函式（測試可以固定）
export function roll(w, c, h, rnd = Math.random) {
  const p = chance(w, c, h); if (!(rnd() < p)) return null;
  const ks = kinds(w); if (ks.length === 1) return ks[0];
  const m = magP(w, c), base = 1 - (1 - Math.min(1, condP(c))) * (1 - heatP(h));   // 大彈匣多出來的那一份算供彈不良
  if (ks.includes('feed') && rnd() < m / (base + m || 1)) return 'feed';
  const major = ks.includes('feed') && rnd() < majorShare(c);
  return major ? (rnd() < .5 ? 'feed' : 'bolt') : (rnd() < .5 ? 'misfire' : 'eject');
}
// 每開一發扣多少狀態、加多少熱度
export const wearOf = w => (w.rec || 0) * JAM.wear;
export const heatOf = w => w.heat || 0;
// 智力：檢查、排除、保養的時間；智力夠高不用檢查
export const inspectT = () => JAM.inspectT * ST.quick('int');
export const clearT = k => (MALF[k]?.major ? JAM.majorT : JAM.minorT) * ST.quick('int');
export const knowsAtOnce = () => ST.pt('int') >= JAM.skipInt;
export const serviceT = () => JAM.serviceT * ST.quick('int');
export const serviceLoss = () => JAM.serviceLoss / ST.up('int');
// 狀態的文字與顏色（背包、畫面角落用）
export const condWord = c => c >= JAM.safe ? '良好' : c >= 60 ? '磨損' : c >= 30 ? '很差' : '快壞了';
export const condColor = c => c >= JAM.safe ? '#9fc79a' : c >= 60 ? '#e0c46a' : c >= 30 ? '#e0a46a' : '#e06a5a';
// 撿到、搜到的槍（世界的骰子）：狀態 40～95%，最大狀態比目前多 0～15%（最多 100）
export function found(rnd = Math.random) { const c = Math.round(40 + rnd() * 55); return [c, Math.min(100, c + Math.round(rnd() * 15)), 0]; }
