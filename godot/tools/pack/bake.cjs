// 產生 Godot 版要用的素材 godot/pack/（不進倉庫）：三層樓、門的零件、麥琪、動作、字型。
// 用法：node godot/tools/pack/bake.cjs [--force]     輸入沒變就跳過。輸入：src/world.js 等舊版程式、data/、assets/、tools/pack/
// 分兩步：這支在無頭瀏覽器裡跑舊版程式讀出原始資料（godot/pack/raw/），再由 import.gd 轉成 Godot 的 .scn
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../../..'), G = path.join(ROOT, 'godot'), OUT = path.join(G, 'pack'), RAW = path.join(OUT, 'raw'), P = f => path.join(ROOT, f);
const FLOORS = ['hotel_3f', 'hotel_2f', 'hotel_1f'], PARTS = ['doorframe', 'doorleaf', 'irondoor', 'liftdoor', 'doorjam0', 'doorjam1', 'doorwreck', 'keypad', 'glassbroken'];
const COPY = { 'assets/models/maggie-cloth.webp': 'maggie-cloth.webp', 'assets/models/maggie-face.webp': 'maggie-face.webp', 'assets/fonts/zc-kai.woff2': 'zc-kai.woff2', 'assets/fonts/zc-latin.woff2': 'zc-latin.woff2', 'assets/ui/cover.webp': 'cover.webp',
  'assets/ui/zero-mark.webp': 'zero-mark.webp', 'assets/ui/cat_custom.webp': 'cat_custom.webp', 'assets/ui/cat_story.webp': 'cat_story.webp', 'assets/ui/cat_guest.webp': 'cat_guest.webp' };
// 音效：用到哪些就帶哪些（名稱 → assets/sfx/ 的檔案；多個檔案輪流播）
const SFX = ['step', 'step_hard', 'stairs', 'door_open', 'door_close', 'door_locked', 'chain', 'rain_in', 'switch_on', 'switch_off', 'click', 'thunder',
  'rummage', 'search_bag', 'search_cloth', 'search_paper', 'search_metal', 'search_bottle', 'search_box', 'pickup', 'equip', 'zipper', 'iron_hit',
  'm70_fire', 'm70_bolt', 'casing', 'casing9', 'pistol_fire', 'pistol_reload', 'mp5_fire', 'mp5_reload', 'fal_fire', 'fal_reload', 'm500_fire', 'm500_reload', 'sg_fire', 'sg_pump', 'sg_shell', 'dryfire',
  'fist', 'stab', 'axe', 'whoosh', 'claw', 'bite', 'flesh', 'headshot', 'zstep', 'roar', 'thud', 'heal', 'bandage', 'pills', 'blister',
  'drink', 'eat', 'unwrap', 'water', 'fire_on', 'wood_add', 'cough', 'glass', 'glass_hit', 'wood_hit', 'door_bang', 'crack', 'jam_crack', 'glassstep'];
for (const f of fs.readdirSync(P('assets/sfx'))) if (SFX.includes(f.replace(/(_\d+)?\.mp3$/, ''))) COPY['assets/sfx/' + f] = 'sfx/' + f;
for (const f of ['infected', 'infected_1']) COPY[`assets/enemies/${f}.webp`] = f + '.webp';
for (const f of fs.readdirSync(P('assets/icons'))) COPY['assets/icons/' + f] = 'icons/' + f;
// 寫在 main.js 裡的兩張小表（搜到東西時的叫法、翻找聲音）：直接從原始碼讀，找不到就停
const MAIN = fs.readFileSync(P('src/main.js'), 'utf8'), table = n => { const m = MAIN.match(new RegExp(`^const ${n} = (\\{.*\\});$`, 'm')); if (!m) throw new Error(`src/main.js 裡找不到 ${n}`); return eval('(' + m[1] + ')'); };
// 感染者撞門、門的耐打程度、槍的樣子與拿法：舊版沒有匯出，一樣從原始碼讀
const cut = (file, n) => { const m = fs.readFileSync(P(file), 'utf8').match(new RegExp(`^const ${n} = (\\{[\\s\\S]*?\\});(?:   //.*)?$`, 'm')); if (!m) throw new Error(`${file} 裡找不到 ${n}`); return m[1]; };
const STEEL = 0x1e1e22, WOOD = 0x5a3a22, POLY = 0x141416, DARK = 0x0c0c0e, GUNS = eval('(' + cut('src/body.js', 'GUNS') + ')');
// 近戰武器：舊版沒有做模型（手上看不到），這裡照實物的樣子用同一種寫法做
const BLADES = {
  crowbar: { parts: [['b', .024, .024, .62, 0, 0, .2, 0x5a1c16], ['b', .024, .075, .024, 0, -.03, .51, 0x5a1c16], ['b', .03, .012, .07, 0, -.066, .535, STEEL], ['b', .032, .012, .06, 0, .008, -.13, STEEL, .3]] },
  fireaxe: { parts: [['b', .026, .034, .8, 0, 0, .24, WOOD], ['b', .034, .06, .07, 0, 0, .6, STEEL], ['b', .016, .15, .13, 0, -.1, .6, 0x7a1a14], ['b', .012, .02, .15, 0, -.18, .6, 0xa8a8ac], ['b', .02, .09, .03, 0, .07, .6, 0x7a1a14]] },
  fieldKnife: { parts: [['b', .024, .03, .11, 0, 0, 0, DARK], ['b', .05, .036, .012, 0, 0, .06, STEEL], ['b', .005, .03, .17, 0, 0, .15, 0x9a9aa0]] },
  // T-037：打到人的那一面朝 -y（刀刃、鎚頭、鍋底）。矛的原點在右手，左手握在 fore
  screwdriver: { parts: [['c', .017, .1, 0, 0, 0, 0x9a5418], ['c', .012, .02, 0, 0, .055, 0x6a3a12], ['c', .005, .13, 0, 0, .125, 0x8a8a90], ['b', .012, .004, .02, 0, 0, .195, 0x8a8a90]] },
  kitchenKnife: { parts: [['b', .022, .03, .12, 0, 0, 0, WOOD], ['b', .006, .085, .18, 0, -.022, .15, 0x6e6e74], ['b', .004, .014, .18, 0, -.07, .15, 0xb4b4ba]] },
  machete: { parts: [['b', .024, .034, .13, 0, 0, 0, DARK], ['b', .006, .046, .36, 0, -.004, .245, 0x707076], ['b', .006, .058, .1, 0, -.01, .45, 0x707076], ['b', .004, .012, .44, 0, -.034, .28, 0xb8b8be]] },
  pan: { parts: [['c', .012, .2, 0, 0, .03, STEEL], ['b', .12, .03, .26, 0, -.01, .26, STEEL], ['b', .2, .03, .2, 0, -.01, .26, STEEL], ['b', .26, .03, .12, 0, -.01, .26, STEEL], ['b', .16, .008, .16, 0, .004, .26, 0x34343a]] },
  hammer: { parts: [['b', .024, .03, .34, 0, 0, .1, WOOD], ['b', .03, .07, .032, 0, -.012, .275, STEEL], ['b', .036, .022, .038, 0, -.056, .275, 0x6e6e74], ['b', .024, .06, .02, 0, .045, .268, STEEL, -.3]] },
  baton: { parts: [['c', .017, .17, 0, 0, .02, DARK], ['c', .011, .19, 0, 0, .2, STEEL], ['c', .008, .16, 0, 0, .37, 0x34343a], ['c', .012, .02, 0, 0, .455, STEEL]] },
  pipe: { parts: [['c', .018, .7, 0, 0, .2, 0x5e5a54], ['c', .025, .05, 0, 0, .5, 0x6a4632], ['c', .013, .004, 0, 0, .552, DARK]] },
  bat: { parts: [['c', .022, .018, 0, 0, -.13, 0x7a4c28], ['c', .015, .26, 0, 0, .005, 0x2a2018], ['c', .019, .12, 0, 0, .19, 0x8a5a32], ['c', .025, .1, 0, 0, .3, 0x8a5a32], ['c', .032, .28, 0, 0, .49, 0x8a5a32], ['c', .026, .02, 0, 0, .64, 0x7a4c28]] },
  nailBat: { parts: [['c', .022, .018, 0, 0, -.13, 0x5a3a22], ['c', .015, .26, 0, 0, .005, 0x2a2018], ['c', .019, .12, 0, 0, .19, 0x6a4426], ['c', .025, .1, 0, 0, .3, 0x6a4426], ['c', .032, .28, 0, 0, .49, 0x6a4426], ['c', .026, .02, 0, 0, .64, 0x5a3a22], ['c', .034, .02, 0, 0, .4, 0x4a4a4e],
    ...[.44, .5, .56, .61].flatMap((z, i) => [['b', i % 2 ? .13 : .007, i % 2 ? .007 : .13, .007, 0, 0, z, 0xa0a0a6], ['b', i % 2 ? .007 : .11, i % 2 ? .11 : .007, .007, 0, 0, z + .025, 0xa0a0a6]])] },
  woodSpear: { parts: [['c', .015, 1.36, 0, 0, .32, 0x7a5a36], ['c', .012, .05, 0, 0, 1.02, 0xb89468], ['c', .008, .05, 0, 0, 1.07, 0xb89468], ['c', .004, .04, 0, 0, 1.11, 0xb89468]] },
  spear: { parts: [['c', .015, 1.34, 0, 0, .31, 0x6a4c2e], ['c', .021, .13, 0, 0, .92, 0x8c8c86], ['b', .006, .06, .2, 0, -.006, 1.07, 0x6e6e74], ['b', .004, .014, .2, 0, -.04, 1.07, 0xb4b4ba]] },
};
const inputs = ['src/main.js', 'src/gear.js', 'src/stats.js', 'src/jam.js', 'src/gamedata.json', 'src/sounds.json', 'src/world.js', 'src/glint.js', 'src/enemies.js', 'src/body.js', 'src/sense.js', 'src/fatigue.js', 'src/food.js', 'src/rest.js', 'src/xp.js', 'src/build.js', 'src/charui.js', 'data/furn.json', 'data/floors.json', 'data/face.json', 'docs/CREDITS.md', 'assets/models/mh-maggie.json', 'assets/models/mh-male_a.json', 'assets/models/mh-female_b.json', 'assets/models/mh-male_b.json', 'assets/models/quaternius-ual-anims.glb', 'package.json', ...Object.keys(COPY), ...['entry.js', 'bake.cjs', 'import.gd'].map(f => 'godot/tools/pack/' + f)];
const h = crypto.createHash('sha256'); for (const f of inputs) h.update(f).update(fs.readFileSync(P(f)));
const stamp = h.digest('hex').slice(0, 16), SF = path.join(OUT, 'stamp.txt');
if (!process.argv.includes('--force') && fs.existsSync(SF) && fs.readFileSync(SF, 'utf8') === stamp) { console.log('素材沒有變，不用重做'); process.exit(0); }
(async () => {
  const t0 = Date.now(), { chromium } = require(P('node_modules/playwright')), esbuild = require(P('node_modules/esbuild'));
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(path.join(OUT, 'sfx')); fs.mkdirSync(path.join(OUT, 'icons')); fs.writeFileSync(path.join(RAW, '.gdignore'), '');
  const js = (await esbuild.build({ entryPoints: [path.join(__dirname, 'entry.js')], bundle: true, format: 'iife', target: 'es2020', write: false, nodePaths: [P('node_modules')], logLevel: 'warning' })).outputFiles[0].text;
  const all = JSON.parse(fs.readFileSync(P('data/floors.json'), 'utf8')), b = await chromium.launch(), pg = await b.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(String(e))); await pg.setContent('<html><body></body></html>');
  await pg.evaluate(f => { window.__FLOORS = f; }, all); await pg.addScriptTag({ content: js });
  for (const id of FLOORS) {
    const r = await pg.evaluate(k => window.bakeFloor(k), id); fs.writeFileSync(path.join(OUT, id + '.webp'), Buffer.from(r.ground.split(',')[1], 'base64')); delete r.ground;
    const ms = Object.values(r.mesh); console.log(`${id}：${ms.length} 塊、${ms.reduce((a, m) => a + m.t, 0)} 個三角形、牆 ${r.walls.length}、家具 ${r.solids.length}、門 ${r.doors.length}、窗 ${r.panes.length}、調查點 ${r.spots.length}${r.warn.length ? '　注意：' + [...new Set(r.warn)].join('；') : ''}`);
    fs.writeFileSync(path.join(RAW, id + '.json'), JSON.stringify(r));
  }
  fs.writeFileSync(path.join(RAW, 'parts.json'), JSON.stringify(await pg.evaluate(n => window.bakeParts(n), PARTS)));
  const items = await pg.evaluate(() => window.bakeItems()); items.found = table('RW'); items.sound = table('SRCH_SND'); fs.writeFileSync(path.join(RAW, 'items.json'), JSON.stringify(items)); console.log(`道具 ${Object.keys(items.items).length} 種、槍 ${Object.keys(items.wpn).length} 把`);
  const foes = await pg.evaluate(() => window.bakeFoes()); foes.bash = eval('(' + cut('src/enemies.js', 'BASH') + ')').infected; foes.door = eval('(' + cut('src/enemies.js', 'DOOR_HP') + ')'); foes.tough = eval('(' + cut('src/enemies.js', 'TOUGH') + ')');
  foes.guns = Object.fromEntries(Object.entries(GUNS).map(([k, g]) => [k, { fore: g.fore, short: !!g.short }])); foes.hold = eval('(' + cut('src/body.js', 'HOLD') + ')'); fs.writeFileSync(path.join(RAW, 'foes.json'), JSON.stringify(foes));
  for (const [k, f] of [['life', 'bakeLife'], ['grow', 'bakeGrow']]) fs.writeFileSync(path.join(RAW, k + '.json'), JSON.stringify(await pg.evaluate(n => window[n](), f)));
  fs.writeFileSync(path.join(RAW, 'held.json'), JSON.stringify(await pg.evaluate(d => window.bakeHeld(d), { ...GUNS, ...BLADES })));
  // 「製作與授權」頁：內容直接取自 docs/CREDITS.md（和網頁版 tools/build.cjs 一樣）
  fs.writeFileSync(path.join(RAW, 'credits.json'), JSON.stringify({ lines: fs.readFileSync(P('docs/CREDITS.md'), 'utf8').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const h = l.match(/^#+\s*(.*)$/); return [!!h, (h ? h[1] : l.replace(/^-\s*/, '')).replace(/[`*]/g, '').replace(/<(https?:[^>]+)>/g, '$1')]; }) }));
  fs.writeFileSync(path.join(OUT, 'marks.png'), Buffer.from((await pg.evaluate(() => window.bakeMarks())).split(',')[1], 'base64'));
  await b.close(); if (errs.length) throw new Error('瀏覽器裡有錯誤：' + errs.join('\n'));
  for (const n of ['maggie', 'male_a', 'female_b', 'male_b']) fs.copyFileSync(P(`assets/models/mh-${n}.json`), path.join(RAW, n + '.json'));
  for (const [a, d] of Object.entries(COPY)) fs.copyFileSync(P(a), path.join(OUT, d));
  fs.writeFileSync(path.join(OUT, 'face.webp'), Buffer.from(JSON.parse(fs.readFileSync(P('data/face.json'), 'utf8')).split(',')[1], 'base64'));   // 麥琪的頭像
  // 動作檔沒有宣告「這些骨頭是一副骨架」，Godot 會當成一般節點：補一筆 skin
  const glb = fs.readFileSync(P('assets/models/quaternius-ual-anims.glb')), n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n)), root = j.nodes.findIndex(x => x.name === 'root'), joints = []; (function walk(i) { joints.push(i); (j.nodes[i].children || []).forEach(walk); })(root);
  j.skins = [{ joints, skeleton: root }]; let t = JSON.stringify(j); t += ' '.repeat((4 - Buffer.byteLength(t) % 4) % 4); const tb = Buffer.from(t), rest = glb.subarray(20 + n), hd = Buffer.alloc(20);
  hd.write('glTF', 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(20 + tb.length + rest.length, 8); hd.writeUInt32LE(tb.length, 12); hd.write('JSON', 16); fs.writeFileSync(path.join(RAW, 'anims.glb'), Buffer.concat([hd, tb, rest]));
  const log = execFileSync(process.env.GODOT || 'godot', ['--headless', '--path', G, '-s', 'tools/pack/import.gd'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const bad = log.split('\n').filter(l => /ERROR|失敗/.test(l)); if (bad.length || !/轉檔完成/.test(log)) throw new Error('轉成 Godot 檔失敗：\n' + log);
  fs.rmSync(RAW, { recursive: true, force: true }); fs.writeFileSync(SF, stamp); console.log(`${log.split('\n').filter(l => /轉檔/.test(l)).join('\n')}（${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
})().catch(e => { console.error(e.message || e); process.exit(1); });
