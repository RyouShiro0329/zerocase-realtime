extends SceneTree
# 戰鬥規則的檢查，不開畫面。用法：node godot/tests/fight_ops.cjs /tmp/fight.json; godot --headless --path godot -s tests/fight.gd -- --ops=/tmp/fight.json
# 一、和舊版的函式比對：瞄準線、後座、裝填、鎖定誰、近戰打到誰、找路　二、感染者：位置、看、聽、追、咬、撲抱、嘶吼、撞門
# 三、開槍、換彈、近戰、玻璃、門、耐久、弓弩與鐵管霰彈槍、投擲與地上的火　四、流血、用藥、死亡　五、存檔讀回來一樣，第 2 段的舊存檔也讀得進來
# 六、麥琪和隊友的骨架：手握得住每一種武器、垂著的手不會埋進外套、手肘不會翻面、腳步聲對得上腳
var fails := 0
var msgs: Array = []
var lv: Level
var me: Player
var b: Battle
var c: Chore

func ok(name: String, cond: bool, extra: Variant = "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or str(extra) == "" else "：" + str(extra))
	if not cond: fails += 1

func _initialize() -> void:
	seed(11)
	fresh("hotel_2f")
	for a in OS.get_cmdline_user_args(): if a.begins_with("--ops="): same_as_web(JSON.parse_string(FileAccess.get_file_as_string(a.substr(6))))
	places()
	senses()
	runs()
	bites()
	furniture()
	about_face()
	feast()
	fallen()
	doors()
	guns()
	melee()
	wears()
	bows()
	throws()
	blaze()
	body()
	saves()
	await process_frame   # 骨架要放進場景樹才會算
	grips()
	lv.free()
	print("戰鬥規則 全部通過" if fails == 0 else "戰鬥規則 有 %d 項失敗" % fails)
	quit(mini(fails, 1))

# ---------------- 場地：一層樓、麥琪、結算中心，一步 1/30 秒 ----------------
func fresh(id: String, at := Vector2(20.5, 14.5)) -> void:   # 走廊上，沒有感染者
	if lv: lv.free()
	if me:
		me.free()
		b.fx.free()
	lv = Level.new(id)
	for f in lv.foes: f.free()
	lv.foes.clear()
	me = Player.new()
	me.at = at
	me.light = false
	b = Battle.new()
	b.me = me
	b.lv = lv
	b.fx = Fx.new()
	var l := Loot.new()
	l.me = me
	l.lv = lv
	me.arms.bag = l.bag
	me.arms.b = b
	me.arms.broke.connect(l.broke)
	me.arms.roll = func(_g, _c, _h): return ""   # 卡彈在 tests/life.gd 測
	c = Chore.new()
	c.loot = l
	c.b = b
	me.noisy.connect(func(r: float): b.noise(me.at, r))
	for s: Signal in [b.said, me.arms.said, me.vit.said, c.said]: s.connect(func(t, _c): msgs.append(t))
	msgs.clear()

func foe(at: Vector2, dir := Vector2.LEFT) -> Foe:
	var f := Foe.new(at)
	f.dir = dir
	f.think_t = 0.0
	lv.foe_add(f)
	return f

func step(sec: float, stop := Callable(), mv := Vector2.ZERO, side := 0.0) -> float:   # 回傳過了幾秒
	var t := 0.0
	while t < sec:
		if stop.is_valid() and stop.call(): break
		t += 1.0 / 30.0
		me.vit.tick(1.0 / 30.0, side)
		c.tick(1.0 / 30.0)
		me.tick(1.0 / 30.0, mv, lv)
		me.arms.tick(1.0 / 30.0)
		b.tick(1.0 / 30.0)
		lv.tick(1.0 / 30.0)
	return t

func give(id: String, mag := 0) -> void:
	me.arms.bag.add(id)
	if Items.gun(id): me.arms.bag.set_gun(id, mag, [100, 100, "", false, {}])
	me.arms.bag.equip(id)
	me.arms.bag.hand = "gun" if Items.gun(id) else "throw" if Items.toss.has(id) else "melee"
	me.arms.drawn(0.0)

func said(t: String) -> bool: return msgs.any(func(m): return t in m)

# ---------------- 一、和舊版比對 ----------------
func same_as_web(o: Dictionary) -> void:
	var a := me.arms
	var bad := PackedStringArray()
	var eq := func(k: String, x: float, y: float) -> void: if absf(x - y) > 1e-4: bad.append("%s %.5f／%.5f" % [k, x, y])
	for q: Dictionary in o.guns:
		a.bag.items.clear()
		give(q.id, 5)
		a.bag.mods = {q.id: q.mods}
		me.vit.limb = q.limb
		var g := a.w()
		for p: Array in q.sp:
			a.t = p[0]
			eq.call(q.id + " 瞄準線", a.spread(g), p[1])
		eq.call(q.id + " 合完", a.full(g), q.full)
		eq.call(q.id + " 最寬", a.widest(g), q.lo)
		eq.call(q.id + " 裝填", a.reload_time(g), q.reload)
		eq.call(q.id + " 換槍", me.stats.swap(0.5, g), q.swap)
		eq.call(q.id + " 兩槍之間", me.stats.cycle(g), q.cycle)
		eq.call(q.id + " 後座", Foe.d.rec.kick * me.stats.recoil(g) / a.slope(g), q.kick)
		eq.call(q.id + " 震動", minf(Foe.d.rec.shakeMax, Foe.d.rec.shake * me.stats.recoil(g)), q.shake)
	for q: Dictionary in o.melee:
		eq.call(q.id + " 間隔", me.stats.melee_cd(Items.melee[q.id]), q.cd)
		eq.call(q.id + " 傷害", me.stats.melee_dmg(Items.melee[q.id]), q.k)
	me.vit.limb = ""
	a.bag.mods = {}
	ok("和舊版一樣：6 把槍的瞄準線寬度、後座、裝填、換槍，5 種近戰的間隔與傷害", bad.is_empty(), "、".join(bad.slice(0, 4)))
	bad.clear()
	me.at = Vector2.ZERO
	for q: Dictionary in o.pick:
		var fs: Array[Foe] = []
		for p: Array in q.z:
			var f := Foe.new(Vector2(p[0], p[1]))
			f.dead = p[2] == 1
			f.seen = true
			f.clear = true
			fs.append(f)
		lv.foes = fs
		a.bag.items.clear()
		give(q.id, 5)
		a.stick = Vector2.from_angle(q.a)
		a.tgt = fs[q.cur] if q.cur >= 0 else null
		if fs.find(a.pick()) != int(q.got): bad.append("%s 應該鎖定 %d" % [q, q.got])
		a.tgt = null
		for f in fs: f.free()
	ok("和舊版一樣：%d 種站位，搖桿指過去鎖定的是同一隻" % o.pick.size(), bad.is_empty(), "、".join(bad.slice(0, 2)))
	bad.clear()
	for q: Dictionary in o.swing:
		var fs: Array[Foe] = []
		for p: Array in q.z: fs.append(Foe.new(Vector2(p[0], p[1])))
		var got := Battle.swing(Items.melee[q.id], Vector2.ZERO, Vector2.from_angle(q.a), fs, func(_f): return true).map(func(h): return [float(fs.find(h[0])), h[1]])
		if str(got) != str(q.got): bad.append("%s：%s／%s" % [q.id, got, q.got])
		for f in fs: f.free()
	ok("和舊版一樣：%d 次揮擊，打到誰、各吃幾成傷害都相同" % o.swing.size(), bad.is_empty(), "、".join(bad.slice(0, 2)))
	bad.clear()
	var n := 0
	for m: Dictionary in o.path:
		fresh("hotel_2f")
		for i in lv.W * lv.H: lv.nav.set_point_solid(Vector2i(i % lv.W, i / lv.W), m.s[i] == "1")
		for q: Dictionary in m.q:
			n += 1
			var p := lv.route(Vector2(q.a[0], q.a[1]), Vector2(q.b[0], q.b[1]))
			var d := 0
			for i in range(1, p.size()): if p[i].x != p[i - 1].x and p[i].y != p[i - 1].y: d += 1
			if p.size() != maxi(0, int(q.len)) or (p.size() > 0 and absi(d - int(q.diag)) > 1): bad.append("%s→%s 走 %d 格／舊版 %d 格" % [q.a, q.b, p.size(), q.len])   # 第一格是不是斜的，兩邊算法不同，差 1 不算
	ok("和舊版一樣：%d 組起點終點，感染者繞的路一樣長" % n, bad.is_empty(), "%d 組不同　" % bad.size() + "、".join(bad.slice(0, 3)))

# ---------------- 二、感染者 ----------------
func places() -> void:
	var src: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://") + "../data/floors.json"))
	var n := []
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]:
		var l := Level.new(id)
		var want: Array = src[id].objects.filter(func(o): return o.kind == "enemy").map(func(o): return [o.x - 0.5, o.y - 0.5])
		var got := l.foes.map(func(f): return [f.at.x, f.at.y])
		n.append(got.size() if str(got) == str(want) and l.foes.all(func(f): return f.hp == 100 and f.state == "idle" and l.roomy(l.collide(f.at, Foe.RADIUS), 0.2)) else -1)
		l.free()
	ok("16 隻感染者的位置和地圖檔一樣（3 樓 3、2 樓 6、1 樓 7），都站得住", n == [3, 6, 7], n)

func senses() -> void:
	fresh("hotel_2f")
	var f := foe(me.at + Vector2(6, 0), Vector2.RIGHT)
	b.noise(me.at, 4.4)
	var near := f.state
	b.noise(me.at, 4.5)
	ok("聽覺：聲音範圍 ×1.35 以內才聽得到，聽到就過去查看", near == "idle" and f.state == "investigate" and f.tgt.distance_to(me.at) < 1.5, [near, f.state])
	fresh("hotel_2f")
	f = foe(me.at + Vector2(5, 0), Vector2.RIGHT)
	step(3.0)
	var back := f.state
	f.dir = Vector2.LEFT
	step(3.0)
	var far := f.state
	me.dir = Vector2.RIGHT
	me.light = true
	step(3.0, func(): return f.state == "chase")
	ok("視覺：背對、太遠看不到；手電筒照著牠的臉，5 格外就發現", back == "idle" and far == "idle" and f.state == "chase", [back, far, f.state])
	fresh("hotel_2f")
	f = foe(me.at + Vector2(2.2, 0))
	var t := step(5.0, func(): return f.state == "chase")
	me.sneak = true
	var g := foe(me.at + Vector2(-2.6, 0), Vector2.RIGHT)
	f.die()
	step(3.0)
	ok("視覺：2 格多、面對面，約 1 秒內發現；潛行時這個距離不會被發現", t < 1.2 and g.state == "idle", [t, g.state])

func runs() -> void:   # 主人 2026-12-25：看到人就一路跑，不會累，看不到才慢下來
	var gap := func(mv: Vector2, sec: float) -> Array:   # 在走廊上 3 格外開始追，主角往前走：過了 sec 秒還差多遠
		fresh("hotel_3f", Vector2(20.0, 14.4))
		var f := foe(me.at + Vector2(-3, 0), Vector2.RIGHT)
		f.provoke(b)
		f.skill_cd = {"grab": 99.0, "call": 99.0}
		var top := 0.0
		for i in roundi(sec * 2):
			step(0.5, Callable(), mv)
			top = maxf(top, f.speed)
		return [f.at.distance_to(me.at), top, f.running, me.vit.hp]
	var walk: Array = gap.call(Vector2(0.8, 0), 5.0)
	var run: Array = gap.call(Vector2(1, 0), 5.0)
	ok("奔跑：每秒 1.45 格。用走的 5 秒拉近到 %.1f 格，用跑的還有 %.1f 格" % [walk[0], run[0]], absf(walk[1] - 1.45) < 0.02 and walk[0] < 1.2 and run[0] > 3.5, [walk, run])
	fresh("hotel_3f", Vector2(27.0, 14.4))
	var f := foe(Vector2(15, 14.4), Vector2.RIGHT)
	f.provoke(b)
	me.light = true
	me.dir = Vector2.LEFT
	var t := step(9.0, func(): return f.at.x > 25.0)
	ok("奔跑：連跑 10 格（%.1f 秒）也不會慢下來" % t, t < 7.8 and f.running and f.speed > 1.4, [f.at.x, f.speed, t])
	var o: Dictionary
	for q in lv.doors: if o.is_empty() and not q.glass and not Level.tough(q) and not q.locked: o = q
	var v := side(o, 1.0)
	fresh("hotel_3f", o.at + v * 1.6)
	for q in lv.doors: if q.at == o.at: o = q
	lv.set_door(o, false)
	f = foe(o.at - v * 1.2, v)
	f.state = "chase"
	f.tgt = me.at
	step(0.6)
	ok("關上門擋住視線：不跑了，慢下來撞門", not f.running and f.speed < 1.0 and not f.sees, [f.running, f.speed, f.sees])

func bites() -> void:
	fresh("hotel_2f")
	var f := foe(me.at + Vector2(4, 0))
	f.provoke(b)
	f.skill_cd = {"grab": 99.0, "call": 99.0}
	var hp := me.vit.hp
	var t := step(8.0, func(): return me.vit.hp < hp)
	ok("追人：4 格外跑過來咬人，扣 20～30、感染 +5", t > 2.0 and t < 4.0 and hp - me.vit.hp >= 20 and hp - me.vit.hp <= 30 and me.vit.infect == 5.0 and said("撲上來咬住你"), [t, hp - me.vit.hp])
	ok("牠不會和主角疊在一起", f.at.distance_to(me.at) > 0.38, f.at.distance_to(me.at))
	fresh("hotel_2f")
	f = foe(me.at + Vector2(1.2, 0))
	f.provoke(b)
	f.skill_cd = {"grab": 0.0, "call": 99.0}
	step(9.0, func(): return me.vit.grab > 0.0)
	var held := me.vit.grab > 0.0 and me.vit.busy() and said("【撲抱】")
	hp = me.vit.hp
	step(1.6)
	var hurt := hp - me.vit.hp
	var n := 0
	while me.vit.grab > 0.0 and n < 20:
		step(0.2, Callable(), Vector2.ZERO, 1.0 if n % 2 == 0 else -1.0)
		n += 1
	ok("撲抱：被抱住不能走、每 0.8 秒被咬 5～8", held and hurt >= 5 and hurt <= 16, [held, hurt])
	ok("左搖桿左右甩掙脫，牠被推開、站不穩", me.vit.grab <= 0.0 and n <= 6 and me.vit.free > 0.0 and f.stag > 0.0 and said("用力把它推開"), [n, f.stag])
	fresh("hotel_2f")
	f = foe(me.at + Vector2(1.2, 0))
	f.provoke(b)
	f.skill_cd = {"grab": 0.0, "call": 99.0}
	step(9.0, func(): return me.vit.grab > 0.0)
	give("pistol", 15)
	me.arms.aim(true, Vector2.RIGHT, true)
	me.arms.fire()
	step(0.3)
	ok("被抱住還是能開槍，打中牠就鬆手", me.arms.mag() == 14 and f.hp < 100 and me.vit.grab <= 0.0, [me.arms.mag(), f.hp, me.vit.grab])
	fresh("hotel_2f")
	f = foe(me.at + Vector2(3, 0))
	var g := foe(me.at + Vector2(9, 0), Vector2.RIGHT)
	f.provoke(b)
	f.skill_cd = {"grab": 99.0, "call": 0.0}
	step(8.0, func(): return g.state != "idle")
	ok("嘶吼：把 10 格內的同伴叫過來", g.state == "investigate" and said("被嘶吼聲吸引過來"), g.state)
	fresh("hotel_2f")
	f = foe(me.at + Vector2(3, 0))
	f.provoke(b)
	me.at = lv.collide(Vector2(6.5, 14.5), Player.RADIUS)
	step(14.0, func(): return f.state != "chase")
	ok("跟丟 5 秒：改成到最後看到你的地方找", f.state in ["investigate", "wander"], f.state)

	fresh("hotel_2f")
	f = foe(me.at + Vector2(6, 0), Vector2.RIGHT)
	f.state = "investigate"
	f.tgt = Vector2(-5, -5)
	step(1.0)
	ok("要去查看的地方走不到：不會一直呆站著", f.state == "wander", f.state)

func furniture() -> void:   # K-024：小件家具壓在兩格的交界，兩格的正中央都站得住，中間卻擠不過去
	var bad := []
	var lost := []
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]:
		fresh(id)
		for o in lv.doors: lv.set_door(o, true)
		var from := Vector2i(lv.collide(lv.stairs[0].at, Foe.RADIUS).floor())
		var free := []
		for i in lv.W * lv.H: if not lv.nav_solid(i % lv.W, i / lv.W): free.append(Vector2i(i % lv.W, i / lv.W))
		var got := {from: true}   # 只看格子、不管家具，從樓梯走得到的每一格
		var todo := [from]
		while not todo.is_empty():
			var c: Vector2i = todo.pop_back()
			for v: Vector2i in [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.UP, Vector2i.DOWN]:
				if got.has(c + v) or lv.nav_solid(c.x + v.x, c.y + v.y): continue
				got[c + v] = true
				todo.append(c + v)
		for c: Vector2i in got:
			var a := Vector2(c) + Vector2(0.5, 0.5)
			if c != from and lv.way(Vector2(from) + Vector2(0.5, 0.5), a).is_empty(): lost.append("%s %s" % [id, a])
			for n: Vector2i in free:
				if n == c or maxi(absi(n.x - c.x), absi(n.y - c.y)) > 1: continue
				var to := Vector2(n) + Vector2(0.5, 0.5)
				if lv.way(a, to).size() == 1 and not squeeze(a, to): bad.append("%s %s→%s" % [id, a, to])
	ok("家具：路網叫感染者直接走過去的每一步，身體都過得去", bad.is_empty(), "%d 處　" % bad.size() + "、".join(bad.slice(0, 4)))
	ok("家具：沒有哪一格因此變成走不到", lost.is_empty(), "%d 格　" % lost.size() + "、".join(lost.slice(0, 4)))
	var slow := []
	for q: Array in [["hotel_1f", 21.5, 6.5, 17.5, 3.5], ["hotel_1f", 17.5, 8.5, 20.5, 8.5], ["hotel_1f", 22.5, 24.5, 20.5, 12.5], ["hotel_1f", 15.5, 26.5, 10.5, 15.5], ["hotel_2f", 29.5, 25.5, 20.5, 23.5], ["hotel_2f", 19.5, 23.5, 25.5, 24.5]]:
		if lv.id != q[0]: fresh(q[0])
		for f in lv.foes: f.free()
		lv.foes.clear()
		for o in lv.doors: lv.set_door(o, true)
		me.at = Vector2(q[3], q[4])
		var f := foe(Vector2(q[1], q[2]), Vector2(0.8, 0.6))
		f.state = "chase"
		f.tgt = me.at
		f.skill_cd = {"grab": 99.0, "call": 99.0}
		var t := step(70.0, func(): return f.at.distance_to(me.at) < f.t.melee.reach)   # 看不到人時走得慢，最遠的那條大約 50 秒
		if t >= 70.0: slow.append("%s 停在 %s" % [q, f.at])
	ok("家具：真的追一次，1 樓、2 樓原本會卡住的 6 條路都追得到人", slow.is_empty(), "、".join(slow.slice(0, 3)))

func about_face() -> void:   # 要去的地方在正背後：前後兩個方向剛好抵消，以前會一直往反方向走
	var bad := []
	for d: Vector2 in [Vector2.RIGHT, Vector2.LEFT, Vector2.UP, Vector2(0.8, 0.6)]:
		fresh("hotel_3f")
		var f := foe(Vector2(12.5, 14.5), d)
		var from := f.at
		var n := 0
		while n < 30 and f.dir.dot(d) > -0.9:   # 一秒內要轉過去
			f.walk(b, -d, 1.0, 1.0 / 30.0)
			n += 1
		if n >= 30 or f.at.distance_to(from) > 0.6: bad.append("面向 %s：%d 格畫面、離原地 %.1f" % [d, n, f.at.distance_to(from)])
	ok("轉身：目標在正背後，一秒內轉得過去", bad.is_empty(), "、".join(bad))

func feast() -> void:   # 主人 2026-12-28：人倒下以後不再攻擊，改成圍過來啃；隔著門咬不到
	fresh("hotel_2f")
	var f := foe(me.at + Vector2(3, 0))
	f.provoke(b)
	me.vit.hurt(999, "測試")
	var hit := [false]
	var t := step(12.0, func():
		if f.wind > 0.0 or not f.skill.is_empty(): hit[0] = true
		return f.feeding)
	step(3.0, func():
		if f.wind > 0.0 or not f.skill.is_empty(): hit[0] = true
		return false)
	ok("人倒下以後：感染者走過來啃，不再攻擊", f.feeding and not hit[0], [t, hit[0], f.feeding])
	b.curtain()
	Sfx.played.clear()
	b.sound("gnaw", 0.8, f.at, 12.0)
	b.groan(0.8, f.at)
	b.thud("flesh", 0.8, f.at)
	step(4.0)
	ok("死亡畫面出來後：感染者不再出聲", b.calm and f.feeding and Sfx.played.is_empty(), Sfx.played)
	fresh("hotel_2f")
	var o: Dictionary = lv.doors.filter(func(d): return d.look.begins_with("door") and side(d, 0.36) != Vector2.INF)[0]
	lv.set_door(o, false)
	var v := side(o, 0.36).normalized() * 0.28   # 近到咬得到的距離，中間只隔著門
	me.at = o.at - v
	f = foe(o.at + v, -v.normalized())
	f.state = "chase"
	f.tgt = me.at
	me.vit.hurt(999, "測試")
	var through := [false]
	step(2.0, func():
		if f.feeding: through[0] = true
		return o.open)
	ok("隔著關著的門：貼在門上也啃不到倒下的人（%s）" % o.name, not through[0] and not o.open and f.at.distance_to(me.at) < Foe.FEAST, f.at.distance_to(me.at))

class Two extends Battle:   # 還有一位隊友站著
	var pal: Player
	func others() -> Array[Player]: return [pal] if pal and not pal.vit.dead else []

func fallen() -> void:   # 倒下的那一刻：手上的事、腳步聲都要停；隊友還站著就不啃
	fresh("hotel_2f")
	me.vit.crawl = true
	me.arms.bag.add("remington870", 1)
	me.arms.bag.add(Items.wpn["remington870"].ammo, 20)
	me.arms.bag.firearm = "remington870"
	me.arms.bag.hand = "gun"
	me.arms.bag.mags["remington870"] = 0
	me.arms.reload()
	step(1.0)
	var some: int = me.arms.bag.mags["remington870"]
	me.vit.hurt(9999, "測試")
	step(4.0)
	ok("裝填到一半倒下：不再繼續塞子彈", me.arms.rel == 0.0 and me.arms.bag.mags["remington870"] == some, [some, me.arms.bag.mags["remington870"], me.arms.rel])
	fresh("hotel_2f", Vector2(14, 13.5))
	me.vit.crawl = true
	lv.add_child(me)
	var n := 0
	while n < 600 and not me.rig.trod:   # 走到有一隻腳落地的那一張
		me.tick(1.0 / 60.0, Vector2.RIGHT if (n / 40) % 2 == 0 else Vector2.LEFT, lv)
		me.show_body(1.0 / 60.0)
		n += 1
	me.vit.hurt(9999, "測試")
	var steps := 0
	for i in 120:   # 倒下後爬 2 秒
		Sfx.played.clear()
		me.tick(1.0 / 60.0, Vector2.RIGHT if (i / 40) % 2 == 0 else Vector2.LEFT, lv)
		me.show_body(1.0 / 60.0)
		steps += Sfx.played.size()
	lv.remove_child(me)
	ok("腳落地的那一刻倒下：爬行時不會每張畫面都響一次", n < 600 and steps < 10, [n, steps])
	fresh("hotel_2f")
	me.vit.dead = true
	var two := Two.new()
	two.me = me
	two.lv = lv
	two.fx = b.fx
	two.pal = Player.new()
	two.pal.at = me.at + Vector2(0.4, 0.4)
	var f := foe(me.at + Vector2(0.45, 0))
	var told := PackedInt32Array([roundi(f.at.x * 100), roundi(f.at.y * 100), 0, 0, 100, 3 | 8])   # 房主說：正在追、站著、正要咬
	f.obey(told, 0, two)
	f.echo(1.0 / 30.0, two)
	var early := f.feeding
	two.pal.vit.dead = true
	f.obey(told, 0, two)
	f.echo(1.0 / 30.0, two)
	ok("隊友的手機：還有人站著時，不演成趴在我身上啃", not early and f.feeding, [early, f.feeding])
	two.pal.free()

func squeeze(a: Vector2, to: Vector2) -> bool:   # 照感染者走路的方式，從這一格的中央走到隔壁
	var p := a
	for i in 120:
		if p.distance_to(to) < 0.2: return true
		var was := p
		p = lv.move(p, (to - p).limit_length(0.04), Foe.RADIUS)
		if p.distance_to(was) < 0.004: return false
	return false

func doors() -> void:   # 把感染者放在門的一邊、主角放在另一邊
	fresh("hotel_2f")
	var o: Dictionary = lv.doors.filter(func(d): return not d.locked and not Level.tough(d) and d.look.begins_with("door") and side(d, 1.2) != Vector2.INF)[0]
	lv.set_door(o, false)
	var s := side(o, 1.2)
	var f := foe(o.at + s, -s.normalized())
	me.at = o.at - s
	f.state = "chase"
	f.tgt = me.at
	f.skill_cd = {"grab": 99.0, "call": 99.0}
	var held := step(9.0, func(): return o.open)
	step(12.0, func(): return o.broken or me.vit.hp < 200)
	ok("關著的木門擋得住感染者：撞了 9 秒以上才破（%s）" % o.name, held >= 9.0 and o.broken and o.open and lv.shut_door_at(o.at).is_empty() and said("有東西在撞") and said("被撞爛了"), [held, o.hp, f.at, o.at])
	ok("門破了以後進得來", step(6.0, func(): return me.vit.hp < 200) < 6.0, f.at)
	fresh("hotel_3f")
	var iron: Array = []
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]:
		if lv.id != id: fresh(id)
		iron = lv.doors.filter(func(d): return d.locked and Level.tough(d) and side(d, 1.0) != Vector2.INF)
		if not iron.is_empty(): break
	if iron.is_empty(): return ok("又鎖又打不破的門：找得到一扇來測", false)
	o = iron[0]
	s = side(o, 1.0)
	f = foe(o.at + s, -s.normalized())
	f.state = "chase"
	f.tgt = o.at - s
	me.at = lv.stairs[0].at
	step(6.0)
	ok("又鎖又打不破的門：感染者不撞（%s）" % o.name, not o.open and o.hp < 0.0, o.hp)
	me.at = o.at - s
	msgs.clear()
	b.hit_door(o, 60.0)
	b.hit_door(o, 60.0)
	ok("又鎖又打不破的門：主角也打不破，說一次原因就好", not o.open and o.hp < 0.0 and msgs.size() == 1, msgs)

func side(o: Dictionary, r: float) -> Vector2:   # 門的兩邊都站得下的方向
	var v := Vector2(0, r) if o.wall[2] - o.wall[0] > o.wall[3] - o.wall[1] else Vector2(r, 0)
	for k: float in [1.0, -1.0]: if lv.roomy(o.at + v * k, 0.24) and lv.roomy(o.at - v * k, 0.24): return v * k
	return Vector2.INF

# ---------------- 三、武器 ----------------
func guns() -> void:
	var a: Arms
	var hits := 0
	var heads := 0
	var lost := []
	for i in 40:   # 瞄準線合完再開：打中鎖定的那一隻必定爆頭
		if i == 0: fresh("hotel_2f")
		a = me.arms
		if i == 0: give("pistol", 15)
		a.bag.mags.pistol = 15
		var f := foe(me.at + Vector2(3, 0))
		f.stag = 99.0
		step(0.1)
		a.t = 0.0
		for k in 24:
			a.aim(true, Vector2.RIGHT, true)
			step(0.03)
		if a.tgt != f: lost.append("沒鎖定")
		a.fire()
		step(0.05)
		a.aim(false, Vector2.ZERO, false)
		step(0.3)
		if a.mag() != 14: lost.append(a.mag())
		if f.hp < 100:
			hits += 1
			if a.last_head and 100 - f.hp >= 60: heads += 1
		lv.foes.erase(f)
		f.free()
	ok("手槍 3 格、瞄準線合完：40 槍都打中，全部爆頭（傷害 ×2）", hits == 40 and heads == 40 and lost.is_empty(), [hits, heads, lost])
	var f := foe(me.at + Vector2(3, 0))
	f.stag = 99.0
	step(0.1)
	a.t = 0.0
	a.aim(true, Vector2.RIGHT, true)
	a.fire()
	step(0.05)
	ok("一瞄就開：不會爆頭；開完瞄準線往外張", not a.last_head and a.t <= 0.0 and f.hp >= 60, [a.last_head, a.t, f.hp])
	a.aim(false, Vector2.ZERO, false)
	f.hp = 1
	f.stag = 0.0
	b.damage(f, 5, Vector2.RIGHT)
	step(0.2)
	ok("血量歸零就倒下", f.dead and said("感染者倒下了"))
	for d: Dictionary in lv.doors: if d.look.begins_with("door") and not Level.tough(d) and not d.glass and side(d, 1.0) != Vector2.INF:
		var s := side(d, 1.0)
		lv.set_door(d, false)
		me.at = d.at - s
		f = foe(d.at + s)
		a.bag.mags.pistol = 15
		a.stick = s.normalized()
		a.dir = a.stick
		a.t = 9.0
		a.cyc = 0.0
		a.swap = 0.0
		a.on = false
		a.fire()
		step(0.05)
		ok("子彈打在關著的門上：門扣血、後面的感染者沒事", d.hp >= 0.0 and d.hp < 110.0 and f.hp == 100, [d.name, d.hp, f.hp])
		break
	fresh("hotel_1f")
	give("pistol", 15)
	var p: Dictionary = lv.panes.values()[0]
	me.at = p.c + Vector2(3, 0)
	msgs.clear()
	b.hit_pane(p, 5.0)
	var held: bool = not p.broken
	b.hit_glass(p)
	ok("窗玻璃：輕敲不破，子彈一發就碎，碎了手伸得過去", held and p.broken and said("窗戶玻璃碎了一地"))
	a = me.arms
	a.bag.add("ammo9", 20)
	a.bag.mags.pistol = 3
	a.reload()
	var t := step(4.0, func(): return a.rel <= 0.0)
	ok("手槍換彈匣：1.7 秒，整匣補滿、扣掉背包的子彈", absf(t - 1.7) < 0.08 and a.mag() == 15 and a.bag.count("ammo9") == 8, [t, a.mag(), a.bag.count("ammo9")])
	give("remington870", 0)
	a.bag.add("shell", 5)
	a.reload()
	step(1.6)
	var some := a.mag()
	a.dir = Vector2.RIGHT
	a.fire()
	step(0.1)
	ok("霰彈槍一發一發裝，裝到一半可以直接開槍", some == 2 and a.mag() == 1 and a.rel <= 0.0, [some, a.mag()])
	a.bag.mags.remington870 = 0
	a.cyc = 0.0
	a.fire()
	ok("空槍：提醒裝填", said("沒子彈了，先裝填。"))
	a.swap_hand()
	ok("切換鈕：換成近戰，要花時間", a.bag.hand == "melee" and a.swap > 0.4 and said("你改用拳頭"))

func melee() -> void:
	fresh("hotel_2f")
	give("crowbar")
	me.dir = Vector2.RIGHT
	var f := foe(me.at + Vector2(0.7, 0.1))
	var g := foe(me.at + Vector2(0.8, -0.3))
	var h := foe(me.at + Vector2(-0.7, 0))
	for x: Foe in [f, g, h]: x.stag = 9.0
	me.arms.punch()
	ok("鐵撬一揮：前面兩隻都打到，近的比較痛，背後的沒事", f.hp >= 74 and f.hp <= 82 and g.hp < 100 and g.hp > f.hp and h.hp == 100 and f.stag <= 1.0 and me.stamina == 90.0, [f.hp, g.hp, h.hp, me.stamina])
	fresh("hotel_2f")
	give("fireaxe")
	var o: Dictionary = lv.doors.filter(func(d): return not Level.tough(d) and not d.glass and d.look.begins_with("door") and side(d, 0.7) != Vector2.INF)[0]
	lv.set_door(o, false)
	me.at = o.at - side(o, 0.7)
	me.dir = side(o, 0.7).normalized()
	var n := 0
	while not o.broken and n < 20:
		me.stamina = 100.0
		me.arms.punch()
		step(1.3)
		n += 1
	ok("消防斧砸得破木門（%d 下）" % n, o.broken and n >= 1 and n <= 3 and said("被打爛了"), [n, o.hp])

func wears() -> void:   # 近戰耐久（T-037）：數值還會調，這裡只查規則
	fresh("hotel_2f")
	give("kitchenKnife")
	var a := me.arms
	me.dir = Vector2.RIGHT
	var top := Items.dur("kitchenKnife")
	a.punch()
	var miss: int = a.bag.blade().d
	var f := foe(me.at + Vector2(0.6, 0))
	f.stag = 99.0
	step(2.0)
	a.punch()
	var hit: int = a.bag.blade().d
	var bag := Bag.new()
	bag.unpack(JSON.parse_string(JSON.stringify(a.bag.pack())))
	ok("耐久：揮空不扣，打中扣 1；存檔讀回來一樣", miss == top and hit == top - 1 and f.hp < 100 and bag.blade().d == hit and bag.melee == "kitchenKnife", [top, miss, hit, bag.pack()])
	a.bag.blade().d = 1
	step(2.0)
	a.punch()
	var left: Array = Items.melee.kitchenKnife.left
	ok("耐久用完：武器壞掉換成徒手，剩下材料", a.bag.melee == "fists" and a.bag.count("kitchenKnife") == 0 and left.all(func(x): return a.bag.count(x[0]) == int(x[1])), a.bag.pack())

func bows() -> void:   # 弓弩、鐵管霰彈槍（T-037）
	var aim := func(sec: float) -> void:   # 按著右搖桿幾秒
		me.arms.aim(true, Vector2.RIGHT, true)
		step(sec)
	var a: Arms
	for id: String in ["slingshot", "pvcBow", "compBow"]:
		fresh("hotel_2f")
		give(id, 1)
		a = me.arms
		var g := a.w()
		a.bag.add(g.ammo, 5)
		aim.call(a.full(g) * 0.6)
		a.fire()
		a.aim(false, Vector2.ZERO, false)
		step(0.1)
		var kept := a.mag() == 1 and said("還沒拉滿")
		aim.call(a.full(g) + 0.1)
		a.fire()
		step(0.05)
		var shot := a.mag() == 0 and a.t <= 0.0
		step(g.cycle + a.reload_time(g) * 0.5)
		var still := a.mag() == 0 and a.t <= 0.0
		step(a.reload_time(g))
		ok("%s：沒拉滿不會射出去，拉滿才射；自己搭下一發，搭的時候不能瞄準" % Items.title(id), kept and shot and still and a.mag() == 1 and a.bag.count(g.ammo) == 4, [kept, shot, still, a.mag(), a.bag.count(g.ammo)])
	fresh("hotel_2f")   # 主人 2026-12-26（D-019）
	give("compBow", 1)
	a = me.arms
	var fs := [foe(me.at + Vector2(4, 0)), foe(me.at + Vector2(-4, 0))]
	for f: Foe in fs:
		f.seen = true
		f.clear = true
	a.aim(true, Vector2.RIGHT, true)
	var first: bool = a.tgt == fs[0]
	a.t = a.full(a.w())
	a.pull = a.t
	a.aim(true, Vector2.LEFT, true)
	var loose := a.t < a.full(a.w())
	a.fire()
	step(0.05)
	ok("弓拉滿時換目標：準度重新對，弦不會鬆，馬上放開也射得出去", first and a.tgt == fs[1] and a.mag() == 0 and loose and not said("還沒拉滿"), [first, loose, a.mag()])
	fresh("hotel_2f")
	give("crossbow", 1)
	a = me.arms
	a.bag.add("crossBolt", 5)
	a.dir = Vector2.RIGHT
	a.fire()
	step(1.0)
	var empty := a.mag() == 0 and a.rel <= 0.0
	a.reload()
	aim.call(a.reload_time(a.w()) * 0.5)
	var busy := a.mag() == 0 and a.t <= 0.0
	step(a.reload_time(a.w()))
	ok("十字弓：不用拉滿就能射，射完要自己上弦，上弦時不能瞄準", empty and busy and a.mag() == 1 and a.bag.count("crossBolt") == 4, [empty, busy, a.mag(), a.bag.count("crossBolt")])
	var bag := Bag.new()
	bag.unpack(JSON.parse_string(JSON.stringify(a.bag.pack())))
	ok("存檔：弓弩裝了幾發、拿在手上，讀回來一樣", bag.firearm == "crossbow" and bag.hand == "gun" and bag.mags.get("crossbow", 0) == 1 and bag.count("crossBolt") == 4, bag.pack())
	fresh("hotel_2f")
	give("pipeGun", 1)
	a = me.arms
	a.bag.add("shell", 5)
	var high := 0.0
	for i in 200: high = maxf(high, Bag.found_state("pipeGun")[1])
	var kinds := {}
	for i in 5000: kinds[Jam.roll(a.w(), 5.0, 0.0)] = true
	a.roll = func(_g, _c, _h): return "misfire"
	a.dir = Vector2.RIGHT
	a.fire()
	step(0.1)
	var stuck := not a.jammed().is_empty()
	a.roll = func(_g, _c, _h): return ""
	a.reload()
	step(8.0, func(): return a.jammed().is_empty())
	var out := a.mag() == 0
	a.reload()
	step(a.reload_time(a.w()) + 0.1)
	ok("鐵管霰彈槍：狀態有上限，故障只會不擊發；退掉那一發，再裝一發", high <= Bag.top("pipeGun") and high < 100.0 and kinds.size() == 2 and kinds.has("misfire") and stuck and out and a.mag() == 1 and a.bag.count("shell") == 4, [high, kinds, stuck, out, a.mag(), a.bag.count("shell")])

# ---------------- 四、身體 ----------------
func throws() -> void:   # 投擲（T-037）：數值還會調，這裡只查規則
	var toss := func(v: Vector2) -> Vector2:   # 右搖桿推到底再放開，回傳落點
		me.arms.aim(true, v, true)
		var p := me.arms.landing()
		me.arms.fire()
		me.arms.aim(false, Vector2.ZERO, false)
		return p
	var bad := PackedStringArray()
	for id: String in ["stone", "tin", "glassBottle"]:
		fresh("hotel_2f")
		var had := "pistol" if id == "tin" else "crowbar"
		give(had, 7)
		give(id)
		me.arms.bag.add(id)
		var f := foe(me.at + Vector2(6, 0), Vector2.RIGHT)   # 背對著，看不到人；站不穩＝先不走動，只看牠有沒有要過去
		f.stag = 99.0
		var p: Vector2 = toss.call(Vector2.RIGHT)
		if me.arms.bag.count(id) != 1 or b.lobs.size() != 1 or f.state != "idle": bad.append(id + " 剛丟出去就不對")
		step(Battle.fly_time(me.at, p) + 0.1)
		if f.state != "investigate" or f.tgt.distance_to(p) > 2.0: bad.append("%s 落地沒有引感染者過去看（%s）" % [id, f.state])
		if lv.ground.size() != (0 if id == "glassBottle" else 1): bad.append(id + " 地上留下的東西不對")
		step(1.0)
		toss.call(Vector2.LEFT)
		step(1.5)
		if me.arms.bag.toss != "" or me.arms.bag.held() != had: bad.append(id + " 丟完沒有換回" + Items.title(had))
	ok("投擲：手上少一個，落地的聲音把感染者引過去；石頭、空罐撿得回來，玻璃瓶會碎；丟完換回原本的武器", bad.is_empty(), "、".join(bad))
	fresh("hotel_2f")
	give("stone")
	var n := 0
	var over := 0
	for o in lv.doors:   # 站在每一扇關著的門前面往門丟
		var v := side(o, 1.5)
		if o.open or v == Vector2.INF or not lv.reachable(o.at + v, o.at + v * 0.3): continue
		me.at = o.at + v
		me.arms.aim(true, -v.normalized(), true)
		n += 1
		if not lv.reachable(me.at, me.arms.landing()) or me.arms.landing().distance_to(me.at) > 1.5: over += 1
	ok("投擲：隔著關著的門丟不過去（%d 扇）" % n, n > 3 and over == 0, over)
	n = 0
	over = 0
	for i in lv.doors.size():   # 感染者貼在門後面，沿著門斜斜丟過去
		var v := side(lv.doors[i], 1.0)
		if lv.doors[i].open or lv.doors[i].glass or v == Vector2.INF or not lv.roomy(lv.doors[i].at - v * 0.31, 0.215): continue
		var from: Vector2 = lv.doors[i].at + v * 0.2 + (v * 0.6 + v.orthogonal()).normalized() * 1.5
		if not lv.reachable(from, lv.doors[i].at + v * 0.2): continue
		for id: String in ["stone", "molotov"]:
			var f := foe(lv.doors[i].at - v * 0.31, v)
			b.land({"id": id, "from": from, "to": lv.doors[i].at + v * 0.2, "by": me, "lv": lv})
			n += 1
			if f.hp < 100 or f.state == "chase" or f.burn > 0.0: over += 1
			f.dead = true
			lv.douse()
	ok("投擲：隔著關著的門砸不到、燒不到貼在門後的感染者（%d 次）" % n, n > 3 and over == 0, over)
	n = 0
	over = 0
	var kept := 0
	for o: Dictionary in lv.panes.values():
		for v: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
			var from: Vector2 = o.c + v * 2.0
			if o.broken or not lv.roomy(from) or not lv.reachable(from, o.c + v * 0.5): continue
			n += 1
			b.land({"id": "stone", "from": from, "to": lv.fling(from, o.c + v * 0.8), "by": me, "lv": lv})
			over += int(o.broken)
			b.land({"id": "tin", "from": from, "to": lv.fling(from, o.c), "by": me, "lv": lv})
			over += int(o.broken)
			b.land({"id": "stone", "from": from, "to": lv.fling(from, o.c), "by": me, "lv": lv})
			kept += int(not o.broken)
	ok("投擲：石頭丟到窗上才會破，落在窗前的地板、丟空罐都不會破（%d 面）" % n, n > 3 and over == 0 and kept == 0, [over, kept])
	var bag := Bag.new()
	bag.unpack(JSON.parse_string(JSON.stringify(me.arms.bag.pack())))
	var old := Bag.new()
	old.unpack({"items": [["stone", 2]], "hand": "melee"})   # 還沒有投擲的舊存檔
	ok("存檔：拿在手上準備丟的東西讀回來一樣，舊存檔也讀得進來", bag.held() == "stone" and bag.count("stone") == 1 and old.toss == "" and old.held() == "fists" and old.count("stone") == 2, [bag.pack(), old.pack()])

func blaze() -> void:   # 燃燒瓶與地上的火（T-037）
	var D: Dictionary = Items.d.blaze
	fresh("hotel_2f")
	give("molotov")
	var f := foe(me.at + Vector2(5, 0))
	f.hp = 1000
	f.stag = 99.0
	f.seen = true
	f.clear = true
	me.arms.aim(true, Vector2.RIGHT * 0.7, true)
	var aimed := me.arms.tgt == f
	me.arms.fire()
	me.arms.aim(false, Vector2.ZERO, false)
	step(3.0, func(): return not lv.blazes.is_empty())
	var hurt := 1000 - f.hp
	f.at = me.at + Vector2(-6, 0)   # 離開火
	var was := f.hp
	step(D.spread * 0.5)
	ok("燃燒瓶：會對準感染者，砸中就受傷；離開火以後身上還在燒", aimed and hurt > 0 and f.burn > 0.0 and f.hp < was, [aimed, hurt, f.burn, was, f.hp])
	var z: Blaze = lv.blazes[0]
	var one := z.spots.size()
	var far := z.at + Vector2(1, 0)
	var early := z.over(far)
	step(D.spread)
	var late := z.over(far)
	var twin := Level.new("hotel_2f")
	twin.unpack(JSON.parse_string(JSON.stringify(lv.pack(false))))
	ok("地上的火：燒到一半才加入的隊友拿到一樣的火，存檔不會記", twin.blazes.size() == 1 and twin.blazes[0].spots == z.spots and absf(twin.blazes[0].t - z.t) < 0.01 and not lv.pack().has("fire"), [twin.blazes.size(), z.spots.size()])
	twin.free()
	f.die()   # 後面只量火：感染者先退場，免得牠走過來咬人，分不出是誰傷的
	me.at = z.at
	var hp := me.vit.hp
	step(D.end - z.t - 0.2)
	var burnt := me.vit.hp < hp
	hp = me.vit.hp
	step(1.0)
	ok("地上的火：過幾秒往旁邊蔓延，人站進去會燒傷，時間到就熄滅", one == 1 and not early and late and burnt and lv.blazes.is_empty(), [one, early, late, burnt, lv.blazes.size()])
	step(D.every + 0.5)
	ok("火熄了就不會再燒到人", me.vit.hp == hp, [hp, me.vit.hp])

func body() -> void:
	fresh("hotel_2f")
	var v := me.vit
	for id: String in ["med", "bandage", "painkiller", "antibiotic"]: me.arms.bag.add(id)
	v.hurt(100, "測試")
	v.start_bleed()
	step(15.1)
	ok("流血：每 1.5 秒扣 1", v.hp == 90, v.hp)
	var at := me.at
	c.use("bandage")
	step(1.0, Callable(), Vector2.RIGHT)
	var still := me.at == at
	v.hurt(1, "測試")
	ok("用藥：不能走動；被打中就中斷，東西還在", still and v.doing.is_empty() and me.arms.bag.count("bandage") == 1 and v.bleeding, [still, v.doing])
	c.use("bandage")
	step(2.1)
	ok("繃帶：2 秒止血、用掉一個", not v.bleeding and me.arms.bag.count("bandage") == 0 and said("止住了血"))
	var hp := v.hp
	c.use("med")
	step(3.1)
	ok("急救敷料包：3 秒 +45", v.hp == hp + 45, [hp, v.hp])
	v.add_infect(50.0)
	c.use("antibiotic")
	step(1.1)
	c.use("painkiller")
	step(1.1)
	ok("抗生素：感染 −30；止痛藥 90 秒", v.infect == 20.0 and v.pain > 88.0, [v.infect, v.pain])
	v.limb = "leg"
	me.tick(1.0 / 30.0, Vector2.RIGHT, lv)
	var slow := me.speed
	me.arms.bag.add("splint")
	c.use("splint")
	step(3.1)
	me.tick(1.0 / 30.0, Vector2.RIGHT, lv)
	ok("腿部重傷：不能跑、走路七成；夾板 3 秒治好", is_equal_approx(slow, 0.95 * 0.7) and v.limb == "" and me.speed == 1.75, [slow, v.limb, me.speed])
	var died := [false]
	v.died.connect(func(): died[0] = true)
	v.hurt(999, "測試")
	at = me.at
	step(1.0, Callable(), Vector2.RIGHT)
	ok("生命歸零：死亡，不能再動", v.dead and died[0] and me.at == at and v.hp == 0)

# ---------------- 五、存檔 ----------------
func saves() -> void:
	var a := Level.new("hotel_1f")
	a.foes[0].hp = 40
	a.foes[1].hp = 0
	a.foes[1].die()
	a.foes[2].at += Vector2(0.4, 0.2)
	var o: Dictionary = a.doors.filter(func(d): return not Level.tough(d) and not d.open)[0]
	a.break_door(o)
	var o2: Dictionary = a.doors.filter(func(d): return not d.open)[0]
	o2.hp = 33.0
	a.break_pane(a.panes.values()[2])
	var s: Dictionary = JSON.parse_string(JSON.stringify(a.pack()))
	var c := Level.new("hotel_1f")
	c.unpack(s)
	var norm := func(v: Variant) -> String: return JSON.stringify(JSON.parse_string(JSON.stringify(v)))
	ok("存檔：感染者的位置、血量、屍體，門的血量、破掉的門窗，讀回來一樣", norm.call(c.pack()) == norm.call(s) and c.foes.size() == 7 and c.foes[1].dead and c.foes[0].hp == 40 and c.foes[2].at.distance_to(a.foes[2].at) < 0.02 and c.doors[o.i].broken and c.doors[o2.i].hp == 33.0 and c.panes.values()[2].broken)
	ok("屍體不會動、不會擋路", c.foes[1].at.distance_to(a.foes[1].at) < 0.02)
	for k: String in ["z", "dh", "pn"]: s.erase(k)
	s.dr = "0".repeat(c.doors.size())
	var e := Level.new("hotel_1f")
	e.unpack(s)
	ok("第 2 段的舊存檔：感染者照原本的位置出現", e.foes.size() == 7 and e.foes[0].hp == 100)
	var v := Vitals.new()
	v.unpack({})
	var full := v.hp == 200 and v.limb == ""
	v.hp = 77
	v.infect = 12.0
	v.limb = "leg"
	var v2 := Vitals.new()
	v2.unpack(JSON.parse_string(JSON.stringify(v.pack())))
	ok("存檔：生命、感染、重傷讀回來一樣；舊存檔當成健康的", full and v2.hp == 77 and v2.infect == 12.0 and v2.limb == "leg")
	for l: Level in [a, c, e]: l.free()

# ---------------- 六、麥琪和隊友自己的骨架（hero.gd） ----------------
func grips() -> void:   # 同一個人一直換武器，每種拿法看 1.5 秒
	fresh("hotel_2f")
	var pal := Mate.new(0, "d0000000test", "阿倫")
	var f := foe(me.at + Vector2(3, 0))
	f.build()
	root.add_child(me)
	var r := me.rig
	r.hero_tick(0.1, me)
	ok("麥琪和隊友用自己的骨架（有手指），感染者用原本的", r.bone.has("index_01_r") and pal.rig.bone.has("index_01_r") and not f.rig.bone.has("index_01_r"))
	pal.free()
	var ids: Array = (Foe.d.guns.keys() + Items.melee.keys() + Items.toss.keys()).filter(func(id: String) -> bool: return Rig.held.has(id))
	var miss := []   # 手離該握的地方多遠（公分）
	var flip := []   # 手肘一張畫面動了多少（公分）
	var lift := []   # 腳步聲響的那一刻：[動作, 響幾次, 踩下去的腳比最低的時候高多少（公分）, 兩腳前後分開幾成]
	var a := me.arms
	for id: String in ids + [""]:
		var gun: bool = Foe.d.guns.has(id)
		var bag := Bag.new()
		if id != "":
			bag.add(id, 1)
			bag.hand = "gun" if gun else "throw" if Items.toss.has(id) else "melee"
			bag.set({"gun": "firearm", "throw": "toss", "melee": "melee"}[bag.hand], id)
			bag.mags[id] = 1
		a.bag = bag
		var bow: bool = gun and Items.wpn[id].has("draw")
		for how: String in ["站", "走", "跑", "蹲著走", "用", "裝填"]:
			if how == "裝填" and not gun or how == "用" and id == "": continue
			me.speed = {"走": 0.95, "跑": 1.75, "蹲著走": 0.55}.get(how, 0.0)
			me.running = how == "跑"
			me.sneak = how == "蹲著走"
			a.on = how == "用"
			var old := []
			var far := 0.0
			var jump := 0.0
			var low := 9.0
			var land := []
			var wide := 0.0
			var open := []
			for i in 150:
				var x := maxf(0.0, (i - 60) / 90.0)
				a.punch_t = 0.3 * (1.0 - fposmod(x * 3.0, 1.0)) if how == "用" and not gun and i > 60 else 0.0
				a.rel = maxf(0.01, a.reload_time(a.w()) * x) if how == "裝填" else 0.0
				r.hero_tick(1.0 / 60.0, me)
				if i < 60: continue   # 先讓拿法換好
				if id != "": far = maxf(far, off_grip(r, id, bow, how) * 100.0)
				var arm := ["lowerarm_l", "lowerarm_r"].map(func(n: String) -> Vector3: return r.at(n) - r.at("spine_03"))
				if me.speed > 0.0 and old: for k in 2: jump = maxf(jump, (arm[k] as Vector3).distance_to(old[k]) * 100.0)
				old = arm
				var l := r.at("ball_l").y
				var rr := r.at("ball_r").y
				low = minf(low, minf(l, rr))
				var gap := absf(r.at("foot_l").z - r.at("foot_r").z)
				wide = maxf(wide, gap)
				if r.trod: open.append(gap)
				if r.trod: land.append(minf(l, r.at("foot_l").y - 0.09) if r.at("foot_l").z > r.at("foot_r").z else minf(rr, r.at("foot_r").y - 0.09))   # 腳跟或腳掌，看哪個先碰到
			if far > 6.0: miss.append([id, how, snappedf(far, 0.1)])
			if jump > 15.0: flip.append([id, how, snappedf(jump, 0.1)])
			if id == "" and me.speed > 0.0: lift.append([how, land.size(), snappedf((land.max() - low) * 100.0, 0.1) if land else 99.0, snappedf(open.min() / wide, 0.01) if open else 0.0])
	a.rel = 0.0
	a.on = false
	sleeves()
	ok("%d 種武器，站、走、跑、蹲、使用、裝填：手都握在武器上" % ids.size(), ids.size() > 25 and miss.is_empty(), miss)
	ok("走、跑、蹲著走：手肘不會突然翻到另一邊", flip.is_empty(), flip)
	ok("腳步聲響的時候，腳正好跨出去踩到地", lift.size() == 3 and lift.all(func(v: Array) -> bool: return v[1] >= 2 and v[2] < 6.0 and v[3] > 0.55), lift)

func off_grip(r: Hero, id: String, bow: bool, how: String) -> float:   # 該握著武器的手，手心離握的地方最遠幾公尺
	var g := r.gun.transform
	var hand := func(s: String) -> Vector3: return r.skel.get_bone_global_pose(r.bone["hand_" + s]) * Vector3(0.082 if s == "l" else -0.082, -0.035, 0)
	var far: float = (g.orthonormalized() * (r.handle(id)[0] as Vector3)).distance_to(hand.call("l" if bow else "r"))
	if bow: return maxf(far, (g * r.cord[2].position).distance_to(hand.call("r"))) if how in ["用", "裝填"] else far
	var gun: bool = Foe.d.guns.has(id)
	var box := r.gun.mesh.get_aabb()
	var two: bool = how != "裝填" and (how != "跑" or not Foe.d.guns[id].short) if gun else how == "用" and not Items.toss.has(id) and (Items.melee[id].cls == "polearm" or box.end.z > 0.54)
	if not two: return far
	var l: Vector3 = hand.call("l")
	return maxf(far, l.distance_to(g * (g.affine_inverse() * l).clamp(box.position, box.end)))   # 左手：離武器最近的地方

func sleeves() -> void:   # 麥琪腰上綁著外套：從手往身體外側看過去，不能被外套擋住
	var r := me.rig
	me.arms.bag = Bag.new()
	var mi: MeshInstance3D = r.skel.get_children().filter(func(c: Node) -> bool: return c is MeshInstance3D and c.skin != null)[0]
	var d := mi.mesh.surface_get_arrays(0)
	var pos: PackedVector3Array = d[Mesh.ARRAY_VERTEX]
	var bones: PackedInt32Array = d[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = d[Mesh.ARRAY_WEIGHTS]
	var idx: PackedInt32Array = d[Mesh.ARRAY_INDEX]
	var name := range(mi.skin.get_bind_count()).map(func(i: int) -> String: return mi.skin.get_bind_name(i))
	var part := name.map(func(b: String) -> int: return 0 if b.right(2) not in ["_l", "_r"] or b.begins_with("thigh") or b.begins_with("calf") or b.begins_with("foot") or b.begins_with("ball") else 1 if b.contains("arm_") or b.begins_with("clavicle") else 2 if b.ends_with("l") else 3)   # 0 身體和腿、1 手臂、2 左手、3 右手
	var hid := []
	for how: String in ["站", "走", "蹲著走"]:
		me.speed = {"走": 0.95, "蹲著走": 0.55}.get(how, 0.0)
		me.running = false
		me.sneak = how == "蹲著走"
		for i in 60: r.hero_tick(1.0 / 60.0, me)
		var n := [0, 0, 0, 0]
		var under := [0, 0, 0, 0]
		for k in 8:
			for i in 7: r.hero_tick(1.0 / 60.0, me)
			var m := range(name.size()).map(func(i: int) -> Transform3D: return r.skel.get_bone_global_pose(r.bone[name[i]]) * mi.skin.get_bind_pose(i))
			var at := PackedVector3Array()
			var of := PackedByteArray()
			for i in pos.size():
				var q := Vector3.ZERO
				var top := 0
				for c in 4:
					var u := i * 4 + c
					if w[u] > 0.0: q += (m[bones[u]] as Transform3D) * pos[i] * w[u]
					if w[u] > w[i * 4 + top]: top = c
				at.append(q)
				of.append(part[bones[i * 4 + top]])
			var body := PackedVector3Array()
			for i in range(0, idx.size(), 3): if of[idx[i]] + of[idx[i + 1]] + of[idx[i + 2]] == 0: body.append_array([at[idx[i]], at[idx[i + 1]], at[idx[i + 2]]])
			var solid := TriangleMesh.new()
			solid.create_from_faces(body)
			for i in range(0, pos.size(), 3):
				if of[i] < 2: continue
				n[of[i]] += 1
				under[of[i]] += int(not solid.intersect_ray(at[i], Vector3.RIGHT if of[i] == 2 else Vector3.LEFT).is_empty())
		for c in [2, 3]: hid.append([how, "左手" if c == 2 else "右手", roundi(100.0 * under[c] / n[c])])
	ok("空手站、走、蹲著走：手垂著也看得到，沒有埋進外套", hid.all(func(v: Array) -> bool: return v[2] < 15), hid)
