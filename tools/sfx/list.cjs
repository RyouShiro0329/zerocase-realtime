// 從文字版（RyouShiro0329/zerocase）搬過來的音效清單：遊戲用的（GAME）與還沒用、放在音效錄給主人挑的（CAND）。
// 換音效就改這裡，再照 make.cjs 開頭的步驟做。只收來源與授權查得到的（SRC）；文字版標「待查核」的不收（RULES 第二節）。
// 一段：[檔案, { ss 從第幾秒開始, t 取幾秒, at 疊在第幾秒（混在一起時） }]；一個聲音可以有好幾個版本，遊戲隨機播。
const S = f => 'sfx/' + f, D = f => 'audio-library/files/darkworld-survival/' + f + '.wav', F = f => 'audio-library/files/freesound/' + f;
const O = f => 'own:' + f + '.wav';   // 主人從 freesound 下載上傳的
const one = (f, o) => [[f, o || {}]], many = (p, ...n) => n.map(i => one(D(p + i)));
const FS = 'https://freesound.org/people/';
const SRC = {
  tac: { who: '戰術版', what: '處理傷口（heal.mp3）', lic: '見下面「音效、圖示」', url: '' },
  dark: { who: 'Darkworld Audio', what: 'Darkworld Survival 音效包', lic: 'Darkworld Audio 自訂授權（可用在遊戲、可修改、不用署名；不可單獨販售音效、不可冒稱自己做的）', url: '' },
  rango: { who: 'RangoAnimations', what: 'window breaking', lic: 'CC0', url: FS + 'RangoAnimations/sounds/613879/' },
  qubodup: { who: 'qubodup', what: 'Kicking/Forcing/Breaking Wooden Door', lic: 'CC0', url: FS + 'qubodup/sounds/160213/' },
  qubodup2: { who: 'qubodup', what: 'Swish - bamboo stick weapon swhoshes', lic: 'CC0', url: 'https://opengameart.org/content/swish-bamboo-stick-weapon-swhoshes' },
  royal: { who: 'RoyalRose', what: 'Echo Bang', lic: 'CC0', url: FS + 'RoyalRose/sounds/560295/' },
  luka: { who: 'LukaCafuka', what: '踩碎玻璃（757830）', lic: 'CC0', url: FS + 'LukaCafuka/sounds/757830/' },
  hen: { who: 'HenKonen', what: '水管（797674）', lic: 'CC0', url: FS + 'HenKonen/sounds/797674/' },
  unfa: { who: 'unfa', what: '抽水機（221551）', lic: 'CC0', url: FS + 'unfa/sounds/221551/' },
  harrison: { who: 'harrisonlace', what: '無線電雜訊（812929）', lic: 'CC0', url: FS + 'harrisonlace/sounds/812929/' },
  nwk: { who: 'nwkstudios', what: 'city night rain and thunder', lic: 'CC0 1.0', url: FS + 'nwkstudios/sounds/564464/' },
  hch: { who: 'hchiurciu', what: 'rainy day in sao paulo brazil', lic: 'CC0 1.0', url: FS + 'hchiurciu/sounds/147911/' },
  simon: { who: 'simonjeffery13', what: 'Fire Alarm', lic: 'CC0', url: FS + 'simonjeffery13/sounds/792484/' },
  james: { who: 'jameswrowles', what: 'Small Diesel Generator', lic: 'CC0', url: FS + 'jameswrowles/sounds/516759/' },
  philip: { who: 'TotallyPhilip', what: '雷明頓 870 拉機（755495）', lic: 'CC0', url: FS + 'TotallyPhilip/sounds/755495/' },
  dcsimon: { who: 'dcsimon', what: '44 Magnum.wav', lic: 'CC BY 3.0', url: FS + 'dcsimon/sounds/139979/' },
  rev: { who: 'o_ciz、Yin_Yang_Jake007、Guy_Personface、AugustSandberg', what: 'Revolver reloading_2、Bullet Shells、Revolver Loading、Revolver Reload', lic: 'CC0', url: FS + 'o_ciz/sounds/475420/ 、' + FS + 'Yin_Yang_Jake007/sounds/406091/ 、' + FS + 'Guy_Personface/sounds/795317/ 、' + FS + 'AugustSandberg/sounds/508744/' },
  sentry: { who: 'sentryx86', what: '霰彈槍折開、合上（52202）', lic: 'CC0', url: FS + 'sentryx86/sounds/52202/' },
  drink: { who: 'DrinkingWindGames', what: 'Load Shotgun 1', lic: 'CC BY 4.0', url: FS + 'DrinkingWindGames/sounds/789642/' },
  george: { who: '-GeorgeDiamond-', what: 'Sword Stab Body Hit', lic: 'CC BY 4.0', url: FS + '-GeorgeDiamond-/sounds/718259/' },
  bow: { who: 'Paveroux、JoeDinesSound', what: 'Bow drawn、arrow_shoot_single_02', lic: 'CC0', url: FS + 'Paveroux/sounds/490556/ 、' + FS + 'JoeDinesSound/sounds/534941/' },
  erdie: { who: 'Erdie', what: 'bow02.wav', lic: 'CC BY 4.0', url: FS + 'Erdie/sounds/65734/' },
  voice: { who: 'VoiceBosch', what: 'Radio Soldier Announcer Audio Pack', lic: 'CC BY-SA 4.0', url: 'https://voicebosch.itch.io/radio-soldier-announcer-audio-pack' },
  heavy: { who: 'Dylan Kelk/SilverIllusionist', what: 'Heavy Impact', lic: 'CC BY 4.0', url: FS + 'SilverIllusionist/sounds/470587/' },
  impale: { who: 'SilverIllusionist', what: 'Brutal Impalement 2', lic: 'CC BY 4.0', url: FS + 'SilverIllusionist/sounds/685363/' },
  head1: { who: 'Dylan Kelk/SilverIllusionist', what: 'Headshot 1', lic: 'CC BY 4.0', url: FS + 'SilverIllusionist/sounds/470585/' },
  decap: { who: 'Dylan Kelk/SilverIllusionist', what: 'Decapitation（兩個版本）', lic: 'CC BY 4.0', url: FS + 'SilverIllusionist/sounds/580233/ 、' + FS + 'SilverIllusionist/sounds/580232/' },
  skull: { who: 'Dylan Kelk/SilverIllusionist', what: 'Skull Split #1、#2', lic: 'CC BY 4.0', url: FS + 'SilverIllusionist/sounds/833639/ 、' + FS + 'SilverIllusionist/sounds/833640/' },
  iho: { who: 'ihitokage', what: 'Sword sheathing', lic: 'CC0 1.0', url: FS + 'ihitokage/sounds/395371/' },
  krampf: { who: 'Soundkrampf', what: 'Window hit without breaking', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'Soundkrampf/sounds/376607/' },
  kyles: { who: 'kyles', what: 'door wood kick open rattle creak', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'kyles/sounds/452600/' },
  lpa: { who: 'LPA134', what: 'Big stereo metal hit', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'LPA134/sounds/329515/' },
  vmgraw: { who: 'vmgraw', what: 'Water Out of Faucet Into Sink', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'vmgraw/sounds/235618/' },
  superphat: { who: 'SuperPhat', what: 'Sniper Rifle', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'SuperPhat/sounds/514228/' },
  lilmati: { who: 'LilMati', what: 'Centerfire Rifle Gun Shot 01', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'LilMati/sounds/411567/' },
  mauser: { who: 'Walking.With.Microphones', what: 'Mauser 98k - bolt-action mechanism sound', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'Walking.With.Microphones/sounds/802673/' },
  waker: { who: 'Wakerone', what: 'Zombie Demon Scream', lic: 'CC0（用 CC0 條件搜到）', url: FS + 'Wakerone/sounds/435651/' },
};
// 遊戲用的：[代號, 名稱, 用在哪裡, 來源, 版本…]；same：蓋掉原本同代號的聲音（原本的還留著，音效錄可以比較）
const G = (id, name, use, src, v, o) => ({ id, name, use, src, v, ...o });
const GAME = [
  G('glass', '玻璃碎掉', '窗戶、玻璃門打破', ['rango'], [one(S('glassbreak.mp3'), { ss: .26 })], { same: 1, cat: '門窗' }),
  G('glass_hit', '打在玻璃上（還沒破）', '玻璃門被打、被撞', ['krampf'], [one(O('376607__soundkrampf__window-hit-without-breaking'), { ss: .08, t: .9 }), one(O('376607__soundkrampf__window-hit-without-breaking'), { ss: 4.06, t: 1.1 })], { cat: '門窗' }),
  G('wood_hit', '砍在木門上', '你打木門，每一下', ['dark'], many('Tools/DesignedAxe', 1, 2, 3, 4), { cat: '門窗' }),
  G('crack', '木門被打爛', '木門破掉', ['qubodup'], [one(S('woodimpact.mp3'))], { same: 1, cat: '門窗' }),
  G('door_bang', '感染者撞門', '感染者撞木門，每一下', ['royal'], [[.83, .3], [1.12, .3], [1.43, .6]].map(([ss, t]) => one(S('woodknock.mp3'), { ss, t })), { cat: '門窗' }),
  G('jam_crack', '頂住的門裂開', '打 201、206 的門', ['kyles'], [one(O('452600__kyles__door-wood-kick-open-rattle-creak'))], { cat: '門窗' }),
  G('iron_hit', '打在鐵門上', '打鐵門、感染者撞鐵門、電梯門彈回去', ['lpa'], [one(O('329515__lpa134__big-stereo-metal-hit'), { t: 2 })], { cat: '門窗' }),
  G('step_hard', '腳步：磁磚、水泥', '走在磁磚、馬路、人行道上', ['dark'], many('Footsteps/FootstepsConcrete', 1, 2, 3, 4), { cat: '腳步' }),
  G('step_dirt', '腳步：泥土、草地', '走在草地上', ['dark'], many('Footsteps/FootstepsStoneDirt', 1, 2, 3, 4), { cat: '腳步' }),
  G('glassstep', '踩到碎玻璃', '走過打破的窗戶、玻璃門旁邊', ['luka'], [one(S('glassstep.mp3'), { ss: .33, t: .42 }), one(S('glassstep.mp3'), { ss: 1.2, t: .5 }), one(S('glassstep.mp3'), { ss: 1.92, t: .6 })], { cat: '腳步' }),
  G('search_bag', '翻找：行李、屍體', '搜行李箱、背包、屍體', ['dark'], [[[D('Equipment/LargeBagHandling1'), {}], [D('Equipment/LargeBagHandling2'), { at: .7 }]], [[D('Equipment/LargeBagHandling3'), {}], [D('Equipment/LargeBagHandling2'), { at: .62 }]]], { cat: '搜索與使用' }),
  G('search_paper', '翻找：紙張', '搜書桌、文件、印表機', ['dark'], [[[D('Equipment/PaperDocument1'), {}], [D('Equipment/PaperDocument2'), { at: .5 }], [D('Equipment/PaperDocument3'), { at: 1.1 }]]], { cat: '搜索與使用' }),
  G('search_cloth', '翻找：衣物', '搜衣櫃、床', ['dark'], [[[D('Clothing/ClothesSyntheticfabric1'), {}]], [[D('Clothing/ClothesSyntheticfabric2'), {}], [D('Clothing/ClothesSyntheticfabric3'), { at: 1.1 }]]], { cat: '搜索與使用' }),
  G('search_bottle', '翻找：瓶罐', '搜迷你吧、餐檯、吧台', ['dark'], [[[D('Food/SmallGlassBottles1'), {}], [D('Food/FoodPackagingWaterBottle1'), { at: .4 }], [D('Food/SmallGlassBottles2'), { at: .9 }], [D('Food/FoodPackagingNoodles1'), { at: 1.15 }]]], { cat: '搜索與使用' }),
  G('search_metal', '翻找：鐵櫃', '搜置物櫃、檔案櫃、烘衣機', ['dark'], [[[D('Environment/MetalCabinet1'), { v: .6 }], [D('Clothing/ClothesSyntheticfabric2'), { at: .45 }]]], { cat: '搜索與使用' }),
  G('eat', '吃東西', '吃食物', ['dark'], many('Food/EatingFood', 1, 2, 3), { cat: '搜索與使用' }),
  G('drink', '拿起水瓶', '喝瓶裝飲料', ['dark'], many('Food/FoodPackagingWaterBottle', 1, 2, 3), { cat: '搜索與使用' }),
  G('water', '水龍頭', '喝自來水、裝水', ['vmgraw'], [one(O('235618__vmgraw__water-out-of-faucet-into-sink'), { ss: .3, t: 3 })], { cat: '搜索與使用' }),
  G('unwrap', '拆食物包裝', '吃營養棒、堅果、餅乾、泡麵、洋芋片之前', ['dark'], many('Food/FoodPackagingNoodles', 1, 2, 3, 4), { cat: '搜索與使用' }),
  G('search_box', '翻找：撕開紙箱', '搜紙箱、裡面有紙箱的櫃子', ['dark'], many('Destruction/CardboardBoxRip', 1, 2), { cat: '搜索與使用' }),
  // 主人聽了說這兩個反過來（2026-12-17）：包紮用戰術版的 heal.mp3，補血完成用 Darkworld 的 Bandage1
  G('bandage', '包紮', '繃帶、夾板、急救隊友，讀條的時候一直有', ['tac'], [one('repo:assets/sfx/heal.mp3')], { cat: '搜索與使用' }),
  G('heal', '補血完成', '急救敷料包用完、隊友被救起來，跑條結束的時候', ['dark'], [one(D('Medicine/Bandage1'))], { same: 1, cat: '搜索與使用' }),
  G('pills', '藥罐', '止痛藥', ['dark'], many('Medicine/PillsBox', 1, 2), { cat: '搜索與使用' }),
  G('blister', '鋁箔藥片', '抗生素', ['dark'], many('Medicine/BlisterPack', 2, 3), { cat: '搜索與使用' }),
  G('wood_add', '堆木柴', '生火、添柴', ['dark'], [[[D('Environment/WoodLogHandling1'), {}], [D('Environment/WoodLogHandling2'), { at: .25 }], [D('Environment/WoodLogHandling3'), { at: .6 }]]], { cat: '搜索與使用' }),
  G('fire_on', '點著火', '營火點起來', ['dark'], [one(D('Equipment/MatchLight2')), one(D('Equipment/MatchLight1'))], { cat: '搜索與使用' }),
  G('switch_on', '手電筒：開', '打開手電筒', ['dark'], [one(D('Environment/SwitchButton1_On'))], { cat: '搜索與使用' }),
  G('switch_off', '手電筒：關', '關掉手電筒', ['dark'], [one(D('Environment/SwitchButton1_Off'))], { cat: '搜索與使用' }),
  G('whoosh', '揮空、閃過', '近戰揮空、敵人揮擊', ['qubodup2'], [one(S('miss.wav'))], { same: 1, cat: '戰鬥' }),
  G('thud', '重重摔倒', '你被撞倒', ['heavy'], [one(F('470587__silverillusionist__heavy-impact.wav'))], { same: 1, cat: '戰鬥' }),
  G('stab', '軍刀刺中', '野戰軍刀打中', ['george'], [one(S('piercehit.mp3'))], { cat: '戰鬥' }),
  G('axe', '消防斧劈中', '消防斧打中', ['impale'], [one(F('685363__silverillusionist__brutal-impalment-2.wav'))], { cat: '戰鬥' }),
  G('m70_fire', '獵槍開槍', 'Model 70', ['superphat'], [one(O('514228__superphat__sniper-rifle'), { t: 2.4 })], { same: 1, cat: '槍械' }),
  G('m70_bolt', '獵槍拉栓', 'Model 70 上膛', ['mauser'], [one(O('802673__walkingwithmicrophones__mauser-98k-bolt-action-mechanism-sound'), { ss: .04, t: .7 }), one(O('802673__walkingwithmicrophones__mauser-98k-bolt-action-mechanism-sound'), { ss: .98, t: .64 })], { same: 1, cat: '槍械' }),
  G('hunt_fire', '老獵人開槍', '敵人的獵槍', ['lilmati'], [one(O('411567__lilmati__centerfire-rifle-gun-shot-01'), { t: 2.4 })], { same: 1, cat: '敵人' }),
  G('hunt_bolt', '老獵人拉栓', '敵人的獵槍', ['mauser'], [one(O('802673__walkingwithmicrophones__mauser-98k-bolt-action-mechanism-sound'), { ss: .04, t: .7 }), one(O('802673__walkingwithmicrophones__mauser-98k-bolt-action-mechanism-sound'), { ss: .98, t: .64 })], { same: 1, cat: '敵人' }),
  G('roar', '嘶吼', '感染者發招', ['waker'], [one(O('435651__wakerone__zombie-demon-scream'), { ss: .04 })], { same: 1, cat: '敵人' }),
  G('sg_pump', '霰彈槍拉泵', '雷明頓 870', ['philip'], [one(S('sgpump.mp3'))], { same: 1, cat: '槍械' }),
  G('sg_shell', '塞一發霰彈', '雷明頓 870、拿霰彈槍的敵人裝填', ['drink'], [one(S('sgshellbr.mp3'))], { same: 1, cat: '槍械' }),
  G('chain', '鐵鍊、車鎖', '查看被腳踏車鎖纏住的門', ['dark'], many('Environment/GateWoodChain', 1, 2, 3), { cat: '門窗' }),
  G('cough', '咳嗽', '你被感染時偶爾一次，越嚴重越常咳', ['dark'], [one(D('Human/HumanCough1'))], { cat: '人聲' }),
  G('crow', '遠處的烏鴉', '白天在街區（循環，很小聲）', ['dark'], [one(D('Environment/BirdsCrowsDistantAmbienceLoop'))], { loop: 1, cat: '環境' }),
  G('rain_in', '室內聽到的雨聲', '在旅館裡（循環）', ['hch'], [one(S('rain_indoor_loop.ogg'))], { loop: 1, cat: '環境' }),
  G('thunder', '遠處打雷', '下雨時偶爾一次；室內比較小聲', ['nwk'], [one(S('thunder_distant_01.mp3')), one(S('thunder_distant_02.mp3'))], { long: 1, cat: '環境' }),
];
// 還沒用的：[代號, 名稱, 可以用在哪裡, 來源, 檔案, 選項]
const C = (cat, src, ...rows) => rows.map(([id, name, use, f, o]) => ({ cat, src: [src], id, name, use, v: [one(f, o)] }));
const num = (id, name, use, p, n, from = 1) => Array.from({ length: n }, (_, i) => [`${id}${from + i}`, `${name} ${from + i}`, use, D(p + (from + i))]);
const CAND = [
  ...C('門窗', 'dark', ['c_door_open', '老舊的門打開', '開門', D('Environment/OldDoorOpen')], ['c_door_close', '老舊的門關上', '關門', D('Environment/OldDoorClose')], ['c_door_creak', '門吱呀作響', '慢慢推開的門', D('Environment/OldDoorCreak')], ...num('c_hammer', '鐵鎚', '砸門、釘木板', 'Tools/Hammer', 3), ['c_nail', '釘釘子', '封窗', D('Tools/HammerNail1')], ['c_crowdrag', '鐵撬拖地', '撬門', D('Tools/CrowbarDrag1')], ['c_woodmove', '搬動木頭家具', '搬開頂門的家具', D('Tools/WoodMovement1')]),
  ...C('戰鬥', 'dark', ...num('c_punch', '出拳命中', '徒手、指虎', 'Combat/DesignedPunch', 4), ...num('c_clothrip', '布料撕裂', '被抓傷、撕布條', 'Destruction/ClothRip', 3), ...num('c_crash', '撞車巨響', '爆炸、巨噬者衝撞', 'Destruction/DesignedCarCrash', 2)),
  ...C('戰鬥', 'head1', ['c_headshot1', '爆頭（另一個版本）', '爆頭', F('470585__silverillusionist__headshot-1.wav')]),
  ...C('戰鬥', 'skull', ['c_skull1', '頭骨裂開 1', '斧頭、鐵撬打死', F('833639__silverillusionist__skull-split-1.wav')], ['c_skull2', '頭骨裂開 2', '斧頭、鐵撬打死', F('833640__silverillusionist__skull-split-2.wav')]),
  ...C('戰鬥', 'decap', ['c_decap1', '斷頭加噴血 1', '重擊打死', F('580233__silverillusionist__decapitation-earlier-blood-spurt.wav')], ['c_decap2', '斷頭加噴血 2（更血腥）', '重擊打死', F('580232__silverillusionist__decapitation-more-gory.wav')]),
  ...C('戰鬥', 'iho', ['c_sheath', '刀入鞘', '換上軍刀、開山刀', F('395371__ihitokage__sword-sheathing.ogg')]),
  ...C('槍械', 'dark', ...num('c_pistol', '手槍', '貝瑞塔', 'Combat/DesignedGunshot_Pistol', 4), ...[1, 2, 3, 4].map(i => [`c_pistolr${i}`, `手槍（有回音）${i}`, '貝瑞塔，室內', D(`Combat/DesignedGunshot_Pistol${i}_Reverb`)]), ...num('c_gunhand', '拿槍、擺弄槍', '換槍、改裝、檢查卡彈', 'Equipment/DesignedGunSoundHandling', 4), ...num('c_gunload', '裝填', '換彈匣、拉滑套', 'Equipment/DesignedGunSoundReload', 4)),
  ...C('槍械', 'sentry', ['c_sgopen', '單管霰彈槍折開', '鐵管霰彈槍（T-037）', S('sgopen.mp3')], ['c_sgclose', '單管霰彈槍合上', '鐵管霰彈槍（T-037）', S('sgclose.mp3')]),
  ...C('槍械', 'bow', ['c_bow', '拉弓、放箭', '弓（T-037）', S('bowdraw.mp3')]), ...C('槍械', 'erdie', ['c_xbow', '十字弓發射', '十字弓（T-037）', S('crossbowshot.wav')]),
  ...C('人聲', 'dark', ...num('c_injured', '受傷悶哼', '你受傷', 'Human/HumanInjured', 5), ...num('c_breath', '吐氣', '跑累了、躲起來', 'Human/HumanBreathingOut', 4), ['c_exhaust', '上氣不接下氣', '體力用完', D('Human/HumanExhausted1')]),
  ...C('人聲', 'voice', ['c_radio02', '無線電台詞 02', 'A.C.R.U.（T-007）', S('radio02.mp3')], ['c_radio23', '無線電台詞 23', 'A.C.R.U.（T-007）', S('radio23.mp3')], ['c_radio24', '無線電台詞 24', 'A.C.R.U.（T-007）', S('radio24.mp3')]),
  ...C('搜索與使用', 'dark', ...num('c_bagzip', '背包拉鍊', '開背包', 'Equipment/LargeBagZip', 2), ...num('c_plastic', '塑膠袋', '撿東西、丟東西', 'Equipment/PlasticBagHandling', 3), ...num('c_lfluid', '打火機油', '燃燒瓶、生火', 'Equipment/LighterFluid', 3), ...num('c_match', '劃火柴', '生火', 'Equipment/MatchStrike', 3),),
  ...C('腳步', 'dark', ...num('c_gravel', '腳步：濕碎石', '街區', 'Footsteps/FootstepsWetGravelStones', 4), ...num('c_twig', '腳步：枯枝', '街區、公園', 'Footsteps/FootstepsDryBeachTwigs', 4)),
  ...C('環境', 'james', ['c_genstart', '發電機發動', '恢復供電', S('genstart.mp3')], ['c_genloop', '發電機運轉', '恢復供電（循環）', S('genloop.ogg'), { t: 8 }]), ...C('環境', 'unfa', ['c_pump', '抽水機運轉', '送菜升降機的低鳴（循環）', S('waterpump.mp3'), { t: 8 }], ['c_pumpstop', '抽水機停下', '機器停掉', S('pumpstop.mp3')]),
  ...C('環境', 'simon', ['c_alarm', '火災警鈴', '城市事件、陷阱', S('firealarm.mp3')]), ...C('環境', 'harrison', ['c_static', '無線電雜訊', '撿到無線電', S('radiostatic.mp3')]),
  ...C('環境', 'dark', ...num('c_rock', '碎石掉落', '建築崩塌', 'Environment/Rockfall', 3)),
];
// 主人選了要加（2026-12-17），但遊戲裡還沒有那個系統：先留著代號，做到那一項時照這裡接上
const RESERVE = { c_nail: '封窗、釘木板', c_sgopen: '鐵管霰彈槍（T-037）', c_sgclose: '鐵管霰彈槍（T-037）', c_bow: '弓（T-037）', c_xbow: '十字弓（T-037）', c_radio: 'A.C.R.U. 陣營（T-007）', c_genstart: '恢復供電', c_genloop: '恢復供電', c_pump: '恢復供電後的送菜升降機', c_pumpstop: '恢復供電後的送菜升降機', c_alarm: '警鈴類的陷阱、事件', c_rock: '建築崩塌' };
// 主人說不好、正在另外找的（遊戲先維持原本的）
const FINDING = ['casing9', 'bang', 'boom', 'trap'];
module.exports = { SRC, GAME, CAND, RESERVE, FINDING };
