// 五項屬性的底層（T-018）：換算公式、武器與道具的類別欄位
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
const esbuild = require('esbuild');
(async () => {
  const S = await import(pathToFileURL(path.resolve(__dirname, '../../src/stats.js')).href);
  // gear.js 會 import json，用 esbuild 包成一份再讀（不碰畫面的部分才會在載入時執行）
  const code = esbuild.buildSync({ entryPoints: [path.resolve(__dirname, '../../src/gear.js')], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
  const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require);
  const { WPN, MELEE, ITEMS, ICLS } = mod.exports;
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const set = o => Object.assign(S.CHAR.attr, { str: 0, agi: 0, con: 0, per: 0, int: 0 }, o);
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  set({});
  ok(S.maxHp() === 200 && S.bagRows() === 4, '全部 0 點：生命 200、背包 4 排', [S.maxHp(), S.bagRows()]);
  ok(near(S.reloadT(WPN.pistol), WPN.pistol.rt) && near(S.aimT(WPN.pistol), WPN.pistol.aimTime) && near(S.searchT(1.6), 1.6), '全部 0 點：沒有力量需求的武器數值跟資料一樣（基準是 0 點）');
  set({ con: 5 }); ok(S.maxHp() === 250, '體質 5：生命 250', S.maxHp());
  ok([0, 1, 2, 3, 4, 5].map(v => (set({ str: v }), S.bagRows())).join() === '4,4,5,5,6,6', '背包：力量 0～1 是 4 排，每 2 點加 1 排');
  set({ agi: 5 }); ok(near(S.reloadT(WPN.pistol), WPN.pistol.rt / 1.25), '敏捷 5：手槍換彈快 25%');
  ok(near(S.cycleT(WPN.win_model70), WPN.win_model70.cycle / 1.25) && near(S.cycleT(WPN.pistol), WPN.pistol.cycle), '敏捷只加快手動上膛的拉栓，半自動不變');
  ok(near(S.meleeCd(MELEE.fieldKnife), MELEE.fieldKnife.cd / 1.25) && near(S.meleeCd(MELEE.crowbar), MELEE.crowbar.cd * 1.2), '敏捷加快輕型近戰；重型近戰不吃敏捷（鐵撬還是因為力量需求慢 20%）');
  ok(near(S.meleeCd(MELEE.fists), MELEE.fists.cd / 1.125), '徒手類的出手速度力量、敏捷各算一半');
  ok(near(S.escape(.6), .75), '敏捷 5：被抱住時每按一下掙脫的量 ×1.25');
  set({ per: 5 }); ok(near(S.aimT(WPN.win_model70), WPN.win_model70.aimTime * .8), '感知 5：瞄準線合起時間 ×0.8');
  set({ int: 5 }); ok(near(S.searchT(1.6), 1.28) && S.medAmt(45) === 56, '智力 5：搜索 1.28 秒、急救敷料包補 56');
  set({ str: 0 }); ok(near(S.meleeDmg(MELEE.fireaxe), .7) && near(S.meleeCd(MELEE.fireaxe), MELEE.fireaxe.cd * 1.3), '消防斧力量需求 3、力量 0：傷害 ×0.7、揮速慢 30%');
  ok(near(S.reloadT(WPN.sw_model500), WPN.sw_model500.rt * 1.3), 'S&W 500 力量需求 3、力量 0：換彈慢 30%');
  set({ str: 3 }); ok(near(S.meleeDmg(MELEE.fireaxe), 1.15) && near(S.meleeCd(MELEE.fireaxe), MELEE.fireaxe.cd / 1.15), '力量 3 達到需求：沒有懲罰，傷害、揮速照力量加成');
  ok(near(S.meleeDmg(MELEE.fieldKnife), 1), '輕型近戰的傷害不吃力量');
  set({ agi: 400 }); ok(S.reloadT(WPN.pistol) > 0, '點數再高，時間也不會變成 0 或負的');
  // 後座力（T-019，主人 2026-12-12 定案）：照真實的自由後座能量換算，每一槍擴張一段；所有槍都吃力量；沒達到力量需求就加重
  for (const [k, w] of Object.entries(WPN)) ok(w.rec > 0 && w.kick === undefined, `${k} 有後座能量（焦耳），舊的 kick 拿掉了`, w.rec);
  set({});
  { const r = k => S.recoil(WPN[k]);
    ok(['mp5', 'pistol', 'fal', 'win_model70', 'remington870', 'sw_model500'].every((k, i, a) => !i || WPN[a[i - 1]].rec < WPN[k].rec), '後座能量照真實的大小排：MP5 < 手槍 < FAL < Model 70 < 870 < S&W 500');
    ok(near(r('pistol').kick, S.REC.kick * 6), '沒有力量需求、力量 0：每一槍擴張＝每焦耳擴張 × 能量', r('pistol'));
    ok(r('sw_model500').kick > WPN.sw_model500.spread[0], '力量 0：S&W 500 一槍擴張的量比整個腰射寬度還大（一槍撐到最寬）', r('sw_model500'));
    ok(r('sw_model500').shake > r('pistol').shake * 5 && r('sw_model500').shake <= S.REC.shakeMax, '單發大威力的槍鏡頭震得比手槍重很多，有上限', [r('sw_model500').shake, r('pistol').shake]);
    ok(near(S.recoilCtl(WPN.sw_model500), 1 / 1.3) && near(r('sw_model500').kick, S.REC.kick * 65 * 1.3), 'S&W 500 力量需求 3、力量 0：控制力 ÷1.3，擴張 ×1.3', S.recoilCtl(WPN.sw_model500));
    const p0 = r('pistol'), m0 = r('mp5'), s0 = r('sw_model500'); set({ str: 5 });
    ok(near(r('pistol').kick, p0.kick / 1.25) && near(r('mp5').kick, m0.kick / 1.25) && r('pistol').shake < p0.shake, '力量 5：所有槍每一槍擴張少 20%（÷1.25）、震得比較輕', { 手槍: [p0.kick, r('pistol').kick], MP5: [m0.kick, r('mp5').kick] });
    ok(near(r('sw_model500').kick, s0.kick / 1.3 / 1.25), '力量 5 達到 S&W 500 的需求：沒有加重，還照力量減輕', [s0.kick, r('sw_model500').kick]);
    set({ str: 3 }); ok(near(S.recoilCtl(WPN.sw_model500), 1.15), '力量 3 剛好達到 S&W 500 的需求：沒有加重，照力量加成', S.recoilCtl(WPN.sw_model500)); }
  set({});
  // 類別欄位：每把武器都有合法的類別；手動上膛的標記剛好是栓動、泵動的槍；醫療、處置類的道具都有道具類別
  for (const [k, w] of Object.entries({ ...WPN, ...MELEE })) ok(S.WCLS[w.cls], `${k} 有武器類別`, w.cls);
  for (const [k, w] of Object.entries(WPN)) ok(!!w.manual === (w.mode === 'bolt' || w.mode === 'pump'), `${k} 的手動上膛標記跟射擊方式一致`);
  for (const [k, it] of Object.entries(ITEMS)) if (it.cat === 'healing' || it.cat === 'treatment') ok(S.ICLS_NAME[ICLS[k]], `${k} 有道具類別`);
  for (const k of Object.keys(ICLS)) ok(ITEMS[k] && S.ICLS_NAME[ICLS[k]], `道具類別表的 ${k} 是存在的道具、類別合法`);
  set({});
  console.log(`✓ 屬性底層：${n} 項通過`);
})().catch(e => { console.error('✗ ' + e.message); process.exit(1); });
