// 飢餓與口渴（T-031）：消耗速度（時間＋活動、睡著減半）、分段與懲罰倍率、見底扣生命、吃喝的加減與上限、跨段提示
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const D = await import(pathToFileURL(path.resolve(__dirname, '../../src/food.js')).href);
  const F = await import(pathToFileURL(path.resolve(__dirname, '../../src/fatigue.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  const H = 3600;

  // 開場與消耗速度
  D.reset();
  ok(D.HT.thi === 80 && D.HT.hun === 80, '開場兩條都是 80', D.HT);
  D.tick(H, ''); ok(near(D.HT.thi, 74) && near(D.HT.hun, 77), '站著 1 小時：口渴 −6、飢餓 −3', D.HT);
  D.reset(); D.tick(H, 'move'); ok(near(D.HT.thi, 80 - 6 * 1.3) && near(D.HT.hun, 80 - 3 * 1.3), '走路快 3 成', D.HT);
  D.reset(); D.tick(H, 'run'); ok(near(D.HT.thi, 68) && near(D.HT.hun, 74), '跑步快 1 倍', D.HT);
  D.reset(); D.tick(H, '', true); ok(near(D.HT.thi, 77) && near(D.HT.hun, 78.5), '睡著只消耗一半', D.HT);
  D.reset(); for (let i = 0; i < 10; i++) D.swing(); ok(near(D.HT.thi, 78) && D.HT.hun === 80, '近戰每揮一下口渴 −0.2，飢餓不變', D.HT);
  D.reset(); for (let i = 0; i < 3600; i++) D.tick(1, 'move'); ok(near(D.HT.thi, 80 - 7.8, 1e-6), '分成很多小段算，結果一樣', D.HT.thi);
  D.reset(100, 100); D.tick(100 * H, ''); ok(D.HT.thi === 0 && D.HT.hun === 0, '最低 0，不會變負的', D.HT);

  // 分段
  const tn = v => D.thiName(v), hn = v => D.hunName(v);
  ok(tn(100) === '不渴' && tn(70) === '不渴' && tn(69.9) === '還好' && tn(30) === '還好' && tn(29.9) === '很渴' && tn(10) === '很渴' && tn(9.9) === '快脫水' && tn(.1) === '快脫水' && tn(0) === '脫水', '口渴分段：70、30、10、0', [70, 30, 10, 0].map(tn));
  ok(hn(70) === '吃飽' && hn(69.9) === '還好' && hn(30) === '還好' && hn(29.9) === '肚子餓' && hn(.1) === '肚子餓' && hn(0) === '餓壞了', '飢餓分段：70、30、0', [70, 30, 0].map(hn));
  ok(D.thiIx(80) === 0 && D.thiIx(50) === 1 && D.thiIx(20) === 2 && D.thiIx(5) === 3 && D.thiIx(0) === 4, '口渴段落編號越糟越大', [80, 50, 20, 5, 0].map(v => D.thiIx(v)));

  // 懲罰（寫進 fatigue.js 的 NEED，疲勞那邊的倍率會乘上去）
  const nd = (t, h) => { D.reset(t, h); return { ...F.NEED }; };
  ok(JSON.stringify(nd(80, 80)) === JSON.stringify({ slow: 1, work: 1, move: 1, spread: 1, tire: 1 }), '不渴、吃飽：沒有懲罰', nd(80, 80));
  ok(JSON.stringify(nd(50, 50)) === JSON.stringify({ slow: 1, work: 1, move: 1, spread: 1, tire: 1 }), '還好：沒有懲罰', nd(50, 50));
  { const v = nd(20, 80); ok(v.slow === 1.1 && v.work === 1.1 && v.move === 1 && v.spread === 1 && v.tire === 1.5, '很渴：動作慢 10%、疲勞 ×1.5', v); }
  { const v = nd(5, 80); ok(v.slow === 1.25 && v.work === 1.25 && v.move === .9 && v.spread === 1.15 && v.tire === 1.5, '快脫水：慢 25%、走路慢 10%、瞄準線寬 15%', v); }
  { const v = nd(0, 80); ok(v.slow === 1.25 && v.move === .9 && v.spread === 1.15, '脫水：懲罰同快脫水', v); }
  { const v = nd(80, 20); ok(v.slow === 1 && v.tire === 1.5 && D.meleeK() === 1, '肚子餓：只有疲勞 ×1.5', [v, D.meleeK()]); }
  { const v = nd(20, 20); ok(v.tire === 1.5, '很渴又很餓：疲勞只算一次 ×1.5（不是 2.25）', v); }
  nd(80, 0); ok(D.meleeK() === .9, '餓壞了：近戰傷害、打退 −10%', D.meleeK());
  { D.reset(5, 80); F.TIRED.v = 0; const k = F.slowK(), w = F.workK(), m = F.moveK(), s = F.spreadK(); ok(near(k, 1.25) && near(w, 1.25) && near(m, .9) && near(s, 1.15), '疲勞的倍率確實乘上了飢渴的懲罰', [k, w, m, s]); }
  { D.reset(20, 80); F.TIRED.v = 0; F.NOW.s = 0; F.tire(1, ''); const a = F.TIRED.v; D.reset(80, 80); F.TIRED.v = 0; F.tire(1, ''); ok(near(a, F.TIRED.v * 1.5), '很渴時疲勞累積快 1.5 倍', [a, F.TIRED.v]); F.TIRED.v = 0; }

  // 見底扣生命
  D.reset(0, 80); { let hp = 0; for (let i = 0; i < 3; i++) hp += D.tick(H, '').hp; ok(hp === 60, '脫水：每小時生命 −20', hp); }
  D.reset(.01, 80); { const r = D.tick(H * .5, ''); ok(r.hp === 0, '剛見底不會馬上扣（要滿 1 小時）', r); }
  D.reset(80, 0); { let hp = 0; for (let i = 0; i < 5; i++) hp += D.tick(H, '').hp; ok(hp === 0, '餓壞了 5 小時還不扣', hp); hp += D.tick(H, '').hp; ok(hp === 20, '餓壞了：每 6 小時生命 −20', hp); }
  D.reset(0, 80); D.tick(H * .9, ''); D.gain(10); D.tick(H * .5, ''); ok(D.HT.dThi === 0, '喝了水，見底的計時歸零', D.HT);

  // 跨段提示
  D.reset(30.01, 80); { const r = D.tick(60, ''); ok(r.up.length === 1 && r.up[0].includes('喉嚨乾'), '口渴跨進「很渴」：提示一次', r.up); const r2 = D.tick(60, ''); ok(r2.up.length === 0, '同一段不會再提示', r2.up); }
  D.reset(80, 30.01); { const r = D.tick(60, ''); ok(r.up.length === 1 && r.up[0].includes('胃在抽痛'), '飢餓跨進「肚子餓」：提示一次', r.up); }

  // 吃喝
  D.reset(50, 50);
  { const d = D.gain(D.FOOD.water.thi, 0); ok(d.thi === 25 && D.HT.thi === 75, '礦泉水：口渴 +25', d); }
  { D.reset(90, 50); const d = D.gain(25, 0); ok(D.HT.thi === 100 && d.thi === 10, '最多到 100，回報實際加了多少', d); }
  { D.reset(50, 50); const f = D.FOOD.noodle, d = D.gain(f.thi, f.hun); ok(d.hun === 11 && d.thi === -8, '乾吃泡麵：飢餓 +11、口渴 −8', d); }
  ok(D.sumLine({ thi: 25, hun: 0 }) === '口渴 +25' && D.sumLine({ thi: -8, hun: 11 }) === '口渴 -8　飢餓 +11' && D.sumLine({ thi: 10, hun: 0 }, 4) === '口渴 +10　感染 +4', '結算文字照文字版格式', [D.sumLine({ thi: -8, hun: 11 })]);
  D.reset(100, 50); ok(D.wasted(D.FOOD.water) && !D.wasted(D.FOOD.bar) && !D.wasted(D.FOOD.cola), '不渴時喝水會白喝；吃東西、可樂（有飢餓）不會');
  D.reset(50, 100); ok(D.wasted(D.FOOD.bar) && D.wasted(D.FOOD.chips) && !D.wasted(D.FOOD.water) && !D.wasted(D.FOOD.cola), '吃飽時能量棒、洋芋片會白吃；水、可樂（有口渴）不會');
  // 資料：照 DESIGN 的換算（口渴 1 點 25 毫升、飢餓 1 點 40 大卡）
  ok(D.FOOD.water.thi === 25 && D.FOOD.water15.thi === 60 && D.FOOD.tap.inf === 4 && D.SINK.thi === 10 && D.SINK.inf === 4, '水的數值照定案（600 毫升 +25、1.5 公升 +60、生水感染 +4、洗手台 +10）');
  ok(D.FOOD.water.leaves === 'bottle' && D.FOOD.water15.leaves === 'bottle15' && D.SINK.fill.bottle === 'tap' && D.SINK.fill.bottle15 === 'tap15', '喝完留下空瓶，空瓶在洗手台裝成生水');
  ok(Object.values(D.FOOD).every(f => f.t > 0 && (f.verb === '喝' || f.verb === '吃') && ((f.thi || 0) > 0 || (f.hun || 0) > 0)), '每樣食物都要停下來幾秒，而且至少補一樣');
  // 第二個 PR：罐頭、煮食
  ok(D.FOOD.can_stew.hun === 10 && D.FOOD.can_beans.hun === 10 && D.FOOD.can_stew.leaves === 'tin' && D.FOOD.cola.leaves === 'tin', '罐頭飢餓 +10、吃完留下空罐；可樂也留下空罐');
  ok(!D.FOOD.can_stew.open && !D.FOOD.can_beans.open && D.OPEN === undefined && D.FOOD.can_stew.t === D.FOOD.can_beans.t, '罐頭有拉環：不需要開罐器或刀（主人 2026-12-15 拿掉開罐器），兩種罐頭吃的時間一樣');
  { const inv = o => id => o[id] || 0;
    ok(!D.cookCheck('boil', inv({ tap: 1 })).ok && D.cookCheck('boil', inv({ tap: 1 })).why === '要有鍋子或空罐', '沒有容器不能煮水');
    ok(!D.cookCheck('boil', inv({ pot: 1, water: 1 })).ok, '沒有生水就不用煮沸');
    { const r = D.cookCheck('boil', inv({ pot: 1, tap: 1 })); ok(r.ok && r.pot === 'pot' && r.t === 10, '鍋子煮水 10 秒', r); }
    { const r = D.cookCheck('boil', inv({ tin: 1, tap15: 1 })); ok(r.ok && r.pot === 'tin' && r.t === 15, '空罐也能煮水，但慢 1.5 倍', r); }
    ok(!D.cookCheck('pasta', inv({ tin: 1, pasta: 1, water: 1 })).ok, '空罐太小，煮不了麵');
    ok(!D.cookCheck('pasta', inv({ pot: 1, pasta: 1 })).ok && D.cookCheck('pasta', inv({ pot: 1, pasta: 1 })).why === '要一瓶水', '煮麵要一瓶水');
    ok(D.cookCheck('rice', inv({ pot: 1, rice: 1, tap: 1 })).ok && D.COOK.rice.hun === 30 && D.COOK.pasta.hun === 30, '生水也能拿來煮飯；煮好飢餓 +30');
    ok(D.COOK_WATER[0] === 'tap' && D.CLEAN.tap === 'water' && D.CLEAN.tap15 === 'water15', '煮麵煮飯先用生水；煮沸把生水變成乾淨的水'); }
  console.log(`✓ food：${n} 項`);
})().catch(e => { console.error('✗ food：' + e.message); process.exit(1); });
