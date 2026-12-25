// 旅館六層的細節：門、窗、開口、家具、敵人、調查文字。格局（房間矩形）在 plan.cjs。
// 座標都是 0 起算的格子（牆線座標，見 gen.cjs 開頭說明）。
// 2026-12-11 主人定案的全新設計（docs/DESIGN.md「旅館」）：開場是爆發後第 4 天；文字沒有發光提示、不寫「之後再來」。
// 註解裡的 3-01、2-06 這類編號是定案時調查文字清單的編號。

/* ---------- 小工具 ---------- */
const R = (rect) => ({ ix0: rect[0] + 1, iy0: rect[1] + 1, ix1: rect[0] + rect[2] - 1, iy1: rect[1] + rect[3] - 1 });
const T = (text, rewards) => ({ text, rewards: rewards || [] });
const rw = (kind, quantity = 1, extra) => ({ kind, quantity, ...(extra || {}) });
const LOCK = {
  guest: '門鎖著。讀卡的小燈不亮。',
  staff: '「員工專用」。門邊的讀卡機沒有亮。',
  lift: '電梯門關著，縫太窄，手指伸不進去。',
};
// 客房（主人 2026-12-17：家具擺放要有邏輯、要貼著牆）：照真的客房分區——
//   進門是門口走道，旁邊隔出浴室（浴缸、馬桶、洗手台）；裡面靠窗是臥房：床頭靠側牆、兩邊床頭櫃，對面牆是電視書桌和迷你吧，衣櫃靠浴室的隔間牆，窗邊一組單人椅和茶几。
// 座標 (a, b)：a＝離「浴室那一側」牆線多遠、b＝離「有門那面牆」牆線多遠（單位是格，可以有小數）；門在左邊的房間自動左右翻過來。
// px、pz 是家具中心，face 是背面朝哪邊；flush（預設）由 world.js 照模型實際大小貼齊那一面牆，free 不貼牆。at 是它算在哪一格（地圖檢查、互動用）。
// 回傳 { objects, walls, floors, doors }；互動物件的先後順序固定：床頭櫃、衣櫃、書桌、迷你吧、行李、浴室（存檔照順序記「搜過了沒」）。
function suite(rect, side, door, t = {}, opt = {}) {
  const [rx, ry, w, h] = rect, num = opt.num, dl = door[0] - rx, flip = dl < w / 2, split = opt.split || w, Hb = h - 4, out = [];
  const X = a => rx + .5 + (flip ? w - a : a), Z = b => side === 'N' ? ry + .5 + b : ry + h + .5 - b;
  const D = { left: flip ? 'E' : 'W', right: flip ? 'W' : 'E', door: side === 'N' ? 'N' : 'S', win: side === 'N' ? 'S' : 'N' };
  const cell = (a, b) => [Math.max(rx + 1, Math.min(rx + w - 1, Math.floor(X(a)))), Math.max(ry + 1, Math.min(ry + h - 1, Math.floor(Z(b))))];
  const put = (k, a, b, face, e = {}) => { const at = e.at || cell(a, b); out.push({ k, name: e.name || k, at, px: +X(a).toFixed(3), pz: +Z(b).toFixed(3), face: D[face], ...e }); };
  const S = split, n = s => ({ name: `${num} ${s}`, room: num }), bedAt = cell(.7, h - 1.25);
  put('bed', .7, h - 1.25, 'left', { ...n('床鋪'), at: [flip ? bedAt[0] - 1 : bedAt[0], bedAt[1]], w: 2, h: 1, head: D.left });
  put('nightstand', .25, h - 1.9, 'left', { ...n('床頭櫃'), ...(t.nightstand || {}) });
  put('wardrobe', 1.5, h - 3.7, 'door', { ...n('衣櫃'), at: cell(1.5, h - 2.9), ...(t.wardrobe || {}) });
  put('desk', S - .3, h - 1.6, 'right', { ...n('書桌'), at: cell(S - .9, h - 1.6), ...(t.desk || {}) });
  put('chair', S - .56, h - 1.72, 'left', { name: '椅子', free: true, at: cell(S - .9, h - 1.72) });
  put('fridge', S - .3, h - .74, 'right', { ...n('迷你吧'), at: cell(S - .9, h - .74), ...(t.fridge || {}) });
  if (t.luggage) put('luggage', 2.4, h - 3.55, 'door', { ...n('行李'), free: true, at: cell(1.9, h - 2.9), ...t.luggage });
  put('sink', .3, Hb - .55, 'left', { name: `${num} 浴室`, ...(t.sink || {}) });
  // 以下都沒有調查文字
  put('nightstand', .25, h - .6, 'left', { name: '床頭櫃' });
  put('rug', S / 2 + .1, h - 1.7, 'door', { name: '地毯', free: true });
  put('armchair', S / 2 - .05, h - .42, 'win', { name: '單人椅', free: true });
  put('sidetable', S / 2 + .5, h - .42, 'win', { name: '茶几', free: true });
  put('tub', .55, .3, 'door', { name: '浴缸' });
  put('toilet', .3, Hb - 1.17, 'left', { name: '馬桶' });
  if (opt.split) {   // 套房：隔出臥房，外面是客廳
    put('sofa', S + .4, h - 1.4, 'left', { name: '沙發', at: cell(S + .9, h - 1.4) }); put('coffeetable', S + 1.25, h - 1.4, 'left', { name: '茶几', free: true, turn: 1 });
    put('rug', S + 1.35, h - 1.4, 'door', { name: '地毯', free: true, turn: 1 }); put('armchair', S + 2.35, h - 1.4, 'right', { name: '單人椅', free: true });
    put('floorlamp', S + .35, h - .4, 'win', { name: '立燈', free: true, at: cell(S + .9, h - .4) }); put('console', w - .3, h - 2.6, 'right', { name: '邊桌' }); put('plant', w - .4, h - .4, 'win', { name: '盆栽', free: true });
  }
  const cx = v => rx + (flip ? w - v : v), cz = v => side === 'N' ? ry + v : ry + h - v, box = (a0, b0, a1, b1) => { const x = [cx(a0), cx(a1)].sort((p, q) => p - q), z = [cz(b0), cz(b1)].sort((p, q) => p - q); return [x[0], z[0], x[1], z[1]]; };
  const walls = [box(2, 1, 2, Hb), box(1, Hb, 2, Hb)], floors = [box(1, 1, 1, Hb - 1).concat('tile')];
  if (opt.split) walls.push(box(2, Hb, S, Hb), box(S, Hb, S, Hb), box(S, Hb + 2, S, h - 1));
  return { objects: out, walls, floors, doors: [{ at: [cx(2), cz(Hb - 1)], name: `${num} 浴室門` }] };
}
const enemy = (at, id = 'infected', extra = {}) => ({ k: 'enemy', at, name: '感染者', enemyId: id, state: 'idle', ...extra });
const doc = (at, name, text, rewards, pos) => ({ k: 'document', at, name, ...T(text, rewards), ...(pos || {}) });   // pos：{ px, pz, py } 放在家具上（py：離地幾公尺）
const look = (at, name, text, rewards) => ({ k: 'investigation', at, name, ...T(text, rewards) });


const stairsBlocked = (at, name, blockText, w = 2, h = 2) => ({ k: 'stairs', at, w, h, name, blockText, variant: 'blocked' });
const span = (x0, y0, x1, y1) => { const r = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) r.push([x, y]); return r; };
const LIFT = [{ at: [21, 6], name: '電梯', locked: true, tough: 'iron', lockText: LOCK.lift }, { at: [23, 6], name: '電梯', locked: true, tough: 'iron', lockText: LOCK.lift }];
// 門打不打得破（主人 2026-12-17 定案，docs/DESIGN.md「打不打得破，看門就知道」）：
//   沒寫 tough＝木門、玻璃門，打得破；tough: 'iron'＝鐵門，打不破；'jam'＝木門但裡面用家具頂住，打不開；'wreck'＝卡死的。
//   near: [x, z]：門前面有大東西擋著、走不到門邊時，改用這一點算互動距離（1 樓的旋轉門）。
//   有劇情的門一定要寫 tough。who：裡面住著誰（201、206），inside：房間在門的哪一邊。
// 之後裡面的人和破門的後果做好，要讓 201、206 打得破：把 OCCUPIED 改成 ''，後果寫進 src/enemies.js 的 FORCED。
const OCCUPIED = 'jam';
// 只有模型的擺設：room 是房間的牆線矩形，px、pz 是中心，face 是背面朝哪邊；預設貼牆，free 不貼
const STEP = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] };
const inRoom = ([rx, ry, w, h]) => (mk, px, pz, face = 'N', e = {}) => {
  const [dx, dz] = e.free ? [0, 0] : STEP[face], cl = (v, a, b) => Math.max(a, Math.min(b, Math.floor(v)));
  return { k: 'prop', mk, name: mk, at: [cl(px + dx * .45, rx + 1, rx + w - 1), cl(pz + dz * .45, ry + 1, ry + h - 1)], px, pz, face, ...e };
};
// 改客房裡的某幾件：{ 名稱: 要改的欄位 }，改成 null 就是不放
const tweak = (s, num, t) => ({ ...s, objects: s.objects.flatMap(o => { const n = o.name.replace(num + ' ', ''); return !(n in t) ? [o] : t[n] ? [{ ...o, ...t[n] }] : []; }) });

/* ================= 3 樓：客房（起點） ================= */
// 每間客房：家具、浴室隔間（主人 2026-12-17）
const S3 = {
  312: suite([25, 15, 5, 7], 'N', [28, 15], {
      nightstand: T('床頭櫃上的鬧鐘螢幕是黑的，插頭還插著。旁邊排著四個空的礦泉水瓶和迷你吧最後一包花生的袋子。抽屜裡有旅館附的針線包，還有一卷繃帶。', [rw('bandage')]),   // 3-01
      fridge: T('迷你吧的門開著，燈不亮，裡面是常溫的。花生吃完了，架子最裡面還擠著一瓶礦泉水。', [rw('water')]),   // 飢渴（T-031）
      desk: T('桌上是你帶來的案件資料夾，律師證夾在封面上。一宗傷人案：被告幾個月前才做過再生治療，出院時一切正常。旁邊的住房指南攤開在逃生圖那一頁：這一層有三座樓梯，中間的主樓梯、西側逃生梯、東側員工梯。'),   // 3-03
    }, { num: '312' }),
  310: suite([20, 15, 5, 7], 'N', [21, 15], { sink: T('床沒有人睡過。浴室的門從外面被一張椅子頂著，椅子倒了。洗手台上有一盒拆開的止痛藥，少了大半。', [rw('painkiller')]),   // 3-06
      fridge: T('迷你吧沒有人動過：一罐可樂、一小包綜合堅果，都是常溫的。', [rw('cola'), rw('nuts')]) }, { num: '310' }),
  308: suite([15, 15, 5, 7], 'N', [19, 15], {
      luggage: T('兩個行李箱開著，衣服摺得很整齊。床上放著三本護照和一張租車單，取車時間是四天前的早上。'),   // 3-07
      fridge: T('迷你吧裡塞著從超市買來的東西：一瓶礦泉水、一大包洋芋片，收據還夾在袋子裡。', [rw('water'), rw('chips')]),
    }, { num: '308' }),
  306: suite([10, 15, 5, 7], 'N', [11, 15], {
      nightstand: T('便條紙壓在檯燈底下：「我去一樓拿車鑰匙。聽到我敲三下再開。」房門的門鏈還扣著。床單被撕成一條一條，打了結，沒有用上。', [rw('cloth')]),   // 3-08
      fridge: T('迷你吧被翻過，只剩一條能量棒卡在門邊的格子裡。', [rw('bar')]),
    }, { num: '306' }),
  304: suite([5, 15, 5, 7], 'N', [6, 15], { sink: T('迷你吧被搬空，空瓶在地上排成一排。浴缸放滿了水，水面浮著一層灰。鏡櫃裡有一包沒拆的急救敷料。', [rw('med')]) }, { num: '304' }   // 3-09
  ),
  301: suite([4, 6, 5, 6], 'S', [6, 12], { fridge: T('迷你吧裡有一瓶 1.5 公升的礦泉水，瓶蓋還封著。', [rw('water15')]) }, { num: '301' }),
  302: suite([0, 15, 5, 7], 'N', [3, 15], {}, { num: '302' }),
  303: suite([9, 6, 5, 6], 'S', [12, 12], {}, { num: '303' }),
  305: suite([30, 6, 6, 6], 'S', [32, 12], {}, { num: '305' }),
  314: suite([30, 15, 10, 7], 'N', [31, 15], {}, { num: '314', split: 5 }),
};
const F3 = {
  id: 'hotel_3f', plan: '3F', name: '旅館 3 樓', level: 3,
  floorOf: r => r.k === 'hall' ? 'carpet' : r.k === 'stair' || r.n.startsWith('製冰機') ? 'tile' : 'wood',
  open: [...span(20, 12, 24, 12), ...span(15, 12, 18, 12)],
  doors: [
    { at: [28, 15], name: '312 房門' },
    { at: [27, 12], name: '主樓梯的門', locked: true, tough: 'iron', lockText: '門把被腳踏車鎖纏了三圈，鎖頭扣在旁邊的消防栓箱上。門板上用口紅寫著：「下面都是　不要開」。' },
    { at: [32, 12], name: '305 房門', locked: true, lockText: LOCK.guest },
    { at: [36, 13], name: '員工專用', locked: true, tough: 'iron', lockText: LOCK.staff },
    { at: [31, 15], name: '314 套房', locked: true, tough: 'iron', lockText: '314 的門鎖跟別間不一樣，是數字鍵盤，沒有卡片槽。門口地上放著送餐托盤，盤子是空的，旁邊立著一個黃色小桶，桶蓋上印著醫療廢棄物的標誌。' },
    { at: [21, 15], name: '310 房門' }, { at: [19, 15], name: '308 房門' },
    { at: [15, 19], name: '連通門' }, { at: [10, 19], name: '連通門' },
    { at: [11, 15], name: '306 房門' }, { at: [6, 15], name: '304 房門' },
    { at: [3, 15], name: '302 房門', locked: true, lockText: LOCK.guest },
    { at: [6, 12], name: '301 房門', open: true },
    { at: [12, 12], name: '303 房門', locked: true, lockText: LOCK.guest },
    { at: [2, 12], name: '西側逃生梯的門', tough: 'iron' },
    { at: [21, 6], name: '電梯', locked: true, tough: 'iron', lockText: '這一座的門關得死緊。' }, { at: [23, 6], name: '電梯', locked: true, tough: 'iron', lockText: '門彈回去之後就關死了，縫裡吹出一股冷風。' },
    ...Object.values(S3).flatMap(s => s.doors),   // 浴室門接在最後面：存檔照順序記門
  ],
  walls: Object.values(S3).flatMap(s => s.walls), floors: Object.values(S3).flatMap(s => s.floors),
  windows: [2, 7, 12, 17, 22, 27, 32, 37].map(x => [x, 22, x + 1, 22]).concat([[0, 13, 0, 14], [6, 6, 7, 6], [11, 6, 12, 6], [32, 6, 34, 6]]),   // 每間房一組窗，兩邊留牆（主人 2026-12-17：整排連成一片不像窗戶）
  objects: [
    { k: 'spawn', at: [28, 19], name: '麥琪起點' },
    // 312：起點
    ...S3[312].objects,
    look([28, 21], '312 窗戶', '窗戶只推得開一個拳頭寬，是防墜的限位器。樓下大街上停著一排沒熄火的車，車門開著，沒有人。遠處有槍聲，一下一下，隔得很久。'),   // 3-02
    // 電梯廳：鐵撬（很大的聲音，會把 310 裡的感染者引出來）
    { k: 'investigation', at: [21, 7], name: '電梯門', noise: 8, text: '電梯門被撬開一個手掌寬，一支鐵撬卡在門縫裡。門縫後面沒有車廂，只有鋼纜和一股往上吹的風。你把鐵撬抽出來，門板彈回去，撞出很大一聲。', rewards: [rw('crowbar')] },   // 3-04
    look([24, 8], '電梯面板', '樓層燈一格都沒亮。面板上刻著 R、3、2、1、B1、B2。B2 底下還有一顆按鈕，沒有刻字，旁邊是一個鑰匙孔。'),   // 3-05
    // 310：裡面關著一隻
    ...S3[310].objects,
    enemy([21, 17], 'infected', { state: 'idle' }),
    // 308 → 306 → 304：連通房
    ...S3[308].objects,
    ...S3[306].objects,
    ...S3[304].objects,
    // 走廊中段：兩隻在啃屍體
    { k: 'body', at: [12, 13], name: '房務員', text: '穿房務制服的女人。圍裙口袋裡有一串萬用房卡，按下去，沒有一張會亮。' },   // 3-10
    { k: 'blood', at: [13, 13], name: '血跡' },
    enemy([11, 14], 'infected', { state: 'idle' }), enemy([13, 14], 'infected', { state: 'idle' }),
    // 製冰機間
    { k: 'cabinet', at: [15, 7], px: 15.3, pz: 7, face: 'N', name: '販賣機' }, { k: 'cabinet', at: [18, 7], px: 18, pz: 7, face: 'N', name: '製冰機' },
    { k: 'cabinet', at: [16, 7], px: 16.05, pz: 7, face: 'N', name: '販賣機' }, { k: 'bin', at: [16, 7], px: 16.75, pz: 6.8, face: 'N', name: '垃圾桶' }, { k: 'chair', at: [15, 10], px: 14.95, pz: 10.4, face: 'W', name: '椅子' }, { k: 'chair', at: [15, 11], px: 14.95, pz: 11.1, face: 'W', name: '椅子' },
    look([17, 8], '製冰機底下', '販賣機的玻璃被砸破，貨架是空的。製冰機底下積了一灘水，水裡有幾條鮮紅色的細絲，貼著地板，一路伸進牆角的排水孔。'),   // 3-11
    // 301
    ...S3[301].objects,
    doc([6, 7], '301 的地圖', '門沒關。床上攤著一張市區地圖，有人用原子筆從旅館畫了一條線到交流道，在交流道上打了一個叉。地圖旁邊有一卷用掉一半的繃帶。', [rw('bandage')], { px: 7.95, pz: 7.75, py: .6 }),   // 3-12
    // 鎖著的客房也放家具（回訪、撬門時用）
    ...S3[302].objects, ...S3[303].objects,
    ...S3[305].objects, ...S3[314].objects,
    { k: 'cart', at: [30, 13], px: 30.5, pz: 12.8, face: 'N', name: '送餐推車', text: '推車下層是一份沒送出去的客房餐點，餐盤是空的，旁邊放著一個沒開過的焗豆罐頭。', rewards: [rw('can_beans')] },   // 飢渴（T-031 第二個 PR）
    // 西側逃生梯：可以來回走（T-030，主人 2026-12-14：從哪座樓梯下去，就能從那座走回來）
    { k: 'stairs', at: [1, 7], w: 2, h: 2, name: '往下：2 樓', targetFloor: 'hotel_2f', arrivalX: 3, arrivalY: 11 },
    stairsBlocked([3, 7], '往上：頂樓', '往頂樓的樓梯被一道鐵柵門擋住，掛鎖是新的。', 1, 2),
    // 公共區域的擺設（主人 2026-12-17）：都靠牆，不擋走道
    { k: 'console', at: [22, 7], px: 22.5, pz: 6.8, face: 'N', name: '邊桌' }, { k: 'plant', at: [20, 7], px: 19.85, pz: 6.85, face: 'N', free: true, name: '盆栽' }, { k: 'plant', at: [24, 7], px: 25.15, pz: 6.85, face: 'N', free: true, name: '盆栽' },
    { k: 'armchair', at: [20, 10], px: 19.85, pz: 9.6, face: 'W', name: '單人椅' }, { k: 'sidetable', at: [20, 10], px: 19.82, pz: 10.2, face: 'W', free: true, name: '茶几' }, { k: 'armchair', at: [20, 11], px: 19.85, pz: 10.8, face: 'W', name: '單人椅' },
    { k: 'firebox', at: [28, 13], px: 28.75, pz: 12.65, face: 'N', name: '消防栓箱' }, { k: 'bin', at: [25, 13], px: 25.6, pz: 12.8, face: 'N', name: '垃圾桶' },
    { k: 'console', at: [10, 13], px: 10.2, pz: 12.8, face: 'N', name: '邊桌' }, { k: 'plant', at: [1, 14], px: .85, pz: 15.15, face: 'W', free: true, name: '盆栽' }, { k: 'plant', at: [35, 14], px: 36.15, pz: 15.15, face: 'E', free: true, name: '盆栽' }, { k: 'console', at: [23, 14], px: 23.6, pz: 15.2, face: 'S', name: '邊桌' },
    { k: 'chair', at: [22, 18], px: 22.35, pz: 18.2, face: 'E', free: true, fallen: true, name: '倒下的椅子' },   // 310：頂過浴室門的那張
    // 主樓梯（門被鎖死，回訪時用）
    { k: 'stairs', at: [26, 7], w: 2, h: 2, name: '往下：2 樓', targetFloor: 'hotel_2f', arrivalX: 29, arrivalY: 11 },
  ],
};

/* ================= 2 樓：客房、健身房、早餐廳 ================= */
// 擺法主人 2026-12-17 看過草圖定案；零件在 tools/blender/hotel.py「旅館 2 樓」
const S2 = {
  // 201、206：裡面有人，家具拿去頂門了（頂門的那件畫在門上，見 src/world.js 的 doorLook）
  201: tweak(suite([4, 6, 5, 6], 'S', [6, 12], {}, { num: '201' }), '201', { 床鋪: { mk: 'bed1' }, 衣櫃: null }),
  202: tweak(suite([0, 15, 5, 7], 'N', [3, 15], {}, { num: '202' }), '202', { 床鋪: { mk: 'bed0' }, 衣櫃: { mk: 'wardrobe0' }, 迷你吧: { mk: 'fridge0' } }),   // 還沒住人；東西等搜索隨機池（T-035）再放
  203: tweak(suite([9, 6, 5, 6], 'S', [12, 12], {
      desk: T('電視機被搬去頂門，現在倒在地上。窗邊的椅子上放著望遠鏡，對著樓後那條街。桌上的紙按天記著：「第一晚　警察在路口開槍」「第二天　沒有警察了」「第三天　黑色廂型車 ×3，路口封了」「今天　在架燈？」'),   // 2-04
      fridge: T('迷你吧被清空了，東西整齊地排在窗台上：兩瓶礦泉水，其中一瓶已經喝掉一半。你拿走沒開過的那一瓶。', [rw('water')]),
      wardrobe: T('衣櫃最上層藏著一個紙箱，是有人囤的：兩個燉肉罐頭、一包白米。', [rw('can_stew', 2), rw('rice')]),
    }, { num: '203' }), '203', { 床鋪: { mk: 'bed1' }, 衣櫃: { mk: 'wardrobe1' }, 書桌: { mk: 'desk0' }, 迷你吧: { mk: 'fridge1' }, 單人椅: null, 茶几: null }),
  204: tweak(suite([5, 15, 5, 7], 'N', [7, 15], {
      wardrobe: T('衣櫃裡的保險箱開著。裡面有一個硬殼槍盒，泡棉上壓出一把手槍的形狀，槍不在。盒蓋的夾層塞著半盒 9mm。', [rw('ammo9', 12)]),   // 2-02
      fridge: T('迷你吧的門被扯掉了，地上滾著一罐可樂。', [rw('cola')]),
    }, { num: '204' }), '204', { 床鋪: { mk: 'bed2' }, 衣櫃: { mk: 'wardrobe2' }, 迷你吧: { mk: 'fridge2' } }),
  206: tweak(suite([10, 15, 5, 7], 'N', [12, 15], {}, { num: '206' }), '206', { 床鋪: { mk: 'bed1' }, 衣櫃: { mk: 'wardrobe0', px: 13, pz: 22.18, face: 'S', free: true, at: [13, 21] }, 書桌: null, 椅子: null, 單人椅: null, 茶几: null }),   // 窗外就是露台：窗簾拉上、衣櫃頂在窗前
};
const r203 = inRoom([9, 6, 5, 6]), r204 = inRoom([5, 15, 5, 7]), wash = inRoom([14, 6, 5, 6]), biz = inRoom([30, 6, 6, 6]), gym = inRoom([15, 15, 10, 7]), din = inRoom([25, 15, 15, 7]), ter = inRoom([10, 22, 30, 6]);
const FLAT = { blocksMove: false, free: true };   // 不擋路、不貼牆
const seat = (px, pz, face, e) => ({ k: 'chair', at: [Math.floor(px), Math.floor(pz)], px, pz, face, free: true, name: '椅子', ...e });
const dine = (x, z, mk = 'dinetable', e = {}) => [din(mk, x, z, 'N', { free: true, name: '餐桌' }), seat(x - .5, z, 'W', e.w), seat(x + .5, z, 'E', e.e)];
const patio = (x, z) => [[-.56, 0, 'W'], [.56, 0, 'E'], [0, .56, 'S']].map(([a, b, f]) => ter('patiochair', x + a, z + b, f, { free: true, name: '露台的椅子' }));
const F2 = {
  id: 'hotel_2f', plan: '2F', name: '旅館 2 樓', level: 2,
  floorOf: r => r.k === 'hall' ? 'carpet' : /^20\d|商務/.test(r.n) ? 'wood' : 'tile',
  open: span(20, 12, 24, 12),
  doors: [
    { at: [2, 12], name: '逃生梯的門', open: true, tough: 'iron' },
    { at: [6, 12], name: '201 房門', locked: true, tough: OCCUPIED, who: '201', inside: 'N', lockText: '門鎖著，門板往外鼓，裡面用家具頂住了。門縫底下透出手電筒的光，你一敲門，光就滅了。', toughText: '門板裂開一條縫，後面是衣櫃的背板，頂得死死的。這樣打不開，只會越來越吵。' },
    { at: [12, 12], name: '203 房門' }, { at: [16, 12], name: '自助洗衣間', open: true },
    { at: [27, 12], name: '主樓梯的門', tough: 'iron' }, { at: [32, 12], name: '商務中心' },
    { at: [36, 13], name: '員工專用', locked: true, tough: 'iron', lockText: LOCK.staff },
    { at: [3, 15], name: '202 房門', locked: true, lockText: LOCK.guest },
    { at: [7, 15], name: '204 房門', open: true },
    { at: [12, 15], name: '206 房門', locked: true, tough: OCCUPIED, who: '206', inside: 'S', lockText: '門鎖著，門板往外鼓，裡面用家具頂住了。有人在哭，聲音很小，像是摀著嘴。你敲門，哭聲停了。', toughText: '門板裂開一條縫，後面頂著一張書桌。裡面有人壓低聲音尖叫了一下。這樣打不開，只會越來越吵。' },
    { at: [16, 15], name: '健身房的玻璃門', variant: 'auto' },
    { at: [33, 15], name: '早餐廳', open: true }, { at: [31, 22], name: '露台的門' },
    ...LIFT,
    ...Object.values(S2).flatMap(s => s.doors),   // 浴室門接在最後面：存檔照順序記門
  ],
  walls: Object.values(S2).flatMap(s => s.walls), floors: Object.values(S2).flatMap(s => s.floors),
  windows: [[2, 22, 3, 22], [7, 22, 8, 22], [12, 22, 13, 22], [18, 15, 24, 15], [27, 22, 29, 22], [33, 22, 34, 22], [36, 22, 38, 22], [0, 13, 0, 14], [6, 6, 7, 6], [11, 6, 12, 6], [32, 6, 34, 6]],
  rails: [[11, 28, 39, 28], [10, 23, 10, 28], [40, 23, 40, 28]],
  extra: { blinds: [[12, 22, 'N'], [13, 22, 'N']], outdoor: [10.5, 22.5, 40.5, 28.5] },   // blinds：窗簾整片拉上、後面頂著東西（玻璃會破，但看不穿、手也伸不進去）；outdoor：這一塊是戶外，牆畫成外牆
  objects: [
    // 西側逃生梯：往上回 3 樓（T-030），往下長滿菌絲
    { k: 'stairs', at: [1, 7], w: 2, h: 2, name: '往上：3 樓', targetFloor: 'hotel_3f', arrivalX: 3, arrivalY: 11, ascend: 'N' },
    stairsBlocked([3, 7], '往下：1 樓', '往下的樓梯長滿了鮮紅色的東西，從扶手垂下來，一層疊一層，像血管一樣一脹一縮。你踩上第一階，腳底是軟的。', 1, 2),
    look([3, 11], '卡住門的滅火器', '二樓的門被一支滅火器卡著，沒有關上。滅火器的插銷還在，壓力錶的指針在綠色那一格。'),   // 2-01
    // 204：空槍盒和子彈，血跡往東
    ...S2[204].objects,
    look([8, 20], '204 的床', '床單上有一大片乾掉的血，旁邊丟著撕開的襯衫和一條皮帶，皮帶上有牙印。血從床邊一路滴到門口，往走廊東邊去。'),   // 2-03
    r204('bedstuff', 9.15, 21.2, 'E', { ...FLAT, py: .6 }),
    ...[[8, 20], [7, 18], [7, 16], [8, 14], [11, 13], [14, 14]].map(at => ({ k: 'blood', at, name: '血跡' })),
    // 203：窗邊的紀錄
    ...S2[203].objects,
    r203('binochair', 12, 7.15, 'S', { free: true, name: '放望遠鏡的椅子' }), r203('sillwater', 12.5, 6.5, 'N', FLAT), r203('tvdown', 13.1, 10.4, 'N', { ...FLAT, name: '倒在地上的電視' }),
    // 自助洗衣間
    ...[15.0, 15.46, 15.92, 16.38].map(x => wash('washer', x, 6.9, 'N', { name: '洗衣機' })), ...[18.22, 18.69].map(x => wash('dryer', x, 6.9, 'N', { name: '烘衣機' })),
    { k: 'sink', mk: 'utilsink', at: [18, 9], px: 19.1, pz: 9, face: 'E', name: '洗衣間的水槽' },   // 飢渴（T-031）：可以喝、裝水（沒消毒）
    { k: 'cabinet', mk: 'dryerbag', at: [18, 7], px: 19.16, pz: 6.9, face: 'N', gl: [.45, 1], name: '最裡面的烘衣機', text: '三台烘衣機的門都開著。最裡面那台塞著一個背包，有人把它藏在這裡：一卷繃帶、一瓶抗生素、一雙小孩的襪子。', rewards: [rw('bandage'), rw('antibiotic')] },   // 2-05
    wash('ironboard', 19.2, 10.7, 'E', { name: '燙衣板' }), wash('soapvend', 14.9, 8.4, 'W', { name: '洗衣粉販賣機' }), wash('foldtable', 17.1, 9.3, 'N', { free: true, name: '摺衣桌' }), wash('laundrycart', 18.5, 11.8, 'N', { free: true, name: '洗衣推車' }),
    ...[9.7, 10.3, 10.9].map(pz => ({ k: 'chair', at: [15, Math.floor(pz)], px: 14.75, pz, face: 'W', name: '椅子' })), { k: 'bin', at: [15, 11], px: 14.72, pz: 11.6, face: 'W', name: '垃圾桶' },
    // 健身房：三隻圍著握槍的屍體
    { k: 'body', mk: 'gunman', at: [23, 20], px: 23.75, pz: 20.22, face: 'N', free: true, gl: [.75, .4], name: '握著槍的男人', text: '男人靠著啞鈴架坐著，左前臂用毛巾和皮帶纏了好幾圈。右手握著一把貝瑞塔，彈匣裡還有七發。他最後一發沒有打向外面。', rewards: [rw('pistol', 1, { mag: 7 })] },   // 2-06
    gym('dumbbells', 23.9, 19.75, 'N', { free: true, name: '啞鈴架' }), gym('gymmirror', 15.7, 17.5, 'W', { blocksMove: false, name: '整面鏡子' }), { k: 'casings', at: [22, 20], name: '彈殼' }, { k: 'blood', at: [17, 16], name: '血跡' }, { k: 'blood', at: [23, 20], name: '血跡' },
    ...[19.2, 20.8, 22.4].map(x => gym('treadmill', x, 16.5, 'N', { free: true, name: '跑步機' })), gym('spinbike', 24.2, 16.45, 'N', { free: true, name: '飛輪' }),
    { k: 'cabinet', mk: 'lockers', at: [16, 21], px: 15.8, pz: 21.2, face: 'W', gl: [1.0, 1], name: '置物櫃', text: '置物櫃只有一格上了鎖。其他格子裡有毛巾、一雙運動鞋、半瓶運動飲料。', rewards: [rw('cloth')] },   // 2-07
    gym('benchseat', 17.25, 21.2, 'W', { free: true, name: '長凳' }), gym('towelrack', 15.8, 18.6, 'W', { name: '毛巾架' }), gym('watercooler', 15.8, 19.6, 'W', { name: '飲水機' }),
    gym('benchpress', 22.7, 19.1, 'N', { free: true, name: '臥推架' }), gym('gymbench', 24.0, 18.2, 'N', { free: true, name: '重訓椅' }), gym('cablemachine', 21.0, 22.1, 'S', { name: '滑輪機' }), ...[18.0, 18.7].map(x => gym('yogamat', x, 18.4, 'N', FLAT)),
    enemy([20, 19], 'infected', { state: 'idle' }), enemy([22, 21], 'infected', { state: 'idle' }), enemy([19, 21], 'infected', { state: 'idle' }),
    enemy([10, 13], 'infected'),
    // 商務中心
    ...[7.5, 8.75, 10].flatMap(z => [biz('pcdesk', 30.8, z, 'W', { name: '電腦桌' }), biz('officechair', 31.42, z + .05, 'E', { free: true, name: '辦公椅' })]),
    { k: 'cabinet', mk: 'copier', at: [35, 7], px: 36.2, pz: 7.3, face: 'E', gl: [.95, .6], name: '印表機', text: '三台電腦都不亮。印表機的出紙匣裡有一疊紙，同一頁印了幾十張：一張小女孩的照片，底下是電話號碼和「請聯絡 2 樓 206 號房」。' },   // 2-08
    biz('flyers', 35.2, 7.5, 'N', FLAT), biz('filecab', 36.2, 8.3, 'E', { name: '紙櫃' }), biz('teaside', 36.2, 10.7, 'E', { name: '茶水邊桌' }), biz('shredder', 36.2, 11.6, 'E', { name: '碎紙機' }),
    biz('meettable', 34, 9.3, 'N', { free: true, name: '會議桌' }), ...[[33.5, 8.72, 'N'], [34.5, 8.72, 'N'], [33.5, 9.88, 'S'], [34.5, 9.88, 'S']].map(([x, z, f]) => biz('officechair', x, z, f, { free: true, name: '辦公椅' })),
    // 早餐廳
    { k: 'counter', mk: 'buffet', at: [27, 16], w: 4, h: 1, px: 28.4, pz: 15.9, face: 'N', name: '自助餐檯', text: '保溫鍋還蓋著，底下的酒精膏燒乾了。每張桌子都擺好了早餐的餐具，只有靠窗那桌用過：兩個咖啡杯，一個翻倒了。餐檯底下還有一罐沒開的酒精膏，旁邊塞著兩包沒拆的蘇打餅乾。保溫鍋的內鍋可以拆下來，是一個不鏽鋼鍋。', rewards: [rw('fuel'), rw('cookie', 2), rw('pot')] },   // 2-09
    ...dine(27.7, 18.8), ...dine(29.8, 18.8), ...dine(27.7, 21.3, 'dineused', { w: { px: 27.05, pz: 21.45 } }), ...dine(29.7, 21.3), ...dine(34.6, 19.2, 'dinetable', { w: { fallen: true, px: 33.95, pz: 19.5, face: 'E' } }), ...dine(37, 19.2), ...dine(34.3, 21.3), ...dine(36.7, 21.3),
    din('coffeebar', 25.9, 18, 'W', { name: '咖啡機檯' }), din('traycart', 25.9, 20.2, 'W', { name: '餐盤回收車' }), din('hoststand', 34.9, 15.9, 'N', { name: '帶位台' }), { k: 'cabinet', mk: 'cabinet0', at: [37, 16], px: 37.2, pz: 15.9, face: 'N', name: '備餐櫃' },
    { k: 'cart', at: [39, 18], px: 40.1, pz: 17.7, face: 'E', name: '餐車' }, din('highchair', 40.1, 18.9, 'E', { name: '兒童椅' }), { k: 'plant', at: [39, 21], px: 40.1, pz: 22.1, face: 'S', free: true, name: '盆栽' }, { k: 'plant', at: [26, 21], px: 25.95, pz: 22.1, face: 'S', free: true, name: '盆栽' },
    look([39, 17], '送菜升降機', '牆上有一座送菜用的小升降機，門開著，車廂停在下面。井道裡傳上來一陣低低的嗡聲，像抽風機。整棟樓明明停電了。'),   // 2-10
    enemy([35, 18], 'infected'), enemy([38, 20], 'infected'),
    // 露台
    // 營火的材料（T-024 第二個 PR）：打火機與木柴
    { k: 'table', mk: 'ashtable', at: [20, 24], px: 20.5, pz: 24.6, face: 'N', free: true, name: '露台的桌子', text: '菸灰缸滿了，菸蒂被雨泡成一團。菸盒是空的，壓在底下的打火機還打得出火。', rewards: [rw('lighter')] }, ...patio(20.5, 24.6),
    { k: 'table', mk: 'woodtable', at: [28, 23], px: 28, pz: 22.9, face: 'N', name: '露台的桌子', text: '有人把一張木椅拆了，椅腳和椅背的木條整齊地堆在遮雨棚底下，沒有淋到雨。旁邊的地磚燻黑了一塊。', rewards: [rw('firewood', 3)] },
    ter('scorch', 29.3, 23.5, 'N', FLAT), ter('awning', 28, 22.87, 'N', { ...FLAT, name: '遮雨棚' }),
    ...[[14.3, 25.2], [35.8, 25.4]].flatMap(([x, z]) => [ter('umbrella', x, z, 'N', { free: true, name: '傘桌' }), ...patio(x, z)]), ...[24.1, 25.1].map(x => ter('lounger', x, 24.4, 'N', { free: true, name: '躺椅' })),
    ...[17.5, 19.2].map(x => ter('acunit', x, 22.8, 'N', { name: '冷氣室外機' })), ...[12.2, 17.6, 30, 38.2].map(x => ter('planter', x, 28.2, 'S', { name: '花槽' })),
    look([24, 27], '露台欄杆', '欄杆外就是大街。路口停著三輛黑色廂型車，穿黑色制服的人正在架探照燈，燈還沒亮。其中一個人抬頭往旅館這邊看了很久。'),   // 2-11
    // 進不去的客房
    ...S2[201].objects, ...S2[202].objects, ...S2[206].objects,
    // 主樓梯
    { k: 'stairs', at: [26, 7], w: 2, h: 2, name: '往下：1 樓', targetFloor: 'hotel_1f', arrivalX: 29, arrivalY: 11 },
    stairsBlocked([28, 7], '往上：3 樓', '轉角平台堆著床墊和椅子。再上去，三樓那扇門的門縫底下塞了毛巾。', 1, 2),
    // 走廊、電梯廳：都靠牆，不擋走道
    { k: 'console', at: [22, 7], px: 22.5, pz: 6.8, face: 'N', name: '邊桌' }, { k: 'plant', at: [20, 7], px: 19.85, pz: 6.85, face: 'N', free: true, name: '盆栽' }, { k: 'plant', at: [24, 7], px: 25.15, pz: 6.85, face: 'N', free: true, name: '盆栽' },
    { k: 'armchair', at: [20, 9], px: 19.85, pz: 9.4, face: 'W', name: '單人椅' }, { k: 'sidetable', at: [20, 10], px: 19.82, pz: 10.0, face: 'W', free: true, name: '茶几' }, { k: 'armchair', at: [20, 10], px: 19.85, pz: 10.6, face: 'W', name: '單人椅' },
    { k: 'firebox', mk: 'hydrantbox', at: [3, 13], px: 3.95, pz: 12.65, face: 'N', name: '空的滅火器箱' }, { k: 'firebox', at: [28, 13], px: 28.75, pz: 12.65, face: 'N', name: '消防栓箱' }, { k: 'bin', at: [25, 13], px: 25.6, pz: 12.8, face: 'N', name: '垃圾桶' },
    { k: 'console', at: [10, 13], px: 10.2, pz: 12.8, face: 'N', name: '邊桌' }, { k: 'cart', at: [14, 14], px: 14, pz: 15.2, face: 'S', name: '房務推車' }, { k: 'console', at: [29, 14], px: 29.6, pz: 15.2, face: 'S', name: '邊桌' }, { k: 'plant', at: [1, 14], px: .85, pz: 15.15, face: 'W', free: true, name: '盆栽' }, { k: 'plant', at: [35, 14], px: 36.15, pz: 15.15, face: 'E', free: true, name: '盆栽' },
  ],
};

/* ================= 1 樓：大廳 ================= */
// 家具擺法：主人 2026-12-25 看過草圖後定案。房間、門、敵人、調查點位置沿用 2026-12-11 的設計
const lobby = inRoom([0, 12, 26, 16]), desk1 = inRoom([9, 6, 10, 6]), bagrm = inRoom([4, 6, 5, 6]), cctv = inRoom([30, 6, 6, 6]), bar = inRoom([26, 15, 14, 13]), hall1 = inRoom([19, 6, 6, 6]), back1 = inRoom([26, 12, 10, 3]);
const FREE = { free: true }, kind = (k, o, e = {}) => ({ ...o, k, ...e });   // kind：同一件擺設換成別的種類（沙發可以休息、櫃子可以搜）
const lounge1 = (x, z) => [lobby('lobbyrug', x, z, 'N', FLAT), ...[['N', -1.2], ['S', 1.2]].map(([f, d]) => kind('sofa', lobby('lobbysofa', x, z + d, f, FREE), { name: '長沙發' })), lobby('lobbytable', x, z, 'N', FREE), lobby('armchair', x - 1.55, z, 'W', FREE), lobby('armchair', x + 1.55, z, 'E', FREE)];
const barset = (x, z, sides = 'WE') => [bar('bartable', x, z, 'N', FREE), ...[...sides].map(f => bar('chair0', x + STEP[f][0] * -.5, z + STEP[f][1] * -.5, f, FREE))];
const F1 = {
  id: 'hotel_1f', plan: '1F', name: '旅館 1 樓大廳', level: 1,
  floorOf: r => ['辦公室', '行李房', '監控室', '大廳酒吧'].some(s => r.n.startsWith(s)) ? 'wood' : 'tile',
  open: [...span(20, 12, 24, 12), [26, 13], [26, 14], ...span(26, 19, 26, 22)],
  doors: [
    { at: [27, 12], name: '主樓梯的門', open: true, tough: 'iron' }, { at: [32, 12], name: '監控室' },
    { at: [36, 13], name: '員工專用', locked: true, tough: 'iron', lockText: LOCK.staff },
    { at: [14, 12], name: '辦公室' }, { at: [6, 12], name: '行李房' },
    { at: [2, 12], name: '逃生梯的門', locked: true, tough: 'iron', lockText: '門推不動，後面有東西頂著。門縫滲出幾條鮮紅色的細絲。' },
    { at: [14, 6], name: '讀卡鐵門', locked: true, tough: 'iron', lockText: '辦公室最裡面是一扇灰色的鐵門，跟旅館其他的門都不一樣：沒有門把，只有一台讀卡機。讀卡機上的小燈是亮的，綠色。門板上有一個磨得很淡的標誌：一根手杖，纏著一條蛇。' },   // 1-03
    { at: [13, 28], name: '旋轉門', locked: true, variant: 'auto', tough: 'wreck', near: [13.5, 27.2], toughText: '玻璃後面還擠著一台推車和兩個人，整扇門卡得死死的，打不開。', lockText: '旋轉門卡死了。一台行李推車和兩個人擠在同一格裡，玻璃從裡面被拍出一整片血手印。門廊上橫著一輛計程車，車頭頂著門框。' },   // 1-06
    { at: [33, 28], name: '酒吧臨街的門', locked: true, variant: 'shutter', tough: 'iron', toughText: '外面放下了鐵捲門，只敲出一個凹痕。打不破。', lockText: '外面放下了鐵捲門。縫隙透進來路口的光，一閃一閃。' },
    { at: [0, 22], name: '西側門', open: true },
    ...LIFT,
  ],
  windows: [2, 6, 9, 16, 19, 23].map(x => [x, 28, x + 1, 28]).concat([[28, 28, 30, 28], [36, 28, 38, 28], [0, 15, 0, 16], [0, 18, 0, 19], [0, 25, 0, 26]]),
  objects: [
    // 主樓梯：往地下室那一半拉下鐵柵，後面看得到往下的樓梯
    { k: 'stairs', at: [26, 7], w: 2, h: 2, name: '往上：2 樓', targetFloor: 'hotel_2f', arrivalX: 29, arrivalY: 11, ascend: 'N' },
    { ...stairsBlocked([28, 7], '往下：地下室', '往地下室的樓梯口拉下了鐵柵，鎖在地上。'), mk: 'stairgate', px: 29.27, pz: 7.72, face: 'N', free: true },
    // 櫃檯：兩座中間留走道通辦公室
    { k: 'counter', mk: 'frontdesk', at: [9, 14], w: 4, h: 1, px: 11, pz: 14.5, face: 'N', free: true, name: '櫃檯' },
    doc([11, 14], '備用登記簿', '電腦不亮，底下壓著一本手寫的備用登記簿，最後一筆停在四天前的傍晚。314 那一欄沒有姓名，只蓋了一個章：「合作單位長期使用　房務勿入」。', [], { mk: 'regbook', px: 11.25, pz: 14.6, py: 1.135, face: 'S', free: true }),   // 1-01
    { k: 'counter', mk: 'frontdesk2', at: [16, 14], w: 3, h: 1, px: 17.5, pz: 14.5, face: 'N', free: true, gl: [1.2, .1], name: '櫃檯抽屜', text: '訂書機、一疊空白房卡、一罐壓不出東西的防狼噴霧。最底下有一卷繃帶。', rewards: [rw('bandage')] },   // 1-02
    lobby('keyrack', 9.4, 12.7, 'N'), lobby('clocks', 12, 12.6, 'N', FLAT), lobby('officechair', 10.3, 13.7, 'S', FREE), lobby('officechair', 17.9, 13.6, 'S', FREE), lobby('cabinet0', 17.2, 12.75), lobby('firebox', 18.7, 12.65, 'N', { blocksMove: false }),
    lobby('ropes', 10.6, 16.1, 'N', FREE), lobby('ropesdown', 17.3, 16, 'N', FREE),
    // 辦公室：西半是兩張行政桌，東半是經理的位子；兩扇門之間的走道空著
    { k: 'desk', mk: 'bossdesk', at: [16, 9], w: 2, h: 1, px: 17, pz: 9.5, face: 'S', free: true, gl: [.95, .2], name: '經理的桌子', text: '桌上攤著這個月的電費單，有人用紅筆圈了一行「地下專用迴路」，旁邊寫著：「不是我們的，問業主。」檔案櫃最下層有一個急救箱。', rewards: [rw('med'), rw('splint')] },   // 1-04
    desk1('rug', 17, 9.6, 'N', FLAT), desk1('officechair', 17, 8.7, 'N', FREE), desk1('chair0', 16.6, 10.5, 'S', FREE), desk1('chair0', 17.5, 10.5, 'S', FREE), desk1('filedraw', 19.2, 7.6, 'E'), desk1('filedraw', 19.2, 8.3, 'E'), desk1('safe', 19.2, 9.1, 'E'), desk1('binders', 17, 6.8), desk1('watercooler', 16, 12.25, 'S'), kind('sofa', desk1('sofa', 19.15, 10.6, 'E'), { name: '沙發' }), desk1('plantpot', 19.1, 12, 'S', FREE),
    ...[8.2, 9.9].flatMap(z => [desk1('pcdesk', 9.9, z, 'W'), desk1('officechair', 10.5, z + .05, 'E', FREE)]), desk1('copier', 9.9, 11.7, 'W'), desk1('binders', 11.2, 6.8), desk1('binders', 12.5, 6.8), desk1('whiteboard', 11.9, 12.4, 'S', FLAT), desk1('meettable', 12.3, 9.2, 'W', FREE), desk1('chair0', 11.75, 9, 'W', FREE), desk1('chair0', 12.85, 9.4, 'E', FREE),
    // 行李房
    { k: 'luggage', mk: 'duffel', at: [5, 10], px: 5.3, pz: 10.5, face: 'W', free: true, gl: [.36, 0], name: '行李', text: '一個沒有掛號碼牌的旅行袋，裡面塞滿了超市買的東西：一包乾燥義大利麵、一個焗豆罐頭，還有一張寫著「撐一個禮拜」的購物清單。', rewards: [rw('pasta'), rw('can_beans')] },   // 飢渴（T-031 第二個 PR）
    { k: 'luggage', mk: 'guncase', at: [8, 9], px: 8.6, pz: 10, face: 'E', free: true, gl: [.2, .3], name: '被撬開的長箱', text: '架上的行李都掛著號碼牌，沒有人來領。有一個長型的硬殼箱被撬開，裡面只剩獵槍形狀的襯墊，箱底滾著兩發霰彈。蓋子內側的網袋裡還插著一組槍械保養組：通條、刷子、半瓶槍油。', rewards: [rw('shell', 2), rw('gunkit', 3)] },   // 1-05
    ...[['bagrack', 5.4], ['bagrack2', 6.7], ['bagrack', 8]].map(([m, x]) => bagrm(m, x, 6.9)), bagrm('bagrack2', 9.2, 8.6, 'E'), bagrm('bagsmall', 5, 8.8, 'W', FREE), bagrm('bellcart', 9, 11.8, 'E'), bagrm('tagdesk', 5.1, 12.1, 'S'),
    // 大廳：四根柱子（跨距大，本來就該有；也是躲感染者的掩體）
    ...[[8, 17.2], [19.6, 17.2], [8, 24.7], [19, 24.7]].map(([x, z]) => lobby('pillar', x, z, 'N', FREE)),
    // 沙發區三組：西邊、中間完整，東邊被撞翻
    ...lounge1(4.6, 18.6), lobby('floorlamp', 6.3, 17.2, 'N', FREE), ...lounge1(15.2, 21.6), lobby('sidetable', 13.4, 20.4, 'N', FREE),
    lobby('lobbyrug', 22.4, 21.6, 'N', FLAT), lobby('sofadown', 22.3, 20.2, 'N', FREE), kind('sofa', lobby('lobbysofa', 22.3, 22.9, 'S', FREE), { name: '長沙發' }), lobby('lobbytable', 22, 21.6, 'N', FREE), lobby('armchair', 24, 21.4, 'E', FREE), lobby('lampdown', 20.9, 20, 'N', FREE),
    // 旋轉門一帶：有人推著行李逃到這裡
    lobby('revolve', 13.5, 27.95, 'S', FREE), lobby('doormat', 13.5, 26.6, 'N', FLAT), lobby('bellcartdown', 11.8, 26.2, 'N', FREE), lobby('bags', 11.6, 24.9, 'N', FREE), lobby('umbstand', 12, 28.25, 'S'), lobby('bellstand', 15.4, 28.05, 'S'), lobby('bagsmall', 8.6, 23.2, 'N', FREE), { k: 'blood', at: [13, 26], name: '血跡' }, { k: 'blood', at: [7, 21], name: '血跡' },
    // 靠牆的東西
    lobby('console', 4.6, 12.8), lobby('plantpot', .95, 13, 'N', FREE), lobby('atm', .85, 20.8, 'W'), lobby('vending', .9, 24.2, 'W'), lobby('brochure', 16.9, 28.2, 'S'), lobby('barricade', 20, 27.95, 'S', FREE), lobby('flowertable', 11.2, 20.4, 'N', FREE), lobby('sidetable', 3, 27.85, 'S', FREE), ...[2.4, 3.6, 6.5, 7.6].map(x => lobby('armchair', x, 27.75, 'S', FREE)), ...[5, 22, 25.9].map(x => lobby('plantpot', x, 28, 'S', FREE)), lobby('console', 26.2, 24.6, 'E'),
    look([25, 17], '公佈欄', '手寫的告示：「電梯故障　造成不便敬請見諒」。下面有人用另一種筆跡加了一行：「不是故障，是他們把電切了。」'),   // 1-07
    enemy([18, 18], 'infected'), enemy([8, 19], 'infected', { state: 'idle' }), enemy([12, 24], 'infected'), enemy([20, 25], 'infected', { state: 'idle' }), enemy([5, 25], 'infected', { state: 'idle' }),
    // 電梯廳
    ...[19.85, 25.15].map(x => hall1('plantpot', x, 6.85, 'N', FREE)), hall1('console', 22.5, 6.8), hall1('liftsign', 23.5, 7.5, 'N', FREE), hall1('floorsign', 19.8, 11.6, 'W'), hall1('armchair', 25.15, 9.4, 'E'), hall1('sidetable', 25.18, 10, 'E', FREE), hall1('armchair', 25.15, 10.6, 'E'),
    // 後走道
    back1('stackchairs', 28.4, 15.15, 'S'), back1('foodcart', 31.2, 15.2, 'S'), back1('laundrycart', 34.4, 15.15, 'S'), back1('hydrantbox', 30.2, 12.65, 'N', { blocksMove: false }), back1('punch', 35.3, 12.6, 'N', FLAT),
    // 監控室
    { k: 'desk', mk: 'cctvdesk', at: [31, 7], w: 4, h: 1, px: 33, pz: 6.95, face: 'N', gl: [.95, .5], name: '監控台', text: '一整面螢幕都是黑的，只有角落一台小的還亮著，接著自己的電池。畫面是地下停車場：一排車，一扇半開的鐵捲門，鏡頭前面有東西慢慢走過去，一個接一個。抽屜裡有一個彈匣袋，剩幾發 9mm，還有一個沒拆封的槍用雷射瞄準器，盒子上用麥克筆寫著值班保全的名字。桌腳邊的紙袋裡還有兩杯泡麵和一罐咖啡。', rewards: [rw('ammo9', 6), rw('laser'), rw('noodle', 2), rw('coffee')] },   // 1-08
    cctv('officechair', 32.4, 7.85, 'S', FREE), cctv('officechair', 34.3, 7.95, 'S', FREE), cctv('dvrrack', 36.15, 8.9, 'E'), cctv('dvrrack', 36.15, 9.4, 'E'), cctv('lockers', 30.75, 9.2, 'W'), cctv('keybox', 30.63, 7.8, 'W', FLAT), cctv('cot', 35.4, 12.1, 'S'), cctv('teaside', 30.75, 11.2, 'W'), cctv('bin', 34, 12.2, 'S'),
    // 大廳酒吧
    { k: 'counter', mk: 'barcounter', at: [38, 17], w: 1, h: 6, px: 38.4, pz: 20, face: 'E', free: true, gl: [1.2, .1], name: '吧台', text: '酒櫃被掃空了一半。收銀機開著，鈔票還在，沒有人拿。櫃子最裡面剩一瓶高濃度的烈酒。吧台底下的小冰箱沒電了，裡面還有兩罐可樂、一瓶礦泉水。', rewards: [rw('fuel'), rw('cola', 2), rw('water')] },   // 1-09
    { k: 'sink', mk: 'barsink', at: [39, 18], px: 40.2, pz: 18.4, face: 'E', name: '吧台後面的水槽' },   // 飢渴（T-031）：可以喝、裝水（沒消毒）
    ...[16.9, 19.9, 21.2, 22.5].map(z => bar('backbar', 40.25, z, 'E')), ...[17.6, 18.5, 20.4, 21.4, 22.4].map(z => bar('barstool', 37.75, z, 'W', FREE)), bar('barstooldown', 37.3, 19.4, 'W', FREE), ...[28.6, 31, 33.4].map(x => bar('booth', x, 16.1)),
    ...barset(29.4, 19.4), ...barset(33, 23, 'WN'), ...barset(34.8, 19), ...barset(30.2, 23), ...barset(35.6, 21.4, 'WN'), ...barset(33.2, 26.2), ...barset(37.2, 27.2, 'WN'),
    bar('podium', 28.6, 26.6, 'W', FLAT), bar('piano', 28.3, 26.5, 'W', FREE), bar('chair0', 29.35, 26.5, 'E', FREE), bar('menu', 27.1, 23.5, 'W', FREE), bar('plantpot', 26.95, 15.95, 'N', FREE), bar('plantpot', 40.1, 28, 'S', FREE), bar('bin', 35.2, 15.8),
    enemy([31, 20], 'infected'), enemy([36, 24], 'infected', { state: 'idle' }),
    // 西側門：出口
    { k: 'exit', at: [1, 22], name: '離開旅館' },
  ],
};

/* ================= 地下室、頂樓：這次只有空殼，回訪時補（HANDOFF T-008） ================= */
const shell = (id, plan, name, level, f) => ({ id, plan, name, level, floorOf: () => f, doors: [], windows: [], objects: [] });
const FB1 = shell('hotel_b1', 'B1', '旅館 B1 設備層', -1, 'tile');
const FB2 = shell('hotel_b2', 'B2', '旅館 B2 停車場', -2, 'tile');
const FRF = shell('hotel_rf', 'RF', '旅館頂樓', 4, 'tile');

module.exports = { floors: [F3, F2, F1, FB1, FB2, FRF] };
