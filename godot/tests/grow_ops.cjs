// 給 tests/grow.gd 的對照答案：五項屬性的每一種換算、經驗與升級、建立倖存者的點數，用舊版的模組跑一遍記下結果。
// 用法：node godot/tests/grow_ops.cjs 輸出.json
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..'), esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
const src = ['stats:ST', 'xp:XV', 'build:BD', 'jam:JM', 'sense:SN', 'gear:GR'].map(s => `export * as ${s.split(':')[1]} from './src/${s.split(':')[0]}.js';`).join('\n');   // 一起打包，才會共用同一份屬性
const code = esbuild.buildSync({ stdin: { contents: src, resolveDir: ROOT }, bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); const { ST, XV, BD, JM, SN, GR } = mod.exports;
let s = 909; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = n => Math.floor(rnd() * n), pick = a => a[int(a.length)], n6 = v => Math.round(v * 1e6) / 1e6;
const out = {};
// 一、每種屬性組合：武器、身體、醫療、搜索、卡彈、感知
const set = a => Object.assign(ST.CHAR.attr, a), sets = [{ str: 0, agi: 0, con: 0, per: 0, int: 0 }];
for (const k of ST.ATTRS) for (const v of [1, 2, 3, 5, 12]) sets.push({ ...sets[0], [k]: v });
for (let i = 0; i < 40; i++) sets.push(Object.fromEntries(ST.ATTRS.map(k => [k, int(14)])));
out.sets = sets.map(attr => { set(attr); const { WPN, MELEE } = GR;
  return { attr, hp: ST.maxHp(), rows: ST.bagRows(), search: n6(ST.searchT(1.6)), med: [3, 2, 1].map(t => n6(ST.medT(t))), amt: [45, 5, 30].map(ST.medAmt), esc: n6(ST.escape(.6)), swap0: n6(ST.swapGunT(.5, undefined)),
    guns: Object.fromEntries(Object.entries(WPN).map(([id, w]) => [id, [ST.reloadT(w), ST.swapGunT(.6, w), ST.cycleT(w), ST.aimT(w), ST.recoil(w).kick, ST.recoil(w).shake].map(n6)])),
    melee: Object.fromEntries(Object.entries(MELEE).map(([id, m]) => [id, [ST.meleeDmg(m), ST.meleeCd(m), ST.meleePush(m)].map(n6)])),
    jam: [JM.inspectT(), JM.clearT('feed'), JM.clearT('misfire'), JM.clearT('bolt'), JM.serviceT(), JM.serviceLoss()].map(n6), knows: JM.knowsAtOnce(), mod: Object.fromEntries(Object.entries(GR.PART).map(([k, p]) => [k, [+(p.t * ST.quick('int')).toFixed(1), +(p.off * ST.quick('int')).toFixed(1)]])),
    sense: [SN.arrowRange(true, true), SN.arrowRange(false, true), SN.arrowRange(true, false), SN.hearRange(18), SN.arcHalf()].map(n6) }; });
// 二、經驗：一連串的事與加點，每一步記下等級、剩幾點
set(sets[0]); XV.XP.xp = 0; XV.XP.spent = 0;
out.xp = Array.from({ length: 1500 }, () => { const op = rnd() < .85 ? pick(['kill:infected', 'search', 'jam', 'service', 'kill:feral', 'kill:harvester', 'kill:experiment']) : '+' + pick(ST.ATTRS); let got = 0;
  if (op[0] === '+') got = XV.raise(op.slice(1)) ? 1 : 0; else got = XV.gain(XV.share(op, 1)); return { op, got, xp: XV.XP.xp, lv: XV.level(), left: XV.points(), need: XV.need(XV.level() + 1), attr: { ...ST.CHAR.attr } }; });
// 三、建立倖存者：隨便亂按加減，還有讀到奇怪的資料時怎麼整理
Object.assign(BD.CB, BD.normalize(null)); const items = Object.keys(BD.LOADOUT);
out.build = Array.from({ length: 900 }, (_, i) => { if (i % 150 === 0) Object.assign(BD.CB, BD.normalize(null)); const it = rnd() < .5, k = pick(it ? items : ST.ATTRS), d = rnd() < .7 ? 1 : -1, got = it ? BD.bumpItem(k, d) : BD.bump(k, d);
  return { reset: i % 150 === 0, it, k, d, got, used: BD.used(BD.CB), load: BD.loadUsed(BD.CB), st: { ...BD.CB.st }, items: { ...BD.CB.items } }; });
const odd = [null, {}, { name: '  一二三四五六七八九十十一  ' }, { st: { str: 5, agi: 3 } }, { st: { str: 5, agi: 5 } }, { st: { str: 9, con: 2.7, per: -1, int: 'x' } }, { items: { water: 3, med: 2, pistol: 1, bar: 9 } }, { items: { fireaxe: 3, med: 3 } }, { items: { crowbar: 1.9, nothing: 2 } }];
out.odd = odd.map(o => [o, BD.normalize(o)]);
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log('對照答案 好了');
