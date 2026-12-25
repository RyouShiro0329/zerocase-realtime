class_name Bag
extends RefCounted
# 背包與裝備（規則照 src/gear.js）：5 欄、每種東西有佔幾格與一格疊幾個，自動排好。只管資料，不碰畫面。
# 槍的彈匣、狀態、卡彈、改裝以槍的代號為鍵：一種槍只帶一把。
var cols: int = Items.d.cols
var rows: int = Items.d.rows
var items: Array[Dictionary] = []   # {id, n}
var firearm := ""
var melee := "fists"
var hand := "melee"                 # 現在拿在手上的是 gun 還是 melee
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

func add(id: String, n := 1) -> int:   # 回傳真的放進去幾個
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
		items.append({"id": id, "n": k})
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

func equip(id: String) -> bool:
	if equipped(id) or count(id) == 0: return false
	if Items.gun(id):
		firearm = id
		hand = "gun"
	elif Items.melee.has(id): melee = id
	else: return false
	return true

func unequip(slot: String) -> void:
	if slot == "gun": firearm = ""
	else: melee = "fists"
	if firearm == "": hand = "melee"

# ---------------- 槍的狀態：丟在地上、撿起來都跟著那把槍 ----------------
static func found_state() -> Array:   # 撿到、搜到的槍（世界的骰子）：狀態 40～95%，最大狀態多 0～15%
	var c := roundi(40.0 + randf() * 55.0)
	return [c, mini(100, c + roundi(randf() * 15.0)), "", false, {}]

func state(id: String) -> Array: return cond.get_or_add(id, [100.0, 100.0])   # [目前, 最大]，改它就是改那把槍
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
	return {"items": items.map(func(it): return [it.id, it.n]), "firearm": firearm, "melee": melee, "hand": hand, "mags": mags, "cond": cond, "jam": jam, "mods": mods}.duplicate(true)

func unpack(o: Dictionary) -> void:   # 改版拿掉的道具直接略過，不會整個壞掉
	items.clear()
	for a: Array in o.get("items", []): if Items.has(a[0]) and int(a[1]) > 0: items.append({"id": a[0], "n": int(a[1])})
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
	hand = "gun" if o.get("hand", "") == "gun" and firearm != "" else "melee"
