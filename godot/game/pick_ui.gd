class_name PickUi
extends PanelContainer
# 拾取清單（照 src/pickui.js）：左邊是身邊地上的東西，右邊是背包，最右邊是丟東西的地方。
# 點一下地上的東西＝撿；拖到背包裡的某一樣上＝互換；背包的東西拖到右邊（或左邊清單）＝丟在地上。清單太長時上下滑。
const ROW := 48.0
var loot: Loot
var grid: BagGrid
var list := Control.new()
var bin := Panel.new()
var cap := Ui.label("", 13, Ui.MUTED)
var rows: Array[Dictionary] = []
var off := 0.0           # 清單往上滑了多少
var press := {}          # {from: 起點, g / it, drag, scroll, at}
var ghost: Ui.Pic
var sig := ""

func _init(l: Loot) -> void:
	loot = l
	visible = false

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_theme_stylebox_override("panel", Ui.page())
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	add_child(v)
	v.add_child(Ui.head("撿東西", cap, close))
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	h.size_flags_vertical = SIZE_EXPAND_FILL
	h.mouse_filter = MOUSE_FILTER_IGNORE
	v.mouse_filter = MOUSE_FILTER_IGNORE
	v.add_child(h)
	list.size_flags_horizontal = SIZE_EXPAND_FILL
	list.clip_contents = true
	list.mouse_filter = MOUSE_FILTER_IGNORE
	list.draw.connect(draw_list)
	h.add_child(list)
	var r := VBoxContainer.new()
	r.mouse_filter = MOUSE_FILTER_IGNORE
	h.add_child(r)
	grid = BagGrid.new(loot.bag, 54.0, 4.0)
	grid.mouse_filter = MOUSE_FILTER_IGNORE
	r.add_child(grid)
	r.add_child(Ui.label("點一下撿起來；拖到背包裡的某一樣上可以互換。", 11, Ui.MUTED))
	bin.custom_minimum_size.x = 58
	bin.mouse_filter = MOUSE_FILTER_IGNORE
	h.add_child(bin)
	var b := Ui.label("拖到\n這裡\n丟掉", 12, Ui.MUTED)
	b.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	b.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	bin.add_child(b)
	hot_bin(false)

func hot_bin(on: bool) -> void: bin.add_theme_stylebox_override("panel", Ui.box(Color(0.55, 0.23, 0.18, 0.25) if on else Color(0, 0, 0, 0.2), Ui.RED if on else Ui.LINE))

func open() -> void:
	visible = true
	off = 0.0
	sig = ""
	Sfx.play("rummage", 0.4)
	tick()

func close() -> void:
	end_drag()
	visible = false

func tick() -> void:   # 每張畫面：地上或背包有變才重排
	if not visible: return
	rows = loot.near()
	off = clampf(off, 0.0, maxf(0.0, rows.size() * ROW - list.size.y))
	list.queue_redraw()
	grid.tall = size.y - 96.0
	var s := str(rows.map(func(g): return [g.gid, g.n]), loot.bag.items)
	if s == sig: return
	sig = s
	cap.text = "%d / %d 格" % [loot.bag.used(), loot.bag.cols * loot.bag.rows]
	grid.refresh()

func draw_list() -> void:
	var f := grid.font
	if rows.is_empty(): list.draw_string(f, Vector2(4, 20), "身邊沒有東西了。", HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Ui.MUTED)
	for i in rows.size():
		var g := rows[i]
		var r := Rect2(0, i * ROW - off, list.size.x, ROW - 5)
		var on: bool = loot.job.get("k", "") == "gi" and loot.job.ref.gid == g.gid
		list.draw_rect(r, Color("1c1d1a"))
		list.draw_rect(r, Ui.GOLD if on else Color("5a574e"), false, 1.0)
		if Items.icon(g.id): Ui.draw_item(list, Rect2(r.position + Vector2(4, 3), Vector2(52, 36)), g.id, f)
		list.draw_string(f, r.position + Vector2(66, 27), Items.title(g.id), HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Ui.INK)
		var badge := "%d/%d" % [g.mag, Items.wpn[g.id].cap] if Items.gun(g.id) else "×%d" % g.n if Items.defs[g.id].stack > 1 else ""
		list.draw_string(f, r.position + Vector2(r.size.x - 70, 27), badge, HORIZONTAL_ALIGNMENT_RIGHT, 60, 13, Color("a8a090"))
		if on: list.draw_rect(Rect2(r.position + Vector2(4, r.size.y - 5), Vector2((r.size.x - 8) * loot.progress(), 3)), Ui.GOLD)

func row_at(p: Vector2) -> Dictionary:
	var q := p - list.global_position
	var i := floori((q.y + off) / ROW)
	return rows[i] if Rect2(Vector2.ZERO, list.size).has_point(q) and i >= 0 and i < rows.size() else {}

func in_rect(c: Control, p: Vector2) -> bool: return c.get_global_rect().has_point(p)

func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		var p: Vector2 = e.global_position
		if e.pressed:
			var g := row_at(p)
			var it := grid.item_at(p - grid.global_position) if g.is_empty() else {}
			if not g.is_empty() or not it.is_empty(): press = {"from": p, "g": g, "it": it, "drag": false, "scroll": false, "off": off}
		elif not press.is_empty(): release(p)
	elif e is InputEventMouseMotion and not press.is_empty(): move(e.global_position)

func move(p: Vector2) -> void:
	var v: Vector2 = p - press.from
	if not press.drag and not press.scroll:
		if v.length() < 8.0: return
		press.scroll = not press.g.is_empty() and absf(v.y) > absf(v.x) and rows.size() * ROW > list.size.y
		press.drag = not press.scroll
		if press.drag:
			ghost = Ui.Pic.new(press.g.id if not press.g.is_empty() else press.it.id, Vector2(76, 52))
			ghost.top_level = true
			add_child(ghost)
	if press.scroll:
		off = press.off - v.y
		return
	ghost.global_position = p - ghost.custom_minimum_size / 2
	grid.hot = grid.item_at(p - grid.global_position) if not press.g.is_empty() else {}
	grid.queue_redraw()
	hot_bin(not press.it.is_empty() and (in_rect(bin, p) or in_rect(list, p)))

func release(p: Vector2) -> void:
	var a := press
	end_drag()
	if a.scroll: return
	if not a.drag:
		if not a.g.is_empty(): loot.pick(a.g)
	elif not a.g.is_empty():
		var it := grid.item_at(p - grid.global_position)
		if not it.is_empty(): loot.swap(a.g, it)
		elif in_rect(grid, p) or in_rect(bin, p): loot.pick(a.g)
	elif in_rect(bin, p) or in_rect(list, p): loot.drop(a.it)
	tick()

func end_drag() -> void:
	press = {}
	if ghost: ghost.queue_free()
	ghost = null
	grid.hot = {}
	grid.queue_redraw()
	hot_bin(false)
