extends SceneTree
# 內容包規則的檢查（boot/pack_store.gd），不開畫面。用法：godot --headless --path godot -s tests/checks.gd
# 用臨時產生的鑰匙與暫存資料夾，不碰正式的私鑰與 user://。

const Store := preload("res://boot/pack_store.gd")
var fails := 0
var crypto := Crypto.new()
var key: CryptoKey
var n := 0

func ok(name: String, cond: bool, extra := "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or extra == "" else "：" + extra)
	if not cond: fails += 1

func manifest(code: int, data: PackedByteArray, over := {}) -> Dictionary:
	var c := HashingContext.new()
	c.start(HashingContext.HASH_SHA256)
	c.update(data)
	var m := {"app": Store.APP, "code": code, "name": "測試", "shell": Store.SHELL, "size": data.size(), "sha256": c.finish().hex_encode()}
	m.merge(over, true)
	return m

func signed(m: Dictionary, k := key) -> String:
	var t := JSON.stringify(m)
	return JSON.stringify({"m": t, "s": Marshalls.raw_to_base64(crypto.sign(HashingContext.HASH_SHA256, t.sha256_buffer(), k))})

func fresh() -> void:
	n += 1
	Store.dir = OS.get_cache_dir().path_join("zc-pack-test-%d-%d" % [OS.get_process_id(), n])
	DirAccess.make_dir_recursive_absolute(Store.dir)

func put(code: int, over := {}) -> String:   # 走正式的安裝流程
	var data := ("內容 %d" % code).to_utf8_buffer()
	var text := signed(manifest(code, data, over))
	var part := "%s/%d.part" % [Store.dir, code]
	var f := FileAccess.open(part, FileAccess.WRITE)
	f.store_buffer(data)
	f.close()
	return Store.install(part, text, Store.read_signed(text).get("m", manifest(code, data, over)))

func best(builtin: int) -> int: return Store.best(builtin, PackedStringArray())

func has(code: int) -> bool: return DirAccess.dir_exists_absolute("%s/%d" % [Store.dir, code])

func _init() -> void:
	ok("主場景是開機場景", ProjectSettings.get_setting("application/run/main_scene") == "res://boot/boot.tscn")
	var autoloads := ProjectSettings.get_property_list().filter(func(p): return p.name.begins_with("autoload/"))
	ok("沒有自動載入的腳本（會在掛內容包之前載入，更新換不掉）", autoloads.is_empty(), str(autoloads))
	ok("正式公鑰讀得進來", CryptoKey.new().load_from_string(Store.Key.PEM, true) == OK)
	# 開機頁自己帶的字型：程式裡「」內的字都要有，不然手機上會變成方框（tools/boot_font.py 重做）
	var have := (load("res://boot/kai.woff2") as FontFile).get_supported_chars() + (load("res://boot/latin.woff2") as FontFile).get_supported_chars()
	var lack := ""
	for line in FileAccess.get_file_as_string("res://boot/boot.gd").split("\n"): if not line.strip_edges().begins_with("#"):
		for m in RegEx.create_from_string("\"([^\"]*)\"").search_all(line): for c in m.get_string(1): if not c in have: lack += c
	ok("開機頁的每個字，自己帶的字型都有", lack == "", lack)
	key = crypto.generate_rsa(2048)
	Store.pem = key.save_to_string(true)
	var data := "內容".to_utf8_buffer()
	# --- 清單 ---
	var good := signed(manifest(200, data))
	ok("清單：簽章正確就採用", Store.read_signed(good).why == "", str(Store.read_signed(good)))
	ok("清單：改一個字元就不採用", Store.read_signed(good.replace("200", "201")).why == "清單簽章不對")
	ok("清單：別把鑰匙簽的不採用", Store.read_signed(signed(manifest(200, data), crypto.generate_rsa(2048))).why == "清單簽章不對")
	ok("清單：沒有簽章不採用", Store.read_signed(JSON.stringify({"m": JSON.stringify(manifest(200, data)), "s": ""})).why != "")
	ok("清單：不是清單（例如網站的錯誤頁）不採用", Store.read_signed("<html>").why != "")
	ok("清單：別的 App 的清單不採用", Store.read_signed(signed(manifest(200, data, {"app": "zerocase.lab"}))).why != "")
	ok("清單：缺欄位或數值不合理不採用", Store.read_signed(signed(manifest(200, data, {"size": 0}))).why != "" and Store.read_signed(signed(manifest(200, data, {"code": "x"}))).why != "" and Store.read_signed(signed(manifest(200, data, {"size": Store.MAX_SIZE + 1}))).why != "")
	# --- 要不要更新 ---
	fresh()
	ok("判斷：比較新就更新", Store.judge(manifest(200, data), 100).do == "pack")
	ok("判斷：一樣新不更新", Store.judge(manifest(200, data), 200).do == "none")
	ok("判斷：比看過的舊不採用（防降版）", Store.judge(manifest(150, data), 100).do == "none")
	ok("判斷：給新一代 App 的要重裝 APK", Store.judge(manifest(210, data, {"shell": Store.SHELL + 1}), 100).do == "apk")
	Store.write_text("bad", "220")
	ok("判斷：開不起來過的那一版不再下載", Store.judge(manifest(220, data), 100).do == "none")
	ok("判斷：再下一版照常更新", Store.judge(manifest(221, data), 100).do == "pack")
	# --- 開機用哪一份 ---
	fresh()
	ok("開機：沒有內容包用內附的", best(100) == 0)
	ok("開機：裝好的內容包會被採用", put(110) == "" and best(100) == 110)
	put(120)
	ok("開機：有兩份用新的", best(100) == 120)
	var f := FileAccess.open(Store.pck_path(120), FileAccess.READ_WRITE)
	f.store_8(0)
	f.close()
	ok("開機：新的那份檔案壞了，退回上一份", best(100) == 110 and not has(120))
	ok("開機：重裝了更新的 APK，舊內容包不能蓋回去", best(110) == 0 and not has(110))
	put(130); put(140)
	Store.mark(140)
	ok("開機：失敗一次再給一次機會", best(100) == 140 and Store.failed(140) == 1)
	Store.mark(140)
	ok("開機：連續兩次沒開到選單，退回上一份並記住", best(100) == 130 and not has(140) and Store.read_int("bad") == 140)
	Store.mark(130); Store.confirm()
	ok("開機：開到選單就清掉記號", Store.failed(130) == 0 and best(100) == 130)
	put(150); put(160); Store.confirm()
	ok("開機：只留最新兩份", has(160) and has(150) and not has(130))
	put(170, {"shell": Store.SHELL + 1})
	ok("開機：給另一代 App 的內容包不用", best(100) == 160)
	Store.write_text("160/signed.json", FileAccess.get_file_as_string(Store.dir + "/160/signed.json").replace("測試", "測誠"))
	ok("開機：手機上的清單被改過，退回上一份", best(100) == 150)
	# --- 安裝 ---
	fresh()
	ok("安裝：內容和清單對不上就不收，不留東西", put(110, {"sha256": "0".repeat(64)}) == "檔案內容不對" and not has(110) and DirAccess.get_files_at(Store.dir).is_empty())
	ok("安裝：大小對不上就不收", put(110, {"size": 5}).begins_with("檔案大小不對") and not has(110))
	DirAccess.make_dir_recursive_absolute(Store.dir + "/110.tmp")
	Store.write_text("110.tmp/signed.json", "x"); Store.write_text("111.part", "x")
	ok("安裝：上次裝到一半的殘留會清掉", best(100) == 0 and DirAccess.get_directories_at(Store.dir).is_empty() and DirAccess.get_files_at(Store.dir).is_empty())
	print("規則檢查 全部通過" if fails == 0 else "規則檢查 有 %d 項失敗" % fails)
	quit(mini(fails, 1))
