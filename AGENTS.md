# 零號病例・即時版：給所有 AI 的入口

斜俯視 3D、雙搖桿的即時版《零號病例》，最多 4 人連線。網址：https://ryoushiro0329.github.io/zerocase-realtime/
文字冒險版是另一個倉庫（RyouShiro0329/zerocase），兩邊程式不共用，只共用 Firebase 開房的位置（`rooms/zc-房號`）。

**硬規則（細節見 `docs/RULES.md`）**
1. 不准自己合併 PR：先開草稿 PR；主人在對話裡說「可以合併」或「開始部署」才轉成正式 PR 並合併，用一般 merge（不用 squash）。合併前「總結」檢查必須通過、分支必須跟上 main：這兩項已由 GitHub 設定擋住，不准要求主人關掉或繞過。（細節見 RULES 第六節）
2. 一律用台灣繁體中文用語；敵人寫「感染者」，禁寫殭屍、喪屍。（細節見 RULES 第二節）
3. 不准為了讓測試通過去刪測試、放寬檢查；需要改時 PR 逐項說明原因。修測試和改遊戲功能分成不同 PR。（細節見 RULES 第六節）
4. 原始碼正本在 `src/`、`tpl.html`、`data/`、`assets/`（旅館地圖的正本在 `tools/hotel/`）；`dist/` 是建置成品，不進倉庫，也不要手改。（細節見 RULES 第三節）
5. 測試報告裡沒跑的一律寫「未測試（原因）」；手機實機寫「待主人實機驗收」；正式 Firebase 沒實測就寫未測試。（細節見 RULES 第五節）

開工前依序讀（只讀需要的，省額度）：
1. `docs/RULES.md`：開發規則（從頭讀完）
2. `docs/HANDOFF.md`：目前現況與待辦
3. `docs/MODULE_MAP.md`：函式在哪個 `src/` 檔案
4. `docs/DESIGN.md`：主人的設計決定（用關鍵字搜尋要改的那一塊）
5. `docs/proposals/README.md`：還沒定案的提案清單（這次工作用得到才讀）

規則有衝突時，以主人（了白）在對話裡最新的明確指示為準，並在回報裡寫出衝突。
