# Godot 實驗場景

搬遷計畫（`docs/proposals/PLAN_godot_migration.md`）開工前的實驗。這個資料夾是一個獨立的小 Godot 4.8 專案，正式專案之後放在 `godot/`，兩邊不共用檔案。

| 場景 | 內容 |
|---|---|
| `menu.tscn` | 選單：選場景；切換下次開啟用相容模式或 Mobile 渲染（寫進 `user://renderer.cfg`，關掉 App 再開才生效） |
| `flashlight/` | 手電筒最小場景（計畫 8.2）：只用引擎內建的燈與材質，在 13 個位置各轉一圈，檢查手電筒正中央照到的點亮不亮；麥琪可切顯示、半透明、隱藏 |
| `lighting/` | 打光實驗（計畫 8.3）：早餐廳大小的房間、月光、手電筒、營火、20 個走動的感染者替身；「疊加檢查」量燈一起開時有沒有偏亮 |

每個畫面右上角都有每秒張數、渲染方式、顯示晶片（`hud.gd`）。

雲端執行（設定腳本已裝好 Godot；Mobile 渲染要先 `apt-get install -y mesa-vulkan-drivers`，但雲端的軟體 Vulkan 結果不可靠，只當能不能跑的檢查）：

```bash
cd godot-lab
godot --headless --import
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . res://flashlight/main.tscn -- --sweep --step=1 --out=結果.csv
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . res://lighting/main.tscn -- --check
```

匯出 APK：`bash godot-lab/build.sh`（套件 `io.github.ryoushiro0329.zerocase.lab`，跟正式版分開；用正式簽章，找不到就停）。

發布：`bash godot-lab/publish.sh`，放到成品倉庫 `RyouShiro0329/zerocase-play`（網站 https://ryoushiro0329.github.io/zerocase-play/ ，首頁在 `site/`）。主人 2026-12-18 決定這個成品倉庫每次發布只留最新一個 commit、可以強制推送到 main；**只限這個成品倉庫，其他倉庫一律不准強制推送**。工具推完會等網站上的版本號更新才算完成。
