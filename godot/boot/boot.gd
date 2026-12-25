extends Control
# 開機場景：檢查更新 → 有新版就問，按「更新」才下載 → 掛上內容包 → 進遊戲。這時還沒載入任何遊戲內容，所以下載完直接就是新版，不用重新啟動。
# 規則在 pack_store.gd；這裡只有流程、網路和畫面。任何一步失敗都照常進遊戲（用上一份，再不行用 APK 內附的）。
# 不能用 class_name 或 autoload：在掛內容包之前就載入的腳本，之後換不掉。
# 雲端測試參數（寫在 -- 後面）：--update-base=網址 改連本機的假網站（電腦上要加這個才會檢查更新）、--auto-update 不等人按，直接更新。

const Store := preload("res://boot/pack_store.gd")
const MAIN := "res://game/menu.tscn"
const STALL := 15.0                # 下載超過這麼久沒有進度就放棄

var base := Store.BASE
var label: Label
var bar: ProgressBar
var row: HBoxContainer
var skip := false
var notes := PackedStringArray()   # 給選單顯示與測試看

signal chosen(yes: bool)

func _ready() -> void:
	build_ui()
	var online := OS.get_name() == "Android"
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--update-base="):
			base = a.substr(14)
			online = true
	var builtin := int(build_info().get("code", 0))
	var have := Store.best(builtin, notes)
	if online: await update(maxi(have, builtin), builtin)
	have = Store.best(builtin, notes)
	while have > 0:
		if Store.mark(have) and ProjectSettings.load_resource_pack(Store.pck_path(have), true): break
		notes.append("第 %d 版掛不上去" % have)
		Store.reject(have)
		have = Store.best(builtin, notes)
	Engine.set_meta("pack_store", Store)   # 選單開好之後呼叫 confirm()
	Engine.set_meta("pack_status", "%s；App 本體第 %d 代，內附 %d" % ["；".join(notes), Store.SHELL, builtin])
	print("［開機］用 ", have if have > 0 else builtin, "（", "內容包" if have > 0 else "內附", "）　", "；".join(notes))
	get_tree().change_scene_to_file.call_deferred(MAIN)

static func build_info() -> Dictionary:
	var d: Variant = Store.parse(FileAccess.get_file_as_string("res://build_info.json")) if FileAccess.file_exists("res://build_info.json") else null
	return d if d is Dictionary else {}

func update(have: int, builtin: int) -> void:
	say("檢查更新中…")
	var req := HTTPRequest.new()
	req.timeout = 6.0
	add_child(req)
	if req.request(base + "update.json?t=%d" % int(Time.get_unix_time_from_system())) != OK:
		notes.append("檢查更新失敗")
		return
	var res: Array = await req.request_completed
	req.queue_free()
	if res[0] != HTTPRequest.RESULT_SUCCESS or res[1] != 200:
		notes.append("檢查更新失敗（沒有網路或網站沒回應）")
		return
	var text := (res[3] as PackedByteArray).get_string_from_utf8()
	var r := Store.read_signed(text)
	if r.why != "":
		notes.append(r.why)
		return
	var j := Store.judge(r.m, have)
	notes.append(j.why)
	if j.do == "apk":
		say("有新版本，這次要重新安裝 App（存檔會留著）。\n按「下載」用瀏覽器下載，下載完再按「安裝」。")
		button("下載", func(): OS.shell_open(base + Store.APK))
		button("先玩舊版", func(): chosen.emit(false))
		await chosen
	elif j.do == "pack":
		say("有新版本：%s（%.1f MB）\n按「更新」在這裡下載，下載完直接進新版，不用重新安裝。" % [r.m.get("name", ""), r.m.size / 1048576.0])
		if not "--auto-update" in OS.get_cmdline_user_args():
			button("更新", func(): chosen.emit(true))
			button("先玩舊版", func(): chosen.emit(false))
			var yes: bool = await chosen
			for b in row.get_children(): b.queue_free()
			if not yes:
				notes.append("這次先不更新")
				return
		var why := await download(r.m, text)
		notes.append("下載完成" if why == "" else "更新失敗：" + why)

func download(m: Dictionary, signed: String) -> String:
	var part := "%s/%d.part" % [Store.dir, m.code]
	var mb: float = m.size / 1048576.0
	button("取消", func(): skip = true)
	bar.visible = true
	var req := HTTPRequest.new()
	req.use_threads = true
	req.download_file = part
	req.download_chunk_size = 262144
	add_child(req)
	var out := []
	req.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, _b: PackedByteArray): out.append_array([result, code]))
	# 檔名帶版本代碼：網站的快取不會拿舊檔充數；代碼來自驗過簽章的清單
	var why := "" if req.request(base + "pack-%d.pck" % m.code, ["Accept-Encoding: identity"]) == OK else "連不上"
	var last := 0
	var idle := 0.0
	while why == "" and out.is_empty():
		var before := Time.get_ticks_msec()
		await get_tree().process_frame
		var n := req.get_downloaded_bytes()
		idle = 0.0 if n != last else idle + (Time.get_ticks_msec() - before) / 1000.0
		last = n
		say("下載新版 %s（%.1f／%.1f MB）" % [m.get("name", ""), n / 1048576.0, mb])
		bar.value = 100.0 * n / m.size
		if skip: why = "取消下載"
		elif idle > STALL: why = "下載停住了"
	if why == "" and (out[0] != HTTPRequest.RESULT_SUCCESS or out[1] != 200): why = "下載中斷（%d／%d）" % out
	if why != "": req.cancel_request()
	req.free()   # 要先放掉，下載的檔案才會關起來
	if why != "":
		DirAccess.remove_absolute(part)
		return why
	return Store.install(part, signed, m)

# ---------------- 畫面 ----------------
func build_ui() -> void:
	get_tree().root.content_scale_factor = maxf(0.6, get_tree().root.size.y / 600.0)
	var bg := ColorRect.new()
	bg.color = Color(0.06, 0.06, 0.08)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	var box := VBoxContainer.new()
	box.position = Vector2(24, 40)
	box.add_theme_constant_override("separation", 16)
	add_child(box)
	label = Label.new()
	label.add_theme_font_size_override("font_size", 24)
	box.add_child(label)
	bar = ProgressBar.new()
	bar.custom_minimum_size = Vector2(560, 28)
	bar.visible = false
	box.add_child(bar)
	row = HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	box.add_child(row)

func say(t: String) -> void: label.text = t

func button(t: String, cb: Callable) -> void:
	var b := Button.new()
	b.text = t
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(160, 64)
	b.add_theme_font_size_override("font_size", 24)
	b.pressed.connect(cb)
	row.add_child(b)
