extends SceneTree
# 用模擬的手指從開機場景一路點過去：更新提示按「更新」→ 選單 → 進場景 → 回選單。
# 擋的是「看得到、點不到」（鋪滿畫面的介面節點把觸控吃掉）。
# 用法：xvfb-run godot --rendering-driver opengl3 --path godot-lab -s tests/tap.gd -- --site=假網站資料夾 --update-base=http://127.0.0.1:埠/
# 內容包在這裡現做（只換掉 build_info.json），用臨時鑰匙。

const Store := preload("res://boot/pack_store.gd")

func _initialize() -> void: run()

func run() -> void:
	var site := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--site="): site = a.substr(7)
	var crypto := Crypto.new()
	var key := crypto.generate_rsa(2048)
	Store.pem = key.save_to_string(true)
	Store.dir = site + "/手機"
	var info := FileAccess.open(site + "/info.json", FileAccess.WRITE)
	info.store_string('{"code":999999999,"name":"點按測試"}')
	info.close()
	var p := PCKPacker.new()
	p.pck_start(site + "/pack-999999999.pck")
	p.add_file("res://build_info.json", site + "/info.json")
	p.flush()
	var bytes := FileAccess.get_file_as_bytes(site + "/pack-999999999.pck")
	var m := JSON.stringify({"app": Store.APP, "code": 999999999, "name": "點按測試", "shell": Store.SHELL, "size": bytes.size(), "sha256": FileAccess.get_sha256(site + "/pack-999999999.pck")})
	var f := FileAccess.open(site + "/update.json", FileAccess.WRITE)
	f.store_string(JSON.stringify({"m": m, "s": Marshalls.raw_to_base64(crypto.sign(HashingContext.HASH_SHA256, m.sha256_buffer(), key))}))
	f.close()
	change_scene_to_file("res://boot/boot.tscn")
	await tap("更新")
	await expect("更新提示按得到「更新」，更新完進選單", func(): return at("res://menu.tscn") and find_text(root, "點按測試・999999999"))
	for s in [["打光實驗", "res://lighting/main.tscn"], ["手電筒最小場景", "res://flashlight/main.tscn"]]:
		await tap(s[0])
		await expect("選單點得進「%s」" % s[0], func(): return at(s[1]))
		await tap("回選單")
		await expect("「%s」點得回選單" % s[0], func(): return at("res://menu.tscn"))
	await expect("馬上點進場景也算開機成功（記號有清掉）", func(): return not FileAccess.file_exists(Store.dir + "/pending"))
	print("點按 全部通過")
	quit()

func at(path: String) -> bool: return current_scene != null and current_scene.scene_file_path == path

func find_text(n: Node, t: String) -> bool:
	if n is Label and t in n.text: return true
	for c in n.get_children():
		if find_text(c, t): return true
	return false

func find_btn(n: Node, t: String) -> Button:
	if n is Button and n.text == t and n.is_visible_in_tree(): return n
	for c in n.get_children():
		var b := find_btn(c, t)
		if b: return b
	return null

func tap(t: String) -> void:
	var b: Button
	for i in 600:
		b = find_btn(root, t)
		if b: break
		await process_frame
	if b == null:
		print("失敗 找不到按鈕「", t, "」")
		quit(1)
		return
	for i in 3: await process_frame   # 等版面排好
	var pos := root.get_final_transform() * b.get_global_rect().get_center()
	for down: bool in [true, false]:
		var e := InputEventScreenTouch.new()
		e.position = pos
		e.pressed = down
		Input.parse_input_event(e)
		await process_frame

func expect(name: String, cond: Callable) -> void:
	for i in 600:
		if cond.call():
			print("通過 ", name)
			return
		await process_frame
	print("失敗 ", name)
	quit(1)
	await create_timer(5).timeout
