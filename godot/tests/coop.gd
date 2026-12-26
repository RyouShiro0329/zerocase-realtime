extends "res://tests/walk.gd"
# 連線一起玩：每個玩家一個獨立的程序，從主頁開房、輸入房號加入，一路走到 1 樓西側門。由 tests/coop.sh 啟動。
# 走路、開門、打感染者的方法跟 walk.gd 一樣（推搖桿、按鈕）。各程序用資料夾裡的檔案互相等（meet），等齊了各自寫下自己看到的世界，再互相比對。
# 參數：--db= 資料庫、--dir= 共用資料夾、--who=0 房主／1～3 隊友、--n= 幾個人、--plan=full（各種規則）、bite（感染者咬隊友、抱住隊友）、gun（開槍、揮擊、開關門互相看得到）、fall（倒下時房主換樓層、全隊倒下）、away（隊友切到背景 30 秒）、hostaway（房主切到背景 20 秒）、walk（走完全程）、lost（房主突然不見）、bye（房主離開）、night（一起過夜：3 人，全隊睡著才快轉、被吵醒就停）、back（存檔：3 人，房主離開再開、接回角色、中途加入、全隊倒下）、bunk（搶床位：3 人，一個位置躺一個人）、look（雲端截圖，要用 xvfb）
var dir := ""
var who := 0
var n := 2
var plan := "full"
var net: Net
var settle := 0.6   # 比對前等幾秒，讓最後一個動作傳到；真的資料庫比較遠，要等久一點
var names := ["露涅希亞", "麥琪", "阿倫", "小魚"]

func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--db="): Net.url = a.substr(5)
		if a.begins_with("--tail="): Net.tail = a.substr(7)
		if a.begins_with("--dir="): dir = a.substr(6)
		if a.begins_with("--who="): who = int(a.substr(6))
		if a.begins_with("--n="): n = int(a.substr(4))
		if a.begins_with("--plan="): plan = a.substr(7)
		if a.begins_with("--settle="): settle = float(a.substr(9))
		if a == "--relay": Net.try_direct = false
		if a == "--proxy": through_proxy()
	seed(11 + who)
	Engine.max_fps = 30
	Save.remove()
	var b := Build.normal({"name": names[who], "st": {"con": 5, "str": 3}, "items": {"crowbar": 1, "med": 3, "bandage": 2}})
	Build.write(b)
	if plan in ["night", "back", "look"]: face_file()
	change_scene_to_file("res://game/menu.tscn")
	await until(func(): return at_scene("menu.tscn") and find_btn(root, "進入遊戲") != null, 300, "主選單")
	find_btn(root, "進入遊戲").pressed.emit()
	if who == 0: await open_room()
	else: await join_room()
	await until(func(): return at_scene("game.tscn"), 300, "按「開始」，一起進遊戲")
	g = current_scene
	await sec(func(): return not g.busy, 60, "旅館搭好，大家到齊")
	ok("人都在：%d 個隊友" % g.team.mates.size(), g.team.mates.size() == n - 1)
	ok("連線時多帶一份單兵急救包", g.loot.bag.count("ifak") == 1)
	match plan:
		"full": await checks()
		"bite": await bite()
		"gun": await gun()
		"fall": await fall()
		"away": await away()
		"hostaway": await host_away()
		"lost": await lost()
		"bye": await bye()
		"walk": await route()
		"night": await night()
		"back": await back()
		"bunk": await bunk()
		_: ok("沒有這個計畫：" + plan, false)
		"look": await look()
	if at_scene("game.tscn"):   # 好好離開：隊友先走
		net_say = how_all()
		if who == 0: await sec(func(): return net.roster.size() == 1, 20, "隊友離開，名單只剩房主")
		g.to_menu()
	await sec(func(): return not is_instance_valid(net), 12, "資料庫裡自己的東西清掉了")
	print("一起玩 全部通過（%s，%s，%d 秒）" % [names[who], net_say, Time.get_ticks_msec() / 1000])
	quit()

var net_say := ""
func how_all() -> String: return net.how(net.host_id) if who else "、".join(net.links.keys().map(func(id): return net.how(id)))

func through_proxy() -> void:   # 雲端要走代理才連得到正式的資料庫
	var p := OS.get_environment("HTTPS_PROXY").trim_prefix("http://").trim_suffix("/").split(":")
	var ca := X509Certificate.new()
	ca.load("/root/.ccr/ca-bundle.crt")
	Wire.tune = func(h: HTTPClient) -> TLSOptions:
		h.set_https_proxy(p[0], int(p[1]))
		return TLSOptions.client(ca)

func open_room(f := "code") -> void:
	find_btn(current_scene.home, "開房間").pressed.emit()
	if f != "code":
		ok("有存檔：先問要接著上次的進度，還是開新的一局", current_scene.saves.visible and has_text(current_scene.saves, "和 2 個隊友") and find_btn(current_scene.saves, "新的一局") != null)
		find_btn(current_scene.saves, "繼續").pressed.emit()
	await sec(func(): return Net.now and Net.now.ready_, 15, "開房間")
	net = Net.now
	ok("畫面上有大大的房號 %s" % net.code, has_text(current_scene.room, net.code))
	put(f, net.code)
	await sec(func(): return net.roster.size() == n, 40, "隊友都進來了：名單 %d 個人" % n)
	if plan == "look": await snap("room")
	var go: Button = current_scene.room.go
	ok("按鈕寫「%s」" % go.text, go.text == "開始（%d 人）" % n and not go.disabled)
	go.pressed.emit()

func join_room(f := "code") -> void:
	await sec(func(): return FileAccess.file_exists(dir + "/" + f), 90, "等房主的房號")
	for i in who * 6: await process_frame
	find_btn(current_scene.home, "加入房間").pressed.emit()
	var code := FileAccess.get_file_as_string(dir + "/" + f)
	for c in code: find_btn(current_scene.room, c).pressed.emit()
	if plan == "look": await snap("join")
	find_btn(current_scene.room, "加入").pressed.emit()
	await sec(func(): return Net.now and Net.now.ready_, 20, "用房號 %s 加入" % code)
	net = Net.now
	await sec(func(): return has_text(current_scene, names[0]) if at_scene("menu.tscn") else true, 10, "名單上看得到房主的名字")

# ---------------- 完整驗收 ----------------
func checks() -> void:
	var v := await meet("start")
	same(v, "一開始")
	# 走路、手電筒、武器
	if who == 1:
		g.tap("light")
		var to: Vector2 = g.me.at + Vector2(-0.6, 0)
		for p: Vector2 in [Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]: if g.lv.roomy(g.me.at + p, 0.3) and g.lv.reachable(g.me.at, g.me.at + p): to = g.me.at + p
		await go(to)
	v = await meet("walked")
	same(v, "隊友走了一步、關掉手電筒")
	if who == 0:
		var m: Mate = mate(1)
		ok("看得到隊友的名字、位置、關著的手電筒、手上的鐵撬", m.title == names[1] and not m.light and m.arms.bag.melee == "crowbar" and m.at.distance_to(at_of(v[1])) < 0.25)
	if who == 1: g.tap("light")
	# 搶同一個搜索點
	var s: Dictionary = {}
	for o in g.lv.spots: if s.is_empty() and not o.ob.get("rewards", []).is_empty() and not path(g.lv, g.me.at, near(g.lv, o.from)).is_empty(): s = o
	await go(near(g.lv, s.from))
	var had := total()
	await meet("race")
	await use("搜索：" + s.name)
	await sec(func(): return s.done and g.loot.job.is_empty(), 20, "兩個人同時搜「%s」" % s.name)
	await hold(1.0)
	g.ui.picked.emit(-1)
	v = await meet("raced", {"won": total() - had})
	ok("只有一個人拿到東西：%s" % str(v.map(func(x): return x.won)), v.filter(func(x): return x.won > 0).size() == 1)
	same(v, "搜完")
	# 地上的東西：隊友丟下，房主撿走
	if who == 1: g.loot.drop(item("med"))
	v = await meet("dropped")
	same(v, "隊友把藥丟在地上")
	if who == 0:
		await sec(func(): return not g.lv.ground.is_empty(), 5, "房主看得到地上的藥")
		await go(near(g.lv, g.lv.ground[0].at))
		var c: int = g.loot.bag.count("med")
		for i in 10: await process_frame
		g.loot.pick(g.lv.ground[0])
		await sec(func(): return g.loot.bag.count("med") > c, 10, "房主撿起來")
	v = await meet("picked")
	same(v, "撿走以後")
	# 倒下、急救
	if who == 1: g.me.vit.hurt(9999, "測試")
	v = await meet("down")
	if who == 1:
		ok("血量歸零是倒下，不是結束：背包空了，出現「你倒下了」", g.me.vit.dead and g.loot.bag.items.is_empty() and has_text(g.ui, "你倒下了"))
		g.ui.picked.emit(0)
		var was: Vector2 = g.me.at
		g.pad.l = {"id": 9, "o": Vector2.ZERO, "d": Vector2(Pad.R, 0)}
		await hold(1.0)
		g.pad.l = {}
		ok("只能慢慢爬（1 秒 %.2f 格）" % was.distance_to(g.me.at), was.distance_to(g.me.at) < 0.62)
	else: await hold(1.2)
	v = await meet("crawled")
	same(v, "隊友倒下")
	if who == 0:
		var m := mate(1)
		await go(near(g.lv, m.at))
		await use("急救：" + names[1])
		await sec(func(): return g.me.vit.doing.is_empty(), 25, "蹲下來急救")
		await sec(func(): return not m.vit.dead and g.loot.bag.count("ifak") == 0, 5, "救起來了，用掉一份急救包")
	if who == 1: await sec(func(): return not g.me.vit.dead, 60, "被救起來")
	v = await meet("up")
	if who == 1:
		ok("生命是最大生命的三成（%d／%d）" % [g.me.vit.hp, g.me.vit.hp_max], absf(g.me.vit.hp - g.me.vit.hp_max * 0.3) <= 2.0)
		for q: Dictionary in g.loot.near(): await pick(q)
		await sec(func(): return g.loot.near().is_empty(), 5, "地上的都到手了")
		ok("把掉在身邊的東西撿回來：%s" % str(g.loot.bag.items.map(func(i): return i.id)), g.loot.bag.count("crowbar") == 1)
		g.loot.equip("crowbar")
	v = await meet("ready")
	same(v, "撿回來以後")
	# 打感染者：隊友打，房主結算
	if who == 1: await hunt()
	v = await meet("fought")
	same(v, "隊友打倒一隻感染者")

func bite() -> void:   # 感染者挑比較近的隊友：抱住他、咬他；房主離得遠
	await meet("start")
	var f: Foe
	if who == 0:
		for x: Foe in g.lv.foes: if f == null or x.at.distance_to(g.me.at) < f.at.distance_to(g.me.at): f = x
	else:
		var to: Vector2 = g.me.at
		for p: Vector2 in [Vector2(2, 0), Vector2(-2, 0), Vector2(0, 2), Vector2(0, -2)]: if g.lv.roomy(g.me.at + p, 0.3) and not path(g.lv, g.me.at, g.me.at + p).is_empty(): to = g.me.at + p
		await go(to)
	await meet("apart")
	if who == 0:
		var m := mate(1)
		for p: Vector2 in [Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]: if g.lv.roomy(m.at + p, 0.3) and g.lv.reachable(m.at, m.at + p) and (m.at + p).distance_to(g.me.at) > 1.2: f.at = m.at + p
		f.skill_cd = {"grab": 0.0, "call": 99.0}
		f.provoke(g.battle)
		await sec(func(): return m.vit.grab > 0.0, 20, "感染者撲向比較近的隊友，把他抱住")
		ok("牠追的是隊友，不是房主", f.who == m)
		await sec(func(): return m.vit.grab <= 0.0, 20, "隊友掙脫，房主這邊也放開了")
		ok("牠被推開、站不穩", f.stag > 0.0)
		f.skill_cd = {"grab": 99.0, "call": 99.0}
	else:
		await sec(func(): return g.me.vit.grab > 0.0, 25, "被感染者抱住")
		for i in 200:
			if g.me.vit.grab <= 0.0: break
			g.pad.l = {"id": 9, "o": Vector2.ZERO, "d": Vector2(Pad.R if i / 6 % 2 == 0 else -Pad.R, 0)}
			await process_frame
		g.pad.l = {}
		ok("左搖桿左右甩，掙脫了", g.me.vit.grab <= 0.0 and not g.me.vit.dead)
	await meet("free")
	if who == 1:
		var was: int = g.me.vit.hp
		await sec(func(): return g.me.vit.hp < was, 30, "站著不動會被咬")
	await meet("bitten")
	if who == 0:
		ok("房主看得到隊友的生命變少（%d／%d）" % [mate(1).vit.hp, mate(1).vit.hp_max], mate(1).vit.hp < mate(1).vit.hp_max)
		g.battle.damage(f, 999, Vector2.RIGHT)
	var v := await meet("end")
	same(v, "房主打倒牠")
	if who == 1: ok("隊友分到打倒感染者的經驗：%s" % g.me.stats.xp, g.me.stats.xp > 0)

func gun() -> void:   # 兩個人輪流開槍、揮擊、開門，另一個人都看得到
	await meet("start")
	g.loot.bag.add("pistol")
	g.loot.bag.set_gun("pistol", 10, [100.0, 100.0, "", false, {}])
	g.loot.equip("pistol")
	await meet("armed")
	var m: Mate = mate(1 - who)
	await sec(func(): return m.arms.bag.hand == "gun" and m.arms.bag.firearm == "pistol", 5, "看得到%s手上換成手槍" % names[1 - who])
	for turn in 2:
		await meet("turn%d" % turn)
		if who == turn:
			await hold(0.5)
			g.shoot_or_not(Vector2.LEFT, true)
			await sec(func(): return g.me.arms.mag() == 9, 5, "我開了一槍")
			await hold(1.0)
			g.tap("swap")
			await sec(func(): return g.me.arms.swap <= 0.0 and g.loot.bag.hand == "melee", 5, "換成鐵撬")
			await hold(0.5)
			g.shoot_or_not(Vector2.LEFT, true)
		else:
			await sec(func(): return not g.fx.shots.is_empty() and g.fx.flash > 0.0, 8, "看得到%s開槍的彈道與火光" % names[turn])
			await sec(func(): return m.arms.bag.hand == "melee", 8, "看得到他換成鐵撬")
			await sec(func(): return m.arms.punch_t > 0.0, 8, "看得到他揮擊")
	g.loot.bag.add("pvcBow")
	g.loot.bag.set_gun("pvcBow", 1, Bag.found_state("pvcBow"))
	g.loot.equip("pvcBow")
	g.loot.bag.add("kitchenKnife", 1, 7)
	await meet("bow")
	if who == 1:
		await hold(1.0)
		var full: float = g.me.arms.full(g.me.arms.w())
		g.pad.r = {"id": 1, "o": Vector2(700, 300), "d": Vector2(-60, 0)}
		await sec(func(): return g.me.arms.t >= full, 10, "我把弓拉滿")
		var v: Vector2 = g.pad.aim()
		g.pad.r = {}
		g.pad.let_go.emit(v, true)
		await sec(func(): return g.me.arms.mag() == 0, 5, "我射了一箭")
		g.loot.drop(item("kitchenKnife"))
	else:
		await sec(func(): return m.arms.bag.firearm == "pvcBow" and m.arms.t > 0.0, 15, "看得到%s拿著弓在拉" % names[1])
		await sec(func(): return g.fx.shots.any(func(x): return x[3] > 0.0) and g.fx.flash <= 0.0, 15, "看得到他射的箭，沒有槍口火光")
		await sec(func(): return m.arms.mag() == 0 and m.arms.rel <= 0.0, 5, "他沒箭了：弓上不會還搭著一支")
	await sec(func(): return g.lv.ground.any(func(q): return q.id == "kitchenKnife" and q.mag == 7), 10, "丟在地上的菜刀，兩邊看到的耐久一樣")
	await lobbing(m)
	var way := path(g.lv, g.lv.spawn, stair("hotel_2f"))   # 往樓梯路上的第一扇門
	var o: Dictionary = {}
	var k := 0
	while o.is_empty():
		k += 1
		for d: Dictionary in g.lv.doors: if not d.open and way[k].distance_to(d.at) < 0.3: o = d
	await meet("door")
	if who == 1:
		await go(way[maxi(0, k - 5)])
		if not o.open: await use("打開" + o.name)
	await sec(func(): return o.open, 30, "隊友推開%s，兩邊都開了" % o.name)
	same(await meet("opened"), "開門以後")

func lobbing(m: Mate) -> void:   # 隊友丟石頭、燃燒瓶：另一個人看得到，落地由房主算
	await meet("lob")
	var f: Foe = g.lv.foes.filter(func(x): return not x.dead)[0]
	if who == 0:
		f.at = g.lv.collide(m.at + Vector2(-3, 0), Foe.RADIUS)
		f.path.clear()
		f.state = "idle"
		f.stag = 999.0
		f.hp = 1
	for id: String in ["stone", "molotov"]:
		await meet("lob_" + id)
		if who == 1:
			g.loot.bag.add(id)
			g.loot.equip(id)
			await hold(1.0)
			var v: Vector2 = Vector2.UP if id == "stone" else f.at - g.me.at
			g.me.dir = v.normalized()
			g.shoot_or_not(v.normalized() * 0.5, true)
		else:
			await sec(func(): return m.arms.bag.held() == id, 8, "看得到%s手上拿著%s" % [names[1], Items.title(id)])
			await sec(func(): return not g.fx.lobs.is_empty(), 8, "看得到丟出去的%s在飛" % Items.title(id))
		if id == "stone": await sec(func(): return g.lv.ground.any(func(q): return q.id == "stone"), 8, "石頭掉在地上，兩邊都看得到")
	await sec(func(): return g.lv.blazes.size() == 1, 8, "燃燒瓶燒起來，兩邊都看得到火")
	await sec(func(): return f.dead, 8, "被火燒到的感染者倒下，兩邊一樣")
	await sec(func(): return g.lv.blazes.is_empty(), 12, "火熄了")

func fall() -> void:   # 隊友倒下時房主走了：他死亡、只能看；房主也倒下就結束
	await meet("start")
	if who == 1: g.me.vit.hurt(9999, "測試")
	await meet("down")
	if who == 0:
		var s: Dictionary
		for x: Dictionary in g.lv.stairs: if x.to == "hotel_2f": s = x
		g.change_floor(s.to, s.arrive, "測試換樓層")
		await sec(func(): return not g.busy and g.lv.id == "hotel_2f", 10, "房主下樓")
		ok("看得到「%s倒在原地，沒能被帶走。」" % names[1], has_text(g.ui.log_box, "倒在原地") and mate(1).out)
	else:
		await sec(func(): return has_text(g.ui, "你死了") and g.lv.id == "hotel_2f", 15, "倒下的隊友：出現「你死了」")
		g.ui.picked.emit(0)
	await meet("watch")
	if who == 0: await go(near(g.lv, g.me.at + Vector2(1.5, 0)))
	await hold(1.5)
	if who == 1:
		ok("觀戰：鏡頭跟著房主（差 %.1f 格）、看不到自己" % g.view.target.distance_to(g.team.boss.at), g.battle.eye() == g.team.boss and g.view.target.distance_to(g.team.boss.at) < 1.5 and not g.me.visible)
		ok("觀戰的人不能動、不能開東西", g.pad.locked)
	await meet("last")
	if who == 0: g.me.vit.hurt(9999, "測試")
	await sec(func(): return has_text(g.ui, "全隊倒下了"), 10, "最後一個人也倒下：全隊倒下了")
	await hold(1.0)
	g.ui.picked.emit(0)
	await sec(func(): return at_scene("menu.tscn") and Net.now == null, 20, "回到主頁")

func host_away() -> void:   # 房主切到背景 20 秒：隊友先看到卡片，房主回來卡片自己收掉
	await meet("start")
	if who == 0:
		put("sleep", str(OS.get_process_id()))
		await hold(1.0)
	else:
		await sec(func(): return g.team.cut > 4.0 and g.pad.locked, 15, "房主沒聲音：畫面上寫「%s」，先停住不能動" % "斷線")
		await sec(func(): return g.ui.popup != null and has_text(g.ui, "房主離線了"), 25, "15 秒後問要不要繼續等")
		await sec(func(): return g.ui.popup == null, 30, "房主回來，卡片自己收掉")
	await hold(1.5)
	same(await meet("back"), "房主從背景回來")

func away() -> void:   # 切到背景 30 秒（coop.sh 看到 sleep 這個檔案就把隊友的程序整個停住 30 秒）
	var v := await meet("start")
	if who == 1:
		put("sleep", str(OS.get_process_id()))
		await hold(1.0)
	else:
		await sec(func(): return mate(1).away, 20, "隊友切到背景：畫面上寫「%s」" % "斷線")
		ok("感染者不再理斷線的人", g.battle.others().is_empty() or n > 2)
		await sec(func(): return not mate(1).away, 45, "30 秒後隊友回來，自動接上")
	await hold(2.0)
	v = await meet("back")
	same(v, "從背景回來")

func hunt() -> void:   # 找最近的一隻，走過去打倒（傷害由房主結算）
	var f: Foe
	for x: Foe in g.lv.foes: if not x.dead and (f == null or x.at.distance_to(g.me.at) < f.at.distance_to(g.me.at)): f = x
	g.me.vit.hp = g.me.vit.hp_max
	var t := Time.get_ticks_msec()
	while not f.dead and Time.get_ticks_msec() - t < 60000:
		if not await fight():
			var w := path(g.lv, g.me.at, f.at + f.at.direction_to(g.me.at) * 0.7)
			if w.size() > 3: await walk_some(w, 12)
		await process_frame
	ok("隊友用鐵撬打倒一隻感染者，房主那邊也死了才算", f.dead)

func walk_some(w: Array[Vector2], k: int) -> void: await go(w[mini(k, w.size() - 1)])

func pick(q: Dictionary) -> void:
	g.loot.pick(q)
	await sec(func(): return g.loot.job.is_empty(), 10, "撿起%s" % Items.title(q.id))
	await hold(0.3)

# ---------------- 走完全程：房主帶路，隊友跟著 ----------------
func route() -> void:
	for f: String in ["hotel_3f", "hotel_2f"]:
		var next := "hotel_2f" if f == "hotel_3f" else "hotel_1f"
		if who == 0:
			await go(stair(next))
			await meet("at_" + next)
			await use("往下：%d 樓" % (2 if next == "hotel_2f" else 1))
		else:
			await follow("at_" + next)
			await meet("at_" + next)
		await sec(func(): return not g.busy and g.lv.id == next, 20, "全隊到%s" % next)
		await hold(1.0)
		var v := await meet("on_" + next)
		same(v, next)
		for i in v.size(): if i != who and not v[i].dead: ok("%s 也到了，站在旁邊" % names[i], at_of(v[i]).distance_to(at_of(v[0])) < 3.0)
	net_say = how_all()
	if who == 0:
		await go(g.lv.exit_at)
	else: await follow("", false)
	await sec(func(): return g.ui.popup != null and has_text(g.ui, "旅館的玻璃門"), 90, "走出西側門，出現結尾畫面")
	await hold(2.0)
	g.ui.picked.emit(0)
	await sec(func(): return at_scene("menu.tscn") and Net.now == null, 20, "回到主頁，連線收掉")

func follow(until_file: String, war := true) -> void:   # 跟著房主走，直到他說到了
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < 240000 and not (until_file != "" and FileAccess.file_exists("%s/%s.0" % [dir, until_file])) and not g.busy and not has_text(g.ui, "旅館的玻璃門"):
		if g.ui.popup: g.ui.picked.emit(0)   # 倒下了：等人救，或被帶過去
		var m: Mate = g.team.boss
		if m == null: break
		if not (war and await fight()) and m.at.distance_to(g.me.at) > 1.4 and not g.me.vit.dead:
			var w := path(g.lv, g.me.at, near(g.lv, m.at))
			if w.size() > 6: await go(w[mini(20, w.size() - 5)], war)
		await process_frame
	g.pad.l = {}
	g.pad.r = {}

# ---------------- 截圖 ----------------
func snap(k: String) -> void:
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.%d.png" % [dir, k, who])

func look() -> void:
	await meet("start")
	var c: Vector2 = g.me.at if who == 0 else g.team.boss.at
	var a := TAU * who / n
	if who > 0:
		for r: float in [1.6, 1.2, 0.8]:
			var to := c + Vector2.from_angle(a) * r
			if not path(g.lv, g.me.at, to).is_empty():
				await go(to)
				break
	g.me.dir = Vector2.from_angle(a)
	await meet("stand")
	await hold(4.0)
	await snap("stand")
	if who == 1: g.me.vit.hurt(9999, "測試")
	await meet("down")
	await snap("down")
	if who == 1: g.ui.picked.emit(0)
	await meet("aid")
	if who == 0:
		var w := near(g.lv, mate(1).at)
		await go(w)
		g.tap("act")
	await hold(3.0)
	await snap("aid")
	if who == 0: g.team.rescued(mate(1).id)   # 畫得慢，不等 12 秒
	await sec(func(): return not g.team.mates.values().any(func(m): return m.vit.dead) and not g.me.vit.dead, 20, "救起來")
	await meet("bed")   # 房主站在床邊看隊友躺上床；三台依序睡著，最後快轉
	if who == 0: for f: Foe in g.lv.foes: g.battle.damage(f, 999, Vector2.RIGHT)
	if who == 1:
		var b: Dictionary
		for o in g.lv.beds: if b.is_empty() and o.bed and not path(g.lv, g.me.at, near(g.lv, mid(o.rect))).is_empty(): b = o
		await go(near(g.lv, mid(b.rect)))
		await use("休息：" + b.name)
		await process_frame
		g.ui.picked.emit(1)
		await sec(func(): return g.night, 60, "躺上床睡著")
		await hold(1.0)
		await snap("wait")
	else:
		await sec(func(): return mate(1).lying >= 1.0, 40, "看得到他躺在床上")
		if who == 0:
			await go(near(g.lv, mate(1).bunk.seat + mate(1).bunk.out * 1.2))
			g.me.dir = g.me.at.direction_to(mate(1).bunk.hip)
		await hold(1.5)
		await snap("bed")
	await meet("bed2")
	if who != 1: await nap(1)
	await sec(func(): return g.team.ff, 60, "全部睡著")
	await hold(4.0)
	await snap("ff")
	await meet("end")

# ---------------- 一起過夜 ----------------
func night() -> void:
	var picture := face_file()
	await ready_to_sleep()
	ok("看得到彼此的頭像：%d 張" % net.faces.size(), net.faces.size() == n - 1 and net.faces.values().all(func(b): return Avatar.valid(b)) and Avatar.mine() == picture)
	# 有人沒躺下：時間照常走
	if who == 1: await nap(1)
	await meet("one")
	var t0: float = g.battle.now
	await hold(2.0)
	ok("只有一個人躺下：時間照常走（2 秒走了 %.0f 遊戲秒）" % (g.battle.now - t0), absf(g.battle.now - t0 - 60.0) < 25.0 and not g.team.ff)
	if who == 1: ok("他的黑畫面上寫著「%s」" % g.ui.sleep.wait.text, g.night and has_text(g.ui.sleep, "1／3 個人睡著了") and not g.ui.sleep.info.text.contains("存"))
	else:
		var m := mate(1)
		ok("看得到他躺下了（%s）、他旁邊寫「躺下了」" % ("地板" if m.bunk and m.bunk.floor_ else "床或沙發"), m.bunk != null and m.lying >= 1.0 and m.lay != 0 and m.rig.lie.size() == 4)
		ok("下方說了誰睡著", has_text(g.ui.log_box, "睡著了（1／3）"))
	await meet("two")
	if who == 2: await nap(1)
	await meet("three")
	ok("兩個人躺下還是不快轉", not g.team.ff)
	if who == 0:
		ok("還沒存檔", Save.read().is_empty())
		await nap(1)
	# 全部躺下：快轉、存檔
	await sec(func(): return g.team.ff, 6, "全部睡著：開始快轉")
	await sec(func(): return g.battle.now - t0 > 3 * 3600.0, 20, "時鐘跟著房主跳了 3 個小時")
	ok("存檔寫在房主的手機，黑畫面上寫「%s」" % g.ui.sleep.saved, g.ui.sleep.saved == ("（已存檔）" if who == 0 else "（房主的手機存好檔了）"))
	await sec(func(): return not g.team.ff, 40, "最早躺下的人睡飽了：停止快轉")
	await meet("slept")
	if not g.me.needs.sleep.is_empty(): g.me.needs.rise(false, "你撐著坐起來。")
	var v := await meet("up", {"tired": g.me.needs.tired})
	same(v, "睡醒以後")
	ok("睡了快 8 小時，疲勞從 60%% 降到 %d%%" % int(g.me.needs.tired), g.me.needs.tired < 25.0 and g.battle.now - t0 > 7.5 * 3600.0)
	var s := Save.read()
	if who == 0:
		var list: Array = s.get("team", {}).values().map(func(o): return "%s %d 份繃帶" % [o.stats.name, o.bag.items.filter(func(i): return i[0] == "bandage").reduce(func(a, i): return a + i[1], 0)])
		list.sort()
		ok("存檔裡有兩個隊友的角色：%s" % str(list), list.size() == 2)
	else: ok("隊友的手機沒有多出存檔", s.is_empty())
	# 快轉到一半被吵醒：只有那個人醒，全隊馬上停
	var hp: int = g.me.vit.hp
	await nap(1)
	await sec(func(): return g.team.ff, 10, "又全部躺下，快轉")
	await hold(1.0)
	if who == 0:
		var m := mate(1)
		g.lv.foe_add(Foe.unpack(["infected", m.at.x, m.at.y + 0.7, 100, 0, 0, 0, "感染者", "idle", 0.0, -1.0]))
		var x: Foe = g.lv.foes[-1]
		x.skill_cd = {"grab": 999.0, "call": 999.0}
		x.provoke(g.battle)
		await sec(func(): return not g.team.ff, 5, "感染者咬了睡著的隊友：馬上停止快轉")
		await hold(0.3)
		for y: Foe in g.lv.foes: if not y.dead: g.battle.damage(y, 999, Vector2.RIGHT)
		g.lv.foes.erase(x)
		x.queue_free()
	elif who == 1:
		await sec(func(): return g.me.needs.sleep.is_empty(), 8, "被痛醒")
		ok("醒來時沒有多挨好幾下（少了 %d）" % (hp - g.me.vit.hp), g.me.vit.hp > 0 and g.me.vit.hp < hp and hp - g.me.vit.hp < 60)
	await sec(func(): return not g.team.ff, 8, "停止快轉")
	if who != 1: ok("其他人繼續躺著", g.me.needs.asleep())
	await meet("woken")

# ---------------- 搶床位 ----------------
func bunk() -> void:
	await meet("start")
	if who == 0: for f: Foe in g.lv.foes: g.battle.damage(f, 999, Vector2.RIGHT)
	var o: Dictionary
	for x in g.lv.beds: if o.is_empty() and x.bed and Lie.holds(x) == 2: o = x
	var c := mid(o.rect)
	var side: Vector2 = Lie.on(g.lv, c + Vector2(0, 0.1), o, 0.5).out
	var beside := func(s: float, along: float) -> void: g.me.at = c + side * s * 0.85 + side.orthogonal() * along
	beside.call(1.0, [0.45, 0.0, -0.45][who])   # 三個人站在雙人床的同一側
	g.me.needs.tired = 60.0
	await meet("beside")
	await hold(0.5)
	ok("床邊按得到休息，卡片寫著最多幾個人", await card("最多 2 個人"))
	await meet("ask")
	g.ui.picked.emit(1 if who > 0 else -1)   # 兩個隊友同時搶這一側
	await hold(1.5)
	var v := await meet("race", {"bed": g.me.bunk != null})
	ok("同一個位子只有一個人躺到：%s" % str(v.map(func(x): return x.bed)), v.filter(func(x): return x.bed).size() == 1)
	var first := 1 if v[1].bed else 2
	if who > 0 and who != first: ok("另一個人看到「慢了一步」", has_text(g.ui.log_box, "慢了一步"))
	if who != first:
		ok("按鈕寫著這一側有人", g.acts.any(func(a): return a.k == "rest" and a.label.contains("（這一側有人）")))
		ok("卡片請他繞到另一側，不然就睡地板", await card("繞到另一側還睡得下") and has_text(g.ui.popup, "地板"))
		g.ui.picked.emit(-1)
	await meet("round")
	if who > 0 and who != first:   # 繞到另一側
		beside.call(-1.0, 0.0)
		await hold(0.3)
		await card("最多 2 個人")
		g.ui.picked.emit(1)
	await hold(2.5)
	v = await meet("two", {"bed": g.me.bunk != null and not g.me.bunk.floor_})
	ok("雙人床躺了兩個人", v.filter(func(x): return x.bed).size() == 2)
	var all: Array = ([g.me] + g.team.mates.values()).filter(func(p): return p.bunk != null).map(func(p): return p.bunk)
	ok("在這支手機上看，兩個人各躺一邊", all.size() == 2 and not all[0].clash(all[1]) and all[0].hip.distance_to(c) < 0.6 and all[1].hip.distance_to(c) < 0.6)
	if who == 0:
		ok("按鈕寫著睡滿了", g.acts.any(func(a): return a.k == "rest" and a.label.contains("（睡滿了）")))
		ok("卡片寫睡滿了，只能睡地板", await card("睡滿了，最多 2 個人") and has_text(g.ui.popup, "醒來會痠痛"))
		g.ui.picked.emit(1)
		await sec(func(): return g.me.bunk != null, 3, "房主躺在旁邊的地板上")
		ok("地板上也沒有疊到人", g.me.bunk.floor_ and not g.team.laid().any(g.me.bunk.clash))
	await sec(func(): return g.team.ff, 12, "三個人都睡著：快轉")
	await meet("end")
	await hold(0.5)

func card(t: String) -> bool:   # 按休息，卡片上有沒有這句話
	g.rest()
	await process_frame
	await process_frame
	return g.ui.popup != null and has_text(g.ui.popup, t)

func ready_to_sleep() -> void:
	await meet("start")
	if who == 0: for f: Foe in g.lv.foes: g.battle.damage(f, 999, Vector2.RIGHT)   # 免得真的有東西晃過來，測試就不準了
	else: await go(near(g.lv, g.me.at + Vector2(0.9 * (1 if who == 1 else -1), 0.6)))
	g.loot.bag.add("bandage", who * 2 + 1)   # 每個人帶的東西不一樣，才看得出接回的是誰
	g.me.needs.tired = 60.0
	g.me.stats.xp = 100.0 + who
	await meet("ready")

func back() -> void:   # 房主離開、讀檔再開：麥琪先來，阿倫沒來；阿倫後來才中途加入
	await ready_to_sleep()
	if who == 1: Save.write(g.pack())   # 他自己手機裡的單人存檔：從頭到尾都不能動
	var own := Save.read()
	await nap(1)
	await sec(func(): return g.team.ff and g.ui.sleep.saved != "", 10, "全部睡著：存檔")
	await meet("before")
	var s := Save.read()
	var at: Vector2 = g.me.at
	var had: int = g.loot.bag.count("bandage")
	await quit_room(3)
	n = 2
	if who == 2:
		await late(at, had)
		return
	if who == 1:
		var b := Build.read()
		b.name = "麥琪二"
		Build.write(b)
		names[1] = "麥琪二"
		await join_room("code2")
	else:
		await open_room("code2")
	await enter()
	names[1] = "麥琪二"
	await meet("again")
	ok("接回上次的角色：%d 份繃帶、經驗 %d、疲勞 %d%%，急救包還是 1 份" % [g.loot.bag.count("bandage"), int(g.me.stats.xp), int(g.me.needs.tired)], g.loot.bag.count("bandage") == had and int(g.me.stats.xp) >= 100 and absf(g.me.needs.tired - 60.0) < 2.0 and g.loot.bag.count("ifak") == 1)
	ok("站回上次躺下的地方（差 %.2f 格）" % at.distance_to(g.me.at), at.distance_to(g.me.at) < 0.35)
	if who == 1: ok("名字照這次取的", g.me.stats.name == "麥琪二")
	same(await meet("again2"), "讀檔以後")
	await nap(0)
	await sec(func(): return g.team.ff, 10, "兩個人都躺下：快轉、再存一次")
	await hold(0.5)
	if who == 0:
		var s2 := Save.read()
		var gone: Array = s.team.keys().filter(func(k): return s.team[k].stats.name == "阿倫")
		ok("沒來的阿倫原封不動留在存檔裡", s2.team.size() == 2 and s2.at >= s.at and JSON.stringify(s2.team[gone[0]]) == JSON.stringify(s.team[gone[0]]))
	await meet("again3")
	if not g.me.needs.sleep.is_empty(): g.me.needs.rise(false, "你撐著坐起來。")
	n = 3
	await meet("late")
	await sec(func(): return g.team.mates.size() == 2, 5, "已經出發了，他還是進得來")
	same(await meet("late2"), "後來才進來的人")
	await sec(func(): return net.roster.size() == 2, 20, "他離開")
	if who == 0:   # 他還在載入時地上有一堆火（燒久一點，機器慢也等得到）
		for i in 200:
			var p: Vector2 = g.me.at + Vector2.from_angle(i * 2.4) * (2.5 + i * 0.02)
			if not g.lv.roomy(p) or g.lv.foes.any(func(f): return f.at.distance_to(p) < 2.5) or ([g.me] + g.battle.others()).any(func(q): return q.at.distance_to(p) < 2.0): continue
			g.lv.blaze_put(p, -90.0)
			break
	await sec(func(): return g.team.mates.size() == 2 and mate(2) != null and (who > 0 or mate(2).here), 60, "他用原本的手機再進來")
	same(await meet("late3"), "他回來以後")
	g.lv.douse()
	var was := mate(2).id
	await sec(func(): return mate(2) != null and mate(2).id != was and (who > 0 or mate(2).here), 60, "他的 App 被關掉，用原本的手機再進來")
	ok("原本那個位子收掉了，沒有多出一個人：%s" % str(net.roster.map(func(r): return r.name)), net.roster.size() == 3 and g.team.mates.size() == 2)
	same(await meet("late4"), "他重開 App 以後")
	await finale(own)

func late(at: Vector2, had: int) -> void:   # 阿倫：第一次用別的手機（新角色），第二次用原本的（接回角色）
	var id := Save.dev()
	Save.id = "dzzzzzzzzzzz"
	await sec(func(): return FileAccess.file_exists(dir + "/again3.w0") and FileAccess.file_exists(dir + "/again3.w1"), 200, "等他們先走")
	await join_room("code2")
	await enter()
	n = 3
	names[1] = "麥琪二"
	await meet("late")
	ok("用別的手機加入：新角色（%d 份繃帶）、站在房主旁邊（%.1f 格）" % [g.loot.bag.count("bandage"), g.me.at.distance_to(g.team.boss.net_at)], g.loot.bag.count("bandage") == 2 and g.me.stats.xp == 0.0 and g.me.at.distance_to(g.team.boss.net_at) < 1.2)
	await meet("late2")
	await quit_room(0)
	Save.id = id
	await join_room("code2")
	await enter()
	ok("火還在燒時才進來：看得到地上的火", g.lv.blazes.size() == 1 and g.lv.blazes[0].t < 0.0)
	g.use_floor(g.lv.id, g.me.at)   # 載入時最後畫過的就是這一層（一樓）：進來時已經在這一層
	ok("房主在一樓時才進來：火也不會被清掉", g.lv.blazes.size() == 1)
	await meet("late3")
	g.lv.douse()
	net.free()   # App 被系統關掉：沒有機會說再見
	Net.now = null
	change_scene_to_file("res://game/menu.tscn")
	await hold(4.0)
	await join_room("code2")
	await enter()
	await meet("late4")
	ok("用原本的手機加入：接回上次的角色（%d 份繃帶、經驗 %d），站回上次的地方（差 %.2f 格）" % [g.loot.bag.count("bandage"), int(g.me.stats.xp), at.distance_to(g.me.at)], g.loot.bag.count("bandage") == had and int(g.me.stats.xp) >= 102 and at.distance_to(g.me.at) < 0.35)
	await finale({})

func finale(own: Dictionary) -> void:   # 全隊倒下：房主手機裡的存檔刪掉
	if who == 0: ok("還沒倒下，存檔還在", not Save.read().is_empty())
	g.me.vit.hurt(9999, "測試")
	await sec(func(): return has_text(g.ui, "全隊倒下了"), 10, "全隊倒下了")
	ok("房主手機裡的存檔刪掉了" if who == 0 else "隊友自己手機裡的存檔沒有動", JSON.stringify(Save.read()) == JSON.stringify(own))
	await hold(1.0)
	g.ui.picked.emit(0)
	await sec(func(): return at_scene("menu.tscn") and Net.now == null, 20, "回到主頁")

func nap(k: int) -> void:   # 就地休息：0 小睡、1 深睡
	g.rest()
	await process_frame
	g.ui.picked.emit(k)
	await sec(func(): return g.me.needs.asleep() and g.night, 60 if plan == "look" else 10, "躺下、闔上眼、睡著")

func enter() -> void:
	await sec(func(): return at_scene("game.tscn"), 60, "進遊戲")
	g = current_scene
	await sec(func(): return not g.busy, 60, "旅館搭好")

func quit_room(k: int) -> void:   # k：房主等名單剩一個人才走
	if who == 0 and k > 0: await sec(func(): return net.roster.size() == 1, 20, "隊友離開")
	g.to_menu()
	await sec(func(): return at_scene("menu.tscn") and not is_instance_valid(net), 20, "回到主頁，連線收好")
	await hold(0.5)

func face_file() -> PackedByteArray:   # 做一張假照片當頭像：從頭走一遍「選圖片 → 縮小」。連線之前就要有，所以在 run() 裡先叫過一次
	if not Avatar.mine().is_empty(): return Avatar.mine()
	var img := Image.create_empty(640, 480, false, Image.FORMAT_RGB8)
	img.fill(Color.from_hsv(who * 0.3, 0.7, 0.8))
	img.fill_rect(Rect2i(220, 140, 200, 200), Color.WHITE)
	Avatar.put(Avatar.shrink(img.save_jpg_to_buffer(0.9)))
	return Avatar.mine()

# ---------------- 房主不見、房主離開 ----------------
func lost() -> void:
	await meet("start")
	if who == 0:
		put("kill", str(OS.get_process_id()))   # coop.sh 直接把房主的程序殺掉
		await hold(60.0)
	await sec(func(): return g.ui.popup != null and has_text(g.ui, "房主離線了"), 30, "房主突然不見：十幾秒後出現「房主離線了」")
	g.ui.picked.emit(1)
	await sec(func(): return at_scene("menu.tscn") and Net.now == null, 20, "回得了主頁，沒有卡住")
	ok("主頁看得到、可以再開房間", current_scene.home.visible)

func bye() -> void:
	await meet("start")
	if who == 0:
		await hold(1.0)
		g.to_menu()
		return
	await sec(func(): return g.ui.popup != null and has_text(g.ui, "房主離線了"), 10, "房主離開：馬上出現「房主離線了」")
	g.ui.picked.emit(0)
	await sec(func(): return at_scene("menu.tscn") and Net.now == null, 20, "回到主頁")

# ---------------- 工具 ----------------
func put(k: String, v: String) -> void:
	var f := FileAccess.open(dir + "/tmp%d" % who, FileAccess.WRITE)
	f.store_string(v)
	f.close()
	DirAccess.rename_absolute(dir + "/tmp%d" % who, dir + "/" + k)

func meet(k: String, more := {}) -> Array:   # 等所有人都到這一步，再同時寫下自己看到的世界，回傳大家寫的
	put("%s.%d" % [k, who], "")
	await sec(func(): return range(n).all(func(i): return FileAccess.file_exists("%s/%s.%d" % [dir, k, i])), 240, "等齊：" + k, false)
	await hold(settle)
	var o := {"at": [g.me.at.x, g.me.at.y], "dead": g.me.vit.dead, "floor": g.lv.id, "doors": g.lv.doors.map(func(d): return [d.open, d.broken]), "spots": g.lv.spots.map(func(s): return s.done),
		"ground": g.lv.ground.map(func(q): return [q.gid, q.id, q.n]), "foes": g.lv.foes.map(func(f): return [snappedf(f.at.x, 0.01), snappedf(f.at.y, 0.01), f.hp, f.dead]), "now": g.battle.now}
	o.merge(more)
	put("%s.w%d" % [k, who], JSON.stringify(o))
	await sec(func(): return range(n).all(func(i): return FileAccess.file_exists("%s/%s.w%d" % [dir, k, i])), 20, "比對：" + k, false)
	return range(n).map(func(i): return JSON.parse_string(FileAccess.get_file_as_string("%s/%s.w%d" % [dir, k, i])))

func same(v: Array, what: String) -> void:   # 大家看到的世界要一樣；會動的位置差一點沒關係
	if who > 0: return
	for i in range(1, n):
		var bad := []
		for k: String in ["floor", "doors", "spots", "ground"]: if JSON.stringify(v[0][k]) != JSON.stringify(v[i][k]): bad.append("%s %s ≠ %s" % [k, v[0][k], v[i][k]] if k != "doors" else k)
		var far := 0.0
		for j in v[0].foes.size():
			var a: Array = v[0].foes[j]
			var b: Array = v[i].foes[j]
			if a[2] != b[2] or a[3] != b[3]: bad.append("第 %d 隻 %s ≠ %s" % [j, a, b])
			if not a[3]: far = maxf(far, Vector2(a[0], a[1]).distance_to(Vector2(b[0], b[1])))
		if absf(v[0].now - v[i].now) > 60.0: bad.append("時間差 %.0f 秒" % absf(v[0].now - v[i].now))
		ok("%s：%s看到的樓層、門、搜索點、地上的東西、%d 隻感染者都一樣（位置最多差 %.2f 格）%s" % [what, names[i], v[0].foes.size(), far, str(bad) if not bad.is_empty() else ""], bad.is_empty() and far < 1.0)

func mate(i: int) -> Mate:
	for m: Mate in g.team.mates.values(): if m.title == names[i]: return m
	return null
func ok(name: String, cond: bool) -> void:
	super(name + "　@%d 秒" % (Time.get_ticks_msec() / 1000), cond)
func at_of(o: Dictionary) -> Vector2: return Vector2(o.at[0], o.at[1])
func item(id: String) -> Dictionary:
	for it: Dictionary in g.loot.bag.items: if it.id == id: return it
	return {}
func total() -> int: return g.loot.bag.items.reduce(func(a, it): return a + it.n, 0)

func has_text(c: Node, t: String) -> bool:
	if (c is Label or c is Button) and c.text.contains(t) and c.is_visible_in_tree(): return true
	return c.get_children().any(func(x): return has_text(x, t))

func hold(s: float) -> void: await create_timer(s).timeout

func sec(cond: Callable, s: float, name: String, loud := true) -> void:   # 照真實時間等
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < s * 1000.0:
		if cond.call():
			if loud: ok(name, true)
			return
		await process_frame
	ok(name, false)
	await create_timer(99).timeout
