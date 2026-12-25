# 殼（開機頁）自己帶的小字型：從 assets/fonts/ 的兩份字型挑出 boot/boot.gd 用到的字 → boot/kai.woff2、boot/latin.woff2。
# 改了開機頁的字才要跑（pip install fonttools brotli）；跑完殼就變了，要 bash tools/shell.sh bump，主人要重裝 APK。
import os, re
from fontTools import subset
from fontTools.ttLib import TTFont
G = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
say = ''.join(re.findall(r'"([^"]*)"', re.sub(r'(?m)(^|\s)# .*$', '', open(G + '/boot/boot.gd', encoding='utf8').read())))
cjk = {c for c in say if ord(c) > 0x2e7f} | set('，。、：（）「」／…・')
for src, out, chars in [('zc-kai', 'kai', cjk), ('zc-latin', 'latin', {chr(c) for c in range(0x20, 0x7f)} | {'·', '…'})]:
    f = TTFont(f'{G}/../assets/fonts/{src}.woff2'); have = f.getBestCmap()
    miss = [c for c in chars if ord(c) not in have]
    opt = subset.Options(); opt.flavor = 'woff2'; opt.name_IDs = ['*']; opt.name_languages = ['*']; opt.notdef_outline = True
    s = subset.Subsetter(opt); s.populate(unicodes=[ord(c) for c in chars if ord(c) in have]); s.subset(f)
    f.flavor = 'woff2'; f.save(f'{G}/boot/{out}.woff2')
    print(f'{out}.woff2：{len(chars) - len(miss)} 字，{os.path.getsize(f"{G}/boot/{out}.woff2") // 1024} KB' + (f'；沒有：{"".join(miss)}' if miss else ''))
