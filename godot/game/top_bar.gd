class_name TopBar
extends Control
# 上方列（照 src/topbar.js，主人 2026-12-13 定案）：左邊地點、中間天空時鐘與天氣、右邊分類按鈕。還沒做的反灰，按了會說。
signal open(id: String)      # 按了哪一顆
const H := 46.0
const PART := {"dawn": "清晨", "day": "白天", "dusk": "黃昏", "night": "夜晚"}
var place := Ui.title("", 17, 1)
var sub := Ui.label("單人", 11, Ui.MUTED)
var sky := Arc.new()
var when := Ui.label("", 11, Color("9fb6d6"))
var wet := Rain.new()
var nav := {}
var high := H
var down := false          # 狀態下拉開著

func _init() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	for t: Array in [["map", "地圖"], ["quest", "任務"], ["memo", "備忘錄"], ["stat", "狀態"], ["equip", "裝備"], ["role", "角色"], ["set", "設定"]]:
		var b := Ui.button(t[1], open.emit.bind(t[0]), 12)
		b.custom_minimum_size = Vector2(0, 32)
		for k: String in ["normal", "hover", "pressed"]:   # 七顆要排得下：左右留少一點
			var s := Ui.skin(Ui.GOLD if k == "pressed" else Color("5a574e"))
			s.content_margin_left = 9
			s.content_margin_right = 9
			b.add_theme_stylebox_override(k, s)
		if t[0] in ["map", "quest", "memo"]: b.modulate.a = 0.38
		if t[0] == "stat":   # 往下展開的小三角（字型裡沒有這個字）
			for k: String in ["normal", "hover", "pressed"]: b.get_theme_stylebox(k).content_margin_right = 20
			b.draw.connect(func(): b.draw_colored_polygon([Vector2(b.size.x - 16, 14), Vector2(b.size.x - 8, 14), Vector2(b.size.x - 12, 19)], Ui.GOLD if down else Color("a8a28f")))
		nav[t[0]] = b

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_TOP_WIDE)
	var m := Ui.safe()
	high = H + m.y
	custom_minimum_size.y = high
	offset_bottom = high
	var h := HBoxContainer.new()
	h.mouse_filter = MOUSE_FILTER_IGNORE
	h.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	h.offset_left = 12 + m.x
	h.offset_right = -8 - m.z
	h.offset_top = m.y
	h.add_theme_constant_override("separation", 5)
	add_child(h)
	var a := VBoxContainer.new()
	a.alignment = BoxContainer.ALIGNMENT_CENTER
	a.add_theme_constant_override("separation", -3)
	a.custom_minimum_size.x = 128
	a.mouse_filter = MOUSE_FILTER_IGNORE
	a.add_child(place)
	a.add_child(sub)
	h.add_child(a)
	h.add_child(Ui.spring())
	var c := VBoxContainer.new()
	c.alignment = BoxContainer.ALIGNMENT_CENTER
	c.add_theme_constant_override("separation", -1)
	c.mouse_filter = MOUSE_FILTER_IGNORE
	sky.custom_minimum_size = Vector2(136, 20)
	when.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	c.add_child(sky)
	c.add_child(when)
	h.add_child(c)
	wet.custom_minimum_size = Vector2(34, 40)
	wet.size_flags_vertical = SIZE_SHRINK_CENTER
	h.add_child(wet)
	h.add_child(Ui.spring())
	for k: String in nav:
		nav[k].size_flags_vertical = SIZE_SHRINK_CENTER
		h.add_child(nav[k])

func _draw() -> void:
	var a := Color(0.024, 0.024, 0.02, 0.94)
	var b := Color(0.024, 0.024, 0.02, 0.78)
	draw_polygon([Vector2.ZERO, Vector2(size.x, 0), size, Vector2(0, size.y)], [a, a, b, b])
	draw_rect(Rect2(0, size.y - 1, size.x, 1), Color(0.333, 0.322, 0.282, 0.7))

static func part(h: float) -> String: return "dawn" if h >= 5.0 and h < 8.0 else "day" if h >= 8.0 and h < 17.0 else "dusk" if h >= 17.0 and h < 20.0 else "night"

func show_down(on: bool) -> void:
	if on == down: return
	down = on
	var b: Button = nav.stat
	(b.get_theme_stylebox("normal") as Plate).line = Ui.GOLD if on else Color("5a574e")
	(b.get_theme_stylebox("hover") as Plate).line = Ui.GOLD if on else Color("5a574e")
	if on: b.add_theme_color_override("font_color", Ui.GOLD)
	else: b.remove_theme_color_override("font_color")
	b.queue_redraw()

func tick(name: String, now: float, link := "單人") -> void:
	var h := Needs.hour(now)
	place.text = name
	sub.text = link
	when.text = "%s・%s" % [Needs.date(now).left(-6), PART[part(h)]]
	if absf(h - sky.hour) > 0.1:   # 太陽、月亮每 6 分鐘（現實 12 秒）才重畫一次
		sky.hour = h
		sky.queue_redraw()

class Arc extends Control:   # 粉筆線畫的天空：清晨在最左、正午在弧頂、入夜往右；午夜到天亮前月亮停在最右
	var hour := -1.0
	const CHALK := Color("c7c3b2")
	func _init() -> void: mouse_filter = MOUSE_FILTER_IGNORE
	func p(x: float, y: float) -> Vector2: return Vector2(x * size.x / 240.0, y * size.y / 34.0)
	func ln(a: Vector2, b: Vector2, k := 0.9) -> void: draw_line(a, b, Color(CHALK, k), 1.0, true)
	func _draw() -> void:
		var last := p(12, 27)
		for i in range(1, 45):
			var t := i / 44.0
			var q := p(lerpf(12, 228, t), 27.0 - 64.0 * t * (1.0 - t))
			if i % 2 == 0: ln(last, q, 0.38)
			last = q
		var c := p(24, 26)   # 左邊的雲
		draw_polyline([c + Vector2(-6, 3), c + Vector2(6, 3), c + Vector2(7, 1), c + Vector2(4, 0), c + Vector2(2, -3), c + Vector2(-1, -3), c + Vector2(-3, 0), c + Vector2(-6, 1), c + Vector2(-6, 3)], Color(CHALK, 0.55), 1.0, true)
		for s: Vector2 in [p(224, 26), p(234, 31)]:   # 右邊兩個十字
			ln(s - Vector2(0, 2), s + Vector2(0, 2), 0.55)
			ln(s - Vector2(2, 0), s + Vector2(2, 0), 0.55)
		var h := hour
		var k := 1.0 if h < 5.0 else (h - 5.0) / 14.0 if h < 12.0 else 0.5 + (h - 12.0) / 24.0
		var at := p(12.0 + 216.0 * k, 27.0 - 64.0 * k * (1.0 - k))
		if TopBar.part(h) == "night":
			var pts := PackedVector2Array()   # 月牙：大圓減掉右上方的小圓
			for i in 14: pts.append(at + Vector2.from_angle(deg_to_rad(lerpf(17.4, 262.2, i / 13.0))) * 4.6)
			for i in range(1, 10): pts.append(at + Vector2(2.6, -2.2) + Vector2.from_angle(deg_to_rad(lerpf(216.2, 63.5, i / 10.0))) * 4.0)
			draw_colored_polygon(pts, Color("d8d4c2"))
		else:
			var col := Color("e0a46a") if TopBar.part(h) == "dusk" else Color("e6dfc4")
			draw_circle(at, 3.2, col, false, 1.2, true)
			for i in 8: draw_line(at + Vector2.from_angle(TAU * i / 8.0) * 4.8, at + Vector2.from_angle(TAU * i / 8.0) * 6.4, col, 1.0, true)

class Rain extends Control:   # 天氣：外面一直在下雨
	func _init() -> void: mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		var c := Color("b9b5a6")
		var o := Vector2(size.x / 2, 11)
		draw_polyline([o + Vector2(-8, 4), o + Vector2(-9, 1), o + Vector2(-6, -2), o + Vector2(-4, -6), o + Vector2(1, -7), o + Vector2(5, -3), o + Vector2(8, -2), o + Vector2(9, 2), o + Vector2(7, 4), o + Vector2(-8, 4)], c, 1.2, true)
		for x: float in [-5.0, 0.0, 5.0]: draw_line(o + Vector2(x, 7), o + Vector2(x - 2, 11), c, 1.2, true)
		draw_string(Ui.theme.default_font, Vector2(0, 36), "下雨", HORIZONTAL_ALIGNMENT_CENTER, size.x, 11, c)
