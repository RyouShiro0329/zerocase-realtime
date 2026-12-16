// 瀏覽器測試共用：開本機伺服器（dist/）、開瀏覽器、開房／加入、檢查與結果
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const DIST = path.resolve(process.env.ZC_DIST || path.join(__dirname, '../../dist'));   // ZC_DIST：測試別的建置成品（例如試玩版）
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
function serve() {
  return new Promise(r => {
    const s = http.createServer((q, res) => {
      const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(DIST, u === '/' ? 'index.html' : u);
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => r({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }));
  });
}
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
// 一支測試：t.check(條件, 說明) 累積，最後印出結果；有失敗就 exit 1
async function run(name, fn) {
  const srv = await serve(), b = await chromium.launch({ args: ARGS }), errs = [], fails = []; let n = 0, n0 = 0;
  const t = {
    url: srv.url, errs,
    check(ok, what, info) { n++; if (ok) console.log('  ✓', what); else { fails.push(what); console.log('  ✗', what, info !== undefined ? JSON.stringify(info) : ''); } },
    async page(q = '', vp = { width: 844, height: 390 }, ctx) {
      const c = ctx || await b.newContext({ viewport: vp }); const p = await c.newPage(); const i = errs.length;
      p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
      p.on('framenavigated', f => { if (f === p.mainFrame() && p.__loaded) console.log('  （第 ' + p.__n + ' 頁重新載入了）'); p.__loaded = 1; }); p.__n = ++n0; p.on('console', m => { if (m.text().startsWith('非搜索卡片')) console.log(`  （第 ${p.__n} 頁）${m.text()}`); });
      // THROTTLE=4：把瀏覽器速度降到 1/4，在本機模擬 GitHub 比較慢的測試機
      if (process.env.THROTTLE) { const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }); }
      // 互動清單（主人 2026-12-14）：身邊不只一樣可以互動時，互動鈕會跳清單。測試用 __T 讀「身邊有哪些可以互動」、按互動鈕並在清單裡點要的那一樣：
      //   has／inc／is：身邊有沒有開頭是、包含、等於這段字的目標（有的話記住，之後的 act 都點它，直到下一次 has／inc／is）；txt：記住的那一樣（沒有就是最近的）；act(開頭)：按互動鈕，跳清單就點那一樣（沒指定就點最近的）
      await p.addInitScript(() => { window.__T = { want: null,
        hit(f) { const b = document.getElementById('bAct'), ok = __G.actList.some(f) && !b.disabled && (b.dataset.l || '') === __G.actLabel; if (ok) this.want = f; return ok; },   // 互動鈕的字每 0.15 秒才更新一次：等按鈕也跟上了才算（不然按下去按鈕還是停用的）
        has(s) { return this.hit(l => l.startsWith(s)); }, inc(s) { return this.hit(l => l.includes(s)); }, is(s) { return this.hit(l => l === s); },
        txt() { const L = __G.actList; return (this.want && L.find(this.want)) || L[0] || ''; },
        act(pre) { const m = pre ? (l => l.startsWith(pre)) : this.want; const b = document.getElementById('bAct'); b.click();
          if (!document.getElementById('card').hidden && document.getElementById('ch').textContent === '互動') { const bs = [...document.querySelectorAll('#cb button')]; ((m && bs.find(x => m(x.textContent))) || bs[0]).click(); } return b; } }; });
      await p.goto(srv.url + 'index.html' + (q ? '?' + q : ''), { timeout: 120000 }); await p.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await p.click('#enterNoFs'); await p.waitForSelector('#mpHost', { timeout: 10000 }); return p;   // 開頭畫面第一頁 → 第二頁主頁（三種角色卡；底下一列有開房間、加入房間）
    },
    newContext: (vp, o) => b.newContext({ viewport: vp || { width: 844, height: 390 }, ...o }),   // o：其他設定，例如手機觸控 { isMobile: true, hasTouch: true }
    // 單人開始：按「進入遊戲」，清掉附近敵人、補血。2026-12-10 起正式開局是空手，測試另外給一套舊版開局的全武器背包（kit:false 就不給）
    async solo(p, o = {}) { await p.click('#ghome [data-cat="custom"]'); await p.click('#go');   /* 倖存者 → 建立倖存者 →「下一步」 */ await until(p, () => !document.getElementById('load') && __G.gt > .3, null, 60000); await p.evaluate(kit => { for (const e of __G.Z) { e.dead = true; e.hp = -1; } __G.P.hp = __G.P.mhp = 99999; if (kit) __G.giveTestKit(); }, o.kit !== false); },
    // 連線：第一頁開房，其他頁加入，房主按開始
    async room(pages, waitMs = 6000) {
      const [h, ...cs] = pages; await h.click('#mpHost'); await h.waitForSelector('#mpBox .mpc b', { timeout: 15000 });
      const code = await h.textContent('#mpBox .mpc b');
      for (const c of cs) { await c.click('#mpJoin'); for (const d of code) await c.click(`#mpKeys [data-key="${d}"]`); await c.click('#mpGo'); }   // 加入房間頁是數字鍵盤（照文字版）
      // 等房主連上每一位隊友、每位隊友都進到大廳（waitMs 是原本固定等待的秒數，現在當成最長等待時間的基準）
      await until(h, n => !!__G.MP.net && __G.MP.net.links.size >= n, cs.length, waitMs * 5);
      for (const c of cs) await until(c, () => !document.getElementById('glob').hidden && document.getElementById('mpRole').textContent.includes('等待房主開始'), null, waitMs * 5);
      return code;
    },
  };
  console.log('▶', name);
  try { await fn(t); } catch (e) { fails.push('執行錯誤：' + e.message); console.log('  ✗ 執行錯誤', e.stack); }
  t.check(errs.length === 0, '頁面沒有程式錯誤', errs.slice(0, 5));
  await b.close(); srv.close();
  console.log(fails.length ? `✗ ${name}：${fails.length}/${n} 項失敗` : `✓ ${name}：${n} 項通過`);
  process.exit(fails.length ? 1 : 0);
}
const sum = (p, id) => p.evaluate(id => __G.INV.items.filter(i => !id || i.id === id).reduce((a, i) => a + i.n, 0), id);
// 把玩家放到某個搜索點旁邊（不在牆裡）
const besideSpot = (p, i) => p.evaluate(i => { const s = __G.spots[i], x = s.x + .5, z = s.y + .5; for (const [dx, dz] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6], [.6, .6], [-.6, -.6]]) if (!__G.solid(Math.floor(x + dx), Math.floor(z + dz))) { __G.tp(x + dx, z + dz); return true; } return false; }, i);
const nearestSpot = (p, needLoot) => p.evaluate(need => { const P = __G.P; let bi = -1, bd = 1e9; __G.spots.forEach((s, i) => { if (s.done || (need && !s.rewards.length)) return; const d = Math.hypot(s.x + .5 - P.x, s.y + .5 - P.z); if (d < bd) { bd = d; bi = i; } }); return bi; }, needLoot);
// 等到條件成立（測試機用軟體算圖，遊戲時間可能比真實時間慢，不要用固定秒數）
const nap = () => new Promise(r => setTimeout(r, 200));   // 每 0.2 秒再看一次（這是輪詢的間隔，不是「等固定秒數就當作好了」）
// 等待上限的倍數：GitHub 上（CI=true）和本機用 THROTTLE 模擬慢機器時，until、untilDo（gameTime 經過 until）的上限自動乘 3，
// 各測試檔寫的秒數不用一個一個改（主人 2026-12-16：PR #47 在 GitHub 慢機器上 hotel、food 都因為上限不夠失敗）。只放寬上限，條件一個都沒改；等到了就馬上往下，通過時不會變慢。
const SLOW = (process.env.CI === 'true' || process.env.THROTTLE) ? 3 : 1;
async function until(p, fn, arg, ms = 20000) { ms *= SLOW; const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg)) return true; await nap(); } return false; }
// 同上，但條件在測試這一邊算（要同時看兩頁、或要呼叫別的工具時用）
async function untilDo(f, ms = 20000) { ms *= SLOW; const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await nap(); } return false; }
// 等遊戲時間走過 sec 秒（用來確認「這段時間內沒有發生某件事」；慢機器上遊戲時間走得比真實時間慢，所以不用真實秒數）
const gameTime = async (p, sec, ms = 30000) => { const g0 = await p.evaluate(() => __G.gt); return until(p, a => __G.gt - a[0] >= a[1], [g0, sec], ms); };
// 圓形按鈕（2026-12-10 方案 A）：每一顆都在畫面內、彼此不重疊、不壓到右下角的滑動圈
const btnLayout = p => p.evaluate(() => { const W = innerWidth, H = innerHeight, bs = [...document.querySelectorAll('#btns button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.id, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2, in: r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H }; });
  const ring = document.getElementById('aimRing').getBoundingClientRect(), rg = { x: ring.x + ring.width / 2, y: ring.y + ring.height / 2, r: ring.width / 2 }, bad = [];
  for (const b of bs) { if (!b.in) bad.push(b.id + ' 超出畫面'); if (ring.width && Math.hypot(b.x - rg.x, b.y - rg.y) < b.r + rg.r - 2) bad.push(b.id + ' 壓到滑動圈'); }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (Math.hypot(bs[i].x - bs[j].x, bs[i].y - bs[j].y) < bs[i].r + bs[j].r) bad.push(bs[i].id + ' 和 ' + bs[j].id + ' 重疊');
  return bad; });
// 等畫面穩定：剛開始時建場景、烘地面會有好幾秒的長畫面（測試機上兩頁同時跑可能一張 5 秒），會讓測試用的連線誤判對方離開；等到 3 秒內沒有超過 1 秒的畫面
const settle = (pages, ms = 60000) => Promise.all(pages.map(p => p.evaluate(ms => new Promise(r => { const t0 = performance.now(); let lt = t0, ok = t0; const f = () => { const t = performance.now(); if (t - lt > 1000) ok = t; lt = t; if (t - ok > 3000 || t - t0 > ms) r(Math.round(t - t0)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms)));
// 拾取清單（T-029）：按互動鈕打開清單，在清單裡點地上的那一樣（id），等它從地上消失（撿進背包）再關掉清單。回傳每一步有沒有等到
async function pickUp(p, id, ms = 60000) {
  await p.evaluate(() => { __T.act('撿起'); });
  const open = await until(p, () => __G.pickOpen, null, 60000);
  const row = open && await until(p, id => { const el = [...document.querySelectorAll('#pkL [data-g]')].find(b => __G.gi.find(g => g.gid === +b.dataset.g)?.id === id); if (el) el.click(); return !!el; }, id, 60000);   // 清單下一張畫面才重畫：慢機器上放寬
  const got = row && await until(p, id => !__G.gi.some(g => g.id === id) && !__G.srch, id, ms);
  await p.evaluate(() => document.getElementById('pickX').click());
  return { 清單打開: !!open, 點到: !!row, 撿到: !!got };
}
module.exports = { run, sum, besideSpot, nearestSpot, until, untilDo, gameTime, btnLayout, settle, pickUp };
