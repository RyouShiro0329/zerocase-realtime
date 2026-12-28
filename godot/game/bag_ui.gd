class_name BagUi
extends Control
# 背包頁：左邊格子，中間是選到的東西與可以做的事，右邊是自己（doll.gd）。打開時角色停下、時間照走。
signal to_equip
var loot: Loot
var chore: Chore
var gun := ""          # 正在看這把槍的改裝欄位；空的＝一般的背包頁
var slot := ""         # 展開了哪一欄
var grid: BagGrid
var cap := Ui.label("", 13, Ui.MUTED)
var side := VBoxContainer.new()
var doll: Doll

func _init(l: Loot) -> void:
	loot = l
	visible = false

func _ready() -> void:
	var eq := Ui.button("裝備", func():
		close()
		to_equip.emit(), 14)
	eq.custom_minimum_size = Vector2(72, 34)
	var v := Ui.page(self, "背包", [cap, Ui.spring(), eq], close)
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
			gun = ""
			Sfx.play("click", 0.6)
			refresh())
	var sc := ScrollContainer.new()
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	h.add_child(sc)
	side.size_flags_horizontal = SIZE_EXPAND_FILL
	side.add_theme_constant_override("separation", 8)
	sc.add_child(side)
	doll = Doll.new(loot)
	doll.size_flags_vertical = SIZE_EXPAND_FILL
	h.add_child(doll)

func open(mod := "") -> void:   # mod：直接看這把槍的改裝欄位（裝備頁的「改裝」）
	grid.sel = {}
	gun = mod
	slot = ""
	visible = true
	Sfx.play("zipper", 0.7)
	refresh()

func close() -> void: visible = false

func refresh() -> void:
	var bag := loot.bag
	if loot.index(grid.sel) < 0: grid.sel = {}
	grid.tall = size.y - 70.0 - Ui.safe().y - Ui.safe().w
	grid.refresh()
	cap.text = "%d / %d 格" % [bag.used(), bag.cols * bag.rows]
	for c in side.get_children():
		side.remove_child(c)
		c.queue_free()
	var mod: bool = gun != "" and (grid.sel.is_empty() or grid.sel.id == gun)
	doll.visible = not mod   # 改裝頁要用整排的寬度
	doll.custom_minimum_size.x = minf(180.0, size.x * 0.2)
	if mod: return mods(gun)
	if grid.sel.is_empty():
		side.add_child(Ui.label("點一個物品查看。" if not bag.items.is_empty() else "背包是空的。", 14, Ui.MUTED))
		side.add_child(Ui.rule())
		side.add_child(StatusCard.new(loot.me))
		side.add_child(Ui.text("狀況　%s" % StatusCard.ills(loot.me), 12, Color("a8a090")))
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
	t.add_child(Ui.strong(Ui.text(Items.title(id), 17)))
	t.add_child(Ui.text(about(bag, id), 12, Color("a8a090")))
	if it.has("d"): t.add_child(Ui.label("耐久 " + Items.wear(id, it.d), 12, Ui.RED if Items.worn(id, it.d) else Ui.INK))
	top.add_child(t)
	side.add_child(top)
	side.add_child(Ui.rule())
	var about_l := Ui.text(Items.defs[id].desc + ("\n" + Items.toss[id].tip if Items.toss.has(id) else ""), 14, Color("d8d2c4"))
	about_l.add_theme_constant_override("line_spacing", 4)
	side.add_child(about_l)
	var row := HFlowContainer.new()   # 槍有裝備、保養、改裝、丟：一排放不下就換行
	row.add_theme_constant_override("h_separation", 8)
	row.add_theme_constant_override("v_separation", 8)
	side.add_child(row)
	if Chore.label(id) != "": row.add_child(Ui.button(Chore.label(id), work.bind(chore.use.bind(id)), 15))
	if bag.in_use(it):
		row.add_child(Ui.button("收起", act.bind(loot.unequip.bind(id)), 15))
		if Items.gun(id): tune(row, id)
	else:
		if Items.toss.has(id): row.add_child(Ui.button("收起", act.bind(loot.unequip.bind(id)), 15) if bag.toss == id and bag.hand == "throw" else Ui.button("拿在手上", act.bind(loot.equip.bind(id)), 15))
		if Items.gun(id) or Items.melee.has(id): row.add_child(Ui.button("裝備", act.bind(loot.equip.bind(id, it)), 15))
		if Items.gun(id): tune(row, id)
		row.add_child(Ui.button("丟在地上", act.bind(loot.drop.bind(it)), 15))
	for b: Button in row.get_children(): b.custom_minimum_size.x = 112   # 旁邊站著人，窄一點才排得下兩個

func tune(row: Control, id: String) -> void:   # 槍的保養與改裝
	if Items.bow(id): return
	if loot.bag.count("gunkit") > 0: row.add_child(Ui.button("保養", work.bind(chore.service.bind(id)), 15))
	if not Items.wpn[id].get("slots", []).is_empty(): row.add_child(Ui.button("改裝", page.bind(id, ""), 15))

func page(id: String, s: String) -> void:
	gun = id
	slot = s
	refresh()

func mods(id: String) -> void:   # 改裝：一欄一列，照現實構造有哪些欄位；空的可以選零件
	var bag := loot.bag
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	h.add_child(Ui.button("返回", page.bind("", ""), 15))
	h.add_child(Ui.title("改裝：" + Items.title(id), 16, 1))
	side.add_child(h)
	side.add_child(Ui.rule())
	var on: Dictionary = bag.mods.get(id, {})
	for s: String in Items.wpn[id].slots:
		var cur: String = on.get(s, "")
		var r := HBoxContainer.new()
		r.add_theme_constant_override("separation", 10)
		var a := Ui.label(Items.d.slot[s], 14, Ui.GOLD)
		a.custom_minimum_size.x = 64
		var b := Ui.label(Items.title(cur) if cur != "" else "空", 14, Ui.INK if cur != "" else Ui.MUTED)
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		r.add_child(a)
		r.add_child(b)
		r.add_child(Ui.button("拆下（%s 秒）" % Chore.num(chore.mod_time(cur, false)), work.bind(chore.mod.bind(id, s, "")), 14) if cur != "" else Ui.button("收合" if slot == s else "選零件", page.bind(id, "" if slot == s else s), 14))
		side.add_child(r)
		if slot != s or cur != "": continue
		var have := {}
		for it in bag.items: if Items.part.has(it.id) and Items.part[it.id].slot == s: have[it.id] = true
		if have.is_empty(): side.add_child(Ui.text("　背包裡沒有能裝在這一欄的零件。", 13, Ui.MUTED))
		for p: String in have:
			side.add_child(Ui.button("裝上%s（%s 秒）" % [Items.title(p), Chore.num(chore.mod_time(p, true))], work.bind(chore.mod.bind(id, s, p)), 14) if Bag.part_fits(p, id) else Ui.text("　%s：這把槍裝不上。" % Items.title(p), 13, Ui.MUTED))
	for p: String in on.values(): if Items.part[p].has("hip"): side.add_child(Ui.text("%s：腰射與移動時的瞄準線 ×%s（最細不變）。" % [Items.title(p), Chore.num(Items.part[p].hip)], 13, Ui.OK))
	side.add_child(Ui.text("裝上、拆下時要停下來，不能移動；受傷會中斷，零件不會不見。", 12, Ui.MUTED))

func work(cb: Callable) -> void:   # 要停下來做幾秒的事：開始了就關掉背包
	if cb.call(): close()

func act(cb: Callable) -> void:
	cb.call()
	refresh()

static func about(bag: Bag, id: String) -> String:   # 名字下面那幾行：類別、彈藥、狀態
	if Items.gun(id):
		var w: Dictionary = Items.wpn[id]
		var ammo := "%s %d / %d %s・備用 %d %s" % ["已裝" if Items.bow(id) else "槍內", bag.mags.get(id, 0), w.cap, w.get("unit", "發"), bag.count(w.ammo), w.get("unit", "發")]
		if Items.bow(id): return "%s\n%s\n%s" % [Items.d.wcls[w.cls], ammo, "站著拉滿才射得出去" if w.has("draw") else "上好弦以後隨時可以射"]
		var c := bag.state(id)
		var more := ""
		var on: Array = bag.mods.get(id, {}).values()
		if not on.is_empty(): more += "\n改裝：" + "、".join(on.map(func(k): return Items.title(k)))
		if bag.jam.has(id): more += "\n卡彈：" + Jam.kind[bag.jam[id].k].name if bag.jam[id].known else "\n卡彈（還沒檢查）"
		if bag.heat.get(id, 0.0) > Jam.d.heatHot: more += "\n槍管過熱"
		return "%s\n%s\n%s・%s\n狀態 %d／最大 %d%%（%s）" % [Items.d.wcls[w.cls], ammo, "%d 發點放" % w.burst if w.mode == "burst" else Items.MODE[w.mode], "逐發填彈" if w.reload == "single" else "更換彈匣", roundi(c[0]), roundi(c[1]), Jam.word(c[0])] + more
	if Items.toss.has(id):
		var x: Dictionary = Items.toss[id]
		return "%s・%d 個\n砸中 %d～%d%s" % [Items.d.wcls.throw, bag.count(id), x.dmg[0], x.dmg[1], "，之後身上著火" if x.has("fire") else ""]
	if Items.melee.has(id): return Items.d.wcls[Items.melee[id].cls]
	if Items.defs[id].cat == "ammunition":
		var who := Items.wpn.keys().filter(func(k): return Items.wpn[k].ammo == id).map(func(k): return Items.title(k))
		return "%d %s・%s 使用" % [bag.count(id), Items.wpn[Items.wpn.keys().filter(func(k): return Items.wpn[k].ammo == id)[0]].get("unit", "發"), "、".join(who)]
	if Items.part.has(id): return "改裝零件（%s）・%d 個\n裝得上：%s" % [Items.d.slot[Items.part[id].slot], bag.count(id), "、".join(Items.part[id].guns.map(func(k): return Items.title(k)))]
	var k: String = Items.d.iname.get(Items.d.icls.get(id, ""), "")
	return "・".join([k, "%d 個" % bag.count(id)].filter(func(s): return s != ""))
