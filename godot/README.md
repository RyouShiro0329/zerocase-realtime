# 零號病例 Godot 版

正式專案（Godot 4.8、GDScript、相容模式）。範圍、順序、完成標準：`docs/proposals/PLAN_godot_migration.md` 5.0。

| 位置 | 內容 |
|---|---|
| `boot/` | 開機、遊戲內更新。屬於「殼」，改了主人要重新安裝 APK。字型、封面自己帶一份（內容包還沒掛上去）；改了那一頁的字要跑 `tools/boot_font.py` |
| `game/game.gd` | 遊戲主場景：每張畫面的流程、互動、換樓層 |
| `game/level.gd` | 一層樓：模型、門窗、碰撞、視線（規則照舊版 `main.js`、`world.js`） |
| `game/fog.gd`、`view.gd`、`lens.gd`、`doll.gd`、`mats.gd` | 迷霧；子視窗、鏡頭、燈、後製；主角與隊友用螢幕原本的解析度畫；背包裡的立體人物；共用材質 |
| `game/player.gd`、`vitals.gd`、`arms.gd` | 麥琪的移動與體力；生命、流血、感染、重傷、用藥、被抱住、死亡；手上的武器（瞄準、開槍、裝填、近戰、投擲） |
| `game/foe.gd`、`battle.gd` | 感染者（看、聽、追、咬、撲抱、嘶吼、撞門）；打鬥結算：誰打中誰、扣多少、門窗破了沒、聲音傳多遠都集中在 `battle.gd`；連線時會不一樣的地方都是它的小函式，由 `host.gd`、`guest.gd` 覆寫 |
| `game/blaze.gd` | 燃燒瓶燒出來的火：在哪裡、怎麼蔓延、長什麼樣子；燒到誰由 `battle.gd` 算 |
| `game/fx.gd` | 彈道、火光、血跡、血條、瞄準線、感知箭頭 |
| `game/rig.gd`、`hero.gd` | 人物的骨架與播動作、感染者的動作；麥琪和隊友用自己的骨架，每種武器怎麼拿、手怎麼握、換彈與做事的手都在 `hero.gd`（動作的來源見 `tools/motion/README.md`） |
| `game/needs.gd`、`jam.gd` | 時鐘、天色、疲勞、口渴、飢餓、睡覺；卡彈與過熱的機率。數值在 `pack/life.res`（轉檔時讀舊版 `src/fatigue.js`、`food.js`、`rest.js`、`jam.js`，不另外抄） |
| `game/chore.gd`、`camp.gd` | 要停下來做幾秒的事（吃喝、用藥、裝水、生火、煮食、保養、改裝）；營火的模型與火光 |
| `game/items.gd`、`bag.gd` | 道具資料表（轉檔時讀舊版 `src/gear.js`，不另外抄）；背包與裝備的規則，不碰畫面 |
| `game/loot.gd`、`drop.gd` | 搜索、撿、丟、互換的結算；地上的東西。樓層狀態只透過 `level.gd` 的 `mark_spot`、`ground_add`、`ground_remove` 改；要不要給由 `Battle.claim` 決定（連線時問房主） |
| `game/net.gd`、`wire.gd` | 連線的傳輸層：開房、加入、保證送達、Firebase 轉送與 WebRTC 直連互換、斷線重連；HTTP 與即時推送。不懂遊戲規則 |
| `game/crew.gd`、`host.gd`、`guest.gd` | 一起玩的規則：兩邊共用的（隊友名單、倒下、急救、觀戰）；房主（結算、感染者挑人、把世界的變動送出去）；隊友（動作送給房主，照房主說的改）。訊息種類都在這兩個檔的 `handle` |
| `game/mate.gd`、`room_ui.gd` | 隊友在這支手機上的樣子；房間頁（房號、名單、數字鍵盤） |
| `game/avatar.gd`、`lie.gd` | 頭像：選圖片、縮小、檢查別人傳來的；躺在床、沙發、地板上的位置與動作，每一款睡得下幾個人 |
| `game/stats.gd`、`build.gd` | 角色的名字、五項屬性、經驗與等級，所有「快幾成、強幾成」都問 `Stats`；建立倖存者的點數與開局物品。數值在 `pack/grow.res`（轉檔時讀舊版 `src/stats.js`、`xp.js`、`build.js`、`charui.js`） |
| `game/create_ui.gd`、`char_ui.gd` | 建立倖存者（主頁點「倖存者」）；角色頁（上方列「角色」，加點） |
| `game/save.gd` | 存檔：躺下那一刻存一份；加新欄位時讀的地方要給預設值。單人和開房間共用一份，`team` 放隊友的角色（用裝置編號認人） |
| `game/bag_ui.gd`、`pick_ui.gd`、`equip_ui.gd`、`bag_grid.gd` | 背包頁、撿東西頁、裝備頁、共用的格子 |
| `game/ui.gd`、`plate.gd` | 共同樣式：顏色、字型、整頁的骨架（`Ui.page`）、量表、頭像；按鈕與面板的底（漸層、內陰影、細框）。樣子照 `docs/DESIGN.md` 與舊版 `tpl.html`，新的頁面一律用這裡的，不要自己配色 |
| `game/top_bar.gd`、`status_drop.gd` | 上方列（地點、天空時鐘、天氣、分類按鈕）；「狀態」下拉 |
| `game/menu.gd`、`set_ui.gd`、`opts.gd` | 封面、主頁、存檔頁；設定頁（主頁和遊戲中共用）；設定值 `user://settings.json` |
| `game/status_card.gd`、`sleep_ui.gd` | 身體狀況的量表（背包、角色頁、狀態下拉共用）；眼皮與睡覺的黑畫面 |
| `game/pad.gd`、`game_ui.gd`、`asker.gd`、`sfx.gd` | 雙搖桿與圓按鈕；遊戲中的介面；清單與卡片；音效 |
| `shaders/` | 打光、牆的剖切與半透明、細像素後製。相容模式的顏色規則寫在 `common.gdshaderinc` 開頭 |
| `tools/pack/` | 素材轉檔：在瀏覽器裡跑舊版的 `src/world.js`，把蓋好的樓層、道具表讀成 Godot 檔，放在 `pack/`（不進倉庫） |
| `tools/pack/maggie/` | 麥琪的模型、貼圖、動作的正本（出處見 `docs/CREDITS.md`；動作由 `tools/motion/` 產生） |

**地圖、家具、碰撞只有一份**：改 `tools/hotel/spec.cjs` → `data/floors.json`，Godot 版重新轉檔就跟上，不在這裡另外擺。

## 執行、檢查

```bash
node godot/tools/pack/bake.cjs               # 素材轉檔，沒變就跳過（先在根目錄 npm ci）
godot --headless --path godot --import
xvfb-run -a -s "-screen 0 1600x740x24" godot --rendering-driver opengl3 --resolution 1600x740 --path godot res://game/game.tscn -- --at=hotel_2f,14,13.5,0 --open --shot=圖.png
bash godot/tests/run_all.sh                  # 整套，約 2 分鐘；推上 GitHub 也會自動跑
godot --headless --fixed-fps 30 --path godot -s tests/walk.gd -- --seed=5   # 換一組亂數，從 312 一路打到 1 樓西側門
bash godot/tests/coop_all.sh                 # 連線一起玩：2～4 個程序連本機假資料庫真的玩一遍，約 3 分鐘，不要跟別的測試同時跑
bash godot/tests/coop.sh look 4 /tmp/看圖    # 四個人的截圖
bash godot/tests/visual.sh --update          # 畫面是故意改的，看過新圖再更新基準圖
```

測試執行中不要同時跑 `build.sh`。

## 建置、發布

先 commit，再 `bash godot/build.sh`，再 `bash godot/publish.sh`（放到 `RyouShiro0329/zerocase-play` 的 `app/`；這個成品倉庫只留最新一個 commit，主人准許強制推送，**其他倉庫一律不准**）。簽章與內容包私鑰在 `/opt/zc-keys/`，找不到就從主人的雲端硬碟取回，不准另外產生。

- 改場景、腳本、模型：手機按「更新」就拿得到。
- 改 `boot/`、`project.godot`、`export_presets.cfg`、`icon/`、直連外掛（`tools/fetch_addons.sh`）或換引擎：先告訴主人這次要重裝 APK，再跑 `bash godot/tools/shell.sh bump`。
- 連線的兩支手機內容包版本要一樣，不一樣會請人更新；改連線訊息的格式不用顧舊版。
- 不能用自動載入（autoload）：它比內容包先載入，更新換不掉。共用的東西用 `class_name`。
