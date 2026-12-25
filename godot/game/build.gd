class_name Build
# 建立倖存者時配好的東西：名字、8 點屬性、10 點開局物品（規則照 src/build.js）。存在這台手機，下次開新的一局還在。
static var path := "user://build.json"
static var now := {}             # {name, st: {屬性: 點數}, items: {道具: 個數}}；空的＝沒有經過建立倖存者（測試直接開遊戲）

static func used(b: Dictionary) -> int: return b.st.values().reduce(func(a, v): return a + v, 0)
static func spent(b: Dictionary) -> int: return b.items.keys().reduce(func(a, k): return a + int(Stats.d.items[k].c) * b.items[k], 0)
static func left(b: Dictionary) -> int: return int(Stats.d.pts) - used(b)
static func item_left(b: Dictionary) -> int: return int(Stats.d.itemPts) - spent(b)

static func normal(o: Variant) -> Dictionary:   # 整理成合法的：名字最多 10 個字；點數超過就全部歸零
	var src: Dictionary = o if o is Dictionary else {}
	var out := {"name": str(src.get("name", "")).strip_edges().left(10), "st": {}, "items": {}}
	var st: Dictionary = src.st if src.get("st") is Dictionary else {}
	var it: Dictionary = src.items if src.get("items") is Dictionary else {}
	for k: String in Stats.d.attrs:
		var v := floori(st[k]) if st.get(k) is float or st.get(k) is int else 0
		out.st[k] = v if v >= 0 and v <= Stats.d.max else 0
	if left(out) < 0: for k: String in out.st: out.st[k] = 0
	for k: String in Stats.d.items:
		var n := floori(it[k]) if it.get(k) is float or it.get(k) is int else 0
		if n >= 1 and n <= Stats.d.itemMax: out.items[k] = n
	if item_left(out) < 0: out.items = {}
	return out

static func bump(b: Dictionary, k: String, by: int) -> bool:   # 屬性加減一點
	var v: int = b.st[k] + by
	if v < 0 or v > Stats.d.max or (by > 0 and left(b) <= 0): return false
	b.st[k] = v
	return true

static func bump_item(b: Dictionary, k: String, by: int) -> bool:
	var v: int = b.items.get(k, 0) + by
	if v < 0 or v > Stats.d.itemMax or (by > 0 and item_left(b) < Stats.d.items[k].c): return false
	if v > 0: b.items[k] = v
	else: b.items.erase(k)
	return true

static func read() -> Dictionary:
	var j := JSON.new()
	return normal(j.data if FileAccess.file_exists(path) and j.parse(FileAccess.get_file_as_string(path)) == OK else null)

static func write(b: Dictionary) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(b))

static func apply(b: Dictionary, me: Player, loot: Loot) -> void:   # 開始新的一局：點數寫進角色，物品放進背包，放不下的放腳邊
	if b.is_empty(): return
	me.stats.name = b.name if b.name != "" else Stats.NOBODY
	for k: String in b.st: me.stats.attr[k] = b.st[k]
	me.grown()
	for id: String in b.items:
		var n := loot.bag.add(id, b.items[id])
		if n < b.items[id]: loot.put(id, b.items[id] - n)
		if n > 0 and loot.bag.melee == "fists" and Items.melee.has(id): loot.bag.equip(id)
