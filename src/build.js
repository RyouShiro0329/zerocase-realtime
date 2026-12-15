// 建立倖存者（第二頁，T-015；版面照文字版的「建立倖存者」，主人 2026-12-15：「全部都照抄，沒有的就拿掉」）
// 文字版的分頁是 角色／屬性／天賦／技能／物品；即時版還沒有天賦、技能、開局物品，只留「角色」（名字）與「屬性」。
// 屬性點數照文字版：分配 8 點、每項 0～5（每項最高 5 是 DESIGN「屬性」定案的；8 點照文字版，主人 2026-12-15 選先用、等 T-026 一起調）。
// 角色資料存在這台裝置（localStorage 的 zc-rt-build）；開始遊戲時寫進 stats.js 的 CHAR。
import * as ST from './stats.js';
import { ATTR_TIP } from './charui.js';

export const STAT_PTS = 8, STAT_MAX = 5, KEY = 'zc-rt-build';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[<>&"']/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[m]));
// 整理成合法的角色資料：名字最多 10 個字，每項 0～5 的整數，總和超過 8 點就全部歸零
export function normalize(b) {
  const o = { name: String(b?.name ?? '').trim().slice(0, 10), st: {} };
  for (const k of ST.ATTRS) { const v = Math.floor(+b?.st?.[k]); o.st[k] = v >= 0 && v <= STAT_MAX ? v : 0; }
  if (used(o) > STAT_PTS) for (const k of ST.ATTRS) o.st[k] = 0;
  return o;
}
export const used = b => ST.ATTRS.reduce((a, k) => a + (b.st[k] || 0), 0);
function load() { let b = null; try { b = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } b = normalize(b);
  if (!b.name) try { b.name = (localStorage.getItem('zc-rt-name') || '').trim().slice(0, 10); } catch (e) { }   // 舊版存在裝置上的連線名字
  return b; }
export const CB = load();
export function reload() { const b = load(); CB.name = b.name; CB.st = b.st; }   // 帳號換成雲端的角色之後（T-033）重新讀一次
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(CB)); } catch (e) { } };
export const charName = () => CB.name.trim() || '倖存者';
// 加減一點：成功回傳 true
export function bump(k, d) { const v = CB.st[k] + d; if (v < 0 || v > STAT_MAX || (d > 0 && used(CB) >= STAT_PTS)) return false; CB.st[k] = v; return true; }
// 開始遊戲時把配好的點數寫進角色
export function apply() { for (const k of ST.ATTRS) ST.CHAR.attr[k] = CB.st[k]; }
const hpOf = () => Math.round(ST.BASE_HP * (1 + ST.STEP * CB.st.con));

const ruler = (v, R) => { const pc = Math.min(100, Math.max(0, v / R * 100)); return `<span class="rl" style="--r:${R}"><i class="f" style="width:${pc}%"></i><i class="mk" style="left:${pc}%"></i></span>`; };
let tab = 'who', mode = 'pre', hooks = {};
// mode：'pre' 單人（按鈕寫「下一步」，按了開始遊戲）；'lobby' 從房間進來改角色（按鈕寫「完成」）。h.done(mode)、h.back(mode)、h.named(mode)（名字改了）、h.room() 回傳房間那一格要寫的字
export function bindCreate(h) {
  hooks = h; const root = $('gcreate');
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.ctab) { tab = b.dataset.ctab; render(); }
    else if (b.dataset.st) { if (bump(b.dataset.st, +b.dataset.d)) { save(); render(); } }
    else if (b.id === 'cBack') { save(); hooks.back?.(mode); }
    else if (b.id === 'go') { save(); hooks.done?.(mode); } });
  root.addEventListener('input', e => { if (e.target.id === 'cname') { CB.name = e.target.value.slice(0, 10); save(); if (!e.isComposing) hooks.named?.(mode); } });   // 注音還在組字時先不同步，免得別人的名單閃過注音符號
  root.addEventListener('compositionend', e => { if (e.target.id === 'cname') { CB.name = e.target.value.slice(0, 10); save(); hooks.named?.(mode); } });
}
export function openCreate(m) { mode = m; tab = 'who'; render(); }
function render() {
  let body;
  if (tab === 'who') body = `<p class="note">名字</p><input class="inp" id="cname" maxlength="10" placeholder="輸入角色名字" value="${esc(CB.name)}"><p class="note">接下來分配屬性。</p>`;
  else { const R = 10;
    body = `<p class="note">分配 ${STAT_PTS} 點，每項 0～${STAT_MAX}。數字代表多出一般人多少：每 1 點大約快 5%、強 5%；體質 0 的生命是 ${ST.BASE_HP}。升級每級另給 1 點：0～4 每 +1 花 1 點、5～9 花 2 點、10～14 花 3 點，依此類推。</p>`
      + ST.ATTRS.map(k => `<div class="cstat"><b>${ST.ATTR_NAME[k]}</b><span class="rlw">${ruler(CB.st[k], R)}<em>${CB.st[k]}</em></span><div class="pm"><button data-st="${k}" data-d="-1" ${CB.st[k] <= 0 ? 'disabled' : ''}>−</button><button data-st="${k}" data-d="1" ${CB.st[k] >= STAT_MAX || used(CB) >= STAT_PTS ? 'disabled' : ''}>＋</button></div><small>${ATTR_TIP[k]}</small></div>`).join(''); }
  const keep = $('cbody')?.scrollTop || 0;
  $('gcreate').innerHTML = `<div class="sh"><h2>建立倖存者</h2><span class="shard">${esc(mode === 'pre' ? '' : hooks.room?.() || '')}</span><button id="cBack">返回</button></div>`
    + `<div class="ctabs">${[['who', '角色'], ['st', '屬性']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-ctab="${k}">${l}</button>`).join('')}</div>`
    + `<div class="sbody" id="cbody">${body}</div>`
    + `<div class="cfoot"><span>屬性點 剩 <b>${STAT_PTS - used(CB)}</b>／${STAT_PTS}</span><span>生命 <b>${hpOf()}</b></span><button id="go">${mode === 'pre' ? '下一步' : '完成'}</button></div>`;
  $('cbody').scrollTop = keep;
}
