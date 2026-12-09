# 零號病例・即時版

斜俯視 3D、雙搖桿的《零號病例》即時版，最多 4 人連線。手機橫向、電腦鍵盤滑鼠都能玩。

- 網址：https://ryoushiro0329.github.io/zerocase-realtime/
- 文字冒險版（另一個倉庫）：https://ryoushiro0329.github.io/zerocase/

## 開發

```bash
npm install                 # three.js、esbuild、playwright
node tools/build.cjs        # 產生 dist/index.html 與 dist/assets/
bash tests/run.sh fast      # 快速檢查（約 10 秒）
bash tests/run.sh           # 完整測試（含瀏覽器，約 5～8 分鐘）
```

規則與現況：`AGENTS.md` → `docs/RULES.md` → `docs/HANDOFF.md`。

## 發布

PR 合併到 main 後，GitHub Actions 自動建置並發布到 GitHub Pages（`.github/workflows/pages.yml`）。

## 連線測試

不連正式 Firebase：網址加 `?net=bc`，同一個瀏覽器的多個分頁互連；再加 `&p2p=0` 強制走轉送。

## 授權

素材來源與第三方授權見 `docs/CREDITS.md`。
