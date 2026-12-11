// 旅館平面圖（2026-12-11 主人定案的全新設計）：每層房間的矩形；render-plan.cjs 也用這個檔畫平面圖。
// 門、窗、敵人、編號（doors／windows／enemies／points）在這裡只是畫圖用，遊戲用的正本在 spec.cjs。
// 座標和 tools/hotel 相同：格線座標，x 往東、y 往南，南邊 y=28 是大街；房間 [x, y, 寬, 高]。
// k: room 進得去 / hall 走廊 / stair 樓梯 / lock 第一次進不去 / out 戶外 / void 沒有樓板
// 門 s: open 開著 / closed 關著可開 / lock 鎖住 / block 被堵住 / oneway 過去就回不來 / exit 出口
// 點 c: look 調查 / item 有東西可拿 / hint 伏筆；n 是定案時調查文字清單的編號（spec.cjs 的註解）
const W = 40, H = 28;
// 上下對齊的直通設施（每一層同一個位置）
const CORE = {
  stairB: [0, 6, 4, 6],    // 西側逃生梯
  shaft: [19, 3, 6, 3],    // 電梯井（兩座）
  ehall: [19, 6, 6, 6],    // 電梯廳
  stairA: [25, 6, 5, 6],   // 主樓梯
  svc: [36, 6, 4, 9],      // 員工梯＋員工電梯
  priv: [9, 0, 10, 6],     // 讀卡門後的私人樓梯井（只有 1 樓有門）
};
const FLOORS = [
{ id: '3F', name: '3 樓　客房（起點）', rooms: [
  { r: CORE.stairB, n: '西側逃生梯\n↓ 2 樓', k: 'stair', tag: 'route' },
  { r: [4, 6, 5, 6], n: '301', k: 'room' },
  { r: [9, 6, 5, 6], n: '303', k: 'lock' },
  { r: [14, 6, 5, 6], n: '製冰機\n販賣機', k: 'room' },
  { r: CORE.ehall, n: '電梯廳', k: 'hall', tag: 'route' },
  { r: CORE.shaft, n: '電梯井（停電）', k: 'lock', tag: 'hint' },
  { r: CORE.stairA, n: '主樓梯\n腳踏車鎖', k: 'lock' },
  { r: [30, 6, 6, 6], n: '305', k: 'lock' },
  { r: CORE.svc, n: '員工梯\n布巾間', k: 'lock' },
  { r: [0, 12, 36, 3], n: '走廊', k: 'hall', tag: 'route' },
  { r: [0, 15, 5, 7], n: '302', k: 'lock' },
  { r: [5, 15, 5, 7], n: '304', k: 'room', tag: 'route' },
  { r: [10, 15, 5, 7], n: '306\n門鏈扣著', k: 'room', tag: 'route' },
  { r: [15, 15, 5, 7], n: '308', k: 'room', tag: 'route' },
  { r: [20, 15, 5, 7], n: '310\n裡面有東西', k: 'room' },
  { r: [25, 15, 5, 7], n: '312\n起點', k: 'room', tag: 'route' },
  { r: [30, 15, 10, 7], n: '314 套房\n數字鍵盤鎖', k: 'lock', tag: 'hint' },
  { r: [0, 22, 40, 6], n: '（下面是 2 樓露台）', k: 'void' },
 ], doors: [
  { at: [28, 15], s: 'closed' }, { at: [27, 12], s: 'lock' }, { at: [32, 12], s: 'lock' }, { at: [36, 13], s: 'lock' }, { at: [31, 15], s: 'lock' },
  { at: [21, 15], s: 'closed' }, { at: [19, 15], s: 'closed' }, { at: [15, 19], s: 'closed' }, { at: [10, 19], s: 'closed' },
  { at: [11, 15], s: 'closed' }, { at: [6, 15], s: 'closed' }, { at: [3, 15], s: 'lock' }, { at: [6, 12], s: 'open' }, { at: [12, 12], s: 'lock' }, { at: [2, 12], s: 'oneway' },
 ], open: [[20, 12, 24, 12], [15, 12, 18, 12]],
 windows: [[1, 22, 39, 22], [0, 13, 0, 14]],
 enemies: [[22, 19], [13, 13.3], [13.8, 13.8]],
 points: [
  { n: '3-01', p: [26, 16.5], c: 'item' }, { n: '3-02', p: [27.5, 21.3], c: 'look' }, { n: '3-03', p: [29, 20], c: 'look' },
  { n: '3-04', p: [22, 7], c: 'item' }, { n: '3-05', p: [20, 9], c: 'hint' }, { n: '3-06', p: [23.5, 20.5], c: 'item' },
  { n: '3-07', p: [17.5, 20.5], c: 'look' }, { n: '3-08', p: [12.5, 16.5], c: 'item' }, { n: '3-09', p: [7.5, 20.5], c: 'item' },
  { n: '3-10', p: [12.6, 14.3], c: 'look' }, { n: '3-11', p: [16.5, 8], c: 'hint' }, { n: '3-12', p: [7.5, 10.5], c: 'item' },
 ], route: [[27, 19], [28, 16], [28, 13.5], [22, 13.5], [22, 8], [22, 13.5], [19, 13.5], [19, 17], [15, 19], [10, 19], [6, 17], [6, 13.5], [2, 13.5], [2, 9]],
},
{ id: '2F', name: '2 樓　客房、健身房、早餐廳', rooms: [
  { r: CORE.stairB, n: '西側逃生梯\n往下長滿菌絲', k: 'stair', tag: 'route' },
  { r: [4, 6, 5, 6], n: '201\n裡面有人', k: 'lock' },
  { r: [9, 6, 5, 6], n: '203', k: 'room' },
  { r: [14, 6, 5, 6], n: '自助\n洗衣間', k: 'room' },
  { r: CORE.ehall, n: '電梯廳', k: 'hall' },
  { r: CORE.shaft, n: '電梯井', k: 'lock' },
  { r: CORE.stairA, n: '主樓梯\n↓ 1 樓', k: 'stair', tag: 'route' },
  { r: [30, 6, 6, 6], n: '商務中心', k: 'room' },
  { r: CORE.svc, n: '員工梯\n備品間', k: 'lock' },
  { r: [0, 12, 36, 3], n: '走廊', k: 'hall', tag: 'route' },
  { r: [0, 15, 5, 7], n: '202', k: 'lock' },
  { r: [5, 15, 5, 7], n: '204', k: 'room', tag: 'route' },
  { r: [10, 15, 5, 7], n: '206\n裡面有人', k: 'lock' },
  { r: [15, 15, 10, 7], n: '健身房\n（靠走廊是整面玻璃）', k: 'room', tag: 'route' },
  { r: [25, 15, 15, 7], n: '早餐廳', k: 'room' },
  { r: [10, 22, 30, 6], n: '露台（1 樓門廊的屋頂）', k: 'out' },
  { r: [0, 22, 10, 6], n: '', k: 'void' },
 ], doors: [
  { at: [2, 12], s: 'open' }, { at: [6, 12], s: 'lock' }, { at: [12, 12], s: 'closed' }, { at: [16, 12], s: 'open' }, { at: [27, 12], s: 'open' },
  { at: [32, 12], s: 'closed' }, { at: [36, 13], s: 'lock' }, { at: [3, 15], s: 'lock' }, { at: [7, 15], s: 'open' }, { at: [12, 15], s: 'lock' },
  { at: [16, 15], s: 'closed' }, { at: [33, 15], s: 'open' }, { at: [31, 22], s: 'closed' },
 ], open: [[20, 12, 24, 12]],
 windows: [[18, 15, 24, 15], [1, 22, 9, 22], [26, 22, 30, 22], [32, 22, 39, 22], [0, 13, 0, 14]],
 enemies: [[20, 18], [22, 20], [19, 20.5], [10, 13.5], [34, 18], [37, 20]],
 points: [
  { n: '2-01', p: [2.8, 12.8], c: 'look' }, { n: '2-02', p: [8.5, 20.5], c: 'item' }, { n: '2-03', p: [6.5, 18], c: 'look' },
  { n: '2-04', p: [11, 7.5], c: 'hint' }, { n: '2-05', p: [17.5, 7.5], c: 'item' }, { n: '2-06', p: [23.5, 20.5], c: 'item' },
  { n: '2-07', p: [16.5, 20.5], c: 'item' }, { n: '2-08', p: [33, 8], c: 'look' }, { n: '2-09', p: [29, 17], c: 'item' },
  { n: '2-10', p: [38.5, 16.5], c: 'hint' }, { n: '2-11', p: [24, 26.5], c: 'hint' },
 ], route: [[2, 9], [2, 13.5], [7, 13.5], [7, 17], [8.5, 20], [7, 17], [7, 13.5], [16, 13.5], [16, 17], [23, 20], [16, 17], [16, 13.5], [27, 13.5], [27, 9]],
},
{ id: '1F', name: '1 樓　大廳', rooms: [
  { r: [0, 0, 9, 6], n: '洗衣房', k: 'lock' },
  { r: CORE.priv, n: '讀卡鐵門後面\n（往下的私人樓梯）', k: 'lock', tag: 'hint' },
  { r: [25, 0, 11, 6], n: '廚房', k: 'lock' },
  { r: [36, 0, 4, 6], n: '卸貨口', k: 'lock' },
  { r: CORE.stairB, n: '西側逃生梯\n菌絲頂住門', k: 'lock' },
  { r: [4, 6, 5, 6], n: '行李房', k: 'room' },
  { r: [9, 6, 10, 6], n: '辦公室', k: 'room', tag: 'hint' },
  { r: CORE.ehall, n: '電梯廳', k: 'hall' },
  { r: CORE.shaft, n: '電梯井', k: 'lock' },
  { r: CORE.stairA, n: '主樓梯\n↑ 2 樓', k: 'stair', tag: 'route' },
  { r: [30, 6, 6, 6], n: '監控室', k: 'room' },
  { r: CORE.svc, n: '員工梯', k: 'lock' },
  { r: [26, 12, 10, 3], n: '後走道', k: 'hall', tag: 'route' },
  { r: [0, 12, 26, 16], n: '接待大廳', k: 'room', tag: 'route' },
  { r: [26, 15, 14, 13], n: '大廳酒吧', k: 'room' },
 ], doors: [
  { at: [27, 12], s: 'open' }, { at: [32, 12], s: 'closed' }, { at: [36, 13], s: 'lock' }, { at: [14, 12], s: 'closed' }, { at: [6, 12], s: 'closed' },
  { at: [2, 12], s: 'block' }, { at: [14, 6], s: 'lock' }, { at: [13, 28], s: 'block' }, { at: [0, 22], s: 'exit' }, { at: [33, 28], s: 'lock' },
 ], open: [[20, 12, 24, 12], [26, 13, 26, 14], [26, 19, 26, 22]],
 windows: [[1, 28, 11, 28], [15, 28, 25, 28], [27, 28, 31, 28], [35, 28, 39, 28], [0, 14, 0, 20], [0, 24, 0, 27]],
 counter: [[9, 14, 12, 14], [16, 14, 18, 14]],
 enemies: [[18, 17], [8, 19], [12, 24], [20, 24], [5, 25], [31, 20], [36, 24]],
 points: [
  { n: '1-01', p: [11, 13.2], c: 'hint' }, { n: '1-02', p: [17, 13.2], c: 'item' }, { n: '1-03', p: [12, 8], c: 'hint' },
  { n: '1-04', p: [17, 10], c: 'item' }, { n: '1-05', p: [7.5, 10.5], c: 'item' }, { n: '1-06', p: [13, 26.8], c: 'look' },
  { n: '1-07', p: [22, 21], c: 'look' }, { n: '1-08', p: [33, 8], c: 'hint' }, { n: '1-09', p: [37, 17], c: 'item' },
 ], route: [[27, 9], [27, 13.5], [23, 13.5], [20, 16], [14, 15.5], [14, 9], [14, 15.5], [5, 20], [1, 22]],
},
{ id: 'B1', name: 'B1　設備層（這次只蓋空殼）', rooms: [
  { r: CORE.priv, n: '沒有門的水泥牆\n（私人樓梯井經過）', k: 'void', tag: 'hint' },
  { r: CORE.stairB, n: '西側逃生梯\n菌絲的源頭', k: 'lock' },
  { r: [4, 6, 15, 6], n: '配電室、發電機', k: 'lock' },
  { r: CORE.ehall, n: '電梯廳', k: 'hall' }, { r: CORE.shaft, n: '電梯井', k: 'lock' },
  { r: CORE.stairA, n: '主樓梯', k: 'stair' },
  { r: [30, 6, 6, 6], n: '鍋爐間', k: 'lock' },
  { r: CORE.svc, n: '員工梯', k: 'stair' },
  { r: [0, 12, 36, 3], n: '設備走道', k: 'hall' },
  { r: [0, 15, 15, 7], n: '員工更衣室', k: 'lock' }, { r: [15, 15, 10, 7], n: '倉庫', k: 'lock' }, { r: [25, 15, 15, 7], n: '工程部', k: 'lock' },
 ], doors: [], open: [], windows: [], enemies: [], points: [], route: [] },
{ id: 'B2', name: 'B2　停車場（這次只蓋空殼）', rooms: [
  { r: CORE.priv, n: '沒有門的水泥牆', k: 'void', tag: 'hint' },
  { r: CORE.stairB, n: '西側\n逃生梯', k: 'lock' }, { r: [4, 6, 15, 6], n: '機房', k: 'lock' }, { r: CORE.ehall, n: '電梯廳', k: 'hall' }, { r: CORE.shaft, n: '電梯井', k: 'lock' },
  { r: CORE.stairA, n: '主樓梯', k: 'stair' }, { r: [30, 6, 6, 6], n: '收費亭', k: 'room' }, { r: CORE.svc, n: '員工梯', k: 'stair' },
  { r: [0, 12, 40, 16], n: '停車場\n（東南角是往大街的車道，半開的鐵捲門）', k: 'room' },
 ], doors: [], open: [], windows: [], enemies: [], points: [], route: [] },
{ id: 'RF', name: '頂樓（這次只蓋空殼）', rooms: [
  { r: [4, 6, 15, 6], n: '屋頂', k: 'out' }, { r: [0, 12, 40, 10], n: '屋頂', k: 'out' },
  { r: CORE.stairB, n: '西側逃生梯\n鐵柵門＋掛鎖', k: 'lock' },
  { r: [19, 3, 6, 9], n: '電梯機房', k: 'lock' },
  { r: CORE.stairA, n: '（主樓梯只到 3 樓）', k: 'out' },
  { r: [30, 6, 6, 6], n: '水塔', k: 'room' },
  { r: [36, 6, 4, 6], n: '員工梯\n出口', k: 'stair' },
 ], doors: [], open: [], windows: [], enemies: [], points: [], route: [] },
];
module.exports = { W, H, FLOORS, CORE };
