// 升版工具（照文字版 tools/release.py）：node tools/release.cjs patch|minor|major
//   patch：修正、數值、文字　minor：新系統、新內容　major：整體架構改變、存檔不相容
// 只做一件事：更新唯一版本來源 src/version.json（版本照等級加一、Build 加一、時間寫現在 Asia/Taipei），印出新舊版本。
// 只改規則文件、測試、CI 的 PR 不升版。建置時 tools/build.cjs 會讀這個檔，網頁上顯示「v版本・Build 號・commit 前 7 碼」。
const fs = require('fs'), path = require('path');
const lvl = process.argv[2];
if (!['patch', 'minor', 'major'].includes(lvl)) { console.error('用法：node tools/release.cjs patch|minor|major'); process.exit(1); }
const file = path.resolve(__dirname, '../src/version.json'), old = JSON.parse(fs.readFileSync(file, 'utf8'));
const a = old.v.split('.').map(Number);
const v = { patch: [a[0], a[1], a[2] + 1], minor: [a[0], a[1] + 1, 0], major: [a[0] + 1, 0, 0] }[lvl];
const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
const nw = { v: v.join('.'), b: old.b + 1, t: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}+08:00` };
fs.writeFileSync(file, JSON.stringify(nw, null, 2) + '\n');
console.log(`v${old.v}／Build ${old.b} → v${nw.v}／Build ${nw.b}　${nw.t}（Asia/Taipei）`);
