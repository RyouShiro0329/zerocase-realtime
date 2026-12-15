// 帳號的畫面（T-033，照文字版的 gateAcct、showAcct）：
// - 開頭第一頁「進入遊戲」底下一小塊（#gacct）：目前是幽靈帳號還是 Google、綁定／登出；兩邊進度不一樣時在這裡問。
// - 第二頁的「帳號」頁（#gacctp）：從主頁的「設定 → 帳號」進來；遊戲中打開設定沒有這顆鈕（遊戲中換成雲端的進度會蓋掉這一局）。
// 沒有帳號功能時（不是正式網站）兩處都不出現。資料與同步在 acct.js。
import * as AC from './acct.js';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[<>&"']/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[m]));
let H = {};
// h.saveLine(存檔字串)：存檔那一段摘要；h.inGame()：遊戲開始了沒；h.back()：帳號頁按返回
export function bindAcct(h) {
  H = h;
  const act = m => { if (m === 'go') AC.login(); else if (m === 'out') AC.logout(); else if (m === 'cloud') AC.choose('cloud'); else if (m === 'local') AC.choose('local'); else if (m === 'sync') AC.syncNow(); };
  $('gacct').addEventListener('click', e => { const b = e.target.closest('[data-ac]'); if (b && !b.disabled) { e.stopPropagation(); act(b.dataset.ac); } });
  $('gaBody').addEventListener('click', e => { const b = e.target.closest('[data-ac]'); if (b && !b.disabled) act(b.dataset.ac); });
  $('gaBack').onclick = () => H.back?.();
}
const sum = o => esc(AC.summary(o, s => H.saveLine?.(s) || ''));
const msg = () => AC.ACCT.msg ? `<span class="${AC.ACCT.bad ? 'bad' : 'ok'}">${esc(AC.ACCT.msg)}</span>` : '';
const goBtn = () => `<button data-ac="go" ${AC.ACCT.busy ? 'disabled' : ''}>${AC.ACCT.busy ? (AC.ACCT.st.mode === 'google' && !AC.ACCT.user ? '確認登入中…' : '登入中…') : '綁定 Google'}</button>`;
// 第一頁那一小塊
function renderGate() {
  const el = $('gacct'); if (!el) return; const A = AC.ACCT;
  if (!A.on || H.inGame?.()) { el.hidden = true; return; } el.hidden = false;
  if (A.ask) { el.innerHTML = `<b>雲端和這台裝置的進度不一樣，要用哪一份？</b><div class="row"><button data-ac="cloud">用雲端的<small>${sum(A.ask.cloud.k || {})}</small></button><button data-ac="local">用這台裝置的<small>${sum(AC.local())}</small></button></div>`; return; }
  el.innerHTML = `<b>帳號：${A.user ? 'Google・' + esc(A.st.name || '') : '幽靈帳號（進度只存在這台裝置）'}</b><div class="row">${A.user ? '<button data-ac="out">登出</button>' : goBtn()}</div>${msg()}`;
}
// 第二頁的帳號頁
function renderPage() {
  const A = AC.ACCT, g = !!A.user, loc = AC.local(); let body;
  if (A.ask) body = `<p class="note">雲端和這台裝置的進度不一樣，要用哪一份？沒選的那一份會被蓋掉。</p><div class="plist"><div class="srow"><span><b>雲端的進度</b><small>${sum(A.ask.cloud.k || {})}</small></span><button data-ac="cloud" ${H.inGame?.() ? 'disabled' : ''}>用雲端的</button></div><div class="srow"><span><b>這台裝置的進度</b><small>${sum(loc)}</small></span><button data-ac="local">用這台裝置的</button></div></div>`;
  else body = `<div class="plist"><div class="srow"><span><b>${g ? 'Google 帳號' : '幽靈帳號'}</b><small>${g ? esc(A.st.name || '') + '・進度會同步到雲端，換手機或換電腦登入同一個帳號就能接著玩' : '進度只存在這台裝置；換手機、換電腦或清除瀏覽器資料就會不見'}</small></span>${g ? '<button data-ac="out">登出</button>' : goBtn()}</div>`
    + `<div class="srow"><span><b>目前的進度</b><small>${sum(loc)}</small></span>${g ? '<button data-ac="sync">現在同步</button>' : ''}</div></div>`
    + `<p class="note">${g ? '登出之後，進度還留在這台裝置，可以繼續用幽靈帳號玩。' : '綁定之後，這台裝置目前的進度會上傳成這個 Google 帳號的存檔。只會用到 Google 帳號的編號和名字，不會拿到密碼。'}同步的是存檔、角色和遊玩次數；畫質、音效這類設定每台裝置各自記。</p>${msg()}`;
  $('gaBody').innerHTML = body;
}
export function renderAcct() {
  renderGate(); const pg = $('gacctp'); if (pg && !pg.hidden) renderPage();   // 開始遊戲後開頭畫面整個拿掉了
  const b = $('sAcct'); if (b) b.hidden = !AC.ACCT.on || !!H.inGame?.();
}
export function openAcctPage() { AC.ACCT.msg = ''; renderPage(); }
