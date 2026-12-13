// 裝備頁（T-028，主人 2026-12-13）：照文字版，上方「裝備」打開獨立的一頁，不是第二個背包。
// 左邊：槍、近戰兩格，一樣大（主人 2026-12-13）；點另一格就換成手上拿那一把，「收起」收回背包（內容由 gear.js 的 renderEquip 畫）。
// 右邊：這把槍的改裝欄位（裝了什麼、哪一欄空著），按「改裝」直接到背包的改裝頁。
// 上面「背包」「關閉」：跟文字版一樣，背包和裝備兩頁互相切換。跟背包一樣打開時角色停下（時間照樣走）。
import { INV, ITEMS, SLOT, SLOTS, modsOf, renderEquip, openBag, openMod } from './gear.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[<>&"]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m]));
let hooks = {};
export function bindEquip(h) {
  hooks = h;
  $('equX').onclick = () => closeEquip();
  $('equBag').onclick = () => { closeEquip(); openBag(); };
  $('equ').addEventListener('pointerdown', e => { if (e.target.id === 'equ') closeEquip(); });
}
export const equipOpen = () => !$('equ').hidden;
export function openEquip() { $('equ').hidden = false; renderEquipPage(); hooks.onOpen?.(); }
export function closeEquip() { if (!equipOpen()) return; $('equ').hidden = true; hooks.onClose?.(); }
export function renderEquipPage() {
  if (!equipOpen()) return;
  renderEquip();
  const gun = INV.firearm, M = $('eqm');
  if (!gun) { M.innerHTML = '<div class="cat">槍的改裝</div><p>沒有裝備槍。在背包點一把槍，按「裝備」。</p>'; return; }
  const m = modsOf(gun), sl = SLOTS[gun] || [];
  M.innerHTML = `<div class="cat">槍的改裝（${esc(ITEMS[gun].name)}）</div>`
    + (sl.length ? sl.map(k => `<div class="mr"><span>${SLOT[k]}</span>${m[k] ? `<b>${esc(ITEMS[m[k]]?.name || m[k])}</b>` : '<b class="no">空著</b>'}</div>`).join('') : '<p>這把槍沒有可以改裝的地方。</p>')
    + (sl.length ? '<button class="mod" data-mod>改裝</button>' : '');
  const b = M.querySelector('[data-mod]'); if (b) b.onclick = () => { closeEquip(); openMod(gun); };
}
