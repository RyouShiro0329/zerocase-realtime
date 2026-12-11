// 電腦操作：WASD 移動、按住右鍵瞄準時還能走、左鍵開槍、右鍵放開不開槍、Tab 背包、右鍵不跳出選單
const { run, until, btnLayout, gameTime } = require('../helpers/game.cjs');
run('電腦鍵盤滑鼠', async t => {
  const p = await t.page('', { width: 1280, height: 720 }); await t.solo(p);
  { const bad = await btnLayout(p); t.check(!bad.length, '電腦畫面：圓形按鈕都在畫面內、不重疊', bad); }
  await p.evaluate(() => __G.tp(13.5, 9.5));
  const st = () => p.evaluate(() => ({ x: __G.P.x, z: __G.P.z, aim: __G.aim.on, mag: __G.INV.mags[__G.INV.firearm] }));
  const a = await st();
  await p.keyboard.down('KeyW'); await p.mouse.move(900, 300); await p.mouse.down({ button: 'right' });
  await until(p, a => Math.hypot(__G.P.x - a.x, __G.P.z - a.z) > .3 && __G.aim.on, a, 10000);
  const b = await st();
  t.check(Math.hypot(b.x - a.x, b.z - a.z) > .1, '按住 W 會移動', [a, b]);
  t.check(b.aim, '按住右鍵進入瞄準');
  await p.mouse.down({ button: 'left' }); await p.mouse.up({ button: 'left' });
  await until(p, b => __G.INV.mags[__G.INV.firearm] < b.mag && Math.hypot(__G.P.x - b.x, __G.P.z - b.z) > .1, b, 10000);
  const c = await st();
  t.check(c.mag === b.mag - 1, '瞄準中按左鍵開一槍', [b.mag, c.mag]);
  t.check(Math.hypot(c.x - b.x, c.z - b.z) > .05, '開槍時還能繼續走（同時做兩件事）');
  await p.mouse.up({ button: 'right' }); await p.keyboard.up('KeyW'); await until(p, () => !__G.aim.on, null, 5000); await gameTime(p, .5);   // 再過半秒遊戲時間，確認放開後真的沒有開槍
  const d = await st();
  t.check(d.mag === c.mag && !d.aim, '放開右鍵不會開槍，瞄準結束', [c.mag, d.mag, d.aim]);
  const menu = await p.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('canvas').dispatchEvent(e); return e.defaultPrevented; });
  t.check(menu, '右鍵不會跳出瀏覽器選單');
  await p.keyboard.press('Tab'); await until(p, () => !document.getElementById('bag').hidden, null, 5000);
  t.check(await p.evaluate(() => !document.getElementById('bag').hidden), 'Tab 打開背包');
  await p.keyboard.press('Escape'); await until(p, () => document.getElementById('bag').hidden, null, 5000);
  t.check(await p.evaluate(() => document.getElementById('bag').hidden), 'Esc 關掉背包');
});
