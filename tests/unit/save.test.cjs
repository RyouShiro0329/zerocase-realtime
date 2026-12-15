// 存檔的資料整理（T-024 第三個 PR）：檢查完整性、背包、看過的地方、隊伍合併與認領、主頁那一行字（在遊戲裡實際走一次在 tests/browser/save.cjs）
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const mem = {}; globalThis.localStorage = { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const S = await import(pathToFileURL(path.resolve(__dirname, '../../src/save.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const ch = () => ({ attr: { str: 1, agi: 0, con: 2, per: 0, int: 0 }, xp: { xp: 150, spent: 1 }, hp: 120, fat: 40, inv: { items: [{ id: 'ammo9', n: 30 }] } });
  const save = () => ({ v: S.VER, t: 3600, f: 'hotel_3f', host: 'dAAA', fl: {}, team: { dAAA: { name: '麥琪', x: 3, z: 4, f: 'hotel_3f', ch: ch() } } });

  // 完整性：版本不同、缺欄位都當成沒有存檔
  ok(S.valid(save()), '完整的存檔通過檢查');
  ok(!S.valid({ ...save(), v: S.VER + 1 }), '版本不同：當成沒有存檔');
  ok(!S.valid({ ...save(), host: 'dZZZ' }), '房主那一筆不在隊伍裡：當成沒有存檔');
  const bad = save(); delete bad.team.dAAA.ch.inv; ok(!S.valid(bad), '角色少了背包：當成沒有存檔');
  ok(!S.valid(null) && !S.valid('x'), '不是存檔的東西：當成沒有存檔');

  // 寫、讀、刪
  ok(!S.has(), '一開始沒有存檔'); ok(S.write(save()) && S.has() && S.read().team.dAAA.name === '麥琪', '寫進去讀得回來');
  mem[S.KEY] = '{壞掉'; ok(S.read() === null, '存檔壞掉（不是 JSON）：當成沒有，不會出錯');
  S.write(save()); S.remove(); ok(!S.has(), '刪掉之後沒有存檔');
  const ls = globalThis.localStorage; globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  ok(S.write(save()) === false && S.read() === null && (S.remove(), true), '瀏覽器擋住儲存：寫入回傳 false、讀不到，不會出錯');
  globalThis.localStorage = ls;

  // 裝置編號：同一台裝置每次一樣
  const d1 = S.devId(); ok(/^[a-z0-9]{8,24}$/.test(d1) && S.devId() === d1 && mem[S.DEV_KEY] === d1, '裝置編號存在裝置上，每次一樣', d1);

  // 背包：打包再讀回來一模一樣；熱度不存；改版拿掉的道具略過
  const INV = () => ({ items: [], firearm: null, melee: 'fists', hand: 'melee', mags: {}, cond: {}, heat: {}, jam: {}, mods: {} });
  const a = INV(); a.items.push({ id: 'pistol', n: 1 }, { id: 'ammo9', n: 37 }, { id: 'gone', n: 2 }); a.firearm = 'pistol'; a.hand = 'gun'; a.mags.pistol = 4; a.cond.pistol = [61, 80]; a.heat.pistol = 55; a.jam.pistol = { k: 'ftf', known: true }; a.mods.pistol = { rail: 'laser' };
  const pk = JSON.parse(JSON.stringify(S.packInv(a))), b = INV(); b.heat.x = 9; b.items.push({ id: 'old', n: 1 });
  S.unpackInv(b, pk, id => id !== 'gone');
  ok(JSON.stringify(b.items) === JSON.stringify([{ id: 'pistol', n: 1 }, { id: 'ammo9', n: 37 }]) && b.firearm === 'pistol' && b.hand === 'gun' && b.mags.pistol === 4 && b.cond.pistol[0] === 61 && b.jam.pistol.k === 'ftf' && b.mods.pistol.rail === 'laser', '背包、手上的槍、彈匣、狀態、卡彈、改裝讀回來一樣', b);
  ok(!('heat' in pk) && Object.keys(b.heat).length === 0, '槍的熱度不存，讀回來是涼的');
  const c = INV(); S.unpackInv(c, { ...pk, firearm: 'gone', hand: 'gun' }, id => id !== 'gone'); ok(c.firearm === null && c.hand === 'melee', '手上的槍改版拿掉了：改拿近戰，不會壞掉');
  a.items[0].n = 9; ok(pk.items[0].n === 1, '存起來的背包跟遊戲裡的是分開的（之後改背包不會改到存檔）');

  // 看過的地方
  const f = new Uint8Array(1000); f.fill(1, 10, 300); f.fill(1, 999, 1000); const r = S.rle(f), g = S.unrle(r, 1000);
  ok(g && g.every((v, i) => v === f[i]) && r.length < 40, '看過的地方壓縮後讀回來一樣，而且很短', r);
  ok(S.unrle(r, 999) === null && S.unrle('壞', 10) === null && S.unrle(undefined, 10) === null, '長度不對、壞掉：當成沒看過（不會出錯）');
  const all = new Uint8Array(50).fill(1); ok(S.unrle(S.rle(all), 50).every(v => v === 1), '全部看過也對');

  // 隊伍合併：沒來的隊友留著（凍結），在場的用新的
  const t = S.mergeTeam({ dA: { n: 1 }, dB: { n: 1 } }, { dA: { n: 2 }, dC: { n: 2 } });
  ok(t.dA.n === 2 && t.dB.n === 1 && t.dC.n === 2, '合併隊伍：這次在的更新、沒來的保留、新來的加入', t);
  // 認領：同一個角色只給一個人；房主自己那一筆不給別人
  const s2 = save(); s2.team.dB = { name: '隊友', x: 1, z: 1, f: 'hotel_3f', ch: ch() };
  ok(S.claim(s2, 'dB', new Set())?.name === '隊友', '隊友的裝置編號有存檔：接回他的角色');
  ok(S.claim(s2, 'dB', new Set(['dB'])) === null, '已經有人接走：不能再給第二個人');
  ok(S.claim(s2, 'dAAA', new Set()) === null && S.claim(s2, 'dX', new Set()) === null && S.claim(null, 'dB') === null, '房主那一筆、沒存過的人、沒有存檔：都不給');

  // 主頁那一行字
  ok(S.summary(save(), '旅館 3 樓', { day: 2, hhmm: '01:02' }) === '第 2 天 01:02・旅館 3 樓・麥琪', '單人：第幾天幾點、在哪裡、誰', S.summary(save(), '旅館 3 樓', { day: 2, hhmm: '01:02' }));
  ok(S.summary(s2, '旅館 3 樓', { day: 1, hhmm: '20:00' }).endsWith('（連線 2 人）'), '連線的存檔寫幾個人');
  console.log(`✓ save：${n} 項通過`);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
