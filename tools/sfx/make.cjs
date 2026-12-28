// 照 list.cjs 把文字版的音效轉成遊戲用的檔案
// 用法：先 clone RyouShiro0329/zerocase，再
//   ZC=<文字版資料夾> node tools/sfx/make.cjs          → assets/sfx/<代號>_<第幾版>.mp3、src/sounds.json（已經有的檔不重做，要重做先刪掉）
//   之後用 catalog.cjs 更新音效錄
// 主人自己下載上傳的（檔名前面有 own:）：原始檔不進倉庫，要重做時把檔案放在一個資料夾，用 OWN=<資料夾> 指定
// 音量跟 tools/prep-from-tactics.cjs 同一套（最響的 400 毫秒調到 -14 LUFS、峰值 -1 dBTP）；很短的聲音最多只多推 6 dB，免得壓壞
const fs = require('fs'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), { GAME } = require('./list.cjs');
const ff = a => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
function level(f) {   // [最響 400 毫秒, 峰值]
  const o = spawnSync('ffmpeg', ['-nostats', '-i', f, '-af', 'apad=pad_dur=1,ebur128=peak=sample', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; let m = -99, p = -99;
  for (const x of o.matchAll(/M:\s*(-?[\d.]+)/g)) m = Math.max(m, +x[1]); for (const x of o.matchAll(/Peak:\s*(-?[\d.]+)/g)) p = Math.max(p, +x[1]); return [m, p];
}
// segs：同時或先後疊在一起的幾段；out：輸出檔
function render(ZC, segs, out, o = {}) {
  const tmp = path.join(require('os').tmpdir(), `zcsfx-${process.pid}.wav`), args = [], fl = [];
  segs.forEach(([f, q], i) => { const p = f.startsWith('repo:') ? path.join(ROOT, f.slice(5)) : f.startsWith('own:') ? path.join(process.env.OWN || '（沒有設定 OWN）', f.slice(4)) : path.join(ZC, f); if (!fs.existsSync(p)) throw new Error('找不到原始檔：' + f); if (q.ss) args.push('-ss', String(q.ss)); if (q.t) args.push('-t', String(q.t)); args.push('-i', p);
    const fade = q.t && q.t > .25 ? `,afade=in:d=0.004,afade=out:st=${(q.t - Math.min(.35, q.t * .3)).toFixed(3)}:d=${Math.min(.35, q.t * .3).toFixed(3)}` : '';
    fl.push(`[${i}:a]aformat=sample_rates=44100:channel_layouts=mono,volume=${q.v ?? 1}${fade}${q.r ? `,asetrate=${Math.round(44100 * q.r)},aresample=44100` : ''},adelay=${Math.round((q.at || 0) * 1000)}[s${i}]`); });
  ff([...args, '-filter_complex', fl.join(';') + ';' + segs.map((_, i) => `[s${i}]`).join('') + `amix=inputs=${segs.length}:normalize=0:duration=longest[m]`, '-map', '[m]', '-c:a', 'pcm_f32le', tmp]);
  const [m, p] = level(tmp), g = Math.max(-24, Math.min(30, -14 - m, -1 - p + 6));
  ff(['-i', tmp, '-af', `volume=${g.toFixed(1)}dB` + (o.loop ? '' : ',alimiter=limit=0.89:level=false'), '-b:a', o.loop || o.long ? '64k' : '96k', out]); fs.unlinkSync(tmp);
}
module.exports = { render };
if (require.main === module) {
  if (!process.env.ZC) { console.error('請用 ZC=<文字版資料夾> 指定 RyouShiro0329/zerocase 的位置'); process.exit(1); }
  const map = {}; let n = 0, size = 0;
  for (const g of GAME) map[g.id] = g.v.map((segs, i) => { const rel = `assets/sfx/${g.id}_${i + 1}.mp3`, f = path.join(ROOT, rel); if (!fs.existsSync(f)) { render(process.env.ZC, segs, f, g); n++; } size += fs.statSync(f).size; return rel; });
  fs.writeFileSync(path.join(ROOT, 'src/sounds.json'), '{\n' + Object.entries(map).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
  console.log(`${GAME.length} 種聲音、${Object.values(map).flat().length} 個檔（新做 ${n} 個），共 ${size / 1024 | 0} KB`);
}
