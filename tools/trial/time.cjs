// 試玩工具設定：時間與疲勞（T-024）。用法見 tools/trial/build.cjs
module.exports = {
  info: "'第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜疲勞 ' + G.FT.TIRED.v.toFixed(1) + '%（' + G.FT.tier().name + '）'",
  buttons: [
    { label: '時間 +1 小時', run: 'G.FT.NOW.s += 3600;' },
    { label: '時間 +6 小時', run: 'G.FT.NOW.s += 21600;' },
    { label: '疲勞 +10%', run: 'G.FT.TIRED.v = Math.min(100, G.FT.TIRED.v + 10);' },
    { label: '疲勞歸零', run: 'G.FT.TIRED.v = 0;' },
    { label: '去街區', run: "if (G.floor !== 'district_street') { var sp = window.__FLOORS.district_street.objects.find(function (o) { return o.kind === 'spawn'; }); G.enterFloor('district_street', sp.x - .5, sp.y - .5, '（試玩工具：直接到街區）'); }" },
  ],
};
