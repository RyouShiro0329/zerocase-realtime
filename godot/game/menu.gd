extends Control
# 開頭畫面（照舊版 tpl.html 的 #load，主人 2026-12-15 定案）：封面 → 主頁（三張角色卡、底下一列）→ 有存檔先問 → 建立倖存者。一起玩的房間頁在 room_ui.gd。
const CATS := [["custom", "倖存者", "自己決定名字、屬性和帶什麼東西。"], ["story", "劇情角色", "固定的職業與人物。在某些地方，會有只屬於他們的劇情和選項。"], ["guest", "訪客", "故事外的獨立角色，有專屬的天賦與技能。"]]
static var inside := false     # 這次打開 App 進過主頁了：從遊戲回來直接到主頁，不用再看一次封面

var cover := Control.new()
var home := Control.new()
var saves := Control.new()
var save_body: VBoxContainer
var ask := Asker.new()
var create := CreateUi.new()
var opts := SetUi.new()
var room := RoomUi.new()
var runs := Ui.label("", 11, Ui.MUTED)
var face := Ui.Face.new(42.0)

func _ready() -> void:
	Ui.setup()
	Sfx.ensure()
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	for p: Control in [cover, home, saves]:
		p.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
		p.mouse_filter = MOUSE_FILTER_IGNORE
		add_child(p)
	make_cover()
	make_home()
	save_body = Ui.page(saves, "存檔", [Ui.spring()], show_page.bind(home), "返回", true)
	room.ask = ask
	room.edit.connect(create.open.bind("改好了"))
	room.play.connect(func():
		Build.now = Build.read()
		Save.next = room.cont   # 加入別人房間的，自己手機裡的存檔不會動到
		if Net.now.hosting and room.cont.is_empty(): Save.remove()
		start())
	add_child(room)
	add_child(create)
	add_child(opts)
	add_child(ask)
	create.done.connect(func():
		if room.visible:
			create.visible = false
			room.renamed()
			return
		Save.remove()
		start())
	Net.sweep(get_tree())
	show_page(home if inside else cover)
	# 真的畫出來一陣子才算開機成功。計時器掛在整個 App 上、不掛在選單：馬上點進遊戲也會確認
	if Engine.has_meta("pack_store"): get_tree().create_timer(0.5).timeout.connect(Callable(Engine.get_meta("pack_store"), "confirm"))
	for a in OS.get_cmdline_user_args():   # 雲端截圖
		if a == "--home": show_page(home)
		if a.begins_with("--shot="):
			await get_tree().create_timer(1.0).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(a.substr(7))
			get_tree().quit()

func show_page(p: Control) -> void:
	for c: Control in [cover, home, saves]: c.visible = c == p
	if p == cover: return
	inside = true
	runs.text = "遊玩 %d 次　通關 %d 次" % [Opts.all().runs, Opts.all().wins]

func make_cover() -> void:
	var bg := Ui.picture("res://pack/cover.webp")
	bg.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	cover.add_child(bg)
	var c := CenterContainer.new()
	c.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	c.mouse_filter = MOUSE_FILTER_IGNORE
	cover.add_child(c)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	c.add_child(v)
	var mark := Ui.picture("res://pack/zero-mark.webp")
	mark.custom_minimum_size = Vector2(66, 66)
	mark.size_flags_horizontal = SIZE_SHRINK_CENTER
	v.add_child(mark)
	for t: Array in [["ZeroCase · Chapter One", 11, 2, Color("8b8779")], ["零號病例", 44, 13, Ui.INK], ["旅館", 14, 4, Ui.GOLD]]:
		var l := Ui.title(t[0], t[1], t[2], t[3], false)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var m := MarginContainer.new()   # 字距只加在每個字的右邊：左邊補一樣寬才會置中
		m.add_theme_constant_override("margin_left", t[2])
		m.add_child(l)
		v.add_child(m)
	var gap := Control.new()
	gap.custom_minimum_size.y = 4
	v.add_child(gap)
	var go := Ui.gold(Ui.button("進入遊戲", show_page.bind(home), 19))
	go.add_theme_font_override("font", Ui.wide(4, false))
	go.custom_minimum_size = Vector2(196, 52)
	go.size_flags_horizontal = SIZE_SHRINK_CENTER
	v.add_child(go)
	var ver := Ui.label(Ui.version(), 11, Color("8b8779"), true)
	ver.set_anchors_and_offsets_preset(PRESET_BOTTOM_RIGHT)
	ver.grow_horizontal = GROW_DIRECTION_BEGIN
	ver.grow_vertical = GROW_DIRECTION_BEGIN
	ver.offset_right = -14 - Ui.safe().z
	ver.offset_bottom = -8
	cover.add_child(ver)

func make_home() -> void:
	home.add_child(Ui.backdrop(true))
	var s := Ui.safe()
	var m := MarginContainer.new()
	m.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	m.mouse_filter = MOUSE_FILTER_IGNORE
	for t: Array in [["left", 16 + s.x], ["right", 16 + s.z], ["top", 9 + s.y], ["bottom", 11 + s.w]]: m.add_theme_constant_override("margin_" + t[0], int(t[1]))
	home.add_child(m)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 9)
	m.add_child(v)
	var h := HBoxContainer.new()
	v.add_child(h)
	var a := VBoxContainer.new()
	a.add_theme_constant_override("separation", -2)
	a.add_child(Ui.title("ZeroCase · 2038", 11, 2, Ui.MUTED, false))
	a.add_child(Ui.title("零號病例", 24, 5, Ui.INK))
	h.add_child(a)
	h.add_child(Ui.spring())
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", 1)
	for l: Label in [Ui.strong(Ui.label("碎片 0", 12, Ui.GOLD)), runs, Ui.label(Ui.version(), 11, Ui.MUTED)]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		b.add_child(l)
	h.add_child(b)
	var cards := HBoxContainer.new()
	cards.size_flags_vertical = SIZE_EXPAND_FILL
	cards.add_theme_constant_override("separation", 11)
	v.add_child(cards)
	for t: Array in CATS:
		var c := Card.new(t[0], t[1], t[2], t[0] != "custom")
		if not c.disabled: c.pressed.connect(func():
			Sfx.play("click", 0.5)
			survivor())
		cards.add_child(c)
	var f := HBoxContainer.new()
	f.add_theme_constant_override("separation", 9)
	v.add_child(f)
	var fb := Button.new()   # 點自己的頭像就能換
	fb.name = "頭像"
	fb.flat = true
	fb.focus_mode = FOCUS_NONE
	fb.pressed.connect(change_face)
	f.add_child(fb)
	fb.add_child(face)
	face.position = Vector2(2, 2)
	f.add_child(Ui.button("開房間", open_room, 15))
	f.add_child(Ui.button("加入房間", room.join, 15))
	for t: String in ["收藏與解鎖"]:
		var x := Ui.button("", func(): pass)
		x.disabled = true
		var w := VBoxContainer.new()
		w.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
		w.alignment = BoxContainer.ALIGNMENT_CENTER
		w.add_theme_constant_override("separation", 0)
		w.modulate.a = 0.45
		for l: Label in [Ui.label(t, 14), Ui.label("尚未開放", 11, Ui.MUTED)]:
			l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			w.add_child(l)
		x.add_child(w)
		f.add_child(x)
	f.add_child(Ui.button("設定", opts.open, 15))
	for x: Control in f.get_children(): if x is Button:
		x.custom_minimum_size = Vector2(46, 46)
		x.size_flags_horizontal = SIZE_FILL if x == fb else SIZE_EXPAND_FILL

func change_face() -> void:
	Sfx.play("click", 0.5)
	var list := ["從手機選一張圖片"] + ([] if Avatar.mine().is_empty() else ["改回預設的"])
	var i := await ask.ask("頭像", "取圖片中間的正方形，存在這支手機。一起玩的時候，隊友看得到。", list)
	if i == 1:
		Avatar.put([])
		face.fresh()
	if i != 0: return
	Avatar.choose(func(b: PackedByteArray, bad: String) -> void:
		if bad != "":
			ask.ask("頭像", bad, ["知道了"])
			return
		Avatar.put(b)
		face.fresh())

func open_room() -> void:   # 有存檔先問要不要接著玩（單人、開房間共用一份）
	var s := Save.read()
	if s.is_empty(): return room.host()
	choices("要帶隊友接著上次的進度，還是開新的一局？", s, func():
		show_page(home)
		room.host(s), "新的一局", "用你建好的角色從頭開始。存檔會被刪掉", func():
		if await ask.ask("新的一局", "隊友到齊、按下「開始」之後，這份存檔會被刪掉，不能復原：\n%s" % Save.summary(s), ["開新的一局", "取消"]) != 0: return
		show_page(home)
		room.host())

func survivor() -> void:   # 有存檔先問要不要接著玩
	var s := Save.read()
	if s.is_empty(): return create.open()
	choices("要接著上次的進度，還是建立新的倖存者？", s, func():
		Save.next = s
		start(), "新的倖存者", "重新建立角色。存檔會被刪掉", func():
		if await ask.ask("新的倖存者", "建好角色、按下「開始」之後，這份存檔會被刪掉，不能復原：\n%s" % Save.summary(s), ["建立倖存者", "取消"]) == 0: create.open())

func choices(text: String, s: Dictionary, go: Callable, fresh: String, sub: String, anew: Callable) -> void:
	for c in save_body.get_children():
		save_body.remove_child(c)
		c.queue_free()
	save_body.add_child(Ui.text(text, 14, Color("a8a090")))
	row("繼續", Save.summary(s), Ui.gold(Ui.button("繼續", go, 16)))
	row(fresh, sub, Ui.button(fresh, anew, 16))
	show_page(saves)

func row(title: String, sub: String, b: Button) -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Plate.new(Color("191813"), Color("0c0c0a"), Ui.LINE, Vector2(16, 12), 14.0, 0.45))
	var h := HBoxContainer.new()
	p.add_child(h)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.add_child(Ui.strong(Ui.label(title, 17)))
	v.add_child(Ui.pure(Ui.label(sub, 13, Ui.MUTED)))
	h.add_child(v)
	b.custom_minimum_size = Vector2(140, 46)
	b.size_flags_vertical = SIZE_SHRINK_CENTER
	h.add_child(b)
	save_body.add_child(p)

func start() -> void:
	Opts.put("runs", Opts.all().runs + (1 if Save.next.is_empty() else 0))
	get_tree().change_scene_to_file("res://game/game.tscn")

func _notification(what: int) -> void:   # 返回鍵：一頁一頁退回去，封面才離開
	if what != NOTIFICATION_WM_GO_BACK_REQUEST: return
	Sfx.play("click", 0.5)
	if ask.popup: ask.picked.emit(-1)
	elif opts.visible: opts.close()
	elif create.visible: create.close()
	elif room.visible: room.leave()
	elif saves.visible: show_page(home)
	elif home.visible: show_page(cover)
	else: get_tree().quit()

class Card extends Button:   # 角色卡：整張圖、下面壓暗，標題與說明在左下角
	var pic: Texture2D
	var big: String
	var sub: String
	func _init(id: String, a: String, b: String, off: bool) -> void:
		name = a
		pic = load("res://pack/cat_%s.webp" % id)
		big = a
		sub = b
		disabled = off
		focus_mode = FOCUS_NONE
		size_flags_horizontal = SIZE_EXPAND_FILL
		size_flags_vertical = SIZE_EXPAND_FILL
		for k: String in ["normal", "hover", "pressed", "disabled"]: add_theme_stylebox_override(k, StyleBoxEmpty.new())
	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var k := maxf(size.x / pic.get_width(), size.y / pic.get_height())   # 鋪滿：多的上下左右各切一半
		var part := size / k
		draw_style_box(Ui.box(Color.BLACK, Color("57544a"), 0.0), r)
		draw_texture_rect_region(pic, r.grow(-1), Rect2((pic.get_size() - part) / 2.0, part), Color(0.55, 0.55, 0.55) if disabled else Color.WHITE)
		var y := size.y * 0.42
		draw_polygon([Vector2(1, y), Vector2(size.x - 1, y), size - Vector2.ONE, Vector2(1, size.y - 1)], [Color(0, 0, 0, 0), Color(0, 0, 0, 0), Color(0, 0, 0, 0.92), Color(0, 0, 0, 0.92)])
		for i in 14: draw_rect(r.grow(-1.5 - i), Color(0, 0, 0, 0.5 * pow(1.0 - i / 14.0, 2.0)), false, 1.0)   # 往內暗下去
		var hot := button_pressed or is_pressed()
		draw_style_box(Ui.box(Color(Ui.GOLD, 0.08 if hot else 0.0), Ui.GOLD if hot else Color("57544a") if disabled else Color("8d8060"), 0.0), r)
		var f := Ui.theme.default_font
		var lines := [sub] if f.get_string_size(sub, 0, -1, 12).x < size.x - 24 else cut(f)
		var at := size.y - 12.0 - lines.size() * 17.0 - (17.0 if disabled else 0.0)
		draw_string(Ui.wide(3), Vector2(12, at), big, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(Ui.GOLD, 0.55 if disabled else 1.0))
		for i in lines.size(): draw_string(f, Vector2(12, at + 19 + i * 17.0), lines[i], HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color(Ui.INK, 0.5 if disabled else 0.85))
		if disabled: draw_string(f, Vector2(12, size.y - 10), "尚未開放", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Ui.MUTED)
	func cut(f: Font) -> Array:   # 中文照寬度切行；標點不放在行頭
		var out := [""]
		for c in sub:
			if f.get_string_size(out[-1] + c, 0, -1, 12).x > size.x - 24 and not c in "，。、": out.append("")
			out[-1] += c
		return out
