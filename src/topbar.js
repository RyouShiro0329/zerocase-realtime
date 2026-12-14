// 上方列（T-028，主人 2026-12-13）：照文字版的上方列。
// 左邊地點（大字）與單人／連線（小字）；中間天空時鐘、第幾天與時段、天氣；右邊分類按鈕：地圖、任務、備忘錄（還沒做，反灰）、狀態 ▾、裝備、角色、設定（最右邊）。
// 時間從第 1 天 20:00 開始走（T-024，現實 1 秒＝遊戲 30 秒，算法在 fatigue.js）。天氣跟著「設定」裡的雨。
// 天空時鐘與天氣圖示的畫法照文字版（RyouShiro0329/zerocase 的 src/engine_c_surv.js：skyClockMarkup、weatherMarkup）。
import { clockOf } from './fatigue.js';
const $ = id => document.getElementById(id);

export const CLOCK = { day: 1, hour: 20 };   // 跟著遊戲時間走（T-024）：renderTop 每張畫面從 fatigue.js 的 clockOf 更新
const PERN = { dawn: '清晨', day: '白天', dusk: '黃昏', night: '夜晚' };
export const periodOf = h => h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
export const timeTxt = (c = CLOCK) => `第 ${c.day} 天・${PERN[periodOf(c.hour)]}`;
// 清晨 05:00 在最左、正午在弧頂、入夜往右；午夜到天亮前月亮停在最右
export function skyClockMarkup(c = CLOCK) {
  const h = c.hour, period = periodOf(h), night = period === 'night';
  const ph = h < 5 ? 1 : h < 12 ? (h - 5) / 14 : .5 + (h - 12) / 24, x = (12 + 216 * ph).toFixed(1), y = (27 - 64 * ph * (1 - ph)).toFixed(1);
  const sun = '<circle r="4"/><path d="M0-7v-2 M0 7v2 M-7 0h-2 M7 0h2 M-5-5l-1.5-1.5 M5 5l1.5 1.5 M5-5l1.5-1.5 M-5 5l-1.5 1.5"/>';
  const moon = '<path d="M3-7a7 7 0 1 0 3 11A7 7 0 0 1 3-7Z"/><path d="M10-7v3 M8.5-5.5h3"/>';
  const icon = night ? moon : period === 'dusk' ? '<g class="sky-sunset">' + sun + '</g>' : sun;
  return `<svg viewBox="0 0 240 34" role="img" aria-label="${timeTxt(c)}"><g class="chalk"><path class="sky-track" d="M12 27 Q120-5 228 27"/><path opacity=".18" d="M10 29 Q121-3 230 28"/><g class="sky-cloud" transform="translate(24 24) scale(.65)"><path d="M-10 4h18a3 3 0 0 0 0-6 5 5 0 0 0-9-3 4 4 0 0 0-7 4 2.5 2.5 0 0 0-2 5Z"/></g><g class="sky-stars"><path d="M224 22v5 M221.5 24.5h5 M232 28v3 M230.5 29.5h3"/><circle cx="234" cy="21" r=".6"/></g><g transform="translate(${x} ${y})">${icon}</g></g></svg>`;
}
const WX = { cloudy: '多雲', rain: '下雨' };
const WXP = {
  cloudy: '<path d="M5 15h14a4 4 0 0 0 0-8 6 6 0 0 0-11-2 5 5 0 0 0-3 10Z"/>',
  rain: '<path d="M4 12h16a3 3 0 0 0 0-6 6 6 0 0 0-11-2 4 4 0 0 0-5 8Z M7 16l-2 4 M13 16l-2 4 M19 16l-2 4"/>',
};
export const weatherOf = rain => rain ? 'rain' : 'cloudy';
export function weatherMarkup(kind) { return `<svg viewBox="0 0 24 24" aria-hidden="true">${WXP[kind] || WXP.cloudy}</svg><span>${WX[kind]}</span>`; }

let hooks = {}, last = '';
// h.place()：{ name, sub }；h.rain()：有沒有下雨；h.status()：狀態下拉的內容（html）；h.equip()：打開裝備頁；
// h.soon(名稱)：還沒做的按鈕；h.onOpen／onClose：設定打開、關掉（跟背包一樣角色停下、時間不停）；h.canOpen()：現在能不能開設定；h.inGame()：遊戲開始了沒（開始了才有「回到選單」）；h.quitLabel()：那顆鈕的字
export function bindTop(h) {
  hooks = h;
  document.querySelectorAll('#tb [data-soon]').forEach(b => { b.onclick = () => hooks.soon?.(b.dataset.soon); });
  $('tSt').onclick = e => { e.stopPropagation(); ddOpen() ? closeDD() : openDD(); };
  $('tEq').onclick = () => { closeDD(); hooks.equip?.(); };
  $('tSet').onclick = () => { closeDD(); if (setOpen()) closeSet(); else if (!hooks.canOpen || hooks.canOpen()) openSet(); };
  $('setX').onclick = () => closeSet();
  // 製作與授權（照文字版：設定裡點進去，「← 回設定」回來）
  $('sCred').onclick = () => credits(true); $('setBack').onclick = () => credits(false);
  // 狀態下拉：點下拉以外的地方就收起來（照文字版）
  addEventListener('pointerdown', e => { if (ddOpen() && !e.target.closest('#tdd,#tSt')) closeDD(); }, true);
}
export const ddOpen = () => !$('tdd').hidden;
export function openDD() { $('tdd').hidden = false; ddLast = ''; $('tSt').classList.add('on'); renderDD(); }
export function closeDD() { if (!ddOpen()) return; $('tdd').hidden = true; $('tSt').classList.remove('on'); }
let ddLast = '';
function renderDD() { if (!ddOpen()) return; const h = hooks.status?.() || ''; if (h !== ddLast) { ddLast = h; $('tddB').innerHTML = h; } }
export const setOpen = () => !$('set').hidden;
function credits(on) { $('setB').hidden = on; $('setC').hidden = !on; $('setBack').hidden = !on; $('setT').textContent = on ? '製作與授權' : '設定'; if (on) $('setC').scrollTop = 0; }
export function openSet() { credits(false); const g = !!hooks.inGame?.(); $('sQuit').hidden = !g; $('sQuitN').hidden = !g; $('sQuit').textContent = hooks.quitLabel?.() || '回到選單'; $('set').hidden = false; hooks.onOpen?.(); }
export function closeSet() { if (!setOpen()) return; $('set').hidden = true; hooks.onClose?.(); }
// 每張畫面呼叫；內容有變才改畫面
export function renderTop() {
  Object.assign(CLOCK, clockOf());
  const p = hooks.place?.() || { name: '', sub: '' }, w = weatherOf(hooks.rain?.()), k = `${p.name}|${p.sub}|${w}|${CLOCK.day}|${Math.floor(CLOCK.hour * 10)}`;   // 太陽、月亮每 0.1 小時（現實 12 秒）才重畫一次
  if (k !== last) { last = k; $('tbP').textContent = p.name; $('tbS').textContent = p.sub; $('tbSky').innerHTML = skyClockMarkup(); $('tbT').textContent = timeTxt(); $('tbW').innerHTML = weatherMarkup(w); }
  renderDD();
}
