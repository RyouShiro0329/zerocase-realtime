class_name RoomUi
extends Control
# 房間頁：開房間（大大的房號、名單、「開始」）與加入房間（數字鍵盤）。連線本身在 net.gd。
signal play                            # 房主按了「開始」：進遊戲
signal edit                            # 修改角色
var ask: Asker
var head := HBoxContainer.new()        # 標題列中間
var body: VBoxContainer
var note := Ui.label("", 13, Ui.MUTED)
var slots: Array[Label] = []
var seats: Array[Seat] = []
var typed := ""
var go: Button
var acc := 0.0
var cont := {}                         # 房主接著上次的進度：那一份存檔

func _ready() -> void:
	visible = false
	head.size_flags_horizontal = SIZE_EXPAND_FILL
	head.add_child(note)
	body = Ui.page(self, "一起玩", [head], leave, "離開", true)

func _process(dt: float) -> void:   # 延遲、連線方式一直在變
	acc += dt
	if visible and acc > 0.5 and not seats.is_empty(): refresh()

func who() -> String:   # 我的名字
	if not cont.is_empty(): return cont.me.get("stats", {}).get("name", Stats.NOBODY)
	var b := Build.read()
	return b.name if b.name != "" else Stats.NOBODY

func begin() -> Net:
	if Net.now: Net.now.close()
	var n := Net.make(who())
	Net.now = n
	n.opened.connect(room)
	n.changed.connect(func(): if not seats.is_empty(): refresh())
	n.launched.connect(func(): play.emit())
	n.failed.connect(func(text: String):
		var again := typed != ""
		visible = false
		await ask.ask("連不上", text, ["知道了"])
		if again: join())
	n.ended.connect(func(text: String):
		if not visible: return
		visible = false
		ask.ask("離開房間", text if text != "" else "房主把房間關了。", ["知道了"]))
	get_tree().root.add_child(n)
	return n

func host(save := {}) -> void:
	cont = save
	typed = ""
	visible = true
	wait("正在開房間…")
	begin().host()

func join() -> void:   # 數字鍵盤：手機內建的鍵盤會蓋住半個畫面
	cont = {}
	typed = ""
	visible = true
	clear()
	note.text = "跟房主要四位數的房號。"
	var h := row(30)
	var left := VBoxContainer.new()
	left.alignment = BoxContainer.ALIGNMENT_CENTER
	left.size_flags_horizontal = SIZE_EXPAND_FILL
	left.add_theme_constant_override("separation", 16)
	h.add_child(left)
	var q := HBoxContainer.new()
	q.alignment = BoxContainer.ALIGNMENT_CENTER
	q.add_theme_constant_override("separation", 10)
	left.add_child(q)
	for i in 4:
		var p := PanelContainer.new()
		p.custom_minimum_size = Vector2(62, 84)
		p.add_theme_stylebox_override("panel", Plate.new(Color("0f0f0c"), Color("171611"), Ui.LINE, Vector2(6, 4), 12.0, 0.6))
		var l := Ui.strong(Ui.label("", 46, Ui.GOLD))
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		p.add_child(l)
		q.add_child(p)
		slots.append(l)
	go = Ui.gold(Ui.button("加入", enter, 18))
	go.custom_minimum_size = Vector2(278, 50)
	go.size_flags_horizontal = SIZE_SHRINK_CENTER
	left.add_child(go)
	var g := GridContainer.new()
	g.columns = 3
	g.size_flags_vertical = SIZE_SHRINK_CENTER
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 8)
	h.add_child(g)
	for t: String in ["1", "2", "3", "4", "5", "6", "7", "8", "9", "清除", "0", "刪除"]:
		var b := Ui.button(t, press.bind(t), 24 if t.length() == 1 else 15)
		b.custom_minimum_size = Vector2(88, 60)
		g.add_child(b)
	press("清除")

func press(k: String) -> void:
	typed = "" if k == "清除" else typed.left(-1) if k == "刪除" else (typed + k).left(4)
	for i in 4: slots[i].text = typed[i] if i < typed.length() else ""
	go.disabled = typed.length() < 4

func enter() -> void:
	wait("正在找房間 %s…" % typed)
	begin().join(typed)

func wait(text: String) -> void:
	clear()
	var l := Ui.label(text, 18, Ui.MUTED)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.size_flags_vertical = SIZE_EXPAND_FILL
	body.add_child(l)

func room() -> void:   # 進了房間：左邊房號，右邊四個位子
	var n := Net.now
	clear()
	note.text = "最多 %d 人" % Net.MAX if cont.is_empty() else "接著上次：" + Save.summary(cont)
	var h := row(24)
	var left := VBoxContainer.new()
	left.custom_minimum_size.x = 262
	left.alignment = BoxContainer.ALIGNMENT_CENTER
	left.add_theme_constant_override("separation", 4)
	h.add_child(left)
	for l: Label in [Ui.label("房號", 14, Ui.MUTED), Ui.title(n.code, 76, 8, Ui.GOLD), Ui.text("把這組房號告訴隊友，請他按「加入房間」。" if n.hosting else "人到齊以後，由房主按「開始」。", 13, Ui.MUTED)]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		left.add_child(l)
	var old := Save.mates(cont)
	if not old.is_empty():
		var l := Ui.pure(Ui.text("上次一起的：%s。用同一支手機加入，就會接回他的角色。" % "、".join(old), 12, Ui.GOLD))
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		left.add_child(l)
	var right := VBoxContainer.new()
	right.size_flags_horizontal = SIZE_EXPAND_FILL
	right.alignment = BoxContainer.ALIGNMENT_CENTER
	right.add_theme_constant_override("separation", 7)
	h.add_child(right)
	for i in Net.MAX:
		var s := Seat.new()
		seats.append(s)
		right.add_child(s)
	body.add_child(Ui.rule())
	var f := HBoxContainer.new()
	f.add_theme_constant_override("separation", 10)
	body.add_child(f)
	if cont.is_empty(): f.add_child(Ui.button("修改角色", func(): edit.emit(), 15))   # 接著上次的進度：角色用存檔裡的
	f.add_child(Ui.spring())
	if n.hosting:
		go = Ui.gold(Ui.button("", start, 17))
		go.custom_minimum_size = Vector2(190, 44)
		f.add_child(go)
	else:
		var w := Ui.label("等房主按「開始」", 15, Ui.GOLD)
		w.size_flags_vertical = SIZE_SHRINK_CENTER
		f.add_child(w)
	refresh()

func refresh() -> void:
	acc = 0.0
	var n := Net.now
	if n == null: return
	for i in seats.size():
		var r: Dictionary = n.roster[i] if i < n.roster.size() else {}
		var back: bool = not r.is_empty() and n.links.has(r.id) and cont.get("team", {}).has(n.links[r.id].dev)
		var pic: Texture2D = null if r.is_empty() else Avatar.face() if r.id == n.me else Avatar.tex(n.faces.get(r.id))
		seats[i].put(r, pic, ("接回角色　" if back else "") + ("" if r.is_empty() or r.id == n.me else n.how(r.id) if n.hosting or r.host else "在房間裡"), not r.is_empty() and r.id == n.me)
	if n.hosting:
		go.text = "開始（%d 人）" % n.roster.size() if n.roster.size() > 1 else "等隊友加入"
		go.disabled = n.roster.size() < 2

func start() -> void: if Net.now and Net.now.roster.size() > 1: Net.now.launch()
func renamed() -> void: if Net.now: Net.now.rename(who())   # 改完角色回來

func leave() -> void:
	if Net.now: Net.now.close()
	visible = false

func clear() -> void:
	slots.clear()
	seats.clear()
	note.text = ""
	for c in body.get_children():
		body.remove_child(c)
		c.queue_free()

func row(gap: int) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.size_flags_vertical = SIZE_EXPAND_FILL
	h.add_theme_constant_override("separation", gap)
	body.add_child(h)
	return h

class Seat extends PanelContainer:   # 一個位子：頭像（外框是上衣的顏色，遊戲裡靠它認人）、名字、連線方式
	var face := Ui.Face.new(30.0)
	var who_l := Ui.label("", 16)
	var how_l := Ui.label("", 12, Ui.MUTED)
	func _init() -> void:
		add_theme_stylebox_override("panel", Plate.new(Color("191813"), Color("0c0c0a"), Ui.LINE, Vector2(12, 7), 12.0, 0.45))
		custom_minimum_size.y = 46
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", 12)
		add_child(h)
		who_l.size_flags_horizontal = SIZE_EXPAND_FILL
		for c: Control in [face, who_l, how_l]: h.add_child(c)
	func put(r: Dictionary, pic: Texture2D, how: String, mine: bool) -> void:
		var off := r.is_empty()
		face.pic = pic
		face.word = "" if off else r.name
		face.ring = Color("35332c") if off else Mate.tint(r.seat)
		face.queue_redraw()
		who_l.text = "空位" if off else r.name
		who_l.add_theme_font_override("font", Ui.latin if off else Ui.name_font(r.name))
		who_l.add_theme_color_override("font_color", Color(Ui.MUTED, 0.6) if off else Ui.INK)
		how_l.text = "" if off else ("房主" if r.host else "") + ("　" if r.host and (mine or how != "") else "") + ("你" if mine else how)
