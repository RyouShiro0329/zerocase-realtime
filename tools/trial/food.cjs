// 試玩工具設定：飢餓與口渴（T-031）。用法見 tools/trial/build.cjs
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜口渴 ' + G.FD.HT.thi.toFixed(1) + '（' + G.FD.thiName() + '）｜飢餓 ' + G.FD.HT.hun.toFixed(1) + '（' + G.FD.hunName() + '）｜生命 ' + G.P.hp + '｜感染 ' + Math.round(G.P.infect || 0) + '%'",
  buttons: [
    { label: '清出背包空間（只留手上的槍、子彈、近戰）', run: "var w = G.WPN && G.WPN[G.INV.firearm], keep = G.INV.items.filter(function (i) { return i.id === G.INV.firearm || i.id === G.INV.melee || (w && i.id === w.ammo); }); G.INV.items.length = 0; keep.forEach(function (i) { G.INV.items.push(i); });" },
    { label: '口渴 25（很渴）', run: 'G.FD.reset(25, G.FD.HT.hun);' },
    { label: '口渴 5（快脫水）', run: 'G.FD.reset(5, G.FD.HT.hun);' },
    { label: '口渴 0（脫水，快扣血）', run: 'G.FD.reset(0, G.FD.HT.hun); G.FD.HT.dThi = 3300;' },
    { label: '飢餓 25（肚子餓）', run: 'G.FD.reset(G.FD.HT.thi, 25);' },
    { label: '飢餓 0（餓壞了）', run: 'G.FD.reset(G.FD.HT.thi, 0);' },
    { label: '兩條回到 80', run: 'G.FD.reset(80, 80);' },
    { label: '時間 +4 小時', run: 'G.FT.NOW.s += 14400; G.FD.tick(14400, "");' },
    { label: '給每種食物各一份', run: "['water', 'water15', 'cola', 'coffee', 'bar', 'nuts', 'cookie', 'noodle', 'chips', 'bottle'].forEach(function (id) { G.dropRaw(id, 1); });" },
    { label: '給煮食用品（鍋子、生水、麵、米、木柴、打火機）', run: "['pot', 'tap', 'tap', 'pasta', 'rice', 'firewood', 'lighter'].forEach(function (id) { G.dropRaw(id, 1); });" },
    { label: '給罐頭與開罐器', run: "['can_stew', 'can_beans', 'opener'].forEach(function (id) { G.dropRaw(id, 1); });" },
    { label: '去 304 浴室（洗手台）', run: "var s = G.spots.find(function (s) { return s.name === '304 浴室'; }); if (G.floor === 'hotel_3f' && s) [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].some(function (d) { if (G.solid(Math.floor(s.x + .5 + d[0]), Math.floor(s.y + .5 + d[1]))) return false; G.tp(s.x + .5 + d[0], s.y + .5 + d[1]); return true; });" },
  ],
};
