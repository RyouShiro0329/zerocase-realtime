// 測試用的假 Firebase 即時資料庫：只做連線會用到的（GET、PUT、DELETE、即時推送、伺服器時間），規則照主人 2026-12-25 發布的 gdrooms 那一段。
// 用法：node tests/fake_rtdb.cjs <埠>    另外：GET /__log 回傳寫過幾次與目前內容；POST /__cut 把所有推送連線切斷（測重連）；POST /__deaf?ms=2000 這段時間不推送、不回應
const http = require('http');
let root = {}, puts = 0, bad = 0, deaf = 0; const subs = new Set();
const ID = /^[a-z0-9]{8,16}$/, ROOM = /^[0-9]{4}$/;
const get = ks => ks.reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), root) ?? null;
function set(ks, v) { const up = []; let o = root; for (const k of ks.slice(0, -1)) { up.push([o, k]); o = o[k] ??= {}; } const k = ks.at(-1); if (v === null) delete o[k]; else o[k] = v; for (const [p, q] of up.reverse()) if (!Object.keys(p[q]).length) delete p[q]; }
function allowed(ks, v, now) {
  if (ks[0] !== 'gdrooms' || !ROOM.test(ks[1])) return false;
  const own = (ks[2] === 'peers' && ks.length === 4 && ID.test(ks[3])) || (ks[2] === 'box' && ks.length === 5 && ID.test(ks[3]) && ID.test(ks[4])); if (!own) return false; if (v === null) return true;
  const f = ks[2] === 'peers' ? 'p' : 's', max = f === 'p' ? 400 : 32000;
  return v.t === now && typeof v[f] === 'string' && v[f].length <= max && Object.keys(v).every(k => k === 't' || k === f);
}
const push = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), ks = u.pathname.replace(/\.json$/, '').split('/').filter(Boolean); let b = '';
  if (ks[0] === '__log') return r.end(JSON.stringify({ puts, bad, subs: subs.size, root }));
  if (ks[0] === '__cut') { for (const s of subs) s.res.destroy(); subs.clear(); return r.end(); }
  if (ks[0] === '__deaf') { deaf = Date.now() + +u.searchParams.get('ms'); return r.end(); }
  const go = () => {
    const late = deaf - Date.now(); if (late > 0) return setTimeout(go, late);
    const send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(o === undefined ? undefined : JSON.stringify(o)); };
    if (q.method === 'GET') {
      if (ks[0] !== 'gdrooms' || !ROOM.test(ks[1])) return send(401, { error: 'Permission denied' });
      if (!/event-stream/.test(q.headers.accept || '')) return send(200, get(ks));
      r.writeHead(200, { 'content-type': 'text/event-stream' }); push(r, 'put', { path: '/', data: get(ks) }); const s = { ks, res: r }; subs.add(s); return r.on('close', () => subs.delete(s));
    }
    const now = Date.now(); let v = null; if (q.method === 'PUT') { v = JSON.parse(b); if (v && v.t && v.t['.sv'] === 'timestamp') v.t = now; }
    if (!allowed(ks, v, now)) { bad++; return send(401, { error: 'Permission denied' }); }
    puts++; set(ks, v);
    for (const s of subs) if (s.ks.every((k, i) => ks[i] === k)) push(s.res, 'put', { path: '/' + ks.slice(s.ks.length).join('/'), data: v });
    if (u.searchParams.get('print') === 'silent') { r.writeHead(204); r.end(); } else send(200, v);
  };
  q.on('data', c => b += c); q.on('end', go);
}).listen(+process.argv[2], '127.0.0.1', () => console.log('假資料庫 ' + process.argv[2]));
setInterval(() => { for (const s of subs) push(s.res, 'keep-alive', null); }, 30000).unref();
