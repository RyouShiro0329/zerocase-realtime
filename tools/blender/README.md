# 用 Blender 產生人物模型

`gen.py` 用 Blender 的 Python 模組加上 MPFB（MakeHuman 的 Blender 外掛）產生一個穿好衣服、綁好骨架的人物，擺成動作庫的 T 字站姿、減面、把貼圖色轉成頂點色，輸出成遊戲讀的 JSON（`assets/models/mh-<名稱>.json`）。隊友與敵人都用這些模型（主人 2026-12-11 定案）；麥琪 2026-12-16 起改成照主人的三視圖另外做，見最下面。

平常不用跑；要改人物的體型、衣服、髮型時才需要。2026-12-11 在雲端 Linux 主機上實際跑過的步驟：

1. 建一個 Python 3.13 的虛擬環境，`pip install bpy`（Blender 5.3 的程式版，約 430 MB）。
2. 從 https://extensions.blender.org/add-ons/mpfb/ 下載 MPFB（2.0.18）的 zip，在 Python 裡執行一次 `bpy.ops.extensions.package_install_files(filepath=<zip>, repo='user_default', enable_on_install=True)`，再 `bpy.ops.wm.save_userpref()`。
3. 從 https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/ 下載 `makehuman_system_assets_cc0.zip`（約 280 MB），解壓縮到 MPFB 的使用者資料夾（`LocationService.get_user_data()` 回傳的路徑）。
4. `python tools/blender/gen.py male_a assets/models/mh-male_a.json`；其他人物把 `male_a` 換成 `male_b`、`boss`、`female_b`、`hunter`、`brute`、`thin`、`fat`。

要注意的地方：
- `create_human` 要用 `feet_on_ground=False`，否則模型和骨架的原點差了半個人高，擺姿勢會整個歪掉。
- 骨架用 MPFB 內建的 `game_engine`，骨頭名稱和動作庫（Quaternius Universal Animation Library）相同，只有 `head`／`Head` 大小寫不同；手指的權重併到手掌。
- 人物設定（體型、皮膚、衣服、髮型、各部位的面數）在 `gen.py` 的 `CFG`。
- 體型參數不要太極端：`thin` 一開始設體重 0.05、身高 0.9，衣服被扯成碎片；改成體重 0.15、身高 0.7 才正常。
- 輸出的 `part` 是每個頂點的部位（0 皮膚、1 上衣、2 褲子、3 鞋、4 頭毛、5 眼、6 帽子），遊戲用它來換色。

## 麥琪（`maggie/`）

主人提供的三視圖（`maggie/ref.webp`）做成的模型，不用 MakeHuman。平常不用跑；要改麥琪的外觀才需要。

1. 同一個 Python 虛擬環境再 `pip install numpy scikit-image scipy pillow`（不用裝 MPFB）。
2. `python tools/blender/maggie/gen.py`，輸出 `assets/models/mh-maggie.json`、`maggie-cloth.webp`、`maggie-face.webp`。

- `lib.py`：捏模型的共用工具；`heads.py`：頭型、五官、頭毛；`drape.py`：把三視圖的布料細節對到衣服上；`gen.py`：身體與衣服。
- 面數由 `LOD` 決定（預設 .32，約 6,400 面；`tests/browser/body.cjs` 規定 6,500 以內）。
- 輸出的格式跟 `mh-<其他人>.json` 不同（有 `tex`、`normal`、`info`），由 `src/body.js` 的 `heroMesh`、`heroMat` 讀。

## 旅館的零件（`hotel.py`）
`python tools/blender/hotel.py`：重做全部零件；`python tools/blender/hotel.py bed0 chair1`：只重做這幾個。輸出 `data/furn.json`，再跑 `node tools/build.cjs`。單位公尺，背面朝 -z（床頭朝 -x），原點在地板正中間；門板的原點在門軸。
