// 試玩工具設定：旅館 2 樓重做、打不破的門。用法見 tools/trial/build.cjs
const go = (x, z, t) => `if (G.floor === 'hotel_2f') { G.P.x = ${x}; G.P.z = ${z}; } else G.enterFloor('hotel_2f', ${x}, ${z}, '（試玩工具：${t}）');`;
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜' + (G.floor === 'hotel_2f' ? '2 樓' : '先按一個地點，會到 2 樓')",
  buttons: [
    { label: '給武器', run: "G.giveTestKit(); G.INV.melee = 'fireaxe'; G.setGunLook();" },
    { label: '逃生梯', run: go(2.6, 11, '逃生梯') },
    { label: '201 門口', run: go(6.5, 13.8, '201 門口') },
    { label: '206 門口', run: go(12.5, 13.8, '206 門口') },
    { label: '203', run: go(13.2, 9.4, '203') },
    { label: '204', run: go(7.6, 19.4, '204') },
    { label: '洗衣間', run: go(16.5, 10.6, '洗衣間') },
    { label: '健身房', run: go(17.5, 17.2, '健身房') },
    { label: '商務中心', run: go(32.6, 11, '商務中心') },
    { label: '早餐廳', run: go(32, 18, '早餐廳') },
    { label: '露台', run: go(31.5, 23.8, '露台') },
    { label: '鏡頭拉近', run: 'G.cam.zoom = G.cam.zoom >= 3 ? 1 : G.cam.zoom + .5; G.cam.updateProjectionMatrix();' },
    { label: '放一隻感染者', run: "G.spawnEnemy('infected', G.P.x + 2, G.P.z, { state: 'idle' });" },
    { label: '清掉附近敵人', run: "G.Z.forEach(function (e) { if (Math.hypot(e.x - G.P.x, e.z - G.P.z) < 15) { e.dead = true; e.hp = -1; } });" },
  ],
};
