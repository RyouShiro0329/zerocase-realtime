class_name CreateUi
extends PanelContainer
# 建立倖存者（照 src/build.js）：取名字、分配屬性、挑開局物品。主選單開新的一局時先進這一頁；配好的東西留在這台手機，下次還在。
signal done
var b := {}
var tab := "who"
var tabs := {}
var body := VBoxContainer.new()
var sc := ScrollContainer.new()
var foot := Ui.label("", 13, Ui.MUTED)
var sync: Array[Callable] = []    # 加減之後，每一列自己更新數字與按鈕

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	var bg := Ui.page()
	bg.bg_color.a = 1.0
	bg.set_border_width_all(0)
	add_theme_stylebox_override("panel", bg)
	visible = false
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	add_child(v)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 8)
	for t: Array in [["who", "角色"], ["st", "屬性"], ["items", "物品"]]:
		tabs[t[0]] = Ui.button(t[1], show_tab.bind(t[0]), 15)
		tabs[t[0]].custom_minimum_size.x = 80
		h.add_child(tabs[t[0]])
	v.add_child(Ui.head("建立倖存者", h, close, "返回"))
	sc.size_flags_vertical = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(sc)
	body.add_theme_constant_override("separation", 6)
	var m := MarginContainer.new()   # 右邊留一點，拖動條才不會貼到「＋」
	m.size_flags_horizontal = SIZE_EXPAND_FILL
	m.add_theme_constant_override("margin_right", 12)
	m.add_child(body)
	sc.add_child(m)
	var f := HBoxContainer.new()
	foot.size_flags_horizontal = SIZE_EXPAND_FILL
	f.add_child(foot)
	f.add_child(Ui.button("開始", start, 17))
	v.add_child(f)

func open() -> void:
	b = Build.read()
	visible = true
	show_tab("who")

func close() -> void:
	Build.write(b)
	visible = false

func start() -> void:
	b = Build.normal(b)
	Build.write(b)
	Build.now = b
	done.emit()

func update() -> void:
	for c in sync: c.call()
	foot.text = "屬性點　剩 %d / %d　　物品點數　剩 %d / %d　　生命 %d" % [Build.left(b), Stats.d.pts, Build.item_left(b), Stats.d.itemPts, roundi(Stats.d.hp * (1.0 + Stats.d.step * b.st.con))]

func show_tab(id: String) -> void:
	tab = id
	for k: String in tabs: tabs[k].add_theme_color_override("font_color", Ui.GOLD if k == id else Ui.MUTED)
	for c in body.get_children():
		body.remove_child(c)
		c.queue_free()
	sync.clear()
	sc.scroll_vertical = 0
	match id:
		"who": who()
		"st": attrs()
		"items": items()
	update()

func who() -> void:
	body.add_child(Ui.label("名字", 14, Ui.MUTED))
	var e := LineEdit.new()
	e.text = b.name
	e.max_length = 10
	e.placeholder_text = "輸入名字，不填就叫%s" % Stats.NOBODY
	e.custom_minimum_size = Vector2(300, 42)
	e.size_flags_horizontal = SIZE_SHRINK_BEGIN
	e.add_theme_font_size_override("font_size", 17)
	e.add_theme_color_override("font_color", Ui.INK)
	e.add_theme_stylebox_override("normal", Ui.box(Color("1c1d1a"), Color("5a574e")))
	e.add_theme_stylebox_override("focus", Ui.box(Color(0, 0, 0, 0), Ui.GOLD))
	e.text_changed.connect(func(t: String): b.name = t.strip_edges())
	e.text_submitted.connect(func(_t): e.release_focus())
	body.add_child(e)
	body.add_child(Ui.text("接下來到「屬性」分配點數、到「物品」挑選帶進旅館的東西。都不選也可以直接開始。", 13, Ui.MUTED))

func pair(minus: Callable, plus: Callable) -> Array:   # 一組「−」「＋」
	return [Ui.button("−", minus, 17), Ui.button("＋", plus, 17)]

func attrs() -> void:
	body.add_child(Ui.text("分配 %d 點，每項最多 %d。每 1 點大約快 5%%、強 5%%；之後升級每級另給 1 點。" % [Stats.d.pts, Stats.d.max], 12, Ui.MUTED))
	for k: String in Stats.d.attrs:
		var act := func(by: int) -> void: if Build.bump(b, k, by): update()
		var p := pair(act.bind(-1), act.bind(1))
		var r := CharUi.attr_row(k, b.st[k], 10, p)
		body.add_child(r)
		sync.append(func():
			var n: int = b.st[k]
			r.get_node("num").text = str(n)
			r.get_node("ruler").put(n)
			p[0].disabled = n <= 0
			p[1].disabled = n >= Stats.d.max or Build.left(b) <= 0)

func items() -> void:
	body.add_child(Ui.text("用 %d 點挑開局帶的東西，同一樣最多 %d 個。槍只能在旅館裡找。" % [Stats.d.itemPts, Stats.d.itemMax], 12, Ui.MUTED))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 26)
	g.add_theme_constant_override("v_separation", 8)
	g.size_flags_horizontal = SIZE_EXPAND_FILL
	body.add_child(g)
	for k: String in Stats.d.items:
		var r := HBoxContainer.new()
		r.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_theme_constant_override("separation", 8)
		g.add_child(r)
		var t := VBoxContainer.new()
		t.size_flags_horizontal = SIZE_EXPAND_FILL
		t.add_theme_constant_override("separation", 0)
		t.add_child(Ui.label("%s　%d 點" % [Items.title(k), Stats.d.items[k].c], 14))
		t.add_child(Ui.text(Stats.d.items[k].d, 11, Ui.MUTED))
		var num := Ui.label("0", 17)
		num.custom_minimum_size.x = 18
		num.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		var act := func(by: int) -> void: if Build.bump_item(b, k, by): update()
		var p := pair(act.bind(-1), act.bind(1))
		for c: Control in [t, p[0], num, p[1]]: r.add_child(c)
		for q: Button in p:
			q.custom_minimum_size = Vector2(44, 38)
			q.size_flags_vertical = SIZE_SHRINK_CENTER
		sync.append(func():
			var n: int = b.items.get(k, 0)
			num.text = str(n)
			num.add_theme_color_override("font_color", Ui.GOLD if n > 0 else Ui.MUTED)
			p[0].disabled = n <= 0
			p[1].disabled = n >= Stats.d.itemMax or Build.item_left(b) < Stats.d.items[k].c)
