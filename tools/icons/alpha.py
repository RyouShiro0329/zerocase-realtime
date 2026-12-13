# 道具圖示去背（T-028，主人 2026-12-13：圖示背景要真透明）
# 戰術版轉過來的部分圖示是黑底（RGB、沒有透明），從圖的四邊往內把接近純黑、而且跟外框連在一起的底色變透明；
# 圖案中間的深色（槍身、彈匣）不跟外框連著就不會被挖掉。邊緣 1 像素做半透明，避免鋸齒。已經有透明的圖不動。
# 用法：python3 tools/icons/alpha.py [assets/icons]（需要 Pillow）。重新跑 tools/prep-from-tactics.cjs 之後要再跑一次。
import sys, glob
from collections import deque
from PIL import Image
T = 22          # 底色門檻：R、G、B 最大值 ≤ T 算底色
SOFT = 48       # 底色旁邊、亮度 ≤ SOFT 的像素做半透明
d = sys.argv[1] if len(sys.argv) > 1 else 'assets/icons'
for f in sorted(glob.glob(d + '/*.webp')):
    im = Image.open(f)
    if im.mode == 'RGBA' and im.getchannel('A').getextrema()[0] < 255: continue
    im = im.convert('RGBA'); w, h = im.size; px = im.load()
    bg = [[False] * w for _ in range(h)]; q = deque()
    for x in range(w):
        for y in (0, h - 1): q.append((x, y))
    for y in range(h):
        for x in (0, w - 1): q.append((x, y))
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or bg[y][x]: continue
        r, g, b, a = px[x, y]
        if max(r, g, b) > T: continue
        bg[y][x] = True; q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    n = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if bg[y][x]: px[x, y] = (r, g, b, 0); n += 1
            elif max(r, g, b) <= SOFT and any(0 <= x + dx < w and 0 <= y + dy < h and bg[y + dy][x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                px[x, y] = (r, g, b, int(255 * max(r, g, b) / SOFT))
    im.save(f, 'WEBP', quality=85, method=6)
    print(f.split('/')[-1], f'{n * 100 // (w * h)}% 變透明')
