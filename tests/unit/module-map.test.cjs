// docs/MODULE_MAP.md 第三欄列出的名稱，必須是那個檔案的頂層宣告（function、const、let、export）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const md = fs.readFileSync(path.join(ROOT, 'docs/MODULE_MAP.md'), 'utf8'), bad = []; let n = 0;
for (const ln of md.split('\n')) {
  const cols = ln.split('|').map(s => s.trim()); if (cols.length < 5) continue;
  const m = cols[1].match(/^`([^`]+\.js)`$/); if (!m) continue;
  const file = path.join(ROOT, m[1]);
  if (!fs.existsSync(file)) { bad.push(`${m[1]} 不存在`); continue; }
  const src = fs.readFileSync(file, 'utf8');
  for (const [, name] of cols[3].matchAll(/`([A-Za-z_$][\w$]*)`/g)) {
    n++;
    const re = new RegExp(`^(export )?(async )?(function\\*? ?${name}\\b|(const|let|var) ${name}\\b)|^(export )?(const|let|var) [^\\n]*\\b${name}\\s*=|^export \\{[^}]*\\b${name}\\b`, 'm');
    if (!re.test(src)) bad.push(`${m[1]} 找不到頂層宣告 ${name}`);
  }
}
if (/第 ?\d+ ?行|:\d+\)/.test(md)) bad.push('MODULE_MAP.md 不要寫行號');
if (bad.length) { console.error('✗ module-map：\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`✓ module-map：${n} 個名稱都在對應的檔案裡`);
