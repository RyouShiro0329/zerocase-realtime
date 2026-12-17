// 產生音效錄網頁：遊戲裡每一個聲音一張卡片，寫明現在用的、可以換成哪些、或不要這個聲音；還沒用到的另外一頁。主人選好再複製清單給 AI 換
// 用法：ZC=<文字版資料夾> node tools/sfx/catalog.cjs <倉庫外的輸出資料夾>   （ZC 沒給就不放候選）
// 輸出 index.html ＋ sfx-*.json（音檔），放在主人專屬的 Claude 頁面，每次更新同一頁，不另外開新的
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../..'), OUT = process.argv[2] && path.resolve(process.argv[2]), ZC = process.env.ZC;
if (!OUT || !path.relative(ROOT, OUT).startsWith('..')) { console.error('用法：ZC=<文字版資料夾> node tools/sfx/catalog.cjs <倉庫外的輸出資料夾>'); process.exit(1); }
const { SRC, GAME, CAND, RESERVE, FINDING } = require('./list.cjs'), { render } = require('./make.cjs'), NEW = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/sounds.json'))), OLD = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/gamedata.json'))).sfx;
// 戰術版來的聲音：代號 → [名稱, 用在哪裡, 分類]
const NAME = {
  m70_fire: ['獵槍開槍', 'Model 70', '槍械'], m70_bolt: ['獵槍拉栓', 'Model 70 上膛', '槍械'], casing: ['步槍彈殼落地', 'Model 70、FAL', '槍械'], pistol_fire: ['手槍開槍', '貝瑞塔', '槍械'], pistol_reload: ['手槍換彈匣', '貝瑞塔', '槍械'], mp5_fire: ['衝鋒槍開槍', 'MP5', '槍械'], mp5_reload: ['衝鋒槍換彈匣', 'MP5', '槍械'], casing9: ['手槍彈殼落地', '貝瑞塔、MP5', '槍械'], fal_fire: ['戰鬥步槍開槍', 'FN FAL', '槍械'], fal_reload: ['戰鬥步槍換彈匣', 'FN FAL', '槍械'], m500_fire: ['S&W 500 開槍', '', '槍械'], m500_reload: ['S&W 500 換彈', '', '槍械'], sg_fire: ['霰彈槍開槍', '雷明頓 870', '槍械'], sg_pump: ['霰彈槍拉泵', '', '槍械'], sg_shell: ['塞一發霰彈', '雷明頓 870（這一個本來就是文字版的）', '槍械'], dryfire: ['空槍扣扳機', '沒子彈、卡彈（這一個本來就是文字版的）', '槍械'],
  rev_fire: ['左輪開槍', '敵人的左輪', '敵人'], rev_cock: ['左輪扳擊錘', '敵人的左輪', '敵人'], hunt_fire: ['老獵人開槍', '敵人的獵槍', '敵人'], hunt_bolt: ['老獵人拉栓', '敵人的獵槍', '敵人'], beretta_rl: ['敵人換彈匣', '拿手槍的敵人', '敵人'], bite: ['被咬', '感染者咬人', '敵人'], claw: ['爪子抓傷', '感染者攻擊', '敵人'], knife: ['被刀砍', '拿刀的敵人', '敵人'], exp_atk: ['巨噬者重擊', '巨噬者攻擊', '敵人'], inc_throw: ['孵化者甩出', '孵化者丟東西', '敵人'], inc_fall: ['孵化者的東西落地', '腐液落地', '敵人'], acid: ['腐液噴濺', '孵化者噴吐、腐液落地', '敵人'], molo_throw: ['丟出燃燒瓶', '縱火狂', '敵人'], molo_hit: ['燃燒瓶炸開', '燃燒瓶落地', '敵人'], boss_in: ['Boss 登場', 'Boss 出現', '敵人'], radio: ['Boss 的無線電', '梟首出現', '敵人'], zstep: ['感染者腳步', '感染者走路', '敵人'],
  fist: ['拳頭、鐵撬打中', '徒手、指虎、鐵撬', '戰鬥'], headshot: ['爆頭', '打中頭部', '戰鬥'], flesh: ['打中身體', '子彈打中、敵人重擊', '戰鬥'],
  step: ['腳步：地毯、木板', '走在地毯、木地板上', '腳步'], stairs: ['上下樓梯', '換樓層', '腳步'], door_locked: ['門鎖著', '查看鎖著的門（主人自己做的）', '門窗'], door_open: ['開門', '打開門、感染者推開鐵門', '門窗'], door_close: ['關門', '關上門', '門窗'],
  pickup: ['撿到東西', '搜到、撿起來', '搜索與使用'], zipper: ['背包拉鍊', '打開背包', '搜索與使用'], rummage: ['翻找（一般）', '其他的搜索點、撿東西、丟東西、保養槍械、煮東西', '搜索與使用'], equip: ['換裝備', '換武器、裝零件', '搜索與使用'], heal: ['處理傷口', '夾板', '搜索與使用'], pill: ['藥罐（舊）', '現在沒有用到', '搜索與使用'], click: ['按鍵', '介面按鈕、裝子彈', '介面'], rain: ['街上的雨聲', '街區（循環）', '環境'],
};
// 還是程式算出來的聲音（src/gear.js 的 synthAll、groan）
const SYN = [['bang', '悶響', '巨噬者撞牆、手榴彈彈跳', '敵人'], ['boom', '爆炸', '手榴彈、巨噬者砸地', '敵人'], ['roar', '嘶吼', '感染者發招', '敵人'], ['groan', '低沉呻吟', '感染者平常的聲音', '敵人'], ['trap', '捕獸夾', '踩到捕獸夾', '敵人']];
const SYNOLD = { glass: 1, crack: 1, whoosh: 1, thud: 1, roar: 1, bang: 1, boom: 1 };
for (const k in OLD) if (!NAME[k]) throw new Error('音效錄少了這個聲音的說明：' + k);
const gear = fs.readFileSync(path.join(ROOT, 'src/gear.js'), 'utf8'), cut = (a, b) => { const i = gear.indexOf(a), j = gear.indexOf(b, i); if (i < 0 || j < 0) throw new Error('gear.js 找不到 ' + a); return gear.slice(i, j); };
const synth = cut('function synthAll()', 'export const hasSnd'), groan = cut('export function groan', '/* =====').replace('export ', '');
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'sfx'), { recursive: true });
const CACHE = path.join(require('os').tmpdir(), 'zcsfx-cand'); fs.mkdirSync(CACHE, { recursive: true });
const put = (rel, as) => { fs.copyFileSync(path.join(ROOT, rel), path.join(OUT, 'sfx', as || path.basename(rel))); return 'sfx/' + (as || path.basename(rel)); };
const src = L => L.map(k => `${SRC[k].who}，${SRC[k].lic.replace(/（.*/, '')}`).join('；'), ROWS = { now: [], old: [], syn: [], cand: [] };
for (const g of GAME) ROWS.now.push({ id: g.id, n: g.name, u: g.use, c: g.cat, s: src(g.src), f: NEW[g.id].map(f => put(f)), ...(g.same && OLD[g.id] ? { o: put(OLD[g.id], g.id + '_old.mp3') } : g.same && SYNOLD[g.id] ? { o: 'syn:' + g.id } : {}) });
for (const k in OLD) if (!NEW[k]) ROWS.old.push({ id: k, n: NAME[k][0], u: NAME[k][1], c: NAME[k][2], s: '戰術版', f: [put(OLD[k])] });
for (const [id, n, u, c] of SYN) if (!NEW[id]) ROWS.syn.push({ id, n, u, c, s: '程式合成', f: ['syn:' + id] });
if (ZC) for (const c of CAND) { const f = path.join(CACHE, c.id + '.mp3'); if (!fs.existsSync(f)) render(ZC, c.v[0], f, { long: 1 }); fs.copyFileSync(f, path.join(OUT, 'sfx', c.id + '.mp3')); ROWS.cand.push({ id: c.id, n: c.name, u: c.use, c: c.cat, s: src(c.src), f: ['sfx/' + c.id + '.mp3'] }); }
// 音檔打包成三包（這次換的、原本的、候選），更新頁面時只要送四個檔；網頁要播到那一包才下載
const total = fs.readdirSync(path.join(OUT, 'sfx')).length, take = f => f.startsWith('syn:') ? f : path.basename(f, '.mp3');
for (const k of ['now', 'old', 'cand']) { const P = {}; for (const r of ROWS[k]) { for (const f of [...r.f, ...(r.o && !r.o.startsWith('syn:') ? [r.o] : [])]) P[take(f)] = fs.readFileSync(path.join(OUT, f)).toString('base64'); r.f = r.f.map(take); if (r.o) r.o = take(r.o); } fs.writeFileSync(path.join(OUT, `sfx-${k}.json`), JSON.stringify(P)); }
fs.rmSync(path.join(OUT, 'sfx'), { recursive: true });
// 遊戲裡的聲音 → 可以換成哪幾組候選（代號去掉最後的數字）；沒列在這裡的候選放「還沒用、可以加」
const SWAP = { door_open: ['c_door_open', 'c_door_creak'], door_close: ['c_door_close'], wood_hit: ['c_hammer'], fist: ['c_punch'], headshot: ['c_headshot', 'c_skull', 'c_decap'], axe: ['c_skull', 'c_decap'], claw: ['c_clothrip'], boom: ['c_crash'], bang: ['c_crash'], pistol_fire: ['c_pistol', 'c_pistolr'], pistol_reload: ['c_gunload'], equip: ['c_gunhand', 'c_sheath'], zipper: ['c_bagzip'], rummage: ['c_plastic'], fire_on: ['c_match', 'c_lfluid'], radio: ['c_static'], step_dirt: ['c_gravel', 'c_twig'], step_hard: ['c_gravel'] };
const G = {}; for (const r of ROWS.cand) { const id = r.id.replace(/\d+$/, ''); (G[id] ||= { id, n: r.n.replace(/ ?\d+(（.*）)?$/, ''), u: r.u, c: r.c, k: 'cand', f: [] }).f.push(...r.f); }
const used = new Set(), game = [];
for (const k of ['now', 'old', 'syn']) for (const r of ROWS[k]) {
  if (r.id === 'pill') continue;   // 遊戲裡已經沒有用到
  const alt = r.o ? [{ id: 'old', n: '換回以前的', k: 'now', f: [r.o] }] : [];
  for (const g of ZC ? SWAP[r.id] || [] : []) { if (!G[g]) throw new Error('SWAP 寫了不存在的候選：' + g); used.add(g); alt.push({ id: g, n: G[g].n, k: 'cand', f: G[g].f }); }
  game.push({ ...(FINDING.includes(r.id) ? { w: 1 } : {}), id: r.id, n: r.n, u: r.u, c: r.c, k, f: r.f, alt });
}
const add = Object.values(G).filter(g => !used.has(g.id)).map(g => RESERVE[g.id] ? { ...g, r: RESERVE[g.id] } : g), VIEW = { game, add };
const html = fs.readFileSync(path.join(__dirname, 'catalog.html'), 'utf8').replace('/*ROWS*/null', () => JSON.stringify(VIEW).replace(/</g, '\\u003c')).replace('/*SYNTH*/', () => synth + groan);
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log(`音效錄：${OUT}（遊戲裡 ${game.length} 種，其中 ${game.filter(g => g.alt.length).length} 種有現成的可以換；還沒用、可以加 ${add.length} 種）`);
