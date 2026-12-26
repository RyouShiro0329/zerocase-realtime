extends SceneTree
# 搜索、背包、存檔的檢查，不開畫面。用法：node godot/tests/bag_ops.cjs /tmp/ops.json; godot --headless --path godot -s tests/loot.gd -- --ops=/tmp/ops.json
# 一、背包規則和舊版逐步比對　二、三層樓每個調查點都搜一次，東西一樣不少　三、撿、丟、互換、放不下　四、存檔讀回來一樣、壞掉的存檔不會害遊戲開不起來
var fails := 0
var cards: Array = []
var msgs: Array = []

func ok(name: String, cond: bool, extra: Variant = "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or str(extra) == "" else "：" + str(extra))
	if not cond: fails += 1

func _initialize() -> void:
	for a in OS.get_cmdline_user_args(): if a.begins_with("--ops="): bag_rules(JSON.parse_string(FileAccess.get_file_as_string(a.substr(6))))
	icons()
	var lvs := {}
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]: lvs[id] = Level.new(id)
	search_all(lvs)
	hands(lvs["hotel_2f"])
	saves(lvs)
	print("搜索與背包 全部通過" if fails == 0 else "搜索與背包 有 %d 項失敗" % fails)
	for id: String in lvs: lvs[id].free()
	quit(mini(fails, 1))

func norm(v: Variant) -> String: return JSON.stringify(JSON.parse_string(JSON.stringify(v)))   # 存檔讀回來的數字都是小數（55 → 55.0），內容一樣就算一樣

func flat(b: Bag) -> Array: return b.items.map(func(it): return [it.id, it.n])

func bag_rules(ops: Array) -> void:
	var b := Bag.new()
	var bad := ""
	for i in ops.size():
		var o: Dictionary = ops[i]
		if o.clear: b.items.clear()
		var got := b.add(o.id, int(o.n)) if o.op == "add" else b.take(o.id, int(o.n))
		var pos := b.layout().map(func(p): return [p.it.id, p.it.n, p.r, p.c])
		var same := func(x: Array, y: Array) -> bool: return x.size() == y.size() and range(x.size()).all(func(k): return range(x[k].size()).all(func(j): return x[k][j] == y[k][j]))
		if got != int(o.got) or b.count(o.id) != int(o.count) or b.used() != int(o.used) or not same.call(flat(b), o.items) or not same.call(pos, o.pos):
			bad = "第 %d 步 %s %s ×%d" % [i, o.op, o.id, o.n]
			break
	ok("背包：%d 步隨機放入、拿走，每一步都和舊版一樣" % ops.size(), bad == "" and ops.size() > 1000, bad)

func icons() -> void:   # 畫到介面上的圖要一直留著，不然會變成白塊
	var held := []
	for id: String in Items.defs: if Items.icon(id): held.append(weakref(Items.icon(id)))
	var want := Items.defs.values().filter(func(o): return o.icon != "").size()
	ok("圖示：%d 種道具的圖都載得到、用完還留著" % held.size(), held.size() == want and want > 15 and held.all(func(r): return r.get_ref() != null))

func maker(lv: Level) -> Loot:
	var l := Loot.new()
	l.me = Player.new()
	l.lv = lv
	l.card.connect(func(t, b): cards.append([t, b]))
	l.said.connect(func(t, _c): msgs.append(t))
	return l

func run(l: Loot, sec := 2.0) -> void:
	for i in roundi(sec / 0.05): l.tick(0.05, false)

func search_all(lvs: Dictionary) -> void:
	var l := maker(lvs["hotel_3f"])
	var want := {}
	var bad := PackedStringArray()
	var guns := []
	for id: String in lvs:
		l.lv = lvs[id]
		for s: Dictionary in l.lv.spots:
			l.me.at = s.from
			cards.clear()
			l.search(s)
			run(l, 1.4)
			if s.done or not cards.is_empty(): bad.append(s.name + " 還沒搜完就給東西")
			run(l, 0.4)
			if not s.done or cards.size() != 1: bad.append(s.name + " 沒有搜到")
			elif s.text != "" and not cards[0][1].begins_with(s.text.strip_edges()): bad.append(s.name + " 文字不對")
			for r: Dictionary in s.ob.get("rewards", []):
				want[r.kind] = want.get(r.kind, 0) + int(r.quantity)
				if not "你找到：" in cards[0][1]: bad.append(s.name + " 沒寫找到什麼")
				if Items.gun(r.kind): guns.append([r.kind, int(r.get("mag", 0))])
			cards.clear()
			l.search(s)
			run(l)
			if not cards.is_empty(): bad.append(s.name + " 可以搜兩次")
	ok("搜索：三層樓 %d 個調查點都搜得到，文字對、只給一次" % lvs.values().reduce(func(a, v): return a + v.spots.size(), 0), bad.is_empty(), "、".join(bad))
	var have := {}
	for it in l.bag.items: have[it.id] = have.get(it.id, 0) + it.n
	var onfloor := 0
	for id: String in lvs: for g in lvs[id].ground:
		have[g.id] = have.get(g.id, 0) + g.n
		onfloor += 1
	ok("搜索：背包加上放不下、留在地上的（%d 堆），總數和地圖檔一樣不少" % onfloor, want.size() > 20 and want.keys().all(func(k): return have.get(k, 0) == want[k]) and have.size() == want.size(), [want, have])
	ok("搜索：放不下的時候背包是滿的", onfloor > 0 and l.bag.used() == l.bag.cols * l.bag.rows, l.bag.used())
	ok("搜索：第一次拿到槍、近戰武器就裝備，槍裡的子彈對", l.bag.firearm == guns[0][0] and l.bag.mags[guns[0][0]] == guns[0][1] and l.bag.melee == "crowbar")
	var c: Array = l.bag.cond[guns[0][0]]
	ok("搜索：搜到的槍是舊的（狀態 40～95%，最大不低於目前）", c[0] >= 40 and c[0] <= 95 and c[1] >= c[0] and c[1] <= 100, c)
	l.me.free()
	l = maker(lvs["hotel_3f"])   # 主人 2026-12-26（D-018）
	for i in 2: l.grant({"text": "", "ob": {"rewards": [{"kind": "crowbar"}, {"kind": "pistol", "mag": 5}]}})
	ok("搜索：身上已經有同一種近戰武器照樣拿得到，槍還是一種只帶一把", l.bag.count("crowbar") == 2 and l.bag.count("pistol") == 1, l.bag.pack())
	l.me.free()

func hands(lv: Level) -> void:
	for g in lv.ground.duplicate(): lv.ground_remove(g.gid)
	var l := maker(lv)
	l.me.at = Vector2(14, 13.5)   # 2 樓走廊
	for a: Array in [["bandage", 3], ["pistol", 1], ["ammo9", 20]]: l.bag.add(a[0], a[1])
	l.bag.set_gun("pistol", 7, [61, 80, "eject", true, {"side": "laser"}])
	l.bag.equip("pistol")
	msgs.clear()
	ok("丟：裝備中的不能丟，先收起來", not l.drop(l.bag.items[1]) and lv.ground.is_empty() and "收起來" in msgs[0], msgs)
	l.unequip("pistol")
	ok("丟：槍放到地上，背包裡就沒有了", l.drop(l.bag.items[1]) and l.bag.count("pistol") == 0 and l.bag.mags.is_empty() and lv.ground.size() == 1)
	ok("丟：落在腳邊、站得到的地方", lv.ground[0].at.distance_to(l.me.at) < 0.5 and lv.roomy(lv.ground[0].at, 0.09))
	ok("撿：地上那把槍的子彈、狀態、卡彈、改裝都還在", l.pick(l.near()[0]))
	run(l)
	ok("撿：撿起來一模一樣", l.bag.count("pistol") == 1 and l.bag.mags.pistol == 7 and l.bag.gun_state("pistol") == [61.0, 80.0, "eject", true, {"side": "laser"}] and lv.ground.is_empty(), l.bag.gun_state("pistol"))
	l.put("pistol", 1, 3, [90, 90, "", false, {}])
	ok("撿：同一種槍只帶一把", not l.pick(l.near()[0]) and l.job.is_empty())
	lv.ground_remove(lv.ground[0].gid)
	l.put("water", 1)
	l.pick(l.near()[0])
	l.tick(0.2, false)
	l.tick(0.05, true)
	run(l)
	ok("撿：手還沒拿到就走開會中斷，東西留在地上", l.bag.count("water") == 0 and lv.ground.size() == 1)
	while l.bag.fits() and l.bag.add("bottle15", 2) > 0: pass
	ok("滿了：撿不起來，會說怎麼互換", not l.pick(l.near()[0]) and "互換" in msgs[-1])
	var band: Dictionary = l.bag.items[l.bag.items.find_custom(func(it): return it.id == "bandage")]
	ok("互換：地上的水換背包的繃帶", l.swap(l.near()[0], band))
	run(l)
	ok("互換：水進背包、繃帶三捲都在地上", l.bag.count("water") == 1 and l.bag.count("bandage") == 0 and lv.ground.size() == 1 and lv.ground[0].id == "bandage" and lv.ground[0].n == 3, lv.ground)
	l.put("fal", 1, 20, [90, 90, "", false, {}])
	var before := flat(l.bag)
	var fal: Dictionary = lv.ground[1]
	ok("互換：佔兩格的步槍換一格的水，放不下就什麼都不動", not l.swap(fal, l.bag.items[l.bag.items.find_custom(func(it): return it.id == "water")]) and flat(l.bag) == before and lv.ground.size() == 2)
	# 隔著玻璃、牆拿不到
	var walls := 0
	for o in lv.doors:
		if o.open or o.locked: continue
		var side := Vector2(0, 0.45) if o.wall[2] - o.wall[0] > o.wall[3] - o.wall[1] else Vector2(0.45, 0)
		if lv.reachable(o.at - side, o.at + side): walls += 1
	ok("隔著關上的門（玻璃門也算）拿不到東西", walls == 0, walls)
	l.me.free()

func saves(lvs: Dictionary) -> void:
	Save.path = OS.get_cache_dir().path_join("zc-save-test-%d.json" % OS.get_process_id())
	Save.remove()
	ok("存檔：沒有檔案就是沒有存檔", Save.read().is_empty())
	var b := Bag.new()
	for a: Array in [["bandage", 4], ["pistol", 1], ["crowbar", 1], ["water", 2]]: b.add(a[0], a[1])
	b.set_gun("pistol", 5, [55, 70, "feed", false, {"side": "laser"}])
	b.equip("pistol")
	b.equip("crowbar")
	for id: String in lvs: lvs[id].set_door(lvs[id].doors[1], true)
	var fl := {}
	for id: String in lvs: fl[id] = lvs[id].pack()
	var s := {"v": Save.VER, "at": 1.0e9, "name": "旅館 2 樓", "f": "hotel_2f", "me": {"x": 14.0, "z": 13.5}, "bag": b.pack(), "fl": fl}
	ok("存檔：寫得進去、讀得回來", Save.write(s) and Save.valid(Save.read()))
	var kept := FileAccess.get_file_as_string(Save.path)
	DirAccess.make_dir_absolute(Save.path + ".new")   # 旁邊那個檔的位置被資料夾佔住＝新的一份寫不進去
	var failed := not Save.write({"v": Save.VER})
	DirAccess.remove_absolute(Save.path + ".new")
	ok("存檔：新的一份寫不進去時，舊的那一份原封不動", failed and FileAccess.get_file_as_string(Save.path) == kept, failed)
	var r := Save.read()
	var b2 := Bag.new()
	b2.unpack(r.bag)
	ok("存檔：背包、裝備、槍的狀態一樣", norm(b2.pack()) == norm(b.pack()), [b2.pack(), b.pack()])
	var diff := PackedStringArray()
	for id: String in lvs:
		var lv := Level.new(id)
		lv.unpack(r.fl[id])
		var now := lv.pack()
		for k: String in now: if norm(now[k]) != norm(fl[id][k]): diff.append("%s %s %s %s" % [id, k, norm(now[k]), norm(fl[id][k])])
		if lv.opaque(lv.doors[1].at) and lv.doors[1].look != "auto": diff.append(id + " 開著的門還擋視線")
		lv.free()
	ok("存檔：三層樓搜過的點、門、地上的東西都一樣", diff.is_empty(), "、".join(diff))
	var text := FileAccess.get_file_as_string(Save.path)
	var broken := 0
	for t: String in ["", "{", text.left(text.length() / 2), "[]", "null", text.replace("\"v\":1", "\"v\":99"), JSON.stringify({"v": 1, "f": "hotel_2f"})]:
		var f := FileAccess.open(Save.path, FileAccess.WRITE)
		f.store_string(t)
		f.close()
		if not Save.read().is_empty(): broken += 1
	ok("存檔：空的、寫到一半的、別的版本的，都當成沒有存檔", broken == 0, broken)
	b2.unpack({"items": [["拿掉的道具", 3], ["bandage", 2]], "firearm": "拿掉的槍", "mags": {"拿掉的槍": 3}})
	ok("存檔：改版拿掉的道具略過，其他照讀", flat(b2) == [["bandage", 2]] and b2.firearm == "" and b2.melee == "fists" and b2.mags.is_empty())
	Save.remove()
