// 開頭畫面與第二頁：三處版本號、第二頁（主頁、建立倖存者、加入房間、設定、開房間）、儲存功能被擋住
// 2026-12-16 從 solo.cjs 拆出來（HANDOFF T-036：solo 單獨一支在 GitHub 測試機上要 7～10 分鐘）。每一項都自己開新分頁，不靠 solo 的遊戲狀態。
const { run, until } = require('../helpers/game.cjs');
run('開頭畫面與第二頁', async t => {
  // 版本號三處（開頭第一頁右下角、第二頁標題列、遊戲中左下角）：文字相同、是「v版本・Build 號・目前 commit 前 7 碼」；遊戲中的不壓到其他介面（主人 2026-12-11；2026-12-15 改格式、第二頁移到標題列）
  { const head = require('child_process').execSync('git rev-parse --short=7 HEAD', { encoding: 'utf8' }).trim(), fs = require('fs');
    // 截圖是給人看的，不是判斷對錯：加 ZC_SHOT=1 才拍（GitHub 測試機軟體繪圖，1280×720 的截圖 30 秒拍不出來，2026-12-11 因此整支測試中斷）
    const shot = async (q, name) => { if (process.env.ZC_SHOT !== '1') return; fs.mkdirSync('test-results', { recursive: true }); await q.screenshot({ path: `test-results/${name}.png`, timeout: 120000 }); };
    // 看得到：有顯示、不透明度大於 0、整個在畫面內
    const seen = (q, sel) => q.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { text: e.textContent.replace(/^版本\s*/, ''), ok: c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > 0 && r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }, sel);
    for (const [w, h] of [[844, 390], [1280, 720]]) {
      const tag = `${w}×${h}`, c = await t.newContext({ width: w, height: h }), q = await c.newPage(); q.on('pageerror', e => t.errs.push(e.message));
      await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 });
      const v1 = await seen(q, '#load > .ver'); await shot(q, `ver-${w}x${h}-1-gate1`);
      await q.click('#enterNoFs'); await q.waitForSelector('#gver', { timeout: 10000 });
      const g2 = await q.evaluate(() => document.getElementById('gate1').hidden && !document.getElementById('gate2').hidden), v2 = await seen(q, '#gver'), v2b = await seen(q, '#load > .ver');
      await shot(q, `ver-${w}x${h}-2-gate2`);
      await t.solo(q); await until(q, () => document.getElementById('ammo').getBoundingClientRect().width > 0, null, 10000);
      const v3 = await seen(q, '#hver'); await shot(q, `ver-${w}x${h}-3-game`);
      t.check(v1 && v1.ok && new RegExp(`^v\\d+\\.\\d+\\.\\d+・Build \\d+・${head}$`).test(v1.text), `${tag}：開頭第一頁右下角看得到版本號（v版本・Build 號・目前 commit 前 7 碼）`, [v1, head]);
      t.check(g2 && v2 && v2.ok && v2.text === v1.text, `${tag}：換到第二頁，標題列右上看得到版本號，文字相同`, [g2, v2]);
      t.check(v2b && !v2b.ok, `${tag}：第二頁右下角的版本號藏起來（不重複）`, v2b);
      t.check(v3 && v3.ok && v3.text === v1.text, `${tag}：遊戲中左下角看得到版本號，文字相同`, v3);
      const lay = await q.evaluate(() => { const v = document.getElementById('hver').getBoundingClientRect(), bad = [], got = [];
        for (const sel of ['#btns button', '#ammo', '#tl', '#hl']) for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; got.push(e.id); if (r.left < v.right && v.left < r.right && r.top < v.bottom && v.top < r.bottom) bad.push(e.id); }
        return { bad, got, sticks: [...document.querySelectorAll('.stick')].map(s => getComputedStyle(s).display), v: [v.left, v.top, v.right, v.bottom].map(Math.round) }; });
      t.check(!lay.bad.length && ['bAct', 'bSwap', 'bRel', 'bSneak', 'bBag', 'ammo', 'tl'].every(id => lay.got.includes(id)), `${tag}：遊戲中的版本號不壓到按鈕、彈藥欄、左上狀態列、左下提示`, lay);
      t.check(lay.sticks.every(d => d === 'none') && v3 && v3.ok, `${tag}：放開搖桿時版本號看得到`, lay);
      await c.close();
    } }
  // 第二頁（T-015，主人 2026-12-15：版面與流程全部照文字版，沒有的拿掉）：主頁、建立倖存者、加入房間的數字鍵盤、主頁的設定、遊玩次數
  { const c = await t.newContext(), q = await c.newPage(); q.on('pageerror', e => t.errs.push(e.message));
    const open = async () => { await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 }); };
    const views = () => q.evaluate(() => ['ghome', 'gcreate', 'gjoin', 'glob'].filter(id => !document.getElementById(id).hidden).join());
    await open();
    const home = await q.evaluate(() => ({ cats: [...document.querySelectorAll('#ghome .hcat')].map(b => [b.dataset.cat, b.disabled, b.querySelector('em')?.textContent || '']), foot: [...document.querySelectorAll('#ghome .hfoot button')].map(b => [b.firstChild.textContent, b.disabled]), runs: document.getElementById('gRuns').textContent, shard: document.getElementById('gShard').textContent,
      fit: [...document.querySelectorAll('#ghome .hcat,#ghome .hfoot button,#gAv,#gver')].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }) }));
    t.check(JSON.stringify(home.cats) === JSON.stringify([['custom', false, ''], ['story', true, '尚未開放'], ['guest', true, '尚未開放']]) && await views() === 'ghome', '第二頁主頁：倖存者能按，劇情角色、訪客停用並寫「尚未開放」', home);
    t.check(JSON.stringify(home.foot) === JSON.stringify([['頭像', false], ['開房間', false], ['加入房間', false], ['收藏與解鎖', true], ['設定', false]]), '第二頁主頁：底下一列照文字版的順序（頭像、開房間、加入房間、收藏與解鎖、設定），還沒有的停用（頭像 2026-12-16 做好了，可以按）', home.foot);
    t.check(home.fit && home.runs === '0' && home.shard === '0', '第二頁主頁：三張卡、底下一列、版本號都在畫面內；新裝置的遊玩次數與碎片是 0', home);
    await q.click('#ghome [data-g="set"]'); const setOk = await q.evaluate(() => { const x = document.getElementById('setX'), r = x.getBoundingClientRect(); return !document.getElementById('set').hidden && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x; });
    await q.click('#setX'); t.check(setOk && await q.evaluate(() => document.getElementById('set').hidden), '第二頁主頁：設定打得開、「關閉」按得到（沒有被開頭畫面蓋住），關得掉');
    // 設定裡照文字版搬過來的：音效開關、製作與授權；回到選單只有遊戲中才出現
    await q.click('#ghome [data-g="set"]');
    const s1 = await q.evaluate(() => { const r = {}; r.quit = document.getElementById('sQuit').hidden; document.getElementById('mSfx').click(); r.off = [__G.sfxState(), document.getElementById('mSfx').textContent].join(); document.getElementById('mSfx').click(); r.on = [__G.sfxState(), document.getElementById('mSfx').textContent].join();
      document.getElementById('sCred').click(); const c = document.getElementById('setC'); r.cred = !c.hidden && document.getElementById('setB').hidden && document.getElementById('setT').textContent === '製作與授權' && /Kevin MacLeod/.test(c.textContent) && /three\.js/.test(c.textContent);
      document.getElementById('setBack').click(); r.back = c.hidden && !document.getElementById('setB').hidden && document.getElementById('setT').textContent === '設定'; return r; });
    await q.click('#setX');
    t.check(s1.quit && s1.off === 'false,關' && s1.on === 'true,開' && s1.cred && s1.back, '設定（主頁打開）：音效可以開關；「製作與授權」點得進去、有要署名的作者、「← 回設定」回得來；還沒開始遊戲時沒有「回到選單」', s1);
    // 加入房間：數字鍵盤
    const jr = () => q.evaluate(() => [document.getElementById('mpCode').textContent, document.getElementById('mpGo').disabled].join());
    await q.click('#mpJoin'); const j0 = await jr();
    for (const d of '12345') await q.click(`#mpKeys [data-key="${d}"]`); const j1 = await jr();
    await q.click('#gjoin [data-key="del"]'); const j2 = await jr(), vj = await views();
    await q.click('#gback');
    t.check(vj === 'gjoin' && j0 === '____,true' && j1 === '1234,false' && j2 === '123_,true' && await views() === 'ghome', '加入房間頁：數字鍵盤輸入房號，最多四位、滿四位才能按「加入」，「刪除」退一位，「返回」回主頁', [vj, j0, j1, j2]);
    // 建立倖存者：名字、屬性配點（8 點、每項最高 5）
    await q.click('#ghome [data-cat="custom"]'); const tabs = await q.evaluate(() => [...document.querySelectorAll('#gcreate .ctabs button')].map(b => b.textContent));
    // 頭像（T-015，2026-12-16）：選一張圖片 → 主頁換成圖片、多一顆「移除」、存在裝置上；不是圖片會提示
    await q.click('#cBack');
    { const png = await q.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#2a6'; x.fillRect(0, 0, 240, 160); x.fillStyle = '#c33'; x.fillRect(90, 50, 60, 60); return c.toDataURL('image/png').split(',')[1]; });
      await q.setInputFiles('#gAvFile', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      const got = await until(q, () => !!document.querySelector('#gAv.pic img') && !!document.querySelector('#ghome [data-g="avdel"]'), null, 15000);
      const av = await q.evaluate(() => { const s = localStorage.getItem('zc-rt-avatar') || ''; return { 存了: s.startsWith('data:image/jpeg;base64,') && s.length < 9100, 在畫面內: [...document.querySelectorAll('#ghome .hfoot button,#gAv')].every(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }) }; });
      t.check(got && av.存了 && av.在畫面內, '頭像：選圖片後主頁換成圖片、多一顆「移除」，縮小後存在這台裝置，底下一列沒有超出畫面', av);
      await q.setInputFiles('#gAvFile', { name: 'b.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
      t.check(await until(q, () => !document.getElementById('gtoast').hidden && document.getElementById('gtoast').textContent === '請選擇圖片檔。', null, 10000) && await q.evaluate(() => !!document.querySelector('#gAv.pic img')), '頭像：選到不是圖片的檔案會提示，原本的頭像還在'); }
    await q.click('#ghome [data-cat="custom"]');
    await q.fill('#cname', '測試員'); await q.click('#gcreate [data-ctab="st"]');
    const plus = k => q.evaluate(k => { const b = document.querySelector(`#gcreate [data-st="${k}"][data-d="1"]`); if (!b.disabled) b.click(); }, k);
    for (let i = 0; i < 6; i++) await plus('con'); for (let i = 0; i < 4; i++) await plus('str');
    const cr = await q.evaluate(() => ({ st: { ...__G.BD.CB.st }, foot: document.querySelector('#gcreate .cfoot').textContent, plus: [...document.querySelectorAll('#gcreate [data-d="1"]')].every(b => b.disabled), next: document.getElementById('go').textContent }));
    // 物品分頁（T-015，2026-12-16）：用點數挑開局帶的東西
    await q.click('#gcreate [data-ctab="ld"]');
    const ld = await q.evaluate(() => { const B = __G.BD, ids = Object.keys(B.LOADOUT), one = ids.find(k => B.LOADOUT[k].c === 1), two = ids.find(k => B.LOADOUT[k].c === 2 && __G.MELEE[k]); const hit = (k, d) => document.querySelector(`#gcreate [data-ld="${k}"][data-d="${d}"]`).click();
      for (let i = 0; i < 5; i++) { const b = document.querySelector(`#gcreate [data-ld="${one}"][data-d="1"]`); if (!b.disabled) b.click(); } hit(two, 1);
      return { one, two, items: { ...B.CB.items }, 滿三個不能再加: document.querySelector(`#gcreate [data-ld="${one}"][data-d="1"]`).disabled, foot: document.querySelector('#gcreate .cfoot').textContent, 剩: B.LOADOUT_PTS - B.loadUsed(B.CB), 存了: JSON.parse(localStorage.getItem('zc-rt-build')).items }; });
    t.check(ld.items[ld.one] === 3 && ld.items[ld.two] === 1 && ld.滿三個不能再加 && ld.foot.includes(`物品點數 剩 ${ld.剩}／10`) && JSON.stringify(ld.存了) === JSON.stringify(ld.items), '建立倖存者・物品：按「＋」加進清單、同一項最多 3 個、底下顯示剩餘點數，選的東西存在這台裝置', ld);
    t.check(tabs.join() === '角色,屬性,物品' && cr.st.con === 5 && cr.st.str === 3 && cr.plus && cr.foot.includes('剩 0／8') && cr.foot.includes('生命 250') && cr.next === '下一步', '建立倖存者：分頁是角色、屬性、物品（物品 2026-12-16 加的）；每項最高 5、總共 8 點，用完「＋」全部停用；底下顯示剩餘點數與生命', [tabs, cr]);
    await q.click('#go'); await until(q, () => !document.getElementById('load') && __G.gt > .1, null, 60000);
    const inGame = await q.evaluate(() => { const s = document.getElementById('set'); return { set: s.hidden && !s.classList.contains('top') && s.parentNode === document.getElementById('bag').parentNode, mhp: __G.P.mhp, con: __G.ST.CHAR.attr.con, str: __G.ST.CHAR.attr.str }; });
    { const bag = await q.evaluate(() => ({ items: Object.fromEntries(__G.INV.items.map(i => [i.id, i.n])), melee: __G.INV.melee, 頭像: document.getElementById('face').classList.contains('pic') && document.getElementById('face').src.startsWith('data:image/jpeg') }));
      t.check(bag.items[ld.one] === 3 && bag.items[ld.two] === 1 && bag.melee === ld.two && bag.items.fal === 1 && bag.頭像, '開始新的一局：背包裡有選的物品（原本的開局裝備也還在），帶的近戰武器直接拿在手上，左上角是自己的頭像', bag); }
    t.check(inGame.set && inGame.mhp === 250 && inGame.con === 5 && inGame.str === 3, '按「下一步」開始單人：配的點數生效（體質 5 → 生命 250），設定頁回到遊戲介面那一層', inGame);
    const s2 = await q.evaluate(() => { document.getElementById('tSet').click(); const b = document.getElementById('sQuit'), r = { 有: !b.hidden, 字: b.textContent, 說明: !document.getElementById('sQuitN').hidden }; document.getElementById('setX').click(); return r; });
    t.check(s2.有 && s2.字 === '回到選單' && s2.說明, '設定（遊戲中打開）：有「回到選單」，旁邊寫明這一局的進度會消失', s2);
    await open(); const again = await q.evaluate(() => ({ runs: document.getElementById('gRuns').textContent, name: __G.BD.CB.name, con: __G.BD.CB.st.con }));
    t.check(again.runs === '1' && again.name === '測試員' && again.con === 5, '重新開啟網頁：遊玩次數變成 1，名字與配點留在這台裝置', again);
    // 房間頁（測試用的同瀏覽器連線 ?net=bc，不碰正式 Firebase）：開房間、修改角色後名字同步到名單、離開回主頁、可以再開一次
    await q.goto(t.url + 'index.html?net=bc', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 });
    // 按了開房間、還在連線的時候馬上按倖存者：不能進建立倖存者（否則會變成單人在玩、房間卻開著；PR #38 審查）
    const race = await q.evaluate(() => { document.getElementById('mpHost').click(); const b = __G.mpBusy(); document.querySelector('#ghome [data-cat="custom"]').click(); document.getElementById('mpJoin').click(); return { 連線中: b, 沒進建角: document.getElementById('gcreate').hidden, 沒進加入: document.getElementById('gjoin').hidden }; });
    await q.waitForSelector('#mpBox .mpc b', { timeout: 15000 });
    const inRoom = await q.evaluate(() => { document.querySelector('#ghome [data-cat="custom"]').click(); document.getElementById('mpJoin').click(); document.getElementById('mpHost').click(); return { 在房間: __G.mpBusy() && !!__G.MP.net, 沒進建角: document.getElementById('gcreate').hidden, 沒進加入: document.getElementById('gjoin').hidden, 還在房間頁: !document.getElementById('glob').hidden }; });
    t.check(race.連線中 && race.沒進建角 && race.沒進加入 && inRoom.在房間 && inRoom.沒進建角 && inRoom.沒進加入 && inRoom.還在房間頁, '開房間連線中、以及人在房間裡的時候：按倖存者、加入房間、開房間都沒有反應', [race, inRoom]);
    const lob = await q.evaluate(() => ({ v: !document.getElementById('glob').hidden, role: document.getElementById('mpRole').textContent, code: /^\d{4}$/.test(document.querySelector('#mpBox .mpc b').textContent), rows: [...document.querySelectorAll('#mpBox .mpp b')].map(b => b.textContent), start: document.getElementById('mpStart').textContent, none: !/難度|倒數|準備/.test(document.getElementById('glob').textContent) }));
    t.check(lob.v && lob.role === '你是房主' && lob.code && lob.rows.join() === '測試員（你）' && lob.start === '開始（1 人）' && lob.none, '房間頁：四位房號、名單有自己（建立倖存者時取的名字）、房主有「開始（1 人）」，沒有難度、倒數、準備', lob);
    await q.click('#mpEdit'); const ed = await q.evaluate(() => ({ v: !document.getElementById('gcreate').hidden, room: document.querySelector('#gcreate .shard').textContent, done: document.getElementById('go').textContent }));
    await q.fill('#cname', '改名了'); const live = await until(q, () => __G.MP.net.roster.some(x => x.me && x.name === '改名了'), null, 15000);   // 還沒按「完成」名字就已經同步（房主可能先按開始）
    await q.click('#go');
    const renamed = await until(q, () => !document.getElementById('glob').hidden && [...document.querySelectorAll('#mpBox .mpp b')].some(b => b.textContent === '改名了（你）'), null, 15000);
    t.check(ed.v && /^房間 \d{4}（房主）$/.test(ed.room) && ed.done === '完成' && renamed, '房間頁「修改角色」：進建立倖存者（右上寫房號、按鈕寫「完成」），改完回房間，名單上的名字跟著變', [ed, renamed]);
    t.check(live, '房間頁「修改角色」：名字一改就同步給其他人，不用等按「完成」', live);
    await q.click('#mpLeave'); const left = await until(q, () => !document.getElementById('ghome').hidden && !__G.MP.net && !__G.MP.on && __G.MP.name === '' && !__G.mpBusy(), null, 10000);
    await q.click('#mpHost'); const again2 = await q.waitForSelector('#glob:not([hidden]) #mpStart', { timeout: 15000 }).then(() => true, () => false);
    t.check(left && again2, '房間頁「離開」：回到主頁、連線收掉；可以再開一次房間', [left, again2]);
    // 連線一直沒有回應（資料庫連不上）：連線中主頁先鎖住、提示一直留著、設定還能按；時間到就解除、顯示連不上，單人照樣能玩（PR #38 第二次審查）
    await q.click('#mpLeave'); await until(q, () => !document.getElementById('ghome').hidden && !__G.mpBusy(), null, 10000);
    const hang = await q.evaluate(() => new Promise(res => { const T = __G.mpTest, o = T.open; T.open = () => new Promise(() => { }); T.tmo = 1500; document.getElementById('mpHost').click();
      const tip = document.getElementById('gtoast'), set = document.querySelector('#ghome [data-g="set"]'), r = { 連線中: __G.mpBusy(), 鎖住: document.getElementById('ghome').classList.contains('wait'), 提示: tip.textContent, 設定能按: getComputedStyle(set).pointerEvents !== 'none' };
      setTimeout(() => { r.一秒後提示還在 = !tip.hidden; }, 1000);
      const t0 = performance.now(), f = () => (!__G.mpBusy() || performance.now() - t0 > 20000) ? (T.open = o, T.tmo = 15000, res(Object.assign(r, { 解除了: !__G.mpBusy(), 不鎖了: !document.getElementById('ghome').classList.contains('wait'), 後來的提示: tip.hidden ? '' : tip.textContent, 沒有連線: !__G.MP.net }))) : setTimeout(f, 50); f(); }));
    await q.click('#ghome [data-cat="custom"]'); const canSolo = await q.evaluate(() => !document.getElementById('gcreate').hidden);
    t.check(hang.連線中 && hang.鎖住 && hang.提示 === '開房間中……' && hang.一秒後提示還在 && hang.設定能按 && hang.解除了 && hang.不鎖了 && hang.沒有連線 && /連不上/.test(hang.後來的提示) && canSolo, '連線一直沒回應：連線中提示留著、設定還能按；時間到解除鎖定並顯示連不上，之後可以進建立倖存者玩單人', [hang, canSolo]);
    await c.close(); }
  // 瀏覽器擋住儲存功能（localStorage 一讀就出錯）：第二頁照樣出來、沒有程式錯誤，遊玩次數顯示 0（PR #38 審查）
  { const c = await t.newContext(), q = await c.newPage(), errs = []; q.on('pageerror', e => errs.push(e.message));
    await q.addInitScript(() => { Storage.prototype.getItem = () => { throw new Error('denied'); }; Storage.prototype.setItem = () => { throw new Error('denied'); }; });
    await q.goto(t.url + 'index.html', { timeout: 120000 }); await q.waitForSelector('#enterNoFs:not([disabled])', { timeout: 90000 }); await q.click('#enterNoFs'); await q.waitForSelector('#ghome .hcat', { timeout: 10000 });
    const r = await q.evaluate(() => ({ runs: document.getElementById('gRuns').textContent, home: !document.getElementById('ghome').hidden }));
    t.check(!errs.length && r.home && r.runs === '0', '儲存功能被擋住時：第二頁照樣出來、沒有程式錯誤，遊玩次數顯示 0', [errs, r]);
    await c.close(); }
});
