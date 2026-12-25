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

const EDGE := Color("3a372f")      # 分隔線、量表的框

static var theme: Theme
static var latin: FontFile
static var kai: FontFile
static var fat: FontVariation      # 粗體：標題、數字
static var spaced := {}            # 拉開字距的字型：[間隔, 粗體] → 字型

static func root() -> Window: return (Engine.get_main_loop() as SceneTree).root

# 每個場景的 _ready 第一行呼叫：字型、樣式、介面放大倍數
static func _static_init() -> void:   # 字型要在任何介面節點建好之前就準備好
	latin = load("res://pack/zc-latin.woff2")
	kai = load("res://pack/zc-kai.woff2")
	latin.fallbacks = [kai, load("res://boot/ui_font.tres")]   # 楷體只收錄用到的字；沒有的字用手機內建的
	var thick := FontVariation.new()
	thick.base_font = kai
	thick.variation_embolden = 0.7
	fat = FontVariation.new()
	fat.base_font = latin
	fat.variation_opentype = {"wght": 750}
	fat.fallbacks = [thick, load("res://boot/ui_font.tres")]

static func setup() -> void:
	var w := root()
	if theme == null:
		theme = make_theme()
		w.size_changed.connect(fit)
	w.theme = theme
	fit()
	Opts.apply()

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
	t.default_font = latin
	t.default_font_size = 15
	t.set_color("font_color", "Label", INK)
	t.set_color("font_color", "Button", INK)
	t.set_color("font_hover_color", "Button", INK)
	t.set_color("font_pressed_color", "Button", GOLD)
	t.set_color("font_disabled_color", "Button", Color(INK, 0.32))
	for k: String in ["normal", "hover"]: t.set_stylebox(k, "Button", skin())
	t.set_stylebox("pressed", "Button", Plate.new(Color("1a1b18"), Color("24251f"), GOLD))
	t.set_stylebox("disabled", "Button", Plate.new(Color("191a17"), Color("0d0e0c"), Color("3a3832"), Vector2(12, 5), 9.0, 0.5, 0.3))
	t.set_stylebox("panel", "PanelContainer", panel())
	var none := StyleBoxEmpty.new()
	for k: String in ["VScrollBar", "HScrollBar"]:
		var g := StyleBoxFlat.new()
		g.bg_color = Color("5a574e", 0.7)
		g.set_corner_radius_all(2)
		g.content_margin_left = 2
		g.content_margin_right = 2
		for n: String in ["grabber", "grabber_highlight", "grabber_pressed"]: t.set_stylebox(n, k, g)
		t.set_stylebox("scroll", k, none)
	return t

static func skin(line := Color("5a574e")) -> Plate: return Plate.new(Color("2b2c27"), Color("121310"), line)   # 一般按鈕
static func panel(line := LINE) -> Plate: return Plate.new(Color("1b1a16", 0.97), Color("090908", 0.98), line, Vector2(18, 13), 16.0, 0.45)   # 卡片、下拉

static func gold(b: Button) -> Button:   # 主要的那顆鈕：金框金字
	b.add_theme_stylebox_override("normal", skin(GOLD))
	b.add_theme_stylebox_override("hover", skin(GOLD))
	b.add_theme_color_override("font_color", GOLD)
	b.add_theme_color_override("font_hover_color", GOLD)
	return b

static func lit(b: Button, on: bool) -> void:   # 分頁、開關：選到的金框金字，沒選到的恢復原樣
	if on: gold(b)
	else:
		for k: String in ["normal", "hover"]: b.remove_theme_stylebox_override(k)
		for k: String in ["font_color", "font_hover_color"]: b.remove_theme_color_override(k)

static func wide(space: int, thick := true) -> Font:   # 拉開字距
	var k := [space, thick]
	if not spaced.has(k):
		var f := FontVariation.new()
		f.base_font = fat if thick else latin
		f.spacing_glyph = space
		spaced[k] = f
	return spaced[k]

static func title(text: String, size: int, space: int, col := GOLD, thick := true) -> Label:
	var l := label(text, size, col)
	l.add_theme_font_override("font", wide(space, thick))
	return pure(l)

static func strong(l: Label) -> Label:   # 粗體
	l.add_theme_font_override("font", fat)
	return l

static func pure(l: Label) -> Label:   # 玩家取的名字有楷體沒收錄的字：整句都用手機內建的字型，不要一半一半
	if odd(l.text): l.add_theme_font_override("font", load("res://boot/ui_font.tres"))
	return l

static func odd(t: String) -> bool:   # 只看中文字：①② 這類符號混著沒差
	var ts := TextServerManager.get_primary_interface()   # Font.has_char 會連後備字型一起問，這裡只問我們自己帶的兩份
	for c in t: if c.unicode_at(0) >= 0x3400 and c.unicode_at(0) < 0xff00 and not ts.font_has_char(latin.get_rids()[0], c.unicode_at(0)) and not ts.font_has_char(kai.get_rids()[0], c.unicode_at(0)): return true
	return false

static func name_font(text: String) -> Font: return load("res://boot/ui_font.tres") if odd(text) else fat

static func rule() -> ColorRect:   # 橫的分隔線
	var c := ColorRect.new()
	c.color = EDGE
	c.custom_minimum_size.y = 1
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

static func gauge(c: CanvasItem, r: Rect2, k: float, col: Color) -> void:   # 量表：暗槽、細框、上亮下暗的顏色
	c.draw_rect(r, Color(0.035, 0.034, 0.03, 0.85))
	var f := Rect2(r.position, Vector2(r.size.x * clampf(k, 0.0, 1.0), r.size.y))
	if f.size.x > 0.5:
		var hi := col.lightened(0.18)
		var lo := col.darkened(0.28)
		c.draw_polygon([f.position, Vector2(f.end.x, f.position.y), f.end, Vector2(f.position.x, f.end.y)], [hi, hi, lo, lo])
	c.draw_rect(r.grow(0.5), Color("4a473e"), false, 1.0)

static func shadowed(c: CanvasItem, f: Font, at: Vector2, t: String, px: int, col: Color, align := HORIZONTAL_ALIGNMENT_LEFT, w := -1.0) -> void:   # 直接畫在遊戲畫面上的字：黑邊
	c.draw_string_outline(f, at, t, align, w, px, 5, Color(0, 0, 0, 0.75))
	c.draw_string(f, at, t, align, w, px, col)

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

static func backdrop(solid: bool) -> TextureRect:   # 整頁的底：左上微微亮的暗面。遊戲中的頁面透一點，看得到後面
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.colors = [Color("1d1b15", 1.0 if solid else 0.96), Color("060605", 1.0 if solid else 0.95)]
	g.fill = GradientTexture2D.FILL_RADIAL
	g.fill_from = Vector2(0.3, 0.15)
	g.fill_to = Vector2(1.05, 0.9)
	g.width = 256
	g.height = 128
	var t := TextureRect.new()
	t.texture = g
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	t.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return t

# 整頁的骨架：底、標題列、分隔線、內容。回傳放內容的地方；左右避開瀏海
static func page(host: Control, title_text: String, extra: Array, close: Callable, out := "關閉", solid := false) -> VBoxContainer:
	host.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	host.add_child(backdrop(solid))
	var v := VBoxContainer.new()
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_theme_constant_override("separation", 0)
	host.add_child(v)
	var m := safe()
	var h := HBoxContainer.new()
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_theme_constant_override("separation", 10)
	h.add_child(title(title_text, 18, 3))
	var gap := Control.new()
	gap.custom_minimum_size.x = 4
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(gap)
	for c: Control in extra: h.add_child(c)
	var b := button(out, close, 14)
	b.custom_minimum_size = Vector2(72, 34)
	h.add_child(b)
	for t: Array in [[h, 6, 7], [null, 0, 0], [VBoxContainer.new(), 10, 10]]:
		if t[0] == null:
			v.add_child(rule())
			continue
		var box := MarginContainer.new()
		box.mouse_filter = Control.MOUSE_FILTER_IGNORE
		box.add_theme_constant_override("margin_left", int(16 + m.x))
		box.add_theme_constant_override("margin_right", int(16 + m.z))
		box.add_theme_constant_override("margin_top", int(t[1] + (m.y if t[0] == h else 0.0)))
		box.add_theme_constant_override("margin_bottom", int(t[2] + (m.w if t[0] != h else 0.0)))
		box.add_child(t[0])
		v.add_child(box)
		if t[0] != h:
			box.size_flags_vertical = Control.SIZE_EXPAND_FILL
			t[0].mouse_filter = Control.MOUSE_FILTER_IGNORE
			t[0].add_theme_constant_override("separation", 8)
			return t[0]
	return null

static func version() -> String:
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json")) if FileAccess.file_exists("res://build_info.json") else null
	return "版本 %s・%d" % [d.name, d.code] if d is Dictionary else "雲端開發中"

static func spring() -> Control:   # 把後面的東西推到右邊
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

static func picture(path: String) -> TextureRect:   # 鋪滿、切掉多的
	var t := TextureRect.new()
	t.texture = load(path)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t

# 道具的圖：有圖示就等比縮放放中間，沒有的寫名字
static func draw_item(c: CanvasItem, r: Rect2, id: String, font: Font) -> void:
	var t := Items.icon(id)
	if t:
		var k := minf(r.size.x / t.get_width(), r.size.y / t.get_height())
		var s := t.get_size() * k
		c.draw_texture_rect(t, Rect2(r.position + (r.size - s) / 2, s), false)
	else:
		var px := 12 if r.size.x >= 44.0 else 10
		var n := title_lines(Items.title(id), maxi(2, int(r.size.x / (px + 1.0))))
		var y := r.position.y + r.size.y / 2 - n.size() * (px + 3) / 2.0 + px
		for t2: String in n:
			c.draw_string(font, Vector2(r.position.x, y), t2, HORIZONTAL_ALIGNMENT_CENTER, r.size.x, px, Color("cfc8b8"))
			y += px + 3

static func title_lines(t: String, n: int) -> PackedStringArray:   # 名字照一行幾個字切開，最多三行；每行盡量一樣長
	var rows := clampi(ceili(t.length() / float(n)), 1, 3)
	var each := ceili(t.length() / float(rows))
	var out := PackedStringArray()
	for i in rows: out.append(t.substr(i * each, each))
	return out

class Bar extends Control:   # 一條量表
	var k := 0.0
	var col := GOLD
	func _init(part: float, c: Color, w: float, h := 7.0) -> void:
		k = part
		col = c
		custom_minimum_size = Vector2(w, h)
		mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void: Ui.gauge(self, Rect2(Vector2.ZERO, size), k, col)

class Ruler extends Control:   # 屬性的刻度尺：金色＝目前點數，紅色三角＝位置
	var n := 0
	var top := 10
	func _init(v: int, r: int) -> void:
		n = v
		top = r
		custom_minimum_size = Vector2(120, 20)
		mouse_filter = MOUSE_FILTER_IGNORE
	func put(v: int) -> void:
		n = v
		queue_redraw()
	func _draw() -> void:
		var w := size.x - 10.0
		var y := size.y / 2 + 3.0
		for i in top + 1:
			var big := i % 5 == 0
			draw_rect(Rect2(5 + w * i / top - 0.5, y - (7 if big else 4), 1, 7 if big else 4), Color("a8a28f") if big else Color("6b675c"))
		draw_rect(Rect2(5, y, w, 1), Color("6b675c"))
		var x := 5 + w * n / top
		draw_rect(Rect2(5, y - 1, x - 5, 3), GOLD)
		draw_colored_polygon([Vector2(x, y - 1), Vector2(x - 5, y - 9), Vector2(x + 5, y - 9)], Color("d0503c"))

static func disc(c: CanvasItem, at: Vector2, r: float, pic: Texture2D, ring: Color, word := "") -> void:   # 圓的一張臉；沒有圖就寫名字的第一個字
	c.draw_circle(at, r + r * 0.09, Color(0, 0, 0, 0.6))
	if pic:
		var pts := PackedVector2Array()
		var uv := PackedVector2Array()
		var k := minf(1.0, float(pic.get_width()) / pic.get_height())   # 直的圖取上面那一段
		for i in 48:
			var v := Vector2.from_angle(TAU * i / 48.0)
			pts.append(at + v * r)
			uv.append(Vector2(0.5 + v.x * 0.5, k * 0.5 + (1.0 - k) * 0.12 + v.y * 0.5 * k))
		c.draw_colored_polygon(pts, Color.WHITE, uv, pic)
	else:
		c.draw_circle(at, r, ring.darkened(0.72))
		c.draw_string(name_font(word), at + Vector2(-r, r * 0.36), word.left(1), HORIZONTAL_ALIGNMENT_CENTER, r * 2.0, roundi(r), ring.lightened(0.3))
	c.draw_arc(at, r, 0.0, TAU, 64, ring, 1.5, true)

class Face extends Control:   # 圓形頭像
	var pic := Avatar.face()   # null＝沒有圖，寫名字的第一個字
	var word := ""
	var ring := GOLD
	func _init(d: float, c := GOLD) -> void:
		ring = c
		custom_minimum_size = Vector2(d, d)
		size = Vector2(d, d)
		mouse_filter = MOUSE_FILTER_IGNORE
		size_flags_vertical = SIZE_SHRINK_CENTER
	func _draw() -> void: Ui.disc(self, size / 2, size.x / 2, pic, ring, word)
	func fresh() -> void:   # 剛換了頭像
		pic = Avatar.face()
		queue_redraw()

class Pic extends Control:
	var id := ""
	func _init(item: String, size_px: Vector2) -> void:
		id = item
		custom_minimum_size = size_px
		size = size_px
		mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0, 0, 0, 0.4))
		if id != "": Ui.draw_item(self, Rect2(Vector2.ZERO, size).grow(-3), id, Ui.theme.default_font)
		draw_rect(Rect2(Vector2.ZERO, size), Color("625e53"), false, 1.0)
