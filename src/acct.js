// 帳號（T-033，主人 2026-12-15：照文字版的幽靈帳號與綁定 Google；文字版在 src/net.js 的 ACCT）
// - 幽靈帳號：進度只存在這台裝置。綁定 Google：進度同步到 Firebase 的 rtsaves/<Google 編號>（文字版用 saves/，分開才不會互相蓋掉）。
// - 同步的只有存檔、角色、遊玩次數（SYNCK）；畫質、音效這類各台裝置自己的設定不同步。
// - 只在正式網站（github.io）出現；Claude 試玩頁、?net=bc 測試沒有帳號功能，除非裝了假的後端（window.__ACCTFAKE，測試與試玩版用，不寫入正式 Firebase）。
// - 什麼時候上傳：這台裝置的三樣東西跟上次同步時不一樣（比對指紋 fp），兩秒內就上傳。上一份還沒傳完（Firebase 沒網路時會一直等、不會失敗）
//   就不送下一份，免得沒網路時每兩秒排一份、網路一回來全部湧出去（PR #40 審查）。
// - 雲端的時間用 Firebase 伺服器的時間，不用各台裝置自己的時鐘（時鐘不準也判斷得對哪邊比較新）。
// - 切回遊戲分頁時重新跟雲端比一次：兩台都開著時，舊的那台才不會拿舊資料蓋掉新的（PR #40 審查）。
// - 兩邊不一樣時（decide）：照文字版。雲端比較新、這台沒有新變動 → 直接換成雲端的；兩邊都有變動 → 問玩家要用哪一份。
//   只有停在第一頁、主頁、帳號頁時才直接換；遊戲已經開始、或停在存檔頁、建立角色這類頁面時（手上可能拿著舊的存檔、角色），改成先問（PR #40 審查）。
// 這個檔不碰畫面（畫面在 acctui.js），單元測試直接 import。
export const KEY = 'zc-rt-acct', PATH = 'rtsaves/', SYNCK = ['zc-rt-save', 'zc-rt-build', 'zc-rt-runs'];
const FBV = 'https://www.gstatic.com/firebasejs/10.12.2/';

const ls = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };
const lsGet = k => { try { return ls()?.getItem(k) ?? null; } catch (e) { return null; } };
const lsSet = (k, v) => { try { ls()?.setItem(k, v); return true; } catch (e) { return false; } };
const lsDel = k => { try { ls()?.removeItem(k); } catch (e) { } };
function loadSt() { let s = null; try { s = JSON.parse(lsGet(KEY) || 'null'); } catch (e) { } return s && typeof s === 'object' && s.mode ? s : { mode: 'ghost' }; }

// st：記在裝置上的帳號狀態 { mode: 'ghost'|'google', uid, name, at: 上次同步時雲端的時間, fp: 上次同步時這台裝置的指紋 }
// user：登入中的 Google 帳號 { uid, name }；ask：兩邊不一樣、等玩家選 { cloud, loc }；msg：給玩家看的一句話（登入失敗、已上傳…）
export const ACCT = { st: loadSt(), user: null, on: false, busy: false, ready: false, pulled: false, pushing: false, ask: null, msg: '', bad: false };
export const saveSt = () => lsSet(KEY, JSON.stringify(ACCT.st));

// 這台裝置上要同步的那幾樣（沒有的不放）
export function local() { const o = {}; for (const k of SYNCK) { const v = lsGet(k); if (v != null) o[k] = v; } return o; }
// 指紋：三樣內容的雜湊（FNV-1a）＋總長度，用來判斷「跟上次同步時一不一樣」
export function fp(o) {
  const s = SYNCK.map(k => k + '=' + (o && o[k] != null ? o[k] : '\u0000')).join('\n'); let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + '.' + s.length;
}
const runsOf = o => Math.max(0, parseInt(o && o['zc-rt-runs'], 10) || 0);
// 有沒有進度：有存檔，或玩過至少一局（只有角色名字不算）
export const hasProgress = o => !!(o && (o['zc-rt-save'] || runsOf(o) > 0));

// 拿到雲端那份之後怎麼做：'push' 上傳這台的、'same' 一樣不用動、'apply' 換成雲端的、'ask' 問玩家
// fromLogin：剛按下綁定（這台裝置原本是幽靈帳號，兩邊都有東西就一定問）
export function decide(cloud, loc, st, fromLogin) {
  if (!cloud || !cloud.k || typeof cloud.k !== 'object') return 'push';
  if (fp(cloud.k) === fp(loc)) return 'same';
  if (!hasProgress(loc)) return 'apply';
  const dirty = fp(loc) !== st.fp, newer = (cloud.t || 0) > (st.at || 0);
  if (!fromLogin && !dirty && newer) return 'apply';
  if (!fromLogin && dirty && !newer) return 'push';
  return 'ask';
}
// 換成雲端的：雲端沒有的那一樣，這台也刪掉
export function apply(cloud) { for (const k of SYNCK) { const v = cloud.k?.[k]; if (v == null) lsDel(k); else lsSet(k, String(v)); } ACCT.st.at = cloud.t || Date.now(); ACCT.st.fp = fp(local()); saveSt(); }

// 一份進度的摘要：「遊玩 5 次・存檔：第 3 天 14:00・旅館 2 樓・麥琪」；saveLine(存檔字串) 回傳存檔那一段（沒有或壞掉回傳空字串）
export function summary(o, saveLine) {
  let sv = ''; try { sv = o && o['zc-rt-save'] ? saveLine(o['zc-rt-save']) || '' : ''; } catch (e) { sv = ''; }
  return `遊玩 ${runsOf(o)} 次・${sv ? '存檔：' + sv : '沒有存檔'}`;
}

/* ---- 後端：真的 Firebase（登入＋資料庫），或測試、試玩用的假後端 ----
   介面：onUser(cb(user|null))、login() → user、logout()、get(路徑) → 值或 null、set(路徑, { k, t }) → 雲端記下的時間（真的 Firebase 用伺服器時間；沒回傳就用 t） */
export function realBackend(core) {
  let A = null, auth = null, D = null;
  const boot = async () => { if (A) return; const c = await core(); D = c; A = await import(/* 外部模組 */ FBV + 'firebase-auth.js'); auth = A.getAuth(c.app); };
  const who = u => u ? { uid: u.uid, name: u.displayName || u.email || 'Google 帳號' } : null;
  return {
    boot,
    onUser: async cb => { await boot(); A.onAuthStateChanged(auth, u => cb(who(u))); },
    login: async () => { await boot(); const pv = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(auth, pv); } catch (e) { if (e && /popup-blocked|operation-not-supported/.test(e.code || '')) await A.signInWithRedirect(auth, pv); else throw e; }
      return who(auth.currentUser); },
    logout: async () => { await boot(); await A.signOut(auth); },
    get: async p => { await boot(); const s = await D.get(D.ref(D.db, p)); return s.exists() ? s.val() : null; },
    set: async (p, v) => { await boot(); await D.set(D.ref(D.db, p), { k: v.k, t: D.serverTimestamp() }); const s = await D.get(D.ref(D.db, p + '/t')); return s.val(); },
  };
}

let B = null, H = {}, timer = null, failAt = 0, logging = false;   // logging：按了綁定、等登入視窗（這段期間登入服務的通知交給 login 處理）
const refresh = () => { try { H.refresh?.(); } catch (e) { console.error(e); } };
const say = (m, bad) => { ACCT.msg = m || ''; ACCT.bad = !!bad; };
// 開遊戲時呼叫。hooks：started() 遊戲開始了沒、canApply() 現在能不能直接換成雲端的（停在第一頁、主頁、帳號頁）、
//   applied() 換成雲端的之後（重新讀角色、遊玩次數）、asked() 要問玩家了（不在第一頁時帶玩家去帳號頁）、refresh() 重畫帳號畫面
// backend：測試注入；沒給就看 window.__ACCTFAKE，再沒有就只在正式網站用真的 Firebase
export async function init(hooks, backend, core) {
  H = hooks || {}; if (ACCT.ready) return; ACCT.ready = true;
  const g = globalThis, fake = g.__ACCTFAKE, site = /\.github\.io$/.test(g.location?.hostname || '') && !/[?&]net=bc\b/.test(g.location?.search || '');
  B = backend || fake || (site && core ? realBackend(core) : null);
  ACCT.on = !!B; if (!B) return refresh();
  if (ACCT.st.mode === 'google') ACCT.busy = true;   // 上次是登入的：先顯示「確認登入中…」，等登入服務回覆
  refresh();
  try { B.boot?.().catch(() => { }); await B.onUser(onUser); }
  catch (e) { console.error(e); ACCT.busy = false; say('連不上登入服務，進度先存在這台裝置。', true); refresh(); }
  if (!timer) timer = setInterval(() => { tick().catch(e => console.error(e)); }, 2000);
  try { g.document?.addEventListener('visibilitychange', () => { if (g.document.visibilityState === 'visible') recheck().catch(e => console.error(e)); }); } catch (e) { }
}
// 切回遊戲分頁：重新跟雲端比一次（上一份還在上傳、正在問玩家、正在登入時不比）
export async function recheck() { if (ACCT.user && ACCT.pulled && !ACCT.ask && !ACCT.pushing && !logging) await pull(false); }
const canApply = () => H.canApply ? !!H.canApply() : !H.started?.();
async function onUser(u) {
  if (logging) return;
  ACCT.busy = false; ACCT.user = u || null; ACCT.pulled = false;
  if (u) { Object.assign(ACCT.st, { mode: 'google', uid: u.uid, name: u.name }); saveSt(); await pull(false); }
  else if (ACCT.st.mode === 'google') { ACCT.st = { mode: 'ghost' }; saveSt(); }
  refresh();
}
// 拿雲端那份來比
export async function pull(fromLogin) {
  if (!ACCT.user || !B) return;
  let cloud = null; try { cloud = await B.get(PATH + ACCT.user.uid); } catch (e) { console.error(e); say('讀不到雲端存檔，先用這台裝置的。', true); refresh(); return; }
  const loc = local(), d = decide(cloud, loc, ACCT.st, fromLogin);
  if (d === 'push') { if (await push() && fromLogin) say('已綁定 Google：這台裝置的進度上傳到雲端了。'); }
  else if (d === 'same') { ACCT.st.at = cloud.t || 0; ACCT.st.fp = fp(loc); saveSt(); if (fromLogin) say('已綁定 Google：雲端和這台裝置的進度一樣。'); }
  else if (d === 'apply' && canApply()) { apply(cloud); H.applied?.(); if (fromLogin) say('已綁定 Google：換成雲端的進度了。'); }
  else { ACCT.ask = { cloud, loc }; H.asked?.(); }   // 兩邊都有變動（或現在不能直接換）：等玩家選，選之前不上傳
  ACCT.pulled = true; refresh();
}
// 上傳這台裝置的（蓋過雲端）
export async function push() {
  if (!ACCT.user || !B || ACCT.pushing) return false; const uid = ACCT.user.uid, k = local(), t = Date.now(); let at;
  ACCT.pushing = true;
  try { at = await B.set(PATH + uid, { k, t }); } catch (e) { console.error(e); ACCT.pushing = false; failAt = Date.now(); return false; }
  ACCT.pushing = false; if (ACCT.user?.uid !== uid) return false;   // 傳到一半登出了
  ACCT.st.at = typeof at === 'number' ? at : t; ACCT.st.fp = fp(k); saveSt(); failAt = 0; return true;
}
// 每兩秒：登入中、比過雲端、沒有等玩家選的時候，這台有變動就上傳（上次失敗的話隔 30 秒再試）
export async function tick() {
  if (!ACCT.user || !ACCT.pulled || ACCT.ask || ACCT.busy || ACCT.pushing || (failAt && Date.now() - failAt < 30000)) return;
  if (fp(local()) !== ACCT.st.fp) await push();
}
export async function login() {
  if (!B || ACCT.busy || ACCT.user) return; ACCT.busy = true; logging = true; say(''); refresh();
  try { const u = await B.login(); logging = false; if (u) { ACCT.user = u; Object.assign(ACCT.st, { mode: 'google', uid: u.uid, name: u.name }); saveSt(); ACCT.busy = false; await pull(true); } }
  catch (e) { console.error(e); logging = false; say(e && /popup-closed|cancelled/.test(e.code || '') ? '登入視窗被關掉了。' : '登入沒有成功，請再試一次。', true); }
  ACCT.busy = false; refresh();
}
export async function logout() {
  try { await B?.logout(); } catch (e) { console.error(e); }
  ACCT.user = null; ACCT.ask = null; ACCT.pulled = false; ACCT.st = { mode: 'ghost' }; saveSt();
  say('已登出。進度留在這台裝置，之後登入同一個 Google 帳號就會接回來。'); refresh();
}
// 兩邊不一樣時玩家選的：'cloud' 換成雲端的；'local' 用這台的蓋過雲端
export async function choose(w) {
  const a = ACCT.ask; if (!a) return;
  if (w === 'cloud') { if (H.started?.()) return; ACCT.ask = null; apply(a.cloud); H.applied?.(); say('已換成雲端的進度。'); }
  else { ACCT.ask = null; const ok = await push(); say(ok ? '已用這台裝置的進度蓋過雲端。' : '沒有上傳成功，請確認網路，稍後會自動再試。', !ok); }
  refresh();
}
// 「現在同步」：有變動就上傳
export async function syncNow() {
  if (ACCT.pushing) { say('上一份還在上傳，網路回來就會送出。', true); refresh(); return false; }
  const ok = await push(); say(ok ? '已同步到雲端。' : '沒有同步成功，請確認網路。', !ok); refresh(); return ok;
}
