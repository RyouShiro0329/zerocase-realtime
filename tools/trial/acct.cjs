// 試玩工具設定：帳號（T-033）。用法見 tools/trial/build.cjs
// 試玩頁不是正式網站，不能真的登入 Google：裝上假的登入與假的雲端（tests/helpers/acctfake.js，存在這支手機的瀏覽器裡，不連正式 Firebase）。
// 怎麼試：開頭第一頁「綁定 Google」→ 玩一局（遊玩次數會同步）→ 按「另一台裝置改了雲端」→「重新開遊戲」，看會不會換成雲端的；
//   兩邊都有變動時（例如另一台改了、這台又開了一局）會問要用哪一份。設定 → 帳號 也看得到。
//   PR #40 審查修正：停在主頁時按「另一台裝置改了雲端」→「切回分頁」，直接換；停在建立倖存者頁時做同樣的事，會帶到帳號頁問。
const fs = require('fs'), path = require('path');
module.exports = {
  pre: fs.readFileSync(path.join(__dirname, '../../tests/helpers/acctfake.js'), 'utf8'),
  info: "(G.AC.ACCT.user ? '已登入（假的）' : '幽靈帳號') + '｜這台：遊玩 ' + (localStorage.getItem('zc-rt-runs') || 0) + ' 次｜雲端：' + (__ACCTFAKE.cloud() ? '遊玩 ' + (__ACCTFAKE.cloud().k['zc-rt-runs'] || 0) + ' 次' : '沒有')",
  buttons: [
    { label: '另一台裝置改了雲端', run: '__ACCTFAKE.other();' },
    { label: '這台遊玩次數 +1', run: "localStorage.setItem('zc-rt-runs', String((+localStorage.getItem('zc-rt-runs') || 0) + 1));" },
    { label: '切回分頁（重新比對）', run: "document.dispatchEvent(new Event('visibilitychange'));" },
    { label: '重新開遊戲', run: 'location.reload();' },
    { label: '清空假雲端並登出', run: "__ACCTFAKE.clear(); localStorage.removeItem('zc-rt-acct'); location.reload();" },
  ],
};
