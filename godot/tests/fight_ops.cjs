// 給 tests/fight.gd 的對照答案：把舊版的函式直接從原始碼抽出來跑，記下結果。
// 用法：node godot/tests/fight_ops.cjs 輸出.json
const path = require('path'), fs = require('fs'), ROOT = path.resolve(__dirname, '../..'), esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
const load = f => { const code = esbuild.buildSync({ entryPoints: [path.join(ROOT, f)], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text, mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); return mod.exports; };
const { WPN, MELEE, PART, AIM, meleeTargets } = load('src/gear.js'), ST = load('src/stats.js'), SRC = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
const line = n => { const m = SRC.match(new RegExp(`^const ${n} = .*$`, 'm')); if (!m) throw new Error('main.js 裡找不到 ' + n); return m[0]; };
const fn = n => { const m = SRC.match(new RegExp(`^function ${n}\\([\\s\\S]*?\\n}$`, 'm')); if (!m) throw new Error('main.js 裡找不到 ' + n); return m[0]; };
let s = 777; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, r = (a, b) => a + (b - a) * rnd(), n3 = v => Math.round(v * 1e6) / 1e6;
const out = {};
// 一、瞄準線：每把槍在不同進度的寬度、合完的時間、後座，裝填、揮擊的時間
{
  const env = { P: { hurtLimb: 0, dazeT: 0 }, aim: { t: 0 }, INV: { firearm: '' }, mods: {} };
  const f = new Function('env', 'ST', 'PART', 'AIM', `const { P, aim, INV } = env, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FT = { spreadK: () => 1 }, modsOf = () => env.mods;\n${['hipK', 'hipW', 'aimSlope', 'aimFull', 'aimLo'].map(line).join('\n')}\n${line('spread').replace('W0()', 'env.w')}\nreturn { spread, aimFull, aimLo, aimSlope };`)(env, ST, PART, AIM);
  out.guns = [];
  for (const id in WPN) for (const mods of [{}, { side: 'laser' }]) for (const limb of [0, 'arm']) {
    env.w = WPN[id]; env.mods = mods; env.P.hurtLimb = limb; const w = WPN[id], sp = [];
    for (const t of [-9, -.5, 0, .2, .5, 1, 9]) { env.aim.t = t; sp.push([t, n3(f.spread())]); }
    out.guns.push({ id, mods, limb: limb || '', sp, full: n3(f.aimFull(w)), lo: n3(f.aimLo(w)), kick: n3(ST.recoil(w).kick / f.aimSlope(w)), shake: n3(ST.recoil(w).shake), reload: n3(ST.reloadT(w) * (limb ? 1.4 : 1)), swap: n3(ST.swapGunT(.5, w)), cycle: n3(ST.cycleT(w)) });
  }
  out.melee = Object.entries(MELEE).map(([id, m]) => ({ id, cd: n3(ST.meleeCd(m)), k: n3(ST.meleeDmg(m)) }));
}
// 二、鎖定誰：隨機站位，搖桿指一個方向
{
  const src = fn('pickTarget'); out.pick = [];
  for (let i = 0; i < 300; i++) {
    const Z = Array.from({ length: 5 }, (_, k) => ({ id: k, x: r(-14, 14), z: r(-14, 14), dead: rnd() < .15 })), a = r(0, 6.283), id = Object.keys(WPN)[Math.floor(rnd() * 6)], cur = rnd() < .5 ? Z[Math.floor(rnd() * 5)] : null;
    const aim = { rx: Math.cos(a), rz: Math.sin(a), tgt: cur }, got = new Function('Z', 'P', 'aim', 'INV', 'W0', 'MW', 'visibleAt', 'los', src + '; return pickTarget();')(Z, { x: 0, z: 0 }, aim, { hand: 'gun' }, () => WPN[id], () => 0, () => true, () => true);
    out.pick.push({ z: Z.map(e => [n3(e.x), n3(e.z), e.dead ? 1 : 0]), a: n3(a), id, cur: cur ? cur.id : -1, got: got ? got.id : -1 });
  }
}
// 三、近戰一揮打到哪些
out.swing = Array.from({ length: 400 }, () => { const id = Object.keys(MELEE)[Math.floor(rnd() * Object.keys(MELEE).length)], a = r(-3.1, 3.1), Z = Array.from({ length: 4 }, (_, k) => ({ id: k, x: r(-1.6, 1.6), z: r(-1.6, 1.6), r: .22 }));
  return { id, a: n3(a), z: Z.map(e => [n3(e.x), n3(e.z)]), got: meleeTargets(MELEE[id], 0, 0, Math.cos(a), Math.sin(a), Z).map(([e, k]) => [e.id, k]) }; });
// 四、找路：隨機地圖上兩點的路有多長（斜走一格算 1.414）
{
  const W = 41, H = 29; out.path = [];   // 旅館每層都是 41×29
  for (let g = 0; g < 4; g++) {
    const S = Array.from({ length: W * H }, () => rnd() < .1 + g * .1 ? 1 : 0), inb = (x, z) => x >= 0 && z >= 0 && x < W && z < H, solidAt = (x, z) => !inb(x, z) || S[z * W + x] === 1;
    const astar = new Function('W', 'H', 'I', 'inb', 'SOLIDAT', fn('astar') + '; return astar;')(W, H, (x, z) => z * W + x, inb, solidAt), q = [];
    for (let i = 0; i < 60; i++) { const a = [n3(r(0, W)), n3(r(0, H))], b = [n3(r(0, W)), n3(r(0, H))], p = astar(...a, ...b); q.push({ a, b, len: p ? p.length : -1, diag: p ? p.slice(1).filter((c, k) => c[0] !== p[k][0] && c[1] !== p[k][1]).length : 0 }); }
    out.path.push({ s: S.join(''), q });
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log('對照答案 好了');
