// 測試數字：直接顯示在畫面上，主人截圖就能回報。Godot 那邊的 stats.gd 算法相同。
// 平均＝總張數 ÷ 總秒數；最低＝每一秒各算一次每秒張數，取最小的那一秒；另外記第 1 分鐘與最後 1 分鐘的平均，看有沒有因為發燙變慢。
export class Stats {
  constructor() { this.count = 0; this.res = ''; this.loadMs = 0; this.kills = 0; this.bites = 0; this.name = '現有網頁技術（three.js）' + (window.ZC_BUILD ? '・建置 ' + window.ZC_BUILD : ''); this.simMs = 0; this.reset(); this.running = false; this.done = false; this.len = 0; this.result = null; this.lastDraw = 0; }
  reset() { this.t0 = 0; this.frames = 0; this.secStart = 0; this.secFrames = 0; this.secs = []; this.worst = 0; this.prev = 0; this.now = 0; }
  start(len) { this.reset(); this.running = true; this.done = false; this.len = len; this.result = null; }
  stop() { this.running = false; this.done = true; this.finish(); }
  finish() { const s = this.secs, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; this.result = { secs: s.length, avg: avg(s), min: s.length ? Math.min(...s) : 0, first: avg(s.slice(0, 60)), last: avg(s.slice(-60)), worst: this.worst, count: this.count }; }
  frame(now) {
    if (!this.t0) { this.t0 = this.secStart = this.prev = now; return; }
    const ft = now - this.prev; this.prev = now; if (ft > this.worst) this.worst = ft; this.frames++; this.secFrames++;
    if (now - this.secStart >= 1000) { this.now = this.secFrames * 1000 / (now - this.secStart); this.secs.push(this.now); this.secFrames = 0; this.secStart = now; if (!this.running && this.secs.length > 30) this.secs.shift(); }
    if (this.running && now - this.t0 >= this.len * 1000) { this.running = false; this.done = true; this.finish(); }
  }
  text() {
    const s = this.secs, avg = s.length ? s.reduce((x, y) => x + y, 0) / s.length : 0, min = s.length ? Math.min(...s) : 0, f = v => v.toFixed(1);
    let t = `${this.name}\n感染者 ${this.count} 隻・每秒 ${f(this.now)} 張・平均 ${f(avg)}・最低 ${f(min)}\n畫面 ${this.res}\n載入 ${(this.loadMs / 1000).toFixed(2)} 秒・規則 ${this.simMs.toFixed(2)} 毫秒・打倒 ${this.kills}・被咬 ${this.bites}`;
    if (this.running) { const e = Math.floor((this.prev - this.t0) / 1000); t += `\n測試中 ${Math.floor(e / 60)}:${String(e % 60).padStart(2, '0')} / ${Math.floor(this.len / 60)}:00（自動操作，請不要碰螢幕）`; }
    const r = this.result; if (r) t += `\n【測試結果・${r.count} 隻・${Math.floor(r.secs / 60)} 分 ${r.secs % 60} 秒】\n平均 ${f(r.avg)}・最低 ${f(r.min)}・最慢一張 ${Math.round(r.worst)} 毫秒\n第 1 分鐘平均 ${f(r.first)}・最後 1 分鐘平均 ${f(r.last)}`;
    return t;
  }
  draw(el) { if (this.prev - this.lastDraw < 250) return; this.lastDraw = this.prev; el.textContent = this.text(); }
}
