#!/usr/bin/env bash
# 產生簽章清單 update.json。用法：manifest.sh 內容包 版本代碼 顯示名稱 殼代數 私鑰 輸出檔
set -euo pipefail
python3 - "$@" <<'PY'
import base64, hashlib, json, os, re, subprocess, sys
pck, code, name, shell, key, out = sys.argv[1:]
app = re.search(r'^const APP := "([^"]+)"', open(os.path.join(os.environ.get("ZC_GODOT", "."), "boot/pack_store.gd"), encoding="utf-8").read(), re.M)[1]
data = open(pck, "rb").read()
m = json.dumps({"app": app, "code": int(code), "name": name, "shell": int(shell), "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}, ensure_ascii=False)
s = subprocess.run(["openssl", "dgst", "-sha256", "-sign", key], input=m.encode(), stdout=subprocess.PIPE, check=True).stdout
json.dump({"m": m, "s": base64.b64encode(s).decode()}, open(out, "w", encoding="utf-8"), ensure_ascii=False)
PY
