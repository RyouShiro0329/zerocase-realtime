/* ================= 連線傳輸層 =================
   開房、交換連線資訊：Firebase 即時資料庫，與文字版相同的房間格式
     rooms/zc-房號/peers/<id> = { p: 狀態 JSON 字串, t }（斷線自動刪除）
     rooms/zc-房號/ev/<push>  = { f: 送出者, m, i, n, s: 切塊內容, t }（60 秒後自己刪掉）
   遊戲資料：WebRTC DataChannel 點對點直連（房主 ↔ 每個隊友）
   直連不上（公司、學校網路擋掉）：那個人改用 Firebase 轉送，比較慢但能玩
   測試：網址加 ?net=bc，改用 BroadcastChannel（同一個瀏覽器的多個分頁），不連 Firebase */

const FB_CFG = { apiKey: 'AIzaSyAxQLM4vXURmfT8NPEit3p79EWyd17CJ0k', authDomain: 'zerocase.firebaseapp.com', databaseURL: 'https://zerocase-default-rtdb.asia-southeast1.firebasedatabase.app', projectId: 'zerocase', appId: '1:383147688801:web:4de2a828aba58c6e433b20' };
const FBV = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
const CHUNK = 1000;
const rid = () => Math.random().toString(36).slice(2, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---- 開房後端一：Firebase ---- */
let FB = null;
// 載入 Firebase（app＋資料庫），開房與帳號（acct.js，T-033）共用同一個 app
export async function fbCore() {
  if (!FB) {
    const imp = u => import(/* 外部模組 */ u);
    const [a, d] = await Promise.all([imp(FBV + 'firebase-app.js'), imp(FBV + 'firebase-database.js')]);
    const app = a.getApps().length ? a.getApp() : a.initializeApp(FB_CFG);
    FB = Object.assign({ app, db: d.getDatabase(app) }, d);
  }
  return FB;
}
async function fbBackend(code) {
  const F = await fbCore(), db = F.db, base = 'rooms/zc-' + code, me = 'f' + rid();
  const pRef = F.ref(db, base + '/peers/' + me), eRef = F.ref(db, base + '/ev'), offs = [];
  let peersCb = null, evCb = null, first = null, last = null;
  const firstP = new Promise(r => first = r);
  await F.onDisconnect(pRef).remove();
  await F.set(pRef, { p: '{}', t: F.serverTimestamp() });
  const start = F.push(eRef).key;
  offs.push(F.onChildAdded(F.query(eRef, F.orderByKey(), F.startAfter(start)), snap => { const v = snap.val(); if (!v || v.f === me || typeof v.s !== 'string') return; evCb?.(v.f, v); }));
  offs.push(F.onValue(F.ref(db, base + '/peers'), snap => {
    const v = snap.val() || {}, list = [];
    for (const [id, x] of Object.entries(v)) { let p = {}; try { p = JSON.parse(x.p) } catch (e) { } list.push({ id, p }); }
    last = list; first(list); peersCb?.(list);
  }));
  return {
    me, kind: 'fb', first: () => firstP,
    presence: p => F.set(pRef, { p: JSON.stringify(p), t: F.serverTimestamp() }),
    onPeers: f => { peersCb = f; if (last) f(last); }, onEv: f => evCb = f,   // 名單只在變動時才通知，登記前已到的那份要補送
    emit: async o => { const r = F.push(eRef); await F.set(r, { f: me, m: o.m, i: o.i, n: o.n, s: o.s, t: F.serverTimestamp() }); setTimeout(() => F.remove(r).catch(() => { }), 60000); },
    leave: async () => { for (const o of offs) try { o() } catch (e) { } await F.remove(pRef).catch(() => { }); await F.onDisconnect(pRef).cancel().catch(() => { }); },
  };
}

/* ---- 開房後端二：BroadcastChannel（測試用） ---- */
function bcBackend(code) {
  const ch = new BroadcastChannel('zc-rt-' + code), me = 'b' + rid(), peers = new Map();
  let pres = {}, peersCb = null, evCb = null, first = null, alive = true;
  const firstP = new Promise(r => first = r);
  const list = () => [...peers.entries()].map(([id, x]) => ({ id, p: x.p })).concat([{ id: me, p: pres }]);
  const fire = () => peersCb?.(list());
  ch.onmessage = ({ data: v }) => {
    if (!alive || !v || v.f === me) return;
    if (v.k === 'pres') { const o = peers.get(v.f), js = JSON.stringify(v.p); peers.set(v.f, { p: v.p, at: Date.now(), js }); if (!o || o.js !== js) fire(); }
    else if (v.k === 'hi') ch.postMessage({ k: 'pres', f: me, p: pres });
    else if (v.k === 'bye') { if (peers.delete(v.f)) fire(); }
    else if (v.k === 'ev') evCb?.(v.f, v);
  };
  const iv = setInterval(() => { ch.postMessage({ k: 'pres', f: me, p: pres }); const now = Date.now(); let ch2 = false; for (const [id, x] of peers) if (now - x.at > 10000) { peers.delete(id); ch2 = true; } if (ch2) fire(); }, 1000);
  ch.postMessage({ k: 'hi', f: me });
  setTimeout(() => { first(list()); fire(); }, 700);
  addEventListener('pagehide', () => ch.postMessage({ k: 'bye', f: me }));
  return {
    me, kind: 'bc', first: () => firstP,
    presence: async p => { pres = p; ch.postMessage({ k: 'pres', f: me, p }); fire(); },
    onPeers: f => peersCb = f, onEv: f => evCb = f,
    emit: async o => ch.postMessage({ k: 'ev', f: me, m: o.m, i: o.i, n: o.n, s: o.s }),
    leave: async () => { alive = false; clearInterval(iv); ch.postMessage({ k: 'bye', f: me }); ch.close(); },
  };
}

/* ---- 房間：開房／加入、直連、轉送 ----
   openNet({ code, host, name }) → net
   net.send(to, obj, unreliable)  net.bcast(obj, unreliable)（房主送給所有隊友）
   net.on('msg', (from, obj)) / on('peers', list) / on('leave', id) / on('link', id) */
export async function openNet({ code, host, name, test, backend }) {
  const B = backend ? await backend(code) : test ? bcBackend(code) : await fbBackend(code);   // backend：單元測試注入假的 Firebase
  const L = { msg: [], peers: [], leave: [], link: [] }, emitL = (k, ...a) => { for (const f of L[k]) try { f(...a) } catch (e) { console.error(e) } };
  const net = { me: B.me, host, code, kind: B.kind, links: new Map(), roster: [], hostId: host ? B.me : null, closed: false, mid: 0, buf: new Map() };
  let pres = { app: 'rt', name, host: host ? 1 : 0, v: 1 };
  await B.presence(pres);

  // 送進 Firebase（切塊）
  const evSend = obj => { const s = JSON.stringify(obj), id = ++net.mid, n = Math.ceil(s.length / CHUNK) || 1; for (let i = 0; i < n; i++) B.emit({ m: id, i, n, s: s.slice(i * CHUNK, (i + 1) * CHUNK) }).catch(() => { }); };
  B.onEv((f, v) => {
    const k = f + ':' + v.m; let b = net.buf.get(k); if (!b) net.buf.set(k, b = { n: v.n, parts: [], got: 0, at: Date.now() });
    if (b.parts[v.i] == null) { b.parts[v.i] = v.s; b.got++; } if (b.got < b.n) return; net.buf.delete(k);
    let o; try { o = JSON.parse(b.parts.join('')) } catch (e) { return }
    if (!o || o.app !== 'rt' || (o.to && o.to !== net.me)) return;
    if (o.sig) onSig(f, o.sig);
    else if (o.d) { const l = net.links.get(f); if (l) l.seen = Date.now(); emitL('msg', f, o.d); }
  });
  setInterval(() => { const now = Date.now(); for (const [k, b] of net.buf) if (now - b.at > 20000) net.buf.delete(k); }, 10000);

  // 連線物件：每個對象一個（房主有多個，隊友只有連房主的一個）
  function link(id) {
    let l = net.links.get(id); if (l) return l;
    l = { id, pc: null, r: null, u: null, direct: false, relay: false, at: Date.now(), seen: Date.now() }; net.links.set(id, l); return l;
  }
  function wire(l, ch) {
    ch.onmessage = e => { l.seen = Date.now(); let o; try { o = JSON.parse(e.data) } catch (x) { return } emitL('msg', l.id, o); };
    ch.onopen = () => { if (ch.label === 'r') { l.direct = true; l.relay = false; emitL('link', l.id); } };
    ch.onclose = () => { if (ch.label === 'r' && l.direct && !net.closed) { l.direct = false; l.relay = true; emitL('link', l.id); } };
    if (ch.label === 'r') l.r = ch; else l.u = ch;
  }
  // 不分段傳送：等候選位址收集完（最多 2.5 秒）再一次送出
  const gathered = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 2500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
  const noP2P = /[?&]p2p=0\b/.test(location.search);   // 測試轉送備援用
  async function dial(id) {   // 隊友 → 房主
    const l = link(id); if (l.pc || l.relay) return;
    if (noP2P) { goRelay(l); return; }
    const pc = l.pc = new RTCPeerConnection({ iceServers: ICE });
    wire(l, pc.createDataChannel('r', { ordered: true }));
    wire(l, pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') goRelay(l); };
    await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
    evSend({ app: 'rt', to: id, sig: { t: 'offer', sdp: pc.localDescription.sdp } });
    setTimeout(() => { if (!l.direct) goRelay(l); }, 12000);
  }
  function goRelay(l) { if (l.direct || l.relay) return; l.relay = true; evSend({ app: 'rt', to: l.id, sig: { t: 'relay' } }); emitL('link', l.id); }
  async function onSig(f, sg) {
    const l = link(f);
    if (sg.t === 'offer' && net.host) {
      if (l.pc) { try { l.pc.close() } catch (e) { } } l.direct = false;
      const pc = l.pc = new RTCPeerConnection({ iceServers: ICE });
      pc.ondatachannel = e => wire(l, e.channel);
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') goRelay(l); };
      await pc.setRemoteDescription({ type: 'offer', sdp: sg.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc);
      evSend({ app: 'rt', to: f, sig: { t: 'answer', sdp: pc.localDescription.sdp } });
    } else if (sg.t === 'answer' && l.pc) { try { await l.pc.setRemoteDescription({ type: 'answer', sdp: sg.sdp }); } catch (e) { goRelay(l); } }
    else if (sg.t === 'relay') { if (!l.direct) { l.relay = true; emitL('link', l.id); } }
  }

  // 成員名單
  B.onPeers(list => {
    const rt = list.filter(x => x.p && x.p.app === 'rt');
    const ids = new Set(rt.map(x => x.id));
    for (const id of [...net.links.keys()]) if (!ids.has(id)) { const l = net.links.get(id); try { l.pc?.close() } catch (e) { } net.links.delete(id); emitL('leave', id); }
    net.roster = rt.map(x => ({ id: x.id, name: x.p.name || '玩家', host: !!x.p.host, me: x.id === net.me }));
    if (!net.host) { const h = rt.find(x => x.p.host); if (h && net.hostId !== h.id) { net.hostId = h.id; dial(h.id); } if (!h && net.hostId) { const old = net.hostId; net.hostId = null; emitL('leave', old); } }
    else for (const x of rt) if (!x.p.host && x.id !== net.me) link(x.id);
    emitL('peers', net.roster);
  });
  await B.presence(pres);   // 名單只在有變動時才通知：登記好之後再寫一次自己的狀態，確保收得到一次完整名單（2026-12-09 加入的人找不到房主）

  const first = await B.first();
  if (host && first.some(x => x.id !== B.me && Object.keys(x.p || {}).length)) { await B.leave(); throw new Error('busy'); }
  if (!host) { const t0 = Date.now(); while (!net.hostId && Date.now() - t0 < 9000) await sleep(200); if (!net.hostId) { await B.leave(); throw new Error('nohost'); } }

  // 轉送模式時，不可靠訊息（每秒十幾次的狀態）限速，免得 Firebase 被灌爆
  const lastU = new Map();
  function sendTo(l, obj, u) {
    if (l.direct) { const ch = u && l.u && l.u.readyState === 'open' ? l.u : l.r; if (ch && ch.readyState === 'open') { try { ch.send(JSON.stringify(obj)); return; } catch (e) { } } }
    if (!l.relay) return;
    if (u) { const t = Date.now(); if (t - (lastU.get(l.id) || 0) < 200) return; lastU.set(l.id, t); }
    evSend({ app: 'rt', to: l.id, d: obj });
  }
  Object.assign(net, {
    on: (k, f) => L[k].push(f),
    send: (to, obj, u) => { const l = net.links.get(to); if (l) sendTo(l, obj, u); },
    bcast: (obj, u, except) => { for (const l of net.links.values()) if (l.id !== except) sendTo(l, obj, u); },
    state: id => { const l = net.links.get(id); return !l ? '' : l.direct ? '直連' : l.relay ? '轉送' : '連線中'; },
    presence: p => { pres = Object.assign(pres, p); return B.presence(pres); },
    close: async () => { net.closed = true; for (const l of net.links.values()) try { l.pc?.close() } catch (e) { } await B.leave(); },
  });
  return net;
}
