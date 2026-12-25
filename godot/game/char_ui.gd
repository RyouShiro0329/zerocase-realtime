class_name CharUi
extends PanelContainer
# 角色頁（照 src/charui.js）：等級、經驗、身體狀況、五項屬性；有點數時按「＋」加點。打開時角色停下、時間照走。
var me: Player
var cap := Ui.label("", 14, Ui.MUTED)
var side := VBoxContainer.new()
var rows := VBoxContainer.new()

func _init(p: Player) -> void:
	me = p
	visible = false

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_theme_stylebox_override("panel", Ui.page())
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	add_child(v)
	v.add_child(Ui.head("角色", cap, close))
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 24)
	h.size_flags_vertical = SIZE_EXPAND_FILL
	v.add_child(h)
	side.custom_minimum_size.x = 270
	side.add_theme_constant_override("separation", 8)
	h.add_child(side)
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	h.add_child(sc)
	rows.size_flags_horizontal = SIZE_EXPAND_FILL
	rows.add_theme_constant_override("separation", 7)
	sc.add_child(rows)

func open() -> void:
	visible = true
	refresh()

func close() -> void: visible = false

func refresh() -> void:
	var s := me.stats
	var l := s.level()
	var pts := s.points()
	cap.text = "可以分配 %d 點" % pts if pts > 0 else ""
	cap.add_theme_color_override("font_color", Color("ffd76a"))
	for b: Node in [side, rows]:
		for c in b.get_children():
			b.remove_child(c)
			c.queue_free()
	side.add_child(Ui.label("%s　等級 %d" % [s.name, l], 17))
	side.add_child(Ui.label("經驗 %d / %d（升到 %d 級）" % [int(s.xp), Stats.need(l + 1), l + 1], 12, Ui.MUTED))
	side.add_child(Ui.Bar.new(progress(s), Color("8c7a50"), 270))
	side.add_child(StatusCard.new(me))
	side.add_child(Ui.text("打倒感染者 %d、搜完一個地方 %d、保養 %d、排除卡彈 %d。" % [Stats.worth("kill:infected"), Stats.worth("search"), Stats.worth("service"), Stats.worth("jam")], 11, Ui.MUTED))
	var top: int = s.attr.values().max()
	for k: String in Stats.d.attrs:
		var n := s.pt(k)
		var c := Stats.cost(n)
		var up := Ui.button("＋%s" % (c if c > 1 else ""), func():
			if not s.grow(k): return
			me.grown()
			s.said.emit("%s提升到 %d。" % [Stats.d.name[k], s.pt(k)], Ui.OK)
			refresh(), 17)
		up.disabled = pts < c
		up.modulate.a = 1.0 if pts > 0 else 0.0
		rows.add_child(attr_row(k, n, maxi(10, ceili((top + 1) / 5.0) * 5), [up]))
	rows.add_child(Ui.text("每 +1：0～4 花 1 點、5～9 花 2 點、10～14 花 3 點，依此類推。", 11, Ui.MUTED))

static func progress(s: Stats) -> float:   # 這一級走了幾成
	var a := Stats.need(s.level())
	return (s.xp - a) / (Stats.need(s.level() + 1) - a)

static func attr_row(k: String, n: int, top: int, btns: Array) -> HBoxContainer:   # 名稱與說明、刻度尺、點數、按鈕（建立倖存者也用）
	var r := HBoxContainer.new()
	r.mouse_filter = MOUSE_FILTER_IGNORE
	r.add_theme_constant_override("separation", 10)
	var name := Ui.label(Stats.d.name[k], 16)
	var tip := Ui.text(Stats.d.tip[k], 11, Ui.MUTED)
	tip.size_flags_horizontal = SIZE_EXPAND_FILL
	tip.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	var num := Ui.label(str(n), 17, Ui.GOLD if n > 0 else Ui.INK)
	num.name = "num"
	num.custom_minimum_size.x = 22
	num.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var ruler := Ui.Ruler.new(n, top)
	ruler.name = "ruler"
	ruler.size_flags_vertical = SIZE_SHRINK_CENTER
	for c: Control in [name, tip, ruler, num]: r.add_child(c)
	for b: Button in btns:
		b.custom_minimum_size = Vector2(46, 38)
		b.size_flags_vertical = SIZE_SHRINK_CENTER
		r.add_child(b)
	return r
