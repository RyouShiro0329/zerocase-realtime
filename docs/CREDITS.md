# 素材與第三方授權

## three.js
three.js 0.160.0，Copyright © 2010-2024 three.js authors，MIT License（https://github.com/mrdoob/three.js/blob/r160/LICENSE）。建置時打包進 `dist/index.html`。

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
