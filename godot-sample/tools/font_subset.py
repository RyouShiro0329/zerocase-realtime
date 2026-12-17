# 樣品自己的楷體子集（godot-sample/fonts/zc-kai.woff2）：收樣品程式裡用到的字。
# 原始字型、授權跟即時版的 tools/font/subset.py 相同：全字庫正楷體 TW-Kai-98_1.ttf，(c)2018 國家發展委員會，政府資料開放授權條款第 1 版。
#   SHA-256 de8ae6f3327183324f7174b7a681942fd86656d97ca0f10239be840a96a98df5
# 用法：pip install fonttools brotli；python3 tools/font_subset.py <TW-Kai-98_1.ttf 的路徑>   （在 godot-sample/ 底下執行）
import sys, glob, os, hashlib
from fontTools import subset
from fontTools.ttLib import TTFont
src_path = sys.argv[1]
assert hashlib.sha256(open(src_path, 'rb').read()).hexdigest() == 'de8ae6f3327183324f7174b7a681942fd86656d97ca0f10239be840a96a98df5', '原始字型的雜湊不對'
here = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
text = ''.join(open(p, encoding='utf8').read() for p in glob.glob(os.path.join(here, '*.gd')) + glob.glob(os.path.join(here, 'shaders', '*')))
chars = set(c for c in text if ord(c) > 0x2e7f) | set(chr(c) for c in range(0x20, 0x7f)) | set('，。、；：？！「」『』（）《》〈〉…—～・　０１２３４５６７８９×＋－')
font = TTFont(src_path); have = font.getBestCmap()
keep = sorted(c for c in chars if ord(c) in have); miss = sorted(c for c in chars if ord(c) not in have and ord(c) > 0x7f)
opt = subset.Options(); opt.flavor = 'woff2'; opt.layout_features = ['*']; opt.name_IDs = ['*']; opt.name_languages = ['*']; opt.notdef_outline = True
sub = subset.Subsetter(opt); sub.populate(unicodes=[ord(c) for c in keep]); sub.subset(font)
out = os.path.join(here, 'fonts', 'zc-kai.woff2'); font.flavor = 'woff2'; font.save(out)
print(f'zc-kai.woff2：{len(keep)} 字，{os.path.getsize(out) // 1024} KB；字型裡沒有的字：{"".join(miss) or "無"}')
