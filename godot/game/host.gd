class_name Host
extends Crew
# 房主：照單人的程式結算，差別是感染者會挑最近的人，而且每一件改變世界的事都告訴隊友。
# 樓層的變動不用一件一件送：Level.changed 發出什麼就原樣轉給隊友（relay）。
const LONG := 25.0             # 開場最多等隊友載入幾秒
var here := {}                 # 載入好了的隊友
var floors := {}               # 第幾次換樓層 → 那一層
var skip := ""                 # 這個人自己已經播過聲音了
var down_t := 0.0
var warned := {}

func begin() -> bool:
	super()
	g.use_floor(g.FLOORS[0], g.levels[g.FLOORS[0]].spawn)
	Build.apply(Build.now, me, g.loot)
	me.arms.bag.add(REV.item)
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < LONG * 1000.0 and not mates.keys().all(func(id): return here.has(id)):
		g.ui.black_text.text = "等隊友載入…（%d／%d）" % [here.size() + 1, mates.size() + 1]
		await g.get_tree().process_frame
	arrive("")
	return true

func early(m: Array) -> bool: return m[0] == "here"

func arrive(text: String) -> void:   # 房主到了新的樓層：把整層現在的樣子送給每個人
	fn += 1
	floors[fn] = lv
	if not lv.changed.is_connected(relay): lv.changed.connect(relay.bind(lv))
	var o := lv.pack(false)
	for m: Mate in fallen(): left_behind(m)
	var gone: Array = mates.values().filter(func(m): return m.out).map(func(m): return m.id)
	var k := 0
	for m: Mate in mates.values():
		var p := lv.collide(me.at + SPOTS[k % 4], Player.RADIUS)
		k += 1
		if not lv.reachable(me.at, p): p = me.at
		m.put(p)
		m.vit.grab = 0.0
		net.send(m.id, ["floor", fn, lv.id, p, text, o, now, gone])

func relay(m: Array, l: Level) -> void:
	if l != lv: return
	for id: String in mates: net.send(id, ["lv", fn] + m)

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
	if best == null: return me
	return cur if cur and f.state == "chase" and best != cur and bl >= cur.at.distance_to(f.at) * 0.6 - 0.5 else best

func tell_body(x: Array, m: Mate) -> void:
	if x[0] == "seized": x[1] = lv.foes.find(x[1])
	net.send(m.id, x)

func tell(p: Player, text: String, col := Ui.INK) -> void:
	if p == me: say(text, col)
	elif p is Mate: net.send(p.id, ["say", text, col])

func near_say(p: Vector2, r: float, text: String, col: Color) -> void:
	super(p, r, text, col)
	for m: Mate in mates.values(): if m.at.distance_to(p) < r: tell(m, text, col)

# ---------------- 聲音 ----------------
func spread(m: Array, but := "") -> void: for id: String in mates: if id != but: net.hint(id, m)

func sound(k: String, vol: float, p: Vector2, r := 18.0, delay := 0.0, rate := 0.0) -> void:
	super(k, vol, p, r, delay, rate)
	if k != "zstep": spread(["snd", fn, k, vol, p, r, rate])   # 腳步聲隊友自己算

func groan(vol: float, p: Vector2) -> void:
	super(vol, p)
	spread(["groan", fn, vol, p])

func thud(k: String, vol: float, p: Vector2, r := 18.0) -> void:
	super(k, vol, p, r)
	spread(["thud", fn, k, vol, p, r], skip)

# ---------------- 經驗：同一層還沒死亡的人平分 ----------------
func earn(key: String) -> void:
	var list: Array = mates.values().filter(func(m): return not m.out and net.links.has(m.id))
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
	for m: Mate in mates.values():
		var one := all.duplicate()
		one.erase(m.id)
		net.show(m.id, [fn, now, a, one])

func glimpse(from: String, v: Variant) -> void:
	if v is Array and v.size() == 2 and v[0] == fn and mates.has(from): mates[from].take(v[1])

func ask(m: Array) -> void: handle(net.me, m)   # 房主自己也走同一條路

func handle(from: String, m: Array) -> void:
	var who: Mate = mates.get(from)
	if m[0] == "here":
		here[from] = true
		return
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

func part(m: Mate) -> void:
	for f in lv.foes: if f.who == m: f.who = null

# ---------------- 每張畫面 ----------------
func tick(dt: float) -> void:
	for m: Mate in mates.values():
		var v := m.vit
		m.away = not net.links.has(m.id) or net.links[m.id].silence() > 5.0
		if v.grab > 0.0 and (m.away or v.dead or not is_instance_valid(v.grab_by) or v.grab_by.dead):
			v.grab = 0.0
			v.grab_by = null
	super(dt)
	var alive: bool = not me.vit.dead or mates.values().any(func(m): return not m.vit.dead and not m.out and net.links.has(m.id) and net.links[m.id].silence() < 30.0)
	down_t = 0.0 if alive else down_t + dt
	if down_t < 1.0 or over: return
	for id: String in mates: net.send(id, ["over"])
	wiped()

func link_text() -> String: return "房間 %s・房主" % net.code
