class_name BagGrid
extends Control
# 背包的格子：畫圖示、數量、「裝備中」。自己不處理點按，由背包頁、拾取清單問 item_at()。
var bag: Bag
var cell := 62.0
var big := 62.0          # 排數少的時候一格多大；排數多就縮小，整個背包放得進一頁
var tall := INF          # 最多可以多高
var gap := 5.0
var sel := {}            # 選到的那一格
var hot := {}            # 拖曳時指著的那一格
var font: Font

func _init(b: Bag, size_px: float, space := 5.0) -> void:
	bag = b
	big = size_px
	gap = space
	font = Ui.theme.default_font
	mouse_filter = MOUSE_FILTER_PASS
	refresh()

func refresh() -> void:
	cell = minf(big, floorf((tall + gap) / bag.rows - gap))
	custom_minimum_size = Vector2(bag.cols, bag.rows) * (cell + gap) - Vector2(gap, gap)
	queue_redraw()

func rect_of(p: Dictionary) -> Rect2: return Rect2(Vector2(p.c, p.r) * (cell + gap), Vector2(p.w * (cell + gap) - gap, cell))

func item_at(pos: Vector2) -> Dictionary:
	for p in bag.layout(): if rect_of(p).grow(gap / 2).has_point(pos): return p.it
	return {}

func _draw() -> void:
	var used := {}
	for p in bag.layout():
		var r := rect_of(p)
		for k: int in p.w: used[Vector2i(p.c + k, p.r)] = true
		var eq := bag.equipped(p.it.id)
		var on := is_same(p.it, sel) or is_same(p.it, hot)
		draw_rect(r, Color(0, 0, 0, 0.35))
		Ui.draw_item(self, r.grow(-2), p.it.id, font)
		draw_rect(r, Ui.GOLD if on else Color("a8554a") if eq else Color("4a473e"), false, 2.0 if on else 1.0)
		var badge := "%d/%d" % [bag.mags.get(p.it.id, 0), Items.wpn[p.it.id].cap] if Items.gun(p.it.id) else "×%d" % p.it.n if Items.defs[p.it.id].stack > 1 else ""
		if badge != "":
			var at := r.end - Vector2(font.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x + 4, 4)
			draw_string_outline(font, at, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 4, Color.BLACK)
			draw_string(font, at, badge, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color.WHITE)
		if eq:
			draw_rect(Rect2(r.position, Vector2(38, 13)), Color("8c3a2e"))
			draw_string(font, r.position + Vector2(4, 10), "裝備中", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color.WHITE)
	for y in bag.rows: for x in bag.cols:
		if not used.has(Vector2i(x, y)): draw_rect(Rect2(Vector2(x, y) * (cell + gap), Vector2(cell, cell)), Color("2c2a25"), false, 1.0)
