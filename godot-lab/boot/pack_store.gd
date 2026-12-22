extends RefCounted
# 內容包（遊戲內更新）的規則：驗簽章、決定要不要更新、決定開機用哪一份、出事時退回。只有判斷與檔案，沒有畫面與網路（那些在 boot.gd）。
# 做法參考往日餘暉（RyouShiro0329/abendrot 的 abendrot-godot/scripts/boot/boot.gd、ui/apk_updater.gd），多了清單簽章、防降版、留上一份。
#
# 這支和 boot.gd 屬於「殼」：掛內容包之前就載入，永遠是 APK 裡的那一版。boot/ 底下、project.godot、export_presets.cfg
# 或引擎版本有改，SHELL 就要加一、主人要重新安裝 APK（tools/shell.sh 會檢查，忘了加就不讓建置）。
#
# 手機上的檔案（user://packs/）：
#   <版本代碼>/game.pck、signed.json   一份內容包與它的簽章清單；最多留兩份（現在的、上一份）
#   pending                            「代碼 次數」：用這一份開機、還沒確認成功的次數；開到選單就刪掉
#   seen                               驗過簽章的最大版本代碼，比它舊的清單不採用（防止被降回舊版）
#   bad                                開不起來的版本代碼，不再下載同一版

const Key := preload("res://boot/pack_key.gd")
const SHELL := 1                  # 殼是第幾代，只由 tools/shell.sh bump 改
const APP := "zerocase.lab"       # 清單裡要寫同一個名字：實驗版的清單不能拿去餵正式版
const BASE := "https://ryoushiro0329.github.io/zerocase-play/lab/"   # 只連這裡；清單裡就算有網址也不採用
const APK := "zerocase-lab.apk"
const MAX_FAILED := 2             # 連續幾次沒開到選單就放棄這一份
const MAX_SIZE := 100 * 1024 * 1024

static var pem := Key.PEM         # 測試會換成測試用的鑰匙與資料夾
static var dir := "user://packs"

# ---------------- 清單 ----------------
# 格式：{"m": 清單本體（JSON 字串）, "s": 對 m 的 RSA＋SHA-256 簽章（base64）}。簽章和清單放同一個檔，發布途中不會一新一舊對不上。
# 回傳 {why: 空字串＝可以用, m: 清單}
static func read_signed(text: String) -> Dictionary:
	var o: Variant = parse(text)
	if not (o is Dictionary) or not (o.get("m") is String) or not (o.get("s") is String): return {"why": "清單格式不對"}
	var key := CryptoKey.new()
	if key.load_from_string(pem, true) != OK: return {"why": "公鑰讀不進來"}
	var sig := Marshalls.base64_to_raw(o.s)
	if sig.is_empty() or not Crypto.new().verify(HashingContext.HASH_SHA256, String(o.m).sha256_buffer(), sig, key): return {"why": "清單簽章不對"}
	var m: Variant = parse(o.m)
	if not (m is Dictionary): return {"why": "清單格式不對"}
	if str(m.get("app", "")) != APP: return {"why": "不是這個 App 的清單"}
	for k: String in ["code", "shell", "size"]:
		if not (m.get(k) is float or m.get(k) is int) or int(m[k]) <= 0: return {"why": "清單缺 " + k}
		m[k] = int(m[k])
	if m.size > MAX_SIZE: return {"why": "內容包太大"}
	if str(m.get("sha256", "")).length() != 64: return {"why": "清單缺 sha256"}
	return {"why": "", "m": m}

static func parse(text: String) -> Variant:   # JSON.parse_string 讀不懂時會印錯誤，這個不會
	var j := JSON.new()
	return j.data if j.parse(text) == OK else null

# 網站上的清單（驗過簽章的）要怎麼處理。回傳 {do: "none"／"pack"／"apk", why: 說明}
static func judge(m: Dictionary, have: int) -> Dictionary:
	if m.code < read_int("seen"): return {"do": "none", "why": "清單比看過的舊，不採用"}
	write_text("seen", str(m.code))
	if m.code <= have: return {"do": "none", "why": "已是最新版"}
	if m.shell > SHELL: return {"do": "apk", "why": "這次要重新安裝 App"}
	if m.shell < SHELL: return {"do": "none", "why": "清單是給舊 App 用的"}
	if m.code == read_int("bad"): return {"do": "none", "why": "新版在這支手機上開不起來，先用現在的"}
	return {"do": "pack", "why": "有新版"}

# ---------------- 手機上的內容包 ----------------
static func pck_path(code: int) -> String: return "%s/%d/game.pck" % [dir, code]

static func codes() -> Array[int]:   # 新的在前
	var out: Array[int] = []
	for d in DirAccess.get_directories_at(dir) if DirAccess.dir_exists_absolute(dir) else PackedStringArray():
		if d.is_valid_int(): out.append(int(d))
	out.sort(); out.reverse()
	return out

# 這一份能不能用；空字串＝可以。每次開機都重驗簽章與雜湊，檔案壞了不會拿去開
static func check(code: int, builtin: int) -> String:
	if code <= builtin: return "沒有比 APK 內附的新"
	var r := read_signed(FileAccess.get_file_as_string("%s/%d/signed.json" % [dir, code]) if FileAccess.file_exists("%s/%d/signed.json" % [dir, code]) else "")
	if r.why != "": return r.why
	if r.m.code != code: return "版本代碼對不上"
	if r.m.shell != SHELL: return "不是給這一代 App 用的"
	return check_file(pck_path(code), r.m)

static func check_file(path: String, m: Dictionary) -> String:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null: return "沒有內容包"
	var n := f.get_length()
	f.close()
	if n != m.size: return "檔案大小不對（%d，應該是 %d）" % [n, m.size]
	if FileAccess.get_sha256(path) != str(m.sha256).to_lower(): return "檔案內容不對"
	return ""

# 這次開機用哪一份。不能用的就刪掉、往下找上一份；都沒有就回傳 0（用 APK 內附的）
static func best(builtin: int, notes: PackedStringArray) -> int:
	DirAccess.make_dir_recursive_absolute(dir)
	for f in DirAccess.get_files_at(dir):
		if f.ends_with(".part"): DirAccess.remove_absolute(dir.path_join(f))
	for d in DirAccess.get_directories_at(dir):
		if not d.is_valid_int(): drop(d)
	for c in codes():
		var why := check(c, builtin)
		if why == "" and failed(c) >= MAX_FAILED:
			why = "連續 %d 次沒開到選單" % MAX_FAILED
			write_text("bad", str(c))
		if why == "": return c
		notes.append("丟掉第 %d 版：%s" % [c, why])
		drop(str(c))
	return 0

# 要掛上去之前記一筆。先讀舊次數再寫（往日餘暉踩過：開成寫入會先清空，一次失敗被當成兩次）
static func mark(code: int) -> bool:
	return write_text("pending", "%d %d" % [code, failed(code) + 1])

static func failed(code: int) -> int:
	var p := read_text("pending").split(" ", false)
	return int(p[1]) if p.size() == 2 and int(p[0]) == code else 0

static func reject(code: int) -> void:   # 掛不上去
	write_text("bad", str(code))
	drop(str(code))

# 開到選單了＝這一份能用。順便只留最新的兩份
static func confirm() -> void:
	DirAccess.remove_absolute(dir.path_join("pending"))
	for c in codes().slice(2): drop(str(c))

# 下載好的檔案收進來：核對過才放進正式資料夾；最後一步是改資料夾名稱，中途斷電只會留下會被清掉的半成品
static func install(part: String, signed: String, m: Dictionary) -> String:
	var why := check_file(part, m)
	if why == "":
		var tmp := "%s/%d.tmp" % [dir, m.code]
		drop("%d.tmp" % m.code)
		drop(str(m.code))
		DirAccess.make_dir_recursive_absolute(tmp)
		var ok := write_text("%d.tmp/signed.json" % m.code, signed) and DirAccess.rename_absolute(part, tmp + "/game.pck") == OK
		if not ok or DirAccess.rename_absolute(tmp, "%s/%d" % [dir, m.code]) != OK:
			drop("%d.tmp" % m.code)
			why = "存不進去（空間不夠？）"
	if why != "": DirAccess.remove_absolute(part)
	return why

static func drop(name: String) -> void:
	var d := dir.path_join(name)
	if not DirAccess.dir_exists_absolute(d): return
	for f in DirAccess.get_files_at(d): DirAccess.remove_absolute(d.path_join(f))
	DirAccess.remove_absolute(d)

static func read_text(name: String) -> String:
	var p := dir.path_join(name)
	return FileAccess.get_file_as_string(p).strip_edges() if FileAccess.file_exists(p) else ""

static func read_int(name: String) -> int: return int(read_text(name))

static func write_text(name: String, text: String) -> bool:
	var f := FileAccess.open(dir.path_join(name), FileAccess.WRITE)
	if f == null: return false
	var ok := f.store_string(text)
	f.close()
	return ok
