class_name Host
extends Crew
# 房主：照單人的程式結算，差別是感染者會挑最近的人，而且每一件改變世界的事都告訴隊友。
# 樓層的變動不用一件一件送：Level.changed 發出什麼就原樣轉給隊友（relay）。
const LONG := 25.0             # 開場最多等隊友載入幾秒
var given := {}                # 說好給誰躺的位子：代號 → [Lie, 什麼時候]
const LOST := 30.0             # 斷線超過幾秒：睡覺、全隊倒下時不再等他
var floors := {}               # 第幾次換樓層 → 那一層
var skip := ""                 # 這個人自己已經播過聲音了
var down_t := 0.0
var warned := {}

func begin(save: Dictionary) -> bool:
	super(save)
	if save.is_empty():
		g.use_floor(g.FLOORS[0], g.levels[g.FLOORS[0]].spawn)
		Build.apply(Build.now, me, g.loot)
	else: g.resume(save)
	kit()
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < LONG * 1000.0 and crowd().size() < mates.size():
		g.ui.black_text.text = "等隊友載入…（%d／%d）" % [crowd().size() + 1, mates.size() + 1]
		await g.get_tree().process_frame
	arrive("")
	return true

func crowd() -> Array: return mates.values().filter(func(m): return m.here)   # 已經進來的隊友：還在載入的什麼都先不送，進來那一刻再給他整層現在的樣子

func early(m: Array) -> bool: return m[0] == "here"

func arrive(text: String) -> void:   # 房主到了新的樓層：把整層現在的樣子送給每個人
	fn += 1
	floors[fn] = lv
	if not lv.changed.is_connected(relay): lv.changed.connect(relay.bind(lv))
	for m: Mate in fallen(): left_behind(m)
	usher(crowd(), text)

func usher(list: Array, text: String) -> void:
	var o := lv.pack(false)
	var gone: Array = mates.values().filter(func(m): return m.out).map(func(m): return m.id)
	for m: Mate in list:
		var p := lv.collide(me.at + SPOTS[m.seat % 4], Player.RADIUS)
		if not lv.reachable(me.at, p): p = me.at
		if m.ch.get("f", "") == lv.id and m.raw.is_empty(): p = lv.collide(Vector2(m.ch.x, m.ch.z), Player.RADIUS)   # 剛接回上次的角色：站回上次躺下的地方
		m.put(p)
		m.vit.grab = 0.0
		net.send(m.id, ["floor", fn, lv.id, p, text, o, now, gone])

func relay(m: Array, l: Level) -> void:
	if l != lv: return
	for x: Mate in crowd(): net.send(x.id, ["lv", fn] + m)

# ---------------- 感染者挑誰 ----------------
func up(p: Player) -> bool: return is_instance_valid(p) and not p.vit.dead and (p == me and not out or p is Mate and not p.away and not p.out)

func prey(f: Foe) -> Player:   # 最近的那個人；已經在追的，要近很多才換人（照 src/enemies.js 的 pickTgt）
	var cur := f.who if up(f.who) else null
	if cur and f.skill.get("hold", false): return cur
	var best: Player = null
	var bl := INF
	for p: Player in [me] + others():
		var l := p.at.distance_to(f.at)
		if up(p) and l < bl:
			bl = l
			best = p
	if best == null:   # 沒有活人了：找最近的那個倒下的
		best = me
		for p: Player in fallen(): if p.at.distance_to(f.at) < best.at.distance_to(f.at): best = p
		return best
	return cur if cur and f.state == "chase" and best != cur and bl >= cur.at.distance_to(f.at) * 0.6 - 0.5 else best

func tell_body(x: Array, m: Mate) -> void:
	if x[0] == "seized": x[1] = lv.foes.find(x[1])
	if x[0] in ["hurt", "seized"]: rouse(m, "你被痛醒了。")
	net.send(m.id, x)

func tell(p: Player, text: String, col := Ui.INK) -> void:
	if p == me: say(text, col)
	elif p is Mate: net.send(p.id, ["say", text, col])

func near_say(p: Vector2, r: float, text: String, col: Color) -> void:
	super(p, r, text, col)
	for m: Mate in crowd(): if m.at.distance_to(p) < r: tell(m, text, col)

# ---------------- 聲音 ----------------
func spread(m: Array, but := "") -> void: for x: Mate in crowd(): if x.id != but: net.hint(x.id, m)

func sound(k: String, vol: float, p: Vector2, r := 18.0, delay := 0.0, rate := 0.0) -> void:
	super(k, vol, p, r, delay, rate)
	if k != "zstep" and (not ff or k in BANG): spread(["snd", fn, k, vol, p, r, rate])   # 腳步聲隊友自己算；快轉時只轉撞門、破門聲和近處的呻吟
	if k in BANG: for m: Mate in crowd(): if m.at.distance_to(p) <= Needs.d.rest.bangWake: rouse(m, "撞門的聲音把你吵醒了。")

func groan(vol: float, p: Vector2) -> void:
	super(vol, p)
	if not ff or crowd().any(func(m): return m.at.distance_to(p) < 16.0): spread(["groan", fn, vol, p])

func thud(k: String, vol: float, p: Vector2, r := 18.0) -> void:
	super(k, vol, p, r)
	spread(["thud", fn, k, vol, p, r], skip)

# ---------------- 經驗：同一層還沒死亡的人平分 ----------------
func earn(key: String) -> void:
	var list: Array = mates.values().filter(func(m): return m.here and not m.out and net.links.has(m.id))
	var n := Stats.worth(key) / (list.size() + 1)
	me.stats.gain(n)
	for m: Mate in list: net.send(m.id, ["xp", n])

# ---------------- 送出、收到 ----------------
func post() -> void:
	if fn == 0: return
	var a := PackedInt32Array()
	for f in lv.foes: a.append_array(f.brief())
	var all := {net.me: Mate.brief(me)}
	for m: Mate in mates.values(): if not m.raw.is_empty(): all[m.id] = m.raw
	for m: Mate in crowd():
		var one := all.duplicate()
		one.erase(m.id)
		net.show(m.id, [fn, now, a, one, ff, lay])

func glimpse(from: String, v: Variant) -> void:
	if v is Array and v.size() == 2 and v[0] == fn and mates.has(from): mates[from].take(v[1])

func ask(m: Array) -> void: handle(net.me, m)   # 房主自己也走同一條路

func handle(from: String, m: Array) -> void:
	var who: Mate = mates.get(from)
	if m[0] == "here": return enter(who)
	var l: Level = floors.get(m[1])
	if l == null: return
	if m[0] == "put":   # 換樓層前丟下的：放在原本那一層
		if Items.has(m[2]): l.ground_add({"id": m[2], "n": m[3], "mag": m[4], "at": m[5], "st": m[6]})
		return
	if l != lv or m[1] != fn: return
	match m[0]:
		"fx":
			play(m)
			spread(m, from)
		"noise": noise(m[2], m[3])
		"hit":
			var f: Foe = lv.foes[m[2]] if m[2] < lv.foes.size() else null
			if f == null or f.dead: return
			f.who = who
			skip = from
			damage(f, m[3], m[4], m[5], m[6], m[7])
			skip = ""
		"lob": if Items.toss.has(m[2]): launch(m[2], m[3], m[4], who)
		"free":   # 他掙脫了
			var f := who.vit.grab_by
			who.vit.grab = 0.0
			who.vit.grab_by = null
			if is_instance_valid(f) and not f.dead: f.shoved()
		"door":
			var o := lv.doors[m[2]]
			if not o.locked and not o.broken and (m[3] or not ([me] + mates.values()).any(func(p): return p.at.distance_to(o.at) < 0.45)): turn(o, m[3])
			if o.open != m[3]: net.send(from, ["lv", fn, "door", o.i, o.open])   # 不行：把他那邊改回來
		"bash": hit_door(lv.doors[m[2]], m[3])
		"pane": hit_pane(lv.panes.values()[m[2]], m[3])
		"spot": if lv.mark_spot(m[2], from): earn("search")
		"gi": lv.ground_remove(m[2], from)
		"camp": camp_new(m[2])
		"feed": if m[2] < lv.camps.size(): camp_feed(lv.camps[m[2]])
		"earn": if m[2] in ["jam", "service"]: earn(m[2])
		"revive": revive(from, m[2])
		"slept":
			who.slept = not who.vit.dead
			who.nap = m[2]
			who.ch = Save.mate(m[3])
			announce(from, who.title)
		"woke": who.slept = false
		"lie": net.send(from, ["lie", fn, m[2], berth(who, m[2])])

func revive(from: String, to: String) -> void:   # 兩個人同時救同一個人：只算先完成的，只用掉一份
	var m: Mate = mates.get(to)
	var p: Player = me if to == net.me else m
	var done := p != null and p.vit.dead and not (m and m.out) and Time.get_ticks_msec() - int(warned.get(to, -99999)) > REV.dup * 1000.0
	if done:
		warned[to] = Time.get_ticks_msec()
		var by := net.name_of(from)
		if to == net.me: stand_up(by)
		else:
			m.vit.dead = false
			m.up_t = REV.dup
			net.send(to, ["up", by])
		earn("revive")
	if from == net.me: thanked(done, net.name_of(to))
	else: net.send(from, ["thanks", done, net.name_of(to)])

# ---------------- 有人進來 ----------------
func enter(m: Mate) -> void:   # 他的遊戲載入好了：把上次的角色還給他（沒有就用他新建的），再告訴他這一層現在的樣子
	if m.here: return
	m.here = true
	var l: Net.Link = net.links.get(m.id)
	m.ch = Save.mate(g.chars.get(l.dev)) if l and l.dev != "" else {}
	net.send(m.id, ["you", m.ch])
	if fn == 0: return   # 還沒開場：等 arrive 一起送
	usher([m], "")
	say("%s來了。" % m.title, Ui.OK)

# ---------------- 一起過夜（照 src/rest.js、main.js） ----------------
func berth(m: Mate, c: int) -> bool:   # 他要躺在那裡，行不行：兩個人搶同一個位子，先問的人拿到
	var l := Lie.make(lv, m.net_at, c, m.rig.hip().y)
	if laid(m).any(l.clash): return false
	given[m.id] = [l, Time.get_ticks_msec()]
	return true
func laid(but: Player = me) -> Array:   # 剛說好、還沒看到他躺下的也算
	var out := super(but)
	for id: String in given: if mates.has(id) and mates[id] != but and mates[id].bunk == null and Time.get_ticks_msec() - given[id][1] < 3000: out.append(given[id][0])
	return out

func up_on(p: Player) -> bool:   # 要不要等這個人躺下：倒下、觀戰、斷線太久的不算
	if p.vit.dead: return false
	if p == me: return not out
	var m := p as Mate
	return m.here and not m.out and net.links.has(m.id) and net.links[m.id].silence() < LOST
func down_on(p: Player) -> bool: return me.needs.asleep() if p == me else (p as Mate).slept

func resting() -> bool:
	var list: Array = ([me] + mates.values()).filter(up_on)
	lay = [list.filter(down_on).size(), list.size()]
	return list.size() > 0 and lay[0] == lay[1]

func doze() -> void:
	var was := ff
	ff = resting()
	if ff and not was: keep()

func keep() -> void:   # 全隊都睡著、開始快轉的那一刻：存在房主的手機
	for m: Mate in mates.values():
		var l: Net.Link = net.links.get(m.id)
		if l == null or l.dev == "": continue
		if m.vit.dead or m.out: g.chars.erase(l.dev)   # 東西已經掉在地上了：下次用新角色
		elif not m.ch.is_empty(): g.chars[l.dev] = m.ch
	if me.vit.dead: return
	var ok := Save.write(g.pack())
	g.ui.sleep.saved = "（已存檔）" if ok else "（存檔失敗，手機的空間可能滿了）"
	for m: Mate in crowd(): net.send(m.id, ["saved", ok])

func slept(on: bool) -> void: if on: announce(net.me, me.stats.name)
func announce(id: String, who: String) -> void:   # 告訴還醒著的人
	resting()
	var t := "%s睡著了（%d／%d）。大家都睡著，時間才會快轉。" % [who, lay[0], lay[1]]
	if id != net.me and not me.needs.asleep(): say(t)
	for m: Mate in crowd(): if m.id != id and not m.slept: net.send(m.id, ["say", t, Ui.INK])

func rouse(m: Mate, text: String) -> void:   # 房主這邊先算他醒了，馬上停止快轉，不等他回話：等那半秒，感染者已經走了半分鐘
	if not m.slept: return
	m.slept = false
	net.send(m.id, ["wake", text])

func wiped() -> void:
	Save.remove()
	super()

func part(m: Mate) -> void:
	for q in lobs: if q.by == m: q.by = me
	for f in lv.foes: if f.who == m: f.who = null

# ---------------- 每張畫面 ----------------
func tick(dt: float) -> void:
	for m: Mate in mates.values():
		var v := m.vit
		m.away = not m.here or not net.links.has(m.id) or net.links[m.id].silence() > 5.0
		if m.slept and m.nap and lv.foes.any(func(f): return f.stirs(m)): rouse(m, "有東西靠近，你驚醒了。")
		if v.grab > 0.0 and (m.away or v.dead or not is_instance_valid(v.grab_by) or v.grab_by.dead):
			v.grab = 0.0
			v.grab_by = null
	super(dt)
	var alive: bool = not me.vit.dead or mates.values().any(func(m): return not m.vit.dead and not m.out and net.links.has(m.id) and net.links[m.id].silence() < LOST)
	down_t = 0.0 if alive else down_t + dt
	if down_t < 2.5 or over: return   # 留一點時間讓感染者圍上來
	for m: Mate in crowd(): net.send(m.id, ["over"])
	wiped()

func link_text() -> String: return "房間 %s・房主" % net.code
