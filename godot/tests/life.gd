extends SceneTree
# 時間、疲勞、飢渴、睡覺、卡彈、保養改裝、營火的檢查，不開畫面。
# 用法：node godot/tests/life_ops.cjs /tmp/life.json; godot --headless --path godot -s tests/life.gd -- --ops=/tmp/life.json
# 一、和舊版的模組逐步比對　二、吃喝、洗手台、煮東西　三、卡彈、保養、改裝　四、營火　五、睡覺被吵醒、躺在床上的位置　六、存檔（也讀得進第 3 段以前的）
var fails := 0
var msgs: Array = []
var lv: Level
var me: Player
var b: Battle
var c: Chore
var bag: Bag
var a: Arms
var n: Needs

func ok(name: String, cond: bool, extra: Variant = "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or str(extra) == "" else "：" + str(extra))
	if not cond: fails += 1

func _initialize() -> void:
	seed(5)
	fresh()
	for x in OS.get_cmdline_user_args(): if x.begins_with("--ops="): same_as_web(JSON.parse_string(FileAccess.get_file_as_string(x.substr(6))))
	eating()
	sinks()
	cooking()
	jams()
	service()
	mods()
	fires()
	sleeping()
	in_bed()
	saves()
	print("過日子 全部通過" if fails == 0 else "過日子 有 %d 項失敗" % fails)
	quit(mini(fails, 1))

func fresh(id := "hotel_3f") -> void:   # 走廊上，沒有感染者
	if lv: lv.free()
	if me:
		me.free()
		b.fx.free()
	lv = Level.new(id)
	for f in lv.foes: f.free()
	lv.foes.clear()
	me = Player.new()
	me.at = Vector2(20.5, 14.5)
	b = Battle.new()
	b.me = me
	b.lv = lv
	b.fx = Fx.new()
	var l := Loot.new()
	l.me = me
	l.lv = lv
	c = Chore.new()
	c.loot = l
	c.b = b
	bag = l.bag
	a = me.arms
	n = me.needs
	a.bag = bag
	a.b = b
	a.roll = func(_g, _c, _h): return ""
	me.vit.hit.connect(func(): me.needs.rise(true, "你被痛醒了。"))
	for s: Signal in [b.said, a.said, me.vit.said, n.said, c.said]: s.connect(func(t, _c): msgs.append(t))
	msgs.clear()

func step(sec: float, stop := Callable(), mv := Vector2.ZERO, dt := 1.0 / 30.0) -> float:
	var t := 0.0
	while t < sec - 1e-6:
		if stop.is_valid() and stop.call(): break
		t += dt
		me.vit.tick(dt, 0.0)
		c.tick(dt)
		me.tick(dt, mv, lv)
		a.tick(dt)
		b.tick(dt)
		n.tick(dt, me.doing(), b.now)
	return t

func give(id: String, mag := 0) -> void:
	bag.add(id)
	bag.set_gun(id, mag, [100, 100, "", false, {}])
	bag.equip(id)
	bag.hand = "gun"
	a.drawn(0.0)

func said(t: String) -> bool: return msgs.any(func(m): return t in m)

# ---------------- 一、和舊版比對 ----------------
func same_as_web(o: Dictionary) -> void:
	var bad := PackedStringArray()
	for q: Array in o.clock:
		if Needs.date(q[0]) != q[1] or absf(Needs.daylight(Needs.hour(q[0])) - q[2]) > 1e-5 or absf(Needs.warm(Needs.hour(q[0])) - q[3]) > 1e-5: bad.append(str(q))
	ok("和舊版一樣：%d 個時刻的日期、時鐘、天色" % o.clock.size(), bad.is_empty(), "、".join(bad.slice(0, 3)))
	bad.clear()
	var lost := 0
	var t := 0.0
	var kinds := {}
	var stages := {}
	for i in o.life.size():
		var q: Dictionary = o.life[i]
		var hp := me.vit.hp
		var line := ""
		match q.op[0]:
			"swing": n.swing()
			"eat":
				var f: Dictionary = Needs.d.food[q.op[1]]
				line = n.gain(f.get("thi", 0.0), f.get("hun", 0.0), f.get("inf", 0.0))
				if line != q.op[2]: bad.append("%d %s 說明「%s」／「%s」" % [i, q.op[1], line, q.op[2]])
			"sleep": n.lie_down(q.op[1], q.op[2], q.op[3])
			"wake": n.rise(q.op[1], "")
			"set":
				n.tired = q.op[1]
				n.thirst = q.op[2]
				n.hunger = q.op[3]
				n.dry = 0.0
				n.starve = 0.0
			_:
				t += q.op[1] * Needs.d.time.scale
				n.tick(q.op[1], q.op[2], t)
		for x: String in q.n: stages[x] = true
		kinds[q.op[0]] = kinds.get(q.op[0], 0) + 1
		lost += hp - me.vit.hp
		me.vit.hp = 200
		var got := [n.tired, n.thirst, n.hunger, n.slow(), n.work(), n.walk(), n.stamina(), n.spread(), n.melee(), float(lost)]
		for k in got.size(): if absf(got[k] - q.v[k]) > (0.02 if k < 3 else 1e-4): bad.append("%d %s 第 %d 項 %.4f／%.4f" % [i, q.op, k, got[k], q.v[k]])
		if [n.tier().name, n.thirst_name(), n.hunger_name()] != q.n or n.sleep.is_empty() == q.zz: bad.append("%d %s %s／%s" % [i, q.op, [n.tier().name, n.thirst_name(), n.hunger_name(), n.sleep.is_empty()], q.n])
		if bad.size() > 3: break
	ok("和舊版一樣：過日子 %d 步（%s），疲勞、飢渴、各種倍率、扣血每一步都相同" % [o.life.size(), kinds], bad.is_empty() and lost > 0 and kinds.size() == 6 and stages.size() == 13, str(stages.keys()) + "、".join(bad.slice(0, 4)))
	bad.clear()
	for q: Array in o.lids: for k in 3: if absf(Needs.curve(["droop", "startle", "shut"][k], q[0]) - q[k + 1]) > 0.02: bad.append(str([k, q[0], Needs.curve(["droop", "startle", "shut"][k], q[0]), q[k + 1]]))
	fresh()
	n.tired = 100.0
	for i in o.faint.size(): if absf(n.faint(0.1) - o.faint[i]) > 0.02: bad.append("失神 %d" % i)
	ok("和舊版一樣：眼皮闔上、睜開、撐不住的時間點", bad.is_empty() and said("你的眼皮撐不住"), "、".join(bad.slice(0, 4)))
	bad.clear()
	for q: Dictionary in o.cook:
		bag.items.clear()
		for id: String in q.have: bag.add(id)
		var r := c.can_cook(q.k)
		if r.why != q.why or (r.why == "" and absf(r.t - q.t) > 1e-4): bad.append(str([q, r]))
	ok("和舊版一樣：%d 種背包，能不能煮、缺什麼、要幾秒" % o.cook.size(), bad.is_empty(), "、".join(bad.slice(0, 2)))
	bad.clear()
	for q: Dictionary in o.jam:
		var g: Dictionary = Items.wpn[q.id]
		if absf(Jam.chance(g, q.c, q.h) - q.p) > 1e-6: bad.append("%s %s %s 機率 %f／%f" % [q.id, q.c, q.h, Jam.chance(g, q.c, q.h), q.p])
		for e: Array in q.q:
			var i := [-1]
			var got := Jam.roll(g, q.c, q.h, func():
				i[0] += 1
				return e[0][i[0]])
			if got != e[1]: bad.append("%s %s %s 卡成 %s／%s" % [q.id, q.c, q.h, got, e[1]])
	for q: Array in o.word: if Jam.word(q[0]) != q[1] or Jam.color(q[0]) != Color(q[2] as String): bad.append(str(q))
	for q: Array in o.wear: if absf(Items.wpn[q[0]].rec * Jam.d.wear - q[1]) > 1e-6 or absf(Items.wpn[q[0]].heat - q[2]) > 1e-6: bad.append(str(q))
	if [Jam.d.inspectT, Jam.d.minorT, Jam.d.majorT, Jam.d.serviceT, Jam.d.serviceLoss].map(func(x): return float(x)) != [o.t.inspect, o.t.minor, o.t.major, o.t.service, o.t.loss]: bad.append(str(o.t))
	ok("和舊版一樣：6 把槍 %d 種狀態與熱度的卡彈機率、卡成哪一種、磨損、時間" % o.jam.size(), bad.is_empty(), "、".join(bad.slice(0, 4)))

# ---------------- 二、吃喝 ----------------
func eating() -> void:
	fresh()
	n.thirst = 40.0
	bag.add("water")
	var at := me.at
	var began := c.use("water")
	step(2.0, Callable(), Vector2.RIGHT)
	var mid := me.at == at and n.thirst < 41.0
	step(1.2)
	ok("喝水：3 秒不能走，口渴 +25，留下空瓶", began and mid and absf(n.thirst - 65.0) < 0.2 and bag.count("water") == 0 and bag.count("bottle") == 1 and said("口渴 +25"), [n.thirst, msgs])
	n.thirst = 100.0
	bag.add("water")
	ok("不渴的時候不會白喝一瓶", not c.use("water") and said("你不渴。") and bag.count("water") == 1)
	n.hunger = 50.0
	n.thirst = 50.0
	bag.add("can_beans")
	c.use("can_beans")
	step(1.0)
	me.vit.hurt(5, "測試")
	step(5.0)
	ok("吃到一半被打：中斷，罐頭還在", bag.count("can_beans") == 1 and n.hunger < 50.0)
	c.use("can_beans")
	step(4.2)
	ok("吃罐頭：4 秒，飢餓 +10，留下空罐", bag.count("can_beans") == 0 and bag.count("tin") == 1 and n.hunger > 59.0, n.hunger)
	n.hunger = 0.5
	msgs.clear()
	step(60.0, func(): return n.hunger <= 0.0, Vector2.ZERO, 1.0)
	ok("餓到底：狀態變成「%s」，近戰少一成" % n.hunger_name(), n.hunger_name() == "餓壞了" and n.melee() == 0.9 and said("餓得手腳發軟"), msgs)

func sinks() -> void:
	fresh()
	ok("三層的洗手台都有收集到（3 樓 10、2 樓 6、1 樓 1）", ["hotel_3f", "hotel_2f", "hotel_1f"].map(func(id):
		var l := Level.new(id)
		var k := l.sinks.size()
		l.free()
		return k) == [10, 6, 1])
	n.thirst = 50.0
	c.sink_drink()
	step(3.2)
	ok("喝自來水：3 秒，口渴 +10、感染 +4", absf(n.thirst - 60.0) < 0.2 and me.vit.infect == 4.0, [n.thirst, me.vit.infect])
	bag.add("bottle", 2)
	c.sink_fill()
	ok("空瓶裝成自來水", bag.count("bottle") == 0 and bag.count("tap") == 2 and not c.can_fill())

# ---------------- 四、營火與煮東西 ----------------
func cooking() -> void:
	fresh()
	bag.add("firewood", 2)
	var none := c.use("firewood")
	bag.add("lighter")
	var yes := c.use("firewood")
	step(6.2)
	b.tick(0.01)
	var fire := lv.camp_near(me.at, 1.2)
	ok("生火：沒有打火機不行；有的話 6 秒，用掉一份木柴", not none and yes and not fire.is_empty() and fire.on and bag.count("firewood") == 1 and bag.count("lighter") == 1 and lv.lit(me.at) and lv.warm(me.at), [none, yes, fire])
	c.feed(fire)
	ok("添柴：多燒 4 小時", absf(fire.until - b.now - 8 * 3600.0) < 60.0 and bag.count("firewood") == 0, (fire.until - b.now) / 3600.0)
	bag.add("tap")
	bag.add("tin")
	c.cook("boil")
	step(15.3)
	ok("用空罐煮沸生水：15 秒，變成乾淨的水", bag.count("tap") == 0 and bag.count("water") == 1 and said("水滾了"), msgs.slice(-3))
	bag.add("pot")
	bag.add("rice")
	n.hunger = 20.0
	c.cook("rice")
	step(20.3)
	ok("煮白米飯：20 秒，飢餓 +30，用掉一瓶水、留下空瓶", bag.count("rice") == 0 and bag.count("water") == 0 and bag.count("bottle") == 1 and n.hunger > 49.0, n.hunger)
	fire.until = b.now + 100.0
	bag.add("tap")
	c.cook("boil")
	step(12.0)
	ok("火在煮好之前熄了：沒煮成，水還在", bag.count("tap") == 1 and said("火在你煮好之前熄了") and said("營火熄了") and not lv.lit(me.at))

# ---------------- 三、槍 ----------------
func jams() -> void:
	fresh()
	give("mp5", 30)
	a.roll = func(_g, _c, _h): return "feed"
	a.dir = Vector2.RIGHT
	a.fire()
	step(0.6)
	var st := [a.mag(), bag.jam.mp5.k, bag.jam.mp5.known, a.burst]
	ok("供彈不良：這發打出去、連發停下來、槍卡住", st == [29, "feed", false, 0] and said("槍卡住了！按「檢查」"), st)
	msgs.clear()
	a.fire()
	step(0.2)
	ok("卡住的時候扣扳機打不出去，會提示", a.mag() == 29 and said("按「檢查」看是哪裡卡住"))
	a.reload()
	var t := step(3.0, func(): return bag.jam.mp5.known)
	ok("按「檢查」：1 秒後知道是哪一種，不會變成裝填", absf(t - 1.0) < 0.1 and said("供彈不良") and a.rel <= 0.0, t)
	a.reload()
	t = step(6.0, func(): return not bag.jam.has("mp5"), Vector2.RIGHT)
	ok("按「排除」：大故障 3.5 秒，退掉一發，排除時可以走動", absf(t - 3.5) < 0.1 and a.mag() == 28 and me.at.x > 21.0 and said("排除了"), [t, a.mag(), me.at.x])
	a.reload()
	step(0.2)
	bag.jam.mp5 = {"k": "eject", "known": false}
	a.rel = 0.0
	a.reload()
	a.swap_hand()
	ok("檢查到一半換武器：停下來，還是卡著", a.fix.is_empty() and bag.jam.has("mp5"))
	fresh()
	give("sw_model500", 5)
	a.roll = func(_g, _c, _h): return "misfire"
	a.fire()
	step(0.3)
	var one := a.mag()
	a.roll = func(_g, _c, _h): return ""
	a.fire()
	step(0.1)
	ok("左輪不擊發：彈巢轉到下一發，不用排除", one == 4 and a.mag() == 3 and not bag.jam.has("sw_model500") and said("彈巢會轉到下一發"), [one, a.mag()])
	fresh()
	give("pistol", 15)
	for i in 15:
		a.cyc = 0.0
		a.fire()
		step(0.04)
	var c0: Array = bag.state("pistol")
	var hot: float = bag.heat.pistol
	step(5.0)
	ok("打完一匣：狀態 −%.2f%%（後座 × 磨損）、槍管變燙，放著會涼" % (100.0 - c0[0]), absf(c0[0] - (100.0 - 15 * Items.wpn.pistol.rec * Jam.d.wear)) < 1e-4 and hot > 0.1 and bag.heat.pistol == 0.0, [c0, hot])
	var stuck := 0
	for i in 4000: if Jam.roll(Items.wpn.pistol, 45.0, 0.0) != "": stuck += 1
	var p := Jam.chance(Items.wpn.pistol, 45.0)
	ok("狀態 45%% 的手槍打 4000 發：卡 %d 次，和機率（%.1f%%）相符" % [stuck, p * 100.0], absf(stuck / 4000.0 - p) < 0.012, [stuck, p])

func service() -> void:
	fresh()
	give("pistol", 10)
	bag.cond.pistol = [50.0, 80.0]
	bag.jam.pistol = {"k": "bolt", "known": false}
	var none := c.service("pistol")
	bag.add("gunkit")
	c.service("pistol")
	step(8.1)
	ok("保養：8 秒，狀態回到最大、最大 −4、卡彈一起清掉、用掉一組", not none and bag.cond.pistol == [76.0, 76.0] and not bag.jam.has("pistol") and bag.count("gunkit") == 0, [bag.cond, bag.jam])
	bag.add("gunkit")
	ok("已經是最好的狀態：不會浪費保養組", not c.service("pistol") and bag.count("gunkit") == 1)
	n.tired = 95.0
	bag.cond.pistol[0] = 40.0
	c.service("pistol")
	ok("太累的時候保養要兩倍時間", me.vit.doing.dur == 16.0, me.vit.doing)
	me.vit.hurt(1, "測試")
	ok("保養到一半被打：中斷，保養組還在", me.vit.doing.is_empty() and bag.count("gunkit") == 1 and bag.cond.pistol[0] == 40.0)

func mods() -> void:
	fresh()
	give("pistol", 15)
	bag.add("laser")
	var g := a.w()
	a.t = -9.0
	var wide := a.spread(g)
	ok("雷射裝不上獵槍，也不能裝到別的欄位", not Bag.part_fits("laser", "win_model70") and not Bag.part_fits("bandage", "pistol") and Bag.part_fits("laser", "pistol"))
	c.mod("pistol", "side", "laser")
	step(6.1)
	a.t = -9.0
	var slim := a.spread(g)
	ok("裝雷射：6 秒，腰射的瞄準線變窄（%.3f → %.3f）" % [wide, slim], bag.mods.pistol == {"side": "laser"} and bag.count("laser") == 0 and slim < wide, bag.mods)
	c.mod("pistol", "side", "")
	step(3.1)
	a.t = -9.0
	ok("拆下：3 秒，零件回到背包，瞄準線變回來", not bag.mods.has("pistol") and bag.count("laser") == 1 and is_equal_approx(a.spread(g), wide))

# ---------------- 四、火光 ----------------
func fires() -> void:
	fresh("hotel_2f")
	var f := Foe.new(me.at + Vector2(7, 0))
	f.dir = Vector2.RIGHT
	lv.foe_add(f)
	lv.camp_add({"at": me.at + Vector2(0.5, 0), "until": b.now + 3600.0})
	b.tick(0.1)
	ok("火光會把看得到火的感染者引過來", f.state == "investigate", f.state)

# ---------------- 五、睡覺 ----------------
func bed() -> void:
	n.lie_down("deep", "bed", false)
	n.eyes(9.0)

func sleeping() -> void:
	fresh()
	n.tired = 90.0
	n.lie_down("nap", "bed", false)
	var shut := n.asleep()
	for i in 30: n.eyes(0.1)
	var t := step(600.0, func(): return n.sleep.is_empty(), Vector2.ZERO, 0.1)
	ok("小睡：先闔眼才睡著，4 小時（480 秒的世界）後自己醒，疲勞 90 → 55", not shut and absf(t - 480.0) < 1.0 and absf(n.tired - 55.0) < 0.1 and said("你睡飽了。睡了 4 小時") and n.grog == 0.0, [t, n.tired, msgs.slice(-2)])
	bed()
	step(60.0, Callable(), Vector2.ZERO, 0.1)
	me.vit.hurt(20, "測試")
	ok("睡到一半被打：立刻醒，有幾秒遲鈍", n.sleep.is_empty() and said("你被痛醒了。") and n.grog > 0.0 and n.slow() >= 1.5)
	fresh()
	n.lie_down("nap", "bed", false)
	n.eyes(9.0)
	var f := Foe.new(me.at + Vector2(3, 0))
	f.dir = Vector2.RIGHT
	f.think_t = 999.0
	lv.foe_add(f)
	step(1.0, Callable(), Vector2.ZERO, 0.1)
	var still := n.asleep()
	f.think_t = 0.0
	f.alert_to(me.at + Vector2(1.5, 0))
	step(5.0, func(): return n.sleep.is_empty(), Vector2.ZERO, 0.1)
	ok("小睡：旁邊站著不動的不會吵醒，走近就醒", still and n.sleep.is_empty() and said("有東西靠近"), [still, f.state])
	fresh()
	bed()
	b.sound("door_bang", 1.0, me.at + Vector2(14, 0), 24.0)
	var far := n.asleep()
	b.sound("door_bang", 1.0, me.at + Vector2(9, 0), 24.0)
	ok("深睡：10 格內有撞門聲才醒", far and n.sleep.is_empty() and said("撞門的聲音把你吵醒了"), far)
	n.lie_down("nap", "floor", false)
	n.eyes(9.0)
	step(200.0, Callable(), Vector2.ZERO, 0.1)
	n.rise(false, "你撐著坐起來。")
	ok("睡地板超過 1 小時：痠痛，瞄準線變粗", n.is_sore() and n.spread() == 1.25 and said("全身痠痛"))
	n.thirst = 0.0
	n.dry = 3500.0
	var hp := me.vit.hp
	bed()
	step(5.0, Callable(), Vector2.ZERO, 0.1)
	ok("脫水滿 1 小時扣 20，睡著會渴醒", me.vit.hp == hp - 20 and n.sleep.is_empty() and said("你渴醒了。"), [me.vit.hp, msgs.slice(-3)])

func bone(k: String) -> Vector3: return me.transform * me.rig.model.transform * me.rig.at(k)

func laid(l: Lie) -> Array:   # 照這樣躺平以後，頭、腰、兩腳在哪裡
	me.lie(l)
	n.sleep = {"closing": true}
	for i in 40: me.show_body(0.05)
	n.sleep = {}
	return [bone("Head"), bone("pelvis"), bone("foot_l"), bone("foot_r")]

func in_bed() -> void:   # 每一張床、沙發，從每個能按「休息」的位置躺下去：人要在床面上、頭在枕頭那一端，坐下的那一側要站得到
	var bad := PackedStringArray()
	var beds := 0
	var tried := 0
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]:
		fresh(id)
		for o in lv.beds:
			var r: Array = o.rect
			var box := Rect2(r[0], r[1], r[2] - r[0], r[3] - r[1]).grow(0.04)
			var seen := 0
			beds += 1
			for x in range(floori(r[0] * 5.0) - 5, ceili(r[2] * 5.0) + 6): for y in range(floori(r[1] * 5.0) - 5, ceili(r[3] * 5.0) + 6):
				var p := Vector2(x, y) / 5.0
				if not lv.roomy(p, Player.RADIUS) or lv.bed_near(p).get("ref", {}) != o: continue
				me.at = p
				me.dir = p.direction_to(box.get_center())
				var l := Lie.on(lv, p, o, me.rig.hip().y)
				var q := laid(l)
				seen += 1
				if not q.all(func(v): return box.has_point(Vector2(v.x, v.z)) and v.y > 0.2 and v.y < 0.55): bad.append("%s %s 從 %s：人不在上面 %s" % [id, o.name, p, q])
				if o.bed and Vector2(q[0].x - q[1].x, q[0].z - q[1].z).normalized().dot(Lie.BACK[o.to]) < 0.95: bad.append("%s %s：頭不在床頭" % [id, o.name])
				if not box.has_point(l.seat) or not lv.reachable(p, l.seat): bad.append("%s %s 從 %s：坐不到 %s" % [id, o.name, p, l.seat])
			if seen == 0: bad.append("%s %s：沒有地方可以躺上去" % [id, o.name])
			tried += seen
	ok("%d 張床與沙發、%d 個站的位置：人都躺在上面，頭在枕頭那一端" % [beds, tried], bad.is_empty() and beds > 15, "%d 個問題 %s" % [bad.size(), bad.slice(0, 6)])
	fresh()
	var hit := 0
	var spots := 0
	for i in 400:   # 地板：背後是牆或家具就換方向，頭腳不會插進牆裡
		var p := Vector2(randf_range(1, lv.W - 1), randf_range(1, lv.H - 1))
		if not lv.roomy(p, 0.6): continue
		spots += 1
		me.at = p
		me.dir = Vector2.from_angle(randf() * TAU)
		var q := laid(Lie.ground(lv, p, me.dir))
		if q.any(func(v): return not lv.roomy(Vector2(v.x, v.z), 0.05) or v.y > 0.25): hit += 1
	ok("躺地板 %d 個位置：頭腳都不會插進牆或家具" % spots, hit == 0 and spots > 30, hit)
	sharing()
	me.at = Vector2(20.5, 14.5)
	laid(Lie.ground(lv, me.at, Vector2.RIGHT))
	n.wake = 1.0
	for i in 40: me.show_body(0.05)
	ok("起身以後站回原地", me.bunk == null and me.position.distance_to(Vector3(20.5, 0, 14.5)) < 0.001 and bone("Head").y > 0.6)

func sharing() -> void:   # 一個位置躺一個人：床、沙發有上限，地板上也不能疊著別人
	var bad := PackedStringArray()
	var most := {}
	var h := me.rig.hip().y
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]:
		fresh(id)
		var all: Array[Lie] = []
		for o in lv.beds:
			var c := Vector2(o.rect[0] + o.rect[2], o.rect[1] + o.rect[3]) / 2.0
			var spots: Array[Vector2] = []   # 能按「休息」的位置
			for x in range(-9, 10): for y in range(-9, 10):
				var p := c + Vector2(x, y) * 0.2
				if lv.roomy(p, Player.RADIUS) and lv.bed_near(p).get("ref", {}) == o: spots.append(p)
			for p in spots:
				var l: Lie = Lie.room(lv, p, o, h, []).lie
				if l == null or o.bed and absf((p - c).dot(l.feet)) < l.end and (p - c).dot(l.out) < 0.0: bad.append("%s %s 從 %s：不是躺在自己站的這一側" % [id, o.name, p])
			var who: Array[Lie] = []
			var said := {}
			for turn in 5:   # 一個一個躺上去，直到沒有位子
				var got: Lie = null
				for p in spots:
					var r := Lie.room(lv, p, o, h, who)
					if r.lie == null: said["滿" if r.free == 0 else "這一側"] = true
					elif got == null:
						got = r.lie
						var same := Lie.make(lv, p, got.code, h)   # 別人的手機從編號算出來的
						if same.hip != got.hip or same.seat != got.seat or same.feet != got.feet: bad.append("%s %s：別人看到的位置不一樣" % [id, o.name])
						if who.size() == 1 and absf((p - got.mid).dot(got.feet)) < got.end and (p - got.mid).dot(got.out) < 0.0: bad.append("%s %s：從別人身上爬過去" % [id, o.name])
				if got == null: break
				who.append(got)
			if who.size() != Lie.holds(o) or not said.has("滿") or (who.size() == 2) != said.has("這一側"): bad.append("%s %s：躺了 %d 個 %s" % [id, o.name, who.size(), said.keys()])
			most[o.model] = who.size()
			all.append_array(who)
		for i in all.size(): for j in i: if all[i].clash(all[j]): bad.append("%s：第 %d、%d 個人疊在一起" % [id, j, i])
	ok("床和沙發各有上限，滿了就躺不上去，也不會疊到別人：%s" % str(most), bad.is_empty() and most == {"bed0": 2, "bed1": 2, "bed2": 1, "sofa": 1, "lobbysofa": 1}, bad.slice(0, 6))
	fresh()
	var on: Array[Lie] = []
	var no := 0
	for i in 300:   # 走廊上一直有人躺下
		var p := Vector2(randf_range(18.0, 23.0), randf_range(14.0, 15.0))
		if not lv.roomy(p, Player.RADIUS): continue
		var l := Lie.ground(lv, p, Vector2.from_angle(randf() * TAU), on)
		if l == null: no += 1
		else: on.append(l)
	var hit := 0
	for i in on.size(): for j in i: hit += int(on[i].clash(on[j]))
	ok("地板上躺了 %d 個人：沒有人疊在一起，擠不下的 %d 次都不讓躺" % [on.size(), no], hit == 0 and on.size() > 4 and no > 50, [hit, on.size(), no])
	ok("同一個地方不能躺第二個人，走開兩步就可以", Lie.ground(lv, on[0].hip, Vector2.RIGHT, [on[0]]) == null and Lie.ground(lv, Vector2(28.5, 14.5), Vector2.RIGHT, [on[0]]) != null)

# ---------------- 六、存檔 ----------------
func saves() -> void:
	fresh()
	n.tired = 33.0
	n.thirst = 12.0
	n.hunger = 45.0
	n.sore = 9999.0
	give("pistol", 3)
	bag.cond.pistol = [61.5, 80.0]
	bag.jam.pistol = {"k": "bolt", "known": true}
	bag.mods.pistol = {"side": "laser"}
	lv.camp_add({"at": Vector2(20, 14), "until": 7000.0})
	var txt := func(v: Variant) -> String: return JSON.stringify(JSON.parse_string(JSON.stringify(v)))
	var s: Dictionary = JSON.parse_string(JSON.stringify({"n": n.pack(), "bag": bag.pack(), "lv": lv.pack()}))
	var m := Needs.new()
	m.vit = me.vit
	m.unpack(s.n, 5000.0)
	var g := Bag.new()
	g.unpack(s.bag)
	var l := Level.new("hotel_3f")
	l.unpack(s.lv)
	ok("存檔：疲勞、飢渴、痠痛、槍的狀態、卡彈、改裝、營火，讀回來一樣", txt.call(m.pack()) == txt.call(s.n) and m.is_sore() and txt.call(g.pack()) == txt.call(s.bag) and g.jam.pistol.known and g.mods.pistol.side == "laser" and l.camps.size() == 1 and l.camps[0].until == 7000.0)
	var old := Needs.new()
	old.vit = me.vit
	old.unpack({}, 0.0)
	s.lv.erase("camp")
	var l2 := Level.new("hotel_3f")
	l2.unpack(s.lv)
	ok("第 3 段以前的存檔：從第 1 天 20:00、不累、飢渴 80 開始", old.tired == 0.0 and old.thirst == 80.0 and old.hunger == 80.0 and not old.is_sore() and Needs.date(0.0) == "第 1 天 20:00" and l2.camps.is_empty())
	for x: Level in [l, l2]: x.free()
