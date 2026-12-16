// 試玩工具設定：看麥琪的模型（白天與夜晚、去街區、鏡頭拉近）。用法見 tools/trial/build.cjs
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜鏡頭 ' + G.cam.zoom + ' 倍'",
  buttons: [
    { label: '鏡頭拉近', run: 'G.cam.zoom = G.cam.zoom >= 3 ? 1 : G.cam.zoom + 1; G.cam.updateProjectionMatrix();' },
    { label: '鏡頭還原', run: 'G.cam.zoom = 1; G.cam.updateProjectionMatrix();' },
    { label: '中午', run: 'G.FT.setHour(12);' },
    { label: '晚上', run: 'G.FT.setHour(22);' },
    { label: '去街區', run: "if (G.floor !== 'district_street') { var sp = window.__FLOORS.district_street.objects.find(function (o) { return o.kind === 'spawn'; }); G.enterFloor('district_street', sp.x - .5, sp.y - .5, '（試玩工具：直接到街區）'); }" },
    { label: '清掉附近敵人', run: "G.Z.forEach(function (e) { if (Math.hypot(e.x - G.P.x, e.z - G.P.z) < 15) { e.dead = true; e.hp = -1; } });" },
  ],
};
