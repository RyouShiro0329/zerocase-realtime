// 時間與疲勞（T-024 第一個 PR）：時間流速、時鐘換算、天色、疲勞累積（時間＋活動）、分段懲罰越累越重
const assert = require('assert'), path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
(async () => {
  const F = await import(pathToFileURL(path.resolve(__dirname, '../../src/fatigue.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const reset = () => { F.NOW.s = 0; F.TIRED.v = 0; };

  // 時間
  reset();
  ok(F.TIME.scale === 30, '現實 1 秒＝遊戲 30 秒', F.TIME.scale);
  ok(F.clockOf().day === 1 && F.clockOf().hour === 20 && F.hhmm() === '20:00', '開場是第 1 天 20:00', [F.clockOf(), F.hhmm()]);
  F.advance(120); ok(near(F.NOW.s, 3600) && F.hhmm() === '21:00', '現實 2 分鐘＝遊戲 1 小時', [F.NOW.s, F.hhmm()]);
  reset(); F.advance(8 * 60); ok(F.clockOf().day === 2 && near(F.clockOf().hour, 0), '過了午夜是第 2 天 00:00', F.clockOf());
  reset(); F.advance(48 * 60); ok(F.clockOf().day === 2 && near(F.clockOf().hour, 20), '現實 48 分鐘＝一整天', F.clockOf());
  reset(); F.setHour(10); ok(F.clockOf().day === 1 + 1 - 1 + (10 < 20 ? 1 : 0) && near(F.clockOf().hour, 10), 'setHour(10)：往後轉到下一個 10:00', F.clockOf());

  // 天色
  ok(F.daylight(0) === 0 && F.daylight(22) === 0 && F.daylight(5) === 0 && F.daylight(20) === 0, '夜晚（20:00～05:00）沒有日光');
  ok(F.daylight(8) === 1 && F.daylight(12) === 1 && F.daylight(17) === 1, '白天（08:00～17:00）全亮');
  ok(near(F.daylight(6.5), .5) && near(F.daylight(18.5), .5), '清晨、黃昏漸變', [F.daylight(6.5), F.daylight(18.5)]);
  ok(F.warm(12) === 0 && F.warm(0) === 0 && near(F.warm(6.5), 1) && near(F.warm(18.5), 1), '只有日出、日落前後偏橘', [F.warm(6.5), F.warm(12)]);

  // 累積：時間＋活動
  ok(near(F.rate(''), 100 / 24), '站著：醒 24 小時到 100%', F.rate(''));
  ok(near(F.rate('move'), F.rate('') * 1.3) && F.rate('run') > F.rate('move'), '走路快 3 成，跑步更快', [F.rate('move'), F.rate('run')]);
  reset(); for (let i = 0; i < 16 * 120; i++) F.tire(1, '');
  ok(near(F.TIRED.v, 100 * 16 / 24, 1e-3), '站著醒 16 小時約 67%', F.TIRED.v);
  reset(); for (let i = 0; i < 100 * 120; i++) F.tire(1, 'run');
  ok(F.TIRED.v === 100, '最多 100%', F.TIRED.v);
  reset(); F.swing(); ok(near(F.TIRED.v, F.FAT.swing) && F.FAT.swing > 0, '近戰每揮一下加一點', F.TIRED.v);
  reset(); F.TIRED.v = 49.999; ok(F.tire(1, 'run') === true && F.tierIx() === 1, '跨進更累的一段時回報（畫面用來提示）', F.TIRED.v);
  ok(F.tire(1, '') === false, '同一段裡不重複提示');
  reset(); F.TIRED.v = 49.95; ok(F.swing() === true && F.tierIx() === 1 && F.swing() === false, '近戰揮到跨段時也回報一次', F.TIRED.v);
  ok(near(F.rate('run'), F.rate('') * 1.6), '跑步快 6 成', F.rate('run'));
  reset(); F.advance(3 * 60); ok(F.hhmm() === '21:30', '幾點幾分：現實 3 分鐘後是 21:30', F.hhmm());
  reset(); F.advance(8 * 60 + 10); ok(F.hhmm() === '00:05', '過午夜後從 00 開始', F.hhmm());

  // 分段懲罰
  const T = F.TIERS;
  ok(T.map(t => t.from).join() === '0,50,75,90,100', '五段：0、50、75、90、100', T.map(t => t.from));
  ok([0, 49.9, 50, 74.9, 75, 89.9, 90, 99.9, 100].map(v => F.tierIx(v)).join() === '0,0,1,1,2,2,3,3,4', '剛好到門檻才進下一段');
  ok(T[0].slow === 1 && T[0].work === 1 && T[0].move === 1 && T[0].spread === 1 && T[0].vig === 0, '50% 以下完全沒有影響', T[0]);
  for (let i = 1; i < T.length; i++) ok(T[i].slow > T[i - 1].slow && T[i].work > T[i - 1].work && T[i].move <= T[i - 1].move && T[i].stam >= T[i - 1].stam && T[i].spread >= T[i - 1].spread && T[i].vig >= T[i - 1].vig, `「${T[i].name}」比「${T[i - 1].name}」更重`, T[i]);
  ok(T[3].work >= 2 && T[3].spread > 1 && T[3].vig > 0, '精疲力竭：搜索時間至少兩倍、子彈更散、畫面邊緣變暗', T[3]);
  ok(T[0].stam === 1 && T[1].stam === 1 && T[2].stam > 1 && T[4].stam === 2 && F.stamK() === F.tier().stam, '跑步耗體力：很累起變多，撐不住了兩倍', T.map(t => t.stam));
  ok(T[4].move < T[3].move && T[4].spread > T[3].spread && T[4].slow > T[3].slow, '撐不住了：比精疲力竭再重一級', T[4]);
  F.TIRED.v = 95; ok(F.slowK() === T[3].slow && F.workK() === T[3].work && F.moveK() === T[3].move && F.spreadK() === T[3].spread && F.vig() === T[3].vig, '倍率跟著目前的疲勞');
  ok(F.TIER_MSG.length === T.length && F.TIER_MSG.slice(1).every(Boolean), '每一段都有提示文字');

  // 接線：主程式真的有用到這些倍率
  const M = fs.readFileSync(path.resolve(__dirname, '../../src/main.js'), 'utf8');
  for (const [k, min] of [['FT.slowK()', 5], ['FT.workK()', 4], ['FT.moveK()', 1], ['FT.spreadK()', 1], ['FT.vig()', 1], ['FT.advance(dt)', 1], ['FT.tire(dt', 1], ['FT.swing()', 1]]) ok(M.split(k).length - 1 >= min, `main.js 有用到 ${k}（至少 ${min} 處）`, M.split(k).length - 1);
  const MPs = fs.readFileSync(path.resolve(__dirname, '../../src/mp.js'), 'utf8');
  ok(/gt: Math\.round\(H\.FT\.NOW\.s\)/.test(MPs) && /H\.FT\.NOW\.s = s\.gt/.test(MPs), '連線：房主的畫面訊息帶時間，隊友照著對時');
  console.log(`fatigue：${n} 項通過`);
})().catch(e => { console.error(e.message); process.exit(1); });
