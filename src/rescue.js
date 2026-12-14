/* ================= 連線瀕死與救援（T-022，主人 2026-12-13 定案） =================
   連線時血量歸零進入瀕死（沒有倒數）：背包東西全部掉在地上，只能慢慢爬，不能開槍、不能用東西；敵人不理瀕死的人。
   隊友蹲在旁邊（不能移動）花時間、用掉一份單兵急救包把人救起：屬性 0 的人 12 秒（吃智力，跟其他醫療用品一樣），
   救起來剩最大生命的 30%。急救包裡有止血帶、止血紗布、加壓繃帶，所以流血一起處理掉；其他傷勢還在。
   全隊都瀕死，這一局結束。單人不變：血量歸零直接結束。畫面與連線訊息在 main.js、mp.js。 */
import { medT } from './stats.js';

export const REV = {
  item: 'ifak',   // 單兵急救包
  t: 12,          // 屬性 0 的人救一次要幾秒
  hp: .3,         // 救起來剩最大生命的幾成
  r: 1,           // 離瀕死的隊友多近才能救（公尺；主人 2026-12-14：互動距離全部統一成 1 公尺，原本 1.2）
  crawl: .5,      // 瀕死時爬行的速度（公尺／秒）
  dup: 2,         // 房主：同一個人被救起後幾秒內，別人的急救不算（兩個人同時救，只用掉一份）
};
// 救一次要幾秒（智力越高越快）
export const reviveT = () => +medT(REV.t).toFixed(1);
// 救起來的血量
export const reviveHp = mhp => Math.max(1, Math.round(mhp * REV.hp));
// 能不能開始救：對方瀕死、在同一層、夠近；自己活著、沒被抓住或擊倒
export const canStart = (me, R, floor) => !!R && R.dead && !me.dead && R.f === floor && Math.hypot(me.x - R.x, me.z - R.z) <= REV.r && !(me.downT > 0) && !(me.grabT > 0);
// 救的途中要不要中斷：自己動了、倒了、被抓住，或對方已經不是瀕死、被拖遠、換了樓層
//（開始時要在 REV.r 以內，途中多留 0.3 公尺，對方爬一點點不會中斷）
export const broken = (me, R, floor, moving) => moving || !R || !R.dead || R.f !== floor || Math.hypot(me.x - R.x, me.z - R.z) > REV.r + .3 || me.dead || me.downT > 0 || me.grabT > 0;
// 救起來時身上要清掉的狀態：流血（急救包處理）；被抓、擊倒、纏住、燃燒在瀕死期間已經結束
export function revive(P, mhp) {
  P.dead = false; P.hp = reviveHp(mhp); P.bleed = 0; P.bleedT = 0;
  P.downT = 0; P.grabT = 0; P.grabBy = null; P.rootT = 0; P.burnT = 0; P.healT = 0; P.srch = null;
  return P.hp;
}
// 全隊都瀕死了嗎（房主判定；隊友都離開、只剩房主時也算）
export const wiped = (me, others) => me.dead && others.every(R => R.dead);
