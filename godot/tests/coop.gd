extends "res://tests/walk.gd"
# 連線一起玩：每個玩家一個獨立的程序，從主頁開房、輸入房號加入，一路走到 1 樓西側門。由 tests/coop.sh 啟動。
# 走路、開門、打感染者的方法跟 walk.gd 一樣（推搖桿、按鈕）。各程序用資料夾裡的檔案互相等（meet），等齊了各自寫下自己看到的世界，再互相比對。
# 參數：--db= 資料庫、--dir= 共用資料夾、--who=0 房主／1～3 隊友、--n= 幾個人、--plan=full（各種規則）、bite（感染者咬隊友、抱住隊友）、gun（開槍、揮擊、開關門互相看得到）、fall（倒下時房主換樓層、全隊倒下）、away（隊友切到背景 30 秒）、hostaway（房主切到背景 20 秒）、walk（走完全程）、lost（房主突然不見）、bye（房主離開）、look（雲端截圖，要用 xvfb）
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

func open_room() -> void:
	find_btn(current_scene.home, "開房間").pressed.emit()
	await sec(func(): return Net.now and Net.now.ready_, 15, "開房間")
	net = Net.now
	ok("畫面上有大大的房號 %s" % net.code, has_text(current_scene.room, net.code))
	put("code", net.code)
	await sec(func(): return net.roster.size() == n, 40, "隊友都進來了：名單 %d 個人" % n)
	if plan == "look": await snap("room")
	var go: Button = current_scene.room.go
	ok("按鈕寫「%s」" % go.text, go.text == "開始（%d 人）" % n and not go.disabled)
	go.pressed.emit()

func join_room() -> void:
	await sec(func(): return FileAccess.file_exists(dir + "/code"), 40, "等房主的房號")
	for i in who * 6: await process_frame
	find_btn(current_scene.home, "加入房間").pressed.emit()
	var code := FileAccess.get_file_as_string(dir + "/code")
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
	await meet("end")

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
