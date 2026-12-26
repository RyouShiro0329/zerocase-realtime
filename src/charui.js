// 角色頁（T-023）：上方列「角色」鈕打開；看等級、經驗、五項屬性，隨時可以用升級拿到的點數加屬性（主人 2026-12-13 選）
import * as ST from './stats.js';
import * as XV from './xp.js';

const $ = id => document.getElementById(id);
// 每項屬性一句話說明（DESIGN「各屬性效果」）
export const ATTR_TIP = {
  str: '近戰傷害與揮速、槍的後座力、背包排數（每 2 點多 1 排）',
  agi: '換彈、換武器、拉栓，輕型近戰與長柄的出手速度，被抓住時掙脫',
  con: '最大生命',
  per: '瞄準線合起來的速度、紅色箭頭的範圍',
  int: '搜索、醫療用品、排除卡彈、保養與改裝',
};
let hooks = {};
export function bindChar(h) { hooks = h; }
export const charOpen = () => !$('chr').hidden;
// 照文字版的角色欄（主人 2026-12-13）：頭像與名字、生命／體力／經驗條、等級與可分配點數、
// 五項屬性一列一條刻度尺（金色＝目前點數、紅色三角＝位置），有點數時右邊出現「＋」（花 2 點以上寫「＋2」）
const esc = s => String(s).replace(/[<>&"]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m]));
const rulerR = vals => Math.max(10, Math.ceil((Math.max(0, ...vals) + 1) / 5) * 5);
const ruler = (v, R) => { const pc = Math.min(100, Math.max(0, v / R * 100)); return `<span class="rl" style="--r:${R}"><i class="f" style="width:${pc}%"></i><i class="mk" style="left:${pc}%"></i></span>`; };
const vbar = (cls, lab, word, pc) => `<div class="stb ${cls}"><span><span>${lab}</span><b>${word}</b></span><span class="vb"><i style="width:${Math.max(0, Math.min(100, pc))}%"></i></span></div>`;
export function renderChar() {
  if (!$('chr') || $('chr').hidden) return;
  const L = XV.level(), xp = XV.XP.xp, a = XV.need(L), b = XV.need(L + 1), pts = XV.points(), v = hooks.vit?.() || { hp: 0, mhp: 1, st: 0, fat: 0, fatName: '' };
  const R = rulerR(ST.ATTRS.map(k => ST.CHAR.attr[k] || 0));
  const rows = ST.ATTRS.map(k => {
    const n = ST.CHAR.attr[k] || 0, c = XV.cost(n);
    return `<div class="attr"><span>${ST.ATTR_NAME[k]}</span>${ruler(n, R)}<span class="av">${n}</span><button data-up="${k}" class="${pts ? '' : 'nopt'}"${pts < c ? ' disabled' : ''}>＋${c > 1 ? c : ''}</button></div>`;
  }).join('');
  $('chrB').innerHTML = `<div class="sheet"><div class="hd">${hooks.face?.() ? `<img src="${hooks.face()}" alt="">` : ''}<div><b>${esc(hooks.name?.() || '你')}</b><div class="ab">等級 ${L}</div></div></div>`
    + `<div class="vit">${vbar('hp', '生命', `${Math.round(v.hp)}／${v.mhp}`, v.hp / v.mhp * 100)}${vbar('st', '體力', `${Math.round(v.st)}%`, v.st)}${vbar('xp', '經驗', `${Math.floor(xp)}／${b}`, (xp - a) / (b - a) * 100)}${vbar('fat', '疲勞', `${Math.floor(v.fat || 0)}%${v.fatName ? '・' + v.fatName : ''}`, v.fat || 0)}${v.thiName ? vbar('thi', '口渴', `${Math.floor(v.thi)}・${v.thiName}`, v.thi) + vbar('hun', '飢餓', `${Math.floor(v.hun)}・${v.hunName}`, v.hun) : ''}</div>`
    + `<div class="kv"><span>等級</span><b class="cl">${L}${pts ? `　<b class="on">可分配 ${pts} 點</b>` : ''}</b><span>經驗</span><b>${Math.floor(xp)}／${b}（升到 ${L + 1} 級）</b></div>`
    + `<div class="attrs">${rows}</div>`
    + (pts ? '<p class="note">每 +1：0～4 花 1 點、5～9 花 2 點、10～14 花 3 點，依此類推。</p>' : '')
    + `<p class="note">${ST.ATTRS.map(k => `<b>${ST.ATTR_NAME[k]}</b>　${ATTR_TIP[k]}`).join('<br>')}</p>`
    + '<p class="note">殺敵、搜索、急救隊友、排除卡彈、保養都有經驗；連線時同一層的人平分。</p></div>';
  $('chrB').querySelectorAll('[data-up]').forEach(btn => { btn.onclick = () => { if (XV.raise(btn.dataset.up)) { hooks.raised?.(btn.dataset.up); renderChar(); } }; });
}
export function openChar() { $('chr').hidden = false; renderChar(); hooks.onOpen?.(); }
export function closeChar() { if ($('chr').hidden) return; $('chr').hidden = true; hooks.onClose?.(); }
