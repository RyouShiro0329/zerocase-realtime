class_name BagUi
extends PanelContainer
# 背包頁：左邊格子，右邊是選到的東西與可以做的事。打開時角色停下、時間照走。
var loot: Loot
var grid: BagGrid
var cap := Ui.label("", 13, Ui.MUTED)
var side := VBoxContainer.new()

func _init(l: Loot) -> void:
	loot = l
	visible = false

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_theme_stylebox_override("panel", Ui.page())
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	add_child(v)
	v.add_child(Ui.head("背包", cap, close))
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 18)
	h.size_flags_vertical = SIZE_EXPAND_FILL
	v.add_child(h)
	grid = BagGrid.new(loot.bag, 62.0)
	grid.size_flags_vertical = SIZE_SHRINK_BEGIN
	h.add_child(grid)
	grid.gui_input.connect(func(e: InputEvent):
		if e is InputEventMouseButton and e.pressed:
			grid.sel = grid.item_at(e.position)
			Sfx.play("click", 0.6)
			refresh())
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	h.add_child(sc)
	side.size_flags_horizontal = SIZE_EXPAND_FILL
	side.add_theme_constant_override("separation", 8)
	sc.add_child(side)

func open() -> void:
	grid.sel = {}
	visible = true
	Sfx.play("zipper", 0.7)
	refresh()

func close() -> void: visible = false

func refresh() -> void:
	var bag := loot.bag
	if loot.index(grid.sel) < 0: grid.sel = {}
	grid.refresh()
	cap.text = "%d / %d 格" % [bag.used(), bag.cols * bag.rows]
	for c in side.get_children():
		side.remove_child(c)
		c.queue_free()
	if grid.sel.is_empty():
		side.add_child(Ui.label("點一個物品查看。" if not bag.items.is_empty() else "背包是空的。", 14, Ui.MUTED))
		side.add_child(Ui.label("槍　　%s\n近戰　%s" % [Items.title(bag.firearm) if bag.firearm != "" else "沒有", Items.title(bag.melee) if bag.melee != "fists" else Items.d.fists], 14))
		return
	var it := grid.sel
	var id: String = it.id
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 12)
	var pic := Ui.Pic.new(id, Vector2(96, 64))
	pic.size_flags_vertical = SIZE_SHRINK_BEGIN
	top.add_child(pic)
	var t := VBoxContainer.new()
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	t.add_child(Ui.label(Items.title(id), 16))
	t.add_child(Ui.text(about(bag, id), 12, Color("a8a090")))
	top.add_child(t)
	side.add_child(top)
	side.add_child(Ui.text(Items.defs[id].desc, 14, Color("d8d2c4")))
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	side.add_child(row)
	if Vitals.HEAL.has(id): row.add_child(Ui.button(Vitals.HEAL[id].label, use.bind(id), 15))
	if bag.equipped(id): row.add_child(Ui.button("收起", act.bind(loot.unequip.bind(id)), 15))
	else:
		if Items.gun(id) or Items.melee.has(id): row.add_child(Ui.button("裝備", act.bind(loot.equip.bind(id)), 15))
		row.add_child(Ui.button("丟在地上", act.bind(loot.drop.bind(it)), 15))

func use(id: String) -> void:   # 用藥：關掉背包、停下來處理
	loot.job = {}
	if loot.me.vit.use(id): close()

func act(cb: Callable) -> void:
	cb.call()
	refresh()

static func about(bag: Bag, id: String) -> String:   # 名字下面那幾行：類別、彈藥、狀態
	if Items.gun(id):
		var w: Dictionary = Items.wpn[id]
		var c: Array = bag.cond.get(id, [100, 100])
		var word := "良好" if c[0] >= 93 else "磨損" if c[0] >= 60 else "很差" if c[0] >= 30 else "快壞了"
		return "%s\n槍內 %d / %d 發・備用 %d 發\n%s・%s\n狀態 %d%%／最大 %d%%（%s）" % [Items.d.wcls[w.cls], bag.mags.get(id, 0), w.cap, bag.count(w.ammo), "%d 發點放" % w.burst if w.mode == "burst" else Items.MODE[w.mode], "逐發填彈" if w.reload == "single" else "更換彈匣", c[0], c[1], word]
	if Items.melee.has(id): return Items.d.wcls[Items.melee[id].cls]
	if Items.defs[id].cat == "ammunition":
		var who := Items.wpn.keys().filter(func(k): return Items.wpn[k].ammo == id).map(func(k): return Items.title(k))
		return "%d 發・%s 使用" % [bag.count(id), "、".join(who)]
	if Items.part.has(id): return "改裝零件（%s）・%d 個\n裝得上：%s" % [Items.d.slot[Items.part[id].slot], bag.count(id), "、".join(Items.part[id].guns.map(func(k): return Items.title(k)))]
	var k: String = Items.d.iname.get(Items.d.icls.get(id, ""), "")
	return "・".join([k, "%d 個" % bag.count(id)].filter(func(s): return s != ""))
