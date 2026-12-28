# 模組對照表

只寫「函式在哪個檔案」，不寫行號（要看行號用 `grep -n`）。第三欄列出的名稱，`tests/unit/module-map.test.cjs` 會檢查真的是那個檔案的頂層宣告。搬移、改名、刪除列出的函式時，同一個 PR 改表。

| 檔案 | 用途 | 主要函式、資料 |
|---|---|---|
| `src/main.js` | 主程式：渲染（three.js、迷霧、雨、切開牆面）、玩家移動與碰撞、雙搖桿與鍵盤滑鼠、開槍與近戰、背包使用、搜刮與地上物品、樓層切換、介面 | `update`、`frame`、`moveUnit`、`collide`、`vision`、`fire`、`shoot`、`damage`、`punch`、`reload`、`equip`、`useItem`、`swapHand`、`meleeAim`、`unequip`、`enterFull`、`toMenu`、`hurt`、`enterFloor`、`floorState`、`startGame`、`card`、`log`、`makeNoise`、`astar`、`mouseDown`、`mouseUp`、`mouseAim`、`aimLine`、`aimMarks`、`spread`、`aimSlope`、`aimLo`、`retarget`、`aimOff`、`tracer`、`pcMode`、`touchMode`、`spotDone`、`grantSpot`、`giAdd`、`giRm`、`dropRaw`、`dropItem`、`takeGround`、`finishSrch`、`srchUpdate`、`hostLoot`、`clientLoot`、`lootSync`、`applyLootSync`、`dropAllOnDeath`、`applyAttrs`、`setJam`、`fixJam`、`fixDone`、`ffOn`、`restPlace`、`choice`、`restMenu`、`startRest`、`wakeUp`、`campSet`、`campBuild`、`campFeed`、`hostCamp`、`campTick`、`tileLit`、`chased`、`actMenu`、`actLabel`、`doAct`、`serviceGun`、`setGunSt`、`forgetGun`、`modJob`、`modDone`、`hipK`、`hear`、`senseDraw`、`litAt`、`startRev`、`revUpdate`、`hostRevive`、`revDone`、`revivedBy`、`dieOut`、`teamWipe`、`xpGive`、`xpGot`、`xpHud`、`startPick`、`nearGi`、`statusDD`、`skyLight`、`tiredMsg`、`saveGame`、`loadWorld`、`packChar`、`loadChar`、`packFloor`、`restoreFloor`、`restoreEnemies`、`teamChar`、`claimFor`、`askSave`、`dream`、`drawDream`、`hearAsleep`、`eat`、`starve`、`downed`、`needMsg`、`sinkNear`、`sinkDrink`、`sinkFill` |
| `src/world.js` | 地圖：格子規則、薄牆形狀、門、視線、建築與家具模型、地面分塊烘焙、光源、樓層快取 | `setFloor`、`cacheOf`、`levelOf`、`buildings`、`buildShapes`、`wallShape`、`opaqueP`、`opaqueAt`、`solidAt`、`los`、`applyDoors`、`animateDoors`、`buildBuilding`、`buildObjects`、`indoorObj`、`spotFor`、`bakeChunk`、`paintChunk`、`computeLit`、`M`、`furn`、`buildWindows`、`glassOn`、`paneBroken`、`doorWreck`、`doorKind`、`doorLook`、`settle`、`flush`、`measure`、`bakeSolids`、`RECT`、`FRN` |
| `src/enemies.js` | 11 種感染者與人類敵人：察覺、追擊、近戰、槍械、投擲、火焰與腐殖地面、撞門破門、技能（每種 3 招）、模型與血條 | `spawnEnemy`、`updateEnemies`、`renderEnemies`、`think`、`tick`、`hearNoise`、`provoke`、`breakDoor`、`breakPane`、`hitThing`、`doorTough`、`toughHit`、`FORCED`、`trySkill`、`runSkill`、`endSkill`、`landFire`、`landGoo`、`addFire`、`addTrap`、`nadeAdd`、`updateHazards`、`updateHazardsOnly`、`dropEnemy`、`skillDef`、`EDEF` |
| `src/gear.js` | 道具與武器數值、背包格子與介面、音效播放（距離衰減、左右聲道、合成音） | `WPN`、`RANGED`、`MELEE`、`THROW`、`BLAZE`（這兩個只有 Godot 版用）、`INV`、`ITEMS`、`add`、`take`、`count`、`layout`、`renderEquip`、`openMod`、`SLOTS`、`renderBag`、`renderDetail`、`openBag`、`closeBag`、`play`、`groan`、`initAudio`、`ICLS`、`clsLine`、`setRows`、`meleeTargets`、`condHtml`、`SLOT`、`PART`、`fits`、`modsOf`、`partIn`、`renderMod`、`modLine` |
| `src/stats.js` | 五項屬性的底層：目前角色的屬性、武器與道具類別名稱、屬性換算成倍率（換彈、拉栓、近戰、瞄準、後座力、生命、背包排數、搜索、醫療、掙脫、力量需求） | `CHAR`、`ATTRS`、`ATTR_NAME`、`WCLS`、`ICLS_NAME`、`pt`、`up`、`quick`、`short`、`lack`、`weak`、`meleeDmg`、`meleeCd`、`meleePush`、`reloadT`、`swapGunT`、`cycleT`、`aimT`、`REC`、`recoilCtl`、`recoil`、`maxHp`、`bagRows`、`searchT`、`medT`、`medAmt`、`escape` |
| `src/sense.js` | 感知（T-021）：前方視野的角度與距離、紅色箭頭的條件與感知範圍（暗處、不動打折）、隔牆聲音聽得到的距離與灰色箭頭的方向偏差（畫面在 main.js 的 `senseDraw`） | `VIEW`、`SENSE`、`inCone`、`arrowRange`、`arrowOn`、`hearRange`、`arcHalf`、`cueAngle`、`hearOn`、`STEP`、`stepRange` |
| `src/glint.js` | 搜索點的亮光：四角光的圖、多久閃一次、每個搜索點的亮光放在哪裡、順便擺出來的小模型 | `AUTO`、`POINT`、`makeGlint`、`glintTick` |
| `src/doormark.js` | 門的標示與半透明的牆：靠鏡頭那面牆被切掉時，看過的門補上門檻亮線，看過的牆和門用原本的模型半透明疊回來 | `inCut`、`sides`、`wantMark`、`doorMarks`、`markOf`、`GHOST`、`ghostScene`、`ghostSync` |
| `src/rescue.js` | 連線瀕死與救援（T-022）：救人的秒數（智力）、救起來的血量、能不能開始救、途中中斷、救起來清掉的狀態、全隊瀕死（畫面與互動在 main.js，連線訊息在 mp.js） | `REV`、`reviveT`、`reviveHp`、`canStart`、`broken`、`revive`、`wiped` |
| `src/pickui.js` | 拾取清單（T-029）：左邊身邊 1.5 公尺內地上的東西、右邊背包；點一下撿、拖到背包裡的某一樣上互換、背包的東西拖到右邊丟掉（撿、丟、互換的實際動作在 main.js 的 `bindPick`） | `PICK_R`、`bindPick`、`pickOpen`、`openPick`、`closePick`、`pickTick`、`renderPick`、`onDown`、`onMove`、`onUp`、`endDrag` |
| `src/xp.js` | 經驗與升級（T-023）：升級門檻、敵人四級與其他來源的經驗量、連線同一層平分、加點花費、目前角色的經驗與點數（給經驗在 main.js 的 `xpGive`，連線訊息在 mp.js） | `TIER`、`TIER_NAME`、`ENEMY_TIER`、`SRC`、`SRC_NAME`、`killXp`、`amount`、`share`、`need`、`levelOf`、`cost`、`XP`、`level`、`points`、`gain`、`raise` |
| `src/fatigue.js` | 時間與疲勞（T-024）：時間流速與時鐘換算、天色（日光、偏橘）、疲勞累積（時間＋活動）、分段懲罰的倍率與提示文字（接線在 main.js：`skyLight`、`tiredMsg`） | `TIME`、`NOW`、`advance`、`clockOf`、`hhmm`、`setHour`、`daylight`、`warm`、`FAT`、`TIERS`、`TIRED`、`tierIx`、`tier`、`rate`、`tire`、`swing`、`TIER_MSG`、`EXTRA`、`NEED` |
| `src/rest.js` | 休息、短暫失神、營火（T-024 第二個 PR）：小睡與深睡的恢復量、開始與醒來的條件、醒來之後的遲鈍與痠痛、失神的時間點、營火的燃燒時間與火光範圍（接線在 main.js：`restMenu`、`startRest`、`wakeUp`、`ffOn`、`campTick`） | `REST`、`placeK`、`recover`、`begin`、`restTick`、`blocked`、`aware`、`napWake`、`bangWake`、`isBang`、`AFTER`、`wake`、`afterTick`、`FAINT`、`faintTick`、`EYE`、`eyeRx`、`eyeRy`、`droopCurve`、`wakeCurve`、`CAMP`、`burning`、`hoursLeft`、`addFuel`、`lureR`、`nearFire`、`DREAM`、`dreamLine`、`rainLine`、`CLOSE`、`closeCurve` |
| `src/food.js` | 飢餓與口渴（T-031）：消耗速度（時間＋活動、睡著減半）、分段與懲罰倍率（寫進 fatigue.js 的 `NEED`）、見底扣生命、食物與水的數值、洗手台、跨段提示（接線在 main.js：`eat`、`starve`、`downed`、`sinkNear`、`sinkDrink`、`sinkFill`） | `NEEDS`、`HT`、`THIRST`、`HUNGER`、`EMPTY`、`thiIx`、`hunIx`、`thiName`、`hunName`、`meleeK`、`apply`、`rateOf`、`tick`、`swing`、`gain`、`reset`、`THI_MSG`、`HUN_MSG`、`HP_MSG`、`FOOD`、`SINK`、`sumLine`、`wasted` |
| `src/save.js` | 存檔與讀檔（T-024 第三個 PR）：存檔放在裝置上（讀、寫、刪、檢查完整）、裝置編號（連線認出上次的隊友）、背包打包與讀回、看過的地方壓縮、隊伍合併（沒來的隊友凍結）與認領、主頁「繼續」那一行字（收集與放回遊戲在 main.js：`saveGame`、`loadWorld`） | `KEY`、`VER`、`devId`、`validChar`、`valid`、`read`、`has`、`write`、`remove`、`packInv`、`unpackInv`、`rle`、`unrle`、`mergeTeam`、`claim`、`summary` |
| `src/charui.js` | 角色頁（T-023）：上方列的「角色」鈕打開，看等級、經驗、五項屬性，用點數加屬性 | `ATTR_TIP`、`bindChar`、`charOpen`、`renderChar`、`openChar`、`closeChar` |
| `src/topbar.js` | 上方列（T-028，照文字版）：左邊地點、中間天空時鐘與天氣、右邊分類按鈕；「狀態 ▾」下拉、設定面板 | `CLOCK`、`periodOf`、`timeTxt`、`skyClockMarkup`、`weatherOf`、`weatherMarkup`、`bindTop`、`ddOpen`、`openDD`、`closeDD`、`setOpen`、`openSet`、`closeSet`、`renderTop` |
| `src/equipui.js` | 裝備頁（T-028，照文字版）：左邊槍、近戰兩格（點一格換手上的武器），右邊這把槍的改裝欄位，跟背包互相切換 | `bindEquip`、`equipOpen`、`openEquip`、`closeEquip`、`renderEquipPage` |
| `src/music.js` | 背景音樂（T-028）：平常循環探索曲，Boss 在追你時換戰鬥曲，淡入淡出 | `MUSIC`、`musicStart`、`setMusic`、`musicTick`、`musicState` |
| `src/jam.js` | 槍械狀態與卡彈（T-020）：卡彈機率（狀態、大彈匣、過熱）、故障種類（小故障、大故障）、每發磨損與熱度、檢查／排除／保養的時間（智力）、撿到的槍的狀態 | `JAM`、`MALF`、`kinds`、`condP`、`magP`、`heatP`、`majorShare`、`chance`、`roll`、`wearOf`、`heatOf`、`inspectT`、`clearT`、`knowsAtOnce`、`serviceT`、`serviceLoss`、`condWord`、`condColor`、`found` |
| `src/body.js` | 人物模型：讀 Blender（MakeHuman）產生的模型（`assets/models/mh-*.json`）、換衣服的色、疊上配件與感染者的外觀，綁在動作庫的骨架上播放動作（含倒地）；程式產生的槍、雙手抓槍（反向運動）、感染者的姿態。備用：`?body=proc` 程式產生的身體、`?body=box` 方塊人 | `BODY`、`attachBody`、`updateBody`、`builder`、`addExtras`、`MIX_BONES`、`buildOnSkeleton`、`GUNS`、`gunGeo`、`HOLD`、`makeHold`、`loadMesh`、`variantGeo`、`loadAnims`、`showBoxes`、`rotWorld`、`armIK`、`play` |
| `src/mp.js` | 多人同步：大廳、隊友角色、房主送畫面（每秒 15 次）、隊友送狀態、事件轉送、搜刮物品訊息、進度條 | `menu`、`lobby`、`hostRoom`、`joinRoom`、`startHost`、`startClient`、`tick`、`snapshot`、`applySnap`、`myState`、`onMsg`、`hostEv`、`clientEv`、`asP`、`pickTgt`、`remote`、`renderRemotes`、`progBar`、`clientUpdate`、`hostOut`、`myShot`、`hostFloor` |
| `src/net.js` | 連線傳輸：Firebase 開房（與文字版相同的房間格式）、WebRTC 直連、Firebase 轉送、BroadcastChannel 測試後端；載入 Firebase（開房與帳號共用） | `openNet`、`fbCore`、`fbBackend`、`bcBackend` |
| `src/acct.js` | 帳號（T-033，照文字版）：幽靈帳號與綁定 Google、雲端存檔 `rtsaves/<編號>` 的上傳與比對、兩邊不一樣時怎麼做、Firebase 登入後端（測試與試玩用 `window.__ACCTFAKE` 假後端） | `ACCT`、`SYNCK`、`local`、`fp`、`hasProgress`、`decide`、`apply`、`summary`、`realBackend`、`init`、`pull`、`push`、`tick`、`login`、`logout`、`choose`、`syncNow` |
| `src/acctui.js` | 帳號的畫面（T-033）：開頭第一頁那一小塊、第二頁「設定 → 帳號」頁、設定裡的「帳號」鈕（遊戲中不出現） | `bindAcct`、`renderAcct`、`openAcctPage`、`renderGate`、`renderPage` |
| `src/gamedata.json` | 道具與敵人資料（從戰術版抽出） | — |
| `tpl.html` | 網頁外殼：HUD、按鈕、背包、卡片、大廳的 HTML 與 CSS | — |
| `data/floors.json` | 地圖：街區（從戰術版抽出）＋旅館六層（由 `tools/hotel/gen.cjs` 產生） | — |
| `tools/hotel/plan.cjs` | 旅館平面圖：每層房間的矩形、名稱、第一次造訪路線；門、窗、敵人、編號只給畫圖用 | — |
| `tools/hotel/spec.cjs` | 旅館細節：門（鎖、描述）、窗、開口、家具、敵人、搜索文字 | — |
| `tools/hotel/gen.cjs` | 把 plan＋spec 產生成 floors.json 的旅館樓層 | — |
| `godot/` | Godot 版（搬遷中）：檔案說明在 `godot/README.md` | — |
| `tools/hotel/render-plan.cjs` | 畫平面圖 PNG（給主人看格局） | — |
| `src/build.js` | 建立倖存者（第二頁）：角色資料（名字、屬性配點、開局帶的物品，存在裝置上）、配點與物品點數規則、建立倖存者頁的畫面 | `normalize` `used` `bump` `LOADOUT` `LOADOUT_MELEE` `loadUsed` `bumpItem` `loadout` `apply` `charName` `reload` `bindCreate` `openCreate` |
| `src/avatar.js` | 頭像（第二頁，T-015）：選圖片、切成正方形縮小、存在裝置上；自己的與連線時其他人的頭像（主頁與遊戲左上角的接線在 main.js 的 `avDraw`、`faceSync`，連線訊息在 mp.js 的 `onAv`、`avHello`） | `AV`、`avOk`、`setMine`、`setPeer`、`avHtml`、`fromFile` |
| `src/version.json` | 版本號的唯一來源（`v`、`b`、`t`），建置時由 `tools/build.cjs` 寫進網頁 | — |
| `tools/release.cjs` | 升版：`node tools/release.cjs patch\|minor\|major` 改 `src/version.json` | — |
| `tools/font/subset.py` | 產生楷體子集 `assets/fonts/zc-kai.woff2`（遊戲用到的字） | — |
| `tools/blender/gen.py` | 用 Blender＋MPFB（MakeHuman）產生人物模型的 JSON（8 種人物的設定在 `CFG`）；安裝步驟在同資料夾的 README.md | — |
| `tools/blender/maggie/gen.py` | 照主人的三視圖產生麥琪的模型與兩張貼圖（同資料夾的 `lib.py`、`heads.py`、`drape.py`、`ref.webp`）；說明在 `tools/blender/README.md` | — |
| `tools/motion/make.py` | 把真人動作整理成 Godot 版麥琪和隊友的動作（同資料夾的 `motion.py`、`bvh.py`、`ual.py`；`fingers.py` 加手指骨頭）；說明在 `tools/motion/README.md` | — |
| `tools/blender/hotel.py` | 產生旅館的家具、門窗、樓梯（`data/furn.json`，單位公尺、頂點色已含陰影）；可以只重做指定的幾個零件 | — |
| `tools/build.cjs` | 建置 `dist/` | — |
| `src/sounds.json` | 從文字版搬來的音效：代號 → 檔案（好幾個版本隨機播）。由 `tools/sfx/make.cjs` 產生，不手改 | — |
| `tools/sfx/list.cjs` | 音效清單的正本：名稱、用在哪裡、來源與授權、取哪一段；還沒用的候選也在這裡 | — |
| `tools/sfx/make.cjs` | 照清單把文字版的音效轉成 `assets/sfx/`、統一音量 | — |
| `tools/sfx/catalog.cjs` | 產生音效錄網頁（主人試聽、挑要換的；放在主人專屬的 Claude 頁面，不進倉庫） | — |
| `tools/trial/build.cjs` | 產生試玩版（RULES 第一節第 4 條）：建置到別的資料夾、把動作庫嵌進網頁、加上跟著畫面轉的試玩工具；遊戲檔案有還沒 commit 的修改時不做 | — |
| `tools/trial/same.cjs` | 試玩版對得上 commit（RULES 第六節第 1 步）：遊戲檔案有沒有還沒 commit 的修改、從主人看過的那個 commit 到現在遊戲檔案差在哪（版本號不算） | — |
| `tools/trial/time.cjs` | 試玩工具設定範例：時間與疲勞（跳時間、加疲勞、去街區） | — |
| `tools/trial/rest.cjs` | 試玩工具設定：休息、短暫失神、營火（調疲勞、跳時間、給木柴和打火機、放一隻感染者、去街區） | — |
| `tools/trial/hotel.cjs` | 試玩工具設定：旅館 3 樓重做、打破門窗（給武器、移到各個地點、放一隻感染者） | — |
| `tools/trial/hotel2.cjs` | 試玩工具設定：旅館 2 樓重做、打不破的門（移到各個房間、給武器、放一隻感染者） | — |
| `tools/trial/maggie.cjs` | 試玩工具設定：看麥琪的模型（中午／晚上、去街區、鏡頭拉近） | — |
| `tools/trial/melee.cjs` | 試玩工具設定：近戰傷害（T-037） | — |
| `tools/icons/weapons.cjs` | 用自己的模型拍武器圖示（平底鍋、開山刀、木矛、鐵管霰彈槍） | — |
