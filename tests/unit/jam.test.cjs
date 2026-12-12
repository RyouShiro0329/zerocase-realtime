// 槍械狀態與卡彈（T-020）：狀態 93% 以上不卡、越差越容易卡、大故障比例、大彈匣、過熱、各槍可能的故障、智力換算、保養
const assert = require('assert'), path = require('path');
const esbuild = require('esbuild');
const load = f => { const code = esbuild.buildSync({ entryPoints: [path.resolve(__dirname, '../../src/' + f)], bundle: true, format: 'cjs', platform: 'node', write: false, loader: { '.json': 'json' } }).outputFiles[0].text; const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); return mod.exports; };
const JM = load('jam.js');
// 智力的檢查要改屬性：jam.js 和 stats.js 要打包在同一份，屬性才是同一個（用一個小入口一起打包）
const both = (() => { const code = esbuild.buildSync({ stdin: { contents: "export * as JM from './jam.js'; export * as ST from './stats.js';", resolveDir: path.resolve(__dirname, '../../src') }, bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text; const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); return mod.exports; })();
const { WPN } = load('gear.js');
let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
const { JAM, MALF } = JM;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;

// 狀態 93% 以上不會機械故障，低於 93% 越差越容易卡
ok(JM.condP(100) === 0 && JM.condP(93) === 0 && JM.condP(92.9) > 0, '狀態 93% 以上不卡、低於 93% 開始有機率', [JM.condP(93), JM.condP(92.9)]);
ok(JM.condP(85) < JM.condP(60) && JM.condP(60) < JM.condP(30) && JM.condP(30) < JM.condP(0), '狀態越差越容易卡');
ok(near(JM.condP(30), JAM.p30) && JM.condP(85) > .001 && JM.condP(85) < .004 && JM.condP(60) > .01 && JM.condP(60) < .025, '曲線：85% 約 0.2%、60% 約 1.9%、30% 5%', [JM.condP(85), JM.condP(60), JM.condP(30)]);
// 大故障比例：狀態越差越高
ok(near(JM.majorShare(93), JAM.majorMin) && near(JM.majorShare(0), JAM.majorMax) && JM.majorShare(30) > JM.majorShare(60), '大故障比例：93% 時 10%，0% 時 60%，越差越高');
// 大彈匣：只有換彈匣、超過 15 發的槍多加供彈不良
ok(JM.magP(WPN.mp5, 50) > JM.magP(WPN.fal, 50) && JM.magP(WPN.fal, 50) > 0 && JM.magP(WPN.pistol, 50) === 0 && JM.magP(WPN.sw_model500, 50) === 0 && JM.magP(WPN.remington870, 50) === 0, '大彈匣：MP5（30 發）> FAL（20 發）> 0；手槍 15 發、左輪、管式彈倉不加');
ok(JM.magP(WPN.mp5, 95) === 0, '狀態 93% 以上，大彈匣也不加');
// 過熱：0.6 以下不加，越燙越高，到 1 一定卡（即使狀態 100%）
ok(JM.heatP(.6) === 0 && JM.heatP(.8) > 0 && JM.heatP(.8) < JM.heatP(.95) && JM.heatP(1) === 1, '過熱：0.6 以下不加、越燙越高、到 1 一定卡');
ok(JM.chance(WPN.pistol, 100, 1) === 1 && JM.chance(WPN.pistol, 100, 0) === 0, '狀態 100%、不燙：不卡；燙到 1：一定卡');
ok(JM.roll(WPN.mp5, 100, .5, () => 0) === null, '狀態 100%、熱度 0.5：亂數再小也不卡');
// 各槍可能的故障：左輪只會不擊發；栓動、泵動沒有大故障；其他四種都有
ok(JSON.stringify(JM.kinds(WPN.sw_model500)) === '["misfire"]', 'S&W 500（左輪）只會不擊發');
for (const id of ['win_model70', 'remington870']) ok(JM.kinds(WPN[id]).every(k => !MALF[k].major), `${id}（手動上膛）沒有大故障`);
for (const id of ['pistol', 'mp5', 'fal']) ok(JM.kinds(WPN[id]).filter(k => MALF[k].major).length === 2, `${id}：小故障、大故障都可能`);
ok(Object.values(MALF).filter(m => m.major).length === 2 && Object.values(MALF).filter(m => !m.major).length === 2, '小故障兩種（不擊發、退殼不良），大故障兩種（供彈不良、卡殼）');
// roll：固定亂數，看選到的種類
{ const seq = a => { let i = 0; return () => a[i++ % a.length]; };
  for (const id of Object.keys(WPN)) { const bad = []; for (let k = 0; k < 2000; k++) { const r = JM.roll(WPN[id], Math.random() * 92, Math.random()); if (r !== null && !JM.kinds(WPN[id]).includes(r)) bad.push(r); } ok(bad.length === 0, `${id} 只會出現它可能的故障（隨機 2000 次）`, bad.slice(0, 3)); }
  ok(JM.roll(WPN.pistol, 20, 0, seq([0, .99, 0, 0])) === 'feed', '大故障：亂數落在大故障比例內 → 供彈不良或卡殼');
  ok(JM.roll(WPN.pistol, 20, 0, seq([0, .99, .99, 0])) === 'misfire' && JM.roll(WPN.pistol, 20, 0, seq([0, .99, .99, .99])) === 'eject', '小故障：不擊發或退殼不良');
  ok(JM.roll(WPN.mp5, 50, 0, seq([0, 0])) === 'feed', 'MP5 大彈匣多出來的那一份算供彈不良');
  ok(JM.roll(WPN.pistol, 60, 0, seq([JM.chance(WPN.pistol, 60, 0) + 1e-6])) === null, '亂數超過機率：不卡'); }
// 大量模擬：狀態 30% 的卡彈率接近 5%
{ let jam = 0; const N = 200000; for (let i = 0; i < N; i++) if (JM.roll(WPN.pistol, 30, 0)) jam++; ok(Math.abs(jam / N - .05) < .004, '手槍狀態 30%：大約每 20 發卡一次', jam / N); }
// 磨損：照後座能量，S&W 500 每發扣最多、MP5 最少
ok(JM.wearOf(WPN.sw_model500) > JM.wearOf(WPN.remington870) && JM.wearOf(WPN.remington870) > JM.wearOf(WPN.pistol) && JM.wearOf(WPN.pistol) > JM.wearOf(WPN.mp5) && JM.wearOf(WPN.mp5) > 0, '每發磨損照後座能量：S&W 500 > 870 > 手槍 > MP5 > 0');
for (const id of Object.keys(WPN)) ok(WPN[id].heat > 0 && WPN[id].heat < .1, `${id} 有熱度（每發）`);
ok(WPN.pistol.heat * 5 < JAM.cool, '手槍每秒最多 5 發也不會過熱（散熱比較快）');
// 智力：檢查、排除、保養變快；保養降最大狀態變少；智力夠高不用檢查
{ const { JM: J, ST: S } = both; S.CHAR.attr.int = 0; const t0 = [J.inspectT(), J.clearT('misfire'), J.clearT('feed'), J.serviceT(), J.serviceLoss()], k0 = J.knowsAtOnce();
  ok(t0[2] > t0[1] && near(t0[0], JAM.inspectT) && near(t0[1], JAM.minorT) && near(t0[2], JAM.majorT), '屬性 0：大故障排除比小故障久，時間照資料', t0);
  S.CHAR.attr.int = 4; const t4 = [J.inspectT(), J.clearT('misfire'), J.clearT('feed'), J.serviceT(), J.serviceLoss()];
  ok(t4.every((v, i) => near(v, t0[i] / 1.2)), '智力 4：檢查、排除、保養時間 ÷1.2，保養降的最大狀態也 ÷1.2', t4);
  ok(!k0 && !J.knowsAtOnce(), '智力 0、4：卡住時要先檢查');
  S.CHAR.attr.int = JAM.skipInt; ok(J.knowsAtOnce(), `智力 ${JAM.skipInt}：不用檢查就知道是哪一種`); S.CHAR.attr.int = 0; }
// 撿到、搜到的槍：狀態 40～95%，最大狀態不低於目前、不超過 100
{ const bad = []; for (let i = 0; i < 2000; i++) { const [c, m, j] = JM.found(); if (!(c >= 40 && c <= 95 && m >= c && m <= 100 && j === 0)) bad.push([c, m]); } ok(bad.length === 0, '撿到的槍：狀態 40～95%、最大狀態 ≥ 目前、不超過 100（隨機 2000 次）', bad.slice(0, 3)); }
ok(JM.condWord(95) === '良好' && JM.condWord(70) === '磨損' && JM.condWord(40) === '很差' && JM.condWord(10) === '快壞了', '狀態的文字');
console.log(`✓ jam：${n} 項`);
