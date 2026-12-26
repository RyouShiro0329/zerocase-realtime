class_name GameUi
extends Asker
# 遊戲中的介面：生命、體力、狀態、彈藥、目標、訊息、互動提示、感染者說明卡、換樓層的黑幕。清單與卡片在 asker.gd。

var me: Player
var team: Crew               # 一起玩才有
var line: Array = []         # 生命條下面那行字 [[文字, 顏色]]
var met := Panel.new()   # 第一次看到感染者的說明卡
var met_t := 0.0
var corner := Vector2.ZERO
var bar := TopBar.new()
var drop := StatusDrop.new()
var face := Ui.Face.new(46.0, Color("4f86c6"))
var goal := Ui.label("", 12, Color("bff0c8"), true)
var act := Ui.label("", 12, Ui.GOLD)
var act_box := PanelContainer.new()
var info := Ui.label("", 10, Color(Ui.INK, 0.5), true)
var log_box := VBoxContainer.new()
var stat: Button = bar.nav.stat
var role: Button = bar.nav.role   # 有點數可以分配時變亮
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
	log_box.offset_bottom = -46
	log_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_theme_stylebox_override("panel", Plate.new(Color(0.09, 0.088, 0.075, 0.92), Color(0.024, 0.024, 0.02, 0.92), Color(Ui.GOLD, 0.75), Vector2(11, 4), 6.0, 0.4))
	act_box.mouse_filter = MOUSE_FILTER_IGNORE
	act_box.add_child(act)
	act_box.set_anchors_and_offsets_preset(PRESET_CENTER_BOTTOM)
	act_box.grow_horizontal = GROW_DIRECTION_BOTH
	act_box.grow_vertical = GROW_DIRECTION_BEGIN
	act_box.offset_bottom = -138
	act_box.visible = false
	info.set_anchors_and_offsets_preset(PRESET_BOTTOM_LEFT)
	info.grow_vertical = GROW_DIRECTION_BEGIN
	drop.me = me
	for c: Control in [face, goal, info, log_box, act_box, bar, drop, sleep, black]: add_child(c)
	hud(true)
	place()
	get_tree().root.size_changed.connect(place)

func place() -> void:   # 避開手機的瀏海
	var s := Ui.safe()
	face.position = Vector2(12 + s.x, TopBar.H + 9 + s.y)
	corner = face.position + Vector2(56, 4)
	goal.position = Vector2(34 + s.x, face.position.y + 54)
	info.position = Vector2(12 + s.x, size.y - 17 - s.w)

func _draw() -> void:
	if progress >= 0.0:
		var c := Vector2(size.x / 2 - 70, size.y * 0.58)
		Ui.gauge(self, Rect2(c, Vector2(140, 6)), progress, Color("e6e0d4"))
	if not on: return
	var v := me.vit
	Ui.gauge(self, Rect2(corner, Vector2(156, 8)), float(v.hp) / v.hp_max, Color("c23f36"))
	Ui.gauge(self, Rect2(corner + Vector2(0, 12), Vector2(156, 6)), me.stamina / 100.0, Ui.RED if me.winded else Color("d8c27a"))
	Ui.gauge(self, Rect2(corner + Vector2(0, 22), Vector2(156, 2)), CharUi.progress(me.stats), Color("a08c5c"))   # 經驗
	var font := Ui.theme.default_font
	var x := corner.x
	for p: Array in line:
		Ui.shadowed(self, font, Vector2(x, corner.y + 38), p[0], 11, p[1])
		x += font.get_string_size(p[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x
	ammo(font)
	if team: crew(font)
	if goal.text == "": return
	var at := goal.position + Vector2(-14, 9)
	var a := Vector2.from_angle(arrow)
	draw_colored_polygon([at + a * 8, at + a.rotated(2.5) * 7, at - a * 2.5, at + a.rotated(-2.5) * 7], Color("bff0c8"))

func crew(font: Font) -> void:   # 目標下面：隊友的頭像、名字、生命、狀況
	var at := Vector2(face.position.x + 2, goal.position.y + goal.size.y + 8)
	var net := team.net
	for m: Mate in team.mates.values():
		if not m.out:   # 頭上的名字
			var p := m.bunk.hip if m.bunk else m.at
			var head := team.g.view.on_screen(Vector3(p.x, 0.55 if m.vit.dead else 0.95 if m.bunk else 1.3, p.y)) as Vector2
			Ui.shadowed(self, Ui.name_font(m.title), head - Vector2(80, 0), m.title, 12, Ui.RED if m.vit.dead else Mate.tint(m.seat).lightened(0.35), HORIZONTAL_ALIGNMENT_CENTER, 160)
		var bad := m.out or m.vit.dead or m.away
		Ui.disc(self, at + Vector2(10, 11), 10.0, Avatar.tex(net.faces.get(m.id)) if is_instance_valid(net) else null, Mate.tint(m.seat), m.title)
		Ui.shadowed(self, Ui.name_font(m.title), at + Vector2(27, 11), m.title, 12, Ui.MUTED if m.out else Ui.INK)
		Ui.shadowed(self, font, at + Vector2(129, 11), "死亡" if m.out else "倒下，等人救" if m.vit.dead else "載入中" if team is Host and not m.here else "斷線" if m.away else "躺下了" if m.lay > 0 else team.how(m.id), 11, Ui.RED if bad else Ui.MUTED)
		Ui.gauge(self, Rect2(at + Vector2(27, 16), Vector2(94, 4)), 0.0 if m.vit.dead or m.out else float(m.vit.hp) / m.vit.hp_max, Color("c23f36"))
		at.y += 28

func ammo(font: Font) -> void:   # 正下方：手上的武器、槍裡幾發、背包幾發、正在做什麼
	var a := me.arms
	var g := a.w()
	var id := a.bag.held()
	var icon := Items.icon(id) if Items.has(id) else null
	var top := Items.title(id) if not g.is_empty() else "投擲" if a.bag.hand == "throw" else "近戰"
	var big := str(a.mag()) if not g.is_empty() else Items.title(id) if Items.has(id) else str(Items.d.fists)
	var small := ""
	var warn := ["", Ui.RED]
	if a.bag.hand == "throw": small = " ×%d" % a.bag.count(id)
	if not g.is_empty():
		small = " / %d" % a.bag.count(g.ammo)
		if a.swap > 0.0: small += "　換槍中"
		elif not a.fix.is_empty(): small += "　檢查中" if a.fix.k == "inspect" else "　排除中"
		elif not a.jammed().is_empty(): warn[0] = "　卡彈"
		elif a.rel > 0.0: small += "　%s中" % g.get("nock", "裝填")
		elif g.has("draw") and a.on and a.pull > 0.0: small += "　拉滿了" if a.pull >= a.full(g) else "　拉開 %d%%" % int(a.taut(g) * 100.0)
		elif a.bag.heat.get(id, 0.0) > Jam.d.heatHot: warn = ["　過熱", Ui.WARN]
		elif a.cyc > 0.0 and g.has("cyc"): small += "　上膛" if g.mode == "pump" else "　拉槍機" if g.mode == "bolt" else ""
	var w := 0.0
	if icon: w = minf(64.0, 30.0 * icon.get_width() / icon.get_height())
	var at := Vector2(size.x / 2 - (w + 6 + maxf(font.get_string_size(top, 0, -1, 11).x, font.get_string_size(big, 0, -1, 18).x + 30)) / 2, size.y - 40)
	if icon:
		var h := w * icon.get_height() / icon.get_width()
		draw_texture_rect(icon, Rect2(at + Vector2(0, (32 - h) / 2), Vector2(w, h)), false)
	var x := at.x + w + 6
	var x2 := x + Ui.fat.get_string_size(big, 0, -1, 18).x
	Ui.shadowed(self, font, Vector2(x, at.y + 11), top, 11, Ui.MUTED)
	Ui.shadowed(self, Ui.fat, Vector2(x, at.y + 30), big, 18, Ui.INK)
	Ui.shadowed(self, font, Vector2(x2, at.y + 30), small, 11, Ui.MUTED)
	Ui.shadowed(self, font, Vector2(x2 + font.get_string_size(small, 0, -1, 11).x, at.y + 30), warn[0], 11, warn[1])

func meet(f: Foe) -> void:   # 第一次看到感染者：右上角的說明卡，點按看招式
	var t: Dictionary = Foe.d.infected
	met = Panel.new()
	met.add_theme_stylebox_override("panel", Ui.panel().bar(Ui.RED, SIDE_LEFT))
	met.size = Vector2(238, 58)
	met.position = Vector2(size.x - 246 - Ui.safe().z, TopBar.H + 5 + Ui.safe().y)
	var pic := TextureRect.new()
	pic.texture = load("res://pack/infected%s.webp" % ("_1" if f.variant == 1 else ""))
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	pic.position = Vector2(6, 3)
	pic.size = Vector2(34, 52)
	pic.mouse_filter = MOUSE_FILTER_IGNORE
	met.add_child(pic)
	var names := " ".join(range(t.moves.size()).map(func(i): return "①②③"[i] + t.moves[i].get_slice("：", 0)))
	var y := 3.0
	for l: Label in [Ui.label("%s　%s" % [t.name, t.threat], 14, Ui.GOLD), Ui.label(names, 12), Ui.label("點按看招式說明", 11, Ui.MUTED)]:
		met.add_child(l)
		l.position = Vector2(50, y)
		y += 17.0
	met.gui_input.connect(func(e: InputEvent):
		if not e is InputEventMouseButton or not e.pressed or popup: return
		met_t = 0.0
		ask("%s（%s）" % [t.name, t.threat], "\n\n".join(range(t.moves.size()).map(func(i): return "①②③"[i] + t.moves[i])) + "\n\n" + t.about + Foe.RUN_SAY, ["關閉"]))
	add_child(met)
	move_child(met, 0)
	met_t = 8.0

func tick(dt: float, lit: bool, now: float, place := "") -> void:
	bar.tick(place, now, team.link_text() if team else "單人")
	bar.show_down(drop.visible)
	drop.now = now
	line = me.vit.status(lit, me.sneak) + me.needs.status()
	var pts := me.stats.points()
	role.text = "角色 ＋%d" % pts if pts > 0 else "角色"
	if (pts > 0) != role.has_theme_color_override("font_color"):
		if pts > 0: role.add_theme_color_override("font_color", Color("ffd76a"))
		else: role.remove_theme_color_override("font_color")
	if met_t > 0.0: met_t -= dt
	met.visible = met_t > 0.0 and on
	queue_redraw()
	worst = maxf(worst, dt)
	acc += dt
	if acc < 1.0: return
	info.text = "每秒 %d 張・最慢 %.0f 毫秒" % [Engine.get_frames_per_second(), worst * 1000.0]
	acc = 0.0
	worst = 0.0

func hud(show_it: bool) -> void:   # 每張畫面都會叫
	if on != show_it and not show_it: for l in log_box.get_children(): l.queue_free()   # 打開整頁的畫面：先前的訊息收掉，不要疊在頁面的字上
	on = show_it
	log_box.offset_bottom = -46 if on else -10
	for c: Control in [face, goal, bar]: c.visible = on
	if not on: drop.visible = false
	info.visible = on and Opts.on("fps") and not "--nofps" in OS.get_cmdline_user_args()

func say(text: String, col := Ui.INK) -> void:   # 下方的訊息，最多留 4 行，慢慢淡掉
	var l := Ui.label(text, 13, col, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var mid := size.x - 2.0 * (276.0 + Ui.safe().z)   # 置中又不碰到右邊「裝填」鈕的寬度；更長的訊息往左邊讓
	l.custom_minimum_size.x = clampf(l.get_theme_font("font").get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x + 6.0, mid, 420.0)
	l.size_flags_horizontal = SIZE_SHRINK_END
	log_box.offset_right = mid / 2.0
	if not on: l.add_theme_stylebox_override("normal", Ui.box(Color(0.03, 0.03, 0.026, 0.94), Color(Ui.EDGE), 3.0))   # 疊在整頁上面的訊息要有底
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
