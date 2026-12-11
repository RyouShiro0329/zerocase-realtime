// 假橫向的觸控（T-016）：直拿手機 390×844，畫面用 CSS 轉 90 度成橫向。用觸控模擬檢查轉向、搖桿方向、點按。
// 背包、卡片的捲動檢查會讓遊戲噴程式錯誤（K-007），跟修正一起放進修遊戲的 PR；這裡的 scrollCheck 目前只給開頭第二頁用（內容有超出才量）。
// 「畫面座標」＝玩家看到的橫向畫面（844×390，左上角是原點）；「螢幕座標」＝瀏覽器實際的直立畫面（手指真正碰到的位置）。
const { run, until, settle, besideSpot } = require('../helpers/game.cjs');
const LW = 844, LH = 390;
run('假橫向觸控（直立 390×844）', async t => {
  const ctx = await t.newContext({ width: LH, height: LW }, { isMobile: true, hasTouch: true });
  const p = await t.page('', null, ctx), cdp = await ctx.newCDPSession(p);
  const pace = () => new Promise(r => setTimeout(r, 16));   // 手指每一步之間隔一張畫面的時間（模擬手指移動本身需要的時間，不是等結果）
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const rot = () => p.evaluate(() => { const c = document.getElementById('root').classList; return c.contains('rot') ? 90 : c.contains('rotL') ? -90 : 0; });
  // 畫面座標 → 螢幕座標（位置、方向）
  const pos = (r, x, y) => r === 90 ? [LH - y, x] : r === -90 ? [y, LW - x] : [x, y];
  const dir = (r, dx, dy) => r === 90 ? [-dy, dx] : r === -90 ? [dy, -dx] : [dx, dy];
  const rnd = v => Math.round(v * 100) / 100;
  async function tap(id) { const [x, y] = await p.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id); await touch('touchStart', [[x, y]]); await pace(); await touch('touchEnd', []); return [Math.round(x), Math.round(y)]; }
  // 手指從螢幕座標 (x,y) 滑 (dx,dy)
  async function swipe(x, y, dx, dy) { await touch('touchStart', [[x, y]]); for (let i = 1; i <= 12; i++) { await pace(); await touch('touchMove', [[x + dx * i / 12, y + dy * i / 12]]); } await pace(); await touch('touchEnd', []); }
  const scrollOf = sel => p.evaluate(sel => { const e = document.querySelector(sel); return [Math.round(e.scrollTop), Math.round(e.scrollLeft)]; }, sel);
  // 等捲動停下來（放開後可能還會滑一小段）
  async function scrollRest(sel) { let a = await scrollOf(sel); for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 150)); const b = await scrollOf(sel); if (b[0] === a[0] && b[1] === a[1]) return b; a = b; } return a; }
  // 捲動檢查：內容超出才量得到；沒超出回傳 null（由呼叫的地方寫「未測試」）
  async function scrollCheck(name, sel) {
    const r = await rot(), m = await p.evaluate(sel => { const e = document.querySelector(sel), b = e.getBoundingClientRect(); e.scrollTop = 0; return { 超出: e.scrollHeight - e.clientHeight, x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, sel);
    if (m.超出 < 60) return null;
    const D = Math.min(120, m.超出), out = [];
    for (const [說明, lx, ly, 期望] of [['往上滑', 0, -D, 1], ['橫著滑', -D, 0, 0], ['往下滑', 0, D, -1]]) {
      const [sx, sy] = dir(r, lx, ly), a = await scrollOf(sel); await swipe(m.x, m.y, sx, sy); const b = await scrollRest(sel), d = b[0] - a[0];
      const ok = 期望 === 1 ? d >= D * .4 : 期望 === -1 ? d <= -D * .4 : Math.abs(d) <= D * .15;
      out.push({ ok, 說明, 手指在畫面上: [lx, ly], 手指在螢幕上: [sx, sy], 內容捲動前: a[0], 捲動後: b[0], 捲了: d, 期望: 期望 === 1 ? `往下捲至少 ${Math.round(D * .4)}` : 期望 === -1 ? `往回捲至少 ${Math.round(D * .4)}` : '幾乎不動',
        判讀: ok ? '正常' : 期望 === 0 ? '橫著滑卻捲動了：滑動方向和捲動方向差了 90 度' : d === 0 ? '手指滑了但內容沒動' : d * 期望 < 0 ? '捲動方向相反' : '有捲但捲得太少' });
    }
    for (const o of out) t.check(o.ok, `${name}：手指${o.說明}，內容${o.期望 === '幾乎不動' ? '不會亂捲' : '跟著捲'}`, { 轉向: r, 可捲範圍: m.超出, ...o });
    return out;
  }
  const untested = (what, why) => console.log(`  － 未測試：${what}（${why}）`);

  // —— 開頭第二頁 ——
  const env = await p.evaluate(() => ({ 寬: innerWidth, 高: innerHeight, root: document.getElementById('root').className, 細指標: matchMedia('(hover: hover) and (pointer: fine)').matches, 觸控點: navigator.maxTouchPoints, 翻轉鈕藏著: document.getElementById('mFlip').hidden }));
  t.check(env.寬 === LH && env.高 === LW, '瀏覽器是直立 390×844', env);
  t.check(env.root.split(' ').includes('rot'), '直立時畫面自動轉成橫向（#root 有 rot）', env);
  t.check(!env.細指標 && env.觸控點 > 0 && !env.root.split(' ').includes('pc'), '是觸控模式，不是電腦模式（開頭頁）', env);
  { const box = await p.evaluate(() => { const r = document.getElementById('root').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    t.check(box[0] === 0 && box[1] === 0 && box[2] === LH && box[3] === LW, '轉向後的畫面剛好蓋滿螢幕', { 螢幕上的範圍: box }); }
  { const lo = await p.evaluate(() => { const e = document.getElementById('load'); return { 內容高: e.scrollHeight, 可見高: e.clientHeight }; });
    if (!(await scrollCheck('開頭第二頁', '#load'))) untested('開頭第二頁的捲動', `轉向後內容沒有超出畫面，量不到：內容高 ${lo.內容高}、可見高 ${lo.可見高}`); }

  await t.solo(p); await settle([p]);
  const stickState = () => p.evaluate(() => ({ pc: document.getElementById('root').classList.contains('pc'), L: __G.stick.L && [__G.stick.L.x, __G.stick.L.y], R: __G.stick.R && [__G.stick.R.x, __G.stick.R.y], 左搖桿顯示: getComputedStyle(document.getElementById('stickL')).display, 右搖桿顯示: getComputedStyle(document.getElementById('stickR')).display, 暫停: __G.paused }));
  // 在畫面座標裡找一個手指按下去真的會按到搖桿區的點
  const zonePoint = async (r, id, cands) => { for (const [x, y] of cands) { const [sx, sy] = pos(r, x, y); if (await p.evaluate(a => document.elementFromPoint(a[0], a[1])?.id === a[2], [sx, sy, id])) return [x, y]; } return null; };
  // 世界座標裡的一段位移，在玩家看到的畫面上是往哪個方向（x 往右為正、y 往下為正，長度 1）
  const onScreen = (a, b) => p.evaluate(([a, b]) => { const c = __G.cam, v = c.position.clone(), A = v.clone().set(a[0], 0, a[1]).project(c), B = v.clone().set(b[0], 0, b[1]).project(c), dx = (B.x - A.x) * (c.right - c.left) / (c.top - c.bottom), dy = -(B.y - A.y), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }, [a, b]);
  const DIRS = [['上', 0, -1], ['下', 0, 1], ['左', -1, 0], ['右', 1, 0]];

  async function suite(label) {
    const r = await rot();
    // 搖桿
    const lp = await zonePoint(r, 'lz', [[150, 230], [120, 200], [200, 180]]), rp = await zonePoint(r, 'rz', [[560, 170], [520, 150], [600, 120], [480, 200]]);
    t.check(!!lp && !!rp, `${label}：畫面左半按得到左搖桿區、右半按得到右搖桿區`, { 轉向: r, 左: lp, 右: rp });
    if (!lp || !rp) return;
    { const [sx, sy] = pos(r, ...lp); await touch('touchStart', [[sx, sy]]); await until(p, () => !!__G.stick.L, null, 5000); const s = await stickState();
      for (let i = 1; i <= 4; i++) { await pace(); await touch('touchMove', [[sx + i * 6, sy + i * 6]]); } await touch('touchEnd', []); await until(p, () => !__G.stick.L, null, 5000);   // 拖一小段再放開（一般用搖桿的方式；按下馬上放開的「輕點」是另一回事，不在這一項）
      t.check(!s.pc && !!s.L && s.左搖桿顯示 === 'block', `${label}：是觸控模式，手指按下去左搖桿出現`, { 手指在螢幕上: [sx, sy], ...s }); }
    for (const [name, lx, ly] of DIRS) {
      await p.evaluate(() => __G.tp(13.5, 9.5)); const a = await p.evaluate(() => [__G.P.x, __G.P.z]);
      const [sx, sy] = pos(r, ...lp), [mx, my] = dir(r, lx * 60, ly * 60);
      await touch('touchStart', [[sx, sy]]); for (let i = 1; i <= 6; i++) { await pace(); await touch('touchMove', [[sx + mx * i / 6, sy + my * i / 6]]); }
      const moved = await until(p, a => Math.hypot(__G.P.x - a[0], __G.P.z - a[1]) > .3, a, 15000);
      const b = await p.evaluate(() => [__G.P.x, __G.P.z]), s = await stickState(), d = await onScreen(a, b); await touch('touchEnd', []);
      const dot = d[0] * lx + d[1] * ly;
      t.check(moved && dot > .7, `${label}：左搖桿往${name}推，人物在畫面上往${name}走`, { 轉向: r, 手指在螢幕上滑: [mx, my], 搖桿讀到: s.L && s.L.map(rnd), 人物從: a.map(rnd), 走到: b.map(rnd), 在畫面上的方向: d.map(rnd), 期望方向: [lx, ly],
        判讀: !s.L ? '搖桿沒有收到手指' : !moved ? '搖桿有讀到但人物沒移動（可能被牆擋住或遊戲暫停）' : dot > .7 ? '正常' : dot < -.7 ? '方向相反' : '方向差了 90 度左右' });
      await until(p, () => !__G.stick.L, null, 5000);
    }
    for (const [name, lx, ly] of DIRS) {
      await p.evaluate(() => { __G.tp(13.5, 9.5); __G.aim.rx = __G.aim.rz = 0; });
      const [sx, sy] = pos(r, ...rp), [mx, my] = dir(r, lx * 60, ly * 60);
      await touch('touchStart', [[sx, sy]]); for (let i = 1; i <= 6; i++) { await pace(); await touch('touchMove', [[sx + mx * i / 6, sy + my * i / 6]]); }
      const got = await until(p, () => Math.hypot(__G.aim.rx, __G.aim.rz) > .9, null, 15000);
      const g = await p.evaluate(() => ({ P: [__G.P.x, __G.P.z], aim: [__G.aim.rx, __G.aim.rz], on: __G.aim.on })), s = await stickState(), d = await onScreen(g.P, [g.P[0] + g.aim[0] * 2, g.P[1] + g.aim[1] * 2]);
      for (let i = 5; i >= 0; i--) { await pace(); await touch('touchMove', [[sx + mx * i / 6, sy + my * i / 6]]); }   // 拖回中心再放開＝取消射擊，不開槍
      await until(p, () => __G.stick.R && Math.hypot(__G.stick.R.x, __G.stick.R.y) < .2, null, 5000); await touch('touchEnd', []);
      const dot = d[0] * lx + d[1] * ly;
      t.check(got && g.on && dot > .7, `${label}：右搖桿往${name}推，瞄準方向在畫面上是往${name}`, { 轉向: r, 手指在螢幕上滑: [mx, my], 搖桿讀到: s.R && s.R.map(rnd), 瞄準中: g.on, 瞄準方向: g.aim.map(rnd), 在畫面上的方向: d.map(rnd), 期望方向: [lx, ly],
        判讀: !s.R ? '搖桿沒有收到手指' : !got ? '搖桿有讀到但瞄準方向沒更新' : dot > .7 ? '正常' : dot < -.7 ? '方向相反' : '方向差了 90 度左右' });
      await until(p, () => !__G.stick.R, null, 5000);
    }
    // 點按：背包鈕、關閉鈕
    { const at = await tap('bBag'), opened = await until(p, () => !document.getElementById('bag').hidden, null, 5000);
      t.check(opened, `${label}：手指點背包鈕，背包打開`, { 轉向: r, 手指在螢幕上: at, 那個位置的元素: await p.evaluate(a => { const e = document.elementFromPoint(a[0], a[1]); return e && (e.id || e.className); }, at), 判讀: opened ? '正常' : '點了但背包沒開' });
      const at2 = await tap('bagX'), closed = await until(p, () => document.getElementById('bag').hidden, null, 5000);
      t.check(closed, `${label}：手指點關閉鈕，背包關上`, { 轉向: r, 手指在螢幕上: at2, 那個位置的元素: await p.evaluate(a => { const e = document.elementFromPoint(a[0], a[1]); return e && (e.id || e.className); }, at2), 判讀: closed ? '正常' : '點了但背包沒關' }); }
    // 點按：互動鈕調查、卡片的「繼續」
    { let si = -1; const want = () => /^(搜索|再看一次)/.test(document.getElementById('bAct').textContent);
      for (const i of await p.evaluate(() => __G.spots.map((s, i) => s.text ? i : -1).filter(i => i >= 0))) { if (!(await besideSpot(p, i))) continue; if (await until(p, want, null, 3000)) { si = i; break; } }
      let open = false; if (si >= 0) { await tap('bAct'); open = await until(p, () => !document.getElementById('card').hidden, null, 60000); }
      t.check(open, `${label}：手指點互動鈕調查，跳出文字卡片`, { 轉向: r, 搜索點: si, 互動鈕: await p.textContent('#bAct'), 搜索中: await p.evaluate(() => !!__G.srch) });
      if (open) {
        await tap('cx'); const shut = await until(p, () => document.getElementById('card').hidden, null, 5000);
        t.check(shut, `${label}：手指點卡片的「繼續」，卡片關掉`, { 轉向: r }); } }
  }
  await suite('轉 90 度');
  { const at = await tap('mFlip'), ok = await until(p, () => document.getElementById('root').classList.contains('rotL'), null, 5000);
    t.check(ok, '手指點「翻轉」，畫面改成轉 -90 度', { 手指在螢幕上: at, root: await p.evaluate(() => document.getElementById('root').className) }); await settle([p]); }
  await suite('翻轉後（-90 度）');
});
