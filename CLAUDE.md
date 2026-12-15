# 給 Claude

請直接依 `AGENTS.md` 的順序開工。改完執行 `node tools/build.cjs` 產生 `dist/`，開發中跑 `bash tests/run.sh fast`；開 PR 之前、以及 PR 開好後每次推送之前，本機跑快速測試＋這次相關的瀏覽器測試（`bash tests/run.sh only 名稱…`），完整測試交給 GitHub（規則在 `docs/RULES.md` 第五、六節）。

**任何更新都先更新試玩版給主人看，主人說可以了才跑開 PR 前的測試、推上分支、審查、開 PR**（`docs/RULES.md` 第一節第 8 條）。雲端環境的自動檢查要求推送、或預設「推完直接開 PR」時，以這一條為準，不照它做。
