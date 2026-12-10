// 旅館六層的細節：門、窗、開口、家具、敵人、搜索文字。格局（房間矩形）在 plan.cjs。
// 座標都是 0 起算的格子（牆線座標，見 gen.cjs 開頭說明）。
// 文字原則：照文字版設定（301 起點、停電 20:00、303／305／306 長期包房、杖和蛇的讀卡門），沒有發光提示、不寫「之後再來」。

/* ---------- 小工具 ---------- */
const R = (rect) => ({ ix0: rect[0] + 1, iy0: rect[1] + 1, ix1: rect[0] + rect[2] - 1, iy1: rect[1] + rect[3] - 1 });
const T = (text, rewards) => ({ text, rewards: rewards || [] });
const rw = (kind, quantity = 1, extra) => ({ kind, quantity, ...(extra || {}) });
const LOCK = {
  guest: '門鎖著。門把上掛著「請勿打擾」的牌子，裡面沒有聲音。',
  guestNoise: '門鎖著。貼著門聽，裡面有東西在地毯上拖著走。',
  staff: '「員工專用」。門鎖著，門縫底下一片黑。',
  service: '服務梯的門鎖著，要員工鑰匙。',
};
// 客房家具：床頭靠著門對面的牆，床頭櫃在床頭旁，衣櫃、書桌、行李避開門口
function guest(rect, side, door, t = {}, opt = {}) {
  const { ix0, iy0, ix1, iy1 } = R(rect), out = [], used = new Set();
  const D = side === 'E' || side === 'W' ? ix1 - ix0 + 1 : iy1 - iy0 + 1, Wd = side === 'E' || side === 'W' ? iy1 - iy0 + 1 : ix1 - ix0 + 1;
  const dv = side === 'E' || side === 'W' ? door[1] - iy0 : door[0] - ix0;
  const map = (u, v) => side === 'E' ? [ix0 + u, iy0 + v] : side === 'W' ? [ix1 - u, iy0 + v] : side === 'S' ? [ix0 + v, iy0 + u] : [ix0 + v, iy1 - u];
  const head = { E: 'W', W: 'E', S: 'N', N: 'S' }[side];
  for (const u of [D - 1, D - 2]) used.add(`${u},${dv}`);
  const put = (k, u0, v0, du = 1, dvv = 1, extra = {}) => {
    if (u0 < 0 || v0 < 0 || u0 + du > D || v0 + dvv > Wd) return false;
    const cells = []; for (let a = 0; a < du; a++) for (let b = 0; b < dvv; b++) cells.push([u0 + a, v0 + b]);
    if (cells.some(([u, v]) => used.has(`${u},${v}`))) return false;
    cells.forEach(([u, v]) => used.add(`${u},${v}`));
    const ws = cells.map(([u, v]) => map(u, v)), xs = ws.map(p => p[0]), ys = ws.map(p => p[1]);
    out.push({ k, at: [Math.min(...xs), Math.min(...ys)], w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1, ...extra }); return true;
  };
  const vb = dv <= 1 ? Wd - 2 : 1, num = opt.num || '';
  put('bed', 0, vb, 2, 1, { name: `${num} 床鋪`, head, room: num });
  if (!put('nightstand', 0, vb - 1, 1, 1, { name: `${num} 床頭櫃`, room: num, ...(t.nightstand || {}) })) put('nightstand', 0, vb + 1, 1, 1, { name: `${num} 床頭櫃`, room: num, ...(t.nightstand || {}) });
  const far = dv >= Wd / 2 ? 0 : Wd - 1, near = Wd - 1 - far;
  put('wardrobe', D - 1, far, 1, 1, { name: `${num} 衣櫃`, room: num, ...(t.wardrobe || {}) });
  if (!put('desk', 0, Wd - 1 === vb ? 0 : Wd - 1, 1, 1, { name: `${num} 書桌`, room: num, ...(t.desk || {}) })) put('desk', 2, far, 1, 1, { name: `${num} 書桌`, room: num, ...(t.desk || {}) });
  put('chair', 1, Wd - 1 === vb ? 0 : Wd - 1, 1, 1, { name: '椅子' });
  put('fridge', D - 2, far, 1, 1, { name: `${num} 迷你吧`, room: num, ...(t.fridge || {}) });
  if (t.luggage) put('luggage', D - 2, near === dv ? (near ? near - 1 : 1) : near, 1, 1, { name: `${num} 行李`, room: num, ...t.luggage });
  return out;
}
const enemy = (at, id = 'infected', extra = {}) => ({ k: 'enemy', at, name: '感染者', enemyId: id, state: 'idle', ...extra });
const doc = (at, name, text, rewards) => ({ k: 'document', at, name, ...T(text, rewards) });
const look = (at, name, text, rewards) => ({ k: 'investigation', at, name, ...T(text, rewards) });

/* ================= 3 樓：客房（起點） ================= */
const F3 = {
  id: 'hotel_3f', plan: '3F', name: '廢棄旅館 3 樓', level: 3,
  floorOf: r => r.k === 'hall' ? 'carpet' : r.n.startsWith('製冰機') || r.k === 'stair' ? 'tile' : 'wood',
  open: [[7, 5], [33, 5], [5, 8], [7, 8]],
  doors: [
    { at: [5, 24], name: '301 房門' }, { at: [7, 24], name: '302 房門' },
    { at: [5, 18], name: '303 房門', locked: true, lockText: '303 的門鎖著。門把上掛著「請勿打擾」，牌子背面用原子筆寫著「只送餐」。' },
    { at: [7, 18], name: '304 房門' },
    { at: [5, 13], name: '305 房門', locked: true, lockText: LOCK.guestNoise },
    { at: [7, 13], name: '306 房門' },
    { at: [5, 3], name: '服務梯門', locked: true, lockText: LOCK.service },
    { at: [7, 2], name: '布巾間門', locked: true, lockText: '布巾滑槽間的門鎖著。門縫飄出一股悶住的霉味。' },
    { at: [12, 4], name: '307 房門', locked: true, lockText: LOCK.guest }, { at: [17, 4], name: '309 房門', locked: true, lockText: LOCK.guest },
    { at: [22, 4], name: '311 房門', locked: true, lockText: LOCK.guest }, { at: [26, 4], name: '清潔間門', locked: true, lockText: LOCK.staff },
    { at: [14, 6], name: '308 房門', locked: true, lockText: LOCK.guest },
    { at: [19, 6], name: '310 房門', locked: true, lockText: '310 的門鎖著。裡面有人壓低聲音說話，你一靠近，聲音就停了。' },
    { at: [24, 6], name: '312 房門', locked: true, lockText: LOCK.guest },
    { at: [28, 5], name: '防火門', open: true },
    { at: [30, 4], name: '往頂樓的門', locked: true, lockText: '門只推得開一條縫，門鏈從另一邊扣著。冷風從縫裡灌進來。' },
    { at: [34, 4], name: 'STAFF ONLY', locked: true, lockText: '鐵門上寫著 STAFF ONLY。旁邊的讀卡器沒有亮，門把轉不動。' },
    { at: [33, 8], name: '313 房門', locked: true, lockText: LOCK.guest }, { at: [33, 13], name: '315 房門', locked: true, lockText: LOCK.guest },
    { at: [33, 18], name: '317 房門', locked: true, lockText: LOCK.guest },
    { at: [36, 6], name: '314 房門', locked: true, lockText: LOCK.guest }, { at: [36, 11], name: '316 房門', locked: true, lockText: LOCK.guestNoise },
    { at: [36, 17], name: '318 房門', locked: true, lockText: LOCK.guest },
    { at: [35, 22], name: '逃生門' },
  ],
  windows: [[1, 28, 4, 28], [0, 23, 0, 26], [8, 28, 11, 28], [12, 23, 12, 26], [12, 18, 12, 19], [12, 13, 12, 14], [0, 17, 0, 19], [0, 12, 0, 14], [0, 7, 0, 9],
    [11, 0, 13, 0], [16, 0, 18, 0], [21, 0, 23, 0], [13, 11, 15, 11], [18, 11, 20, 11], [23, 11, 26, 11], [28, 7, 28, 9], [28, 12, 28, 14], [28, 17, 28, 19],
    [40, 5, 40, 7], [40, 10, 40, 12], [40, 15, 40, 20], [34, 28, 39, 28]],
  objects: [
    { k: 'spawn', at: [3, 25], name: '麥琪起點' },
    // 301：停電、緊急照明的紅光
    ...guest([0, 21, 5, 7], 'E', [5, 24], {
      nightstand: T('床頭櫃上的電子鐘停在 20:00，就是停電那一刻。抽屜裡有一卷沒拆封的繃帶。', [rw('bandage')]),
      desk: T('服務手冊翻到最後一頁，印著三樓的逃生路線圖：東側逃生梯。旁邊一行小字：「電梯火災時請勿搭乘。」'),
      fridge: T('迷你吧的燈熄了。裡面剩礦泉水、一小瓶威士忌和一個打火機。'),
      wardrobe: T('衣櫃裡只有你自己的外套。口袋裡的案件資料夾還在：一宗「曾接受治療的患者攻擊他人」的傷人案。委託人一家就住在這間旅館。'),
    }, { num: '301' }),
    look([1, 26], '301 窗戶', '窗框的油漆結住了，推不開。街口的警察對著人群開槍，一輛公車橫在路中間。正下方，大廳的落地窗破了一個大洞。窗外一公尺有生鏽的消防梯。'),
    // 302、304、306
    ...guest([7, 21, 5, 7], 'W', [7, 24], {
      nightstand: T('床頭櫃上有一張旅館便條紙：有人記下三次敲門聲，最後一行用力寫著「不是房務」。'),
      wardrobe: T('衣櫃裡壓著沒受潮的床單，可以拆成乾淨的布料。', [rw('cloth')]),
      luggage: T('行李箱被粗暴翻過，衣物散了一地。夾層裡有一張往城外的車票，日期就是今天。'),
    }, { num: '302' }),
    ...guest([7, 16, 5, 5], 'W', [7, 18], {
      nightstand: T('床頭櫃裡有一張折成四角的紙，上面寫著「不要去找房務」。'),
      luggage: T('行李夾層有一包沒拆封的急救敷料包。', [rw('med')]),
    }, { num: '304' }),
    ...guest([7, 11, 5, 5], 'W', [7, 13], {
      wardrobe: T('衣櫃底下有一組電筒的電路板，燈早就壞了，零件還能拆。', [rw('electronics')]),
      nightstand: T('床頭櫃上排著一排藥罐，標籤全被撕掉。抽屜裡有一份「ARC 合作門診」的長期住房單，房號 306。', [rw('painkiller')]),
    }, { num: '306' }),
    { k: 'body', at: [9, 14], name: '看護', text: '穿看護制服的男人倒在床邊，名牌寫著「卡爾」。床架上垂著兩條束帶，被扯斷了。', rewards: [rw('antibiotic')] },
    // 鎖著的客房也放家具（回訪時用）
    ...guest([0, 16, 5, 5], 'E', [5, 18], {}, { num: '303' }), ...guest([0, 11, 5, 5], 'E', [5, 13], {}, { num: '305' }),
    // 製冰機間、電梯廳
    { k: 'cabinet', at: [1, 7], name: '販賣機', text: '販賣機的玻璃破了，裡面只剩幾包被踩碎的餅乾。', blocksMove: true },
    { k: 'cabinet', at: [1, 9], name: '清潔備品櫃', text: '清潔備品櫃裡有一瓶還沒開封的工業清潔劑。', rewards: [rw('chemicals')] },
    look([9, 7], '電梯', '兩座電梯的門都關著。樓層燈停在 3，停電之後就沒再動過。門縫很窄，徒手扳不開。'),
    // 西段走廊：房務推車、消防栓箱
    { k: 'cart', at: [6, 10], name: '房務推車', blocksMove: false, text: '房務推車的工作表停在三樓。303、305、306 被紅筆圈起來，旁邊寫著「只送餐，不打掃」。' },
    { k: 'cabinet', at: [6, 16], name: '消防栓箱', text: '消防栓箱的玻璃裂了一角。你用手肘敲開剩下的玻璃，取下裡面那把消防斧。', rewards: [rw('fireaxe')], blocksMove: false, noise: 6 },
    { k: 'blood', at: [6, 20], name: '血跡', blocksMove: false },
    // 中段：防火門前的路障（擠得過去）
    { k: 'luggage', at: [29, 5], name: '路障', blocksMove: false, text: '' },
    { k: 'casings', at: [31, 5], name: '彈殼', blocksMove: false },
    // 東段：盡頭的窗、逃生梯
    look([35, 20], '走廊盡頭的窗', '窗簾縫透進街上的白光。探照燈掃過對面的大樓，一輛警車停在路口，車門開著，裡面沒有人。'),
    { k: 'stairs', at: [37, 24], w: 2, h: 2, name: '往下：2 樓', targetFloor: 'hotel_2f', arrivalX: 36, arrivalY: 26, oneWayText: '逃生門在你身後關上了。樓梯間這一側沒有門把。' },
    { k: 'cabinet', at: [39, 27], name: '滅火器', text: '牆上掛著一支滅火器，壓力錶還在綠色區。太重了，你沒有拿。' },
    { k: 'stairs', at: [29, 1], w: 2, h: 2, name: '往上：頂樓', targetFloor: 'hotel_rf', arrivalX: 30, arrivalY: 4 },
    // 敵人：開場撞門的浴袍住客、303 門口穿制服的、樓梯間面壁的
    enemy([6, 23], 'infected', { name: '穿浴袍的感染者', aggro: true }),
    enemy([6, 8], 'infected', { name: '穿旅館制服的感染者' }),
    enemy([36, 24], 'infected', { name: '面壁的感染者' }),
  ],
};

/* ================= 2 樓：客房西翼＋宴會廳 ================= */
const F2 = {
  id: 'hotel_2f', plan: '2F', name: '廢棄旅館 2 樓', level: 2,
  floorOf: r => r.k === 'hall' ? 'carpet' : r.n.startsWith('宴會廳前廳') || r.k === 'stair' ? 'tile' : 'wood',
  open: [[6, 26], [14, 26], [15, 26], [33, 27], [33, 14], [33, 15], [17, 23], [17, 24],
    ...[20, 21, 28, 29].map(x => [x, 21]), ...Array.from({ length: 14 }, (_, i) => [18 + i, 26])],
  doors: [
    { at: [5, 3], name: '服務梯門', locked: true, lockText: LOCK.service },
    { at: [5, 8], name: '樓層備品間', locked: true, lockText: LOCK.staff },
    { at: [7, 3], name: '布巾間門', locked: true, lockText: '布巾滑槽間的門鎖著。' },
    { at: [7, 8], name: '電梯廳門', locked: true, lockText: '電梯廳的玻璃門被一條鐵鍊纏住，鎖頭是新的。' },
    { at: [5, 13], name: '206 房門' }, { at: [7, 13], name: '201 房門', locked: true, lockText: LOCK.guest },
    { at: [5, 18], name: '204 房門' }, { at: [7, 18], name: '205 房門', locked: true, lockText: '205 的門被木板從外面釘死了。釘子很新，木板上用噴漆寫著「別開」。' },
    { at: [5, 23], name: '202 房門' }, { at: [7, 23], name: '203 房門', locked: true, lockText: '203 的門上有三個彈孔，從裡面往外打的。門鎖著，裡面沒有聲音。' },
    { at: [15, 7], name: '楓葉廳門', locked: true, lockText: '楓葉廳的雙開門被椅子從裡面卡住了。' },
    { at: [22, 7], name: '新娘休息室', locked: true, lockText: '門鎖著。門上掛的「新娘休息室」牌子歪了一邊。' },
    { at: [27, 7], name: '衣帽間', locked: true, lockText: '衣帽間的捲簾拉下來鎖住了。' },
    { at: [31, 7], name: '保全室', locked: true, lockText: '保全室的門鎖著。門上的小窗被報紙從裡面糊住。' },
    { at: [36, 7], name: '員工通道', locked: true, lockText: LOCK.staff },
  ],
  windows: [[0, 12, 0, 14], [0, 17, 0, 19], [0, 22, 0, 24], [1, 28, 32, 28], [40, 8, 40, 20], [13, 0, 18, 0], [34, 28, 39, 28]],
  objects: [
    // 東側樓梯：上面的門回不去，往下被堵死
    { k: 'stairs', at: [37, 24], w: 2, h: 2, name: '東側樓梯', blockText: '往上，逃生門關著，這一側沒有門把。往下，樓梯被床墊、衣櫃和椅子堵得死死的，有人從上面把路封了。', variant: 'blocked' },
    { k: 'crate', at: [38, 26], name: '堆起來的家具' }, { k: 'crate', at: [39, 25], name: '堆起來的家具' },
    // 保全屍體：靠著東側樓梯口，槍還在身上
    { k: 'body', at: [31, 27], name: '保全', text: '穿保全制服的男人靠著樓梯口坐著，已經沒有呼吸。腰上的槍套還扣著：一把貝瑞塔 92F，彈匣裡剩 6 發。口袋裡有一張紙條：「一樓沒有燈。」', rewards: [rw('pistol', 1, { mag: 6 }), rw('gunpowder')] },
    { k: 'casings', at: [26, 27], name: '彈殼' }, { k: 'blood', at: [24, 27], name: '血跡' },
    look([20, 27], '落地窗', '整排落地窗對著大街。探照燈每隔幾秒掃過一次，窗前的人影在街上看得一清二楚。玻璃上有兩個彈孔，從外面打進來的。'),
    // 客房
    ...guest([0, 11, 5, 5], 'E', [5, 13], {
      luggage: T('門邊的行李箱裡，有一個防潮盒裝著 3 發 9mm 子彈。旁邊的紙條寫著「別在走廊開槍」。', [rw('ammo9', 3)]),
      nightstand: T('抽屜裡有半盒喉糖和一張就診號碼牌。'),
    }, { num: '206' }),
    ...guest([0, 16, 5, 5], 'E', [5, 18], {
      nightstand: T('床頭櫃裡的繃帶還在醫療袋裡，袋子上寫著「包紮完才移動傷者」。', [rw('bandage')]),
      wardrobe: T('衣櫃門被床單綁住，像是有人想擋住外面的東西。', [rw('cloth')]),
    }, { num: '204' }),
    ...guest([0, 21, 5, 5], 'E', [5, 23], {
      desk: T('桌上留著一張撤離便條：「下到一樓後往大廳南門走。走廊有聲音，先關門。」'),
    }, { num: '202' }),
    look([1, 23], '202 窗戶', '窗外就是消防梯的二樓平台。窗戶從裡面鎖著。'),
    ...guest([7, 11, 5, 5], 'W', [7, 13], {}, { num: '201' }), ...guest([7, 16, 5, 5], 'W', [7, 18], {}, { num: '205' }), ...guest([7, 21, 5, 5], 'W', [7, 23], {}, { num: '203' }),
    // 宴會廳：圓桌、倒下的椅子
    ...[[15, 10], [20, 10], [25, 10], [15, 15], [20, 15], [25, 15], [29, 12]].map(([x, y]) => ({ k: 'table', at: [x, y], w: 2, h: 2, name: '宴會圓桌' })),
    ...[[14, 10], [17, 11], [19, 15], [22, 16], [24, 10], [27, 11], [28, 14], [31, 13]].map(([x, y]) => ({ k: 'chair', at: [x, y], name: '椅子' })),
    { k: 'counter', at: [34, 9], w: 1, h: 6, name: '吧台', text: '吧台後面的酒櫃被翻過，只剩幾瓶打破的。收銀機開著，裡面是空的。' },
    { k: 'plant', at: [18, 24], name: '盆栽' }, { k: 'plant', at: [31, 22], name: '盆栽' },
    { k: 'sofa', at: [22, 23], w: 2, h: 1, name: '沙發' },
    // 宴會樓梯往下
    { k: 'stairs', at: [13, 22], w: 2, h: 2, name: '往下：1 樓大廳', targetFloor: 'hotel_1f', arrivalX: 16, arrivalY: 26 },
    // 敵人：從兩頭夾過來
    enemy([22, 27], 'infected', { name: '感染者' }),
    enemy([6, 20], 'infected', { name: '感染者' }),
  ],
};

/* ================= 1 樓：大廳與後場 ================= */
const F1 = {
  id: 'hotel_1f', plan: '1F', name: '廢棄旅館 1 樓', level: 1,
  floorOf: r => ['辦公室', '行李寄放間', '員工'].some(s => r.n.startsWith(s)) ? 'wood' : 'tile',
  open: [[7, 12], [7, 13], [7, 14], [7, 16], [7, 17], [8, 15], [9, 15], [10, 15], [11, 15], [33, 17], [33, 18], [33, 19],
    ...Array.from({ length: 13 }, (_, i) => [13 + i, 15]), [9, 6]],
  doors: [
    { at: [6, 12], name: '辦公室門' }, { at: [5, 14], name: '備品間門' }, { at: [5, 20], name: '公共衛浴門' },
    { at: [14, 12], name: '行李寄放間門' },
    { at: [3, 6], name: '讀卡鐵門', locked: true, lockText: '這扇鐵門比客房門厚得多。門框上刻著一根杖，杖上纏著一條蛇。旁邊的讀卡器沒有亮，配電好像是另外一路。' },
    { at: [9, 11], name: '員工區門', locked: true, lockText: '門上貼著「員工專用」，門鎖著。後面是電梯廳和員工通道。' },
    { at: [27, 15], name: '貨梯', locked: true, lockText: '大廳後方的貨梯，鐵柵門拉上了。按鈕沒有反應。' },
    { at: [35, 22], name: '東側樓梯門', locked: true, lockText: '樓梯間的門推不開，好像被什麼東西從裡面頂住了。' },
    { at: [20, 28], name: '南門', open: true, variant: 'auto' },
    // 後場（第一次全部鎖著；回訪時用）
    { at: [3, 4], name: '服務梯門', locked: true, lockText: LOCK.service }, { at: [8, 4], name: '洗衣房門', locked: true, lockText: LOCK.staff },
    { at: [13, 4], name: '員工宿舍門', locked: true, lockText: LOCK.staff }, { at: [16, 4], name: '往 B2 的門', locked: true, lockText: LOCK.staff },
    { at: [20, 4], name: '更衣室門', locked: true, lockText: LOCK.staff }, { at: [25, 4], name: '總機室門', locked: true, lockText: LOCK.staff },
    { at: [31, 4], name: '卸貨口門', locked: true, lockText: LOCK.staff }, { at: [36, 4], name: '往 B1 的門', locked: true, lockText: LOCK.staff },
    { at: [22, 6], name: '員工餐廳門', locked: true, lockText: LOCK.staff }, { at: [31, 6], name: '廚房門', locked: true, lockText: LOCK.staff },
    { at: [35, 8], name: '冷藏室門', locked: true, lockText: '冷藏室的門把上綁著一條圍裙，綁得很緊。' }, { at: [35, 13], name: '乾貨倉門', locked: true, lockText: LOCK.staff },
  ],
  windows: [[8, 28, 18, 28], [22, 28, 32, 28], [40, 16, 40, 20], [0, 7, 0, 10]],
  objects: [
    // 宴會樓梯（大廳裡的開放樓梯）
    { k: 'stairs', at: [13, 22], w: 2, h: 2, name: '往上：2 樓', targetFloor: 'hotel_2f', arrivalX: 16, arrivalY: 25, ascend: 'N' },
    // 辦公室：保險箱、文件、讀卡門
    { k: 'desk', at: [2, 9], w: 2, h: 1, name: '值班書桌', text: '值班表的最後一欄沒有人簽退。抽屜裡夾著一張維修單：「地下讀卡門失去供電，沒有授權切勿強制啟動。」簽收欄蓋著一個看不清楚的研究單位章。' },
    { k: 'chair', at: [3, 10], name: '椅子' },
    { k: 'cabinet', at: [1, 7], name: '保險箱', text: '牆角的保險箱開著，密碼盤停在 1987。裡面只剩一張紙條：「303、305、306 有狀況，不要報警。」' },
    { k: 'shelf', at: [5, 7], name: '檔案櫃', text: '檔案櫃裡是一疊住房合約，抬頭都是「ARC 合作門診」，長期包下 303、305、306。' },
    // 備品間：廚師感染者、鐵撬、AED
    { k: 'shelf', at: [1, 13], w: 2, h: 1, name: '備品架', text: '備品架後面壓著一包員工急救袋，還有一支鐵撬。牆上的 AED 箱是空的。', rewards: [rw('med'), rw('crowbar')] },
    { k: 'crate', at: [3, 16], name: '木箱', text: '房務維修箱裡是一組沒用過的固定夾板。', rewards: [rw('splint')] },
    enemy([2, 15], 'infected', { name: '穿廚師服的感染者' }),
    // 公共衛浴
    { k: 'toilet', at: [1, 18], name: '馬桶', direction: 90 }, { k: 'toilet', at: [1, 20], name: '馬桶', direction: 90 },
    { k: 'sink', at: [4, 24], name: '洗手台', direction: 270, text: '洗手台下的維修櫃裡有一瓶密封的清潔原料。', rewards: [rw('chemicals')] },
    { k: 'sink', at: [4, 26], name: '洗手台', direction: 270 },
    // 行李寄放間、櫃檯
    { k: 'shelf', at: [13, 7], w: 4, h: 1, name: '行李架' }, { k: 'luggage', at: [15, 9], name: '寄放的行李', text: '行李箱夾層藏著防潮封裝的繃帶。', rewards: [rw('bandage')] },
    { k: 'cabinet', at: [16, 10], name: '泊車鑰匙櫃', text: '泊車鑰匙櫃上了鎖。玻璃後面掛著一排車鑰匙，每一把都綁著車位號碼的牌子，最下面那把寫著 B2-17。' },
    { k: 'counter', at: [13, 14], w: 12, h: 1, name: '接待櫃檯' },
    doc([18, 13], '入住簿', '入住簿翻到停電那一天。303、305、306 三間房的備註欄寫著同一句話：「ARC 合作門診，長期包房，只送餐。」'),
    look([24, 13], '櫃檯後的配電箱', '櫃檯後面的小配電箱，開關全跳掉了。最下面一排貼著手寫標籤：「地下讀卡門　獨立迴路」，那一格是空的。'),
    // 大廳
    ...[[10, 18], [10, 21], [26, 18], [26, 21]].map(([x, y]) => ({ k: 'sofa', at: [x, y], w: 2, h: 1, name: '沙發' })),
    ...[[11, 19], [27, 19]].map(([x, y]) => ({ k: 'table', at: [x, y], name: '茶几' })),
    { k: 'table', at: [11, 20], name: '茶几', text: '茶几上兩杯冷掉的茶還在原位。杯底壓著一張等車的便條，接送車一直沒有來。' },
    { k: 'plant', at: [8, 26], name: '盆栽' }, { k: 'plant', at: [31, 26], name: '盆栽' },
    { k: 'luggage', at: [22, 24], name: '行李箱', text: '行李箱裡的衣服都濕了，只有一小瓶露營用燃料封口完整。', rewards: [rw('fuel')] },
    { k: 'body', at: [29, 25], name: '倒臥身影', text: '倒在落地窗邊的人手裡攥著一張房務單，上面圈起三樓東側樓梯。外套口袋裡有一包止痛藥。', rewards: [rw('painkiller')] },
    { k: 'glass', at: [28, 27], name: '碎玻璃' },
    // 大廳酒吧
    { k: 'counter', at: [38, 16], w: 1, h: 5, name: '酒吧吧台' },
    // 後場樓梯（鎖在員工區裡，回訪時用）
    { k: 'stairs', at: [36, 1], w: 2, h: 2, name: '往下：B1', targetFloor: 'hotel_b1', arrivalX: 38, arrivalY: 6 },
    { k: 'stairs', at: [16, 1], w: 2, h: 2, name: '往下：B2', targetFloor: 'hotel_b2', arrivalX: 17, arrivalY: 4 },
    // 南門出口
    { k: 'exit', at: [20, 27], name: '離開旅館' },
    // 敵人：大廳 3 隻
    enemy([15, 19], 'infected'), enemy([24, 18], 'infected'), enemy([28, 24], 'infected'),
  ],
};

/* ================= B1、B2、頂樓：這次只蓋空殼 ================= */
const FB1 = {
  id: 'hotel_b1', plan: 'B1', name: '旅館地下設備層', level: -1, floorOf: () => 'walk',
  open: [[37, 8], [18, 11], [19, 11]],
  doors: [{ at: [3, 6], name: '工具間門' }, { at: [16, 8], name: '鍋爐間門' }, { at: [28, 8], name: '配電室門' }, { at: [26, 13], name: '貨梯門', locked: true, lockText: '貨梯沒有電。' },
    { at: [18, 19], name: '厚重鐵門', locked: true, lockText: '厚重的鐵門。門框上也刻著杖和蛇，只是杖頭畫成了一支針頭。讀卡器沒有亮。' }],
  objects: [
    { k: 'stairs', at: [36, 2], w: 2, h: 2, name: '往上：1 樓', targetFloor: 'hotel_1f', arrivalX: 39, arrivalY: 4, ascend: 'N' },
    look([27, 3], '配電盤', '配電盤上貼著一排手寫標籤，其中一格寫著「地下讀卡門　獨立迴路」。'),
    { k: 'crate', at: [25, 2], w: 2, h: 2, name: '發電機' },
  ],
};
const FB2 = {
  id: 'hotel_b2', plan: 'B2', name: '旅館地下停車場', level: -2, floorOf: () => 'lot',
  open: [[7, 4], [16, 4], [36, 4], [37, 4], [38, 4], ...Array.from({ length: 22 }, (_, i) => [18, 5 + i]).filter((_, i) => i % 4 !== 3)],
  doors: [{ at: [31, 4], name: '收費亭門' }],
  objects: [
    { k: 'stairs', at: [16, 1], w: 2, h: 2, name: '往上：1 樓', targetFloor: 'hotel_1f', arrivalX: 17, arrivalY: 4, ascend: 'N' },
    look([12, 10], 'B2-17', '地上的車位號碼是 B2-17。'),
  ],
};
const FRF = {
  id: 'hotel_rf', plan: 'RF', name: '旅館頂樓', level: 4, floorOf: () => 'walk',
  open: [[2, 5], [30, 4], [12, 7], [12, 8], [12, 9], [12, 10], [28, 7], [28, 8], [28, 9], [28, 10], ...[34, 35, 36, 37, 38, 39].map(x => [x, 21])],
  doors: [{ at: [14, 6], name: '水塔間門' }, { at: [22, 6], name: '機房門', locked: true, lockText: '機房的門鎖著。' }],
  objects: [
    { k: 'stairs', at: [29, 1], w: 2, h: 2, name: '往下：3 樓', targetFloor: 'hotel_3f', arrivalX: 32, arrivalY: 3 },
    look([39, 12], '木板', '一塊木板架在女兒牆上，另一頭搭著隔壁大樓的屋頂。'),
  ],
};

module.exports = { floors: [F3, F2, F1, FB1, FB2, FRF] };
