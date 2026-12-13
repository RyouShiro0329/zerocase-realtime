// 裝備頁（T-028，主人 2026-12-13）：照文字版，上方「裝備」打開獨立的一頁，不是第二個背包。
// 只放槍、近戰兩欄，兩格一樣大（主人 2026-12-13）；點另一欄就換成手上拿那一把，「收起」收回背包（內容由 gear.js 的 renderEquip 畫）。
// 改裝照舊在背包點槍按「改裝」。
// 上面「背包」「關閉」：跟文字版一樣，背包和裝備兩頁互相切換。跟背包一樣打開時角色停下（時間照樣走）。
import { renderEquip, openBag } from './gear.js';

const $ = id => document.getElementById(id);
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
export function renderEquipPage() { if (equipOpen()) renderEquip(); }
