class_name Guest
extends Crew
# 隊友：自己的動作馬上有反應，要改變世界的都送給房主，等房主說了算。感染者照房主送來的走（Foe.obey、echo）。
var waiting := true            # 還沒收到第一層
var mine: Variant = null       # 房主還給我的角色；空的＝用新的，null＝還沒收到
var goal := 0.0                # 房主的時鐘：快轉時跟著跳
var claims := {}               # 搜完、撿完、要躺下，等房主說是不是我的 "spot3" → 拿到要做的事
var held := -1                 # 被哪一隻抱住
var cut := 0.0                 # 多久沒聽到房主
var cut_card := false
var exit_said := false
var boss: Mate:
	get: return mates.get(net.host_id)

func begin(save: Dictionary) -> bool:
	super(save)
	ask(["here"])
	while waiting or mine == null:
		if over: return false
		var l: Net.Link = net.links.get(net.host_id)
		if l == null or l.silence() > 40.0:   # 進遊戲的時候房主就不見了
			lost("")
			return false
		g.ui.black_text.text = "等房主…"
		await g.get_tree().process_frame
	if mine.is_empty(): Build.apply(Build.now, me, g.loot)
	else:
		g.wear(mine, mine.bag)
		me.stats.name = net.my_name   # 名字照這次取的
		say("你接回了上次的角色。", Ui.OK)
	kit()
	return true

func early(m: Array) -> bool: return waiting and m[0] == "floor" or m[0] in ["you", "over", "end"]

func ask(m: Array) -> void: if not over: net.send(net.host_id, m)
func spread(m: Array, _but := "") -> void: if not over: net.hint(net.host_id, m)
func post() -> void: if not waiting: net.show(net.host_id, [fn, Mate.brief(me, out)])

func glimpse(_from: String, v: Variant) -> void:
	if not v is Array or v.size() != 6 or v[0] != fn or waiting: return
	goal = v[1]
	ff = v[4]
	lay = v[5]
	if not ff and absf(now - goal) > 20.0:   # 時間以房主為準
		if me.needs.sleep.is_empty(): me.needs.now += goal - now   # 醒著的時候對時（剛從背景回來）：跳過的那一段不會餓、不會累
		now = goal
	var a: PackedInt32Array = v[2]
	for i in mini(lv.foes.size(), a.size() / 6): lv.foes[i].obey(a, i * 6, self)
	for id: String in v[3]: if mates.has(id): mates[id].take(v[3][id])

# ---------------- 我做的事：送給房主 ----------------
func noise(p: Vector2, r: float, _src: Foe = null) -> void: if not over: net.hint(net.host_id, ["noise", fn, p, r])
func near_say(_p: Vector2, _r: float, _text: String, _col: Color) -> void: pass   # 這些話房主會送過來

func damage(f: Foe, dm: int, v: Vector2, head := false, stag := 0.45, push := 0.0) -> void:
	if f.dead: return
	Sfx.at("headshot" if head else "flesh", 0.95 if head else 0.85, f.at, 18.0, 0.0, wait)
	ask(["hit", fn, lv.foes.find(f), dm, v, head, stag, push])
	f.hp -= dm   # 血只會變少，先扣不會錯
	if f.hp > 0: return
	f.die()
	if f.seen: say(f.say_name("倒下了。"), Color("c0b0a0"))

func hit_door(o: Dictionary, dm: float) -> void: if not o.open: ask(["bash", fn, o.i, dm])
func hit_pane(p: Dictionary, dm: float) -> void: if not p.broken: ask(["pane", fn, p.i, dm])
func turn(o: Dictionary, open: bool) -> void:
	super(o, open)   # 先開，房主說不行再改回來
	ask(["door", fn, o.i, open])
func launch(id: String, from: Vector2, to: Vector2, _by: Player) -> void: ask(["lob", fn, id, from, to])
func scald(_z: Blaze) -> void: pass   # 燒到誰由房主算
func singe(_dt: float) -> void: pass
func place(_l: Level, q: Dictionary) -> void: ask(["put", fn, q.id, q.n, q.mag, q.at, q.st])
func claim(_l: Level, k: String, i: int, done: Callable) -> void:
	claims[k + str(i)] = done
	ask([k, fn, i])
func camp_new(p: Vector2) -> void: ask(["camp", fn, p])
func camp_feed(c: Dictionary) -> void:
	ask(["feed", fn, lv.camps.find_custom(func(o): return is_same(o, c))])
	super(c)
func earn(key: String) -> void: if key in ["jam", "service"]: ask(["earn", fn, key])   # 打倒、搜索、急救房主自己會算

# ---------------- 房主送來的 ----------------
func handle(_from: String, m: Array) -> void:
	match m[0]:
		"floor": arrive(m)
		"lv": if m[1] == fn: change(m.slice(2))
		"fx": if m[1] == fn: play(m)
		"snd": if m[1] == fn:
			sound(m[2], m[3], m[4], m[5], 0.0, m[6])
			if m[2] in BANG: for f: Foe in lv.foes: if not f.dead and f.at.distance_to(m[4]) < 1.3: f.bash_t = Foe.d.bash.cd   # 站在門前的那隻撞的：接著擺撞門的動作
			if m[2] == "gnaw": for f: Foe in lv.foes: if f.at.distance_to(m[4]) < 0.4: f.gnaw_a = 0.0   # 聽到啃的聲音，那一隻往後扯一下
		"groan": if m[1] == fn: groan(m[2], m[3])
		"thud": if m[1] == fn: thud(m[2], m[3], m[4], m[5])
		"say": say(m[1], m[2])
		"you": mine = Save.mate(m[1])
		"wake": me.needs.rise(true, m[1])
		"lie":
			var done: Callable = claims.get("lie" + str(m[2]), Callable())
			claims.erase("lie" + str(m[2]))
			if m[1] == fn and done.is_valid(): done.call({}) if m[3] else say("慢了一步，那個位子有人了。", Ui.WARN)
		"saved": g.ui.sleep.saved = "（房主的手機存好檔了）" if m[1] else "（房主的手機存檔失敗了）"
		"xp": me.stats.gain(m[1])
		"hurt": me.vit.hurt(m[1], m[2])
		"bleed": me.vit.start_bleed()
		"infect": me.vit.add_infect(m[1])
		"seized": if m[1] >= 0 and m[1] < lv.foes.size() and not me.vit.dead: me.vit.seized(lv.foes[m[1]])
		"loose":
			if me.vit.grab > 0.0: me.vit.let_go()
			held = -1
		"up": stand_up(m[1])
		"thanks": thanked(m[1], m[2])
		"over": wiped()
		"end":
			over = true
			g.leave()

func change(m: Array) -> void:   # 樓層變了
	if m[0] == "door" and lv.doors[m[1]].open != m[2]: Sfx.at("door_open" if m[2] else "door_close", 0.9, lv.doors[m[1]].at)
	var k: String = {"spot": "spot", "gone": "gi"}.get(m[0], "")
	if k == "": return lv.apply(m)
	var done: Callable = claims.get(k + str(m[1]), Callable())
	claims.erase(k + str(m[1]))
	var q := lv.ground_find(m[1]) if k == "gi" else {}
	lv.apply(m)
	if m[2] == net.me:
		if done.is_valid(): done.call(q)
	elif done.is_valid(): say("隊友先搜走了。" if k == "spot" else "東西已經被拿走了。", Ui.WARN)

func arrive(m: Array) -> void:
	prowl = not waiting and me.vit.dead and lv.foes.any(func(f): return not f.dead and f.at.distance_to(me.at) < 10.0)
	claims.clear()
	held = -1
	if me.vit.grab > 0.0: me.vit.let_go()
	if me.vit.doing.get("id", "") == "revive": me.vit.doing = {}
	me.needs.rise(false, "隊伍要移動了，你被叫了起來。")
	me.bunk = null
	me.lying = 0.0
	ff = false
	now = m[6]
	goal = now
	if waiting:
		g.levels[m[2]].unpack(m[5])
		g.use_floor(m[2], m[3])
		waiting = false
	else: g.change_floor(m[2], m[3], m[4], m[5])
	fn = m[1]
	exit_said = false
	for f: Foe in g.levels[m[2]].foes: f.puppet = true
	for x: Mate in mates.values():
		if x.id in m[7] and not x.out: left_behind(x)
		x.put(m[3])
	if net.me in m[7]: pass_away()

# ---------------- 每張畫面 ----------------
func resting() -> bool: return ff and now < goal and (me.needs.asleep() or me.vit.dead)   # 快轉到房主的時鐘為止
func slept(on: bool) -> void: ask(["slept", fn, me.needs.sleep.kind == "nap", g.body(true)] if on else ["woke", fn])

func pulse(dt: float) -> void:
	Sfx.mute = ff   # 快轉時只聽得到撞門、破門聲
	super(dt)
	Sfx.mute = false
	if over: return
	var l: Net.Link = net.links.get(net.host_id)
	cut = l.silence() if l and not waiting else 0.0
	if cut_card and cut < 2.0: g.ui.picked.emit(-1)   # 接回來了
	if cut < 15.0 or cut_card or over or g.busy: return
	cut_card = true
	var i: int = await g.ui.ask("房主離線了", "已經 15 秒沒有收到房主的消息。他可能只是切到別的 App；他回來以後會自動接上。", ["繼續等", "回到選單"], false)
	cut_card = false
	if i == 1: g.to_menu()
	elif i == 0: l.heard = Time.get_ticks_msec()   # 再等 15 秒才問

func tick(dt: float) -> void:
	super(dt)
	if me.vit.grab > 0.0: held = lv.foes.find(me.vit.grab_by)
	elif held >= 0:   # 剛掙脫（或太久沒力了鬆開）
		ask(["free", fn, held])
		held = -1

func link_text() -> String: return "房主離線" if over else "房間 %s・%s" % [net.code, how(net.host_id).replace("　", " ")]
