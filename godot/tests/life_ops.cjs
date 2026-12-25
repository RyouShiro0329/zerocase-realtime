// 給 tests/life.gd 的對照答案：時間、疲勞、飢渴、睡覺、失神、煮食、卡彈，用舊版的模組跑一遍記下結果。
// 用法：node godot/tests/life_ops.cjs 輸出.json
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..'), esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
const src = ['fatigue:FT', 'food:FD', 'rest:RT', 'jam:JM', 'gear:GR'].map(s => `export * as ${s.split(':')[1]} from './src/${s.split(':')[0]}.js';`).join('\n');   // 一起打包，疲勞與飢渴才會共用同一份狀態
const code = esbuild.buildSync({ stdin: { contents: src, resolveDir: ROOT }, bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); const { FT, FD, RT, JM, GR } = mod.exports;
let s = 4242; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pick = a => a[Math.floor(rnd() * a.length)], n6 = v => Math.round(v * 1e6) / 1e6;
const out = {};
// 一、時鐘與天色
out.clock = Array.from({ length: 200 }, (_, i) => { const t = i * 3517; const c = FT.clockOf(t); return [t, `第 ${c.day} 天 ${FT.hhmm(t)}`, n6(FT.daylight(c.hour)), n6(FT.warm(c.hour))]; });
// 二、過日子：走路、跑步、站著、揮拳、吃喝、睡覺、換到各個階段，每一步記下數值與倍率
{
  out.life = []; FT.TIRED.v = 0; FD.reset(); let S = null, hp = 0; RT.AFTER.grogT = 0; RT.AFTER.soreS = -1;
  const foods = Object.keys(FD.FOOD);
  for (let i = 0; i < 2600; i++) {
    let op = ['t', 0, ''];
    const x = rnd();
    if (!S && i % 70 === 69) { const p = i / 70 | 0; op = ['set', [0, 48, 74, 89, 100, 60][p % 6], [80, 31, 11, 1, 45][p % 5], [80, 31, 2, 50][p % 4]]; FT.TIRED.v = op[1]; FD.reset(op[2], op[3]); }   // 每隔一陣子跳到快換一段的地方：每一段都要比到
    else if (!S && x < .05) { op = ['swing']; FT.swing(); FD.swing(); }
    else if (!S && x < (i < 900 ? .09 : i < 1500 ? .1 : .055)) { const id = pick(foods), f = FD.FOOD[id]; op = ['eat', id]; const d = FD.gain(f.thi || 0, f.hun || 0); op.push(FD.sumLine(d, f.inf)); }
    else if (!S && x < .12 && FT.TIRED.v > 40) { const k = pick(['nap', 'deep']), pl = pick(['bed', 'sofa', 'floor']), fire = rnd() < .5; op = ['sleep', k, pl, fire]; S = RT.begin(k, pl, fire); RT.afterTick(0); }
    else if (S && x < .02) { op = ['wake', rnd() < .5]; RT.wake(S, op[1]); S = null; RT.afterTick(0); }
    else {
      const dt = pick([.0333, .1, 2, 8]), act = S ? '' : pick(['', 'move', 'run']); op = ['t', dt, act];
      FT.advance(dt); let done = false; const slept = !!S; if (S) { done = RT.restTick(S); } else FT.tire(dt, act);
      const r = FD.tick(dt * FT.TIME.scale, act, slept); hp += r.hp; if (S && r.hp) { RT.wake(S, true); S = null; } else if (done) { RT.wake(S, false); S = null; }
      RT.afterTick(dt); if (slept && !S && r.hp) RT.AFTER.grogT = RT.REST.grog; RT.afterTick(0);
    }
    out.life.push({ op, s: n6(FT.NOW.s), v: [FT.TIRED.v, FD.HT.thi, FD.HT.hun, FT.slowK(), FT.workK(), FT.moveK(), FT.stamK(), FT.spreadK(), FD.meleeK(), hp].map(n6), n: [FT.tier().name, FD.thiName(), FD.hunName()], zz: !!S });
  }
}
// 三、眼皮的曲線、撐不住時的失神
out.lids = Array.from({ length: 101 }, (_, i) => [i / 100, n6(RT.droopCurve(i / 100)), n6(RT.wakeCurve(i / 100)), n6(RT.closeCurve(i / 100))]);
RT.FAINT.t = 0; out.faint = Array.from({ length: 700 }, () => n6(RT.faintTick(.1, true)));
// 四、煮東西：隨機的背包，能不能煮、為什麼不能、要幾秒
out.cook = Array.from({ length: 300 }, () => { const have = ['pot', 'tin', 'tap', 'tap15', 'water', 'water15', 'pasta', 'rice'].filter(() => rnd() < .35), k = pick(Object.keys(FD.COOK)), r = FD.cookCheck(k, id => have.includes(id) ? 1 : 0); return { k, have, why: r.ok ? '' : r.why, t: r.ok ? r.t : 0 }; });
// 五、卡彈：每把槍在不同狀態、熱度的機率，與同一串亂數會卡成哪一種
out.jam = [];
for (const id in GR.WPN) for (const c of [100, 93, 90, 70, 45, 20, 0]) for (const h of [0, .5, .7, .95, 1]) {
  const q = Array.from({ length: 12 }, () => Array.from({ length: 5 }, () => n6(rnd() * (rnd() < .5 ? .05 : 1))));
  out.jam.push({ id, c, h, p: JM.chance(GR.WPN[id], c, h), q: q.map(a => { let i = 0; return [a, JM.roll(GR.WPN[id], c, h, () => a[i++]) || '']; }) });
}
out.word = Array.from({ length: 101 }, (_, i) => [i, JM.condWord(i), JM.condColor(i).slice(1)]);
out.t = { inspect: JM.inspectT(), minor: JM.clearT('eject'), major: JM.clearT('bolt'), service: JM.serviceT(), loss: JM.serviceLoss() };
out.wear = Object.entries(GR.WPN).map(([id, w]) => [id, n6(JM.wearOf(w)), JM.heatOf(w)]);
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log('對照答案 好了');
