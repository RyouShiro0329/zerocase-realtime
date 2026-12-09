// 建置成品檢查：佔位字都換掉了、地圖四層都在、程式用到的圖示與音效檔都存在
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), DIST = path.join(ROOT, 'dist'), bad = [];
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const k of ['/*FLOOR*/', '/*FACE*/', '/*BUNDLE*/']) if (html.includes(k)) bad.push(`index.html 還留著佔位字 ${k}`);
const floors = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/floors.json'), 'utf8'));
for (const id of ['hotel_3f', 'hotel_2f', 'hotel_1f', 'district_street']) if (!floors[id]) bad.push(`地圖少了 ${id}`);
// 道具圖示
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/gamedata.json'), 'utf8'));
for (const it of Object.values(data.items || {})) if (it.icon && !fs.existsSync(path.join(DIST, it.icon))) bad.push(`道具 ${it.id} 的圖示 ${it.icon} 不存在`);
// 程式裡寫死的素材路徑
const src = fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n') + fs.readFileSync(path.join(ROOT, 'tpl.html'), 'utf8');
const refs = new Set([...src.matchAll(/['"`](assets\/[\w\-./]+\.(?:mp3|ogg|wav|webp|png|jpg))['"`]/g)].map(m => m[1]));
for (const r of refs) if (!fs.existsSync(path.join(DIST, r))) bad.push(`程式用到 ${r}，但檔案不存在`);
if (bad.length) { console.error('✗ build：\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`✓ build：成品完整（${(html.length / 1024 | 0)} KB，檢查 ${refs.size} 個素材路徑）`);
