#!/usr/bin/env python3
"""只從 Godot 官方的匯出範本壓縮檔（約 1.2 GB）抓出指定的那一支，不用整包下載。
用法：fetch_template.py 版本 範本檔名 輸出檔     例：fetch_template.py 4.8 linux_release.x86_64 /opt/godot/linux_release.x86_64"""
import io, os, sys, urllib.request, zipfile

class Remote(io.RawIOBase):
    def __init__(self, url):
        r = urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=0-0"}))
        self.url, self.pos, self.size = r.geturl(), 0, int(r.headers["Content-Range"].split("/")[1])
    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + off
        return self.pos
    def readinto(self, b):
        if self.pos >= self.size: return 0
        end = min(self.size, self.pos + len(b)) - 1
        d = urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{end}"})).read()
        b[:len(d)] = d
        self.pos += len(d)
        return len(d)

ver, name, out = sys.argv[1:]
url = f"https://github.com/godotengine/godot-builds/releases/download/{ver}-stable/Godot_v{ver}-stable_export_templates.tpz"
data = zipfile.ZipFile(io.BufferedReader(Remote(url), 4 << 20)).read("templates/" + name)   # zipfile 會核對 CRC
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with open(out + ".part", "wb") as f: f.write(data)
os.chmod(out + ".part", 0o755)
os.replace(out + ".part", out)
print(f"{name}：{len(data)} 位元組 → {out}")
