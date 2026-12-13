// 經驗與升級（T-023）：升級門檻、敵人四級的經驗、其他來源、連線平分、加點花費與點數不夠
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const S = await import(pathToFileURL(path.resolve(__dirname, '../../src/stats.js')).href);
  const X = await import(pathToFileURL(path.resolve(__dirname, '../../src/xp.js')).href);
  const G = JSON.parse(require('fs').readFileSync(path.resolve(__dirname, '../../src/gamedata.json'), 'utf8'));
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const reset = () => { Object.assign(S.CHAR.attr, { str: 0, agi: 0, con: 0, per: 0, int: 0 }); X.XP.xp = 0; X.XP.spent = 0; };

  ok([1, 2, 3, 4].map(X.need).join() === '100,300,600,1000', '升級門檻累計 100、300、600、1000', [1, 2, 3, 4].map(X.need));
  ok(X.levelOf(0) === 0 && X.levelOf(99) === 0 && X.levelOf(100) === 1 && X.levelOf(299) === 1 && X.levelOf(300) === 2 && X.levelOf(1000) === 4, '經驗剛好到門檻才升級', [X.levelOf(99), X.levelOf(100), X.levelOf(299), X.levelOf(300)]);

  ok(X.TIER.normal === 5 && X.TIER.elite === 10 && X.TIER.special === 50 && X.TIER.boss === 100, '敵人四級：一般 5、精英 10、特殊 50、Boss 100', X.TIER);
  ok(X.killXp('infected') === 5 && X.killXp('feral') === 10 && X.killXp('harvester') === 50 && X.killXp('owlchief') === 100, '感染者 5、獵食者 10、收割者 50、梟首 100');
  const types = Object.keys(G.enemies), miss = types.filter(t => !X.ENEMY_TIER[t]);
  ok(!miss.length, '每一種敵人都有歸級（新增敵人時要補）', miss);
  ok(X.SRC.search === 2 && X.SRC.revive === 10 && X.SRC.jam === 1 && X.SRC.service === 2, '其他來源：搜索 2、急救隊友 10、排除卡彈 1、保養 2', X.SRC);
  ok(X.amount('kill:shotgun') === 50 && X.amount('search') === 2 && X.amount('沒有這種') === 0, '代號換算經驗量');

  ok(X.share('kill:infected', 1) === 5 && X.share('kill:infected', 2) === 2.5 && X.share('kill:owlchief', 4) === 25, '連線：同一層的人數直接平分（單人拿全額）');
  ok(X.share('search', 0) === 2, '人數 0 當 1 算');

  ok(X.cost(0) === 1 && X.cost(4) === 1 && X.cost(5) === 2 && X.cost(9) === 2 && X.cost(10) === 3, '加點花費：0～4 花 1、5～9 花 2、10～14 花 3');

  reset();
  ok(X.gain(99) === 0 && X.level() === 0 && X.points() === 0, '99 經驗還沒升級');
  ok(!X.raise('str') && S.CHAR.attr.str === 0, '沒有點數不能加');
  ok(X.gain(1) === 1 && X.level() === 1 && X.points() === 1, '到 100 升 1 級、拿 1 點');
  ok(X.raise('str') && S.CHAR.attr.str === 1 && X.points() === 0 && S.pt('str') === 1, '花 1 點加力量，屬性真的變了');
  ok(X.gain(900) === 3 && X.level() === 4 && X.points() === 3, '一次跳 3 級（1000 經驗＝等級 4）');
  ok(!X.raise('沒有這項') && X.points() === 3, '不存在的屬性不扣點');

  reset(); S.CHAR.attr.con = 5; X.XP.xp = X.need(1);
  ok(!X.raise('con') && S.CHAR.attr.con === 5, '體質 5 要花 2 點，只有 1 點不能加');
  X.gain(X.need(2) - X.need(1));
  ok(X.raise('con') && S.CHAR.attr.con === 6 && X.XP.spent === 2 && X.points() === 0, '有 2 點：體質 5→6，花掉 2 點');
  reset();
  console.log(`✓ xp：${n} 項通過`);
})().catch(e => { console.error('✗ xp：' + e.message); process.exit(1); });
