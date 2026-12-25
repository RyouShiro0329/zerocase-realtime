extends Control
# 開機場景：檢查更新 → 有新版就問，按「更新」才下載 → 掛上內容包 → 進遊戲。這時還沒載入任何遊戲內容，所以下載完直接就是新版，不用重新啟動。
# 規則在 pack_store.gd；這裡只有流程、網路和畫面。任何一步失敗都照常進遊戲（用上一份，再不行用 APK 內附的）。
# 不能用 class_name 或 autoload：在掛內容包之前就載入的腳本，之後換不掉。
# 雲端測試參數（寫在 -- 後面）：--update-base=網址 改連本機的假網站（電腦上要加這個才會檢查更新）、--auto-update 不等人按，直接更新。

const Store := preload("res://boot/pack_store.gd")
const MAIN := "res://game/menu.tscn"
const STALL := 15.0                # 下載超過這麼久沒有進度就放棄

var base := Store.BASE
var head: Label                    # 金色那一行：現在在做什麼
var label: Label                   # 底下的說明
var bar: Control
var part := 0.0                    # 下載進度 0～1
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
	clear()
	say("正在打開遊戲…")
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
		say("有新版本，這次要重新安裝 App", "按「下載」用瀏覽器下載，下載完再按「安裝」。\n直接蓋過去裝，存檔會留著。")
		button("下載", func(): OS.shell_open(base + Store.APK), true)
		button("先玩舊版", func(): chosen.emit(false))
		await chosen
	elif j.do == "pack":
		say("有新版本", "%s・%.1f MB\n下載完直接進新版，不用重新安裝。" % [r.m.get("name", ""), r.m.size / 1048576.0])
		if not "--auto-update" in OS.get_cmdline_user_args():
			button("更新", func(): chosen.emit(true), true)
			button("先玩舊版", func(): chosen.emit(false))
			var yes: bool = await chosen
			clear()
			if not yes:
				notes.append("這次先不更新")
				return
		var why := await download(r.m, text)
		notes.append("下載完成" if why == "" else "更新失敗：" + why)

func download(m: Dictionary, signed: String) -> String:
	var file := "%s/%d.part" % [Store.dir, m.code]
	var mb: float = m.size / 1048576.0
	button("取消", func(): skip = true)
	bar.visible = true
	var req := HTTPRequest.new()
	req.use_threads = true
	req.download_file = file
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
		say("正在下載新版本", "%.1f／%.1f MB" % [n / 1048576.0, mb])
		part = float(n) / m.size
		bar.queue_redraw()
		if skip: why = "取消下載"
		elif idle > STALL: why = "下載停住了"
	if why == "" and (out[0] != HTTPRequest.RESULT_SUCCESS or out[1] != 200): why = "下載中斷（%d／%d）" % out
	if why != "": req.cancel_request()
	req.free()   # 要先放掉，下載的檔案才會關起來
	if why != "":
		DirAccess.remove_absolute(file)
		return why
	return Store.install(file, signed, m)

# ---------------- 畫面 ----------------
# 和主選單的封面同一個樣子、同一個位置（game/menu.gd 的 make_cover），接過去不會跳。字型、圖都自己帶：手機內建的字型沒有（），會變成方框。
# 改了這裡的字要重跑 tools/boot_font.py（只帶用到的字）。
const INK := Color("d9d5ca")
const DIM := Color("a8a090")
const GOLD := Color("c8ad70")

func fit() -> void:   # 同 game/ui.gd
	var w := get_tree().root
	w.content_scale_factor = clampf(minf(w.size.x / 800.0, w.size.y / 380.0), 0.7, 6.0)

func build_ui() -> void:
	fit()
	get_tree().root.size_changed.connect(fit)
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	var font: FontFile = load("res://boot/latin.woff2")
	var kai: FontFile = load("res://boot/kai.woff2")
	kai.set_script_support_override("Hani", true)   # 只剩幾十個字，Godot 會以為它不支援中文、改用手機內建的字型
	kai.set_script_support_override("Zyyy", true)   # 全形標點
	font.fallbacks = [kai, load("res://boot/ui_font.tres")]
	theme = Theme.new()
	theme.default_font = font
	var bg := TextureRect.new()
	bg.texture = load("res://boot/cover.webp")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(bg)
	var box := VBoxContainer.new()
	box.anchor_left = 0.5
	box.anchor_right = 0.5
	box.anchor_top = 0.5
	box.anchor_bottom = 0.5
	box.grow_horizontal = GROW_DIRECTION_BOTH
	box.offset_top = -124.0
	box.add_theme_constant_override("separation", 6)
	add_child(box)
	var mark := TextureRect.new()
	mark.texture = load("res://boot/mark.webp")
	mark.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	mark.custom_minimum_size = Vector2(66, 66)
	mark.size_flags_horizontal = SIZE_SHRINK_CENTER
	box.add_child(mark)
	text(box, "ZeroCase · Chapter One", 11, 2, Color("8b8779"))
	text(box, "零號病例", 44, 13, INK)
	head = text(box, "", 15, 2, GOLD)
	label = text(box, "", 13, 0, DIM)
	label.add_theme_constant_override("line_spacing", 5)
	bar = Control.new()
	bar.custom_minimum_size = Vector2(300, 14)
	bar.size_flags_horizontal = SIZE_SHRINK_CENTER
	bar.visible = false
	bar.draw.connect(func():
		var r := Rect2(0, 3, bar.size.x, 8)
		bar.draw_rect(r, Color(0.03, 0.03, 0.026, 0.9))
		bar.draw_rect(Rect2(0, 3, bar.size.x * clampf(part, 0.0, 1.0), 8), GOLD)
		bar.draw_rect(r.grow(0.5), Color("5a574e"), false, 1.0))
	box.add_child(bar)
	row = HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 12)
	var pad := MarginContainer.new()
	pad.add_theme_constant_override("margin_top", 6)
	pad.add_child(row)
	box.add_child(pad)

func text(box: Control, t: String, px: int, space: int, col: Color) -> Label:   # 字距只加在右邊：左邊補一樣寬才會置中
	var f := FontVariation.new()
	f.base_font = theme.default_font
	f.spacing_glyph = space
	var l := Label.new()
	l.text = t
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.6))
	l.add_theme_constant_override("outline_size", 4)
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", space)
	m.add_child(l)
	box.add_child(m)
	return l

func say(big: String, small := "") -> void:
	head.text = big
	label.text = small
	label.get_parent().visible = small != ""

func clear() -> void:
	bar.visible = false
	for b in row.get_children(): b.queue_free()

func button(t: String, cb: Callable, main := false) -> void:
	var b := Button.new()
	b.text = t
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(150, 48)
	b.add_theme_font_size_override("font_size", 17)
	for k: String in ["font_color", "font_hover_color", "font_pressed_color"]: b.add_theme_color_override(k, GOLD if main or k == "font_pressed_color" else INK)
	for k: String in ["normal", "hover", "pressed"]: b.add_theme_stylebox_override(k, Face.new(GOLD if main or k == "pressed" else Color("5a574e")))
	b.pressed.connect(cb)
	row.add_child(b)

class Face extends StyleBox:   # 按鈕的底，樣子同 game/plate.gd：上下漸層、往內暗下去的邊、細框
	var frame := StyleBoxFlat.new()
	func _init(line: Color) -> void:
		frame.draw_center = false
		frame.border_color = line
		frame.set_border_width_all(1)
		frame.set_corner_radius_all(3)
	func _draw(ci: RID, r: Rect2) -> void:
		var q := r.grow(-1.0)
		var o := [q.position, Vector2(q.end.x, q.position.y), q.end, Vector2(q.position.x, q.end.y)]
		var n := [o[0] + Vector2(9, 9), o[1] + Vector2(-9, 9), o[2] + Vector2(-9, -9), o[3] + Vector2(9, -9)]
		var a := Color("2b2c27")
		var b := Color("121310")
		RenderingServer.canvas_item_add_polygon(ci, o, [a, a, b, b])
		for k in 4: RenderingServer.canvas_item_add_polygon(ci, [o[k], o[(k + 1) % 4], n[(k + 1) % 4], n[k]], [Color(0, 0, 0, 0.62), Color(0, 0, 0, 0.62), Color(0, 0, 0, 0), Color(0, 0, 0, 0)])
		frame.draw(ci, r)
