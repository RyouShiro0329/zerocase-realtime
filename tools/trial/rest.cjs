// 試玩工具設定：休息、短暫失神、營火（T-024 第二個 PR）。用法見 tools/trial/build.cjs
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜疲勞 ' + G.FT.TIRED.v.toFixed(1) + '%（' + G.FT.tier().name + '）｜這裡睡：' + G.RT.REST.placeName[G.restPlace().place]",
  buttons: [
    { label: '疲勞 80%', run: 'G.FT.TIRED.v = 80;' },
    { label: '疲勞 100%（失神）', run: 'G.FT.TIRED.v = 100; G.RT.FAINT.t = 50;' },
    { label: '疲勞歸零', run: 'G.FT.TIRED.v = 0;' },
    { label: '時間 +6 小時', run: 'G.FT.NOW.s += 21600;' },
    { label: '給木柴和打火機', run: "G.dropRaw('firewood', 3); G.dropRaw('lighter', 1);" },
    { label: '旁邊放一隻感染者', run: "G.spawnEnemy('infected', G.P.x + 9, G.P.z, { state: 'wander' });" },
    { label: '去街區', run: "if (G.floor !== 'district_street') { var sp = window.__FLOORS.district_street.objects.find(function (o) { return o.kind === 'spawn'; }); G.enterFloor('district_street', sp.x - .5, sp.y - .5, '（試玩工具：直接到街區）'); }" },
  ],
};
