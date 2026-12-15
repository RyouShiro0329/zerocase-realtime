// 試玩工具設定：存檔與讀檔（T-024 第三個 PR）。用法見 tools/trial/build.cjs
// 怎麼試：躺下休息（狀態 ▾ → 休息）就會存檔 → 設定 → 回到選單 → 點倖存者 → 繼續
module.exports = {
  info: "(G.SV.has() ? '存檔：第 ' + G.FT.clockOf(G.SV.read().t).day + ' 天 ' + G.FT.hhmm(G.SV.read().t) + '｜' : '沒有存檔｜') + '現在 第 ' + G.FT.clockOf().day + ' 天 ' + G.FT.hhmm() + '｜疲勞 ' + G.FT.TIRED.v.toFixed(1) + '%'",
  buttons: [
    { label: '疲勞 80%', run: 'G.FT.TIRED.v = 80;' },
    { label: '時間 +6 小時', run: 'G.FT.NOW.s += 21600;' },
    { label: '加 300 經驗', run: 'G.XV.gain(300);' },
    { label: '旁邊放一隻感染者', run: "G.spawnEnemy('infected', G.P.x + 9, G.P.z, { state: 'wander' });" },
    { label: '刪掉存檔', run: 'G.SV.remove();' },
    { label: '回到選單', run: 'location.reload();' },
  ],
};
