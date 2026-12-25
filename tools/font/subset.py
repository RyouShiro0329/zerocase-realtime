# 產生遊戲用的楷體子集：assets/fonts/zc-kai.woff2 ＋ assets/fonts/zc-kai-coverage.txt
# 用法（平常不用跑；改了文字、tests/unit/font-coverage.test.cjs 說缺字時才跑）：
#   pip install fonttools brotli
#   下載原始字型 TW-Kai-98_1.ttf（全字庫正楷體，(c)2018 國家發展委員會，政府資料開放授權條款第 1 版）：
#     https://raw.githubusercontent.com/yuleshow/chinese-fonts/master/臺灣教育部字體/全字庫/TW-Kai-98_1.ttf
#     SHA-256 de8ae6f3327183324f7174b7a681942fd86656d97ca0f10239be840a96a98df5
#   python3 tools/font/subset.py <TW-Kai-98_1.ttf 的路徑>
import sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = ['tpl.html', 'src/gamedata.json', 'data/floors.json'] + glob.glob('src/*.js') + glob.glob('tools/hotel/*.cjs') + glob.glob('godot/game/*.gd') + glob.glob('godot/boot/*.gd')
text = ''.join(open(os.path.join(ROOT, p), encoding='utf8').read() for p in SRC)
# 遊戲裡的字（中文、全形標點）＋ ASCII 與常用標點（名字欄、數字）
chars = set(c for c in text if ord(c) > 0x2e7f) | set(chr(c) for c in range(0x20, 0x7f)) | set('，。、；：？！「」『』（）《》〈〉…—～・　０１２３４５６７８９')
src = TTFont(sys.argv[1])
have = src.getBestCmap()
keep = sorted(c for c in chars if ord(c) in have)
miss = sorted(c for c in chars if ord(c) not in have and ord(c) > 0x7f)
opt = subset.Options(); opt.flavor = 'woff2'; opt.layout_features = ['*']; opt.name_IDs = ['*']; opt.name_languages = ['*']; opt.notdef_outline = True
sub = subset.Subsetter(opt); sub.populate(unicodes=[ord(c) for c in keep]); sub.subset(src)
out = os.path.join(ROOT, 'assets/fonts/zc-kai.woff2'); src.flavor = 'woff2'; src.save(out)
open(os.path.join(ROOT, 'assets/fonts/zc-kai-coverage.txt'), 'w', encoding='utf8').write(''.join(c for c in keep if ord(c) > 0x7f) + '\n')
print(f'zc-kai.woff2：{len(keep)} 字，{os.path.getsize(out) // 1024} KB；字型裡沒有的字（用系統字型補）：{"".join(miss) or "無"}')
