# 素材與第三方授權

## three.js
three.js 0.160.0，Copyright © 2010-2024 three.js authors，MIT License（https://github.com/mrdoob/three.js/blob/r160/LICENSE）。建置時打包進 `dist/index.html`。

## Godot（安卓版的引擎）
Godot Engine 4.8，Copyright © 2014-present Godot Engine contributors、2007-2014 Juan Linietsky, Ariel Manzur，MIT License（https://godotengine.org/license ）。

- **webrtc-native 1.2.2**（連線時兩支手機直接互傳；不進倉庫，建置時由 `godot/tools/fetch_addons.sh` 下載、核對雜湊）：Copyright © 2018-present Godot Engine contributors，MIT License（https://github.com/godotengine/webrtc-native ）。裡面包含 libdatachannel、libjuice（Copyright © Paul-Louis Ageneau，MPL 2.0，原始碼 https://github.com/paullouisageneau/libdatachannel 、https://github.com/paullouisageneau/libjuice ）、libsrtp（Cisco Systems，BSD-3-Clause）、usrsctp（BSD-3-Clause）、mbed TLS（Apache-2.0）、plog（Sergey Podobry，MIT）。都沒有修改；各自的授權全文在 App 的「設定 → 製作與授權」最下面。

## 字型
- **全字庫正楷體**（`assets/fonts/zc-kai.woff2`）：(c)2018 國家發展委員會。來源：CNS11643 中文標準交換碼全字庫（https://www.cns11643.gov.tw/ ），原始檔 TW-Kai-98_1.ttf（來源備份 https://github.com/yuleshow/chinese-fonts ，SHA-256 de8ae6f3…a98df5）。授權：政府資料開放授權條款第 1 版（https://data.gov.tw/license ），原始檔內也有標示。修改：只保留遊戲用到的字，轉為 WOFF2（`tools/font/subset.py`）。
- **Source Serif 4**（`assets/fonts/zc-latin.woff2`）：Copyright 2014 The Source Serif 4 Project Authors，SIL Open Font License 1.1（全文 `assets/fonts/SourceSerif4-OFL.txt`）。檔案沿用文字版：只保留拉丁字元與常用標點、轉為 WOFF2；依 OFL 第 3 條，內部字型名稱改為「ZC Latin」。
- 字型作者未替遊戲背書。

## 開頭畫面
- 案件封面（`assets/ui/cover.webp`）、零號標誌（`assets/ui/zero-mark.webp`）：主人用 AI 生成，主人擁有（主人 2026-12-10 在對話中說明）。取自文字版的 `img/opening-case-cover.png`、`img/opening-zero-mark.png`，縮小並轉為 WebP。Godot 版的 `godot/boot/cover.webp`、`mark.webp` 是同樣的檔案，App 圖示（`godot/icon/*.png`）用零號標誌做的；`godot/boot/*.woff2` 是從「字型」的兩份挑字。
- 第二頁三張角色卡的圖（`assets/ui/cat_custom.webp`、`cat_story.webp`、`cat_guest.webp`）：主人的素材，取自文字版（RyouShiro0329/zerocase）的 `img/cat_custom.webp`、`img/cat_story.webp`、`img/cat_guest.webp`，720×720，原檔照搬沒有修改（主人 2026-12-15 在對話中同意沿用）。

## 人物的骨架與動作
- **Universal Animation Library（Standard）**（`assets/models/quaternius-ual-anims.glb`）：作者 Quaternius（https://quaternius.com ）。來源：https://quaternius.itch.io/universal-animation-library 的 `Unreal-Godot/UAL1_Standard.glb`，主人 2026-12-11 下載後提供。授權：CC0 1.0 Universal（壓縮檔內的 `License.txt` 標示）。修改：只保留骨架與 13 個動作（站、走、慢跑、衝刺、蹲著站／走、手槍瞄準、裝填、出拳兩種、互動、受擊、倒地），拿掉假人模型與手指骨頭（7.6 MB → 0.32 MB）。遊戲開始時讀取。
- **MakeHuman 人物**（`assets/models/mh-*.json`，8 個：male_a、male_b、boss、female_b、hunter、brute、thin、fat）：用 MPFB 2.0.18（MakeHuman 的 Blender 外掛，https://extensions.blender.org/add-ons/mpfb/ ，程式本身 GPL-3.0，只在產生模型時使用、沒有放進遊戲）加上 MakeHuman system assets（https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip ，CC0）產生。用到的素材：皮膚 young／middleage／old_caucasian_male、young_caucasian_female、young_caucasian_female2；衣服 female_casualsuit01、male_casualsuit01～06、fedora01、shoes01、shoes04；頭毛 long01、short01～04；眼 low-poly。每個人物的組合寫在 `tools/blender/gen.py` 的 `CFG`。修改：擺成 T 字站姿、手指握起、減面（麥琪約 5,000、其他約 3,000 個三角形）、貼圖色轉成頂點色、輸出成 JSON；麥琪的頭毛改金色、上衣改白色；其他人物的衣服與頭毛在遊戲裡換色。
- **麥琪**（`assets/models/mh-maggie.json`、`maggie-cloth.webp`、`maggie-face.webp`、`tools/blender/maggie/ref.webp`）：照主人提供的麥琪三視圖做的（主人 2026-12-16 在對話中提供並指示做成模型），衣服貼圖直接取自三視圖；模型由 `tools/blender/maggie/` 產生，沒有用其他外部素材。
- **麥琪（Godot 版，`godot/tools/pack/maggie/` 的 `model.json`、`skin.webp`）**：照主人的麥琪設定圖做的，包含上面的三視圖，以及主人 2026-12-28 在對話中提供並指示做成模型的頭部四視圖、右側全身圖（主人用 AI 生成，主人擁有）。形狀先由 TripoSG（VAST-AI，MIT License，https://github.com/VAST-AI-Research/TripoSG ，只在產生模型時使用、沒有放進遊戲）從圖片算出，再用自己寫的程式把各部位熔成連續的一整隻、補上脖子、減面、接上骨架；貼圖直接取自設定圖，設定圖看不到的地方用旁邊的顏色補。背心照設定圖，領口略高一點。
- **麥琪和隊友的動作（Godot 版，`godot/tools/pack/maggie/motion.json`）**：真人動作資料，用 `tools/motion/` 整理成遊戲的骨架。修改：只取用到的段落、多步平均、左右對稱、頭尾接起來、照麥琪的腿長重新擺腳。
  - 走、跑、瞄準走、蹲走：The Open Motion Project，ACCAD, The Ohio State University（https://accad.osu.edu/research/motion-lab/mocap-system-and-data ，Female 1 的 `B03_Walk1`、`C05_WalkToRun`），CC BY 3.0（https://creativecommons.org/licenses/by/3.0/ ）。
  - 站著、拿槍站著、蹲著：100STYLE，Ian Mason、Sebastian Starke、Taku Komura（https://doi.org/10.5281/zenodo.8127870 ，`Neutral_ID`、`Swat_ID`），CC BY 4.0（https://creativecommons.org/licenses/by/4.0/ ）。
  - 出拳、被打、倒下：上面的 Universal Animation Library（CC0）。
  - 作者未替遊戲背書。
- **旅館的家具、門窗、樓梯**（`data/furn.json`）：由 `tools/blender/hotel.py` 用 Blender 產生，沒有用任何外部素材。
- 六把槍的外型、背包、感染者身上的骨刺／肉塊／囊、刀與瓶子沒有用任何外部素材，由 `src/body.js` 用程式產生。

## 道具圖示（消防斧、鐵撬）
- 道具圖示：主人以 Grok 生成（來自文字版 v0.71.0）。`assets/icons/fireaxe.webp`、`assets/icons/crowbar.webp` 取自文字版（RyouShiro0329/zerocase）的 `img/item/fireaxe.webp`、`img/item/crowbar.webp`，64×64，原檔照搬沒有修改（主人 2026-12-10 在對話中說明）。

## 道具圖示、模型（T-037 新武器）
- 道具圖示：主人以 Grok 生成（來自文字版 v0.71.0，跟上面的消防斧、鐵撬同一批）。`assets/icons/` 的 `screwdriver`、`kitchenKnife`、`hammer`、`baton`、`pipe`、`bat`、`nailBat`、`spear`（.webp）取自文字版（RyouShiro0329/zerocase）的 `img/item/` 的 `screwdriver`、`kitchenknife`、`hammer`、`baton`、`pipeclub`、`bat`、`nailbat`、`mopspear`，64×64，原檔照搬沒有修改。
- 同一批（主人以 Grok 生成，文字版 v0.71.0）：`assets/icons/` 的 `slingshot`、`pvcBow`、`compBow`、`crossbow`、`steelShot`、`arrow`、`crossBolt`（.webp）取自文字版 `img/item/` 的 `slingshot`、`pvcbow`、`compbow`、`crossbow`、`shot`、`arrow`、`bolt`，64×64，原檔照搬沒有修改。
- 同一批（主人以 Grok 生成，文字版 v0.71.0）：`assets/icons/` 的 `molotov`、`glassBottle`（.webp）取自文字版 `img/item/` 的 `molotov`、`whiskey`，64×64，原檔照搬沒有修改。
- `assets/icons/` 的 `pan`、`machete`、`woodSpear`、`pipeGun`、`stone`、`tin`（.webp）：自己用程式做的模型拍的（`tools/icons/weapons.cjs`），沒有使用外部素材。
- Godot 版拿在手上的近戰武器、弓弩、鐵管霰彈槍、箭、投擲物的模型：用程式拼方塊與圓管（`godot/tools/pack/bake.cjs` 的 `BLADES`、`RANGED`、`SHAFTS`、`TOSS`），沒有使用外部素材。

## 背景音樂（T-028，2026-12-13 主人指示從文字版搬過來）
- 文字版的按鈕音效（`ui_click.mp3`，主人自製）2026-12-14 主人決定不用，已從倉庫拿掉；介面按鈕改用下面戰術版的 `click.mp3`。
- **戰鬥曲**（`assets/sfx/bgm_boss.mp3`）：Kevin MacLeod〈Hitman〉（https://incompetech.com ，ISRC USUAN1300013），Creative Commons Attribution 4.0（CC BY 4.0，https://creativecommons.org/licenses/by/4.0/ ）。署名："Hitman" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0。改作：取原曲 0～114 秒（一般段）、首尾各 20ms 淡化、轉檔，不變速不變調（文字版 `tools/process-hitman.py` 做的）。檔案是文字版的 `sfx/bgm_hitman_battle.mp3` 原檔照搬（SHA-256 0bd92ae7…0010e9）。作者未參與或替本遊戲背書。
- **探索曲**（`assets/sfx/bgm_explore.mp3`）：文字版的 `sfx/bgm.mp3`（〈Evil〉）原檔照搬（SHA-256 1adb6a64…8b38b3）。**授權待查核**：文字版的授權紀錄（`docs/audio/LICENSES_AND_ORIGINS.md`、`audio-library/CATALOG.md`）寫「待查核」，沒有作者與授權。主人 2026-12-13 指示先搬過來用（跟 RULES 第二節「授權不明的素材不准放進倉庫」衝突，以主人最新指示為準）；查到作者、來源、授權後補在這裡。

## 鎖門聲
- **鎖門聲**（`assets/sfx/door_locked.mp3`）：主人自己合成的音效 `D_GACHA.WAV`，主人擁有（主人 2026-12-15 在對話中提供檔案並說明「那個是我自己合成的」；SHA-256 2d727cf9…3522b9，0.70 秒、22050 Hz 單聲道）。轉成 44.1 kHz 單聲道 MP3，沒有裁切、沒有調音量。文字版的授權紀錄（`docs/audio/LICENSES_AND_ORIGINS.md`）還寫著「尚未確認」，那邊之後可以照這個說明更新。

## 從文字版搬來的音效（主人 2026-12-17 指示）
取自文字版（RyouShiro0329/zerocase）的 `sfx/` 與 `audio-library/files/`，檔名與用途的對照在 `tools/sfx/list.cjs`。修改：裁切、幾段接在一起或疊在一起、轉單聲道、統一音量、轉成 MP3。授權照文字版的紀錄（`docs/audio/LICENSES_AND_ORIGINS.md`、`audio-library/`），2026-12-17 逐一打開下面列出網址的每個原頁（Darkworld 是下載音效包、讀裡面的 License Agreement.pdf）核對過授權與作者，都跟這裡寫的一致；文字版標「待查核」的一律沒有搬。CC BY 3.0：https://creativecommons.org/licenses/by/3.0/ ；CC BY 4.0：https://creativecommons.org/licenses/by/4.0/ 。作者未參與或替本遊戲背書。
- **RangoAnimations**〈window breaking〉，CC0，https://freesound.org/people/RangoAnimations/sounds/613879/。用在：玻璃碎掉。
- **Darkworld Audio**〈Darkworld Survival 音效包〉，Darkworld Audio 自訂授權（音效包裡的 License Agreement.pdf：可用在遊戲、可修改、不用署名；不可單獨販售音效、不可冒稱自己做的），https://darkworldaudio.itch.io/sound-effects-survival-i 。用在：砍在木門上、腳步：磁磚、水泥、腳步：泥土、草地、翻找：行李、屍體、翻找：紙張、翻找：衣物、翻找：瓶罐、翻找：鐵櫃、吃東西、拿起水瓶、拆食物包裝、翻找：撕開紙箱、啃食（咀嚼、撕扯聲放慢）、補血完成、藥罐、鋁箔藥片、堆木柴、點著火、手電筒：開、手電筒：關、鐵鍊、車鎖、咳嗽、遠處的烏鴉。
- **qubodup**〈Kicking/Forcing/Breaking Wooden Door〉，CC0，https://freesound.org/people/qubodup/sounds/160213/。用在：木門被打爛。
- **RoyalRose**〈Echo Bang〉，CC0，https://freesound.org/people/RoyalRose/sounds/560295/。用在：感染者撞門。
- **LukaCafuka**〈踩碎玻璃（757830）〉，CC0，https://freesound.org/people/LukaCafuka/sounds/757830/。用在：踩到碎玻璃。
- **戰術版**〈處理傷口（heal.mp3）〉，見下面「音效、圖示」。用在：包紮。
- **qubodup**〈Swish - bamboo stick weapon swhoshes〉，CC0，https://opengameart.org/content/swish-bamboo-stick-weapon-swhoshes。用在：揮空、閃過。
- **Dylan Kelk/SilverIllusionist**〈Heavy Impact〉，CC BY 4.0，https://freesound.org/people/SilverIllusionist/sounds/470587/。用在：重重摔倒。
- **-GeorgeDiamond-**〈Sword Stab Body Hit〉，CC BY 4.0，https://freesound.org/people/-GeorgeDiamond-/sounds/718259/。用在：軍刀刺中、啃食（放慢後和咀嚼聲疊在一起）。
- **SilverIllusionist**〈Brutal Impalement 2〉，CC BY 4.0，https://freesound.org/people/SilverIllusionist/sounds/685363/。用在：消防斧劈中、啃食（放慢後和咀嚼聲疊在一起）。
- **TotallyPhilip**〈雷明頓 870 拉機（755495）〉，CC0，https://freesound.org/people/TotallyPhilip/sounds/755495/。用在：霰彈槍拉泵。
- **DrinkingWindGames**〈Load Shotgun 1〉，CC BY 4.0，https://freesound.org/people/DrinkingWindGames/sounds/789642/。用在：塞一發霰彈、鐵管霰彈槍裝好。
- **sentryx86**〈霰彈槍折開、合上（52202）〉，CC0，https://freesound.org/people/sentryx86/sounds/52202/。用在：鐵管霰彈槍拆開、裝好。
- **Paveroux**〈Bow drawn〉、**JoeDinesSound**〈arrow_shoot_single_02〉，CC0，https://freesound.org/people/Paveroux/sounds/490556/ 、https://freesound.org/people/JoeDinesSound/sounds/534941/。用在：拉弓、放箭。
- **Erdie**〈bow02.wav〉，CC BY 4.0，https://freesound.org/people/Erdie/sounds/65734/。用在：十字弓發射。
- **hchiurciu**〈rainy day in sao paulo brazil〉，CC0 1.0，https://freesound.org/people/hchiurciu/sounds/147911/。用在：室內聽到的雨聲。
- **nwkstudios**〈city night rain and thunder〉，CC0 1.0，https://freesound.org/people/nwkstudios/sounds/564464/。用在：遠處打雷。

## 主人下載上傳的音效（freesound，2026-12-17）
主人從 freesound 下載後上傳；2026-12-17 逐一打開原頁核對過，都是 CC0。修改：裁切、轉單聲道、統一音量、轉成 MP3。作者未參與或替本遊戲背書。
- **Soundkrampf**〈Window hit without breaking〉，CC0，https://freesound.org/people/Soundkrampf/sounds/376607/。用在：打在玻璃上（還沒破）。
- **kyles**〈door wood kick open rattle creak〉，CC0，https://freesound.org/people/kyles/sounds/452600/。用在：頂住的門裂開。
- **LPA134**〈Big stereo metal hit〉，CC0，https://freesound.org/people/LPA134/sounds/329515/。用在：打在鐵門上。
- **vmgraw**〈Water Out of Faucet Into Sink〉，CC0，https://freesound.org/people/vmgraw/sounds/235618/。用在：水龍頭。
- **SuperPhat**〈Sniper Rifle〉，CC0，https://freesound.org/people/SuperPhat/sounds/514228/。用在：獵槍開槍。
- **Walking.With.Microphones**〈Mauser 98k - bolt-action mechanism sound〉，CC0，https://freesound.org/people/Walking.With.Microphones/sounds/802673/。用在：獵槍拉栓、老獵人拉栓。
- **LilMati**〈Centerfire Rifle Gun Shot 01〉，CC0，https://freesound.org/people/LilMati/sounds/411567/。用在：老獵人開槍。
- **Wakerone**〈Zombie Demon Scream〉，CC0，https://freesound.org/people/Wakerone/sounds/435651/。用在：嘶吼。
- **GryffDavid**〈Bouncing Shell Casings (Various Sizes)〉，CC0，https://freesound.org/people/GryffDavid/sounds/318964/。用在：手槍彈殼落地。
- **Project_Trident**〈Wooden floor body slams〉，CC0，https://freesound.org/people/Project_Trident/sounds/128103/。用在：悶響。
- **unfa**〈Grenade Explosion SFX (medium-sized, meaty, realistic)〉，CC0，https://freesound.org/people/unfa/sounds/609587/。用在：爆炸。

## 音效、圖示
音效與道具圖示取自主人的《零號病例》戰術版（RyouShiro0329/zerocase-tactics），用 `tools/prep-from-tactics.cjs` 轉檔。以下授權說明原文照抄自該倉庫的 `THIRD_PARTY_AUDIO_CREDITS.md`（即時版只用到其中一部分）：

- 2026-12-13（T-028）：主人要圖示背景真透明，黑底的 13 個道具圖示（槍、彈藥、指虎、止痛藥）用 `tools/icons/alpha.py` 把跟外框連著的黑底改成透明，圖案本身沒改。

## 第三方音效授權

### 裝備／武器切換 Foley
- 原始檔：`260743__ryanconway__putting-coat-on-and-off-with-zippers.wav`
- 作者：Ryan Conway（Freesound 使用者 ryanconway）
- Freesound 音效編號：260743
- 授權：Creative Commons Attribution 4.0（CC BY 4.0）
- 本專案使用方式：擷取原始錄音前段約 1.05 秒，尾端加入短淡出，作為玩家成功更換武器或裝備時的共用音效。
- 遊戲內檔案：`assets/audio/ui/equipment-switch.wav`；standalone 由 `js/audio/equipment-switch-sfx.js` 內嵌同一內容。

### v5.8.10 巨噬者與孵化者
使用者提供的原始素材保留於 `assets/audio/enemies/zombies/source/`，下列作者、作品名稱、來源與授權同時適用於修改後的遊戲音效。CC BY 4.0：<https://creativecommons.org/licenses/by/4.0/>；CC0：<https://creativecommons.org/publicdomain/zero/1.0/>。

- “Monster Bite on Armor WAV” by OGsoundFX（Freesound），CC BY 4.0。來源：<https://freesound.org/people/OGsoundFX/sounds/423010/>。原檔 `423010__ogsoundfx__monster-bite-on-armor-wav.wav`。修改：擷取前段低吼，降音高、濾波、加強音量，與重擊混音；用於 `experiment-attack.wav`（巨噬者）。
- “GROSS IMPACT” by magnuswaker（Freesound），CC0。來源：<https://freesound.org/people/magnuswaker/sounds/641040/>。原檔 `641040__magnuswaker__gross-impact.wav`。修改：音量、混音、淡出；完整重擊與低吼合成用於 `experiment-attack.wav`；擷取前0.22秒、濾波與淡出，用於 `incubator-throw.wav` 的2000ms甩出連接聲。
- “Headshot 2” by Dylan Kelk/SilverIllusionist（Freesound），CC BY 4.0。來源：<https://freesound.org/people/SilverIllusionist/sounds/470586/>。原檔 `470586__silverillusionist__headshot-2.wav`。修改：落下維持原速，強化後段肉聲與疊加尾音、淡出；`incubator-fall.wav` 前加90ms無聲下降，共1.94秒。另擷取0.3–0.55秒並濾波、淡入淡出，作為 `incubator-throw.wav` 的1800ms濕拉連接聲。
- “Acid Breath Attack” by Dylan Kelk/SilverIllusionist (Freesound)，CC BY 4.0。來源：<https://freesound.org/people/SilverIllusionist/sounds/674223/>。原檔 `674223__silverillusionist__acid-breath-attack.wav`。修改：取第一段0–2.5秒原速、淡入淡出、音量與上述濕拉／甩出混音，使用使用者已認可合成的前2.5秒PCM，作為 `incubator-throw.wav`。原作者致謝來源：Jazzybay 的 “House Sounds.mp3”、xenognosis 的 “Water hose and Faucet.wav”、Suncord_Audiolab 的 “Hose Waters”、cj_ascoli 的 “hose.WAV”。

施放與落下分別由原AI的不同回合觸發，沒有把合併試聽的落地聲提前放在施放回合。原始作者不表示認可本專案或修改。
