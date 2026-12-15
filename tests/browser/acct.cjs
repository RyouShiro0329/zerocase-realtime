// 帳號（T-033）：開頭第一頁那一小塊、設定 → 帳號頁、綁定後玩一局會上傳、另一台改了雲端時換成雲端的、兩邊都變時問、遊戲中設定沒有帳號鈕
// 用假的登入與假的雲端（tests/helpers/acctfake.js），不連正式 Firebase；同步的規則在 tests/unit/acct.test.cjs
const path = require('path');
const { run, until } = require('../helpers/game.cjs');
const FAKE = path.join(__dirname, '../helpers/acctfake.js');
run('帳號', async t => {
  // 沒有帳號功能（測試網址不是正式網站、沒有假後端）：兩處都不出現
  const p0 = await t.page('norender=1');
  t.check(await p0.evaluate(() => !__G.AC.ACCT.on && document.getElementById('sAcct').hidden), '不是正式網站：沒有帳號功能，設定裡沒有帳號鈕');
  await p0.close();

  // 有假後端：從第一頁開始
  const ctx = await t.newContext(); await ctx.addInitScript({ path: FAKE });
  const p = await ctx.newPage(); p.on('pageerror', e => t.errs.push(e.message));
  const gate1 = async () => { await p.goto(t.url + 'index.html?norender=1', { timeout: 120000 }); await p.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); };
  const box = () => p.evaluate(() => { const e = document.getElementById('gacct'); return e.hidden ? '' : e.innerText; });
  await gate1();
  t.check(await until(p, () => !document.getElementById('gacct').hidden && document.getElementById('gacct').innerText.includes('幽靈帳號'), null, 10000), '第一頁「進入遊戲」底下：幽靈帳號（進度只存在這台裝置）', await box());
  const fit = await p.evaluate(() => { const r = document.getElementById('gacct').getBoundingClientRect(), L = document.getElementById('load'); return r.bottom <= innerHeight && L.scrollHeight <= L.clientHeight + 1; });
  t.check(fit, '手機橫拿（844×390）：帳號那一塊在畫面裡，不用捲');
  await p.click('#gacct [data-ac="go"]');
  t.check(await until(p, () => __G.AC.ACCT.user && __G.AC.ACCT.pulled, null, 10000), '按「綁定 Google」：登入成功');
  t.check((await box()).includes('Google・測試帳號') && (await box()).includes('上傳到雲端'), '寫著 Google 帳號的名字、已上傳', await box());
  t.check(await p.evaluate(() => !!__ACCTFAKE.cloud()), '雲端有了這台裝置的進度');

  // 玩一局：遊玩次數同步到雲端
  await p.click('#enterNoFs'); await p.waitForSelector('#mpHost');
  await p.click('#ghome [data-cat="custom"]'); await p.fill('#cname', '麥琪'); await p.click('#go');
  t.check(await until(p, () => !document.getElementById('load'), null, 60000), '開始一局');
  t.check(await until(p, () => __ACCTFAKE.cloud()?.k['zc-rt-runs'] === '1' && JSON.parse(__ACCTFAKE.cloud().k['zc-rt-build']).name === '麥琪', null, 10000), '遊玩次數、角色自動同步到雲端', await p.evaluate(() => __ACCTFAKE.cloud()));
  await p.click('#tSet');
  t.check(await p.evaluate(() => !document.getElementById('set').hidden && document.getElementById('sAcct').hidden), '遊戲中打開設定：沒有帳號鈕');

  // 另一台裝置改了雲端，這台沒變：重開遊戲直接換成雲端的
  await p.evaluate(() => __ACCTFAKE.other()); await gate1();
  t.check(await until(p, () => localStorage.getItem('zc-rt-runs') === '4', null, 10000), '另一台改了雲端、這台沒變：重開就換成雲端的');
  await p.click('#enterNoFs'); await p.waitForSelector('#mpHost');
  t.check(await p.evaluate(() => document.getElementById('gRuns').textContent === '4' && __G.BD.CB.name === '另一台的角色'), '主頁的遊玩次數、角色名字都是雲端的');

  // 設定 → 帳號頁
  await p.click('#ghome [data-g="set"]');
  t.check(await p.evaluate(() => !document.getElementById('sAcct').hidden), '主頁打開設定：有帳號鈕');
  await p.click('#sAcct');
  const pg = await p.evaluate(() => document.getElementById('gacctp').hidden ? '' : document.getElementById('gaBody').innerText);
  t.check(pg.includes('Google 帳號') && pg.includes('測試帳號') && pg.includes('遊玩 4 次') && pg.includes('現在同步'), '帳號頁：Google 帳號、目前的進度、現在同步', pg);
  await p.click('#gaBack'); t.check(await p.evaluate(() => !document.getElementById('ghome').hidden), '按返回回主頁');

  // 兩邊都有變：問要用哪一份
  await p.evaluate(() => { __ACCTFAKE.other(); localStorage.setItem('zc-rt-runs', '9'); }); await gate1();
  t.check(await until(p, () => !!__G.AC.ACCT.ask, null, 10000), '兩邊都有變：第一頁問要用哪一份');
  const ask = await box(); t.check(ask.includes('用雲端的') && ask.includes('遊玩 7 次') && ask.includes('用這台裝置的') && ask.includes('遊玩 9 次'), '兩份各寫遊玩次數', ask);
  const w0 = await p.evaluate(() => __ACCTFAKE.writes); await p.waitForTimeout(2600);
  t.check(await p.evaluate(w => __ACCTFAKE.writes === w && __ACCTFAKE.cloud().k['zc-rt-runs'] === '7', w0), '還沒選之前不會蓋掉雲端');
  await p.click('#gacct [data-ac="local"]');
  t.check(await until(p, () => __ACCTFAKE.cloud().k['zc-rt-runs'] === '9' && !__G.AC.ACCT.ask, null, 5000), '選「用這台裝置的」：雲端變成這台的');

  // PR #40 審查：停在建立倖存者頁時（手上拿著舊的角色）另一台改了雲端，切回分頁重新比對：不直接換，帶到帳號頁問
  await p.click('#enterNoFs'); await p.waitForSelector('#mpHost'); await p.click('#ghome [data-cat="custom"]');
  t.check(await until(p, () => !document.getElementById('gcreate').hidden, null, 5000), '進到建立倖存者頁');
  await p.evaluate(() => { __ACCTFAKE.other(); document.dispatchEvent(new Event('visibilitychange')); });
  t.check(await until(p, () => !document.getElementById('gacctp').hidden && document.getElementById('gaBody').innerText.includes('用雲端的'), null, 10000), '切回分頁、另一台改過：帶到帳號頁問要用哪一份，不直接換');
  t.check(await p.evaluate(() => localStorage.getItem('zc-rt-runs') === '9'), '選之前這台的進度不變');
  await p.click('#gaBody [data-ac="cloud"]');
  t.check(await until(p, () => localStorage.getItem('zc-rt-runs') === '12' && document.getElementById('gRuns').textContent === '12', null, 5000), '選「用雲端的」：換成雲端的，主頁的遊玩次數跟著變');
  // 停在主頁時切回分頁、另一台改過：直接換
  await p.click('#gaBack'); await p.evaluate(() => { __ACCTFAKE.other(); document.dispatchEvent(new Event('visibilitychange')); });
  t.check(await until(p, () => localStorage.getItem('zc-rt-runs') === '15' && document.getElementById('gRuns').textContent === '15' && !document.getElementById('ghome').hidden, null, 10000), '停在主頁、切回分頁、另一台改過：直接換成雲端的');
  await gate1(); await until(p, () => __G.AC.ACCT.pulled, null, 10000);
  // 登出：進度留在這台
  await p.click('#gacct [data-ac="out"]');
  t.check(await until(p, () => document.getElementById('gacct').innerText.includes('幽靈帳號') && localStorage.getItem('zc-rt-runs') === '15', null, 5000), '登出：變回幽靈帳號，進度留在這台裝置');
  // 登入視窗被關掉
  await p.evaluate(() => { __ACCTFAKE.failLogin = true; }); await p.click('#gacct [data-ac="go"]');
  t.check(await until(p, () => document.getElementById('gacct').innerText.includes('登入視窗被關掉了'), null, 5000), '登入視窗被關掉：寫原因，還是幽靈帳號');
});
