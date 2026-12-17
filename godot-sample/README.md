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
