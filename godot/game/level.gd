class_name Level
extends Node3D
# 一層樓：模型、門窗、調查點，以及「哪裡會擋人、哪裡擋視線」。
# 資料由 tools/pack 從舊版的 world.js 讀出來（pack/<樓層>.scn）；碰撞與視線的規則照舊版 main.js 的 collide、roomy 與 world.js 的 los。
# 單位：1＝1 格＝1.9 公尺，跟舊版相同，所有數字可以直接對照。座標用 Vector2(x, z)。

signal changed(m: Array)     # 樓層變了：門、窗、搜索點、地上的東西、營火。連線時房主把它原樣送給隊友（host.gd），隊友用 apply 照做
const U := 1.0 / 1.9
const OCC := 16             # 擋視線的圖：1 格 16 點；迷霧的著色器和 los() 用同一份

var id := ""
var d: Dictionary
var W := 0
var H := 0
var walls: Array[PackedFloat32Array] = []   # 每一格會擋人的牆：x0, z0, x1, z1 接著排
var furn: Array[PackedFloat32Array] = []    # 每一格會擋人的家具
var doors: Array[Dictionary] = []
var door_at := {}                           # 格子編號 → 門
var spots: Array[Dictionary] = []
var stairs: Array[Dictionary] = []
var beds: Array[Dictionary] = []            # 可以休息的地方：床、沙發 {name, bed, rect, model, to}
var sinks: Array[Dictionary] = []           # 洗手台 {name, rect}
var camps: Array[Dictionary] = []           # 營火 {at, until: 燒到什麼時候（遊戲秒）, on, lure, node}
var blazes: Array[Blaze] = []               # 燃燒瓶燒出來的火，不存檔
var exit_at := Vector2.INF
var spawn := Vector2.INF
var occ: PackedByteArray
var occ_tex: ImageTexture
var fog: Fog
var ground: Array[Dictionary] = []          # 地上的東西：{gid, id, n, mag, at, st, node}
var panes := {}                             # 格子編號 → 窗玻璃 {i, c, at, hp, broken, node}：打得破；沒破之前手伸不過去
var foes: Array[Foe] = []
var marks: Array[MeshInstance3D] = []       # 地上的血跡、碎玻璃（fx.gd 放的，不存檔）
var nav := AStarGrid2D.new()                # 感染者找路用：關著的門當成走得過去（到了再撞），又鎖又打不破的才算牆
var cut := {}                               # 過不去的一步：[從哪一格, 到哪一格]。小件家具壓在兩格的交界，兩格都站得住，中間卻擠不過去
var detour := Detour.new(cut)               # 同一張路網，但是會避開 cut；比較慢，nav 找的路要硬擠時才用
static var gid := 1

class Detour extends AStarGrid2D:
	var no: Dictionary
	func _init(cut: Dictionary) -> void: no = cut
	func _compute_cost(a: Vector2i, b: Vector2i) -> float: return 1e6 if no.has([a, b]) else Vector2(a).distance_to(b)

func _init(floor_id: String) -> void:
	id = floor_id
	name = id
	var root: Node3D = load("res://pack/%s.scn" % id).instantiate()
	d = root.get_meta("floor")
	W = int(d.W)
	H = int(d.H)
	Mats.ensure()
	for c in root.get_children():
		root.remove_child(c)
		c.owner = null
		(c as MeshInstance3D).material_override = {"paper": Mats.paper, "cut": Mats.wall}.get(c.name.get_slice("_", 0), Mats.solid)
		add_child(c)
	root.free()
	var g := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(W, H)
	g.mesh = pm
	g.position = Vector3(W / 2.0, 0, H / 2.0)
	g.material_override = Mats.ground(id)
	g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(g)
	build_grid()
	build_doors()
	build_windows()
	build_objects()
	build_occ()
	build_nav()
	fog = Fog.new(self)
	add_child(fog)
	for o: Dictionary in d.objects: if o.kind == "enemy": foe_add(Foe.new(Vector2(o.x - 0.5, o.y - 0.5), o.get("name", "")))

func cell(x: int, y: int) -> int: return y * W + x
func inb(x: int, y: int) -> bool: return x >= 0 and y >= 0 and x < W and y < H

# ---------------- 會擋人的東西 ----------------
func build_grid() -> void:
	walls.resize(W * H)
	furn.resize(W * H)
	for i in W * H:
		walls[i] = PackedFloat32Array()
		furn[i] = PackedFloat32Array()
	for q: Array in d.walls: walls[cell(floori((q[0] + q[2]) / 2.0), floori((q[1] + q[3]) / 2.0))].append_array([q[0], q[1], q[2], q[3]])
	for v: float in d.voids: walls[int(v)] = PackedFloat32Array([int(v) % W, int(v) / W, int(v) % W + 1, int(v) / W + 1])
	for q: Array in d.solids:
		for y in range(maxi(0, floori(q[1])), mini(H - 1, floori(q[3])) + 1):
			for x in range(maxi(0, floori(q[0])), mini(W - 1, floori(q[2])) + 1): furn[cell(x, y)].append_array(q)

func blocks(x: int, y: int) -> PackedFloat32Array:   # 這一格現在會擋人的牆與門
	if not inb(x, y): return PackedFloat32Array([x, y, x + 1, y + 1])
	var i := cell(x, y)
	if door_at.has(i): return PackedFloat32Array() if door_at[i].open else door_at[i].wall
	return walls[i]

# 半徑 r 的圓站在 p：推到不重疊的位置
func collide(p: Vector2, r: float) -> Vector2:
	var x0 := floori(p.x) - 1
	var y0 := floori(p.y) - 1
	for y in range(y0, y0 + 3):
		for x in range(x0, x0 + 3):
			var q := blocks(x, y)
			for k in range(0, q.size(), 4):
				var n := Vector2(clampf(p.x, q[k], q[k + 2]), clampf(p.y, q[k + 1], q[k + 3]))
				var v := p - n
				var l := v.length()
				if l >= r: continue
				if l > 1e-5: p = n + v / l * r
				elif q[k + 2] - q[k] < q[k + 3] - q[k + 1]: p.x += 0.02 if p.x >= (q[k] + q[k + 2]) / 2.0 else -0.02
				else: p.y += 0.02 if p.y >= (q[k + 1] + q[k + 3]) / 2.0 else -0.02
			if not inb(x, y): continue
			var f := furn[cell(x, y)]
			var fr := minf(r, 0.2)   # 家具之間的走道窄，大隻的也只用 0.2
			for k in range(0, f.size(), 4):
				var n := Vector2(clampf(p.x, f[k], f[k + 2]), clampf(p.y, f[k + 1], f[k + 3]))
				var v := p - n
				var l := v.length()
				if l >= fr: continue
				if l > 1e-5:
					p = n + v / l * fr
					continue
				# 人在家具裡面（讀舊存檔、換樓層）：從最近、站得住的那一邊出來
				var best := INF
				var to := p
				for e: Array in [[Vector2(f[k] - fr, p.y), p.x - f[k]], [Vector2(f[k + 2] + fr, p.y), f[k + 2] - p.x], [Vector2(p.x, f[k + 1] - fr), p.y - f[k + 1]], [Vector2(p.x, f[k + 3] + fr), f[k + 3] - p.y]]:
					if e[1] < best and roomy(e[0], fr, [f[k], f[k + 1]]):
						best = e[1]
						to = e[0]
				p = to
	return p

func move(p: Vector2, v: Vector2, r: float) -> Vector2:   # 一小步一小步走，走得快也不會穿過薄牆
	var n := maxi(1, ceili(v.length() / 0.1))
	for i in n: p = collide(p + v / n, r)
	return p

# 這一點站得住嗎：離牆、家具都有 r。skip：這一件（左上角座標）不算
func roomy(p: Vector2, r := 0.2, skip := []) -> bool:
	for y in range(floori(p.y - r), floori(p.y + r) + 1):
		for x in range(floori(p.x - r), floori(p.x + r) + 1):
			if not inb(x, y): return false
			for list: PackedFloat32Array in [blocks(x, y), furn[cell(x, y)]]:
				for k in range(0, list.size(), 4):
					if not skip.is_empty() and is_equal_approx(list[k], skip[0]) and is_equal_approx(list[k + 1], skip[1]): continue
					if p.distance_to(Vector2(clampf(p.x, list[k], list[k + 2]), clampf(p.y, list[k + 1], list[k + 3]))) < r - 0.004: return false
	return true

# ---------------- 視線 ----------------
func build_occ() -> void:
	occ.resize(W * H * OCC * OCC)
	for q: Array in d.walls:
		if q[4] > 0.5: paint([q[0], q[1], q[2], q[3]], 255)
	var has_wall := {}
	for q: Array in d.walls: has_wall[cell(floori((q[0] + q[2]) / 2.0), floori((q[1] + q[3]) / 2.0))] = true
	for i in W * H:   # 樓板以外、整格擋視線的家具
		if d.opq[i] == 1 and not has_wall.has(i) and not door_at.has(i): paint([i % W, i / W, i % W + 1, i / W + 1], 255)
	for o in doors: paint(o.wall, 255 if opaque_door(o) else 0)
	occ_tex = ImageTexture.create_from_image(occ_image())

func occ_image() -> Image: return Image.create_from_data(W * OCC, H * OCC, false, Image.FORMAT_L8, occ)

func paint(q: Array, v: int) -> void:
	for y in range(roundi(q[1] * OCC), roundi(q[3] * OCC)):
		for x in range(roundi(q[0] * OCC), roundi(q[2] * OCC)): occ[y * W * OCC + x] = v

func opaque(p: Vector2) -> bool:
	var x := floori(p.x * OCC)
	var y := floori(p.y * OCC)
	return x < 0 or y < 0 or x >= W * OCC or y >= H * OCC or occ[y * W * OCC + x] > 0

func los(a: Vector2, b: Vector2) -> bool:   # 兩點之間有沒有東西擋住視線
	var n := ceili(a.distance_to(b) / 0.06)
	for i in range(1, n):
		if opaque(a.lerp(b, float(i) / n)): return false
	return true

func reachable(a: Vector2, b: Vector2) -> bool:   # 手伸得到嗎：看得到，而且中間沒有隔著玻璃
	var n := ceili(a.distance_to(b) / 0.06)
	for i in range(1, n): if shut_at(a.lerp(b, float(i) / n)): return false
	return true

static func inside(q: PackedFloat32Array, p: Vector2) -> bool:   # 這一點在不在其中一塊裡面
	for k in range(0, q.size(), 4): if p.x > q[k] and p.x < q[k + 2] and p.y > q[k + 1] and p.y < q[k + 3]: return true
	return false

func shut_at(p: Vector2) -> bool:   # 這一點是牆、關著的門、還沒破的玻璃：手和東西都穿不過去
	if opaque(p): return true
	var c := cell(floori(p.x), floori(p.y))
	if panes.has(c): return not panes[c].broken and inside(walls[c], p)
	return door_at.has(c) and not door_at[c].open and inside(door_at[c].wall, p)

func fling(a: Vector2, b: Vector2) -> Vector2:   # 從 a 往 b 丟，會落在哪裡：碰到牆、關著的門、玻璃就停在前面，家具擋不住；落點不會在窗台上或樓板的洞裡
	var v := a.direction_to(b) * 0.2
	var n := ceili(a.distance_to(b) / 0.05)
	var out := a
	for i in range(1, n + 1):
		var p := a.lerp(b, float(i) / n)
		if shut_at(p + v): break
		if not inside(blocks(floori(p.x), floori(p.y)), p): out = p
	return out

func glass_at(p: Vector2, v: Vector2) -> Dictionary:   # 丟到 p 落下的東西，是不是被前面（方向 v）還沒破的玻璃擋住的；不是就空的
	for i in 6:
		var q := p + v * 0.05 * (i + 1)   # fling 停在障礙物前 0.2～0.25
		if not shut_at(q): continue
		var c := cell(floori(q.x), floori(q.y))
		return panes[c] if panes.has(c) else door_at[c] if door_at.has(c) and door_at[c].glass else {}
	return {}

func open_to(a: Vector2, b: Vector2) -> bool: return reachable(a, b) and not inside(blocks(floori(b.x), floori(b.y)), b)   # 火燒得過去、東西滾得過去：沒有隔著牆、門、玻璃，也不是樓板的洞

# ---------------- 門 ----------------
func opaque_door(o: Dictionary) -> bool: return not o.open and o.look != "auto"   # 玻璃門關著也看得穿

func part(k: String, parent: Node3D, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = parts()[k]
	mi.material_override = mat
	parent.add_child(mi)
	return mi

static var _parts := {}
static func parts() -> Dictionary:
	if _parts.is_empty():
		var r: Node = load("res://pack/parts.scn").instantiate()
		for c: MeshInstance3D in r.get_children(): _parts[String(c.name)] = c.mesh
		r.free()
	return _parts

static func block(size: Vector3, col: Color) -> ArrayMesh:   # 帶頂點色的方塊
	var b := BoxMesh.new()
	b.size = size
	var a := b.get_mesh_arrays()
	var c := PackedColorArray()
	c.resize((a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())
	c.fill(col)
	a[Mesh.ARRAY_COLOR] = c
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m

func build_doors() -> void:
	for q: Dictionary in d.doors:
		var ob: Dictionary = d.objects[int(q.o)]
		var o := {"i": doors.size(), "ob": ob, "x": int(q.x), "y": int(q.y), "at": Vector2(q.x + 0.5, q.y + 0.5), "wall": PackedFloat32Array(q.wall), "open": ob.get("state", "") == "open", "locked": ob.get("locked", false), "look": q.look, "name": ob.get("name", "門"), "a": 0.0,
			"tough": ob.get("tough", ""), "glass": q.look == "auto", "hp": -1.0, "broken": false, "cracked": false, "shake": 0.0, "warned": false, "told": -99.0}
		var nr: Array = ob.get("near", [])   # 門前面有大東西擋著時，站在這一點附近就能查看
		o.near = Vector2(nr[0], nr[1]) if nr.size() == 2 else o.at
		o.a = 1.0 if o.open else 0.0
		doors.append(o)
		door_at[cell(o.x, o.y)] = o
		var g := Node3D.new()
		g.position = Vector3(o.at.x, 0, o.at.y)
		if not q.horiz: g.rotation.y = PI / 2
		add_child(g)
		o.g = g
		var pivot := Node3D.new()
		g.add_child(pivot)
		o.pivot = pivot
		if q.look == "auto" or q.look == "shutter":
			var hh := 2.1 * U
			var top := MeshInstance3D.new()
			top.mesh = block(Vector3(1, 0.12, 0.14), Color8(0x2a, 0x26, 0x22))
			top.material_override = Mats.door
			top.position.y = hh + 0.06
			g.add_child(top)
			var leaf := MeshInstance3D.new()
			leaf.mesh = block(Vector3(0.94, hh, 0.05), Color8(0x6c, 0x6e, 0x70))
			leaf.material_override = Mats.glass if q.look == "auto" else Mats.door
			leaf.position = Vector3(0.47, hh / 2, 0)
			pivot.position.x = -0.48
			pivot.add_child(leaf)
			o.leaf = leaf
		elif q.look == "liftdoor":
			o.leaf = part("liftdoor", pivot, Mats.door)
		else:
			part("doorframe", g, Mats.door)
			if q.look.begins_with("doorjam"):   # 頂住的門不會轉，直接放在門框正中間
				o.leaf = part(q.look, pivot, Mats.door)
				o.leaf.rotation.y = q.jam
			else:
				pivot.position.x = -0.685 * U
				o.leaf = part(q.look, pivot, Mats.door)
			if q.keypad: part("keypad", g, Mats.door).position = Vector3(0.86 * U, 0, -0.14 * U)
		var mk := MeshInstance3D.new()   # 門檻亮線：牆被切掉時還找得到門（舊版 doormark.js）
		var qm := PlaneMesh.new()
		qm.size = Vector2(0.72, 0.1)
		mk.mesh = qm
		mk.material_override = Mats.mark
		mk.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mk.position.y = 0.03
		g.add_child(mk)
		pose_door(o)

func pose_door(o: Dictionary) -> void:
	match o.look:
		"auto": o.pivot.position.x = -0.48 - o.a * 0.9
		"shutter":
			o.leaf.position.y = o.a * 2.0 * U + 2.1 * U / 2.0
			o.leaf.scale.y = 1.0 - o.a * 0.9
		"liftdoor": o.leaf.visible = o.a < 0.5
		"doorjam0", "doorjam1": pass
		_: o.pivot.rotation.y = -o.a * 1.45

# 開關門只走這裡
func set_door(o: Dictionary, open: bool) -> void:
	o.open = open
	paint(o.wall, 255 if opaque_door(o) else 0)
	occ_tex.update(occ_image())
	nav_wall(Vector2i(o.x, o.y), shut_for_good(o))
	if not o.broken: changed.emit(["door", o.i, open])

# 打不打得破，看門就知道（docs/DESIGN.md）：鐵門、鐵捲門、裡面頂住的、卡死的都打不破
static func tough(o: Dictionary) -> bool: return o.look == "shutter" or o.tough != ""
static func shut_for_good(o: Dictionary) -> bool: return not o.open and o.locked and tough(o)

func break_door(o: Dictionary) -> void:   # 門破掉：從此開著，留下剩在門框上的碎片
	o.broken = true
	set_door(o, true)
	o.a = 1.0
	o.leaf.visible = false
	if not o.glass and o.look != "shutter" and o.look != "liftdoor": part("doorwreck", o.g, Mats.door)
	changed.emit(["wreck", o.i])

func crack_door(o: Dictionary) -> void:   # 裡面頂住的木門：裂得更開，但還是打不開
	o.cracked = true
	o.leaf.mesh = parts()["doorjam1"]
	changed.emit(["crack", o.i])

func break_pane(p: Dictionary) -> void:
	p.broken = true
	p.node.queue_free()
	var m := part("glassbroken", self, Mats.door)
	m.position = Vector3(p.c.x, 0, p.c.y)
	m.rotation.y = p.rot
	changed.emit(["pane", p.i])

func shut_door_at(p: Vector2) -> Dictionary:   # 這一格關著的門
	var o: Dictionary = door_at.get(cell(floori(p.x), floori(p.y)), {})
	return o if not o.is_empty() and not o.open else {}

func glass_on(a: Vector2, b: Vector2) -> Array[Dictionary]:   # 一條線上還沒破的玻璃（窗戶、關著的玻璃門）：子彈打穿用
	var out: Array[Dictionary] = []
	var n := ceili(a.distance_to(b) / 0.1)
	for i in n + 1:
		var q := a.lerp(b, float(i) / maxi(1, n))
		var c := cell(floori(q.x), floori(q.y))
		var o: Dictionary = panes[c] if panes.has(c) and not panes[c].broken else door_at[c] if door_at.has(c) and door_at[c].glass and not door_at[c].open else {}
		if not o.is_empty() and not out.any(func(x): return is_same(x, o)): out.append(o)
	return out

# ---------------- 感染者找路（規則照 main.js 的 astar：8 方向、不切牆角） ----------------
func build_nav() -> void:
	for g: AStarGrid2D in [nav, detour]:
		g.region = Rect2i(0, 0, W, H)
		g.offset = Vector2(0.5, 0.5)
		g.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
		g.default_compute_heuristic = AStarGrid2D.HEURISTIC_EUCLIDEAN
		g.default_estimate_heuristic = AStarGrid2D.HEURISTIC_EUCLIDEAN
		g.update()
	for i in W * H: if d.solid[i] == 1 and not door_at.has(i): nav_wall(Vector2i(i % W, i / W), true)
	for o in doors: nav_wall(Vector2i(o.x, o.y), shut_for_good(o))
	var was := doors.map(func(o): return o.open)
	for o in doors: o.open = true   # 這裡只量家具：門會開、會被撞破，關著也不算過不去
	var done := {}
	for q: Array in d.solids:
		var box := Rect2(q[0] - 0.2, q[1] - 0.2, q[2] - q[0] + 0.4, q[3] - q[1] + 0.4)
		for y in range(floori(q[1]) - 1, floori(q[3]) + 2):
			for x in range(floori(q[0]) - 1, floori(q[2]) + 2):
				for k in 9:   # 旁邊 8 格
					var a := Vector2i(x, y)
					var c := a + Vector2i(k % 3 - 1, k / 3 - 1)
					if done.has([a, c]) or not box.intersects(Rect2(Vector2(a) + nav.offset, Vector2.ZERO).expand(Vector2(c) + nav.offset), true): continue
					done[[a, c]] = true
					if not nav_solid(a.x, a.y) and not nav_solid(c.x, c.y) and not fits(Vector2(a) + nav.offset, Vector2(c) + nav.offset): cut[[a, c]] = true
	for i in doors.size(): doors[i].open = was[i]

func nav_wall(c: Vector2i, solid: bool) -> void: for g: AStarGrid2D in [nav, detour]: g.set_point_solid(c, solid)

func fits(a: Vector2, b: Vector2) -> bool:   # 感染者的身體從 a 走到隔壁格的 b 過不過得去：擦到邊會滑開，頂住就是過不去
	if bare(a, b): return true
	for i in 60:
		if a.distance_to(b) < 0.2: return true   # 跟 foe.gd 的 follow 一樣：這麼近就算到了
		var p := move(a, (b - a).limit_length(0.05), Foe.RADIUS)
		if p.distance_to(a) < 0.005: return false
		a = p
	return false

func bare(a: Vector2, b: Vector2) -> bool:   # 沿直線走過去，身體不會碰到家具
	var n := ceili(a.distance_to(b) / 0.1)
	for i in range(1, n + 1):
		var p := a.lerp(b, float(i) / n)
		for y in range(floori(p.y - 0.2), floori(p.y + 0.2) + 1):
			for x in range(floori(p.x - 0.2), floori(p.x + 0.2) + 1):
				if not inb(x, y): continue
				var f := furn[cell(x, y)]
				for k in range(0, f.size(), 4): if p.distance_to(Vector2(clampf(p.x, f[k], f[k + 2]), clampf(p.y, f[k + 1], f[k + 3]))) < 0.19: return false
	return true

func nav_solid(x: int, y: int) -> bool: return not inb(x, y) or nav.is_point_solid(Vector2i(x, y))

func way(a: Vector2, b: Vector2) -> PackedVector2Array:   # 感染者走的路：格子走得通，家具之間也擠得過去；找不到路是空的
	for g: AStarGrid2D in [nav, detour]:
		var p := route(a, b, g)
		var c := nav_near(a)
		var ok := true
		for q in p:
			ok = ok and not cut.has([c, Vector2i(q.floor())])
			c = Vector2i(q.floor())
		if ok: return p
	return PackedVector2Array()

func route(a: Vector2, b: Vector2, g: AStarGrid2D = nav) -> PackedVector2Array:   # 只看格子。不含起點那一格；找不到路是空的
	var s := nav_near(a)
	var t := nav_near(b)
	if nav_solid(t.x, t.y) or not inb(s.x, s.y): return PackedVector2Array()
	return g.get_point_path(s, t).slice(1)

func nav_near(p: Vector2) -> Vector2i:   # 站在算是擋住的格子（貼著家具）：改用旁邊最近的空格
	var c := Vector2i(p.floor())
	if not nav_solid(c.x, c.y): return c
	var best := c
	var bd := 9.0
	for v: Vector2i in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var q := c + v
		var l := (Vector2(q) + Vector2(0.5, 0.5)).distance_to(p)
		if not nav_solid(q.x, q.y) and l < bd:
			bd = l
			best = q
	return best

func walk_clear(a: Vector2, b: Vector2, r: float) -> bool:   # 用身體寬度檢查一段直線走不走得過去（看得到不代表走得過去）
	var n := ceili(a.distance_to(b) / 0.15)
	var t := Vector2i(b.floor())
	for i in range(1, n + 1):
		var p := a.lerp(b, float(i) / n)
		for o: Vector2 in [Vector2(r, r), Vector2(r, -r), Vector2(-r, r), Vector2(-r, -r)]:
			var c := Vector2i((p + o).floor())
			if c != t and nav_solid(c.x, c.y): return false
	return bare(a, b)

func lit(p: Vector2) -> bool:   # 亮處：本來就有燈，或營火、燒起來的地板照得到
	return inb(floori(p.x), floori(p.y)) and (d.lit[cell(floori(p.x), floori(p.y))] == 1 or camps.any(func(c): return c.on and c.at.distance_to(p) <= Needs.d.camp.lit and los(c.at, p)) or blazes.any(func(z): return z.at.distance_to(p) <= Needs.d.camp.lit and los(z.at, p)))

func foe_add(f: Foe) -> void:
	foes.append(f)
	add_child(f)

func tick(dt: float) -> void:
	for o in doors:
		if o.shake > 0.0:   # 被撞的門板晃一下
			o.shake -= dt
			o.leaf.rotation.z = randf_range(-0.04, 0.04) if o.shake > 0.0 else 0.0
		var t := 1.0 if o.open else 0.0
		if absf(o.a - t) < 0.001: continue
		o.a = o.a + (t - o.a) * minf(1.0, dt * 8.0) if o.open else maxf(0.0, o.a - dt * (6.2 - 4.5 * o.a))   # 關門：越甩越快，0.29 秒撞上門框，剛好是「碰」那一聲
		pose_door(o)
	for s in spots: s.glint.tick(dt)

func look(me: Player, dt: float) -> void:   # 亮光、地上的東西：看得到才畫
	for s in spots: s.glint.seen = not s.done and Fog.can_see(self, me.at, me.dir, s.see)
	for g in ground: g.node.tick(dt, Fog.can_see(self, me.at, me.dir, g.at))

# ---------------- 窗玻璃、樓梯、調查點 ----------------
func build_windows() -> void:
	for p: Dictionary in d.panes:
		var mi := MeshInstance3D.new()
		panes[cell(int(p.x), int(p.y))] = {"i": panes.size(), "c": Vector2(p.x + 0.5, p.y + 0.5), "at": Vector2(p.ix, p.iz), "rot": p.rot, "hp": 12.0, "broken": false, "node": mi}
		var q := QuadMesh.new()
		q.size = Vector2(0.94, 1.36 * U)
		mi.mesh = q
		mi.material_override = Mats.glass
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position = Vector3(p.x + 0.5, 1.54 * U, p.y + 0.5)
		mi.rotation.y = p.rot if sin(p.rot) + cos(p.rot) > 0.0 else p.rot + PI   # 正面朝鏡頭：半透明疊圖只畫正面
		add_child(mi)

static func num(fid: String) -> int: return int(fid.trim_prefix("hotel_"))   # hotel_3f → 3

func build_objects() -> void:
	for o: Dictionary in d.objects:
		var at := Vector2(o.x - 0.5, o.y - 0.5)
		match o.kind:
			"spawn": spawn = at
			"bed", "sofa", "sink":
				var it := {"name": o.name, "rect": o.get("rect", [o.x - 1, o.y - 1, o.x - 1 + o.get("w", 1), o.y - 1 + o.get("h", 1)])}
				if o.kind != "sink":
					it.bed = o.kind == "bed"
					it.merge({"model": o.model, "to": o.head if it.bed else o.face})   # 哪一款、床頭（沙發是靠背）朝哪邊：躺下時用（lie.gd）
				(sinks if o.kind == "sink" else beds).append(it)
			"exit":
				exit_at = at
				var r := MeshInstance3D.new()
				var t := TorusMesh.new()
				t.inner_radius = 0.7
				t.outer_radius = 0.82
				t.rings = 32
				t.ring_segments = 4
				r.mesh = t
				r.scale.y = 0.05
				r.position = Vector3(at.x, 0.03, at.y)
				r.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				r.material_override = Mats.make("overlay", {"u_col": Color(0.47, 0.9, 0.59, 0.8), "u_pulse": 0.7}, 106)
				add_child(r)
			"stairs":
				var q: Array = o.get("rect", [o.x - 1, o.y - 1, o.x - 1 + o.w, o.y - 1 + o.h])
				var s := {"name": o.name, "to": o.get("targetFloor", ""), "arrive": Vector2(o.get("arrivalX", 0) - 0.5, o.get("arrivalY", 0) - 0.5), "block": o.get("blockText", ""), "one_way": o.get("oneWayText", ""), "rect": q, "at": at}
				var mid := Vector2((q[0] + q[2]) / 2.0, (q[1] + q[3]) / 2.0)
				for f: Vector2 in [Vector2(mid.x, q[3] + 0.3), Vector2(mid.x, q[1] - 0.3), Vector2(q[2] + 0.3, mid.y), Vector2(q[0] - 0.3, mid.y)]:
					if roomy(f):   # 樓梯本身擋住，目標點放在樓梯口前面
						s.at = f
						break
				stairs.append(s)
	for q: Dictionary in d.spots:
		var ob: Dictionary = d.objects[int(q.o)]
		var g := Glint.new(Vector3(q.at[0], q.at[1], q.at[2]), q.near, q.gp)
		add_child(g)
		spots.append({"i": spots.size(), "ob": ob, "name": ob.name, "text": ob.get("text", ""), "from": Vector2(q.from[0], q.from[1]), "see": Vector2(q.see[0], q.see[1]), "done": false, "glint": g})

# ---------------- 搜過的點、地上的東西（只透過這幾個函式改） ----------------
func mark_spot(i: int, by := "") -> bool:   # 搜過了。已經被搜過就回傳 false。by：連線時是誰
	if spots[i].done: return false
	spots[i].done = true
	changed.emit(["spot", i, by])
	return true

func sink_near(p: Vector2) -> Dictionary: return beside(p, sinks)
func bed_near(p: Vector2) -> Dictionary: return beside(p, beds)   # 身邊可以休息的地方：床優先，再來沙發 {dist, ref}
func beside(p: Vector2, list: Array[Dictionary]) -> Dictionary:
	var best := {}
	for b in list:
		var n := Vector2(clampf(p.x, b.rect[0], b.rect[2]), clampf(p.y, b.rect[1], b.rect[3]))
		var l := p.distance_to(n)
		if l > 1.0 or not reachable(p, n): continue
		var up: int = int(b.get("bed", false)) - int(best.ref.get("bed", false)) if not best.is_empty() else 1
		if up > 0 or (up == 0 and l < best.dist): best = {"dist": l, "ref": b}
	return best

# ---------------- 營火 ----------------
func camp_add(c: Dictionary) -> void:
	c.merge({"on": false, "lure": 0.0, "node": Camp.new(c.at)})
	c.node.burn(false)
	add_child(c.node)
	camps.append(c)
	changed.emit(["camp", c.at, c.until])

func camp_burn(c: Dictionary, until: float) -> void:   # 添柴
	c.until = until
	changed.emit(["burn", camps.find_custom(func(o): return is_same(o, c)), until])

func camp_near(p: Vector2, r: float) -> Dictionary:
	var best := {}
	for c in camps: if c.at.distance_to(p) <= r and (best.is_empty() or c.at.distance_to(p) < best.at.distance_to(p)): best = c
	return best

func warm(p: Vector2) -> bool: return camps.any(func(c): return c.on and c.at.distance_to(p) <= Needs.d.camp.warm)

func camp_tick(b: Battle) -> void:   # 火光會把看得到火的感染者引過來
	for c in camps:
		var on: bool = c.until > b.now
		if on != c.on:
			c.on = on
			c.node.burn(on)
			if not on: b.near_say(c.at, 8.0, "營火熄了。", Color("c8b898"))
		if not on or b.now < c.lure: continue
		c.lure = b.now + Needs.d.camp.lureEvery
		for f in foes: if not f.dead and f.at.distance_to(c.at) <= Needs.d.camp.lure and los(c.at, f.at): f.hear(c.at, Needs.d.camp.lure / f.t.hear)

# ---------------- 燃燒瓶的火 ----------------
func blaze_add(p: Vector2) -> Blaze:
	var z := Blaze.new(p, self)
	add_child(z)
	blazes.append(z)
	changed.emit(["fire", p])
	return z

func blaze_put(p: Vector2, t: float) -> void:   # 已經燒了 t 秒的火：火還在燒時才加入的隊友
	var z := blaze_add(p)
	z.t = t
	z.tick(0.0)

func douse() -> void:   # 全部熄掉：離開這一層
	for z in blazes: z.queue_free()
	blazes.clear()
	for f in foes: f.burn = 0.0

func ground_add(g: Dictionary) -> void:
	if not g.has("gid"): g.gid = gid
	gid = maxi(gid, g.gid + 1)
	g.node = Drop.new(g.id, g.at)
	add_child(g.node)
	ground.append(g)
	changed.emit(["put", g.gid, g.id, g.n, g.mag, g.at, g.st])

func ground_find(i: int) -> Dictionary:
	for g in ground: if g.gid == i: return g
	return {}

func ground_remove(i: int, by := "") -> Dictionary:   # 拿走。已經不在就回傳空的
	var g := ground_find(i)
	if g.is_empty(): return g
	ground.remove_at(ground.find_custom(func(o): return o.gid == i))
	g.node.queue_free()
	g.erase("node")
	changed.emit(["gone", i, by])
	return g

func apply(m: Array) -> void:   # 隊友那邊：照房主送來的改（changed 送出來的那幾種）
	match m[0]:
		"door": if doors[m[1]].open != m[2]: set_door(doors[m[1]], m[2])
		"wreck": if not doors[m[1]].broken: break_door(doors[m[1]])
		"crack": if not doors[m[1]].cracked: crack_door(doors[m[1]])
		"pane": if not panes.values()[m[1]].broken: break_pane(panes.values()[m[1]])
		"spot": mark_spot(m[1])
		"put": if ground_find(m[1]).is_empty(): ground_add({"gid": m[1], "id": m[2], "n": m[3], "mag": m[4], "at": m[5], "st": m[6]})
		"gone": ground_remove(m[1])
		"camp": camp_add({"at": m[1], "until": m[2]})
		"burn": if m[1] < camps.size(): camp_burn(camps[m[1]], m[2])
		"fire": blaze_add(m[1])

# ---------------- 存檔 ----------------
func pack(seen := true) -> Dictionary:   # seen：連同看過的地方（存檔要，送給隊友不用）
	var o := {
		"sd": "".join(spots.map(func(s): return "1" if s.done else "0")),
		"dr": "".join(doors.map(func(o): return "2" if o.broken else "1" if o.open else "3" if o.cracked else "0")),
		"dh": doors.map(func(o): return roundi(o.hp)),
		"pn": "".join(panes.values().map(func(p): return "1" if p.broken else "0")),
		"z": foes.map(func(f): return f.pack()),
		"gi": ground.map(func(g): return [g.gid, g.id, g.n, g.mag, g.at.x, g.at.y, g.st]),
		"camp": camps.map(func(c): return [c.at.x, c.at.y, c.until]),
	}
	if seen: o.seen = fog.pack()
	else: o.fire = blazes.map(func(z): return [z.at.x, z.at.y, z.t])   # 地上的火不存檔，只送給隊友
	return o

func unpack(o: Dictionary) -> void:   # 剛建好的、已經玩過一陣子的都可以蓋上去（連線時隊友每次換樓層都會收到一份）
	douse()
	var sd: String = o.get("sd", "")
	var dr: String = o.get("dr", "")
	for i in mini(sd.length(), spots.size()): spots[i].done = sd[i] == "1"
	var dh: Array = o.get("dh", [])
	for i in mini(dr.length(), doors.size()):
		var q := doors[i]
		if i < dh.size(): q.hp = float(dh[i])
		if q.broken: continue
		if dr[i] == "2": break_door(q)
		else: set_door(q, dr[i] == "1")
		if dr[i] == "3" and not q.cracked: crack_door(q)
		q.a = 1.0 if q.open else 0.0
		pose_door(q)
	var pn: String = o.get("pn", "")
	for p: Dictionary in panes.values(): if p.i < pn.length() and pn[p.i] == "1" and not p.broken: break_pane(p)
	if o.has("z"):   # 第 2 段的存檔沒有感染者：照地圖原本的位置生成
		for f in foes: f.queue_free()
		foes.clear()
		for a: Array in o.z: foe_add(Foe.unpack(a))
	for i: int in ground.map(func(g): return g.gid): ground_remove(i)
	for c in camps: c.node.queue_free()
	camps.clear()
	for a: Array in o.get("gi", []):
		if Items.has(a[1]): ground_add({"gid": int(a[0]), "id": a[1], "n": int(a[2]), "mag": int(a[3]), "at": Vector2(a[4], a[5]), "st": a[6]})
	for a: Array in o.get("camp", []): camp_add({"at": Vector2(a[0], a[1]), "until": a[2]})
	for a: Array in o.get("fire", []): blaze_put(Vector2(a[0], a[1]), a[2])
	if o.has("seen"): fog.unpack(o.seen)
