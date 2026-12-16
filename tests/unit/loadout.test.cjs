// 第二頁的開局物品與頭像（T-015）：底線檢查。清單、點數是暫定的，不寫死數值，只檢查規則
const assert = require('assert'), path = require('path'), esbuild = require('esbuild');
const load = f => { const code = esbuild.buildSync({ entryPoints: [path.resolve(__dirname, '../../src', f)], bundle: true, format: 'cjs', platform: 'node', write: false }).outputFiles[0].text;
  const mod = { exports: {} }; new Function('module', 'exports', 'require', code)(mod, mod.exports, require); return mod.exports; };
const B = load('build.js'), A = load('avatar.js'), G = load('gear.js');
let n = 0; const ok = (c, msg, v) => { assert(c, msg + (v !== undefined ? '：' + JSON.stringify(v) : '')); n++; };

// 清單本身
const ids = Object.keys(B.LOADOUT);
ok(ids.length > 0 && ids.every(k => G.ITEMS[k]), '開局物品清單裡的每一樣都是遊戲裡有的道具', ids.filter(k => !G.ITEMS[k]));
ok(ids.every(k => !G.WPN[k] && G.ITEMS[k].cat !== 'firearm' && G.ITEMS[k].cat !== 'ammunition'), '不能帶槍、不能帶子彈', ids.filter(k => G.WPN[k]));
ok(!ids.includes('fieldKnife') && !ids.includes('championKnuckles'), '角色專武（野戰軍刀、冠軍指虎）不能帶');
ok(ids.every(k => [1, 2, 3].includes(B.LOADOUT[k].c)), '每件 1～3 點');
// 加減與上限
const reset = () => { for (const k of Object.keys(B.CB.items)) delete B.CB.items[k]; };
reset(); const one = ids.find(k => B.LOADOUT[k].c === 1);
ok(!B.bumpItem(one, -1) && B.bumpItem(one, 1) && B.CB.items[one] === 1 && B.loadUsed(B.CB) === 1, '加一個：點數照算；本來是 0 不能再減');
for (let i = 0; i < 9; i++) B.bumpItem(one, 1);
ok(B.CB.items[one] === B.LOADOUT_MAX, `同一項最多 ${B.LOADOUT_MAX} 個`, B.CB.items);
for (const k of ids) for (let i = 0; i < 9; i++) B.bumpItem(k, 1);
ok(B.loadUsed(B.CB) <= B.LOADOUT_PTS && B.loadUsed(B.CB) > 0, '怎麼加都不會超過總點數', B.loadUsed(B.CB));
ok(B.loadout().every(([k, q]) => B.LOADOUT[k] && q >= 1 && q <= B.LOADOUT_MAX) && B.loadout().length === Object.keys(B.CB.items).length, 'loadout() 給出要放進背包的清單');
ok(B.bumpItem(one, -1) && !B.bumpItem('pistol', 1) && !B.bumpItem('不存在', 1), '可以減回去；清單外的東西加不了');
reset();
// 存在裝置上的資料整理
const nz = B.normalize({ name: '甲', st: { str: 2 }, items: { [one]: 2, pistol: 1, opener: 1, 不存在: 3, [ids[1]]: 99, [ids[2]]: -1 } });
ok(JSON.stringify(nz.items) === JSON.stringify({ [one]: 2 }) && nz.st.str === 2 && nz.name === '甲', '讀回來時只留清單裡有的、數量合法的；名字與屬性不受影響', nz);
const over = {}; for (const k of ids) over[k] = B.LOADOUT_MAX;
ok(Object.keys(B.normalize({ items: over }).items).length === 0, '總點數超過上限（被改過的資料）：物品全部清掉');
ok(JSON.stringify(B.normalize({ name: '舊', st: { con: 1 } }).items) === '{}' && JSON.stringify(B.normalize(null).items) === '{}', '舊版沒有物品欄的角色資料：當成沒帶東西，不會壞');

// 頭像
const good = 'data:image/jpeg;base64,' + 'A'.repeat(200);
ok(A.avOk(good) && A.avOk('data:image/png;base64,AAAA') && A.avOk('data:image/webp;base64,AAAA'), '頭像：合法的圖片資料');
ok(!A.avOk('') && !A.avOk(null) && !A.avOk(123) && !A.avOk('http://example.com/a.png') && !A.avOk('data:text/html;base64,AAAA') && !A.avOk('data:image/svg+xml;base64,AAAA') && !A.avOk('data:image/jpeg;base64,AA"onerror="x') && !A.avOk('data:image/jpeg;base64,' + 'A'.repeat(30000)), '頭像：網址、別種格式、夾了引號、太大的都不收（別人送來的也用同一個檢查）');
A.setPeer('p1', good); A.setPeer('p2', '<img>'); ok(A.AV.peers.get('p1') === good && !A.AV.peers.has('p2'), '別人的頭像：合法才記下來');
A.setPeer('p1', null); ok(!A.AV.peers.has('p1'), '別人的頭像：送 null 就拿掉');
ok(A.avHtml(good, '甲').includes('<img') && A.avHtml(null, '<b>').includes('&lt;') && !A.avHtml(null, '<b>').includes('<b>') && A.avHtml('javascript:1', '乙').includes('乙'), '頭像的 HTML：有圖放圖；沒有或不合法就放名字的第一個字（會轉成安全的字）');
console.log(`✓ loadout：${n} 項通過`);
