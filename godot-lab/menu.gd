extends Control
# 實驗選單：選場景；切換下次開啟要用的渲染方式（相容模式／Mobile 渲染）。
# 渲染方式只能在開啟時決定：寫進 user://renderer.cfg（project.godot 的 project_settings_override 指向它），關掉 App 再開才生效。

const OVR := "user://renderer.cfg"

var note: Label

func _ready() -> void:
	Hud.ensure()
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var bg := ColorRect.new()
	bg.color = Color(0.06, 0.06, 0.08)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	var box := VBoxContainer.new()
	box.position = Vector2(24, 20)
	box.add_theme_constant_override("separation", 10)
	add_child(box)
	var title := Label.new()
	title.text = "零號病例 Godot 實驗（版本 %s）" % build_info()
	title.add_theme_font_size_override("font_size", 28)
	box.add_child(title)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	box.add_child(row)
	add_btn(row, "手電筒最小場景", func(): get_tree().change_scene_to_file("res://flashlight/main.tscn"))
	add_btn(row, "打光實驗", func(): get_tree().change_scene_to_file("res://lighting/main.tscn"))
	var row2 := HBoxContainer.new()
	row2.add_theme_constant_override("separation", 12)
	box.add_child(row2)
	add_btn(row2, "下次開啟用相容模式", func(): set_next("gl_compatibility"))
	add_btn(row2, "下次開啟用 Mobile 渲染", func(): set_next("mobile"))
	add_btn(row2, "關閉 App", func(): get_tree().quit())
	note = Label.new()
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	note.custom_minimum_size = Vector2(760, 0)
	note.add_theme_font_size_override("font_size", 20)
	box.add_child(note)
	show_note("")
	for a in OS.get_cmdline_user_args():   # 雲端截圖
		if a.begins_with("--shot="):
			await get_tree().create_timer(1.0).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(a.substr(7))
			get_tree().quit()
			return
	# 真的畫出來一陣子才算開機成功。計時器掛在整個 App 上、不掛在選單：馬上點進別的場景也會確認
	if Engine.has_meta("pack_store"): get_tree().create_timer(0.5).timeout.connect(Callable(Engine.get_meta("pack_store"), "confirm"))

func add_btn(parent: Control, text: String, cb: Callable) -> void:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 64)
	b.add_theme_font_size_override("font_size", 24)
	b.pressed.connect(cb)
	parent.add_child(b)

func next_method() -> String:
	var cf := ConfigFile.new()
	if cf.load(OVR) != OK: return "gl_compatibility"
	return cf.get_value("rendering", "renderer/rendering_method", "gl_compatibility")

func set_next(m: String) -> void:
	var cf := ConfigFile.new()
	for k in ["renderer/rendering_method", "renderer/rendering_method.mobile"]:
		cf.set_value("rendering", k, m)
	cf.save(OVR)
	show_note("已設定。按「關閉 App」，再從手機桌面重新開啟才會換過去（只切到背景不算）。")

func show_note(extra: String) -> void:
	var nm := {"gl_compatibility": "相容模式", "mobile": "Mobile 渲染"}
	note.text = "現在：%s。下次開啟：%s。\n%s\n開 Mobile 渲染後如果打不開或一直閃退：到手機的「設定 → 應用程式 → 零號病例 實驗 → 儲存空間 → 清除資料」，就會回到相容模式。\n更新：%s" % [
		Hud.renderer_name(), nm.get(next_method(), next_method()), extra, Engine.get_meta("pack_status", "沒有檢查")]

func build_info() -> String:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json")) if FileAccess.file_exists("res://build_info.json") else null
	return "%s・%d" % [d.name, d.code] if d is Dictionary else "雲端開發中"
