class_name GameUi
extends Asker
# 遊戲中的介面：生命、體力、狀態、彈藥、目標、訊息、互動提示、感染者說明卡、換樓層的黑幕。清單與卡片在 asker.gd。

var me: Player
var line: Array = []         # 生命條下面那行字 [[文字, 顏色]]
var met := ColorRect.new()   # 第一次看到感染者的說明卡
var met_t := 0.0
var corner := Vector2.ZERO
var goal := Ui.label("", 12, Color("bff0c8"), true)
var act := Ui.label("", 12, Ui.GOLD)
var act_box := PanelContainer.new()
var info := Ui.label("", 10, Color(Ui.INK, 0.5), true)
var log_box := VBoxContainer.new()
var stat := Ui.button("", func(): pass, 13)   # 左上角的時鐘，點按看身體狀況
var role := Ui.button("角色", func(): pass, 13)    # 旁邊的角色頁按鈕，有點數可以分配時變亮
var sleep := SleepUi.new()
var black := ColorRect.new()
var black_text := Ui.label("", 16, Ui.MUTED)
var arrow := 0.0            # 目標在畫面上的哪個方向
var acc := 0.0
var worst := 0.0
var progress := -1.0         # 翻找的進度 0～1；負的＝不畫
var on := true               # 左上角的體力、目標要不要畫（看背包時收起來）

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	black.color = Color.BLACK
	black.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	black.mouse_filter = MOUSE_FILTER_IGNORE
	black_text.set_anchors_and_offsets_preset(PRESET_CENTER)
	black_text.grow_horizontal = GROW_DIRECTION_BOTH
	black.add_child(black_text)
	goal.custom_minimum_size.x = 218
	goal.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	log_box.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	log_box.grow_horizontal = GROW_DIRECTION_BEGIN
	log_box.grow_vertical = GROW_DIRECTION_BEGIN
	log_box.offset_bottom = -40
	log_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_theme_stylebox_override("panel", Ui.box(Color(0.024, 0.024, 0.02, 0.85), Color(Ui.GOLD, 0.7), 5.0))
	act_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_child(act)
	act_box.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	act_box.grow_horizontal = GROW_DIRECTION_BOTH
	act_box.grow_vertical = GROW_DIRECTION_BEGIN
	act_box.offset_bottom = -138
	act_box.visible = false
	info.set_anchors_and_offsets_preset(PRESET_TOP_LEFT)
	stat.custom_minimum_size = Vector2(96, 34)
	role.custom_minimum_size = Vector2(76, 34)
	for c: Control in [goal, info, log_box, act_box, stat, role, sleep, black]: add_child(c)
	info.visible = not "--nofps" in OS.get_cmdline_user_args()
	place()
	get_tree().root.size_changed.connect(place)

func place() -> void:   # 避開手機的瀏海
	var s := Ui.safe()
	corner = Vector2(24 + s.x, 24 + s.y)
	goal.position = Vector2(48 + s.x, 58 + s.y)
	info.position = Vector2(24 + s.x, 4 + s.y)
	stat.position = corner + Vector2(160, -17)
	role.position = corner + Vector2(262, -17)

func _draw() -> void:
	if progress >= 0.0:
		var c := Vector2(size.x / 2 - 70, size.y * 0.58)
		draw_rect(Rect2(c, Vector2(140, 6)), Color(1, 1, 1, 0.18))
		draw_rect(Rect2(c, Vector2(140 * progress, 6)), Color("e6e0d4"))
	if not on: return
	var v := me.vit
	gauge(0.0, float(v.hp) / v.hp_max, Color("b0403a"))
	gauge(9.0, me.stamina / 100.0, Ui.RED if me.winded else Color("d8c27a"))
	draw_rect(Rect2(corner + Vector2(0, 17), Vector2(150, 2)), Color(1, 1, 1, 0.14))   # 經驗
	draw_rect(Rect2(corner + Vector2(0, 17), Vector2(150.0 * CharUi.progress(me.stats), 2)), Color("a08c5c"))
	var font := Ui.theme.default_font
	var x := corner.x
	for p: Array in line:
		draw_string_outline(font, Vector2(x, corner.y + 29), p[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 11, 4, Color(0, 0, 0, 0.7))
		draw_string(font, Vector2(x, corner.y + 29), p[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 11, p[1])
		x += font.get_string_size(p[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
	ammo(font)
	if goal.text == "": return
	var at := goal.position + Vector2(-14, 9)
	var a := Vector2.from_angle(arrow)
	draw_colored_polygon([at + a * 8, at + a.rotated(2.5) * 7, at - a * 2.5, at + a.rotated(-2.5) * 7], Color("bff0c8"))

func gauge(y: float, k: float, col: Color) -> void:
	draw_rect(Rect2(corner + Vector2(-1, y - 1), Vector2(152, 8)), Color(1, 1, 1, 0.14))
	draw_rect(Rect2(corner + Vector2(0, y), Vector2(150.0 * k, 6)), col)

func ammo(font: Font) -> void:   # 正下方：手上的武器、槍裡幾發、背包幾發、正在做什麼
	var a := me.arms
	var g := a.w()
	var id: String = a.bag.firearm if not g.is_empty() else a.bag.melee
	var icon := Items.icon(id) if Items.has(id) else null
	var top := Items.title(id) if not g.is_empty() else "近戰"
	var big := str(a.mag()) if not g.is_empty() else Items.title(id) if Items.has(id) else str(Items.d.fists)
	var small := ""
	var warn := ["", Ui.RED]
	if not g.is_empty():
		small = " / %d" % a.bag.count(g.ammo)
		if a.swap > 0.0: small += "　換槍中"
		elif not a.fix.is_empty(): small += "　檢查中" if a.fix.k == "inspect" else "　排除中"
		elif not a.jammed().is_empty(): warn[0] = "　卡彈"
		elif a.rel > 0.0: small += "　裝填中"
		elif a.bag.heat.get(id, 0.0) > Jam.d.heatHot: warn = ["　過熱", Ui.WARN]
		elif a.cyc > 0.0 and g.has("cyc"): small += "　上膛" if g.mode == "pump" else "　拉槍機" if g.mode == "bolt" else ""
	var w := 0.0
	if icon: w = minf(64.0, 30.0 * icon.get_width() / icon.get_height())
	var at := Vector2(size.x / 2 - (w + 6 + maxf(font.get_string_size(top, 0, -1, 11).x, font.get_string_size(big, 0, -1, 18).x + 30)) / 2, size.y - 40)
	if icon:
		var h := w * icon.get_height() / icon.get_width()
		draw_texture_rect(icon, Rect2(at + Vector2(0, (32 - h) / 2), Vector2(w, h)), false)
	var x := at.x + w + 6
	var x2 := x + font.get_string_size(big, 0, -1, 18).x
	for p: Array in [[Vector2(x, at.y + 11), top, 11, Ui.MUTED], [Vector2(x, at.y + 30), big, 18, Ui.INK], [Vector2(x2, at.y + 30), small, 11, Ui.MUTED], [Vector2(x2 + font.get_string_size(small, 0, -1, 11).x, at.y + 30), warn[0], 11, warn[1]]]:
		draw_string_outline(font, p[0], p[1], HORIZONTAL_ALIGNMENT_LEFT, -1, p[2], 5, Color(0, 0, 0, 0.8))
		draw_string(font, p[0], p[1], HORIZONTAL_ALIGNMENT_LEFT, -1, p[2], p[3])

func meet(f: Foe) -> void:   # 第一次看到感染者：右上角的說明卡，點按看招式
	var t: Dictionary = Foe.d.infected
	met = ColorRect.new()
	met.color = Color(0.03, 0.028, 0.024, 0.9)
	met.size = Vector2(232, 74)
	met.position = Vector2(size.x - 312 - Ui.safe().z, 14 + Ui.safe().y)
	var pic := TextureRect.new()
	pic.texture = load("res://pack/infected%s.webp" % ("_1" if f.variant == 1 else ""))
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	pic.position = Vector2(4, 4)
	pic.size = Vector2(36, 66)
	pic.mouse_filter = MOUSE_FILTER_IGNORE
	met.add_child(pic)
	var names := " ".join(range(t.moves.size()).map(func(i): return "①②③"[i] + t.moves[i].get_slice("：", 0)))
	var y := 6.0
	for l: Label in [Ui.label("%s　%s" % [t.name, t.threat], 14, Ui.GOLD), Ui.label(names, 12), Ui.label("點按看招式說明", 11, Ui.MUTED)]:
		met.add_child(l)
		l.position = Vector2(50, y)
		y += 21.0
	met.gui_input.connect(func(e: InputEvent):
		if not e is InputEventMouseButton or not e.pressed or popup: return
		met_t = 0.0
		ask("%s（%s）" % [t.name, t.threat], "\n\n".join(range(t.moves.size()).map(func(i): return "①②③"[i] + t.moves[i])) + "\n\n" + t.about + Foe.RUN_SAY, ["關閉"]))
	add_child(met)
	move_child(met, 0)
	met_t = 8.0

func tick(dt: float, lit: bool, now: float) -> void:
	line = me.vit.status(lit, me.sneak) + me.needs.status()
	stat.text = "狀態 " + Needs.clock(now)
	var pts := me.stats.points()
	role.text = "角色 ＋%d" % pts if pts > 0 else "角色"
	role.add_theme_color_override("font_color", Color("ffd76a") if pts > 0 else Ui.INK)
	if met_t > 0.0: met_t -= dt
	met.visible = met_t > 0.0 and on
	queue_redraw()
	worst = maxf(worst, dt)
	acc += dt
	if acc < 1.0: return
	info.text = "每秒 %d 張・最慢 %.0f 毫秒" % [Engine.get_frames_per_second(), worst * 1000.0]
	acc = 0.0
	worst = 0.0

func hud(show_it: bool) -> void:
	if on == show_it: return
	on = show_it
	goal.visible = on
	stat.visible = on
	role.visible = on
	info.visible = on and not "--nofps" in OS.get_cmdline_user_args()

func say(text: String, col := Ui.INK) -> void:   # 下方的訊息，最多留 4 行，慢慢淡掉
	var l := Ui.label(text, 13, col, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var mid := size.x - 2.0 * (276.0 + Ui.safe().z)   # 置中又不碰到右邊「裝填」鈕的寬度；更長的訊息往左邊讓
	l.custom_minimum_size.x = clampf(l.get_theme_font("font").get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x + 6.0, mid, 420.0)
	l.size_flags_horizontal = SIZE_SHRINK_END
	log_box.offset_right = mid / 2.0
	log_box.add_child(l)
	if log_box.get_child_count() > 4: log_box.get_child(0).free()
	var t := l.create_tween()
	t.tween_interval(4.0 + text.length() * 0.06)
	t.tween_property(l, "modulate:a", 0.0, 1.0)
	t.tween_callback(l.queue_free)

func hint(text: String) -> void:
	act.text = text
	act_box.visible = text != ""
	act_box.reset_size()

func fade(on: bool, sec := 0.35) -> void:
	black.mouse_filter = MOUSE_FILTER_STOP if on else MOUSE_FILTER_IGNORE
	if sec <= 0.0:
		black.modulate.a = 1.0 if on else 0.0
		return
	var t := create_tween()
	t.tween_property(black, "modulate:a", 1.0 if on else 0.0, sec)
	await t.finished
