# 交接現況

## 1. 目前版本
- 2026-12-09 從 zerocase-tactics 的 `prototypes/realtime-street` 搬到這個倉庫（連線第二階段＋加入房間修正）。網址 https://ryoushiro0329.github.io/zerocase-realtime/ （倉庫改公開、開啟 GitHub Pages 之後才有）。
- 舊網址 https://ryoushiro0329.github.io/zerocase/realtime/ 還在（文字版倉庫裡），之後改成轉址。

## 2. 進行中的 PR
- 目前沒有其他還開著的 PR。

## 3. 待主人決定
- **D-001**：連線第三階段的範圍與順序（倒地救援、全隊換樓層、房主接手）。
- **D-002**：附近有聲音但看不到的敵人要不要顯示輪廓。
- **D-003**：擋住視線的單件家具要不要變半透明。

## 4. 待辦
- **T-001**：倉庫改公開後，開啟 GitHub Pages（來源選 GitHub Actions），確認新網址打得開。
- **T-002**：文字版倉庫的 `realtime/` 改成轉址到新網址，過一陣子再刪。
- **T-003**：zerocase-tactics 裡的 `prototypes/realtime-street` 與它的開發分支處理（留作備份或移除）。
- **T-004**：靠在薄牆邊的家具和牆之間有縫，要補。
- **T-005**：開局測試背包與 `TEST_ENEMIES` 正式版前改回來。

## 5. 已知問題
- **K-001**：正式 Firebase、跨網路直連、Android 實機都還沒實測（待主人實機驗收）。2026-12-09 主人回報「加入的人一直連線中、找不到房間」，已修正但還沒在正式 Firebase 上驗證。
