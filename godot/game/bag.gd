class_name Bag
extends RefCounted
# 背包與裝備（規則照 src/gear.js）：5 欄、每種東西有佔幾格與一格疊幾個，自動排好。只管資料，不碰畫面。
# 槍的彈匣、狀態、卡彈、改裝以槍的代號為鍵：一種槍只帶一把。近戰武器可以帶好幾把一樣的，耐久記在那一格的 d，各算各的。
var cols: int = Items.d.cols
var rows: int = Items.d.rows
var items: Array[Dictionary] = []   # {id, n}，會壞的近戰武器多一個 d：還能打中幾次
var firearm := ""
var melee := "fists"
var toss := ""                       # 拿在手上準備丟的東西，用完就空著
var hand := "melee"                 # 現在拿在手上的是 gun、melee 還是 throw
var was := "melee"                  # 拿投擲物之前拿的是哪一個：丟完換回來
var mags := {}                      # 槍裡幾發
var cond := {}                      # [目前, 最大] 狀態（%）
var jam := {}                       # 卡住的故障 {k, known}
var heat := {}                      # 槍管熱度 0～1，慢慢散掉，不存檔
var mods := {}                      # {欄位: 零件}

# 排好的樣子：[{it, r, c, w}]；放不下回傳空陣列（沒有東西時也是空的，用 fits() 分）
func layout() -> Array[Dictionary]:
	var used := {}
	var out: Array[Dictionary] = []
	var sorted: Array = range(items.size())
	sorted.sort_custom(func(a, b):
		var x := Items.ORDER.find(Items.defs[items[a].id].cat)
		var y := Items.ORDER.find(Items.defs[items[b].id].cat)
		return x < y or (x == y and a < b))
	for i: int in sorted:
		var w: int = Items.defs[items[i].id].w
		var ok := false
		for k in rows * cols:
			var r := k / cols
			var c := k % cols
			if c + w > cols or range(w).any(func(j): return used.has(k + j)): continue
			for j in w: used[k + j] = true
			out.append({"it": items[i], "r": r, "c": c, "w": w})
			ok = true
			break
		if not ok: return []
	return out

func fits() -> bool: return items.is_empty() or not layout().is_empty()

func used() -> int:
	var n := 0
	for it in items: n += int(Items.defs[it.id].w)
	return n

func count(id: String) -> int:
	var n := 0
	for it in items: if it.id == id: n += it.n
	return n

static func cell(id: String, n: int, d := 0) -> Dictionary:   # d：耐久，0＝全新
	var top := Items.dur(id)
	return {"id": id, "n": n, "d": mini(d, top) if d > 0 else top} if top > 0 else {"id": id, "n": n}

func add(id: String, n := 1, d := 0) -> int:   # 回傳真的放進去幾個
	if not Items.has(id): return 0
	var stack: int = Items.defs[id].stack
	var left := n
	for it in items:
		if it.id != id or it.n >= stack or left <= 0: continue
		var k := mini(stack - it.n, left)
		it.n += k
		left -= k
	while left > 0:
		var k := mini(stack, left)
		items.append(cell(id, k, d))
		if not fits():
			items.pop_back()
			break
		left -= k
	return n - left

func take(id: String, n := 1) -> int:   # 回傳真的拿掉幾個
	var left := n
	for i in range(items.size() - 1, -1, -1):
		if items[i].id != id or left <= 0: continue
		var k := mini(items[i].n, left)
		items[i].n -= k
		left -= k
		if items[i].n <= 0: items.remove_at(i)
	return n - left

func room_for(id: String) -> bool:
	if add(id) == 0: return false
	take(id)
	return true

func equipped(id: String) -> bool: return firearm == id or melee == id
func held() -> String: return firearm if hand == "gun" else toss if hand == "throw" else melee   # 現在手上的東西
func blade() -> Dictionary:   # 正在用的那一把近戰武器：同一種帶了好幾把時，排最前面的那一把。徒手是空的
	for it in items: if it.id == melee: return it
	return {}
func in_use(it: Dictionary) -> bool: return it.id == firearm or is_same(it, blade())

func equip(id: String, it := {}) -> bool:   # it：指定是哪一把近戰武器
	if count(id) == 0 or (equipped(id) and (it.is_empty() or in_use(it))): return false
	if Items.gun(id):
		firearm = id
		hand = "gun"
	elif Items.toss.has(id):
		if hand != "throw": was = hand
		toss = id
		hand = "throw"
	elif Items.melee.has(id):
		melee = id
		if not it.is_empty():
			items.remove_at(items.find_custom(func(o): return is_same(o, it)))
			items.push_front(it)
	else: return false
	return true

func unequip(slot: String) -> void:
	match slot:
		"gun": firearm = ""
		"throw":
			toss = ""
			if hand == "throw": hand = was
		_: melee = "fists"
	if firearm == "" and hand == "gun": hand = "melee"

static func found_wear(id: String) -> int: return roundi(Items.dur(id) * randf_range(0.4, 0.95))   # 搜到的近戰武器是舊的，跟槍一樣

# ---------------- 槍的狀態：丟在地上、撿起來都跟著那把槍 ----------------
static func top(id: String) -> int: return int(Items.wpn[id].get("top", 100))   # 最大狀態：鐵管霰彈槍只有 60
static func found_state(id: String) -> Array:   # 撿到、搜到的槍（世界的骰子）：狀態 40～95%，最大狀態多 0～15%
	var c := roundi((40.0 + randf() * 55.0) * top(id) / 100.0) if not Items.bow(id) else 100
	return [c, mini(top(id), c + roundi(randf() * 15.0)), "", false, {}]

func state(id: String) -> Array: return cond.get_or_add(id, [float(top(id)), float(top(id))])   # [目前, 最大]，改它就是改那把槍
static func part_fits(p: String, id: String) -> bool: return Items.part.has(p) and Items.gun(id) and Items.part[p].slot in Items.wpn[id].get("slots", []) and id in Items.part[p].guns

func gun_state(id: String) -> Array:
	var c := state(id)
	var j: Dictionary = jam.get(id, {})
	return [c[0], c[1], j.get("k", ""), j.get("known", false), mods.get(id, {}).duplicate()]

func set_gun(id: String, mag: int, st: Array) -> void:
	forget_gun(id)
	mags[id] = mag
	cond[id] = [float(st[0]), float(st[1])]
	if st[2] != "": jam[id] = {"k": st[2], "known": st[3]}
	if not st[4].is_empty(): mods[id] = st[4].duplicate()

func forget_gun(id: String) -> void:
	for m: Dictionary in [mags, cond, jam, heat, mods]: m.erase(id)

# ---------------- 存檔 ----------------
func pack() -> Dictionary:
	return {"items": items.map(func(it): return [it.id, it.n, it.d] if it.has("d") else [it.id, it.n]), "firearm": firearm, "melee": melee, "toss": toss, "hand": hand, "mags": mags, "cond": cond, "jam": jam, "mods": mods}.duplicate(true)

func unpack(o: Dictionary) -> void:   # 改版拿掉的道具直接略過，不會整個壞掉
	items.clear()
	for a: Array in o.get("items", []): if Items.has(a[0]) and int(a[1]) > 0: items.append(cell(a[0], int(a[1]), int(a[2]) if a.size() > 2 else 0))
	for k: String in ["mags", "cond", "jam", "mods"]:
		var m: Dictionary = get(k)
		m.clear()
		var src: Dictionary = o.get(k, {})
		for id: String in src: if Items.gun(id): m[id] = src[id]
	for id: String in mags: mags[id] = int(mags[id])
	firearm = o.get("firearm", "")
	if count(firearm) == 0: firearm = ""
	melee = o.get("melee", "fists")
	if count(melee) == 0: melee = "fists"
	toss = o.get("toss", "")
	if not Items.toss.has(toss) or count(toss) == 0: toss = ""
	var h: String = o.get("hand", "")
	was = "gun" if firearm != "" else "melee"
	hand = h if h == "gun" and firearm != "" or h == "throw" and toss != "" else "melee"
