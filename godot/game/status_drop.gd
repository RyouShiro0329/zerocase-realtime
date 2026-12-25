class_name StatusDrop
extends PanelContainer
# 「狀態」下拉（照 src/topbar.js 的 #tdd）：生命、體力、經驗、身上的狀況、武器、屬性，可以就地休息。角色不停下，點別的地方就收起來。
signal rest
var me: Player
var now := 0.0
var name_l := Ui.strong(Ui.label("", 15, Ui.GOLD))
var level_l := Ui.label("", 12, Ui.MUTED)
var cells := Cells.new()
var lines := Ui.label("", 12, Color("cfc8bc"))
var acc := 0.0
var nap := Ui.button("休息", rest.emit, 14)   # 一起玩時收起來（game.gd）

func _ready() -> void:
	visible = false
	add_theme_stylebox_override("panel", Ui.panel(Ui.GOLD))
	custom_minimum_size.x = 400
	set_anchors_and_offsets_preset(PRESET_TOP_RIGHT)
	grow_horizontal = GROW_DIRECTION_BEGIN
	offset_top = TopBar.H + Ui.safe().y + 5
	offset_right = -8 - Ui.safe().z
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 7)
	add_child(v)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	h.add_child(name_l)
	h.add_child(level_l)
	v.add_child(h)
	cells.me = me
	v.add_child(cells)
	lines.add_theme_constant_override("line_spacing", 4)
	v.add_child(lines)
	v.add_child(nap)

func flip() -> void:
	visible = not visible
	acc = 1.0

func _input(e: InputEvent) -> void:   # 點下拉以外的地方就收起來（不吃掉那一下：搖桿照樣能推）
	if visible and (e is InputEventMouseButton or e is InputEventScreenTouch) and e.pressed and not get_global_rect().has_point(e.position) and e.position.y > TopBar.H + Ui.safe().y: visible = false

func _process(dt: float) -> void:
	if not visible: return
	acc += dt
	if acc < 0.2: return
	acc = 0.0
	var s := me.stats
	var g := me.arms.bag
	name_l.text = s.name
	name_l.add_theme_font_override("font", Ui.name_font(s.name))
	level_l.text = "等級 %d" % s.level()
	lines.text = "時間　%s\n狀況　%s\n槍械　%s　　近戰　%s\n%s" % [Needs.date(now), StatusCard.ills(me),
		Items.title(g.firearm) if g.firearm != "" else "沒有", Items.title(g.melee) if g.melee != "fists" else str(Items.d.fists), "　".join(Stats.d.attrs.map(func(k): return "%s %d" % [Stats.d.name[k], s.pt(k)]))]
	cells.queue_redraw()

class Cells extends Control:   # 六格量表
	var me: Player
	func _init() -> void:
		custom_minimum_size = Vector2(364, 58)
		mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		var f := Ui.theme.default_font
		var w := (size.x - 20.0) / 3.0
		var list := StatusCard.rows(me)
		for i in list.size():
			var at := Vector2((i % 3) * (w + 10.0), (i / 3) * 30.0)
			draw_string(f, at + Vector2(0, 12), list[i][0], HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Ui.MUTED)
			draw_string(f, at + Vector2(0, 12), list[i][2], HORIZONTAL_ALIGNMENT_RIGHT, w, 11, Ui.INK)
			Ui.gauge(self, Rect2(at + Vector2(0, 17), Vector2(w, 5)), list[i][1], list[i][3])
