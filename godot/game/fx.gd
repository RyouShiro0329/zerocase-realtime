class_name Fx
extends Node3D
# 打鬥的畫面：彈道、火光、血跡、瞄準線、近戰扇形、血條、感知箭頭（數字照 src/main.js 的 aimLine、senseDraw）。敵人招式不畫攻擊範圍（主人 2026-12-25）。
# 會動的東西每張畫面合成兩塊網格一次畫完：flat 會被牆擋住、top 永遠看得到。
const RED := Color("ff3948")
const FAN := 16
const ARROW := 60.0               # 箭每秒飛幾公尺
const MARKS := 60                 # 每層樓最多留幾灘
static var quads: Array[ArrayMesh] = []
var mesh := ArrayMesh.new()
var m_flat: ShaderMaterial
var m_top: ShaderMaterial
var fv := PackedVector3Array()
var fc := PackedColorArray()
var tv := PackedVector3Array()
var tc := PackedColorArray()
var shots: Array[Array] = []      # 彈道 [起點, 終點, 過了幾秒, 箭多長（0＝子彈）]
var lobs: Array[Dictionary] = []  # 飛在半空中的投擲物 {node, a, b, t, dur}
var cues: Array[Dictionary] = []  # 隔牆的聲音 {raw, a, t}
var flash := 0.0
var quake := 0.0
var now := 0.0
var mates: Array = []             # 連線的隊友：他們的手電筒照到的也算亮處

func _init() -> void:
	m_flat = Mats.make("fx", {}, Mats.FLAT)
	m_top = Mats.make("fx_top", {}, 115)
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.extra_cull_margin = 16384.0
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

# ---------------- 一次性的效果（Battle、Arms 呼叫） ----------------
func shake(v: float) -> void: quake = maxf(quake, v)
func tracer(a: Vector2, b: Vector2, fly := 0.0) -> void: shots.append([a, b, 0.0, fly])

static func arc(a: Vector2, b: Vector2, k: float) -> Vector3:   # 拋物線上的一點：從手的高度到地上
	var p := a.lerp(b, k)
	return Vector3(p.x, lerpf(1.0, 0.06, k) + (0.7 + 0.12 * a.distance_to(b)) * k * (1.0 - k), p.y)

func lob(id: String, a: Vector2, b: Vector2) -> void:   # 丟出去的東西在空中翻
	var n := Node3D.new()
	var m := MeshInstance3D.new()
	m.mesh = Rig.held.get(id)
	m.material_override = Mats.gun
	n.add_child(m)
	if id == "molotov":
		n.add_child(Blaze.tongue(Vector3(0, 0.1, 0), 0.34))
	add_child(n)
	lobs.append({"node": n, "body": m, "a": a, "b": b, "t": 0.0, "dur": Battle.fly_time(a, b)})
	n.visible = false

func muzzle(lv: Level, from: Vector2, v: Vector2) -> void:   # 貼牆開槍時火光不跑到牆後面
	var o := 0.5
	while o > 0.0 and not lv.los(from, from + v * (o + 0.1)): o -= 0.1
	flash = 34.0
	var p := from + v * o
	Mats.put("u_muz", Vector4(p.x, 0.8, p.y, flash))

func mark(lv: Level, kind: String, p: Vector2) -> void:   # 地上留下血跡（四種）或碎玻璃（兩種）
	if quads.is_empty():
		for i in 6:
			var a := []
			a.resize(Mesh.ARRAY_MAX)
			a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-0.5, 0, -0.5), Vector3(0.5, 0, -0.5), Vector3(0.5, 0, 0.5), Vector3(-0.5, 0, -0.5), Vector3(0.5, 0, 0.5), Vector3(-0.5, 0, 0.5)])
			a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
			a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(i, 0) / Vector2(6, 1), Vector2(i + 1, 0) / Vector2(6, 1), Vector2(i + 1, 1) / Vector2(6, 1), Vector2(i, 0) / Vector2(6, 1), Vector2(i + 1, 1) / Vector2(6, 1), Vector2(i, 1) / Vector2(6, 1)])
			var q := ArrayMesh.new()
			q.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
			quads.append(q)
	var m := MeshInstance3D.new()
	m.mesh = quads[randi() % 4 if kind == "blood" else 4 + randi() % 2]
	m.material_override = Mats.spot
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	m.position = Vector3(p.x, 0.006 + randf() * 0.004, p.y)
	m.rotation.y = randf() * TAU
	lv.add_child(m)
	lv.marks.append(m)
	if lv.marks.size() > MARKS: lv.marks.pop_front().queue_free()

func cue(lv: Level, me: Player, p: Vector2, r: float) -> bool:   # 牆後面有聲音：腳邊指個大概方向，故意歪一點
	var v := p - me.at
	var l := v.length()
	var S: Dictionary = Foe.d.sense
	if l < 0.05 or l > r * S.wall * me.stats.up("per") or me.vit.dead or lv.los(me.at, p): return false   # 回傳聽不聽得到
	var arc: float = S.arc / me.stats.up("per")
	for c in cues:
		if absf(angle_difference(c.raw, v.angle())) < arc:   # 同一個方向又有聲音：延長，不重新歪
			c.t = 0.0
			return true
	cues.append({"raw": v.angle(), "a": v.angle() + randf_range(-1.0, 1.0) * arc * S.jit, "t": 0.0})
	if cues.size() > 8: cues.pop_front()
	return true

func clear() -> void:   # 換樓層
	cues.clear()
	shots.clear()
	for q in lobs: q.node.queue_free()
	lobs.clear()

# ---------------- 每張畫面 ----------------
func tick(dt: float, lv: Level, me: Player, b: Battle, talk: bool) -> void:
	now += dt
	quake *= pow(0.02, dt)
	if flash > 0.0:
		flash = flash * pow(0.6, dt * 60.0) if flash > 0.1 else 0.0
		var u: Vector4 = Mats.shared.u_muz
		Mats.put("u_muz", Vector4(u.x, u.y, u.z, flash))
	var fires := []   # [在哪裡, 多亮]。只有一盞火光：離鏡頭最近的一堆營火、地上的火、著火的感染者照亮四周，會閃
	for c in lv.camps: if c.on: fires.append([c.at, 1.0])
	for z in lv.blazes: fires.append([z.at, z.glow()])
	for f in lv.foes: if f.burn > 0.0 and f.seen: fires.append([f.at, 0.6])
	fires.sort_custom(func(x, y): return x[0].distance_squared_to(me.at) < y[0].distance_squared_to(me.at))
	if not fires.is_empty(): Mats.put("u_fire", Vector4(fires[0][0].x, 0.7, fires[0][0].y, 12.0 * fires[0][1] * (0.75 + 0.18 * sin(now * 11.0) + 0.12 * sin(now * 23.0))))
	elif Mats.shared.get("u_fire", Vector4.ZERO).w > 0.0: Mats.put("u_fire", Vector4.ZERO)
	fv.clear()
	fc.clear()
	tv.clear()
	tc.clear()
	for i in range(shots.size() - 1, -1, -1):
		var s := shots[i]
		var end := 0.22
		if s[3] > 0.0:   # 箭、鋼珠：看得到它飛過去，到了停一下才不見
			var l: float = s[0].distance_to(s[1])
			var x := minf(l, s[2] * ARROW)
			end = l / ARROW + 0.12
			strip(false, s[0].move_toward(s[1], maxf(0.0, x - s[3])), s[0].move_toward(s[1], x), 0.75, 0.05, Color("b8a27a", 0.9))
		else: strip(false, s[0], s[1], 0.7, 0.06, Color(1.0, 0.847, 0.565, 1.0 - s[2] / end))
		s[2] += dt
		if s[2] > end: shots.remove_at(i)
	for i in range(lobs.size() - 1, -1, -1):
		var q := lobs[i]
		q.t += dt
		if q.t >= q.dur:
			q.node.queue_free()
			lobs.remove_at(i)
			continue
		q.node.visible = q.t >= Arms.STRIKE   # 手揮到前面才離手；落地的時間不變
		q.node.position = arc(q.a, q.b, maxf(0.0, q.t - Arms.STRIKE) / maxf(0.01, q.dur - Arms.STRIKE))
		q.body.rotation = Vector3(q.t * 11.0, (q.b - q.a).angle_to(Vector2.DOWN), 0.0)
	for f in lv.foes: if not f.dead: foe_marks(f, lv, me)
	for i in range(cues.size() - 1, -1, -1):
		cues[i].t += dt
		var k: float = 1.0 - cues[i].t / Foe.d.sense.cueT
		if k <= 0.0 or me.vit.dead: cues.remove_at(i)
		else: arrow(me.at, cues[i].a, 1.0, Color(0.604, 0.604, 0.604, 0.9 * k), 0.5 * k)
	if me == b.me and me.arms.on and me.arms.ready_ and not talk and not me.busy(): aim(me, b)
	mesh.clear_surfaces()
	for q: Array in [[fv, fc, m_flat], [tv, tc, m_top]]:
		if q[0].is_empty(): continue
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = q[0]
		a[Mesh.ARRAY_COLOR] = q[1]
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		mesh.surface_set_material(mesh.get_surface_count() - 1, q[2])

func foe_marks(f: Foe, lv: Level, me: Player) -> void:
	if not f.seen: return
	if f.hp < f.hp_max:
		var c := Vector3(f.at.x, 1.2, f.at.y)
		var k := clampf(float(f.hp) / f.hp_max, 0.0, 1.0)
		card(c, -0.31, 0.31, 0.0375, Color(0, 0, 0, 0.65))
		card(c, -0.29, -0.29 + 0.58 * k, 0.0225, Color(0.816, 0.188, 0.157, 0.95))
	var S: Dictionary = Foe.d.sense   # 紅色箭頭：站在暗處、站著不動的，要更近才感覺得到
	var l := me.at.distance_to(f.at)
	var bright := lv.lit(f.at) or (me.light and l <= 13.0 and me.dir.dot(f.at - me.at) >= l * cos(0.42)) or mates.any(func(m): return m.shines(f.at))
	if l <= S.range * me.stats.up("per") * (1.0 if bright else S.dark) * (1.0 if f.speed > S.stillSpd else S.still): arrow(me.at, me.at.angle_to_point(f.at), 0.7, Color(RED, 0.95), 0.55)

func aim(me: Player, b: Battle) -> void:
	var a := me.arms
	var g := a.w()
	if a.bag.hand == "throw": return landing(a)
	if g.is_empty():
		var m := a.m()   # 近戰：畫出打得到的扇形，感染者的身體碰到就算
		var s := deg_to_rad(m.arc)
		for i in FAN:
			tri(false, [me.at, me.at + a.dir.rotated(lerpf(-s, s, float(i) / FAN)) * m.reach, me.at + a.dir.rotated(lerpf(-s, s, float(i + 1) / FAN)) * m.reach], 0.05, Color(1.0, 0.314, 0.251, 0.22))
		return
	var s := a.spread(g)
	var k := a.tight(g)
	var r := clampf(b.ray(me.at, a.dir, 26.0, []).t, 1.2, 3.4)
	for e: float in [-s, s]: strip(true, me.at + a.dir.rotated(e) * 0.45, me.at + a.dir.rotated(e) * r, 0.72, 0.04, Color(1, 1, 1, 1.0 if k >= 1.0 else 0.8))
	if "laser" in a.bag.mods.get(a.bag.firearm, {}).values():   # 雷射瞄準器：一條紅線到打得到的地方
		var h := b.ray(me.at, a.dir, 26.0, [])
		strip(true, me.at + a.dir * 0.5, h.at, 0.72, 0.022, Color(Color("ff2010") if h.foe else Color("ff8060"), 0.7))
	if a.tgt == null or k < 1.0 or g.pel != 1: return
	var c := Vector3(a.tgt.at.x, 0.8, a.tgt.at.y)   # 合完了：這一槍打中就是爆頭
	var gold := Color("ffd23a")
	for i in 20: ring(c, TAU * i / 20, TAU * (i + 1) / 20, 0.135, 0.178, gold)
	for i in 4: ring(c, TAU * i / 4 - 0.08, TAU * i / 4 + 0.08, 0.12, 0.3, gold)

func landing(a: Arms) -> void:   # 投擲：拋物線、會落在哪裡；對準感染者時變黃色
	if a.bag.toss == "" or a.bag.count(a.bag.toss) == 0: return
	var p := a.landing()
	var c := Color("ffd23a") if a.tgt else Color("ff9a5a") if Items.toss[a.bag.toss].has("fire") else Color(1, 1, 1)
	var r := 0.5 if Items.toss[a.bag.toss].has("fire") else 0.26
	for i in 28:
		var u := Vector2.from_angle(TAU * i / 28.0)
		var w := Vector2.from_angle(TAU * (i + 0.7) / 28.0)
		tri(true, [p + u * r, p + w * r, p + w * (r - 0.05)], 0.05, Color(c, 0.9))
		tri(true, [p + u * r, p + w * (r - 0.05), p + u * (r - 0.05)], 0.05, Color(c, 0.9))
	var n := maxi(6, roundi(a.me.at.distance_to(p) * 4.0))
	for i in range(1, n):   # 虛線：一點一點
		var q := arc(a.me.at, p, float(i) / n)
		var s := 0.026
		for d: Vector3 in [-View.FACING.x - View.FACING.y, View.FACING.x - View.FACING.y, View.FACING.x + View.FACING.y, -View.FACING.x - View.FACING.y, View.FACING.x + View.FACING.y, -View.FACING.x + View.FACING.y]: face(q + d * s, Color(c, 0.75))

# ---------------- 畫形狀 ----------------
func tri(top: bool, p: Array, y: float, c: Color) -> void:
	for q: Vector2 in p:
		(tv if top else fv).append(Vector3(q.x, y, q.y))
		(tc if top else fc).append(c)

func strip(top: bool, a: Vector2, b: Vector2, y: float, w: float, c: Color) -> void:   # 平躺的長條
	var n := (b - a).orthogonal().normalized() * w / 2.0
	tri(top, [a + n, a - n, b + n, b + n, a - n, b - n], y, c)

func arrow(at: Vector2, ang: float, r: float, c: Color, dark: float) -> void:   # 腳邊的 V 形箭頭
	var v := Vector2.from_angle(ang)
	var o := at + v * r
	for e: Array in [[1.3, Color(0, 0, 0, dark), 0.038], [1.0, c, 0.04]]:
		var f: Vector2 = v * 0.26 * e[0]
		var s: Vector2 = v.orthogonal() * 0.22 * e[0]
		tri(true, [o - f * 0.5 - s * 0.5, o + f * 0.5, o - f * 0.25, o - f * 0.25, o + f * 0.5, o - f * 0.5 + s * 0.5], e[2], e[1])

func face(p: Vector3, c: Color) -> void:
	tv.append(p)
	tc.append(c)

func card(c: Vector3, x0: float, x1: float, h: float, col: Color) -> void:   # 面向鏡頭的長方形
	var r := View.FACING.x
	var u := View.FACING.y * h
	for q: Vector3 in [r * x0 - u, r * x1 - u, r * x1 + u, r * x0 - u, r * x1 + u, r * x0 + u]: face(c + q, col)

func ring(c: Vector3, a0: float, a1: float, r0: float, r1: float, col: Color) -> void:   # 面向鏡頭的一段圓環
	var p := func(a: float, r: float) -> Vector3: return c + (View.FACING.x * cos(a) + View.FACING.y * sin(a)) * r
	for q: Vector3 in [p.call(a0, r0), p.call(a0, r1), p.call(a1, r1), p.call(a0, r0), p.call(a1, r1), p.call(a1, r0)]: face(q, col)
