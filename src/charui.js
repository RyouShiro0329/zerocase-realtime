// 角色頁（T-023）：右上角「角色」鈕打開；看等級、經驗、五項屬性，隨時可以用升級拿到的點數加屬性（主人 2026-12-13 選）
// 之後上方整排會照文字版排成分頁按鈕（最右邊設定，接著背包、角色……），到時候這一頁搬進去
import * as ST from './stats.js';
import * as XV from './xp.js';

const $ = id => document.getElementById(id);
// 每項屬性一句話說明（DESIGN「各屬性效果」）
export const ATTR_TIP = {
  str: '近戰傷害與揮速、槍的後座力、背包排數（每 2 點多 1 排）',
  agi: '換彈、換武器、拉栓，輕型近戰出手速度，被抓住時掙脫',
  con: '最大生命',
  per: '瞄準線合起來的速度、紅色箭頭的範圍',
  int: '搜索、醫療用品、排除卡彈、保養與改裝',
};
let hooks = {};
export function bindChar(h) { hooks = h; }
export const charOpen = () => !$('chr').hidden;
export function renderChar() {
  if (!$('chr') || $('chr').hidden) return;
  const L = XV.level(), xp = XV.XP.xp, a = XV.need(L), b = XV.need(L + 1), pts = XV.points();
  const rows = ST.ATTRS.map(k => {
    const v = ST.CHAR.attr[k] || 0, c = XV.cost(v);
    return `<div class="cr"><b>${ST.ATTR_NAME[k]}</b><i>${v}</i><button data-up="${k}"${pts < c ? ' disabled' : ''}>＋（${c} 點）</button><small>${ATTR_TIP[k]}</small></div>`;
  }).join('');
  $('chrB').innerHTML = `<div class="cl">等級 <b>${L}</b>　經驗 ${Math.floor(xp)} / ${b}　可分配 <b class="${pts ? 'on' : ''}">${pts}</b> 點</div>`
    + `<div class="bar xp"><b style="width:${Math.min(100, (xp - a) / (b - a) * 100)}%"></b></div>`
    + rows
    + `<div class="hint2">殺敵、搜索、急救隊友、排除卡彈、保養都有經驗；連線時同一層的人平分。屬性 0～4 每加 1 點花 1 點，5～9 花 2 點，依此類推。</div>`;
  $('chrB').querySelectorAll('[data-up]').forEach(btn => { btn.onclick = () => { if (XV.raise(btn.dataset.up)) { hooks.raised?.(btn.dataset.up); renderChar(); } }; });
}
export function openChar() { $('chr').hidden = false; renderChar(); hooks.onOpen?.(); }
export function closeChar() { if ($('chr').hidden) return; $('chr').hidden = true; hooks.onClose?.(); }
