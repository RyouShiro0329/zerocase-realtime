// 旅館 1 樓的家具擺法（草圖階段，等主人看過）。座標同 spec.cjs：px、pz 是中心，face 是背面朝哪邊，free 不貼牆。
// 門、窗、敵人、調查點的位置與文字照舊，仍然寫在 spec.cjs；互動物件的先後順序不變（存檔照順序記「搜過了沒」）。
// 新零件的尺寸（公尺，寬 × 深 × 高）：畫草圖用，做 Blender 零件時照這個做
const SIZE = {
  frontdesk: [7.2, .8, 1.15, '接待櫃檯'], frontdesk2: [5.4, .8, 1.15, '接待櫃檯'], keyrack: [2.6, .3, 2.1, '鑰匙格櫃'], clocks: [2.2, .08, 2.2, '三面時鐘'], ropes: [3.2, .5, 1.0, '紅絨排隊欄'], ropesdown: [2.8, 1.0, 1.0, '倒下的排隊欄'],
  pillar: [.8, .8, 2.75, '柱子'], lobbysofa: [2.2, .95, .85, '長沙發'], sofadown: [2.2, 1.2, .95, '翻倒的長沙發'], lobbyrug: [3.8, 2.8, .02, '地毯'], lobbytable: [1.3, .7, .42, '茶几'], lampdown: [1.6, .5, .4, '倒下的立燈'],
  revolve: [2.6, 2.4, 2.5, '卡死的旋轉門'], doormat: [3.0, 1.6, .02, '門口地墊'], umbstand: [.6, .3, .7, '傘架'], bellstand: [.8, .55, 1.2, '行李員站檯'], bellcartdown: [1.8, 1.1, .9, '翻倒的行李推車'], bellcart: [1.15, .65, 1.8, '行李推車'], bags: [1.6, 1.0, .6, '散落的行李'], bagsmall: [.9, .7, .6, '行李箱'],
  brochure: [.9, .35, 1.6, '觀光簡介架'], atm: [.6, .6, 1.5, '提款機'], floorsign: [.6, .4, 1.6, '樓層指引'], liftsign: [.6, .5, 1.0, '故障立牌'],
  whiteboard: [1.8, .06, 1.9, '排班白板'], binders: [1.8, .4, 2.0, '帳冊櫃'], bossdesk: [2.0, .95, 1.1, '經理的桌子'], filedraw: [.95, .6, 1.35, '檔案櫃'], safe: [.6, .6, .8, '保險箱'],
  bagrack: [2.3, .65, 2.0, '行李架'], bagrack2: [2.3, .65, 2.0, '行李架'], guncase: [1.3, .5, .5, '撬開的長箱'], duffel: [.8, .5, .4, '旅行袋'], tagdesk: [1.3, .55, 1.0, '寄存檯'],
  cctvdesk: [6.4, .85, 2.3, '監控台與螢幕牆'], dvrrack: [.6, .8, 1.9, '主機櫃'], cot: [1.9, .75, .5, '值班行軍床'], keybox: [.7, .15, 1.8, '鑰匙箱'],
  punch: [.8, .15, 1.8, '打卡鐘'], stackchairs: [1.6, .7, 1.5, '疊起來的宴會椅'], stairgate: [4.2, 4.2, 2.6, '往地下室：鐵柵拉下'],
  barcounter: [11, .7, 1.12, '吧台'], backbar: [2.3, .4, 2.2, '酒櫃'], barsink: [1.0, .5, 1.0, '吧台水槽'], barstool: [.4, .4, .8, '高腳椅'], barstooldown: [.8, .4, .4, '倒下的高腳椅'], booth: [2.3, 1.7, 1.2, '卡座'], bartable: [.8, .8, .75, '圓桌'], piano: [1.55, 2.0, 1.4, '平台鋼琴'], podium: [4.6, 3.4, .15, '小舞台'], menu: [.6, .5, 1.4, '酒單立牌'], flowertable: [1.5, 1.5, 1.5, '大花瓶圓桌'], barricade: [3.4, 1.0, 1.7, '堵窗的家具堆'],
};
const p = (mk, px, pz, face, e = {}) => ({ k: 'prop', mk, at: [Math.floor(px), Math.floor(pz)], px, pz, face, ...e });
const free = { free: true }, FLAT = { blocksMove: false, free: true };
const it = (no, e) => ({ no, ...e });   // no：定案時的調查編號（1-01…），草圖上畫編號
const chair = (px, pz, face, e) => p('chair0', px, pz, face, { ...free, ...e });
const lounge = (x, z, dx = 1.55, dz = 1.2) => [p('lobbyrug', x, z, 'N', FLAT), p('lobbysofa', x, z - dz, 'N', free), p('lobbysofa', x, z + dz, 'S', free), p('lobbytable', x, z, 'N', free), p('armchair', x - dx, z, 'W', free), p('armchair', x + dx, z, 'E', free)];
const round = (x, z, f = [[-1, 0], [1, 0]]) => [p('bartable', x, z, 'N', free), ...f.map(([a, b]) => chair(x + a * .5, z + b * .5, a < 0 ? 'W' : a > 0 ? 'E' : b < 0 ? 'N' : 'S'))];
const OBJECTS = [
  // 櫃檯：兩座櫃檯中間留走道通辦公室
  p('frontdesk', 11, 14.5, 'N', { ...free, no: '01' }), p('frontdesk2', 17.5, 14.5, 'N', { ...free, no: '02' }),
  p('keyrack', 9.4, 12.7, 'N'), p('clocks', 12.0, 12.6, 'N', FLAT), p('officechair', 10.3, 13.7, 'S', free), p('officechair', 17.9, 13.6, 'S', free), p('cabinet0', 17.2, 12.75, 'N'), p('firebox', 18.7, 12.65, 'N'),
  p('ropes', 10.6, 16.1, 'N', free), p('ropesdown', 17.3, 16.0, 'N', free),
  // 四根柱子（大廳跨距大，本來就該有；也是躲感染者的掩體）
  ...[[8.0, 17.2], [19.6, 17.2], [8.0, 24.7], [19.0, 24.7]].map(([x, z]) => p('pillar', x, z, 'N', free)),
  // 沙發區三組：西邊、中間完整，東邊被撞翻
  ...lounge(4.6, 18.6), p('floorlamp', 6.3, 17.2, 'N', free),
  ...lounge(15.2, 21.6), p('sidetable', 13.4, 20.4, 'N', free),
  p('lobbyrug', 22.4, 21.6, 'N', FLAT), p('sofadown', 22.3, 20.2, 'N', free), p('lobbysofa', 22.3, 22.9, 'S', free), p('lobbytable', 22.0, 21.6, 'N', free), p('armchair', 24.0, 21.4, 'E', free), p('lampdown', 20.9, 20.0, 'N', free),
  // 旋轉門一帶
  p('revolve', 13.5, 27.95, 'S', { free: true, no: '06' }), p('doormat', 13.5, 26.6, 'N', FLAT), p('bellcartdown', 11.8, 26.2, 'N', free), p('bags', 11.6, 24.9, 'N', free), p('umbstand', 12.0, 28.25, 'S'), p('bellstand', 15.4, 28.05, 'S'), p('bagsmall', 8.6, 23.2, 'N', free),
  // 靠牆的東西
  p('console', 4.6, 12.8, 'N'), p('plantpot', .95, 13.0, 'N', free), p('atm', .85, 20.8, 'W'), p('vending', .9, 24.2, 'W'), p('brochure', 16.9, 28.2, 'S'), p('barricade', 20.0, 27.95, 'S', free), p('flowertable', 11.2, 20.4, 'N', free), p('armchair', 2.4, 27.75, 'S', free), p('sidetable', 3.0, 27.85, 'S', free), p('armchair', 3.6, 27.75, 'S', free), p('armchair', 6.5, 27.75, 'S', free), p('armchair', 7.6, 27.75, 'S', free), ...[[5.0, 28.0], [22.0, 28.0], [25.9, 28.0]].map(([x, z]) => p('plantpot', x, z, 'S', free)), p('console', 26.2, 24.6, 'E'), p('noticeboard', 25.75, 16.6, 'N', { ...FLAT, no: '07' }),
  // 電梯廳
  p('plantpot', 19.85, 6.85, 'N', free), p('plantpot', 25.15, 6.85, 'N', free), p('console', 22.5, 6.8, 'N'), p('liftsign', 23.5, 7.5, 'N', free), p('floorsign', 19.8, 11.6, 'W'), p('armchair', 25.15, 9.4, 'E'), p('sidetable', 25.18, 10.0, 'E', free), p('armchair', 25.15, 10.6, 'E'),
  // 主樓梯：往上照 2 樓，往地下室的梯口拉下鐵柵
  p('stairup', 26.8, 7.8, 'N', { free: true, stair: '往上：2 樓' }), p('stairgate', 29.25, 7.75, 'N', { free: true }),
  // 後走道
  p('stackchairs', 28.4, 15.15, 'S'), p('cart', 31.2, 15.2, 'S', { mk: 'foodcart' }), p('laundrycart', 34.4, 15.15, 'S'), p('hydrantbox', 30.2, 12.65, 'N'), p('punch', 35.3, 12.6, 'N', FLAT),
  // 辦公室：西半是兩張行政桌，東半是經理的位子；兩扇門之間的走道空著
  p('pcdesk', 9.9, 8.2, 'W'), p('officechair', 10.5, 8.25, 'E', free), p('pcdesk', 9.9, 9.9, 'W'), p('officechair', 10.5, 9.9, 'E', free), p('copier', 9.9, 11.7, 'W'), p('binders', 11.2, 6.8, 'N'), p('binders', 12.5, 6.8, 'N'), p('whiteboard', 11.9, 12.4, 'S', FLAT),
  p('rug', 17.0, 9.6, 'N', FLAT), p('bossdesk', 17.0, 9.5, 'S', { ...free, no: '04' }), p('officechair', 17.0, 8.7, 'N', free), chair(16.6, 10.5, 'S'), chair(17.5, 10.5, 'S'), p('filedraw', 19.2, 7.6, 'E'), p('filedraw', 19.2, 8.3, 'E'), p('safe', 19.2, 9.1, 'E'), p('binders', 17.0, 6.8, 'N'), p('watercooler', 16.0, 12.25, 'S'), p('meettable', 12.3, 9.2, 'W', free), chair(11.75, 9.0, 'W'), chair(12.85, 9.4, 'E'), p('sofa', 19.15, 10.6, 'E'), p('plantpot', 19.1, 12.0, 'S', free),
  // 行李房
  p('bagrack', 5.4, 6.9, 'N'), p('bagrack2', 6.7, 6.9, 'N'), p('bagrack', 8.0, 6.9, 'N'), p('bagrack2', 9.2, 8.6, 'E'), p('duffel', 5.3, 10.5, 'W', { ...free }), p('guncase', 8.6, 10.0, 'E', { ...free, no: '05' }), p('bagsmall', 5.0, 8.8, 'W', free), p('bellcart', 9.0, 11.8, 'E'), p('tagdesk', 5.1, 12.1, 'S'),
  // 監控室
  p('cctvdesk', 33.0, 6.95, 'N', { no: '08' }), p('officechair', 32.4, 7.85, 'S', free), p('officechair', 34.3, 7.95, 'S', free), p('dvrrack', 36.15, 8.9, 'E'), p('dvrrack', 36.15, 9.4, 'E'), p('lockers', 30.75, 9.2, 'W'), p('keybox', 30.62, 7.8, 'W', FLAT), p('cot', 35.4, 12.1, 'S'), p('teaside', 30.75, 11.2, 'W'), p('bin', 34.0, 12.2, 'S'),
  // 大廳酒吧
  p('barcounter', 38.4, 20.0, 'E', { ...free, no: '09' }), p('backbar', 40.25, 16.9, 'E'), p('barsink', 40.2, 18.4, 'E'), p('backbar', 40.25, 19.9, 'E'), p('backbar', 40.25, 21.2, 'E'), p('backbar', 40.25, 22.5, 'E'),
  ...[17.6, 18.5, 20.4, 21.4, 22.4].map(z => p('barstool', 37.75, z, 'W', free)), p('barstooldown', 37.3, 19.4, 'W', free),
  ...[28.6, 31.0, 33.4].map(x => p('booth', x, 16.1, 'N')),
  ...round(29.4, 19.4), ...round(33.0, 23.0, [[-1, 0], [0, -1]]), ...round(34.8, 19.0), ...round(30.2, 23.0), ...round(35.6, 21.4, [[-1, 0], [0, -1]]), ...round(33.2, 26.2), ...round(37.2, 27.2, [[-1, 0], [0, -1]]),
  p('podium', 28.6, 26.6, 'W', FLAT), p('piano', 28.3, 26.5, 'W', free), chair(29.35, 26.5, 'E'), p('menu', 27.1, 23.5, 'W', free), p('plantpot', 26.95, 15.95, 'N', free), p('plantpot', 40.1, 28.0, 'S', free), p('bin', 35.2, 15.8, 'N'),
];
module.exports = { SIZE, OBJECTS };
