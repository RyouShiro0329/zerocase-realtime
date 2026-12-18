# Godot 實驗場景

搬遷計畫（`docs/proposals/PLAN_godot_migration.md`）開工前的實驗，每個資料夾是一個獨立的小 Godot 4.8 專案。正式專案之後放在 `godot/`，兩邊不共用檔案。

| 資料夾 | 內容 |
|---|---|
| `flashlight/` | 手電筒最小場景（計畫 8.2）：只用引擎內建的燈與材質，自動把手電筒在 13 個位置各轉一圈，檢查正中央照到的點亮不亮 |

雲端執行（要先照設定腳本裝好 Godot）：

```bash
cd godot-lab/flashlight
godot --headless --import
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --path . -- --sweep --step=1 --out=結果.csv
```

最後一行印出 `SWEEP 掃描完成：…，不亮 N 次`，接著每一個不亮的方向印一行 `DARK`。雲端是軟體繪圖，手機的顯示晶片要另外在手機上跑。
