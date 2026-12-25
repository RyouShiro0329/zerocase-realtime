extends Control
# 主選單：繼續、新的一局（先建立倖存者）、關閉，顯示版本與更新狀態。

var ask := Asker.new()
var create := CreateUi.new()

func _ready() -> void:
	Ui.setup()
	Sfx.ensure()
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	var bg := TextureRect.new()
	bg.texture = load("res://pack/cover.webp")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	bg.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(bg)
	var c := CenterContainer.new()
	c.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	c.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(c)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	c.add_child(box)
	for t: Array in [["ZeroCase · Chapter One", 13, Ui.MUTED], ["零號病例", 44, Ui.INK], ["旅館", 16, Ui.GOLD]]:
		var l := Ui.label(t[0], t[1], t[2])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		box.add_child(l)
	var s := Save.read()
	if s.is_empty(): box.add_child(big("進入旅館", create.open))
	else:
		box.add_child(big("繼續", func():
			Save.next = s
			start()))
		var sum := Ui.label(Save.summary(s), 12, Ui.MUTED)
		sum.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		box.add_child(sum)
		box.add_child(Ui.button("新的一局", func():
			if await ask.ask("新的一局", "建好角色、按下「開始」之後，這份存檔會被刪掉，不能復原：\n%s" % Save.summary(s), ["建立倖存者", "取消"]) == 0: create.open()))
	box.add_child(Ui.button("關閉", func(): get_tree().quit()))
	add_child(ask)
	create.done.connect(func():
		Save.remove()
		start())
	var v := Ui.label("%s\n%s" % [version(), Engine.get_meta("pack_status", "")], 10, Ui.MUTED)
	v.set_anchors_and_offsets_preset(PRESET_BOTTOM_LEFT)
	v.grow_vertical = GROW_DIRECTION_BEGIN
	v.position += Vector2(16 + Ui.safe().x, -8)
	add_child(v)
	add_child(create)
	# 真的畫出來一陣子才算開機成功。計時器掛在整個 App 上、不掛在選單：馬上點進遊戲也會確認
	if Engine.has_meta("pack_store"): get_tree().create_timer(0.5).timeout.connect(Callable(Engine.get_meta("pack_store"), "confirm"))
	for a in OS.get_cmdline_user_args():   # 雲端截圖
		if a.begins_with("--shot="):
			await get_tree().create_timer(1.0).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(a.substr(7))
			get_tree().quit()

func start() -> void: get_tree().change_scene_to_file("res://game/game.tscn")

func big(text: String, cb: Callable) -> Button:
	var b := Ui.button(text, cb, 18)
	b.custom_minimum_size = Vector2(200, 46)
	return b

static func version() -> String:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json")) if FileAccess.file_exists("res://build_info.json") else null
	return "版本 %s・%d" % [d.name, d.code] if d is Dictionary else "雲端開發中"

func _notification(what: int) -> void:
	if what != NOTIFICATION_WM_GO_BACK_REQUEST: return
	if create.visible: create.close()
	else: get_tree().quit()
