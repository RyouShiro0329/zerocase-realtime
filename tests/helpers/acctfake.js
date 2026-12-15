// 假的帳號後端（T-033）：測試（tests/browser/acct.cjs）與試玩版（tools/trial/acct.cjs）用，不連正式 Firebase。
// 介面跟 src/acct.js 的 realBackend 一樣。「雲端」存在這個瀏覽器的 localStorage（zc-rt-fakecloud），登入狀態在 zc-rt-fakeuser，重新整理還在。
(function () {
  var C = 'zc-rt-fakecloud', U = 'zc-rt-fakeuser', P = 'rtsaves/fake-uid';
  function rd(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function wr(k, v) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); }
  var F = window.__ACCTFAKE = {
    writes: 0, failLogin: false,
    onUser: function (f) { setTimeout(function () { f(rd(U)); }, 300); return Promise.resolve(); },   // 登入服務回覆要一點時間
    login: function () {
      if (F.failLogin) return Promise.reject({ code: 'auth/popup-closed-by-user' });
      var u = { uid: 'fake-uid', name: '測試帳號' }; wr(U, u); return new Promise(function (r) { setTimeout(function () { r(u); }, 400); });
    },
    logout: function () { wr(U, null); return Promise.resolve(); },
    get: function (p) { var c = rd(C) || {}; return Promise.resolve(c[p] ? JSON.parse(JSON.stringify(c[p])) : null); },
    set: function (p, v) { var c = rd(C) || {}; c[p] = JSON.parse(JSON.stringify(v)); wr(C, c); F.writes++; return Promise.resolve(); },
    cloud: function () { return (rd(C) || {})[P] || null; },
    // 模擬另一台裝置玩過、改了雲端：遊玩次數 +3、角色換成「另一台的角色」，時間比較新
    other: function () {
      var c = rd(C) || {}, o = c[P] || { k: {}, t: 0 };
      o.k['zc-rt-runs'] = String((parseInt(o.k['zc-rt-runs'] || '0', 10) || 0) + 3);
      o.k['zc-rt-build'] = JSON.stringify({ name: '另一台的角色', st: { str: 2, agi: 2, con: 2, per: 1, int: 1 } });
      o.t = Date.now() + 1000; c[P] = o; wr(C, c);
    },
    clear: function () { wr(C, null); wr(U, null); },
  };
})();
