# Godot 實驗場景

搬遷計畫（`docs/proposals/PLAN_godot_migration.md`）開工前的實驗。這個資料夾是一個獨立的小 Godot 4.8 專案，正式專案之後放在 `godot/`，兩邊不共用檔案。

| 場景 | 內容 |
|---|---|
| `menu.tscn` | 選單：選場景；切換下次開啟用相容模式或 Mobile 渲染（寫進 `user://renderer.cfg`，關掉 App 再開才生效） |
| `flashlight/` | 手電筒最小場景（計畫 8.2）：只用引擎內建的燈與材質，在 13 個位置各轉一圈，檢查手電筒正中央照到的點亮不亮；麥琪可切顯示、半透明、隱藏 |
| `lighting/` | 打光實驗（計畫 8.3）：早餐廳大小的房間、月光、手電筒、營火、20 個走動的感染者替身；「疊加檢查」量燈一起開時有沒有偏亮 |

除了開機畫面，每個畫面右上角都有每秒張數、渲染方式、顯示晶片（`hud.gd`）。

雲端執行（設定腳本已裝好 Godot；Mobile 渲染要先 `apt-get install -y mesa-vulkan-drivers`，但雲端的軟體 Vulkan 結果不可靠，只當能不能跑的檢查）：

```bash
cd godot-lab
godot --headless --import
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . res://flashlight/main.tscn -- --sweep --step=1 --out=結果.csv
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . res://lighting/main.tscn -- --check
```

## 開機與遊戲內更新（做法取自往日餘暉）

主場景是 `boot/boot.tscn`：先檢查更新，有新版就問，按「更新」才下載，下載完直接掛上去進選單，不用重新啟動、不用重裝 APK。規則在 `boot/pack_store.gd`，網路與畫面在 `boot/boot.gd`。

- 改場景、腳本、模型：手機按「更新」就拿得到。
- 改 `boot/`、`project.godot`、`export_presets.cfg` 或換引擎版本：這些在掛內容包之前就生效，主人要重新安裝 APK。`tools/shell.sh check` 會擋下忘記處理的情況；先告訴主人，再跑 `bash godot-lab/tools/shell.sh bump`。
- 不能用自動載入（autoload）：它比內容包先載入，更新換不掉。共用的東西用 `class_name` 加 `ensure()`（見 `hud.gd`）。
- 清單用 `/opt/zc-keys/zerocase-pack.key` 簽章，備份在主人雲端硬碟的 `zerocase-pack-signing-key.tar.gz`。找不到就停，不准另外產生。

## 檢查

`bash godot-lab/tests/run_all.sh`，約 1 分鐘；`godot-lab/` 有改、推上 GitHub 也會自動跑（`.github/workflows/godot.yml`，不需要任何簽章）。畫面比對只提醒不算失敗；畫面是故意改的，看過新圖後跑 `bash godot-lab/tests/visual.sh --update`。測試執行中不要同時跑 `build.sh`。

## 建置與發布

先 commit，再 `bash godot-lab/build.sh`（APK＋內容包＋簽章清單，套件 `io.github.ryoushiro0329.zerocase.lab`，跟正式版分開），再 `bash godot-lab/publish.sh`。

發布放到成品倉庫 `RyouShiro0329/zerocase-play`（網站 https://ryoushiro0329.github.io/zerocase-play/ ，首頁在 `site/`）。主人 2026-12-18 決定這個成品倉庫每次發布只留最新一個 commit、可以強制推送到 main；**只限這個成品倉庫，其他倉庫一律不准強制推送**。工具推完會等網站更新，再把網站上的清單與內容包抓下來，照手機的做法核對一次才算完成。
