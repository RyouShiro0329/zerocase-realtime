class_name Hud
extends CanvasLayer
# 每個畫面都有的右上角資訊：每秒張數、用哪一種渲染、顯示晶片，以及回選單的按鈕。
# 不做成自動載入（autoload）：那會在掛內容包之前就載入，更新換不掉。每個場景的 _ready 第一行呼叫 Hud.ensure()。
# 中文字用系統字型（ui_font.tres，安卓內建 Noto CJK）：實驗專案不放字型檔。

var info: Label
var back: Button
var frames: Array[Vector2] = []   # (時間, 這一張花的秒數)，留最近 10 秒
var acc := 0.0

static var one: Hud

static func root() -> Window: return (Engine.get_main_loop() as SceneTree).root

static func ensure() -> void:
	ui_scale()
	if is_instance_valid(one) or "--nohud" in OS.get_cmdline_user_args(): return   # --nohud：畫面比對用，張數每次都不同
	one = Hud.new()
	root().add_child.call_deferred(one)

func _ready() -> void:
	layer = 100
	get_tree().root.size_changed.connect(ui_scale)
	var box := VBoxContainer.new()
	box.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	box.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	box.offset_left = -560
	box.offset_right = -12
	box.offset_top = 12
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.alignment = BoxContainer.ALIGNMENT_BEGIN
	add_child(box)
	info = Label.new()
	info.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	info.add_theme_font_size_override("font_size", 20)
	info.add_theme_color_override("font_outline_color", Color.BLACK)
	info.add_theme_constant_override("outline_size", 6)
	box.add_child(info)
	back = Button.new()
	back.text = "回選單"
	back.focus_mode = Control.FOCUS_NONE
	back.size_flags_horizontal = Control.SIZE_SHRINK_END
	back.custom_minimum_size = Vector2(140, 56)
	back.add_theme_font_size_override("font_size", 24)
	back.visible = false
	back.pressed.connect(func(): get_tree().change_scene_to_file("res://menu.tscn"))
	box.add_child(back)

# 介面依螢幕高度放大（手機 1080 點高時約 1.8 倍），3D 畫面另外用 fit_view 維持整數倍放大
static func ui_scale() -> void:
	var w := root()
	w.content_scale_factor = maxf(0.6, w.size.y / 600.0)

# 低解析度子視窗：短邊約 pixn 個像素點，以實際螢幕像素整數倍放大（不受介面放大影響）
static func fit_view(vp: SubViewport, view: TextureRect, pixn: float) -> void:
	var w := root()
	var phys := Vector2(w.size)
	var k: int = maxi(1, roundi(minf(phys.x, phys.y) / pixn))
	vp.size = Vector2i(int(phys.x / k), int(phys.y / k))
	view.position = Vector2.ZERO
	view.size = Vector2(vp.size) * k / w.content_scale_factor

static func label(text: String) -> Label:
	var l := Label.new()
	l.text = text
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_size_override("font_size", 20)
	l.add_theme_color_override("font_outline_color", Color.BLACK)
	l.add_theme_constant_override("outline_size", 6)
	return l

static func button(parent: Control, text: String, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 52)
	b.add_theme_font_size_override("font_size", 22)
	b.pressed.connect(cb)
	parent.add_child(b)
	return b

static func renderer_name() -> String:
	var m := RenderingServer.get_current_rendering_method()
	return {"gl_compatibility": "相容模式", "mobile": "Mobile 渲染", "forward_plus": "Forward+"}.get(m, m)

func _process(dt: float) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	frames.append(Vector2(now, dt))
	while frames.size() > 0 and frames[0].x < now - 10.0: frames.pop_front()
	var cur := get_tree().current_scene
	back.visible = cur != null and cur.scene_file_path != "res://menu.tscn"
	acc += dt
	if acc < 0.5: return
	acc = 0.0
	var worst := 0.0
	for f in frames: worst = maxf(worst, f.y)
	var span := frames[-1].x - frames[0].x
	var avg := (frames.size() - 1) / span if span > 0.0 else 0.0
	info.text = "每秒 %d 張｜10 秒平均 %.1f｜最慢一張 %.0f 毫秒\n%s（%s）\n%s" % [Engine.get_frames_per_second(), avg, worst * 1000.0,
		renderer_name(), RenderingServer.get_current_rendering_driver_name(), RenderingServer.get_video_adapter_name()]
