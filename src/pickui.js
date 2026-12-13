// 拾取清單（T-029，主人 2026-12-13 定案）：靠近地上的東西按「撿起」不再直接撿最近的那一個，改成跳出這一頁。
// 左邊是身邊 1.5 公尺內地上的東西，右邊是背包（維持自動排序）。點一下地上的東西＝撿進背包（每樣照原本的撿拾時間跑進度條）；
// 把地上的東西拖到背包裡的某一樣上＝互換（背包那樣放到地上）；把背包的東西拖到右邊邊緣（或左邊清單）＝丟在地上。
// 沒有「全部撿起」；打開時跟背包一樣角色停下、時間不會停。
import { ITEMS, WPN, INV, layout, play } from './gear.js';

export const PICK_R = 1.5;   // 清單列出多遠以內的東西（公尺）
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[<>&"]/g, m => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[m]));
let hooks = {}, sig = '', justDragged = false;
export function bindPick(h) {
  hooks = h; $('pickX').onclick = closePick;
  $('pick').addEventListener('pointerdown', onDown);
  // 點一下（不是拖曳）：地上的東西撿進背包；背包的東西不做事
  $('pick').addEventListener('click', e => { if (justDragged) { justDragged = false; return; } const el = e.target.closest('#pkL [data-g]'); if (!el) return; const g = hooks.list().find(o => o.gid === +el.dataset.g); if (g) hooks.pick(g); renderPick(); });
  $('pick').addEventListener('pointerdown', e => { if (e.target.id === 'pick') closePick(); });
}
export const pickOpen = () => !$('pick').hidden;
export function openPick() { $('pick').hidden = false; sig = ''; renderPick(); hooks.onOpen?.(); play('rummage', .4); }
export function closePick() { endDrag(); if ($('pick').hidden) return; $('pick').hidden = true; hooks.onClose?.(); }
const equipped = id => INV.firearm === id || INV.melee === id;
function badge(id, n, mag) { const w = WPN[id]; return w ? `${mag ?? 0}/${w.cap}` : ITEMS[id].stack > 1 ? '×' + n : ''; }
const ico = id => ITEMS[id].icon ? `<img src="${ITEMS[id].icon}" alt="" draggable="false">` : `<span class="noimg">${esc(ITEMS[id].name)}</span>`;
// 每張畫面叫一次：地上的東西、背包有變才重畫；進度條每張都更新
export function pickTick() {
  if (!pickOpen()) return;
  if (hooks.blocked?.()) return closePick();
  const L = hooks.list(), s = L.map(g => g.gid + ':' + g.n).join(',') + '|' + INV.items.map(i => i.id + ':' + i.n).join(',') + '|' + INV.rows + '|' + (hooks.busy()?.g?.gid ?? '');
  if (s !== sig) renderPick();
  const q = hooks.busy(); for (const b of document.querySelectorAll('#pkL .pr i')) b.style.width = q && q.g && +b.parentNode.parentNode.dataset.g === q.g.gid ? Math.min(100, q.t / q.dur * 100) + '%' : '0';
}
export function renderPick() {
  if (!pickOpen()) return;
  const L = hooks.list(), q = hooks.busy();
  sig = L.map(g => g.gid + ':' + g.n).join(',') + '|' + INV.items.map(i => i.id + ':' + i.n).join(',') + '|' + INV.rows + '|' + (q?.g?.gid ?? '');
  $('pkL').innerHTML = L.length ? L.map(g => `<button class="gi${q?.g === g ? ' on' : ''}" data-g="${g.gid}">${ico(g.id)}<b>${esc(ITEMS[g.id].name)}</b><small>${badge(g.id, g.n, g.mag)}</small><span class="pr"><i></i></span></button>`).join('')
    : '<p class="hint2">身邊沒有東西了。</p>';
  const Y = layout(INV.items), G = $('pkGrid'); let h = '';
  G.style.gridTemplateRows = `repeat(${INV.rows},var(--pc))`;
  if (Y) {
    for (let r = 0; r < INV.rows; r++) for (let c = 0; c < INV.cols; c++) if (!Y.occ[r][c]) h += `<div class="slot empty" style="grid-row:${r + 1};grid-column:${c + 1}"></div>`;
    for (const p of Y.pos) { const b = badge(p.it.id, p.it.n, INV.mags[p.it.id]), eq = equipped(p.it.id);
      h += `<button class="slot${eq ? ' eq' : ''}" data-i="${INV.items.indexOf(p.it)}" style="grid-row:${p.r + 1};grid-column:${p.c + 1}/span ${p.w}">${ico(p.it.id)}${b ? `<i>${b}</i>` : ''}${eq ? '<em>裝備中</em>' : ''}</button>`; }
  }
  G.innerHTML = h;
  $('pkCap').textContent = `${Y ? Y.pos.reduce((a, p) => a + p.w, 0) : INV.cols * INV.rows} / ${INV.cols * INV.rows} 格`;
}
/* ---------- 點與拖曳（手指、滑鼠都用 pointer 事件） ---------- */
let D = null;   // { kind: 'g'|'i', key, x0, y0, ghost, id }
function onDown(e) {
  const el = e.target.closest('#pkL [data-g], #pkGrid [data-i]'); if (!el) return;
  e.preventDefault();
  const kind = el.dataset.g != null ? 'g' : 'i', key = +(el.dataset.g ?? el.dataset.i);
  D = { kind, key, x0: e.clientX, y0: e.clientY, pid: e.pointerId, ghost: null, html: el.querySelector('img, .noimg')?.outerHTML || '' };
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', endDrag);
}
function onMove(e) {
  if (!D || e.pointerId !== D.pid) return;
  // 直拿手機（畫面轉成橫向）時，拖曳的影子跟著轉（PR #32 審查修正）
  if (!D.ghost) { if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 8) return; D.ghost = document.createElement('div'); D.ghost.id = 'pkGhost'; const R = document.getElementById('root'); if (R?.classList.contains('rot') || R?.classList.contains('rotL')) D.ghost.style.transform = `translate(-50%,-50%) rotate(${R.classList.contains('rot') ? 90 : -90}deg)`; D.ghost.innerHTML = D.html; document.body.appendChild(D.ghost); }
  D.ghost.style.left = e.clientX + 'px'; D.ghost.style.top = e.clientY + 'px';
  const t = document.elementFromPoint(e.clientX, e.clientY); $('pkDrop').classList.toggle('on', D.kind === 'i' && !!t?.closest('#pkDrop, #pkL'));
}
function onUp(e) {
  if (!D || e.pointerId !== D.pid) return;
  const d = D, dragged = !!d.ghost; endDrag();
  const items = INV.items, it = d.kind === 'i' ? items[d.key] : null, g = d.kind === 'g' ? hooks.list().find(o => o.gid === d.key) : null;
  if (!dragged) return;   // 點一下交給 click
  justDragged = true; setTimeout(() => { justDragged = false; });
  const t = document.elementFromPoint(e.clientX, e.clientY);
  if (g) {
    const on = t?.closest('#pkGrid [data-i]');
    if (on) { const b = items[+on.dataset.i]; if (b) hooks.swap(g, b); }
    else if (t?.closest('#pkR')) hooks.pick(g);
  } else if (it && t?.closest('#pkDrop, #pkL')) hooks.drop(it);
  renderPick();
}
function endDrag() { if (D?.ghost) D.ghost.remove(); D = null; $('pkDrop')?.classList.remove('on'); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', endDrag); }
