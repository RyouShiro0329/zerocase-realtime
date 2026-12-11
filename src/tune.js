// 試玩版專用（T-017 瞄準手感）：調整面板＋靶場統計。只有地圖標了 tune 才會啟用（tools/tune/range.cjs 產生的靶場），正式版不會出現。
// 手感定案後整個檔案拿掉，只把數值寫回 src/gear.js。
const DEG = 180 / Math.PI, KEY = 'zc-tune-v2';
const NAMES = { win_model70: '狙擊槍', pistol: '手槍', mp5: 'MP5', fal: 'FAL', sw_model500: '左輪', remington870: '霰彈槍' };
const FIELDS = [   // [標題, 最小, 最大, 一格, 讀, 寫]
  ['腰射半角', 1, 20, .5, w => w.spread[0] * DEG, (w, v) => { w.spread[0] = v / DEG; }, '°'],
  ['合完半角', .1, 6, .1, w => w.spread[1] * DEG, (w, v) => { w.spread[1] = v / DEG; }, '°'],
  ['合起時間', .1, 3, .05, w => w.aimTime, (w, v) => { w.aimTime = v; }, '秒'],
  ['移動加粗', 0, 25, .5, (w, A) => A.move * DEG, (w, v, A) => { A.move = v / DEG; }, '°'],   // 所有槍共用
];
const CSS = `
#tuneBtn{position:absolute;left:10px;top:96px;z-index:8;font:13px/1 inherit;padding:7px 14px;border:1px solid #c9a86a;border-radius:6px;background:rgba(20,16,12,.85);color:#f0e2c0;transform:scale(var(--k));transform-origin:0 0}
#tune{position:absolute;left:50%;top:0;transform:translateX(-50%) scale(var(--k));transform-origin:50% 0;z-index:8;width:min(620px,calc(100% / var(--k)));max-height:calc(100% / var(--k));overflow-y:auto;box-sizing:border-box;padding:5px 8px 7px;background:rgba(14,12,10,.9);border:1px solid #c9a86a;border-top:0;border-radius:0 0 8px 8px;color:#f0e2c0;font-size:12px;line-height:1.25;touch-action:pan-y}
#tune[hidden],#tuneBtn[hidden],#tune .tnp[hidden]{display:none}
#tune table{width:100%;border-collapse:collapse}#tune th,#tune td{padding:3px 4px;text-align:center;border-bottom:1px solid rgba(201,168,106,.25);white-space:nowrap}
#tune th{font-weight:normal;color:#b9a888}#tune td:first-child,#tune th:first-child{text-align:left}
#tune tr.sel td{background:rgba(201,168,106,.22)}#tune tbody tr{cursor:pointer}
#tune .tnr{display:flex;align-items:center;gap:6px;margin-top:4px}#tune .tnr label{width:64px;flex:none}#tune .tnr output{width:56px;flex:none;text-align:right}
#tune input[type=range]{flex:1;min-width:0;height:26px}
#tune button{font:12px/1 inherit;padding:8px 9px;border:1px solid #8a7650;border-radius:5px;background:#2a2218;color:#f0e2c0}
#tune button.on{background:#6a5226}#tune .tns{width:34px;padding:8px 0;flex:none}
#tune .tnh{display:flex;gap:5px;align-items:center;margin-bottom:5px;position:sticky;top:0;background:rgba(14,12,10,.97);padding:3px 0;z-index:1}#tune .tnh span{flex:1}
#tune .tnb{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px;align-items:center}#tune .tni{margin-top:4px;color:#b9a888}
#tuneX{position:absolute;left:0;top:0;width:0;height:0;z-index:2;pointer-events:none}#tuneX[hidden]{display:none}
#tuneX i{position:absolute;background:var(--c,#fff);box-shadow:0 0 0 1px rgba(0,0,0,.65)}#tuneX i.d{left:-1.5px;top:-1.5px;width:3px;height:3px;border-radius:50%}
#tuneO,#tuneH{position:absolute;left:0;top:0;width:0;height:0;z-index:2;pointer-events:none}#tuneO[hidden],#tuneH[hidden]{display:none}
#tuneO i{position:absolute;border:1.5px solid rgba(255,255,255,.9);border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.45),inset 0 0 0 1px rgba(0,0,0,.45)}
#tuneH i{position:absolute;background:#ffd23a;box-shadow:0 0 0 1px rgba(0,0,0,.6)}#tuneH i.o{left:-9px;top:-9px;width:18px;height:18px;border:2px solid #ffd23a;border-radius:50%;background:none;box-sizing:border-box}`;
const TABS = [['stat', '統計'], ['num', '數值'], ['look', '準心'], ['etc', '其他']];
const STYLES = [['fan', '原本的扇形'], ['A', 'A 兩條細線'], ['B', 'B 細線加橫線'], ['C', 'C 目標括號'], ['D', 'D 淡扇形'], ['E', 'E 短白線'], ['F', 'F 十字準心'], ['G', 'G 扇形白線縮圈']];

export function initTune(G) {
  const { WPN, AIM, INV, P, aim, equip, T3: THREE, scene, cam, canvas } = G, AIM0 = { ...AIM }, DRAFT = {}, ids = Object.keys(WPN);
  for (const id of ids) DRAFT[id] = { s: [...WPN[id].spread], t: WPN[id].aimTime };
  const T = { old: false, fullOnly: false, stats: {}, sel: INV.firearm || ids[0], open: false, tab: 'stat', style: 'G', laser: true, ring: true };
  const blank = () => ({ 5: [0, 0], 10: [0, 0], 20: [0, 0], x: [0, 0] });
  const reset = () => { for (const id of ids) T.stats[id] = blank(); };
  reset();
  try { const sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) { for (const id of ids) if (sv.w?.[id]) { WPN[id].spread = sv.w[id].s; WPN[id].aimTime = sv.w[id].t; } if (sv.aim) { if (typeof sv.aim.move === 'number') AIM.move = sv.aim.move; AIM.hold = sv.aim.hold !== false; } T.old = !!sv.old; T.fullOnly = !!sv.fullOnly; if (STYLES.some(x => x[0] === sv.style)) T.style = sv.style; T.laser = sv.laser !== false; T.ring = sv.ring !== false; } } catch (e) { /* 存不了就不存 */ }
  const save = () => { try { const w = {}; for (const id of ids) w[id] = { s: WPN[id].spread, t: WPN[id].aimTime }; localStorage.setItem(KEY, JSON.stringify({ w, aim: { move: AIM.move, hold: AIM.hold }, old: T.old, fullOnly: T.fullOnly, style: T.style, laser: T.laser, ring: T.ring })); } catch (e) { /* 同上 */ } };

  const root = document.getElementById('root'), st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'tuneBtn'; btn.textContent = '調整瞄準'; root.appendChild(btn);
  const box = document.createElement('div'); box.id = 'tune'; box.hidden = true; root.appendChild(box);
  // 分頁：每一頁都要在手機橫向不用捲動就看得完（直拿手機時畫面是轉過來的，面板捲不動）
  box.innerHTML = `<div class="tnh">${TABS.map(x => `<button data-tab="${x[0]}">${x[1]}</button>`).join('')}<span></span><button id="tuneClose">收起來</button></div>
<div class="tnp" data-p="stat"><table><thead><tr><th>槍</th><th>腰射</th><th>合完</th><th>合起</th><th>5 公尺靶</th><th>10 公尺靶</th><th>20 公尺靶</th><th>沒鎖定</th></tr></thead><tbody></tbody></table>
<div class="tni" id="tuneInfo"></div><div class="tni" id="tuneSum"></div>
<div class="tni">格子是「中／開（命中率）」，算在開槍當下鎖定的那個靶；一格＝一公尺。霰彈槍一發有一顆打中就算中。點一列可以換槍。</div></div>
<div class="tnp" data-p="num"><div class="tnb" id="tuneGuns">${ids.map(id => `<button data-gun="${id}">${NAMES[id] || id}</button>`).join('')}</div>
${FIELDS.map((f, i) => `<div class="tnr"><label>${f[0]}</label><button class="tns" data-f="${i}" data-d="-1">－</button><input type="range" data-f="${i}" min="${f[1]}" max="${f[2]}" step="${f[3]}"><button class="tns" data-f="${i}" data-d="1">＋</button><output data-f="${i}"></output></div>`).join('')}
<div class="tni">前三項是選到的那把槍；「移動加粗」所有槍共用。</div></div>
<div class="tnp" data-p="look"><div class="tnb" id="tuneSty">${STYLES.map(x => `<button data-s="${x[0]}">${x[1]}</button>`).join('')}</div>
<div class="tnb"><button id="tuneLaser"></button><button id="tuneRing"></button></div><div class="tni">選好按「收起來」再瞄準看看。G：地上紅色扇形加兩條短白線，目標身上的圈慢慢縮，合完變成黃色準心，那一槍打中就是爆頭。</div></div>
<div class="tnp" data-p="etc"><div class="tnb"><button id="tuneDist"></button><button id="tuneHold"></button><button id="tuneFull"></button></div>
<div class="tnb"><button id="tuneZero">統計歸零</button><button id="tuneDraft">這把與移動還原草案</button></div></div>
<div class="tnb"><span style="flex:1"></span><button data-close="1">收起來</button></div>`;
  const tb = box.querySelector('tbody'), info = box.querySelector('#tuneInfo');
  const cell = ([h, n]) => n ? `${h}／${n}（${Math.round(h / n * 100)}%）` : '—';
  const fmt = (i, v) => (i === 2 ? v.toFixed(2) : v.toFixed(1)) + FIELDS[i][6];
  const lab = (id, on, a, b) => { const el = box.querySelector(id); el.textContent = on ? a : b; el.classList.toggle('on', on); };
  function render() {
    for (const b of box.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === T.tab);
    for (const pg of box.querySelectorAll('.tnp')) pg.hidden = pg.dataset.p !== T.tab;
    tb.innerHTML = ids.map(id => { const w = WPN[id], s = T.stats[id]; return `<tr data-id="${id}" class="${id === T.sel ? 'sel' : ''}"><td>${NAMES[id] || id}</td><td>${fmt(0, FIELDS[0][4](w))}</td><td>${fmt(1, FIELDS[1][4](w))}</td><td>${fmt(2, w.aimTime)}</td><td>${cell(s[5])}</td><td>${cell(s[10])}</td><td>${cell(s[20])}</td><td>${cell(s.x)}</td></tr>`; }).join('');
    box.querySelector('#tuneSum').textContent = `移動加粗 ${(AIM.move * DEG).toFixed(1)}°；移動時合不起來：${AIM.hold ? '開' : '關'}；子彈分布：${T.old ? '舊' : '平均'}；準心：${STYLES.find(x => x[0] === T.style)[1]}${T.fullOnly ? '；只算合完才開的槍' : ''}`;
    const w = WPN[T.sel];
    for (const b of box.querySelectorAll('[data-gun]')) b.classList.toggle('on', b.dataset.gun === T.sel);
    FIELDS.forEach((f, i) => { const v = f[4](w, AIM); box.querySelector(`input[data-f="${i}"]`).value = v; box.querySelector(`output[data-f="${i}"]`).textContent = fmt(i, v); });
    for (const b of box.querySelectorAll('#tuneSty button[data-s]')) b.classList.toggle('on', b.dataset.s === T.style);
    lab('#tuneLaser', T.laser, '雷射線：開', '雷射線：關'); lab('#tuneRing', T.ring, '目標紅圈：開', '目標紅圈：關');
    lab('#tuneDist', !T.old, '子彈分布：平均', '子彈分布：舊（多半在中間）'); lab('#tuneHold', AIM.hold, '移動時合不起來：開', '移動時合不起來：關'); lab('#tuneFull', T.fullOnly, '只算合完才開的槍：開', '只算合完才開的槍：關');
  }
  const setField = (i, v) => { const f = FIELDS[i]; v = Math.min(f[2], Math.max(f[1], Math.round(v / f[3]) * f[3])); f[5](WPN[T.sel], v, AIM); save(); render(); };
  const show = on => { T.open = on; box.hidden = !on; btn.hidden = on; if (on) render(); };
  const pick = id => { T.sel = id; equip(id); G.setGunLook(); render(); };
  // 面板上的觸控、滑鼠不要傳到遊戲（不然會動到搖桿、開槍）
  for (const el of [box, btn]) for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'contextmenu']) el.addEventListener(ev, e => e.stopPropagation());
  btn.addEventListener('click', () => show(true));
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), tr = e.target.closest('tbody tr');
    if (tr) return pick(tr.dataset.id);
    if (!b) return;
    if (b.dataset.tab) { T.tab = b.dataset.tab; render(); }
    else if (b.dataset.gun) pick(b.dataset.gun);
    else if (b.dataset.d) { const i = +b.dataset.f; setField(i, FIELDS[i][4](WPN[T.sel], AIM) + b.dataset.d * FIELDS[i][3]); }
    else if (b.dataset.s) { T.style = b.dataset.s; save(); render(); }
    else if (b.id === 'tuneLaser') { T.laser = !T.laser; save(); render(); }
    else if (b.id === 'tuneRing') { T.ring = !T.ring; save(); render(); }
    else if (b.id === 'tuneDist') { T.old = !T.old; save(); render(); }
    else if (b.id === 'tuneHold') { AIM.hold = !AIM.hold; save(); render(); }
    else if (b.id === 'tuneFull') { T.fullOnly = !T.fullOnly; save(); render(); }
    else if (b.id === 'tuneZero') { reset(); render(); }
    else if (b.id === 'tuneDraft') { const d = DRAFT[T.sel]; WPN[T.sel].spread = [...d.s]; WPN[T.sel].aimTime = d.t; AIM.move = AIM0.move; AIM.hold = AIM0.hold; save(); render(); }
    else if (b.id === 'tuneClose' || b.dataset.close) show(false);
  });
  box.addEventListener('input', e => { if (e.target.dataset.f) setField(+e.target.dataset.f, +e.target.value); });

  // ---- 準心樣式（試玩比較用）----
  // 地上的線：一條線＝一片細長的四邊形（手機上 1 像素的線太細看不清楚）
  const NQ = 12, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Array(NQ * 18).fill(0), 3));
  const lm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const lines = new THREE.Mesh(lg, lm); lines.frustumCulled = false; lines.renderOrder = 5; lines.visible = false; scene.add(lines);
  let nq = 0; const lp = lg.attributes.position;
  const seg = (x1, z1, x2, z2, w, y = .06) => { if (nq >= NQ) return; const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2, i = nq++ * 6;
    lp.setXYZ(i, x1 + nx, y, z1 + nz); lp.setXYZ(i + 1, x1 - nx, y, z1 - nz); lp.setXYZ(i + 2, x2 + nx, y, z2 + nz); lp.setXYZ(i + 3, x2 + nx, y, z2 + nz); lp.setXYZ(i + 4, x1 - nx, y, z1 - nz); lp.setXYZ(i + 5, x2 - nx, y, z2 - nz); };
  // 十字準心：畫在畫面上（不是地上），四段線中間的空隙＝瞄準線在那個距離的寬度
  const cross = document.createElement('div'); cross.id = 'tuneX'; cross.hidden = true; cross.innerHTML = '<i></i><i></i><i></i><i></i><i class="d"></i>'; root.appendChild(cross);
  const ticks = [...cross.children], v3 = new THREE.Vector3();
  // G：目標身上一個圈慢慢縮（照主人給的參考影片），合完換成黃色準心＝這一槍打中會爆頭
  const circ = document.createElement('div'); circ.id = 'tuneO'; circ.hidden = true; circ.innerHTML = '<i></i>'; root.appendChild(circ);
  const hs = document.createElement('div'); hs.id = 'tuneH'; hs.hidden = true; hs.innerHTML = '<i class="o"></i><i style="left:-15px;top:-1px;width:9px;height:2px"></i><i style="left:6px;top:-1px;width:9px;height:2px"></i><i style="left:-1px;top:-15px;width:2px;height:9px"></i><i style="left:-1px;top:6px;width:2px;height:9px"></i>'; root.appendChild(hs);
  const at = (el, x, y, z) => { v3.set(x, y, z).project(cam); el.hidden = false; el.style.transform = `translate(${((v3.x + 1) / 2 * canvas.clientWidth).toFixed(1)}px,${((1 - v3.y) / 2 * canvas.clientHeight).toFixed(1)}px)`; };
  T.hideAim = () => { lines.visible = false; cross.hidden = true; circ.hidden = true; hs.hidden = true; };
  // o：a＝瞄準方向、s＝瞄準線半角、far＝這個方向打到東西的距離、t＝鎖定的目標、k＝合起的比例。回傳原本的扇形、雷射、紅圈要不要畫
  T.drawAim = o => {
    const st = T.style, out = { fan: st === 'fan' || st === 'D' || st === 'G', fanOp: st === 'D' ? .07 : .22, laser: T.laser, ring: T.ring && st !== 'G' };
    if (st === 'fan') return out;
    const { a, s, t, k } = o, L = Math.max(1, o.far), D = t ? Math.hypot(t.x - P.x, t.z - P.z) : Math.min(L, 8), full = k >= 1;
    const pt = (ang, d) => [P.x + Math.cos(ang) * d, P.z + Math.sin(ang) * d], two = (len, w, y, from = .5) => { for (const g of [-s, s]) { const [x1, z1] = pt(a + g, from), [x2, z2] = pt(a + g, len); seg(x1, z1, x2, z2, w, y); } };
    const white = () => { lm.color.setHex(0xffffff); lm.opacity = full ? 1 : .8; two(Math.min(Math.max(L, 1.6), 3.4), .04, .72, 1.2); };   // 主人指定：雷射線的高度、離角色一段距離、兩條短短的白色邊線，慢慢合起來
    nq = 0;
    if (st === 'A' || st === 'B') { lm.color.setHex(full ? 0xff2010 : 0xffa040); lm.opacity = .9; two(L, .045); if (st === 'B') { const [x1, z1] = pt(a - s, D), [x2, z2] = pt(a + s, D); seg(x1, z1, x2, z2, .045); } }
    else if (st === 'D') { lm.color.setHex(full ? 0xff2010 : 0xffa040); lm.opacity = .55; two(Math.min(L, 9), .03); }
    else if (st === 'E' || st === 'G') white();
    else if (st === 'C') { lm.color.setHex(full ? 0xff2010 : 0xffa040); lm.opacity = .95;
      for (const g of [-1, 1]) { const [x1, z1] = pt(a + g * s, D - .35), [x2, z2] = pt(a + g * s, D + .35), ix = -Math.cos(a + g * Math.PI / 2) * .16, iz = -Math.sin(a + g * Math.PI / 2) * .16; seg(x1, z1, x2, z2, .05); seg(x1, z1, x1 + ix, z1 + iz, .05); seg(x2, z2, x2 + ix, z2 + iz, .05); } }
    lines.visible = nq > 0; if (nq) { lg.setDrawRange(0, nq * 6); lp.needsUpdate = true; }
    if (st === 'G' && t) {
      const px = canvas.clientWidth / (cam.right - cam.left) * cam.zoom;   // 一公尺在畫面上幾個像素
      if (full && o.pel === 1) at(hs, t.x, .8, t.z);   // 合完：準心出現在頭上
      else { at(circ, t.x, .5, t.z); const d = Math.max(16, (2.6 - 1.7 * k) * px), c = circ.firstChild; c.style.width = c.style.height = d + 'px'; c.style.left = c.style.top = -d / 2 + 'px'; }
    }
    if (st === 'F') {
      const [cx, cz] = t ? [t.x, t.z] : pt(a, D); v3.set(cx, .45, cz).project(cam);
      const W = canvas.clientWidth, H = canvas.clientHeight, gap = Math.max(3, D * Math.tan(s) * W / (cam.right - cam.left) * cam.zoom), len = 9, th = 2;
      cross.hidden = false; cross.style.transform = `translate(${((v3.x + 1) / 2 * W).toFixed(1)}px,${((1 - v3.y) / 2 * H).toFixed(1)}px)`; cross.style.setProperty('--c', full ? '#ff3a28' : '#fff');
      const put = (el, x, y, w, h) => { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px'; };
      put(ticks[0], -gap - len, -th / 2, len, th); put(ticks[1], gap, -th / 2, len, th); put(ticks[2], -th / 2, -gap - len, th, len); put(ticks[3], -th / 2, gap, th, len);
    }
    return out;
  };
  // 每開一槍記一筆：id＝哪把槍、tgt＝開槍當下鎖定的目標、hits＝這一槍打到的目標、k＝瞄準線合起的比例（1＝合完）
  T.shot = (id, tgt, hits, k) => {
    if (T.fullOnly && k < 1) return; const s = T.stats[id]; if (!s) return;
    const c = tgt && tgt.dummy && s[tgt.dummy] ? s[tgt.dummy] : s.x; c[1]++; if (tgt && tgt.dummy ? hits.has(tgt) : [...hits.keys()].some(u => u.dummy)) c[0]++;
    if (T.open) render();
  };
  // 每張畫面：面板開著時顯示目前鎖定的靶、距離、瞄準線半角；換了槍就跟著選
  T.frame = spread => {
    if (!T.open) return;
    if (INV.hand === 'gun' && INV.firearm && INV.firearm !== T.sel) { T.sel = INV.firearm; render(); }
    const t = aim.on && aim.tgt, d = t ? Math.hypot(t.x - P.x, t.z - P.z) : 0;
    info.textContent = aim.on ? `瞄準中：${t ? `鎖定${t.name}，距離 ${d.toFixed(1)} 公尺；` : '沒鎖定；'}瞄準線半角 ${(spread * DEG).toFixed(1)}°` : '沒在瞄準。';
  };
  if (INV.firearm) T.sel = INV.firearm;
  return T;
}
