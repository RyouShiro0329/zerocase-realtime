// 五項屬性的底層（T-018，主人 2026-12-12 定案，細節見 docs/DESIGN.md「角色、能力與生存系統」）
// 基準是 0 點：武器、道具資料裡寫的數字＝屬性 0 的人做這件事的結果；每加 1 點約快、強 5%。
// 角色建立時每項從 0 開始自己配點（倖存者）或已經配好（劇情角色），所以屬性只會往上加。
// 這個檔只放資料與換算，不碰畫面，單元測試直接 import。
export const ATTRS = ['str', 'agi', 'con', 'per', 'int'];
export const ATTR_NAME = { str: '力量', agi: '敏捷', con: '體質', per: '感知', int: '智力' };
export const STEP = .05;    // 每 1 點的效果（試玩再調）
export const SHORT = .1;    // 力量需求每差 1 點：時間多 10%、近戰傷害少 10%
export const BASE_HP = 200; // 體質 0 的最大生命（主人 2026-12-12：先維持 200，敵人傷害、補血量不改）
// 目前的角色。測試期間每項 0（現在的手感不變）；第二頁配點（T-015）做好之後由角色資料填入。
export const CHAR = { attr: { str: 0, agi: 0, con: 0, per: 0, int: 0 } };

// 武器類別（DESIGN「武器與道具類別」）。手動上膛不是主類別，是另外的標記（武器資料的 manual）
export const WCLS = { unarmed: '徒手類', lightMelee: '輕型近戰', heavyMelee: '重型近戰', lightGun: '輕型槍械', heavyGun: '重型槍械', bow: '弓弩', tech: '技術型', throw: '投擲' };
// 道具類別
export const ICLS_NAME = { medical: '醫療', tool: '工具', armor: '防護', relief: '紓解疲勞' };

export const pt = k => Math.max(0, +CHAR.attr[k] || 0);   // 之後裝備加成（夜視鏡、工作手套）也加在這裡
export const up = k => 1 + STEP * pt(k);                  // 效果倍率：傷害、生命、補血量、打退
export const quick = k => 1 / up(k);                      // 時間倍率：每點快 5%（點數再高也不會變成 0 秒）
export const short = w => Math.max(0, (w?.str || 0) - pt('str'));   // 力量需求差幾點
export const lack = w => 1 + SHORT * short(w);            // 沒達到力量需求：時間加重
export const weak = w => Math.max(.1, 1 - SHORT * short(w));   // 沒達到力量需求：近戰傷害減少

// 各屬性效果（DESIGN「各屬性效果」）
// 力量：徒手類與重型近戰的傷害、揮速、打退；敏捷：徒手類與輕型近戰的出手速度。徒手類兩項都吃，各算一半。
const meleeSpeedPt = m => m.cls === 'unarmed' ? (pt('str') + pt('agi')) / 2 : m.cls === 'heavyMelee' ? pt('str') : m.cls === 'lightMelee' ? pt('agi') : 0;
const strMelee = m => m.cls === 'unarmed' || m.cls === 'heavyMelee';
export const meleeDmg = m => (strMelee(m) ? up('str') : 1) * weak(m);
export const meleeCd = m => m.cd / (1 + STEP * meleeSpeedPt(m)) * lack(m);
export const meleePush = m => strMelee(m) ? up('str') : 1;
// 敏捷：槍械的換彈、切換；手動上膛的拉栓、泵動。力量需求沒達到：換彈、切換變慢（後座力加重在下面的 recoil）
export const reloadT = w => w.rt * quick('agi') * lack(w);
export const swapGunT = (t, w) => t * quick('agi') * lack(w);
export const cycleT = w => w.manual ? w.cycle * quick('agi') : w.cycle;
// 力量：槍的後座力（T-019，主人 2026-12-12 選方案 A：照真實的自由後座能量換算）
// 控制力＝(1＋0.05×力量) ÷ 沒達到力量需求的加重；控制力越高，張得越小、合回越快、鏡頭震得越輕
// keep：每開一槍，瞄準進度留下的比例＝e^(−後座能量 ÷ (keep×控制力))；kick：每焦耳多張開的半角（弧度），最多 kickMax；
// back：每秒合回的半角（弧度，乘控制力）；shake：每焦耳的鏡頭震動，最多 shakeMax（試玩再調）
export const REC = { keep: 10, kick: .009, kickMax: .3, back: .6, shake: .008, shakeMax: .5 };
export const recoilCtl = w => up('str') / lack(w);
export const recoil = w => { const c = recoilCtl(w), e = w?.rec || 0;
  return { keep: Math.exp(-e / (REC.keep * c)), kick: REC.kick * e / c, back: REC.back * c, shake: Math.min(REC.shakeMax, REC.shake * e / c) }; };
// 感知：兩條瞄準線合起來的速度
export const aimT = w => w.aimTime * quick('per');
// 體質：最大生命
export const maxHp = () => Math.round(BASE_HP * up('con'));
// 力量：背包每 2 點加 1 排（力量 0～1 是 4 排）
export const bagRows = () => 4 + Math.floor(pt('str') / 2);
// 智力：搜索速度；醫療用品的速度與效果
export const searchT = t => t * quick('int');
export const medT = t => t * quick('int');
export const medAmt = n => Math.round(n * up('int'));
// 敏捷：被抓住時每按一下掙脫的量
export const escape = n => n * up('agi');
