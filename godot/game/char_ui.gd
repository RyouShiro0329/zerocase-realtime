class_name CharUi
extends Control
# 角色頁（照 src/charui.js）：等級、經驗、身體狀況、五項屬性；有點數時按「＋」加點。打開時角色停下、時間照走。
var me: Player
var cap := Ui.label("", 14, Ui.MUTED)
var side := VBoxContainer.new()
var rows := VBoxContainer.new()

func _init(p: Player) -> void:
	me = p
	visible = false

func _ready() -> void:
	var v := Ui.page(self, "角色", [cap, Ui.spring()], close)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 26)
	h.size_flags_vertical = SIZE_EXPAND_FILL
	v.add_child(h)
	side.custom_minimum_size.x = 250
	side.add_theme_constant_override("separation", 8)
	h.add_child(side)
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	h.add_child(sc)
	rows.size_flags_horizontal = SIZE_EXPAND_FILL
	rows.add_theme_constant_override("separation", 5)
	sc.add_child(rows)

func open() -> void:
	visible = true
	refresh()

func close() -> void: visible = false

func refresh() -> void:
	var s := me.stats
	var pts := s.points()
	cap.text = "可以分配 %d 點" % pts if pts > 0 else ""
	cap.add_theme_color_override("font_color", Color("ffd76a"))
	for b: Node in [side, rows]:
		for c in b.get_children():
			b.remove_child(c)
			c.queue_free()
	var who := HBoxContainer.new()
	who.add_theme_constant_override("separation", 12)
	who.add_child(Ui.Face.new(52.0))
	var t := VBoxContainer.new()
	t.alignment = BoxContainer.ALIGNMENT_CENTER
	t.add_theme_constant_override("separation", 0)
	var n := Ui.label(s.name, 18)
	n.add_theme_font_override("font", Ui.name_font(s.name))
	t.add_child(n)
	t.add_child(Ui.label("等級 %d・還差 %d 點經驗升級" % [s.level(), Stats.need(s.level() + 1) - int(s.xp)], 12, Ui.MUTED))
	who.add_child(t)
	side.add_child(who)
	side.add_child(StatusCard.new(me))
	side.add_child(Ui.label("狀況　%s" % StatusCard.ills(me), 12, Color("a8a090")))
	var tip := Ui.text("經驗：打倒感染者 %d、搜完一個地方 %d、保養 %d、排除卡彈 %d。" % [Stats.worth("kill:infected"), Stats.worth("search"), Stats.worth("service"), Stats.worth("jam")], 11, Ui.MUTED)
	side.add_child(tip)
	var top: int = s.attr.values().max()
	for k: String in Stats.d.attrs:
		var now := s.pt(k)
		var c := Stats.cost(now)
		var up := Ui.button("＋%s" % (c if c > 1 else ""), func():
			if not s.grow(k): return
			me.grown()
			s.said.emit("%s提升到 %d。" % [Stats.d.name[k], s.pt(k)], Ui.OK)
			refresh(), 16)
		up.disabled = pts < c
		up.modulate.a = 1.0 if pts > 0 else 0.0
		rows.add_child(attr_row(k, now, maxi(10, ceili((top + 1) / 5.0) * 5), [up]))
		rows.add_child(Ui.rule())
	rows.add_child(Ui.text("每 +1：0～4 花 1 點、5～9 花 2 點、10～14 花 3 點，依此類推。", 11, Ui.MUTED))

static func progress(s: Stats) -> float:   # 這一級走了幾成
	var a := Stats.need(s.level())
	return (s.xp - a) / (Stats.need(s.level() + 1) - a)

static func attr_row(k: String, n: int, top: int, btns: Array) -> HBoxContainer:   # 名稱、說明、刻度尺、點數、按鈕（建立倖存者也用）
	var r := HBoxContainer.new()
	r.mouse_filter = MOUSE_FILTER_IGNORE
	r.add_theme_constant_override("separation", 10)
	var t := VBoxContainer.new()
	t.mouse_filter = MOUSE_FILTER_IGNORE
	t.alignment = BoxContainer.ALIGNMENT_CENTER
	t.add_theme_constant_override("separation", -1)
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	t.size_flags_stretch_ratio = 1.25
	t.add_child(Ui.strong(Ui.label(Stats.d.name[k], 16)))
	t.add_child(Ui.text(Stats.d.tip[k], 11, Ui.MUTED))
	var num := Ui.strong(Ui.label(str(n), 18, Ui.GOLD if n > 0 else Ui.INK))
	num.name = "num"
	num.custom_minimum_size.x = 24
	num.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	num.size_flags_vertical = SIZE_SHRINK_CENTER
	var ruler := Ui.Ruler.new(n, top)
	ruler.name = "ruler"
	ruler.size_flags_horizontal = SIZE_EXPAND_FILL
	ruler.size_flags_vertical = SIZE_SHRINK_CENTER
	for c: Control in [t, ruler, num]: r.add_child(c)
	for b: Button in btns:
		b.custom_minimum_size = Vector2(44, 38)
		b.size_flags_vertical = SIZE_SHRINK_CENTER
		r.add_child(b)
	return r
