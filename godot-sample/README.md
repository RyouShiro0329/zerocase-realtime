# 零號病例 Godot 樣品（評估用，尚未定案）

用來評估要不要從網頁版搬到 Godot，和即時版的程式（`src/` 等）互不相干；只放在樣品分支，不合併進 main。

- Godot 4.8 穩定版、GDScript，三個平臺都用相容模式（Compatibility，`gl_compatibility`）渲染。
- 匯出：`bash tools/build.sh [輸出資料夾]`，一次產生網頁版、Android APK、Windows 執行檔；成品在倉庫外，不進倉庫。
- Android 套件名稱 `com.ryoushiro.zerocase.godotsample`；版本代碼＝分支的 commit 數，每一版都比前一版大。

## 雲端環境怎麼裝（每個新的工作階段要重裝，約 2～3 分鐘）
1. Godot 編輯器與匯出範本：`https://github.com/godotengine/godot-builds/releases/download/4.8-stable/` 的 `Godot_v4.8-stable_linux.x86_64.zip`、`Godot_v4.8-stable_export_templates.tpz`；範本解到 `~/.local/share/godot/export_templates/4.8.stable/`。
2. Android：`dl.google.com` 的 commandline-tools，用 `sdkmanager` 裝 `platform-tools`、`build-tools;36.1.0`、`platforms;android-36`；JDK 用機器內建的 OpenJDK 21。
3. `~/.config/godot/editor_settings-4.8.tres` 寫入 `export/android/java_sdk_path` 與 `export/android/android_sdk_path`。

## 簽章（不進倉庫）
APK 每一版都要用同一把簽章，手機才能直接覆蓋安裝、保留存檔。簽章檔不在倉庫裡；找不到時 `tools/build.sh` 會停下來，**不准另外產生新的**（換了簽章，主人就得先解除安裝，存檔會消失）。保存位置與取回方式見 `docs/proposals/PROPOSAL_godot.md`（評估文件）或這次工作的回報。
