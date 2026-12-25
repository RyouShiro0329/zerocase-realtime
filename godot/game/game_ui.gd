class_name GameUi
extends Asker
# 遊戲中的介面：體力、目標、訊息、互動提示、換樓層的黑幕。清單與卡片在 asker.gd。

var bar := ColorRect.new()
var goal := Ui.label("", 12, Color("bff0c8"), true)
var act := Ui.label("", 12, Ui.GOLD)
var act_box := PanelContainer.new()
var info := Ui.label("", 10, Color(Ui.INK, 0.5), true)
var log_box := VBoxContainer.new()
var black := ColorRect.new()
var black_text := Ui.label("", 16, Ui.MUTED)
var arrow := 0.0            # 目標在畫面上的哪個方向
var acc := 0.0
var worst := 0.0
var progress := -1.0         # 翻找的進度 0～1；負的＝不畫
var on := true               # 左上角的體力、目標要不要畫（看背包時收起來）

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
	if progress >= 0.0:
		var c := Vector2(size.x / 2 - 70, size.y * 0.58)
		draw_rect(Rect2(c, Vector2(140, 6)), Color(1, 1, 1, 0.18))
		draw_rect(Rect2(c, Vector2(140 * progress, 6)), Color("e6e0d4"))
	if not on: return
	draw_rect(Rect2(bar.position - Vector2.ONE, Vector2(152, 8)), Color(1, 1, 1, 0.14))
	if goal.text == "": return
	var at := goal.position + Vector2(-14, 9)
	var a := Vector2.from_angle(arrow)
	draw_colored_polygon([at + a * 8, at + a.rotated(2.5) * 7, at - a * 2.5, at + a.rotated(-2.5) * 7], Color("bff0c8"))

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

func hud(show_it: bool) -> void:
	if on == show_it: return
	on = show_it
	bar.visible = on
	goal.visible = on
	info.visible = on and not "--nofps" in OS.get_cmdline_user_args()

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

func fade(on: bool, sec := 0.35) -> void:
	black.mouse_filter = MOUSE_FILTER_STOP if on else MOUSE_FILTER_IGNORE
	if sec <= 0.0:
		black.modulate.a = 1.0 if on else 0.0
		return
	var t := create_tween()
	t.tween_property(black, "modulate:a", 1.0 if on else 0.0, sec)
	await t.finished
