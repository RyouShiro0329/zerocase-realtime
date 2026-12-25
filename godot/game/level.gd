class_name Level
extends Node3D
# 一層樓：模型、門窗、調查點，以及「哪裡會擋人、哪裡擋視線」。
# 資料由 tools/pack 從舊版的 world.js 讀出來（pack/<樓層>.scn）；碰撞與視線的規則照舊版 main.js 的 collide、roomy 與 world.js 的 los。
# 單位：1＝1 格＝1.9 公尺，跟舊版相同，所有數字可以直接對照。座標用 Vector2(x, z)。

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
var beds: Array[Dictionary] = []            # 可以休息的地方：床、沙發 {name, bed, rect}
var exit_at := Vector2.INF
var spawn := Vector2.INF
var occ: PackedByteArray
var occ_tex: ImageTexture
var fog: Fog
var ground: Array[Dictionary] = []          # 地上的東西：{gid, id, n, mag, at, st, node}
var glass := {}                             # 有玻璃的格子：看得穿，但手伸不過去
static var gid := 1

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
	fog = Fog.new(self)
	add_child(fog)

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
	if not los(a, b): return false
	var n := ceili(a.distance_to(b) / 0.06)
	for i in range(1, n):
		var p := a.lerp(b, float(i) / n)
		var c := cell(floori(p.x), floori(p.y))
		var q: PackedFloat32Array = walls[c] if glass.has(c) else door_at[c].wall if door_at.has(c) and not door_at[c].open else PackedFloat32Array()
		for k in range(0, q.size(), 4): if p.x > q[k] and p.x < q[k + 2] and p.y > q[k + 1] and p.y < q[k + 3]: return false
	return true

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
		var o := {"i": doors.size(), "ob": ob, "x": int(q.x), "y": int(q.y), "at": Vector2(q.x + 0.5, q.y + 0.5), "wall": PackedFloat32Array(q.wall), "open": ob.get("state", "") == "open", "locked": ob.get("locked", false), "look": q.look, "name": ob.get("name", "門"), "a": 0.0}
		var nr: Array = ob.get("near", [])   # 門前面有大東西擋著時，站在這一點附近就能查看
		o.near = Vector2(nr[0], nr[1]) if nr.size() == 2 else o.at
		o.a = 1.0 if o.open else 0.0
		doors.append(o)
		door_at[cell(o.x, o.y)] = o
		var g := Node3D.new()
		g.position = Vector3(o.at.x, 0, o.at.y)
		if not q.horiz: g.rotation.y = PI / 2
		add_child(g)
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

# 開關門只走這裡（以後連線由房主呼叫）
func set_door(o: Dictionary, open: bool) -> void:
	o.open = open
	paint(o.wall, 255 if opaque_door(o) else 0)
	occ_tex.update(occ_image())

func tick(dt: float) -> void:
	for o in doors:
		var t := 1.0 if o.open else 0.0
		if absf(o.a - t) < 0.001: continue
		o.a += (t - o.a) * minf(1.0, dt * 8.0)
		pose_door(o)
	for s in spots: s.glint.tick(dt)

func look(me: Player, dt: float) -> void:   # 亮光、地上的東西：看得到才畫
	for s in spots: s.glint.seen = not s.done and Fog.can_see(self, me.at, me.dir, s.see)
	for g in ground: g.node.tick(dt, Fog.can_see(self, me.at, me.dir, g.at))

# ---------------- 窗玻璃、樓梯、調查點 ----------------
func build_windows() -> void:
	for p: Dictionary in d.panes:
		glass[cell(int(p.x), int(p.y))] = true
		var mi := MeshInstance3D.new()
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
			"bed", "sofa": beds.append({"name": o.name, "bed": o.kind == "bed", "rect": o.get("rect", [o.x - 1, o.y - 1, o.x - 1 + o.get("w", 1), o.y - 1 + o.get("h", 1)])})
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

# ---------------- 搜過的點、地上的東西（只透過這幾個函式改；以後連線由房主呼叫） ----------------
func mark_spot(i: int) -> bool:   # 搜過了。已經被搜過就回傳 false
	if spots[i].done: return false
	spots[i].done = true
	return true

func bed_near(p: Vector2) -> Dictionary:   # 身邊可以休息的地方：床優先，再來沙發 {dist, ref}
	var best := {}
	for b in beds:
		var n := Vector2(clampf(p.x, b.rect[0], b.rect[2]), clampf(p.y, b.rect[1], b.rect[3]))
		var l := p.distance_to(n)
		if l > 1.0 or not reachable(p, n): continue
		if best.is_empty() or (b.bed and not best.ref.bed) or (b.bed == best.ref.bed and l < best.dist): best = {"dist": l, "ref": b}
	return best

func ground_add(g: Dictionary) -> void:
	if not g.has("gid"): g.gid = gid
	gid = maxi(gid, g.gid + 1)
	g.node = Drop.new(g.id, g.at)
	add_child(g.node)
	ground.append(g)

func ground_find(i: int) -> Dictionary:
	for g in ground: if g.gid == i: return g
	return {}

func ground_remove(i: int) -> Dictionary:   # 拿走。已經不在就回傳空的
	var g := ground_find(i)
	if g.is_empty(): return g
	ground.remove_at(ground.find_custom(func(o): return o.gid == i))
	g.node.queue_free()
	g.erase("node")
	return g

# ---------------- 存檔 ----------------
func pack() -> Dictionary:
	return {
		"sd": "".join(spots.map(func(s): return "1" if s.done else "0")),
		"dr": "".join(doors.map(func(o): return "1" if o.open else "0")),
		"gi": ground.map(func(g): return [g.gid, g.id, g.n, g.mag, g.at.x, g.at.y, g.st]),
		"seen": fog.pack(),
	}

func unpack(o: Dictionary) -> void:
	var sd: String = o.get("sd", "")
	var dr: String = o.get("dr", "")
	for i in mini(sd.length(), spots.size()): spots[i].done = sd[i] == "1"
	for i in mini(dr.length(), doors.size()):
		doors[i].open = dr[i] == "1"
		doors[i].a = 1.0 if doors[i].open else 0.0
		paint(doors[i].wall, 255 if opaque_door(doors[i]) else 0)
		pose_door(doors[i])
	occ_tex.update(occ_image())
	for a: Array in o.get("gi", []):
		if Items.has(a[1]): ground_add({"gid": int(a[0]), "id": a[1], "n": int(a[2]), "mag": int(a[3]), "at": Vector2(a[4], a[5]), "st": a[6]})
	fog.unpack(o.get("seen", ""))
