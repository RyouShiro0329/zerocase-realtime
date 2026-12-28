# 麥琪和隊友的骨架與動作

這個遊戲自己的一套：T 字站姿、42 根骨頭（身體 22 根，每隻手的手指 10 根），每根骨頭的座標方向都跟人一樣（左 +x、上 +y、前 +z）。感染者不用這套，還是用 `assets/models/quaternius-ual-anims.glb`。

| 檔案 | 做什麼 |
|---|---|
| `make.py` | 產生 `godot/tools/pack/maggie/motion.json`：要哪些動作、一步多長、蹲多低、手垂著時離身體多遠（`hang`）都寫在這裡 |
| `motion.py` | 整理動作：對齊方向、找出走路循環、多步平均、左右對稱、頭尾接起來、照麥琪的腿長用 IK 擺腳 |
| `bvh.py`、`ual.py` | 讀真人動作檔（BVH）、讀 Quaternius 的動作檔 |
| `fingers.py` | 替麥琪的 `model.json` 加手指骨頭：`python3 fingers.py 只有 22 根骨頭的原檔 輸出`（只有重做模型時才要跑；原檔是 commit 3e67c1f 的 `godot/tools/pack/maggie/model.json`） |

重做動作（需要 numpy；`fingers.py` 另外要 scipy）：

1. 四個 BVH 檔放進同一個資料夾（不進倉庫，授權見 `docs/CREDITS.md`）：
   - ACCAD 的 `Female1_bvh.zip`（https://accad.osu.edu/research/motion-lab/mocap-system-and-data ）裡的 `Female1_B03_Walk1.bvh`、`Female1_C05_WalkToRun.bvh`
   - 100STYLE（https://doi.org/10.5281/zenodo.8127870 ）裡的 `Neutral_ID.bvh`、`Swat_ID.bvh`
2. `python3 tools/motion/make.py 那個資料夾`，會印出每個動作的腳滑（踩在地上時滑動幾成，現在 1～3%）和腳落地的時刻。
3. `node godot/tools/pack/bake.cjs` 轉檔。手怎麼握武器在 `godot/game/hero.gd`。
