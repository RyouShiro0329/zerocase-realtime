// 連線瀕死與救援（T-022）：救人的秒數（吃智力）、救起來的血量、能不能開始救、途中中斷、救起來清掉的狀態、全隊瀕死
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const S = await import(pathToFileURL(path.resolve(__dirname, '../../src/stats.js')).href);
  const RS = await import(pathToFileURL(path.resolve(__dirname, '../../src/rescue.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const set = o => Object.assign(S.CHAR.attr, { str: 0, agi: 0, con: 0, per: 0, int: 0 }, o);

  set({});
  ok(RS.REV.item === 'ifak' && RS.REV.t === 12 && RS.REV.hp === .3 && RS.REV.crawl === .5, '定案數值：單兵急救包、屬性 0 救 12 秒、剩 30%、爬 0.5 公尺／秒', RS.REV);
  ok(RS.reviveT() === 12, '智力 0：12 秒', RS.reviveT());
  set({ int: 4 }); ok(RS.reviveT() === 10, '智力 4：12 ÷ 1.2 = 10 秒（跟其他醫療用品一樣吃智力）', RS.reviveT());
  set({});
  ok(RS.reviveHp(200) === 60 && RS.reviveHp(250) === 75 && RS.reviveHp(1) === 1, '救起來剩最大生命 30%（至少 1）', [RS.reviveHp(200), RS.reviveHp(250), RS.reviveHp(1)]);

  const me = (o = {}) => ({ x: 0, z: 0, dead: false, downT: 0, grabT: 0, ...o });
  const R = (o = {}) => ({ x: 1, z: 0, dead: true, f: 'A', ...o });
  ok(RS.canStart(me(), R(), 'A'), '隊友瀕死、同一層、1 公尺：可以救');
  ok(!RS.canStart(me(), R({ dead: false }), 'A'), '隊友沒有瀕死：不能救');
  ok(!RS.canStart(me(), R({ f: 'B' }), 'A'), '不同樓層：不能救');
  ok(!RS.canStart(me(), R({ x: 1.1 }), 'A') && RS.canStart(me(), R({ x: 1 }), 'A') && RS.REV.r === 1, '超過 1 公尺不能救、剛好 1 公尺可以（主人 2026-12-14：互動距離統一成 1 公尺，原本 1.2）');
  ok(!RS.canStart(me({ dead: true }), R(), 'A') && !RS.canStart(me({ grabT: 1 }), R(), 'A') && !RS.canStart(me({ downT: .5 }), R(), 'A'), '自己瀕死、被抓住、被擊倒：不能救');
  ok(!RS.canStart(me(), null, 'A'), '隊友已經離開：不能救');

  ok(!RS.broken(me(), R(), 'A', false), '蹲著不動：繼續救');
  ok(RS.broken(me(), R(), 'A', true), '自己一動：中斷');
  ok(!RS.broken(me(), R({ x: 1.25 }), 'A', false) && RS.broken(me(), R({ x: 1.35 }), 'A', false), '對方爬一點點（1.3 公尺內）不中斷，再遠就中斷');
  ok(RS.broken(me(), R({ dead: false }), 'A', false), '對方被別人救起來了：中斷');
  ok(RS.broken(me({ grabT: 1 }), R(), 'A', false) && RS.broken(me({ dead: true }), R(), 'A', false), '被抓住、自己倒下：中斷');

  const P = { dead: true, hp: 0, bleed: 1, bleedT: .4, hurtLimb: 'leg', infect: 20, downT: 1, grabT: .5, grabBy: {}, rootT: 1, burnT: 1, healT: 0, srch: {} };
  ok(RS.revive(P, 200) === 60 && !P.dead && P.hp === 60, '救起來：不再瀕死、生命 60/200');
  ok(P.bleed === 0 && P.bleedT === 0, '急救包有止血帶、止血紗布：流血一起止住');
  ok(P.hurtLimb === 'leg' && P.infect === 20, '其他傷勢還在（手腳重傷、感染）');
  ok(P.grabT === 0 && P.grabBy === null && P.downT === 0 && P.rootT === 0 && P.srch === null, '被抓、擊倒、纏住都清掉');

  ok(RS.wiped({ dead: true }, [{ dead: true }, { dead: true }]), '全部瀕死：全隊倒下');
  ok(!RS.wiped({ dead: true }, [{ dead: true }, { dead: false }]) && !RS.wiped({ dead: false }, [{ dead: true }]), '還有一個人站著：沒結束');
  ok(RS.wiped({ dead: true }, []), '隊友都離開、只剩房主也倒下：結束');
  console.log(`✓ rescue：${n} 項通過`);
})().catch(e => { console.error('✗ rescue：' + e.message); process.exit(1); });
