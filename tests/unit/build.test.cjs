// 建置成品檢查：佔位字都換掉了、有版本編號、地圖四層都在、程式用到的圖示與音效檔都存在
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), DIST = path.join(ROOT, 'dist'), bad = [];
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const k of ['/*FLOOR*/', '/*FACE*/', '/*BUNDLE*/', '/*VER*/', '/*CREDITS*/']) if (html.includes(k)) bad.push(`index.html 還留著佔位字 ${k}`);
// 版本編號：v版本・Build 號・commit 前 7 碼（主人 2026-12-15），版本與 Build 要跟 src/version.json 一致，commit 要跟這次建置的一致
const ver = html.match(/<span id="ver">版本 v(\d+\.\d+\.\d+)・Build (\d+)・([0-9a-f]{7})<\/span>/), vj = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/version.json'), 'utf8'));
const head = require('child_process').execSync('git rev-parse --short=7 HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
if (!ver) bad.push('背包標題列找不到版本編號（格式：v版本・Build 號・7 碼 commit）');
else { if (ver[3] !== head) bad.push(`版本編號的 commit ${ver[3]} 跟目前 commit ${head} 不同`); if (ver[1] !== vj.v || +ver[2] !== vj.b) bad.push(`版本編號 v${ver[1]}・Build ${ver[2]} 跟 src/version.json（v${vj.v}・Build ${vj.b}）不同`); }
// 設定裡的「製作與授權」：內容來自 docs/CREDITS.md，要有要求署名的作者
// 只看 #setC 這一塊的內容（裡面只有 h4、p，沒有別的 div）；不能一路比到檔案結尾，後面的程式本來就有 three.js 這個字（PR #38 審查）
const setC = (html.match(/<div id="setC"[^>]*>([^]*?)<\/div>/) || [])[1] || '';
for (const k of ['Kevin MacLeod', 'three.js', 'Quaternius', 'Ryan Conway']) if (!setC.includes(k)) bad.push(`「製作與授權」頁沒有 ${k}`);
const floors = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/floors.json'), 'utf8'));
for (const id of ['hotel_3f', 'hotel_2f', 'hotel_1f', 'district_street']) if (!floors[id]) bad.push(`地圖少了 ${id}`);
// 道具圖示
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/gamedata.json'), 'utf8'));
for (const it of Object.values(data.items || {})) if (it.icon && !fs.existsSync(path.join(DIST, it.icon))) bad.push(`道具 ${it.id} 的圖示 ${it.icon} 不存在`);
for (const id of ['fireaxe', 'crowbar']) if (!data.items[id]?.icon) bad.push(`道具 ${id} 沒有圖示（T-009）`);
// 程式裡寫死的素材路徑
const src = fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).join('\n') + fs.readFileSync(path.join(ROOT, 'tpl.html'), 'utf8');
const refs = new Set([...src.matchAll(/['"`](assets\/[\w\-./]+\.(?:mp3|ogg|wav|webp|png|jpg))['"`]/g)].map(m => m[1]));
for (const r of refs) if (!fs.existsSync(path.join(DIST, r))) bad.push(`程式用到 ${r}，但檔案不存在`);
if (bad.length) { console.error('✗ build：\n  ' + bad.join('\n  ')); process.exit(1); }
console.log(`✓ build：成品完整（${(html.length / 1024 | 0)} KB，檢查 ${refs.size} 個素材路徑，版本 ${ver[1]}・${ver[2]}）`);
