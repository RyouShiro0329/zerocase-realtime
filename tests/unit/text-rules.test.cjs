// 用語檢查：禁寫殭屍、喪屍；擋常見的中國大陸用語與簡體字（規則見 docs/RULES.md 第二節）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const BAN_WORDS = ['殭屍', '喪屍', '僵尸', '丧尸', '視頻', '激活', '默認', '信息', '菜單', '用戶', '點擊', '質量', '反饋', '屏幕', '暴擊', '優化', '鼠標'];
// 只出現在簡體中文的字（繁體不會用到）
const SIMP = '们这说时对会进过还没发现开关门问间听见话让给样么为东车长马鸟页头买卖亲杀枪弹战斗医药敌伤补满应该觉记设计实现选择热处术种显动钱员图离题联网终结态库释读写数连线';
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { if (['node_modules', 'dist', '.git', 'test-results', 'assets'].includes(f)) continue; const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(js|cjs|html|md|json|txt|yml|gd)$/.test(f)) files.push(p); } })(ROOT);
const self = path.resolve(__filename), bad = [];
for (const f of files) {
  if (f === self || f.endsWith('package-lock.json')) continue;
  const rel = path.relative(ROOT, f), lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((ln, i) => {
    if (/禁|→/.test(ln) && /\.md$/.test(f)) return;   // 規則文件裡寫「禁寫…」「A→B」的說明行
    for (const w of BAN_WORDS) if (ln.includes(w)) bad.push(`${rel}:${i + 1} 用到「${w}」`);
    for (const ch of ln) if (SIMP.includes(ch) && !/data\/floors\.json$/.test(f)) { bad.push(`${rel}:${i + 1} 簡體字「${ch}」`); break; }
  });
}
// 地圖資料是戰術版搬來的，只擋禁用詞
if (bad.length) { console.error('✗ text-rules：\n  ' + bad.slice(0, 30).join('\n  ')); process.exit(1); }
console.log(`✓ text-rules：${files.length} 個檔案沒有禁用詞與簡體字`);
