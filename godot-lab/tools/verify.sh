#!/usr/bin/env bash
# 用殼自己的程式與內建公鑰，核對清單和內容包。用法：verify.sh update.json 內容包
set -euo pipefail
A="$(realpath "$1")"; B="$(realpath "$2")"
cd "$(dirname "$0")/.."
OUT="$("${GODOT:-godot}" --headless --path . -s tools/verify.gd -- "$A" "$B" 2>&1 | grep '^核對')" || true
echo "${OUT:-核對 沒有結果}"
[[ "$OUT" == "核對 正確"* ]]
