// 試玩工具設定：近戰傷害（T-037 第 1 批；網頁版只有現有 5 把的傷害跟著變，新武器與耐久在 Godot 版）。用法見 tools/trial/build.cjs
const give = id => `if (!G.INV.items.some(function (i) { return i.id === '${id}'; })) G.dropRaw('${id}', 1);`;
module.exports = {
  info: "'近戰 ' + G.INV.melee + '｜生命 ' + G.P.hp",
  buttons: [
    { label: '腳邊放鐵撬、消防斧、軍刀、指虎', run: ['crowbar', 'fireaxe', 'fieldKnife', 'championKnuckles'].map(give).join(' ') },
    { label: '旁邊放一隻感染者', run: "G.spawnEnemy('infected', G.P.x + 3, G.P.z, { state: 'wander' });" },
    { label: '生命補滿', run: 'G.P.hp = 200;' },
  ],
};
