class_name CreateUi
extends Control
# 建立倖存者（照 src/build.js）：取名字、分配屬性、挑開局物品。主選單開新的一局時先進這一頁；配好的東西留在這台手機，下次還在。
signal done
var b := {}
var tab := "who"
var tabs := {}
var body := VBoxContainer.new()
var sc := ScrollContainer.new()
var foot := HBoxContainer.new()    # 剩幾點、生命多少
var go: Button
var sync: Array[Callable] = []    # 加減之後，每一列自己更新數字與按鈕

func _ready() -> void:
	visible = false
	var tab_box := HBoxContainer.new()
	tab_box.add_theme_constant_override("separation", 6)
	for t: Array in [["who", "角色"], ["st", "屬性"], ["items", "物品"]]:
		tabs[t[0]] = Ui.button(t[1], show_tab.bind(t[0]), 14)
		tabs[t[0]].custom_minimum_size = Vector2(72, 34)
		tab_box.add_child(tabs[t[0]])
	var v := Ui.page(self, "建立倖存者", [tab_box, Ui.spring()], close, "返回", true)
	sc.size_flags_vertical = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(sc)
	body.add_theme_constant_override("separation", 3)
	var m := MarginContainer.new()   # 右邊留一點，拖動條才不會貼到「＋」
	m.size_flags_horizontal = SIZE_EXPAND_FILL
	m.size_flags_vertical = SIZE_EXPAND_FILL
	m.add_theme_constant_override("margin_right", 10)
	m.add_child(body)
	sc.add_child(m)
	v.add_child(Ui.rule())
	var f := HBoxContainer.new()
	foot.size_flags_horizontal = SIZE_EXPAND_FILL
	foot.add_theme_constant_override("separation", 6)
	f.add_child(foot)
	go = Ui.gold(Ui.button("開始", start, 17))
	go.custom_minimum_size = Vector2(130, 42)
	f.add_child(go)
	v.add_child(f)

func open(word := "開始") -> void:   # word：在房間裡改角色時是「改好了」
	go.text = word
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
	for c in foot.get_children():
		foot.remove_child(c)
		c.queue_free()
	for t: Array in [["屬性點", Build.left(b), Stats.d.pts], ["物品點數", Build.item_left(b), Stats.d.itemPts], ["生命", roundi(Stats.d.hp * (1.0 + Stats.d.step * b.st.con)), 0]]:
		foot.add_child(Ui.label(t[0] + ("　剩" if t[2] > 0 else ""), 12, Ui.MUTED))
		foot.add_child(Ui.strong(Ui.label(str(t[1]), 17, Ui.GOLD if t[1] > 0 and t[2] > 0 else Ui.INK)))
		foot.add_child(Ui.label("／%d　　" % t[2] if t[2] > 0 else "", 12, Ui.MUTED))

func show_tab(id: String) -> void:
	tab = id
	for k: String in tabs: Ui.lit(tabs[k], k == id)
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

func who() -> void:   # 左邊立繪，右邊名字與目前配了什麼
	var h := HBoxContainer.new()
	h.size_flags_vertical = SIZE_EXPAND_FILL
	h.add_theme_constant_override("separation", 22)
	body.add_child(h)
	var frame := Panel.new()
	frame.custom_minimum_size = Vector2(230, 236)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	frame.add_theme_stylebox_override("panel", Ui.box(Color.BLACK, Color("57544a"), 0.0, 5))
	var pic := Ui.picture("res://pack/cat_custom.webp")
	pic.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 1)
	frame.add_child(pic)
	h.add_child(frame)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 8)
	h.add_child(v)
	v.add_child(Ui.label("名字", 13, Ui.MUTED))
	var e := LineEdit.new()
	e.text = b.name
	e.max_length = 10
	e.placeholder_text = "不填就叫%s" % Stats.NOBODY
	e.custom_minimum_size.y = 44
	e.add_theme_font_size_override("font_size", 18)
	e.add_theme_font_override("font", Ui.name_font(b.name))
	e.add_theme_color_override("font_color", Ui.INK)
	e.add_theme_color_override("font_placeholder_color", Color(Ui.MUTED, 0.7))
	e.add_theme_stylebox_override("normal", Ui.box(Color("0c0d0b"), Color("5a574e")))
	e.add_theme_stylebox_override("focus", Ui.box(Color(0, 0, 0, 0), Ui.GOLD))
	e.text_changed.connect(func(t: String):
		b.name = t.strip_edges()
		e.add_theme_font_override("font", Ui.name_font(t)))
	e.text_submitted.connect(func(_t): e.release_focus())
	v.add_child(e)
	var has := []
	for k: String in Stats.d.items: if b.items.get(k, 0) > 0: has.append(Items.amount(k, b.items[k]))
	for t: Array in [["屬性", "　".join(Stats.d.attrs.map(func(k): return "%s %d" % [Stats.d.name[k], b.st[k]]))], ["帶著", "、".join(has) if not has.is_empty() else "什麼都沒帶"]]:
		v.add_child(Ui.rule())
		var r := HBoxContainer.new()
		r.add_theme_constant_override("separation", 16)
		r.add_child(Ui.label(t[0], 13, Ui.GOLD))
		var l := Ui.text(t[1], 13, Color("d8d2c4"))
		l.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_child(l)
		v.add_child(r)
	v.add_child(Ui.rule())
	v.add_child(Ui.text("到「屬性」分配點數、到「物品」挑選帶進旅館的東西。都不選也可以直接開始。", 12, Ui.MUTED))

func pair(minus: Callable, plus: Callable) -> Array:   # 一組「−」「＋」
	return [Ui.button("−", minus, 17), Ui.button("＋", plus, 17)]

func attrs() -> void:
	body.add_child(Ui.text("分配 %d 點，每項最多 %d。每 1 點大約快 5%%、強 5%%；之後升級每級另給 1 點。" % [Stats.d.pts, Stats.d.max], 12, Ui.MUTED))
	for k: String in Stats.d.attrs:
		var act := func(by: int) -> void: if Build.bump(b, k, by): update()
		var p := pair(act.bind(-1), act.bind(1))
		var r := CharUi.attr_row(k, b.st[k], 10, p)
		body.add_child(r)
		if k != Stats.d.attrs[-1]: body.add_child(Ui.rule())
		sync.append(func():
			var n: int = b.st[k]
			r.get_node("num").text = str(n)
			r.get_node("num").add_theme_color_override("font_color", Ui.GOLD if n > 0 else Ui.INK)
			r.get_node("ruler").put(n)
			p[0].disabled = n <= 0
			p[1].disabled = n >= Stats.d.max or Build.left(b) <= 0)

func items() -> void:
	body.add_child(Ui.text("用 %d 點挑開局帶的東西，同一樣最多 %d 個。槍只能在旅館裡找。" % [Stats.d.itemPts, Stats.d.itemMax], 12, Ui.MUTED))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 24)
	g.add_theme_constant_override("v_separation", 4)
	g.size_flags_horizontal = SIZE_EXPAND_FILL
	body.add_child(g)
	for k: String in Stats.d.items:
		var r := HBoxContainer.new()
		r.size_flags_horizontal = SIZE_EXPAND_FILL
		r.custom_minimum_size.y = 56
		r.add_theme_constant_override("separation", 7)
		g.add_child(r)
		var pic := Ui.Pic.new(k, Vector2(48, 48))
		pic.size_flags_vertical = SIZE_SHRINK_CENTER
		r.add_child(pic)
		var t := VBoxContainer.new()
		t.size_flags_horizontal = SIZE_EXPAND_FILL
		t.alignment = BoxContainer.ALIGNMENT_CENTER
		t.add_theme_constant_override("separation", 0)
		var top := HBoxContainer.new()
		top.add_theme_constant_override("separation", 7)
		top.add_child(Ui.strong(Ui.label(Items.title(k), 14)))
		var price := Ui.label("%d 點" % Stats.d.items[k].c, 11, Ui.GOLD)
		price.size_flags_vertical = SIZE_SHRINK_CENTER
		top.add_child(price)
		t.add_child(top)
		var d := Ui.text(Stats.d.items[k].d, 11, Ui.MUTED)   # 說明最多兩行，每一列一樣高
		d.max_lines_visible = 2
		d.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		t.add_child(d)
		var num := Ui.strong(Ui.label("0", 17))
		num.custom_minimum_size.x = 18
		num.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		num.size_flags_vertical = SIZE_SHRINK_CENTER
		var act := func(by: int) -> void: if Build.bump_item(b, k, by): update()
		var p := pair(act.bind(-1), act.bind(1))
		for c: Control in [t, p[0], num, p[1]]: r.add_child(c)
		for q: Button in p:
			q.custom_minimum_size = Vector2(40, 38)
			q.size_flags_vertical = SIZE_SHRINK_CENTER
		sync.append(func():
			var n: int = b.items.get(k, 0)
			num.text = str(n)
			num.add_theme_color_override("font_color", Ui.GOLD if n > 0 else Ui.MUTED)
			p[0].disabled = n <= 0
			p[1].disabled = n >= Stats.d.itemMax or Build.item_left(b) < Stats.d.items[k].c)
