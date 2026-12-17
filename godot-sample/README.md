# 零號病例 Godot 樣品（評估用，尚未定案）

用來評估要不要從網頁版搬到 Godot，和即時版的程式（`src/` 等）互不相干；只放在樣品分支，不合併進 main。

- Godot 4.8 穩定版、GDScript，三個平臺都用相容模式（Compatibility，`gl_compatibility`）渲染。
- 匯出：`bash tools/build.sh [輸出資料夾]`，一次產生網頁版、Android APK、Windows 執行檔；成品在倉庫外，不進倉庫。
- 發布：`bash tools/publish.sh`，成品放到另一個倉庫 `RyouShiro0329/zerocase-godot-sample`（只放成品）：網頁版 https://ryoushiro0329.github.io/zerocase-godot-sample/ ，APK 與 Windows 版（zip）放在同一個網站的根目錄，連結固定；單檔超過 80 MB 會停下來。
- 網頁版用單執行緒匯出（GitHub Pages 不能自訂標頭）。存檔在瀏覽器 IndexedDB 的 `/userfs` 底下、以專案名稱分資料夾；即時版用的是 localStorage 的 `zc-rt-*`，兩邊不相干。
- Android 套件名稱 `com.ryoushiro.zerocase.godotsample`；版本代碼＝分支的 commit 數，每一版都比前一版大。

## 雲端環境怎麼裝（每個新的工作階段要重裝，約 2～3 分鐘）
1. Godot 編輯器與匯出範本：`https://github.com/godotengine/godot-builds/releases/download/4.8-stable/` 的 `Godot_v4.8-stable_linux.x86_64.zip`、`Godot_v4.8-stable_export_templates.tpz`；範本解到 `~/.local/share/godot/export_templates/4.8.stable/`。
2. Android：`dl.google.com` 的 commandline-tools，用 `sdkmanager` 裝 `platform-tools`、`build-tools;36.1.0`、`platforms;android-36`；JDK 用機器內建的 OpenJDK 21。
3. `~/.config/godot/editor_settings-4.8.tres` 寫入 `export/android/java_sdk_path` 與 `export/android/android_sdk_path`。

## 簽章（不進倉庫）
APK 每一版都要用同一把簽章，手機才能直接覆蓋安裝、保留存檔。簽章檔不在倉庫裡；找不到時 `tools/build.sh` 會停下來，**不准另外產生新的**（換了簽章，主人就得先解除安裝，存檔會消失）。保存位置：主人的 Google 雲端硬碟，檔名 `zerocase-godot-sample-keystore.tar.gz`（裡面是簽章檔和記 alias、密碼的文字檔）。新的工作階段用 Google Drive 連接器搜尋這個檔名、下載，解到 `/opt/zc-keys/`（或用 `ZC_KEYSTORE` 指定路徑）。憑證 SHA-256 開頭 `364dcd67`，匯出後用 `apksigner verify --print-certs` 核對。

## WebRTC 外掛（webrtc-native）
- 網頁版用瀏覽器內建的 WebRTC；APK、Windows、Linux 要 Godot 官方的 `webrtc-native` 外掛（固定 1.2.2-stable）。二進位檔不進倉庫，`tools/fetch_addons.sh` 下載並核對雜湊，`tools/build.sh` 會自動呼叫。
- 檢查：`rtc_check.gd` 在同一臺機器裡建兩個連線端互連、來回送一次訊息，結果顯示在畫面上；雲端 Linux 用 `timeout 60 godot --headless -- --check` 跑（結果印在 `CHECK` 那一行；結束時程序不會自己退出，靠 timeout）。
- 授權：外掛本身 MIT，內含 libdatachannel（MPL-2.0）、mbedTLS、libjuice、usrsctp、libsrtp、plog；授權檔在下載下來的 `addons/webrtc_native/LICENSE.*`。正式採用時要補進 `docs/CREDITS.md`，並隨成品附上。
- Windows 版的 DLL 要和執行檔放在同一個資料夾（zip 裡已經放在一起）。

## 第二關第 2 段：單人樣品與對照場景
- 內容：旅館 2 樓早餐廳、麥琪、FN FAL、感染者 20／50／100 隻（打倒後在別處重新出現，數量固定）、雙搖桿（電腦 WASD＋滑鼠）、細像素畫風、畫面上顯示測試數字、5 分鐘自動測試。
- **素材包**（`tools/pack/bake.cjs` → `pack/`，不進倉庫）：建置即時版、用無頭瀏覽器走到早餐廳，把場景裡已經擺好、上好色的模型原樣讀出來；麥琪與感染者也是直接拿遊戲裡的模型。Godot 和對照場景讀同一包。動作檔只補上「這些骨頭是一副骨架」的宣告（Godot 需要），動作資料沒動。
- **對照場景**（`webtest/`，`tools/webtest-build.cjs` 建置）：three.js 0.160、跟即時版同一段細像素後製與人物做法，發布在成品網站的 `web/`。
- **同一套規則**：`sim.gd` 與 `webtest/sim.js` 逐行對照，每秒固定 60 步、同一個亂數種子、同一張碰撞格子圖（從即時版的碰撞問出來的）。`godot --headless -s bench.gd` 可以量規則本身的速度並核對兩邊跑出來的結果。
- **多人介面**：`game.gd` 的輸入用 RPC（`send_input`）送給房主、只有房主跑 `Sim`、開槍事件用 RPC（`on_fire`）發給所有人；單人時引擎預設的離線連線讓自己就是房主。
- **相容模式要注意的事**（細節寫在 `shaders/common.gdshaderinc`）：著色器輸出的顏色會被引擎當成 sRGB；有陰影的燈是分次疊加，而且疊加的是編碼後的值，兩盞一起開會偏亮。樣品把打光公式自己寫在 `shaders/lit.gdshaderinc`，讓畫面存線性亮度，後製再讀。
- 校正與對照用的參數（網頁版加在網址後面、Godot 加在 `--` 後面）：`n=隻數`、`auto=1` 自動操作、`freeze=秒` 規則和動作停在同一刻（拍並排對照圖用）、`dbg` 輸出後製前的亮度、`only=hemi|moon|flash` 只開一盞燈。雲端截圖：`xvfb-run godot --rendering-driver opengl3 --path . -- --n=20 --auto --freeze=6 --shot=檔名 --wait=9`。

## 安卓試玩版的更新檢查（主人 2026-12-18 同意方案 1）
- APK 開遊戲時讀成品網站的 `version.json`（`tools/publish.sh` 發布時寫進去）；網站上的版本代碼比自己大就跳出新舊版本，按「更新」才用瀏覽器下載 APK，再由主人按安裝。下載連結只用 `updater.gd` 寫死的網址。沒有網路、逾時、格式不對：不顯示，照常玩。
- 版本代碼：2026-01-01（UTC）起每 10 秒加 1，只增不減；安卓上限 2100000000（約 665 年後）。發布時會先核對比網站上的大，不然停下來。
- 雲端測試：`-- --update-base=http://127.0.0.1:埠/` 改連本機的假網站。
