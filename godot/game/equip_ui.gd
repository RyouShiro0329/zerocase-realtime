class_name EquipUi
extends Control
# 裝備頁（照 src/equipui.js）：左邊槍、近戰兩格一樣大，有準備要丟的東西時多一格投擲；手上那一格金框，點別格就換成拿那一樣。右邊是這把槍的改裝欄位。
signal to_bag(gun: String)     # 上方「背包」（空的）；「改裝」：背包頁打開這把槍的改裝欄位
var loot: Loot
var left := VBoxContainer.new()
var right := VBoxContainer.new()

func _init(l: Loot) -> void:
	loot = l
	visible = false

func _ready() -> void:
	var b := Ui.button("背包", func():
		close()
		to_bag.emit(""), 14)
	b.custom_minimum_size = Vector2(72, 34)
	var v := Ui.page(self, "裝備", [Ui.spring(), b], close)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 16)
	h.size_flags_vertical = SIZE_EXPAND_FILL
	v.add_child(h)
	for c: VBoxContainer in [left, right]:
		c.size_flags_horizontal = SIZE_EXPAND_FILL
		c.size_flags_stretch_ratio = 1.0
		c.add_theme_constant_override("separation", 6)
	left.add_theme_constant_override("separation", 10)
	h.add_child(left)
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.add_child(right)
	h.add_child(sc)

func open() -> void:
	visible = true
	refresh()

func close() -> void: visible = false

func refresh() -> void:
	for b: Node in [left, right]:
		for c in b.get_children():
			b.remove_child(c)
			c.queue_free()
	var bag := loot.bag
	var g := bag.firearm
	if g != "":
		var w: Dictionary = Items.wpn[g]
		var c: float = bag.state(g)[0]
		var bow := Items.bow(g)
		var more := "　卡彈" if bag.jam.has(g) else "　過熱" if bag.heat.get(g, 0.0) > Jam.d.heatHot else ""
		slot("gun", "弓弩" if bow else "槍", g, Items.title(g), "%s %d／%d　備用 %d" % ["已裝" if bow else "槍內", bag.mags.get(g, 0), w.cap, bag.count(w.ammo)], "" if bow else "狀態 %d%%%s" % [int(c), more], Ui.RED if more != "" else Jam.color(c), true)
	else: slot("gun", "槍", "", "沒有", "在背包點一把槍，按「裝備」。", "", Ui.MUTED, false)
	var m: Dictionary = Items.melee[bag.melee]
	var d: int = bag.blade().get("d", 0)
	slot("melee", "近戰", bag.melee, Items.title(bag.melee) if bag.melee != "fists" else str(Items.d.fists), "傷害 %d～%d" % m.dmg.map(func(n): return roundi(n * loot.me.stats.melee_dmg(m))), "耐久 " + Items.wear(bag.melee, d) if d > 0 else "", Ui.RED if Items.worn(bag.melee, d) else Ui.INK, bag.melee != "fists")
	if bag.toss != "": slot("throw", "投擲", bag.toss, Items.title(bag.toss), "還有 %d 個" % bag.count(bag.toss), "", Ui.INK, true)
	var slots: Array = Items.wpn[g].get("slots", []) if g != "" else []
	right.add_child(Ui.label("槍的改裝", 12, Ui.MUTED))
	if slots.is_empty(): right.add_child(Ui.text("%s沒有可以改裝的地方。" % Items.title(g) if g != "" else "沒有裝備槍。", 13, Ui.MUTED))
	for s: String in slots:
		var on: String = bag.mods.get(g, {}).get(s, "")
		var p := PanelContainer.new()
		p.add_theme_stylebox_override("panel", Plate.new(Color("15140f"), Color("0b0b09"), Ui.EDGE, Vector2(10, 5), 0.0, 0.0, 0.0))
		var h := HBoxContainer.new()
		var a := Ui.label(Items.d.slot[s], 13, Ui.GOLD)
		a.custom_minimum_size.x = 82
		h.add_child(a)
		h.add_child(Ui.label(Items.title(on) if on != "" else "空著", 13, Ui.INK if on != "" else Color("77746a")))
		p.add_child(h)
		right.add_child(p)
	if not slots.is_empty(): right.add_child(Ui.gold(Ui.button("改裝", func():
		close()
		to_bag.emit(g), 14)))

func slot(hand: String, cap: String, id: String, name_text: String, sub: String, cond: String, col: Color, off: bool) -> void:
	var on := loot.bag.hand == hand
	var p := Button.new()   # 整格都能點：換成手上拿這一把
	p.focus_mode = FOCUS_NONE
	p.custom_minimum_size.y = 118 if loot.bag.toss == "" else 98
	p.size_flags_horizontal = SIZE_EXPAND_FILL
	for k: String in ["normal", "hover", "pressed", "disabled"]: p.add_theme_stylebox_override(k, Plate.new(Color("1a1914"), Color("0c0c0a"), Ui.GOLD if on else Ui.LINE, Vector2(12, 8), 14.0, 0.45))
	p.disabled = on or hand == "gun" and id == ""
	p.pressed.connect(func():
		loot.me.arms.swap_hand(hand)
		refresh())
	var h := HBoxContainer.new()
	h.set_anchors_and_offsets_preset(PRESET_FULL_RECT, PRESET_MODE_MINSIZE, 12)
	h.mouse_filter = MOUSE_FILTER_IGNORE
	h.add_theme_constant_override("separation", 14)
	p.add_child(h)
	var pic := Ui.Pic.new(id if Items.has(id) else "", Vector2(104, 74) if loot.bag.toss == "" else Vector2(92, 62))
	pic.size_flags_vertical = SIZE_SHRINK_CENTER
	h.add_child(pic)
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.mouse_filter = MOUSE_FILTER_IGNORE
	v.add_theme_constant_override("separation", 1)
	h.add_child(v)
	v.add_child(Ui.label("%s%s" % [cap, "・手上" if on else ""], 11, Ui.GOLD if on else Ui.MUTED))
	v.add_child(Ui.strong(Ui.label(name_text, 16)))
	v.add_child(Ui.text(sub, 12, Color("a8a090")))
	if cond != "": v.add_child(Ui.label(cond, 12, col))
	if off:
		var b := Ui.button("收起", func():
			loot.unequip(id)
			refresh(), 13)
		b.custom_minimum_size = Vector2(64, 34)
		b.size_flags_vertical = SIZE_SHRINK_CENTER
		h.add_child(b)
	left.add_child(p)
