class_name Ui
# 介面的共同樣式（照舊版 tpl.html：近黑底、米白字、暗金強調、細框 3px 圓角；全字庫正楷體＋Source Serif 4）。
# 排版單位照舊版：以 800×380 的畫面為準，依手機大小等比放大。
const INK := Color("d9d5ca")
const MUTED := Color("89877f")
const LINE := Color("4c4a43")
const GOLD := Color("c8ad70")
const RED := Color("c86a63")
const OK := Color("8fbf98")
const WARN := Color("e0a46a")

static var theme: Theme

static func root() -> Window: return (Engine.get_main_loop() as SceneTree).root

# 每個場景的 _ready 第一行呼叫：字型、樣式、介面放大倍數
static func setup() -> void:
	var w := root()
	if theme == null:
		theme = make_theme()
		w.size_changed.connect(fit)
	w.theme = theme
	fit()

static func fit() -> void:
	var w := root()
	w.content_scale_factor = clampf(minf(w.size.x / 800.0, w.size.y / 380.0), 0.7, 6.0)

static func screen() -> Vector2: return Vector2(root().size) / root().content_scale_factor

# 手機的瀏海、圓角：左右各要留多少（介面單位）
static func safe() -> Vector4:   # 左、上、右、下
	if OS.get_name() != "Android": return Vector4.ZERO
	var r := DisplayServer.get_display_safe_area()
	var k := root().content_scale_factor
	var s := root().size
	return Vector4(maxf(0, r.position.x), maxf(0, r.position.y), maxf(0, s.x - r.end.x), maxf(0, s.y - r.end.y)) / k

static func box(bg: Color, line: Color, pad := 8.0, radius := 3) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = line
	s.set_border_width_all(1)
	s.set_corner_radius_all(radius)
	s.content_margin_left = pad * 1.5
	s.content_margin_right = pad * 1.5
	s.content_margin_top = pad * 0.6
	s.content_margin_bottom = pad * 0.6
	return s

static func make_theme() -> Theme:
	var t := Theme.new()
	var latin: FontFile = load("res://pack/zc-latin.woff2")
	var kai: FontFile = load("res://pack/zc-kai.woff2")
	latin.fallbacks = [kai, load("res://boot/ui_font.tres")]   # 楷體只收錄用到的字；沒有的字用手機內建的
	t.default_font = latin
	t.default_font_size = 15
	t.set_color("font_color", "Label", INK)
	t.set_color("font_color", "Button", INK)
	t.set_color("font_hover_color", "Button", INK)
	t.set_color("font_pressed_color", "Button", GOLD)
	t.set_color("font_disabled_color", "Button", Color(INK, 0.35))
	t.set_stylebox("normal", "Button", box(Color("1c1d1a"), Color("5a574e")))
	t.set_stylebox("hover", "Button", box(Color("1c1d1a"), Color("5a574e")))
	t.set_stylebox("pressed", "Button", box(Color("292a26"), GOLD))
	t.set_stylebox("disabled", "Button", box(Color("121311"), LINE))
	t.set_stylebox("panel", "PanelContainer", box(Color(0.05, 0.05, 0.045, 0.95), LINE, 14.0))
	return t

static func label(text: String, size := 15, col := INK, outline := false) -> Label:
	var l := Label.new()
	l.text = text
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	if outline:
		l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
		l.add_theme_constant_override("outline_size", 5)
	return l

static func button(text: String, cb: Callable, size := 16) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(120, 38)
	b.add_theme_font_size_override("font_size", size)
	b.pressed.connect(func():
		Sfx.play("click", 0.5)
		cb.call())
	return b

static func text(t: String, size := 14, col := INK) -> Label:   # 會自動換行的字
	var l := label(t, size, col)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l

static func page() -> StyleBoxFlat:   # 整頁的底（背包、拾取清單），左右避開瀏海
	var s := box(Color(0.055, 0.052, 0.044, 0.94), Color(0, 0, 0, 0), 0.0, 0)
	var m := safe()
	s.content_margin_left = 18 + m.x
	s.content_margin_right = 18 + m.z
	s.content_margin_top = 10 + m.y
	s.content_margin_bottom = 12 + m.w
	return s

static func head(title: String, extra: Control, close: Callable, out := "關閉") -> HBoxContainer:   # 整頁的標題列：名稱、說明、關閉
	var h := HBoxContainer.new()
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_theme_constant_override("separation", 14)
	h.add_child(label(title, 20, GOLD))
	extra.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(extra)
	h.add_child(button(out, close, 15))
	return h

# 道具的圖：有圖示就等比縮放放中間，沒有的寫名字
static func draw_item(c: CanvasItem, r: Rect2, id: String, font: Font) -> void:
	var t := Items.icon(id)
	if t:
		var k := minf(r.size.x / t.get_width(), r.size.y / t.get_height())
		var s := t.get_size() * k
		c.draw_texture_rect(t, Rect2(r.position + (r.size - s) / 2, s), false)
	else: c.draw_multiline_string(font, r.position + Vector2(3, 13), Items.title(id), HORIZONTAL_ALIGNMENT_LEFT, r.size.x - 6, 11, 3, Color("cfc8b8"), TextServer.BREAK_GRAPHEME_BOUND | TextServer.BREAK_MANDATORY)

class Bar extends Control:   # 一條量表
	var k := 0.0
	var col := GOLD
	func _init(part: float, c: Color, w: float) -> void:
		k = clampf(part, 0.0, 1.0)
		col = c
		custom_minimum_size = Vector2(w, 7)
		mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(1, 1, 1, 0.12))
		draw_rect(Rect2(0, 0, size.x * k, size.y), col)

class Ruler extends Control:   # 屬性的刻度尺：金色＝目前點數，紅色三角＝位置
	var n := 0
	var top := 10
	func _init(v: int, r: int) -> void:
		n = v
		top = r
		custom_minimum_size = Vector2(130, 20)
		mouse_filter = MOUSE_FILTER_IGNORE
	func put(v: int) -> void:
		n = v
		queue_redraw()
	func _draw() -> void:
		var w := size.x - 8.0
		draw_rect(Rect2(4, 9, w, 5), Color(1, 1, 1, 0.1))
		draw_rect(Rect2(4, 9, w * n / top, 5), GOLD)
		for i in top + 1: draw_rect(Rect2(4 + w * i / top - 0.5, 14, 1, 5 if i % 5 == 0 else 3), LINE)
		var x := 4 + w * n / top
		draw_colored_polygon([Vector2(x, 9), Vector2(x - 4, 2), Vector2(x + 4, 2)], RED)

class Pic extends Control:
	var id := ""
	func _init(item: String, size_px: Vector2) -> void:
		id = item
		custom_minimum_size = size_px
		size = size_px
		mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0, 0, 0, 0.35))
		Ui.draw_item(self, Rect2(Vector2.ZERO, size).grow(-3), id, Ui.theme.default_font)
		draw_rect(Rect2(Vector2.ZERO, size), Color("625e53"), false, 1.0)
