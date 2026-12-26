extends SceneTree
# 自動打完全程：主選單 → 建立倖存者（名字、屬性、物品）→ 312 醒來 → 搜一個點 → 躺下睡 4 小時（睡著時存檔）→ 回主選單按「繼續」→ 站著被咬死 → 從上次躺下的地方繼續 → 喝水、吃東西 → 拿鐵撬 → 2 樓拿手槍和子彈 → 槍卡住、檢查、排除 → 1 樓保養手槍、裝雷射 → 西側門 → 結尾畫面 → 回主選單。
# 用真的遊戲場景：推搖桿走路、按互動鈕開門與上下樓、右搖桿拖開再放手開槍或揮擊，跟人玩的一樣；武器、子彈、藥品都是路上撿的，沒有另外給。只有「往哪走、打誰」是程式決定。
# 用法：godot --headless --fixed-fps 30 --path godot -s tests/walk.gd   （-- --seed=數字 換一組亂數）

const STEP := 0.1
var g: Node
var opened := 0
var kills := 0
var frame := 0
var wait := 0   # 等牠過來等了幾張畫面
var log: Array = []

func _initialize() -> void: run()

func run() -> void:
	seed(3)
	for a in OS.get_cmdline_user_args(): if a.begins_with("--seed="): seed(int(a.substr(7)))
	steady()
	Save.remove()
	Build.path = "user://build_walk.json"
	change_scene_to_file("res://game/menu.tscn")
	await until(func(): return at_scene("menu.tscn") and find_btn(root, "進入遊戲") != null, 300, "主選單")
	await create()
	await until(func(): return at_scene("game.tscn") and not current_scene.busy, 600, "按「開始」，遊戲載入")
	g = current_scene
	ok("帶著配好的角色進遊戲：露涅希亞，體質 5、力量 3，生命 250，鐵撬拿在手上", g.me.stats.name == "露涅希亞" and g.me.vit.hp == 250 and g.me.stats.pt("str") == 3 and g.loot.bag.melee == "crowbar" and g.loot.bag.count("med") == 3)
	ok("從 3 樓 312 醒來", g.lv.id == "hotel_3f" and g.me.at.distance_to(g.lv.spawn) < 0.3)
	await search_and_sleep()
	await die_once()
	await grab("312 迷你吧", "water")
	await work("喝水：口渴補回來", func(): g.chore.use("water"), func(): return g.loot.bag.count("bottle") == 1, "thirst")
	await grab("310 迷你吧", "nuts")
	await work("吃堅果：飢餓補回來", func(): g.chore.use("nuts"), func(): return g.loot.bag.count("nuts") == 0, "hunger")
	await go(stair("hotel_2f"))
	await use("往下：2 樓")
	await until(func(): return not g.busy and g.lv.id == "hotel_2f", 300, "走到 2 樓")
	await grab("握著槍的男人", "pistol")
	await grab("204 衣櫃", "ammo9")
	await jam_once()
	await rummage_near(4)
	await go(stair("hotel_1f"))
	await use("往下：1 樓")
	await until(func(): return not g.busy and g.lv.id == "hotel_1f", 300, "走到 1 樓")
	await grab("被撬開的長箱", "gunkit")
	var c: Array = g.loot.bag.state("pistol")
	c[0] = minf(c[0], c[1] - 5.0)   # 撿到的槍大約 3% 剛好在最好的狀態，遊戲會說不用保養：先磨損一點
	var top: float = c[1]
	await work("保養手槍：狀態回到最大", func(): g.chore.service("pistol"), func(): return c[0] == c[1] and c[1] < top)
	await grab("監控台", "laser")
	await work("手槍裝上雷射", func(): g.chore.mod("pistol", "side", "laser"), func(): return g.loot.bag.mods.get("pistol", {}).get("side", "") == "laser")
	await level_up()
	await go(g.lv.exit_at)
	await until(func(): return g.ui.popup != null, 300, "走出西側門，出現結尾畫面")
	g.ui.picked.emit(0)
	await until(func(): return current_scene != null and current_scene.scene_file_path.ends_with("menu.tscn"), 300, "結尾畫面回到主選單")
	print("走完全程 全部通過（開了 %d 扇門、打倒 %d 隻感染者）" % [opened, kills])
	quit()

func create() -> void:   # 名字、屬性、物品三頁都按過，再按「開始」
	find_btn(root, "進入遊戲").pressed.emit()
	current_scene.home.find_child("倖存者", true, false).pressed.emit()
	var c: CreateUi = current_scene.create
	ok("主頁點「倖存者」，沒有存檔就直接建立倖存者", c.visible)
	c.b.name = "露涅希亞"
	for t: String in ["屬性", "物品"]:
		find_btn(c, t).pressed.emit()
		await process_frame
		for a: Array in [["con", 5], ["str", 3]] if t == "屬性" else [["crowbar", 1], ["med", 3], ["bandage", 2]]:
			for i: int in a[1]: (Build.bump if t == "屬性" else Build.bump_item).call(c.b, a[0], 1)
		c.update()
	ok("點數剛好用完：屬性 0、物品 0", Build.left(c.b) == 0 and Build.item_left(c.b) == 0)
	find_btn(c, "開始").pressed.emit()

func rummage_near(n: int) -> void:   # 順路搜最近的 n 個地方
	var got := 0
	for i in n:
		var left: Array = g.lv.spots.filter(func(o): return not o.done and not path(g.lv, g.me.at, near(g.lv, o.from)).is_empty())
		if left.is_empty(): break
		left.sort_custom(func(a, b): return g.me.at.distance_squared_to(a.from) < g.me.at.distance_squared_to(b.from))
		await rummage(left[0])
		got += int(left[0].done)
	ok("%s：順路多搜 %d 個地方" % [g.lv.d.name, got], got > 0)

func level_up() -> void:   # 沿路打倒的、搜過的加起來夠升 1 級：在角色頁加一點
	var s: Stats = g.me.stats
	await rummage_near(8)
	ok("全程靠打倒感染者、搜索、保養、排除卡彈，累積經驗 %d，升到等級 %d" % [s.xp, s.level()], s.level() >= 1 and s.points() >= 1)
	g.ui.role.pressed.emit()
	var was: int = g.me.vit.hp_max
	var row: Array = g.char_ui.rows.get_children().filter(func(x): return x is HBoxContainer)
	(row[1].get_child(-1) as Button).pressed.emit()   # 第二列＝敏捷
	ok("角色頁按「＋」：敏捷 0 → 1，點數少 1", s.pt("agi") == 1 and s.spent == 1 and was == g.me.vit.hp_max)
	g.char_ui.close()

func spot(bone: String) -> Vector3: return g.me.rig.model.global_transform * g.me.rig.at(bone)   # 這個關節現在在世界的哪裡

func search_and_sleep() -> void:   # 搜第一個有東西、走得到的點，丟一樣在地上，找床躺下；讀回來要跟躺下時一模一樣
	var s: Dictionary
	for o in g.lv.spots: if s.is_empty() and not o.ob.get("rewards", []).is_empty() and not path(g.lv, g.me.at, near(g.lv, o.from)).is_empty(): s = o
	await go(near(g.lv, s.from))
	await use("搜索：" + s.name)
	await until(func(): return g.ui.popup != null and s.done and not g.loot.bag.items.is_empty(), 120, "搜索「%s」，東西進背包" % s.name)
	g.ui.picked.emit(-1)
	g.loot.put("water", 2)
	var b: Dictionary
	for o in g.lv.beds: if b.is_empty() and o.bed and not path(g.lv, g.me.at, near(g.lv, mid(o.rect))).is_empty(): b = o
	await go(near(g.lv, mid(b.rect)))
	g.me.needs.tired = 60.0   # 先弄累一點，才看得出睡覺有恢復
	g.chars = {"d0000000test": {"stats": {"name": "阿倫"}, "x": 1.5}}   # 上次一起玩的隊友：自己一個人玩也要替他留著
	await use("休息：" + b.name)
	await process_frame
	g.ui.picked.emit(0)
	await until(func(): return g.night, 300, "在「%s」躺下，眼睛闔上，睡著" % b.name)
	var on := Vector2(b.rect[0], b.rect[1]) + Vector2.ONE * 0.05
	var body := [spot("Head"), spot("pelvis"), spot("foot_l"), spot("foot_r")]
	ok("人躺在床上：頭、腰、腳都在床面上，頭在床頭那一端", body.all(func(p: Vector3): return Rect2(on, Vector2(b.rect[2], b.rect[3]) - Vector2.ONE * 0.05 - on).has_point(Vector2(p.x, p.z)) and p.y > 0.24 and p.y < 0.5) and (Vector2(body[0].x, body[0].z) - Vector2(body[1].x, body[1].z)).normalized().dot(Lie.BACK[b.to]) > 0.95)
	var was := Save.read()
	ok("睡著的那一刻存檔", not was.is_empty())
	await until(func(): return not g.night, 1200, "睡醒，畫面回來")
	var h: float = (g.battle.now - was.now) / 3600.0
	ok("小睡 %.1f 小時：時鐘走到 %s，疲勞 60%% → %d%%" % [h, Needs.clock(g.battle.now), roundi(g.me.needs.tired)], h > 3.9 and h < 4.1 and absf(g.me.needs.tired - 25.0) < 1.0)
	await until(func(): return g.me.bunk == null and g.me.position.distance_to(Vector3(g.me.at.x, 0, g.me.at.y)) < 0.01 and spot("foot_l").y < 0.2, 150, "坐起來，站回床邊")
	change_scene_to_file("res://game/menu.tscn")
	await until(func(): return at_scene("menu.tscn") and current_scene.home.visible, 300, "回到主頁")
	current_scene.home.find_child("倖存者", true, false).pressed.emit()
	ok("存檔頁寫著和幾個隊友：" + Save.summary(was), Save.summary(was).contains("和 1 個隊友"))
	ok("有存檔時先問要不要接著玩", find_btn(current_scene.saves, "繼續") != null and find_btn(current_scene.saves, "新的倖存者") != null)
	find_btn(root, "繼續").pressed.emit()
	await until(func(): return at_scene("game.tscn") and not current_scene.busy, 600, "按「繼續」讀檔")
	g = current_scene
	var now: Dictionary = g.pack()
	var bad := []
	for k: String in ["f", "bag", "fl", "team"]: if norm(now[k]) != norm(was[k]): bad.append(k)
	for k: String in ["fat", "thi", "hun"]: if absf(now.me.needs[k] - was.me.needs[k]) > 0.1: bad.append(k)   # 讀完已經過了幾張畫面
	if absf(now.now - was.now) > 60.0: bad.append("時間")
	ok("讀回來：樓層、背包、搜過的點、門、地上的東西、時間、疲勞、飢渴、隊友留下的角色都一樣 %s" % str(bad if not bad.is_empty() else ""), bad.is_empty() and g.me.at.distance_to(Vector2(was.me.x, was.me.z)) < 0.05)

func die_once() -> void:   # 走到感染者面前站著不動：會被咬死，出現死亡畫面，按「繼續」回到躺下的地方
	var was: Dictionary = Save.read()
	var f: Foe
	for x: Foe in g.lv.foes: if f == null or x.at.distance_to(g.me.at) < f.at.distance_to(g.me.at): f = x
	var w := path(g.lv, g.me.at, f.at + Vector2(0.6, 0))
	await go(near(g.lv, f.at) if w.is_empty() else w[-1], false)
	await until(func(): return g.me.vit.dead, 1800, "站著不還手，被感染者咬死")
	await until(func(): return g.ui.popup != null, 300, "出現死亡畫面")
	var old := g.get_instance_id()
	g.ui.picked.emit(0)
	await until(func(): return current_scene != null and current_scene.get_instance_id() != old and at_scene("game.tscn") and not current_scene.busy, 900, "按「從上次躺下的地方繼續」，重新載入")
	g = current_scene
	ok("死後回到躺下的地方：位置、生命、背包、感染者都和存檔一樣", not g.me.vit.dead and g.me.at.distance_to(Vector2(was.me.x, was.me.z)) < 0.05 and norm(g.pack().me.vit) == norm(was.me.vit) and norm(g.loot.bag.pack()) == norm(was.bag) and g.lv.foes.all(func(x): return not x.dead) and Mats.door != null)

func work(name: String, begin: Callable, done: Callable, gauge := "") -> void:   # 停下來做一件要幾秒的事；中途有東西來就先打，打完再做
	var n: Needs = g.me.needs
	var was: float = n.get(gauge) if gauge != "" else 0.0
	for i in 3000:
		if done.call(): return ok(name + ("（%d → %d）" % [was, n.get(gauge)] if gauge != "" else ""), gauge == "" or n.get(gauge) > was)
		if not await fight() and not g.me.busy(): begin.call()
		await process_frame
	ok(name, false)

func jam_once() -> void:   # 讓下一發一定供彈不良，照人的方式按兩次鈕：檢查、排除
	var a: Arms = g.me.arms
	a.roll = func(_g, _c, _h): return "feed"
	await until(func(): return a.swap <= 0.0 and a.fix.is_empty() and a.rel <= 0.0 and not g.me.busy(), 300, "手上空下來")
	if g.loot.bag.hand != "gun": a.swap_hand()
	await until(func(): return a.swap <= 0.0, 100, "拿著手槍")
	a.bag.mags.pistol = maxi(2, a.mag())
	a.fire()
	await until(func(): return not a.jammed().is_empty(), 30, "開一槍，槍卡住了")
	a.roll = Jam.roll
	for k: String in ["檢查", "排除"]:
		await until(func(): return g.b_rel.text == k and not g.b_rel.dim and a.fix.is_empty(), 200, "右邊的鈕變成「%s」" % k)
		g.tap("rel")
	await until(func(): return a.jammed().is_empty() and g.b_rel.text == "裝填", 300, "排除完，鈕變回「裝填」")

func grab(spot: String, id: String) -> void:   # 走過去搜，拿到以後裝備起來
	var s: Dictionary
	for o in g.lv.spots: if o.name == spot: s = o
	var to := near(g.lv, s.from)
	for i in 3000:   # 搜到一半有東西撲過來：先打，打完再搜
		if g.loot.bag.count(id) > 0: break
		if g.me.at.distance_to(to) > 0.3: await go(to)
		elif not await fight() and g.loot.job.is_empty(): for a: Dictionary in g.acts: if a.label == "搜索：" + s.name: g.do(a)
		await process_frame
	ok("搜索「%s」，拿到%s" % [spot, Items.title(id)], g.loot.bag.count(id) > 0)
	g.ui.picked.emit(-1)
	if Items.gun(id) or Items.melee.has(id): g.loot.equip(id)

func rummage(s: Dictionary) -> void:   # 走過去把一個地方搜完；路上有東西來就先打
	var to := near(g.lv, s.from)
	for i in 3000:
		if s.done: break
		if g.me.at.distance_to(to) > 0.3: await go(to)
		elif not await fight() and g.loot.job.is_empty(): for a: Dictionary in g.acts: if a.label == "搜索：" + s.name: g.do(a)
		await process_frame
	g.ui.picked.emit(-1)

func stick(v: Vector2, k := 1.0) -> Vector2: return Vector2(v.x - v.y, v.x + v.y).normalized() * Pad.R * k   # 世界方向換回搖桿方向（Pad.to_world 的反函數）

# 看到追過來的就停下來打：有子彈就瞄準開槍，貼近或沒子彈就近戰，被抱住就左右甩。回傳這張畫面是不是在打
func fight() -> bool:
	frame += 1
	var me: Player = g.me
	var a := me.arms
	var stuck: bool = g.loot.bag.jam.has(g.loot.bag.firearm)
	kills = 0
	for l: Level in g.levels.values(): for f in l.foes: if f.dead: kills += 1
	if g.ui.popup: g.ui.picked.emit(-1)   # 第一次看到感染者的說明卡
	if me.vit.dead:
		ok("%s 被打死了：%s" % [g.lv.d.name, log], false)
		await create_timer(99).timeout
	if me.vit.grab > 0.0:
		g.pad.r = {}
		g.pad.l = {"id": 9, "o": Vector2.ZERO, "d": Vector2(Pad.R if frame / 6 % 2 == 0 else -Pad.R, 0)}
		return true
	var foe: Foe
	wait = maxi(0, wait - 1)
	for f: Foe in g.lv.foes: if not f.dead and f.seen and f.clear and (wait < 300 or f.at.distance_to(me.at) < f.t.melee.reach) and (f.state == "chase" or a.mag() > 0) and f.at.distance_to(me.at) < (5.0 if a.mag() > 0 else 2.2) and (foe == null or f.at.distance_to(me.at) < foe.at.distance_to(me.at)): foe = f
	if foe == null:
		g.pad.r = {}
		if me.vit.busy(): return true
		for id: String in ["bandage"] if me.vit.bleeding else ["med", "bandage"] if me.vit.hp < me.vit.hp_max * 0.6 else []:
			if g.loot.bag.count(id) > 0:
				g.chore.use(id)
				return true
		if stuck:
			if g.loot.bag.hand != "gun" and a.swap <= 0.0: g.tap("swap")
			elif a.swap <= 0.0: g.tap("rel")
			return true
		if a.mag() < 6 and not a.w().is_empty() and g.loot.bag.count(a.w().ammo) > 0 and a.rel <= 0.0: a.reload()
		return a.rel > 0.0
	g.pad.l = {}
	wait = 600 if wait >= 298 else wait + 2   # 10 秒都過不來（隔著東西）：不等了，繼續走；走到牠咬得到的地方還是要打
	var d := foe.at.distance_to(me.at)
	var gun: bool = g.loot.bag.firearm != "" and a.mag() > 0 and not stuck   # 槍卡住時換近戰先打，打完再排除
	if (g.loot.bag.hand == "gun") != gun and g.loot.bag.firearm != "" and a.swap <= 0.0: g.tap("swap")
	g.pad.r = {"id": 8, "o": Vector2(600, 200), "d": stick(foe.at - me.at)}
	if gun and a.tgt == foe and (a.t >= a.full(a.w()) or d < 1.0) or not gun and d - Foe.RADIUS < a.m().reach:
		g.pad.r = {}
		g.shoot_or_not(me.at.direction_to(foe.at), true)
		wait = 0
		if log.is_empty() or log[-1] != foe.hp: log.append(foe.hp)
	return true

func steady() -> void:   # 同一組亂數每次跑出來都一樣：不讓「這台機器現在多快」影響遊戲
	Needs.d.rest.budget = 1e9   # 睡覺快轉每張畫面固定算完，不看花了幾毫秒
	process_frame.connect(func(): for p in Sfx.pool: p.stop())   # 挑音高會用掉亂數，而有沒有空的播放器要看上一個聲音真的播完了沒：每張畫面都清空

func norm(v: Variant) -> String: return JSON.stringify(JSON.parse_string(JSON.stringify(v)))
func at_scene(f: String) -> bool: return current_scene != null and current_scene.scene_file_path.ends_with(f)
func mid(r: Array) -> Vector2: return Vector2(r[0] + r[2], r[1] + r[3]) / 2

func near(lv: Level, p: Vector2) -> Vector2:   # 離那個東西最近、站得下、看得到它的地方
	var best := Vector2.INF
	for x in range(-20, 21): for y in range(-20, 21):
		var q := ((p + Vector2(x, y) * STEP) / STEP).round() * STEP
		if q.distance_to(p) < best.distance_to(p) and lv.roomy(q, 0.26) and lv.reachable(q, p): best = q
	return best

func find_btn(n: Node, t: String) -> Button:
	if n is Button and n.text == t: return n
	for c in n.get_children():
		var b := find_btn(c, t)
		if b: return b
	return null

func ok(name: String, cond: bool) -> void:
	print("通過 " if cond else "失敗 ", name)
	if not cond: quit(1)

func until(cond: Callable, frames: int, name: String) -> void:
	for i in frames:
		if cond.call(): return ok(name, true)
		await process_frame
	ok(name, false)
	await create_timer(99).timeout

func stair(to: String) -> Vector2:   # 目標箭頭指的那一座
	for s in g.lv.stairs: if s.to == to: return s.at
	return Vector2.INF

func path(lv: Level, from: Vector2, to: Vector2) -> Array[Vector2]:   # 沒上鎖的門當成開著找路
	var was := []
	for o in lv.doors:
		was.append(o.open)
		if not o.locked: o.open = true
	var a := Vector2i((from / STEP).round())
	var prev := {a: a}
	var q: Array[Vector2i] = [a]
	var end := a
	var i := 0
	while i < q.size():
		var c := q[i]
		i += 1
		if (Vector2(c) * STEP).distance_to(to) < 0.15:
			end = c
			break
		for v: Vector2i in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			if prev.has(c + v) or not lv.roomy(Vector2(c + v) * STEP, 0.24): continue
			prev[c + v] = c
			q.append(c + v)
	for k in was.size(): lv.doors[k].open = was[k]
	var out: Array[Vector2] = []
	while end != a:
		out.push_front(Vector2(end) * STEP)
		end = prev[end]
	return out

func go(to: Vector2, war := true) -> void:
	var w := path(g.lv, g.me.at, to)
	if w.is_empty() and g.me.at.distance_to(to) < 0.25: return   # 已經站在那裡了
	if w.is_empty(): ok("%s 找得到路" % g.lv.d.name, false)
	var i := 0
	var stuck := 0
	while i < w.size() and not g.busy:
		if war and await fight():
			await process_frame
			continue
		if not war and (g.me.vit.busy() or g.me.vit.dead): break
		while i < w.size() - 1 and g.me.at.distance_to(w[i]) < 0.18: i += 1
		if i == w.size() - 1 and g.me.at.distance_to(w[i]) < 0.12: break
		for a: Dictionary in g.acts:   # 路上有關著的門就開
			if a.k == "door" and not a.ref.open and not a.ref.locked and w.slice(i, i + 12).any(func(p): return p.distance_to(a.ref.at) < 0.3):
				g.do(a)
				opened += 1
				break
		var v: Vector2 = w[i] - g.me.at
		g.pad.l = {"id": 9, "o": Vector2.ZERO, "d": stick(v, 0.85)}
		var was: Vector2 = g.me.at
		await process_frame
		if not is_instance_valid(g): return
		stuck = stuck + 1 if g.me.at.distance_to(was) < 0.002 else 0
		if stuck > 90:
			ok("%s 卡在 (%.2f, %.2f)" % [g.lv.d.name, g.me.at.x, g.me.at.y], false)
			await create_timer(99).timeout
	g.pad.l = {}

func use(label: String) -> void:
	for i in 10: await process_frame
	for a: Dictionary in g.acts: if a.label == label: return g.do(a)
	ok("站在樓梯口，互動清單有「%s」（實際：%s）" % [label, g.acts.map(func(a): return a.label)], false)
