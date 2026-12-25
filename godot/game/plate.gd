class_name Plate
extends StyleBox
# 按鈕、面板的底（照舊版 tpl.html 的 --btn、--panel）：上下漸層、往內暗下去的邊、細框、底下的影子。可以加一條比較粗的色邊。
var top := Color("292a26")
var bottom := Color("111210")
var line := Color("5a574e")
var inner := 9.0        # 往內暗下去多深（介面單位）
var dark := 0.62        # 最邊緣有多暗
var drop := 0.6         # 底下影子多濃，0＝沒有
var edge := Color(0, 0, 0, 0)   # 粗色邊
var side := SIDE_TOP
var frame := StyleBoxFlat.new()

func _init(a: Color, b: Color, l: Color, pad := Vector2(12, 5), deep := 9.0, d := 0.62, shade := 0.6) -> void:
	top = a
	bottom = b
	line = l
	inner = deep
	dark = d
	drop = shade
	content_margin_left = pad.x
	content_margin_right = pad.x
	content_margin_top = pad.y
	content_margin_bottom = pad.y
	frame.set_border_width_all(1)
	frame.set_corner_radius_all(3)
	frame.bg_color = b
	frame.border_color = l
	frame.shadow_color = Color(0, 0, 0, drop)
	frame.shadow_size = 5 if drop > 0.0 else 0
	frame.shadow_offset = Vector2(0, 2)

func bar(c: Color, s: Side) -> Plate:   # 加一條粗色邊
	edge = c
	side = s
	return self

func _draw(ci: RID, r: Rect2) -> void:
	frame.draw_center = true
	frame.draw(ci, r)
	var q := r.grow(-1.0)
	var a := q.position
	var b := Vector2(q.end.x, a.y)
	var c := q.end
	var d := Vector2(a.x, c.y)
	RenderingServer.canvas_item_add_polygon(ci, [a, b, c, d], [top, top, bottom, bottom])
	var n := minf(inner, minf(q.size.x, q.size.y) / 2.0)
	if n > 0.0 and dark > 0.0:
		var e := [a, b, c, d]
		var i := [a + Vector2(n, n), b + Vector2(-n, n), c - Vector2(n, n), d + Vector2(n, -n)]
		var on := Color(0, 0, 0, dark)
		var off := Color(0, 0, 0, 0)
		for k in 4: RenderingServer.canvas_item_add_polygon(ci, [e[k], e[(k + 1) % 4], i[(k + 1) % 4], i[k]], [on, on, off, off])
	if edge.a > 0.0: RenderingServer.canvas_item_add_rect(ci, Rect2(r.position, Vector2(r.size.x, 2) if side == SIDE_TOP else Vector2(2, r.size.y)), edge)
	frame.draw_center = false
	var s := frame.shadow_size   # 影子只畫一次
	frame.shadow_size = 0
	frame.draw(ci, r)
	frame.shadow_size = s
