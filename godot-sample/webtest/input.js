// 雙搖桿（觸控）＋鍵盤滑鼠。左半邊移動，右半邊瞄準（推出去就開槍）。
// 鏡頭是斜 45 度俯視：螢幕的右＝世界的 (+x, -z)，螢幕的上＝世界的 (-x, -z)。
const S = Math.SQRT1_2;
export function bindInput(pad, canvas) {
  const st = { l: null, r: null, keys: new Set(), mouse: null, fire: false }, R = 56;
  const knob = (side) => { const b = document.createElement('div'); b.className = 'stick ' + side; b.innerHTML = '<i></i>'; b.hidden = true; pad.appendChild(b); return b; };
  const kl = knob('l'), kr = knob('r');
  const show = (k, t) => { k.hidden = !t; if (!t) return; k.style.left = t.ox + 'px'; k.style.top = t.oy + 'px'; const d = Math.hypot(t.dx, t.dy), q = d > R ? R / d : 1; k.firstChild.style.transform = `translate(${t.dx * q}px,${t.dy * q}px)`; };
  pad.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; const side = e.clientX < innerWidth / 2 ? 'l' : 'r'; if (st[side]) return; st[side] = { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 }; pad.setPointerCapture(e.pointerId); show(side === 'l' ? kl : kr, st[side]); e.preventDefault(); });
  pad.addEventListener('pointermove', e => { for (const side of ['l', 'r']) { const t = st[side]; if (t && t.id === e.pointerId) { t.dx = e.clientX - t.ox; t.dy = e.clientY - t.oy; show(side === 'l' ? kl : kr, t); } } });
  const up = e => { for (const side of ['l', 'r']) if (st[side] && st[side].id === e.pointerId) { st[side] = null; show(side === 'l' ? kl : kr, null); } };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  addEventListener('keydown', e => st.keys.add(e.code)); addEventListener('keyup', e => st.keys.delete(e.code)); addEventListener('blur', () => st.keys.clear());
  pad.addEventListener('mousemove', e => { st.mouse = [e.clientX, e.clientY]; }); pad.addEventListener('mousedown', e => { if (e.button === 0) st.fire = true; }); addEventListener('mouseup', () => st.fire = false);
  const toWorld = (sx, sy) => [(sx + sy) * S, (sy - sx) * S];   // 螢幕向量（右、下為正）→ 世界 (x, z)
  return { apply(p) {
    let sx = 0, sy = 0; const K = st.keys;
    if (K.has('KeyW') || K.has('ArrowUp')) sy -= 1; if (K.has('KeyS') || K.has('ArrowDown')) sy += 1; if (K.has('KeyA') || K.has('ArrowLeft')) sx -= 1; if (K.has('KeyD') || K.has('ArrowRight')) sx += 1;
    if (st.l) { sx = st.l.dx / R; sy = st.l.dy / R; }
    const m = Math.hypot(sx, sy), k = m > 1 ? 1 / m : 1, mv = m > .15 ? toWorld(sx * k, sy * k) : [0, 0]; p.mx = mv[0]; p.mz = mv[1];
    p.aim = false;
    if (st.r) { const d = Math.hypot(st.r.dx, st.r.dy); if (d > R * .3) { const a = toWorld(st.r.dx / d, st.r.dy / d); p.fx = a[0]; p.fz = a[1]; p.aim = true; } }
    else if (st.mouse && (st.fire || K.has('Space'))) { const dx = st.mouse[0] - innerWidth / 2, dy = st.mouse[1] - innerHeight / 2, d = Math.hypot(dx, dy * 1.6) || 1; const a = toWorld(dx / d, dy * 1.6 / d), q = Math.hypot(a[0], a[1]) || 1; p.fx = a[0] / q; p.fz = a[1] / q; p.aim = true; }
  } };
}
