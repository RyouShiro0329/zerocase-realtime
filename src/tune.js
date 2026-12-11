// 試玩版專用（T-017 瞄準手感）：調整面板＋靶場統計。只有地圖標了 tune 才會啟用（tools/tune/range.cjs 產生的靶場），正式版不會出現。
// 手感定案後整個檔案拿掉，只把數值寫回 src/gear.js。
const DEG = 180 / Math.PI, KEY = 'zc-tune-v1';
const NAMES = { win_model70: '狙擊槍', pistol: '手槍', mp5: 'MP5', fal: 'FAL', sw_model500: '左輪', remington870: '霰彈槍' };
const FIELDS = [   // [標題, 最小, 最大, 一格, 讀, 寫]
  ['腰射半角', 1, 20, .5, w => w.spread[0] * DEG, (w, v) => { w.spread[0] = v / DEG; }, '°'],
  ['合完半角', .1, 6, .1, w => w.spread[1] * DEG, (w, v) => { w.spread[1] = v / DEG; }, '°'],
  ['合起時間', .1, 3, .05, w => w.aimTime, (w, v) => { w.aimTime = v; }, '秒'],
];
const CSS = `
#tuneBtn{position:absolute;left:10px;top:96px;z-index:8;font:13px/1 inherit;padding:7px 14px;border:1px solid #c9a86a;border-radius:6px;background:rgba(20,16,12,.85);color:#f0e2c0}
#tune{position:absolute;left:50%;top:0;transform:translateX(-50%);z-index:8;width:min(640px,100%);max-height:100%;overflow-y:auto;box-sizing:border-box;padding:6px 8px;background:rgba(14,12,10,.93);border:1px solid #c9a86a;border-top:0;border-radius:0 0 8px 8px;color:#f0e2c0;font-size:12px;line-height:1.25;touch-action:pan-y}
#tune[hidden],#tuneBtn[hidden]{display:none}
#tune table{width:100%;border-collapse:collapse}#tune th,#tune td{padding:3px 4px;text-align:center;border-bottom:1px solid rgba(201,168,106,.25);white-space:nowrap}
#tune th{font-weight:normal;color:#b9a888}#tune td:first-child,#tune th:first-child{text-align:left}
#tune tr.sel td{background:rgba(201,168,106,.22)}#tune tbody tr{cursor:pointer}
#tune .tnr{display:flex;align-items:center;gap:6px;margin-top:5px}#tune .tnr label{width:64px;flex:none}#tune .tnr output{width:56px;flex:none;text-align:right}
#tune input[type=range]{flex:1;min-width:0;height:26px}
#tune button{font:12px/1 inherit;padding:7px 9px;border:1px solid #8a7650;border-radius:5px;background:#2a2218;color:#f0e2c0}
#tune button.on{background:#6a5226}#tune .tns{width:32px;padding:7px 0;flex:none}
#tune .tnb{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;align-items:center}#tune .tni{margin-top:4px;color:#b9a888}`;

export function initTune(G) {
  const { WPN, INV, P, aim, equip } = G, DRAFT = {}, ids = Object.keys(WPN);
  for (const id of ids) DRAFT[id] = { s: [...WPN[id].spread], t: WPN[id].aimTime };
  const T = { old: false, fullOnly: false, stats: {}, sel: INV.firearm || ids[0], open: false };
  const blank = () => ({ 5: [0, 0], 10: [0, 0], 20: [0, 0], x: [0, 0] });
  const reset = () => { for (const id of ids) T.stats[id] = blank(); };
  reset();
  try { const sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) { for (const id of ids) if (sv.w?.[id]) { WPN[id].spread = sv.w[id].s; WPN[id].aimTime = sv.w[id].t; } T.old = !!sv.old; T.fullOnly = !!sv.fullOnly; } } catch (e) { /* 存不了就不存 */ }
  const save = () => { try { const w = {}; for (const id of ids) w[id] = { s: WPN[id].spread, t: WPN[id].aimTime }; localStorage.setItem(KEY, JSON.stringify({ w, old: T.old, fullOnly: T.fullOnly })); } catch (e) { /* 同上 */ } };

  const root = document.getElementById('root'), st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('button'); btn.id = 'tuneBtn'; btn.textContent = '調整瞄準'; root.appendChild(btn);
  const box = document.createElement('div'); box.id = 'tune'; box.hidden = true; root.appendChild(box);
  box.innerHTML = `<table><thead><tr><th>槍</th><th>腰射</th><th>合完</th><th>合起</th><th>5 公尺靶</th><th>10 公尺靶</th><th>20 公尺靶</th><th>沒鎖定</th></tr></thead><tbody></tbody></table>
<div class="tni" id="tuneInfo"></div>
${FIELDS.map((f, i) => `<div class="tnr"><label>${f[0]}</label><button class="tns" data-f="${i}" data-d="-1">－</button><input type="range" data-f="${i}" min="${f[1]}" max="${f[2]}" step="${f[3]}"><button class="tns" data-f="${i}" data-d="1">＋</button><output data-f="${i}"></output></div>`).join('')}
<div class="tnb"><button id="tuneDist"></button><button id="tuneFull"></button><button id="tuneZero">統計歸零</button><button id="tuneDraft">這把還原草案</button><button id="tuneClose">收起來</button></div>
<div class="tni">格子是「中／開（命中率）」，算在開槍當下鎖定的那個靶；一格＝一公尺。霰彈槍一發有一顆打中就算中。</div>`;
  const tb = box.querySelector('tbody'), info = box.querySelector('#tuneInfo');
  const cell = ([h, n]) => n ? `${h}／${n}（${Math.round(h / n * 100)}%）` : '—';
  const fmt = (i, v) => (i === 2 ? v.toFixed(2) : v.toFixed(1)) + FIELDS[i][6];
  function render() {
    tb.innerHTML = ids.map(id => { const w = WPN[id], s = T.stats[id]; return `<tr data-id="${id}" class="${id === T.sel ? 'sel' : ''}"><td>${NAMES[id] || id}</td><td>${fmt(0, FIELDS[0][4](w))}</td><td>${fmt(1, FIELDS[1][4](w))}</td><td>${fmt(2, w.aimTime)}</td><td>${cell(s[5])}</td><td>${cell(s[10])}</td><td>${cell(s[20])}</td><td>${cell(s.x)}</td></tr>`; }).join('');
    const w = WPN[T.sel];
    FIELDS.forEach((f, i) => { const v = f[4](w); box.querySelector(`input[data-f="${i}"]`).value = v; box.querySelector(`output[data-f="${i}"]`).textContent = fmt(i, v); });
    box.querySelector('#tuneDist').textContent = T.old ? '子彈分布：舊（多半在中間）' : '子彈分布：平均'; box.querySelector('#tuneDist').classList.toggle('on', !T.old);
    box.querySelector('#tuneFull').textContent = T.fullOnly ? '只算合完才開的槍：開' : '只算合完才開的槍：關'; box.querySelector('#tuneFull').classList.toggle('on', T.fullOnly);
  }
  const setField = (i, v) => { const f = FIELDS[i]; v = Math.min(f[2], Math.max(f[1], Math.round(v / f[3]) * f[3])); f[5](WPN[T.sel], v); save(); render(); };
  const show = on => { T.open = on; box.hidden = !on; btn.hidden = on; if (on) render(); };
  // 面板上的觸控、滑鼠不要傳到遊戲（不然會動到搖桿、開槍）
  for (const el of [box, btn]) for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'contextmenu']) el.addEventListener(ev, e => e.stopPropagation());
  btn.addEventListener('click', () => show(true));
  box.addEventListener('click', e => {
    const b = e.target.closest('button'), tr = e.target.closest('tbody tr');
    if (tr) { T.sel = tr.dataset.id; equip(T.sel); G.setGunLook(); render(); return; }
    if (!b) return;
    if (b.dataset.d) { const i = +b.dataset.f; setField(i, FIELDS[i][4](WPN[T.sel]) + b.dataset.d * FIELDS[i][3]); }
    else if (b.id === 'tuneDist') { T.old = !T.old; save(); render(); }
    else if (b.id === 'tuneFull') { T.fullOnly = !T.fullOnly; save(); render(); }
    else if (b.id === 'tuneZero') { reset(); render(); }
    else if (b.id === 'tuneDraft') { const d = DRAFT[T.sel]; WPN[T.sel].spread = [...d.s]; WPN[T.sel].aimTime = d.t; save(); render(); }
    else if (b.id === 'tuneClose') show(false);
  });
  box.addEventListener('input', e => { if (e.target.dataset.f) setField(+e.target.dataset.f, +e.target.value); });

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
    info.textContent = aim.on ? `瞄準中：${t ? `鎖定${t.name}，距離 ${d.toFixed(1)} 公尺；` : '沒鎖定；'}瞄準線半角 ${(spread * DEG).toFixed(1)}°` : '沒在瞄準。點表格的一列可以換槍。';
  };
  if (INV.firearm) T.sel = INV.firearm;
  return T;
}
