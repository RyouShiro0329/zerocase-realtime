# 零號病例 Godot 版：成品

這個倉庫只放建置好的成品（網站、APK），原始碼在 RyouShiro0329/zerocase-realtime。

- 網站：https://ryoushiro0329.github.io/zerocase-play/
- `app/zerocase.apk`：正式 App，套件 `io.github.ryoushiro0329.zerocase`
- `app/pack-<版本代碼>.pck`、`app/update.json`：App 裡按「更新」時下載的內容包與簽章清單
- `lab/`：之前的實驗 APK（套件 `io.github.ryoushiro0329.zerocase.lab`），不再更新
- APK 一律用正式簽章（憑證 SHA-256 開頭 2CC34A50），每一版都能直接覆蓋安裝
- 每次發布只留最新一個 commit（由 zerocase-realtime 的 `godot/publish.sh` 強制推送），舊版不保留
