// 帳號（T-033）：指紋、兩邊不一樣時怎麼做、換成雲端的、綁定／登出／上傳／選哪一份的流程（假後端，不連正式 Firebase）
// 畫面在 tests/browser/acct.cjs
const assert = require('assert'), path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const mem = {}; globalThis.localStorage = { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const A = await import(pathToFileURL(path.resolve(__dirname, '../../src/acct.js')).href);
  let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };
  const tick = () => new Promise(r => setTimeout(r, 0));

  // 指紋與要同步的東西
  ok(JSON.stringify(A.SYNCK) === JSON.stringify(['zc-rt-save', 'zc-rt-build', 'zc-rt-runs']), '同步存檔、角色、遊玩次數三樣');
  mem['zc-rt-runs'] = '3'; mem['zc-rt-quality'] = 'low';
  ok(JSON.stringify(A.local()) === '{"zc-rt-runs":"3"}', '只收要同步的那幾樣（畫質這類設定不收）', A.local());
  ok(A.fp({ 'zc-rt-runs': '3' }) === A.fp({ 'zc-rt-runs': '3' }) && A.fp({ 'zc-rt-runs': '3' }) !== A.fp({ 'zc-rt-runs': '4' }), '內容一樣指紋一樣，不一樣就不同');
  ok(A.fp({}) !== A.fp({ 'zc-rt-build': '' }), '沒有這一樣和空字串分得出來');
  ok(!A.hasProgress({ 'zc-rt-build': '{"name":"麥琪"}' }) && A.hasProgress({ 'zc-rt-runs': '1' }) && A.hasProgress({ 'zc-rt-save': '{}' }), '只有角色名字不算有進度；玩過或有存檔才算');

  // 兩邊不一樣時怎麼做（照文字版）
  const loc = { 'zc-rt-runs': '2' }, cl = (k, t) => ({ k, t });
  ok(A.decide(null, loc, {}, true) === 'push', '雲端沒有：上傳這台的');
  ok(A.decide(cl({ 'zc-rt-runs': '2' }, 50), loc, {}, true) === 'same', '兩邊一樣：不用動');
  ok(A.decide(cl({ 'zc-rt-runs': '9' }, 50), {}, {}, true) === 'apply', '這台沒有進度：換成雲端的');
  ok(A.decide(cl({ 'zc-rt-runs': '9' }, 50), loc, {}, true) === 'ask', '剛綁定、兩邊都有進度：問玩家');
  ok(A.decide(cl({ 'zc-rt-runs': '9' }, 50), loc, { fp: A.fp(loc), at: 10 }, false) === 'apply', '雲端比較新、這台沒變：換成雲端的');
  ok(A.decide(cl({ 'zc-rt-runs': '9' }, 10), loc, { fp: 'x', at: 10 }, false) === 'push', '這台有變、雲端沒有比較新：上傳');
  ok(A.decide(cl({ 'zc-rt-runs': '9' }, 50), loc, { fp: 'x', at: 10 }, false) === 'ask', '兩邊都有變：問玩家');

  // 假後端：記錄寫入，可以讓讀寫失敗
  const cloud = {}; let user = null, cb = null, fail = false, sets = 0;
  const be = { onUser: async f => { cb = f; f(user); }, login: async () => { user = { uid: 'u1', name: '測試帳號' }; return user; }, logout: async () => { user = null; },
    get: async p => { if (fail) throw new Error('off'); return cloud[p] ? JSON.parse(JSON.stringify(cloud[p])) : null; }, set: async (p, v) => { if (fail) throw new Error('off'); sets++; cloud[p] = JSON.parse(JSON.stringify(v)); } };
  let started = false, applied = 0, refreshed = 0;
  await A.init({ started: () => started, applied: () => applied++, refresh: () => refreshed++ }, be);
  ok(A.ACCT.on && !A.ACCT.user && A.ACCT.st.mode === 'ghost' && refreshed > 0, '一開始是幽靈帳號，有帳號功能');

  // 綁定：雲端沒有 → 上傳這台的
  await A.login();
  ok(A.ACCT.user?.uid === 'u1' && A.ACCT.st.mode === 'google' && A.ACCT.st.name === '測試帳號', '綁定之後是 Google 帳號');
  ok(cloud['rtsaves/u1'] && cloud['rtsaves/u1'].k['zc-rt-runs'] === '3' && !('zc-rt-quality' in cloud['rtsaves/u1'].k), '雲端存在 rtsaves/<編號>，只有要同步的那幾樣', cloud);
  ok(A.ACCT.msg.includes('上傳到雲端'), '告訴玩家已經上傳', A.ACCT.msg);
  ok(JSON.parse(mem[A.KEY]).mode === 'google', '帳號狀態記在裝置上');

  // 這台有變動：下一次檢查就上傳；沒變就不傳
  const s0 = sets; await A.tick(); ok(sets === s0, '沒有變動：不上傳');
  mem['zc-rt-runs'] = '4'; await A.tick(); ok(sets === s0 + 1 && cloud['rtsaves/u1'].k['zc-rt-runs'] === '4', '有變動：上傳');
  // 沒網路：失敗就記著，隔一陣子再試，不會每兩秒狂試
  fail = true; mem['zc-rt-runs'] = '5'; await A.tick(); const s1 = sets; await A.tick(); ok(sets === s1 && cloud['rtsaves/u1'].k['zc-rt-runs'] === '4', '上傳失敗：雲端不變，不會馬上一直重試');
  fail = false;

  // 另一台裝置改了雲端（比較新），這台沒變 → 重開遊戲時直接換成雲端的
  await A.push(); cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '8', 'zc-rt-build': '{"name":"艾倫"}' }, t: Date.now() + 1000 };
  user = A.ACCT.user; await cb(user);
  ok(mem['zc-rt-runs'] === '8' && mem['zc-rt-build'] === '{"name":"艾倫"}' && applied === 1, '雲端比較新、這台沒變：換成雲端的', mem);
  ok(!A.ACCT.ask, '不用問玩家');

  // 兩邊都有變：問玩家；問的期間不上傳
  mem['zc-rt-runs'] = '9'; cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '12' }, t: Date.now() + 5000 };
  await cb(user); ok(A.ACCT.ask && A.ACCT.ask.cloud.k['zc-rt-runs'] === '12', '兩邊都有變：問玩家要用哪一份');
  const s2 = sets; await A.tick(); ok(sets === s2, '還沒選之前不上傳（不會蓋掉雲端的）');
  ok(A.summary(A.ACCT.ask.cloud.k, () => '') === '遊玩 12 次・沒有存檔', '摘要寫遊玩次數與存檔', A.summary(A.ACCT.ask.cloud.k, () => ''));
  ok(A.summary({ 'zc-rt-save': '{}' }, () => '第 2 天 01:00・旅館 3 樓・麥琪').endsWith('存檔：第 2 天 01:00・旅館 3 樓・麥琪'), '有存檔時寫第幾天、在哪裡、誰');
  await A.choose('local'); ok(!A.ACCT.ask && cloud['rtsaves/u1'].k['zc-rt-runs'] === '9', '選「用這台裝置的」：蓋過雲端');
  cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '20' }, t: Date.now() + 9000 }; mem['zc-rt-runs'] = '10';
  await cb(user); await A.choose('cloud'); ok(!A.ACCT.ask && mem['zc-rt-runs'] === '20' && !('zc-rt-build' in mem), '選「用雲端的」：換成雲端的，雲端沒有的也刪掉', mem);

  // 遊戲已經開始：雲端比較新也不換（會蓋掉正在玩的這一局），改成先問；遊戲中選「用雲端的」沒有作用
  started = true; cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '30' }, t: Date.now() + 20000 };
  await cb(user); ok(mem['zc-rt-runs'] === '20' && A.ACCT.ask, '遊戲中雲端比較新：不換，先問');
  await A.choose('cloud'); ok(mem['zc-rt-runs'] === '20' && A.ACCT.ask, '遊戲中選「用雲端的」不會換');
  started = false; A.ACCT.ask = null;

  // 讀不到雲端：先用這台的，不會換掉
  fail = true; await cb(user); ok(A.ACCT.msg.includes('讀不到雲端') && mem['zc-rt-runs'] === '20', '讀不到雲端：先用這台裝置的', A.ACCT.msg); fail = false; await cb(user); ok(mem['zc-rt-runs'] === '30', '網路回來、重新比對：雲端比較新、這台沒變，換成雲端的');

  // 登出：進度留在這台裝置，變回幽靈帳號，不再上傳
  await A.logout(); const s3 = sets;
  ok(A.ACCT.st.mode === 'ghost' && !A.ACCT.user && mem['zc-rt-runs'] === '30', '登出：變回幽靈帳號，進度留在這台裝置');
  mem['zc-rt-runs'] = '21'; await A.tick(); ok(sets === s3, '登出後不上傳');

  // 再登入同一個帳號：這台裝置是幽靈帳號時玩過（兩邊都有進度）→ 問
  await A.login(); ok(A.ACCT.ask, '再綁定、兩邊不一樣：問玩家');
  await A.choose('local'); await tick();

  // PR #40 審查：上一份還沒傳完（真的 Firebase 沒網路時 set 會一直等、不會失敗）就不送下一份
  let hang = null, hangN = 0; const set0 = be.set; be.set = () => { hangN++; return new Promise(r => { hang = r; }); };
  const quick = pr => Promise.race([pr, new Promise(r => setTimeout(r, 50))]);   // 上傳卡住時測試不要跟著卡住
  mem['zc-rt-runs'] = '40'; A.tick(); await tick(); mem['zc-rt-runs'] = '41'; await quick(A.tick()); await quick(A.tick());
  ok(hangN === 1 && A.ACCT.pushing, '上一份還在上傳：不再排下一份', hangN);
  ok(await quick(A.syncNow()) === false && A.ACCT.msg.includes('還在上傳'), '還在上傳時按「現在同步」：告訴玩家', A.ACCT.msg);
  hang(777); await tick(); await tick();
  ok(!A.ACCT.pushing && A.ACCT.st.at === 777, '傳完了：記下雲端回傳的時間（真的 Firebase 是伺服器時間，不用這台的時鐘）', A.ACCT.st.at);
  be.set = set0; await A.tick(); ok(cloud['rtsaves/u1'].k['zc-rt-runs'] === '41', '傳完之後還有新的變動：接著上傳');

  // PR #40 審查：不在第一頁、主頁時（例如存檔頁）雲端比較新：不直接換，改成問，並通知畫面帶玩家去帳號頁
  let asked = 0, rest = false; await A.logout(); A.ACCT.ready = false;
  await A.init({ started: () => false, canApply: () => rest, asked: () => asked++, applied: () => applied++, refresh: () => { } }, be);
  await A.login(); if (A.ACCT.ask) await A.choose('local');
  cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '50' }, t: A.ACCT.st.at + 1000 }; const ap = applied;
  await A.recheck(); ok(A.ACCT.ask && asked === 1 && applied === ap && mem['zc-rt-runs'] === '41', '停在存檔頁時雲端比較新：不換，改成問', { asked, runs: mem['zc-rt-runs'] });
  await A.choose('cloud'); ok(mem['zc-rt-runs'] === '50' && !A.ACCT.ask, '玩家選「用雲端的」才換');
  // PR #40 審查：切回遊戲分頁時重新比一次（兩台都開著，另一台玩過）：停在主頁就直接換
  rest = true; cloud['rtsaves/u1'] = { k: { 'zc-rt-runs': '60' }, t: A.ACCT.st.at + 1000 };
  await A.recheck(); ok(mem['zc-rt-runs'] === '60' && !A.ACCT.ask, '切回分頁、停在主頁、另一台玩過：直接換成雲端的');
  A.ACCT.ask = { cloud: {}, loc: {} }; const g0 = sets; mem['zc-rt-runs'] = '61'; await A.recheck(); ok(sets === g0 && mem['zc-rt-runs'] === '61', '正在問玩家時切回分頁：不重新比、不上傳'); A.ACCT.ask = null;
  console.log(`✓ acct：${n} 項通過`); process.exit(0);
})().catch(e => { console.error('✗ acct：' + e.message); process.exit(1); });
