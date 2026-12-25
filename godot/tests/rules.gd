extends SceneTree
# 遊戲規則的檢查，不開畫面。用法：godot --headless --path godot -s tests/rules.gd
# 一、碰撞：亂走幾萬步，不會走進牆、家具、樓板以外　二、每一間開著的房間、每座樓梯、每個調查點、出口都走得到
# 三、門、樓梯的文字和 data/floors.json 一字不差　四、關著的門擋人也擋視線，打開就不擋

# 本來就設計成進不去的：上鎖房間裡的浴室、3 樓主樓梯（門把被腳踏車鎖纏住）
const CLOSED := {
	"hotel_3f": ["302 浴室門", "303 浴室門", "305 浴室門", "314 浴室門", "往下：2 樓(26,9)"],
	"hotel_2f": ["201 浴室門", "202 浴室門", "206 浴室門"],
	"hotel_1f": [],
}
var fails := 0

func ok(name: String, cond: bool, extra := "") -> void:
	print("通過 " if cond else "失敗 ", name, "" if cond or extra == "" else "：" + extra)
	if not cond: fails += 1

func _initialize() -> void:
	var src: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(ProjectSettings.globalize_path("res://") + "../data/floors.json"))
	var lvs := {}
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]: lvs[id] = Level.new(id)
	for id: String in lvs: floor_test(lvs[id], src[id], lvs)
	print("遊戲規則 全部通過" if fails == 0 else "遊戲規則 有 %d 項失敗" % fails)
	for id: String in lvs: lvs[id].free()
	quit(mini(fails, 1))

func floor_test(lv: Level, src: Dictionary, lvs: Dictionary) -> void:
	var n: String = lv.d.name
	# 起點：開場位置，或從別層樓梯過來的落點
	var starts: Array[Vector2] = []
	if lv.spawn != Vector2.INF: starts.append(lv.spawn)
	for o: String in lvs: for s in lvs[o].stairs: if s.to == lv.id: starts.append(s.arrive)
	ok(n + "：進來的位置都站得住", starts.all(func(p): return lv.roomy(lv.collide(p, Player.RADIUS), 0.2)), str(starts))
	# 不能走的格子：從起點走，能開的門都當成開著，鎖著的當成牆
	for o in lv.doors: if not o.locked: lv.set_door(o, true)
	var got := flood(lv, starts[0])
	ok(n + "：每個起點互相走得到", starts.all(func(p): return near(got, lv.collide(p, Player.RADIUS), 0.3)))
	var lost: Array[String] = []
	for s in lv.stairs: if not near(got, s.at, 0.5): lost.append("%s(%d,%d)" % [s.name, s.at.x, s.at.y])
	if lv.exit_at != Vector2.INF and not near(got, lv.exit_at, 0.9): lost.append("出口")
	for o in lv.doors: if not o.locked and not near(got, o.at, 0.35): lost.append(o.name)
	lost.sort()
	var want: Array = CLOSED[lv.id].duplicate()
	want.sort()
	ok(n + "：沒上鎖的門、樓梯、出口都走得到，進不去的剛好是上鎖的那幾處（%d）" % want.size(), str(lost) == str(want), "走不到的是 " + "、".join(lost))
	lost.clear()
	for s in lv.spots: if not near(got, s.from, 1.0): lost.append("%s(%.1f,%.1f)" % [s.name, s.from.x, s.from.y])
	ok(n + "：調查點都碰得到（%d 個）" % lv.spots.size(), lost.is_empty(), "、".join(lost))
	# 每扇門都要有站得到、又看得見的位置可以按（判斷和 game.gd 的 find_acts 一樣）；上鎖的門只從走得到的那一側算
	lost.clear()
	for o in lv.doors:
		if CLOSED[lv.id].has(o.name): continue
		var was: bool = o.open
		if o.open: lv.set_door(o, false)
		var c := Vector2i((o.near / STEP).round())
		var hit := false
		for y in range(-9, 10): for x in range(-9, 10):
			var p := Vector2(c + Vector2i(x, y)) * STEP
			var v: Vector2 = o.near - p
			var l := v.length()
			if not hit and l < 1.0 and got.has(c + Vector2i(x, y)) and (l < 0.5 or lv.los(p, p + v * (l - 0.45) / l)): hit = true
		if was: lv.set_door(o, true)
		if not hit: lost.append(o.name)
	ok(n + "：每扇門都按得到（%d 扇）" % lv.doors.size(), lost.is_empty(), "、".join(lost))
	# 亂走：每次挑一個方向走一段，隨時檢查有沒有陷進東西裡（兩件家具中間的窄縫會擠進去 10 公分左右，舊版也是）
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var loose := flood(lv, starts[0], 0.1)   # 連窄縫都算進去的範圍：牆沒有縫，走出這個範圍就是穿牆
	var bad := PackedStringArray()
	for k in 40:
		var keys := got.keys()
		var p := Vector2(keys[rng.randi() % keys.size()]) * STEP
		for j in 60:
			var v := Vector2.from_angle(rng.randf() * TAU) * 1.75 * 0.05
			for i in 8:
				p = lv.move(p, v, Player.RADIUS)
				if not lv.roomy(p, 0.1) and bad.size() < 5: bad.append("(%.2f,%.2f)" % [p.x, p.y])
				if not near(loose, p, 0.15) and bad.size() < 5: bad.append("穿出去(%.2f,%.2f)" % [p.x, p.y])
	ok(n + "：亂走 19200 步，沒有陷進牆或家具、沒有穿到走不到的地方", bad.is_empty(), "、".join(bad))
	# 門：關著擋人又擋視線（玻璃門只擋人），打開都不擋
	var why := PackedStringArray()
	for o in lv.doors:
		var side := Vector2(0, 0.45) if o.wall[2] - o.wall[0] > o.wall[3] - o.wall[1] else Vector2(0.45, 0)
		if o.locked: continue
		lv.set_door(o, false)
		if lv.roomy(o.at, 0.1): why.append(o.name + " 關著還站得進去")
		if lv.los(o.at - side, o.at + side) != (o.look == "auto"): why.append(o.name + " 關著的視線不對")
		lv.set_door(o, true)
		if not lv.los(o.at - side, o.at + side): why.append(o.name + " 開著還擋視線")
	ok(n + "：門的開關", why.is_empty(), "、".join(why))
	# 文字和地圖檔一致（物件順序也要一樣，存檔與連線靠順序認）
	why.clear()
	var a: Array = lv.d.objects
	var b: Array = src.objects
	if a.size() != b.size(): why.append("物件數 %d／%d" % [a.size(), b.size()])
	for i in mini(a.size(), b.size()):
		for k: String in ["name", "kind", "x", "y", "lockText", "oneWayText", "blockText", "targetFloor"]:
			if str(a[i].get(k, "")) != str(b[i].get(k, "") if b[i].get(k) != null else ""): why.append("第 %d 個 %s：%s／%s" % [i, k, a[i].get(k, ""), b[i].get(k, "")])
		if bool(a[i].get("locked", false)) != bool(b[i].get("locked", false)): why.append("第 %d 個的鎖" % i)
		var it: Dictionary = b[i].get("interaction") if b[i].get("interaction") is Dictionary else {}
		if str(a[i].get("text", "")) != str(it.get("text", "")): why.append("第 %d 個的調查文字" % i)
		if JSON.stringify(a[i].get("rewards", [])) != JSON.stringify(it.get("rewards", [])): why.append("第 %d 個的物品" % i)
	ok(n + "：%d 個物件的文字、鎖、物品和地圖檔一致" % a.size(), why.is_empty(), "；".join(why.slice(0, 4)))

const STEP := 0.1
func flood(lv: Level, from: Vector2, r := 0.2) -> Dictionary:   # 從 from 走得到的點（每 0.1 格一點）
	var s := Vector2i((lv.collide(from, Player.RADIUS) / STEP).round())
	var got := {s: true}
	var q: Array[Vector2i] = [s]
	while not q.is_empty():
		var c: Vector2i = q.pop_back()
		for v: Vector2i in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			if got.has(c + v) or not lv.roomy(Vector2(c + v) * STEP, r): continue
			got[c + v] = true
			q.append(c + v)
	return got

func near(got: Dictionary, p: Vector2, r: float) -> bool:
	var c := Vector2i((p / STEP).round())
	var k := ceili(r / STEP)
	for y in range(-k, k + 1): for x in range(-k, k + 1):
		if got.has(c + Vector2i(x, y)) and Vector2(x, y).length() * STEP <= r: return true
	return false
