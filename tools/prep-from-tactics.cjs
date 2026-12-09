// 從舊版遊戲取出：道具/武器資料、圖示（縮成 webp）、音效（轉成小 mp3）
// 用法：先 clone RyouShiro0329/zerocase-tactics，再 ZT=/那個資料夾/ node tools/prep-from-tactics.cjs（需要 ImageMagick、ffmpeg）
// 輸出到 assets/ 與 src/gamedata.json；已經存在的音效、敵人圖不會重做。平常不用跑。
const fs=require('fs'),path=require('path'),{execSync}=require('child_process');process.chdir(path.resolve(__dirname,'..'));
if(!process.env.ZT){console.error('請用 ZT=戰術版資料夾/ 指定 zerocase-tactics 的位置');process.exit(1);}
const T=process.env.ZT.replace(/\/?$/,'/'), Z=process.env.ZZ||path.resolve(__dirname,'extra')+'/';
const window={};global.window=window;
for(const f of ['js/weapons/ammo-visual-assets.js','js/weapons/weapon-visual-assets.js','js/inventory/item-assets-v1-legacy.js','js/inventory/item-assets-v2.js','js/weapons/weapon-registry.js','js/items/item-registry.js','js/enemies/enemy-registry.js'])new Function('window',fs.readFileSync(T+f,'utf8'))(window);
const R=window.ZERO_CASE_ITEM_REGISTRY,WR=window.ZERO_CASE_WEAPON_REGISTRY;
const IDS=['win_model70','pistol','mp5','fal','sw_model500','remington870','championKnuckles','fieldKnife','ammo308','ammo9','ammo762','ammo500','shell','med','bandage','painkiller','splint','antibiotic','cloth','gunpowder','metal_parts','chemicals','electronics','fuel'];
const EXTRA_ICON={remington870:'assets/weapons/remington-870.jpg',fieldKnife:''};
fs.mkdirSync('assets/icons',{recursive:true});fs.mkdirSync('assets/sfx',{recursive:true});
const items={};
for(const id of IDS){const d=R.get(id);let src=EXTRA_ICON[id]??R.iconSource(id,{itemAssets:window.ZERO_CASE_ITEM_ASSETS,weaponAssets:{}});
 let icon='';if(src&&fs.existsSync(T+src)){icon='assets/icons/'+id+'.webp';const w=(d.footprint?.width||1)*160;execSync(`convert "${T+src}" -resize ${w}x160 -quality 78 "${icon}"`);}
 const wpn=d.weaponId?WR.get(d.weaponId):null;
 items[id]={id,name:d.name,cat:d.category,w:d.footprint?.width||1,stack:d.maxStack||(d.category==='ammunition'?999:d.category==='material'?99:1),desc:d.description||'',use:d.useLabel||'',weaponId:d.weaponId||null,ammoLabel:wpn?.ammo?.label||'',icon};}
const S={
 m70_fire:T+'assets/audio/enemies/oldhunter/oldhunter_rifle_fire.mp3',m70_bolt:T+'assets/audio/enemies/oldhunter/oldhunter_bolt_load.mp3',casing:T+'assets/audio/player/model70-casing.wav',
 pistol_fire:T+'assets/extracted/audio/beretta-shot-sfx-001.mp3',pistol_reload:T+'assets/extracted/audio/beretta-reload-sfx-001.mp3',
 mp5_fire:T+'assets/audio/player/mp5/mp5-shot.mp3',mp5_reload:T+'assets/audio/player/mp5/mp5-reload.mp3',casing9:T+'assets/audio/player/mp5/9mm-casing.mp3',
 fal_fire:T+'assets/audio/player/fal-shot.mp3',fal_reload:T+'assets/audio/player/fal-reload.wav',
 m500_fire:T+'assets/audio/player/model500/shot.wav',m500_reload:T+'assets/audio/player/model500/reload.wav',
 sg_fire:T+'assets/extracted/audio/shotgun-sfx-001.mp3',sg_pump:T+'assets/extracted/audio/shotgun-sfx-002.mp3',sg_shell:Z+'sfx/sgshell.mp3',
 rev_fire:T+'assets/audio/enemies/quickdraw/model10_revolver_fire.mp3',
 fist:T+'assets/extracted/audio/melee-sfx-001.mp3',claw:T+'assets/extracted/audio/melee-sfx-002.mp3',knife:T+'assets/extracted/audio/melee-sfx-003.mp3',
 door_open:T+'assets/audio/door-open.mp3',door_close:T+'assets/audio/door-close.mp3',
 step:T+'assets/extracted/audio/local-sfx-registry-006.mp3',zstep:T+'assets/audio/enemies/zombies/footstep-v5.10.9.wav',
 pickup:T+'assets/extracted/audio/local-sfx-registry-008.mp3',zipper:T+'assets/extracted/audio/local-sfx-registry-005.mp3',rummage:T+'assets/extracted/audio/local-sfx-registry-003.mp3',
 equip:T+'assets/audio/ui/equipment-switch.wav',heal:T+'assets/audio/medical/heal-use.wav',pill:T+'assets/audio/medical/bottle-medicine-use.wav',click:T+'assets/extracted/audio/ui-click-sfx-001.wav',
 bite:T+'assets/audio/enemies/zombies/source/423010__ogsoundfx__monster-bite-on-armor-wav.wav',headshot:T+'assets/audio/enemies/zombies/source/470586__silverillusionist__headshot-2.wav',flesh:T+'assets/audio/enemies/zombies/source/641040__magnuswaker__gross-impact.wav',
 dryfire:Z+'sfx/dryfire.mp3',
 boss_in:T+'assets/audio/enemies/boss/boss-entrance-v5.10.6.wav',radio:T+'assets/audio/enemies/boss/owlchief-radio-v5.10.6.wav',
 hunt_fire:T+'assets/audio/enemies/oldhunter/oldhunter_rifle_fire.mp3',hunt_bolt:T+'assets/audio/enemies/oldhunter/oldhunter_bolt_load.mp3',rev_cock:T+'assets/audio/enemies/quickdraw/model10_revolver_cock.mp3',
 exp_atk:T+'assets/audio/enemies/zombies/experiment-attack.wav',inc_throw:T+'assets/audio/enemies/zombies/incubator-throw.wav',inc_fall:T+'assets/audio/enemies/zombies/incubator-fall.wav',acid:T+'assets/audio/enemies/zombies/source/674223__silverillusionist__acid-breath-attack.wav',
 molo_throw:T+'assets/audio/molotov/throw-v5.10.2.wav',molo_hit:T+'assets/audio/molotov/impact-v5.10.3.wav',beretta_rl:T+'assets/extracted/audio/beretta-reload-sfx-001.mp3',rain:Z+'sfx/rain_outdoor_loop.ogg',stairs:T+'assets/extracted/audio/local-sfx-registry-004.mp3'};
const sfx={};let tot=0;const TRIM={acid:2.2};
// 音量統一：先量每個音效最響 400 毫秒的響度（EBU R128 瞬時響度），全部調到 TARGET LUFS，再用限幅器壓住峰值（-1 dBTP）
const TARGET=-14,TMP='.tmp.wav';
const mmax=f=>{const o=execSync(`ffmpeg -nostats -i "${f}" -af apad=pad_dur=1,ebur128 -f null - 2>&1`).toString();let m=-99;for(const x of o.matchAll(/M:\s*(-?[\d.]+)/g))if(isFinite(+x[1]))m=Math.max(m,+x[1]);return m;};
for(const[k,src]of Object.entries(S)){const o='assets/sfx/'+k+'.mp3';if(!fs.existsSync(o)){
 execSync(`ffmpeg -loglevel error -y -i "${src}" ${TRIM[k]?`-t ${TRIM[k]} -af afade=out:st=${(TRIM[k]-.4).toFixed(2)}:d=0.4`:''} -ac 1 -ar 44100 "${TMP}"`);
 const g=Math.max(-20,Math.min(30,TARGET-mmax(TMP)));
 const lim=`alimiter=limit=0.89:level=false`,T2='.tmp2.wav';
 execSync(`ffmpeg -loglevel error -y -i "${TMP}" -af "volume=${g.toFixed(1)}dB,${lim}" "${T2}"`);
 const g2=Math.max(0,Math.min(12,TARGET-mmax(T2)));   // 限幅後若變小聲，再補一次
 execSync(`ffmpeg -loglevel error -y -i "${T2}" -af "volume=${g2.toFixed(1)}dB,${lim}" -b:a ${k==='rain'?'64k':'96k'} "${o}"`);fs.unlinkSync(T2);}
 sfx[k]='assets/sfx/'+k+'.mp3';tot+=fs.statSync(o).size;}
if(fs.existsSync(TMP))fs.unlinkSync(TMP);
// 敵人：沿用 enemy-registry 的名稱、血量、傷害、說明；立繪縮成 webp
const ER=window.ZERO_CASE_ENEMY_REGISTRY;fs.mkdirSync('assets/enemies',{recursive:true});
const enemies={};
for(const[id,d]of Object.entries(ER.definitions)){const imgs=(d.imageVariants||[d.image]).map((src,k)=>{const o=`assets/enemies/${id}${k?'_'+k:''}.webp`;if(!fs.existsSync(o))execSync(`convert "${T+src}" -trim -resize x360 -quality 80 "out/${o}"`);return o;});
 enemies[id]={id,name:d.name,hp:d.maxHp,dmg:[d.damageMin,d.damageMax],threat:d.threat,behavior:d.behavior,trait:d.trait,desc:d.desc,lore:d.encounterLore,weapon:d.weaponLabel||'',faction:d.faction,boss:d.rank==='boss',img:imgs};}
if(!fs.existsSync('assets/fire.webp'))execSync(`convert "${T}assets/vfx/molotov/fire-v5.10.1.png" -resize 1024x512! -quality 82 "assets/fire.webp"`);
fs.writeFileSync('src/gamedata.json',JSON.stringify({items,sfx,enemies}));
const isz=fs.readdirSync('assets/icons').reduce((a,f)=>a+fs.statSync('assets/icons/'+f).size,0);
console.log('items',Object.keys(items).length,'icons',(isz/1024|0)+'KB','sfx',Object.keys(sfx).length,(tot/1024|0)+'KB',Object.values(items).filter(i=>!i.icon).map(i=>i.id));
