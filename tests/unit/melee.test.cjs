// 近戰範圍攻擊（T-027）：扇形碰到身體就打到、由近到遠傷害依序減少、牆後打不到、每把武器各自的範圍
const assert = require('assert'), path = require('path');
const esbuild = require('esbuild');
const code = esbuild.buildSync({ entryPoints: [path.resolve(__dirname, '../../src/gear.js')], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require);
const { MELEE, meleeTargets } = mod.exports;
let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
const D = Math.PI / 180, at = (id, d, deg, r = .22) => ({ id, x: Math.cos(deg * D) * d, z: Math.sin(deg * D) * d, r });
const hit = (m, list, see) => meleeTargets(m, 0, 0, 1, 0, list, see).map(([e, k]) => [e.id, k]);

for (const [id, m] of Object.entries(MELEE)) ok(m.reach > 0 && m.arc > 0 && m.arc < 90 && Array.isArray(m.fall) && m.fall[0] === 1, `${id}：有觸及距離、扇形半角、第一隻全額`, m);
const { fists: F, championKnuckles: K, fireaxe: A, crowbar: C, fieldKnife: N } = MELEE;
ok(N.arc < F.arc && F.arc === K.arc && K.arc < C.arc && C.arc < A.arc, '扇形：軍刀最窄、拳頭指虎中等、鐵撬消防斧最寬（主人選）', [N.arc, F.arc, K.arc, C.arc, A.arc]);
ok(A.reach > C.reach && C.reach > N.reach && N.reach > K.reach && K.reach > F.reach, '觸及距離：消防斧 > 鐵撬 > 軍刀 > 指虎 > 拳頭');
// 距離：量到身體邊緣（跟槍的命中照身體寬度一致）
ok(hit(A, [at('a', A.reach + .22 - .01, 0)]).length === 1 && hit(A, [at('a', A.reach + .22 + .01, 0)]).length === 0, '身體邊緣剛好在觸及距離內打得到，差 1 公分打不到');
// 角度：身體碰到扇形邊緣就算（中心在扇形外一點點也算）
{ const d = .6, extra = Math.asin(.22 / d) / D;
  ok(hit(F, [at('a', d, F.arc + extra - .5)]).length === 1 && hit(F, [at('a', d, F.arc + extra + .5)]).length === 0, '身體碰到扇形邊緣打得到，再偏 0.5° 打不到', extra); }
// 扇形角落（直邊和圓弧的交點）：身體離角落 1 公分以內打得到，離 1 公分打不到（不能只看角度＋距離，角落會多出好幾公分）
{ const cx = Math.cos(F.arc * D) * F.reach, cz = Math.sin(F.arc * D) * F.reach, out = (F.arc + 15) * D;   // 從角落往扇形外（垂直直邊、往外）推
  const nx = Math.cos(out) , nz = Math.sin(out), nrm = Math.hypot(nx, nz), corner = g => ({ id: 'c', x: cx + nx / nrm * g, z: cz + nz / nrm * g, r: .22 });
  ok(hit(F, [corner(.21)]).length === 1 && hit(F, [corner(.23)]).length === 0, '扇形角落：身體碰到角落打得到，差 1 公分打不到'); }
ok(hit(F, [at('a', .915, F.arc + Math.asin(.22 / .915) / D - .1)]).length === 0, '扇形角落外約 7 公分的敵人打不到（審查員回報的位置）');
ok(hit(A, [at('a', .7, 60), at('b', .7, -60)]).length === 2 && hit(F, [at('a', .7, 60)]).length === 0, '同樣 60°：消防斧打得到、拳頭打不到');
// 多隻：由近到遠 1、0.6、0.35，後面全部 0.35
ok(JSON.stringify(hit(A, [at('far', 1.1, 10), at('near', .5, -20), at('mid', .8, 40), at('4th', 1.2, -50)])) === JSON.stringify([['near', 1], ['mid', .6], ['far', .35], ['4th', .35]]), '消防斧掃到 4 隻：由近到遠 100%、60%、35%、35%');
ok(JSON.stringify(hit(N, [at('b', .9, 0), at('a', .5, 0)])) === JSON.stringify([['a', 1]]), '軍刀用刺的：只打到最近的一隻，後面那隻刺不到');
// 背後、死掉的、牆後的不算
ok(hit(A, [at('a', .5, 180), { ...at('b', .5, 0), dead: true }]).length === 0, '背後的、已經倒下的打不到');
ok(JSON.stringify(hit(A, [at('a', .5, 0), at('w', .6, 30)], e => e.id !== 'w')) === JSON.stringify([['a', 1]]), '牆後的打不到，也不佔遞減的順位');
ok(hit(F, [at('a', .1, 150)]).length === 1, '身體貼在身上（距離比身體半徑還近）一定打得到');
console.log(`✓ melee：${n} 項`);
