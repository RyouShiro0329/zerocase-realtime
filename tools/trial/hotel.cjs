// 試玩工具設定：旅館 3 樓重做、打破門和窗戶。用法見 tools/trial/build.cjs
const go = (x, z, t) => `if (G.floor === 'hotel_3f') { G.P.x = ${x}; G.P.z = ${z}; } else G.enterFloor('hotel_3f', ${x}, ${z}, '（試玩工具：${t}）');`;
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜鏡頭 ' + G.cam.zoom + ' 倍｜破掉的窗戶 ' + G.panes.filter(function (p) { return p.broken; }).length",
  buttons: [
    { label: '給武器', run: "G.giveTestKit(); if (!G.INV.items.some(function (i) { return i.id === 'fireaxe'; }) && G.INV.melee !== 'fireaxe') G.invAdd('fireaxe', 1);" },
    { label: '窗邊（312）', run: go(28.5, 20.8, '312 房') },
    { label: '鎖著的 305', run: go(33.5, 14.6, '305 門口') },
    { label: '西側樓梯', run: go(2, 11, '西側樓梯') },
    { label: '販賣機', run: go(17, 10.5, '販賣機') },
    { label: '鏡頭拉近', run: 'G.cam.zoom = G.cam.zoom >= 3 ? 1 : G.cam.zoom + .5; G.cam.updateProjectionMatrix();' },
    { label: '鏡頭還原', run: 'G.cam.zoom = 1; G.cam.updateProjectionMatrix();' },
    { label: '中午', run: 'G.FT.setHour(12);' },
    { label: '晚上', run: 'G.FT.setHour(22);' },
    { label: '放一隻感染者', run: "var e = G.spawnEnemy('infected', G.P.x + 2, G.P.z, { state: 'idle' });" },
    { label: '清掉附近敵人', run: "G.Z.forEach(function (e) { if (Math.hypot(e.x - G.P.x, e.z - G.P.z) < 15) { e.dead = true; e.hp = -1; } });" },
  ],
};
