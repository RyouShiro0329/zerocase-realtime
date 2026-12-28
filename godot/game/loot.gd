class_name Loot
extends RefCounted
# 搜索、撿、丟、互換、裝備（規則照 src/main.js）。要花時間的事一次只做一件（job），人一動就停。
# 搜到、撿到要先問 Battle.claim：連線時房主說了算，同一樣東西只有先完成的人拿得到。
signal said(text: String, col: Color)
signal card(title: String, text: String)
const SEARCH := 1.6
const PICK := 0.5
const REACH := 1.0
var bag := Bag.new()
var me: Player
var lv: Level
var b := Battle.new()    # game.gd 會換成這一局的
var voice: AudioStreamPlayer   # 翻找的聲音：找完或停下來就收掉
var tape: AudioStream
var job := {}            # {k: "spot"/"gi", ref, t, dur}

func tick(dt: float, moving: bool) -> void:
	if job.is_empty(): return quiet()
	var gone: bool = job.lv != lv or (job.ref.done if job.k == "spot" else lv.ground_find(job.ref.gid).is_empty())
	if gone or moving:
		var same: bool = job.lv == lv
		var spot: bool = job.k == "spot"
		job = {}
		if not gone: said.emit("你一動，就停下了翻找。", Ui.WARN)
		elif same: said.emit("隊友先搜走了。" if spot else "東西已經被拿走了。", Ui.WARN)
		return
	job.t += dt
	if job.t < job.dur: return
	var j := job
	job = {}
	quiet()
	if j.k == "spot": b.claim(lv, "spot", j.ref.i, func(_g: Dictionary) -> void:
		card.emit(j.ref.name, grant(j.ref))
		me.stats.earn("search"))
	else: b.claim(lv, "gi", j.ref.gid, take_ground)

func progress() -> float: return -1.0 if job.is_empty() else clampf(job.t / job.dur, 0.0, 1.0)

func rustle(k: String, vol: float) -> void:
	voice = Sfx.fit(k, vol, job.dur)
	tape = voice.stream if voice else null

func quiet() -> void:
	Sfx.hush(voice, tape)
	tape = null

# ---------------- 搜索 ----------------
static func spot_near(s: Dictionary, p: Vector2) -> Vector2:   # 離人最近的地方：長櫃檯從哪一段都搜得到
	var q: Array = s.ob.get("rect", [])
	return Vector2(clampf(p.x, q[0], q[2]), clampf(p.y, q[1], q[3])) if q.size() == 4 else s.from

static func spot_dist(s: Dictionary, p: Vector2) -> float:
	var a := p.distance_to(s.from)
	return minf(a, p.distance_to(spot_near(s, p)) + 0.25) if s.ob.has("rect") else a

func search(s: Dictionary) -> void:
	if not job.is_empty() or s.done: return
	job = {"k": "spot", "ref": s, "lv": lv, "t": 0.0, "dur": SEARCH * me.stats.quick("int") * me.needs.work()}
	rustle(Items.search_sound(s.ob), 0.8)
	me.noisy.emit(2.0)

# 拿到東西，回傳卡片上的文字。放不下的放在腳邊；第一次拿到槍或近戰武器就直接裝備
func grant(s: Dictionary) -> String:
	var t: String = s.text
	if s.ob.get("noise", 0) > 0:
		Sfx.play("iron_hit")
		me.noisy.emit(float(s.ob.noise))
	var got: Array[Dictionary] = []
	for r: Dictionary in s.ob.get("rewards", []):
		if not Items.has(r.kind) or Items.gun(r.kind) and bag.count(r.kind) > 0: continue   # 一種槍只帶一把；近戰武器會壞，同一種照樣給
		got.append({"id": r.kind, "n": int(r.get("quantity", 1)), "mag": Bag.found_wear(r.kind) if Items.melee.has(r.kind) else int(r.get("mag", 0))})
	if got.is_empty(): return t if t != "" else "裡面沒有能用的東西。"
	t += "\n\n你找到：" + "、".join(got.map(func(r): return Items.found_name(r.id) + (" ×%d" % r.n if r.n > 1 else ""))) + "。"
	var lost := PackedStringArray()
	for r in got:
		var st := Bag.found_state(r.id) if Items.gun(r.id) else []
		var n := bag.add(r.id, r.n, r.mag)
		if Items.gun(r.id) and n > 0: bag.set_gun(r.id, r.mag, st)
		if n < r.n:
			lost.append(Items.amount(r.id, r.n - n))
			put(r.id, r.n - n, r.mag, st)
	for r in got: if (Items.gun(r.id) and bag.firearm == "") or (Items.melee.has(r.id) and bag.melee == "fists"): bag.equip(r.id)
	if not lost.is_empty(): t += "\n\n背包放不下，放在腳邊：" + "、".join(lost) + "。"
	Sfx.play("pickup", 0.8)
	return t.strip_edges()

# ---------------- 地上的東西 ----------------
func near() -> Array[Dictionary]:   # 身邊看得到的，近的在前
	var out: Array[Dictionary] = []
	for g in lv.ground: if g.at.distance_to(me.at) <= REACH and lv.reachable(me.at, g.at): out.append(g)
	out.sort_custom(func(a, b): return a.at.distance_to(me.at) < b.at.distance_to(me.at))
	return out

func put(id: String, n: int, mag := 0, st := [], at := Vector2.INF) -> void:   # 放到地上：腳邊隨機散開一點，不會掉進牆或家具裡
	var p := me.at if at == Vector2.INF else at   # mag：槍裡幾發；近戰武器是剩下的耐久（0＝全新）
	for i in 8:
		var q := p + Vector2.from_angle(randf() * TAU) * (0.15 + randf() * 0.3)
		if lv.roomy(q, 0.1) and lv.reachable(p, q):
			p = q
			break
	b.place(lv, {"id": id, "n": n, "mag": mag, "at": p.snapped(Vector2(0.01, 0.01)), "st": st})

func pick(g: Dictionary) -> bool:
	if not job.is_empty(): return false
	if Items.gun(g.id) and bag.count(g.id) > 0: return no("你已經有一把%s了。" % Items.title(g.id))
	if not bag.room_for(g.id): return no("背包放不下了。把東西拖到背包裡的某一樣上可以互換。")
	job = {"k": "gi", "ref": g, "lv": lv, "t": 0.0, "dur": PICK}
	rustle("rummage", 0.5)
	return true

func no(text: String) -> bool:
	said.emit(text, Ui.WARN)
	return false

func take_ground(g: Dictionary) -> void:
	var n := bag.add(g.id, g.n, g.mag)
	if Items.gun(g.id) and n > 0: bag.set_gun(g.id, g.mag, g.st if g.st.size() == 5 else Bag.found_state(g.id))
	if n < g.n: put(g.id, g.n - n, g.mag, g.st, g.at)
	if n == 0:
		no("背包放不下了。")
		return
	Sfx.play("pickup", 0.8)
	said.emit("你撿起%s。" % Items.amount(g.id, n) + ("背包放不下剩下的。" if n < g.n else ""), Ui.INK)

func drop(it: Dictionary, quiet := false) -> bool:
	var i := index(it)
	if i < 0: return false
	if bag.in_use(it): return no("裝備中的東西要先收起來才能丟。")
	bag.items.remove_at(i)
	if Items.gun(it.id):
		put(it.id, it.n, bag.mags.get(it.id, 0), bag.gun_state(it.id))
		bag.forget_gun(it.id)
	else: put(it.id, it.n, it.get("d", 0))
	if quiet: return true
	Sfx.play("rummage", 0.4)
	said.emit("你把%s放在地上。" % Items.amount(it.id, it.n), Ui.INK)
	return true

# 把地上的東西拖到背包裡的某一樣上：先算好換不換得成，換得成才丟、再撿。同一種東西就是合併
func swap(g: Dictionary, it: Dictionary) -> bool:
	if not job.is_empty(): return false
	if g.id == it.id and not Items.gun(g.id) and Items.dur(g.id) == 0: return pick(g)   # 會壞的武器一把一把算：同一種也是互換
	if bag.in_use(it): return no("裝備中的東西要先收起來才能換掉。")
	var i := index(it)
	if i < 0: return false
	bag.items.remove_at(i)
	var dup := Items.gun(g.id) and bag.count(g.id) > 0
	var room := bag.room_for(g.id)
	bag.items.insert(i, it)
	if dup: return no("你已經有一把%s了，換不了。" % Items.title(g.id))
	if not room: return no("把%s拿出來，%s還是放不下，換不了。" % [Items.title(it.id), Items.title(g.id)])
	return drop(it) and pick(g)

func index(it: Dictionary) -> int:   # 同一格（不是內容一樣的另一格）
	for i in bag.items.size(): if is_same(bag.items[i], it): return i
	return -1

func equip(id: String, it := {}) -> void:
	if not bag.equip(id, it): return
	if Items.gun(id): me.arms.drawn(0.6)
	elif Items.toss.has(id): me.arms.drawn(0.4)
	else: me.arms.swap = 0.6 * me.needs.slow()
	Sfx.play("equip", 0.8)
	said.emit("你%s%s。" % ["拿起" if Items.toss.has(id) else "換上", Items.title(id)], Ui.INK)

func unequip(id: String) -> void:
	bag.unequip("gun" if Items.gun(id) else "throw" if Items.toss.has(id) else "melee")
	me.arms.swap = 0.3
	Sfx.play("equip", 0.5)
	said.emit("你把%s收起來。" % Items.title(id), Ui.INK)

func broke() -> void:   # 手上的近戰武器壞了：剩下的東西收進背包，放不下的放在腳邊，換成徒手
	var it := bag.blade()
	bag.items.remove_at(index(it))
	bag.unequip("melee")
	var left: Array = Items.melee[it.id].left
	for a: Array in left:
		var d := Items.dur(a[0]) / 2   # 剩下的是武器：耐久剩一半
		var n := bag.add(a[0], a[1], d)
		if n < a[1]: put(a[0], int(a[1]) - n, d)
	Sfx.play("crack", 0.7)
	var spare := bag.items.any(func(x): return Items.melee.has(x.id))
	said.emit("%s壞了，剩下%s。%s" % [Items.title(it.id), "、".join(left.map(func(a): return Items.amount(a[0], a[1]))), "你先用拳頭撐著，背包裡還有別把。" if spare else "你只能用拳頭了。"], Ui.RED)
