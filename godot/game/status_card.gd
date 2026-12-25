class_name StatusCard
extends Control
# 身體狀況的幾條量表（狀態卡、背包頁共用）
var me: Player

func _init(p: Player) -> void:
	me = p
	custom_minimum_size = Vector2(300, 118)
	mouse_filter = MOUSE_FILTER_IGNORE

func _process(_dt: float) -> void: queue_redraw()

func _draw() -> void:
	var v := me.vit
	var n := me.needs
	var font := Ui.theme.default_font
	var y := 0.0
	for r: Array in [["生命", float(v.hp) / v.hp_max, "%d/%d" % [v.hp, v.hp_max], "b3473f"], ["體力", me.stamina / 100.0, "%d%%" % int(me.stamina), "c8ad70"], ["疲勞", n.tired / 100.0, "%d%%（%s）" % [int(n.tired), n.tier().name], "7f8fa6"],
			["口渴", n.thirst / 100.0, "%d（%s）" % [int(n.thirst), n.thirst_name()], "5a8fb0"], ["飢餓", n.hunger / 100.0, "%d（%s）" % [int(n.hunger), n.hunger_name()], "a88a50"]]:
		draw_string(font, Vector2(0, y + 13), r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Ui.MUTED)
		draw_rect(Rect2(38, y + 5, 130, 7), Color(1, 1, 1, 0.12))
		draw_rect(Rect2(38, y + 5, 130 * clampf(r[1], 0.0, 1.0), 7), Color(r[3] as String))
		draw_string(font, Vector2(178, y + 13), r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Ui.INK)
		y += 20.0
	var bad := (v.status(false, me.sneak).slice(2) + n.status()).map(func(a): return a[0])
	draw_string(font, Vector2(0, y + 13), "狀況", HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Ui.MUTED)
	draw_string(font, Vector2(38, y + 13), "".join(bad).trim_prefix("・") if not bad.is_empty() else "良好", HORIZONTAL_ALIGNMENT_LEFT, size.x - 38, 13, Ui.INK)
