extends SceneTree
# 屬性、經驗、升級、建立倖存者的檢查，不開畫面。
# 用法：node godot/tests/grow_ops.cjs /tmp/grow.json; godot --headless --path godot -s tests/grow.gd -- --ops=/tmp/grow.json
# 一、和舊版的模組逐項比對　二、屬性真的有接到遊戲裡（時間、傷害、生命、背包）　三、經驗從哪裡來　四、開局物品　五、存檔（也讀得進第 4 段以前的）　六、頭像、裝置編號、隊友那一筆存檔
var fails := 0
var msgs: Array = []
var lv: Level
var me: Player
var b: Battle
var c: Chore
var l: Loot
var bag: Bag
var a: Arms

func ok(name: String, cond: bool, extra: Variant = "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or str(extra) == "" else "：" + str(extra))
	if not cond: fails += 1

func _initialize() -> void:
	seed(9)
	fresh()
	for x in OS.get_cmdline_user_args(): if x.begins_with("--ops="): same_as_web(JSON.parse_string(FileAccess.get_file_as_string(x.substr(6))))
	in_game()
	earning()
	loadout()
	saves()
	faces()
	print("屬性與升級 全部通過" if fails == 0 else "屬性與升級 有 %d 項失敗" % fails)
	quit(mini(fails, 1))

func fresh(attr := {}) -> void:   # 走廊上，沒有感染者
	if lv: lv.free()
	if me:
		me.free()
		b.fx.free()
	lv = Level.new("hotel_3f")
	for f in lv.foes: f.free()
	lv.foes.clear()
	me = Player.new()
	me.at = Vector2(20.5, 14.5)
	b = Battle.new()
	b.me = me
	b.lv = lv
	b.fx = Fx.new()
	l = Loot.new()
	l.me = me
	l.lv = lv
	c = Chore.new()
	c.loot = l
	c.b = b
	bag = l.bag
	a = me.arms
	a.bag = bag
	a.b = b
	a.roll = func(_g, _c, _h): return ""
	for s: Signal in [b.said, a.said, me.vit.said, c.said, me.needs.said, me.stats.said, l.said]: s.connect(func(t, _c): msgs.append(t))
	me.stats.attr.merge(attr, true)
	me.grown()
	msgs.clear()

func step(sec: float) -> void:
	for i in roundi(sec * 60):
		me.vit.tick(1 / 60.0, 0.0)
		c.tick(1 / 60.0)
		me.tick(1 / 60.0, Vector2.ZERO, lv)
		a.tick(1 / 60.0)
		b.tick(1 / 60.0)
		l.tick(1 / 60.0, false)

func said(t: String) -> bool: return msgs.any(func(m): return t in m)
func ints(o: Dictionary) -> Dictionary: return o.keys().reduce(func(r, k): return r.merged({k: int(o[k])}), {})

# ---------------- 一、和舊版一樣 ----------------
func same_as_web(o: Dictionary) -> void:
	var bad := PackedStringArray()
	var n := [0]
	var eq := func(k: String, x: float, y: float) -> void:
		n[0] += 1
		if absf(x - y) > 2e-5: bad.append("%s %.5f／%.5f" % [k, x, y])
	var up := func(k: String) -> float: return me.stats.up(k)
	for q: Dictionary in o.sets:
		fresh(ints(q.attr))
		var s := me.stats
		var on := str(q.attr) + " "
		eq.call(on + "生命", me.vit.hp_max, q.hp)
		eq.call(on + "背包排數", bag.rows, q.rows)
		eq.call(on + "搜索", Loot.SEARCH * s.quick("int"), q.search)
		for i in 3:
			eq.call(on + "用藥時間", [3.0, 2.0, 1.0][i] * s.quick("int"), q.med[i])
			eq.call(on + "補血量", s.heal([45, 5, 30][i]), q.amt[i])
		eq.call(on + "空手換槍", s.swap(0.5, {}), q.swap0)
		me.vit.grab = 9.0
		me.vit.struggle()
		eq.call(on + "掙脫", 9.0 - me.vit.grab, q.esc)
		for id: String in q.guns:
			var w: Dictionary = Items.wpn[id]
			var R: Dictionary = Foe.d.rec
			var got := [s.reload(w), s.swap(0.6, w), s.cycle(w), s.aim_time(w), R.kick * s.recoil(w), minf(R.shakeMax, R.shake * s.recoil(w))]
			for i in got.size(): eq.call(on + id + ["裝填", "換槍", "上膛", "瞄準", "後座", "震動"][i], got[i], q.guns[id][i])
		for id: String in q.melee:
			var m: Dictionary = Items.melee[id]
			var got := [s.melee_dmg(m), s.melee_cd(m), s.melee_push(m)]
			for i in 3: eq.call(on + id + ["傷害", "間隔", "打退"][i], got[i], q.melee[id][i])
		var J := Jam.d
		var k := s.quick("int")
		var fix := [J.inspectT * k, J.majorT * k, J.minorT * k, J.majorT * k, J.serviceT * k, J.serviceLoss / s.up("int")]
		for i in fix.size(): eq.call(on + "卡彈與保養 %d" % i, fix[i], q.jam[i])
		if (s.pt("int") >= J.skipInt) != q.knows: bad.append(on + "一看就知道卡在哪")
		for p: String in q.mod: for i in 2: eq.call(on + "改裝 " + p, c.mod_time(p, i == 0), q.mod[p][i])
		var S: Dictionary = Foe.d.sense
		var see := [S.range, S.range * S.dark, S.range * S.still, 18.0 * S.wall, S.arc / s.up("per") / s.up("per")]
		for i in 5: eq.call(on + "感知 %d" % i, see[i] * up.call("per"), q.sense[i])
	ok("和舊版一樣：%d 種屬性組合，武器、生命、背包、用藥、卡彈、感知共 %d 個數字" % [o.sets.size(), n[0]], bad.is_empty(), "%d 個不同　" % bad.size() + "、".join(bad.slice(0, 4)))
	bad.clear()
	fresh()
	var st := me.stats
	for q: Dictionary in o.xp:
		var was := st.level()
		var got := 0
		if q.op.begins_with("+"): got = 1 if st.grow(q.op.substr(1)) else 0
		else:
			st.earn(q.op)
			got = st.level() - was
		if got != int(q.got) or absf(st.xp - q.xp) > 1e-6 or st.level() != int(q.lv) or st.points() != int(q.left) or Stats.need(st.level() + 1) != int(q.need) or st.attr != ints(q.attr): bad.append("%s：等級 %d、剩 %d、%s" % [q, st.level(), st.points(), st.attr])
	ok("和舊版一樣：%d 步的經驗、升級、加點（最後等級 %d，%s）" % [o.xp.size(), st.level(), st.attr], bad.is_empty() and st.level() > 8, bad.slice(0, 1))
	bad.clear()
	var y := Build.normal(null)
	var full := 0
	for q: Dictionary in o.build:
		if q.reset: y = Build.normal(null)
		var got := Build.bump_item(y, q.k, int(q.d)) if q.it else Build.bump(y, q.k, int(q.d))
		if not got: full += 1
		if got != q.got or Build.used(y) != int(q.used) or Build.spent(y) != int(q.load) or y.st != ints(q.st) or y.items != ints(q.items): bad.append("%s／%s" % [q, y])
	for q: Array in o.odd:
		var z := Build.normal(q[0])
		if z.name != q[1].name or z.st != ints(q[1].st) or z.items != ints(q[1].items): bad.append("%s 整理成 %s，舊版 %s" % [q[0], z, q[1]])
	ok("和舊版一樣：建立倖存者 %d 次加減（%d 次被擋下）、%d 種奇怪的資料" % [o.build.size(), full, o.odd.size()], bad.is_empty() and full > 50, bad.slice(0, 1))

# ---------------- 二、真的有接到遊戲裡 ----------------
func timed(begin: Callable, done: Callable) -> float:   # 做一件事實際花了幾秒
	begin.call()
	for i in 1200:
		if done.call(): return i / 60.0
		step(1 / 60.0)
	return -1.0

func in_game() -> void:
	var took := {}
	for v: int in [0, 5]:
		fresh({"str": v, "agi": v, "con": v, "per": v, "int": v})
		var t := []
		for id: String in ["pistol", "ammo9", "med", "gunkit", "laser"]: bag.add(id, 5)
		bag.set_gun("pistol", 5, [60, 90, "", false, {}])
		t.append(timed(func(): l.equip("pistol"), func(): return a.swap <= 0.0))
		t.append(timed(func(): a.reload(), func(): return a.rel <= 0.0))
		t.append(timed(func(): c.service("pistol"), func(): return me.vit.doing.is_empty()))
		t.append(timed(func(): c.mod("pistol", "side", "laser"), func(): return me.vit.doing.is_empty()))
		me.vit.hp = 100
		t.append(timed(func(): c.use("med"), func(): return me.vit.doing.is_empty()))
		t.append(me.vit.hp - 100)
		var s: Dictionary = lv.spots.filter(func(x): return not x.done)[0]
		me.at = s.from
		t.append(timed(func(): l.search(s), func(): return s.done))
		a.stuck("eject")
		var known: bool = bag.jam.pistol.known
		if not known: t.append(timed(func(): a.reload(), func(): return bag.jam.pistol.known))
		else: t.append(0.0)
		t.append(timed(func(): a.reload(), func(): return bag.jam.is_empty()))
		bag.hand = "melee"
		var f := Foe.new(me.at + Vector2(0.6, 0))
		f.hp = 9999
		lv.foes.append(f)
		me.dir = Vector2.RIGHT
		var w := Items.melee.fists as Dictionary
		var keep: Array = w.dmg
		w.dmg = [100, 100]
		a.punch()
		w.dmg = keep
		t.append(9999 - f.hp)
		took[v] = t
	var x: Array = took[0]
	var y: Array = took[5]
	var names := ["換槍", "裝填", "保養", "改裝", "急救敷料包", "", "搜索"]
	var bad := []
	for i in names.size(): if names[i] != "" and (x[i] <= 0.0 or absf(y[i] / x[i] - 0.8) > 0.05): bad.append("%s %.2f → %.2f 秒" % [names[i], x[i], y[i]])
	ok("屬性 5 的人實際做一遍：換槍、裝填、保養、改裝、用藥、搜索都只要八成時間", bad.is_empty(), bad)
	ok("智力：急救敷料包 %d → %d；一看就知道卡在哪，不用先檢查（%.1f 秒 → 直接排除）" % [x[5], y[5], x[7]], x[5] == 45 and y[5] == 56 and (x[7] > 0.0 and y[7] == 0.0) == (5 >= Jam.d.skipInt), [x, y])
	ok("力量：拳頭傷害 %d → %d" % [x[9], y[9]], x[9] == 100 and y[9] == 125, [x[9], y[9]])
	var far := []
	var gap: float = Foe.d.sense.range * Foe.d.sense.dark * 1.1   # 暗處走動的感染者：感知 0 的人差一成才感覺得到
	for v: int in [0, 5]:
		fresh({"per": v})
		me.light = false
		var f := Foe.new(me.at + Vector2(-gap, 0))
		f.seen = true
		f.speed = 0.5
		b.fx.fv.clear()
		b.fx.tv.clear()
		b.fx.foe_marks(f, lv, me)
		far.append(b.fx.fv.size() + b.fx.tv.size())
		f.free()
	ok("感知：暗處 %.1f 格外的感染者，感知 0 沒有紅色箭頭，感知 5 有" % gap, far[0] == 0 and far[1] > 0, far)
	fresh()
	me.vit.hp = 100
	me.stats.xp = 100.0
	ok("加 1 點體質：最大生命 200 → 210，傷勢照比例", me.stats.grow("con") and grown() and me.vit.hp_max == 210 and me.vit.hp == 105, [me.vit.hp, me.vit.hp_max])
	ok("點數用完就加不上去", not me.stats.grow("con") and me.stats.points() == 0)

func grown() -> bool:
	me.grown()
	return true

# ---------------- 三、經驗從哪裡來 ----------------
func earning() -> void:
	fresh()
	var s := me.stats
	var f := Foe.new(me.at + Vector2(2, 0))
	lv.foes.append(f)
	b.damage(f, 20, Vector2.RIGHT)
	ok("只是打傷：沒有經驗", s.xp == 0.0)
	b.damage(f, 999, Vector2.RIGHT)
	b.damage(f, 999, Vector2.RIGHT)
	ok("打倒感染者：5，屍體再打不會再給", s.xp == 5.0, s.xp)
	var o: Dictionary = lv.spots[0]
	me.at = o.from
	l.search(o)
	step(2.0)
	l.search(o)
	step(2.0)
	ok("搜完一個地方：2，只給一次", o.done and s.xp == 7.0, s.xp)
	for id: String in ["pistol", "gunkit"]: bag.add(id)
	bag.set_gun("pistol", 5, [50, 90, "", false, {}])
	l.equip("pistol")
	step(1.0)
	c.service("pistol")
	step(2.0)
	me.vit.hurt(1, "測試")
	ok("保養到一半被打斷：沒有經驗", s.xp == 7.0 and bag.count("gunkit") == 1)
	c.service("pistol")
	step(9.0)
	ok("保養：2", s.xp == 9.0, s.xp)
	a.stuck("feed")
	a.reload()
	step(3.0)
	ok("只檢查卡彈：沒有經驗", s.xp == 9.0 and bag.jam.pistol.known)
	a.reload()
	step(5.0)
	ok("排除卡彈：1", s.xp == 10.0 and bag.jam.is_empty(), s.xp)
	s.xp = 98.0
	msgs.clear()
	s.earn("search")
	ok("滿 100 升到 1 級，有提示，得到 1 點", s.level() == 1 and s.points() == 1 and said("升級了！等級 1，有 1 點可以分配"), msgs)

# ---------------- 四、開局物品 ----------------
func loadout() -> void:
	fresh()
	Build.apply(Build.normal({"name": "測試員", "st": {"con": 5, "str": 3}, "items": {"fireaxe": 1, "med": 2, "water": 3}}), me, l)
	ok("建立倖存者：名字、屬性、生命 250、背包 5 排、物品都帶進遊戲，斧頭直接拿著", me.stats.name == "測試員" and me.stats.pt("con") == 5 and me.vit.hp == 250 and bag.rows == 5 and bag.count("med") == 2 and bag.count("water") == 3 and bag.melee == "fireaxe", [me.vit.hp, bag.rows, bag.items, bag.melee])
	fresh()
	Build.apply(Build.normal(null), me, l)
	ok("什麼都不配：叫倖存者，屬性 0，背包空的", me.stats.name == Stats.NOBODY and me.vit.hp_max == 200 and bag.items.is_empty())
	ok("開局物品的清單裡沒有槍、沒有角色專屬武器", Stats.d.items.size() == 22 and Stats.d.items.keys().all(func(k): return Items.has(k) and not Items.gun(k)) and not Stats.d.items.has("fieldKnife"), Stats.d.items.keys())

# ---------------- 五、存檔 ----------------
func saves() -> void:
	fresh({"con": 4, "str": 4})
	me.stats.name = "露涅希亞"
	me.stats.xp = 164.0
	me.stats.grow("per")
	me.vit.hp = 233
	var o: Variant = JSON.parse_string(JSON.stringify({"stats": me.stats.pack(), "vit": me.vit.pack()}))
	fresh()
	me.stats.unpack(o.stats)
	me.grown()
	me.vit.unpack(o.vit)
	var s := me.stats
	ok("存檔：名字、屬性、經驗、花掉的點數、超過 200 的生命都讀回來", s.name == "露涅希亞" and s.attr == {"str": 4, "agi": 0, "con": 4, "per": 1, "int": 0} and s.xp == 164.0 and s.spent == 1 and s.points() == 0 and me.vit.hp == 233 and me.vit.hp_max == 240 and bag.rows == 6, [s.pack(), me.vit.hp, bag.rows])
	fresh()
	me.stats.unpack({})
	me.grown()
	ok("第 4 段以前的存檔：叫麥琪、屬性 0、等級 0", me.stats.name == Stats.MAGGIE and me.stats.level() == 0 and me.vit.hp_max == 200 and me.stats.attr.values().max() == 0)
	Build.path = "user://build_test.json"
	Build.write(Build.normal({"name": "甲", "st": {"int": 5}, "items": {"pot": 1}}))
	var r := Build.read()
	var f := FileAccess.open(Build.path, FileAccess.WRITE)
	f.store_string("壞掉{")
	f.close()
	ok("配好的角色留在手機上；檔案壞掉就當成沒配過", r.name == "甲" and r.st.int == 5 and r.items == {"pot": 1} and Build.read() == Build.normal(null), r)
	DirAccess.remove_absolute(Build.path)

func faces() -> void:
	Avatar.path = "user://avatar_test.jpg"
	Avatar.put([])
	ok("沒選過頭像：用預設的", Avatar.mine().is_empty() and Avatar.face() == load("res://pack/face.webp"))
	var img := Image.create_empty(400, 300, false, Image.FORMAT_RGB8)   # 上半白、下半紅，左右兩邊藍（要被切掉）
	img.fill(Color.BLUE)
	img.fill_rect(Rect2i(50, 0, 300, 150), Color.WHITE)
	img.fill_rect(Rect2i(50, 150, 300, 150), Color.RED)
	var look := func(b: PackedByteArray) -> String:   # 上、右、下、左各是什麼顏色
		var t := Avatar.tex(b)
		if t == null: return "打不開"
		var i := t.get_image()
		var o := ""
		for q: Vector2i in [Vector2i(48, 8), Vector2i(88, 48), Vector2i(48, 88), Vector2i(8, 48)]:
			var k := i.get_pixelv(q)
			o += "藍" if k.r < 0.5 else "白" if k.g > 0.7 else "紅" if k.g < 0.3 else "半"
		return o
	var jpg := img.save_jpg_to_buffer(0.95)
	var got := [look.call(Avatar.shrink(jpg)), look.call(Avatar.shrink(img.save_png_to_buffer())), look.call(Avatar.shrink(img.save_webp_to_buffer()))]
	ok("JPG、PNG、WebP 都能當頭像，取中間的正方形", got.all(func(x): return x[0] == "白" and x[2] == "紅" and not "藍" in x), got)
	var side := []
	for turn: int in [1, 3, 6, 8]:   # 照片檔頭寫著要轉幾度
		var exif := PackedByteArray([0xFF, 0xE1, 0, 34]) + "Exif".to_ascii_buffer() + PackedByteArray([0, 0, 0x4D, 0x4D, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0])
		var o: String = look.call(Avatar.shrink(jpg.slice(0, 2) + exif + jpg.slice(2)))
		side.append(range(4).find_custom(func(i): return o[i] == "白" and o[(i + 2) % 4] == "紅"))   # 白的在哪一邊（另外兩邊剛好在交界上，不看）
	ok("手機躺著存的照片會轉正", side == [0, 2, 1, 3], side)
	var rng := RandomNumberGenerator.new()
	var noise := Image.create_empty(300, 300, false, Image.FORMAT_RGB8)
	for y in 300: for x in 300: noise.set_pixel(x, y, Color(rng.randf(), rng.randf(), rng.randf()))
	var big := Avatar.shrink(noise.save_png_to_buffer())
	ok("再花的圖也壓得進 %d 個位元組" % Avatar.MAX, big.size() <= Avatar.MAX and Avatar.valid(big), big.size())
	var huge := big.duplicate()   # 檔頭改寫成 65535×65535：不能真的打開
	for i in range(2, 700): if huge[i] == 0xFF and huge[i + 1] in [0xC0, 0xC2]: for k in range(5, 9): huge[i + k] = 0xFF
	ok("檔頭寫著超大張的不打開", Avatar.sized(big) == Vector2i(96, 96) and Avatar.sized(huge) == Vector2i(65535, 65535) and not Avatar.valid(huge), Avatar.sized(huge))
	ok("不是圖片、大小不對、別人亂送的都不收", Avatar.shrink("這不是圖片，只是一段字。".to_utf8_buffer()).is_empty() and [null, 5, "x", PackedByteArray(), jpg, jpg.slice(0, 300)].all(func(x): return not Avatar.valid(x)))
	Avatar.put(big)
	Avatar.own = null
	ok("存在這支手機，下次打開還在；可以改回預設的", Avatar.mine() == big)
	Avatar.put([])
	Avatar.own = null
	ok("改回預設的以後檔案也刪掉", Avatar.mine().is_empty() and not FileAccess.file_exists(Avatar.path))
	Save.id = ""
	var dev := Save.dev()
	Save.id = ""
	ok("裝置編號第一次隨機產生，之後都一樣（%d 個字）" % dev.length(), Save.is_dev(dev) and Save.dev() == dev and not Save.is_dev("d/../x") and not Save.is_dev(""))
	var one := {"f": "hotel_3f", "x": 1.0, "z": 2.0, "vit": {}, "needs": {}, "stats": {}, "bag": {}}
	ok("隊友那一筆存檔缺東西就當成沒有", not Save.mate(one).is_empty() and [null, 3, {}, one.merged({"x": "1"}, true), one.merged({"bag": 0}, true)].all(func(x): return Save.mate(x).is_empty()))
