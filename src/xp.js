// 經驗與升級（T-023，主人 2026-12-13 定案，細節見 docs/DESIGN.md「升級」）
// 累積經驗升級，每級 1 點屬性點；門檻第一次 100，之後每級多 100（累計 100、300、600、1000……）。
// 加一點屬性要花的點數：目前 0～4 每 +1 花 1 點、5～9 花 2 點、10～14 花 3 點，依此類推（DESIGN「屬性」）。
// 連線時同一層的玩家（含瀕死的；已經死亡、觀戰的不算）直接平分，動手的人不另外多拿（主人選）。
// 這個檔只放資料與換算，不碰畫面，單元測試直接 import。
import * as ST from './stats.js';

// 敵人分四級（主人選：一般 5、精英 10、特殊 50、Boss 100；歸類照危險度）
export const TIER = { normal: 5, elite: 10, special: 50, boss: 100 };
export const TIER_NAME = { normal: '一般', elite: '精英', special: '特殊', boss: 'Boss' };
export const ENEMY_TIER = {
  infected: 'normal', incubator: 'normal',
  feral: 'elite', knife: 'elite', pistol: 'elite', arsonist: 'elite', oldhunter: 'elite',
  harvester: 'special', shotgun: 'special',
  owlchief: 'boss', experiment: 'boss',
};
// 殺敵以外（主人選：小額一點）。破門、修理等探索互動（T-013）做好再加
export const SRC = { search: 2, revive: 10, jam: 1, service: 2 };
export const SRC_NAME = { search: '搜索', revive: '急救隊友', jam: '排除卡彈', service: '保養槍械' };

export const killXp = type => TIER[ENEMY_TIER[type] || 'normal'];
// 'kill:infected'、'search' 這種代號 → 經驗量
export const amount = key => key.startsWith('kill:') ? killXp(key.slice(5)) : SRC[key] || 0;
// 平分：n＝同一層的玩家數（最少 1）
export const share = (key, n) => amount(key) / Math.max(1, n);

// 等級 L 要累計多少經驗：100×L×(L+1)/2
export const need = L => 50 * L * (L + 1);
export const levelOf = xp => { let L = 0; while (need(L + 1) <= xp + 1e-9) L++; return L; };
// 屬性目前 v 點，再加 1 點要花幾點
export const cost = v => Math.floor(Math.max(0, v) / 5) + 1;

// 目前角色的經驗（跟著存檔，T-024 第三個 PR；沒有存檔時重新整理就歸零）。spent＝已經花掉的點數
export const XP = { xp: 0, spent: 0 };
export const level = () => levelOf(XP.xp);
export const points = () => level() - XP.spent;
// 加經驗，回傳升了幾級
export function gain(n) { const L0 = level(); XP.xp += Math.max(0, +n || 0); return level() - L0; }
// 花點數加 1 點屬性；點數不夠回傳 false
export function raise(k) {
  if (!ST.ATTRS.includes(k)) return false;
  const c = cost(ST.CHAR.attr[k] || 0); if (points() < c) return false;
  ST.CHAR.attr[k] = (ST.CHAR.attr[k] || 0) + 1; XP.spent += c; return true;
}
