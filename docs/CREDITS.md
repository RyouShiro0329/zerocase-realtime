# 素材與第三方授權

## three.js
three.js 0.160.0，Copyright © 2010-2024 three.js authors，MIT License（https://github.com/mrdoob/three.js/blob/r160/LICENSE）。建置時打包進 `dist/index.html`。

## 字型
- **全字庫正楷體**（`assets/fonts/zc-kai.woff2`）：(c)2018 國家發展委員會。來源：CNS11643 中文標準交換碼全字庫（https://www.cns11643.gov.tw/ ），原始檔 TW-Kai-98_1.ttf（來源備份 https://github.com/yuleshow/chinese-fonts ，SHA-256 de8ae6f3…a98df5）。授權：政府資料開放授權條款第 1 版（https://data.gov.tw/license ），原始檔內也有標示。修改：只保留遊戲用到的字，轉為 WOFF2（`tools/font/subset.py`）。
- **Source Serif 4**（`assets/fonts/zc-latin.woff2`）：Copyright 2014 The Source Serif 4 Project Authors，SIL Open Font License 1.1（全文 `assets/fonts/SourceSerif4-OFL.txt`）。檔案沿用文字版：只保留拉丁字元與常用標點、轉為 WOFF2；依 OFL 第 3 條，內部字型名稱改為「ZC Latin」。
- 字型作者未替遊戲背書。

## 開頭畫面
- 案件封面（`assets/ui/cover.webp`）、零號標誌（`assets/ui/zero-mark.webp`）：主人用 AI 生成，主人擁有（主人 2026-12-10 在對話中說明）。取自文字版的 `img/opening-case-cover.png`、`img/opening-zero-mark.png`，縮小並轉為 WebP。

## 人物模型（驗證用）
- **KayKit : Adventurers Character Pack 1.0**（`assets/models/kaykit-rogue.glb`）：作者 Kay Lousberg（www.kaylousberg.com）。來源：https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 的 `addons/kaykit_character_pack_adventures/Characters/gltf/Rogue.glb`。授權：Creative Commons Zero（CC0，https://creativecommons.org/publicdomain/zero/1.0/ ），原始包的 `LICENSE.txt` 有標示。修改：只保留 11 個動作（待機、走、跑、瞄準、裝填、使用物品、出拳、受擊、倒地），拿掉武器與斗篷（3.6 MB → 0.6 MB）。只有網址加 `?body=kay` 時才會載入。
- **Universal Animation Library（Standard）**（`assets/models/quaternius-ual-mannequin.glb`）：作者 Quaternius（https://quaternius.com ）。來源：https://quaternius.itch.io/universal-animation-library 的 `Unreal-Godot/UAL1_Standard.glb`，主人 2026-12-11 下載後提供。授權：CC0 1.0 Universal（壓縮檔內的 `License.txt` 標示；另見 `docs/HANDOFF.md` D-012 關於作者網站新授權的說明）。修改：只保留 11 個動作（站、走、慢跑、蹲、手槍待機／瞄準／裝填、出拳、互動、倒地），假人減面 13,744 → 4,120 個三角形（7.6 MB → 0.75 MB）。只有網址加 `?body=ual` 時才會載入。
- **Universal Base Characters（Standard）**（`assets/models/quaternius-ubc-female.glb`、`quaternius-ubc-male.glb`、`quaternius-ubc-hair-long.glb`）：作者 Quaternius（https://quaternius.com ）。來源：https://quaternius.itch.io/universal-base-characters 的 `Base Characters/Godot - UE/Superhero_Female_FullBody.gltf`、`Superhero_Male_FullBody.gltf` 與 `Hairstyles/Origin at 0/glTF (Godot)/Hair_Long.gltf`，主人 2026-12-11 下載後提供。授權：CC0 1.0 Universal（壓縮檔內的 `License_Standard.txt` 標示；另見 `docs/HANDOFF.md` D-012）。修改：拿掉眼睛、眉毛模型與法線、粗糙度貼圖，膚色貼圖 2048 → 512 並轉 JPEG，人物減面約 15,000 → 3,800 個三角形、長髮減半，轉成 GLB（合計約 0.43 MB）。衣服、褲子、鞋子是遊戲裡用著色器上色，不在模型檔裡。只有網址加 `?body=ubc` 時才會載入。
- 程式自製人形（`?body=proc`）沒有用任何外部素材，形狀由 `src/body.js` 用程式產生。

## 音效、圖示
音效與道具圖示取自主人的《零號病例》戰術版（RyouShiro0329/zerocase-tactics），用 `tools/prep-from-tactics.cjs` 轉檔。以下授權說明原文照抄自該倉庫的 `THIRD_PARTY_AUDIO_CREDITS.md`（即時版只用到其中一部分）：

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
