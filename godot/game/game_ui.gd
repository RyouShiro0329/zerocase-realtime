class_name GameUi
extends Control
# 遊戲中的介面：體力、目標、訊息、互動提示、清單與卡片、換樓層的黑幕。
signal picked(i: int)

var bar := ColorRect.new()
var goal := Ui.label("", 12, Color("bff0c8"), true)
var act := Ui.label("", 12, Ui.GOLD)
var act_box := PanelContainer.new()
var info := Ui.label("", 10, Color(Ui.INK, 0.5), true)
var log_box := VBoxContainer.new()
var black := ColorRect.new()
var black_text := Ui.label("", 16, Ui.MUTED)
var arrow := 0.0            # 目標在畫面上的哪個方向
var popup: Control
var acc := 0.0
var worst := 0.0
var left := MarginContainer.new()

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	black.color = Color.BLACK
	black.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	black.mouse_filter = MOUSE_FILTER_IGNORE
	black_text.set_anchors_and_offsets_preset(PRESET_CENTER)
	black_text.grow_horizontal = GROW_DIRECTION_BOTH
	black.add_child(black_text)
	bar.color = Color("d8c27a")
	goal.custom_minimum_size.x = 218
	goal.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	log_box.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	log_box.grow_horizontal = GROW_DIRECTION_BOTH
	log_box.grow_vertical = GROW_DIRECTION_BEGIN
	log_box.offset_bottom = -40
	log_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_theme_stylebox_override("panel", Ui.box(Color(0.024, 0.024, 0.02, 0.85), Color(Ui.GOLD, 0.7), 5.0))
	act_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_child(act)
	act_box.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	act_box.grow_horizontal = GROW_DIRECTION_BOTH
	act_box.grow_vertical = GROW_DIRECTION_BEGIN
	act_box.offset_bottom = -138
	act_box.visible = false
	info.set_anchors_and_offsets_preset(PRESET_TOP_LEFT)
	for c: Control in [bar, goal, info, log_box, act_box, black]: add_child(c)
	info.visible = not "--nofps" in OS.get_cmdline_user_args()
	place()
	get_tree().root.size_changed.connect(place)

func place() -> void:   # 避開手機的瀏海
	var s := Ui.safe()
	bar.position = Vector2(24 + s.x, 24 + s.y)
	goal.position = Vector2(48 + s.x, 38 + s.y)
	info.position = Vector2(24 + s.x, 4 + s.y)

func _draw() -> void:
	draw_rect(Rect2(bar.position - Vector2.ONE, Vector2(152, 8)), Color(1, 1, 1, 0.14))
	if goal.text == "": return
	var c := goal.position + Vector2(-14, 9)
	var a := Vector2.from_angle(arrow)
	draw_colored_polygon([c + a * 8, c + a.rotated(2.5) * 7, c - a * 2.5, c + a.rotated(-2.5) * 7], Color("bff0c8"))

func tick(dt: float, stamina: float, winded: bool) -> void:
	bar.size = Vector2(150.0 * stamina / 100.0, 6)
	bar.color = Ui.RED if winded else Color("d8c27a")
	queue_redraw()
	worst = maxf(worst, dt)
	acc += dt
	if acc < 1.0: return
	info.text = "每秒 %d 張・最慢 %.0f 毫秒" % [Engine.get_frames_per_second(), worst * 1000.0]
	acc = 0.0
	worst = 0.0

func say(text: String, col := Ui.INK) -> void:   # 下方的訊息，最多留 4 行，慢慢淡掉
	var l := Ui.label(text, 13, col, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = 420
	log_box.add_child(l)
	if log_box.get_child_count() > 4: log_box.get_child(0).free()
	var t := l.create_tween()
	t.tween_interval(4.0 + text.length() * 0.06)
	t.tween_property(l, "modulate:a", 0.0, 1.0)
	t.tween_callback(l.queue_free)

func hint(text: String) -> void:
	act.text = text
	act_box.visible = text != ""
	act_box.reset_size()

# 跳出來的清單或卡片，等玩家選。回傳選了第幾個；按旁邊空白或返回鍵是 -1
func ask(title: String, body: String, options: Array, cancel := true) -> int:
	close()
	popup = ColorRect.new()
	popup.color = Color(0, 0, 0, 0.55)
	popup.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(popup)
	if cancel: popup.gui_input.connect(func(e: InputEvent): if e is InputEventMouseButton and e.pressed: picked.emit(-1))
	var c := CenterContainer.new()
	c.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	c.mouse_filter = MOUSE_FILTER_IGNORE
	popup.add_child(c)
	var p := PanelContainer.new()
	p.custom_minimum_size.x = 340
	c.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	p.add_child(v)
	v.add_child(Ui.label(title, 18, Ui.GOLD))
	if body != "":
		var l := Ui.label(body, 15)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 380
		v.add_child(l)
	for i in options.size(): v.add_child(Ui.button(options[i], func(): picked.emit(i)))
	var got: int = await picked
	close()
	return got

func close() -> void:
	if popup: popup.queue_free()
	popup = null

func fade(on: bool, sec := 0.35) -> void:
	black.mouse_filter = MOUSE_FILTER_STOP if on else MOUSE_FILTER_IGNORE
	if sec <= 0.0:
		black.modulate.a = 1.0 if on else 0.0
		return
	var t := create_tween()
	t.tween_property(black, "modulate:a", 1.0 if on else 0.0, sec)
	await t.finished
