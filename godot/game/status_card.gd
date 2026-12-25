class_name StatusCard
extends Control
# 身體狀況的幾條量表（背包頁、角色頁用；狀態下拉用 rows）
var me: Player

func _init(p: Player) -> void:
	me = p
	custom_minimum_size = Vector2(250, 162)
	mouse_filter = MOUSE_FILTER_IGNORE

static func rows(p: Player) -> Array:   # [[名稱, 0～1, 右邊的字, 顏色]]
	var v := p.vit
	var n := p.needs
	return [["生命", float(v.hp) / v.hp_max, "%d／%d" % [v.hp, v.hp_max], Color("b3473f")], ["體力", p.stamina / 100.0, "%d%%" % int(p.stamina), Color("c8ad70")],
		["經驗", CharUi.progress(p.stats), "%d／%d" % [int(p.stats.xp), Stats.need(p.stats.level() + 1)], Color("8c7a50")], ["疲勞", n.tired / 100.0, "%d%%・%s" % [int(n.tired), n.tier().name], Color("7f8fa6")],
		["口渴", n.thirst / 100.0, "%d・%s" % [int(n.thirst), n.thirst_name()], Color("5a8fb0")], ["飢餓", n.hunger / 100.0, "%d・%s" % [int(n.hunger), n.hunger_name()], Color("a88a50")]]

func _process(_dt: float) -> void: queue_redraw()

func _draw() -> void:   # 夠寬就排兩欄
	var font := Ui.theme.default_font
	var cols := 2 if size.x > 380.0 else 1
	var w := (size.x - 24.0 * (cols - 1)) / cols
	var list := rows(me)
	for i in list.size():
		var r: Array = list[i]
		var at := Vector2((i % cols) * (w + 24.0), (i / cols) * 27.0)
		draw_string(font, at + Vector2(0, 12), r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Ui.MUTED)
		draw_string(font, at + Vector2(0, 12), r[2], HORIZONTAL_ALIGNMENT_RIGHT, w, 12, Ui.INK)
		Ui.gauge(self, Rect2(at + Vector2(0, 18), Vector2(w, 5)), r[1], r[3])
	custom_minimum_size.y = ceilf(list.size() / float(cols)) * 27.0

static func ills(p: Player) -> String:   # 身上的狀況，一句話
	var bad := (p.vit.status(false, p.sneak).slice(2) + p.needs.status()).map(func(a): return a[0])
	return "".join(bad).trim_prefix("・") if not bad.is_empty() else "良好"
