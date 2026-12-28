class_name Rig
extends Node3D
# 人物：把模型綁到動作檔的骨架上、播動作，再把手接到槍上（照 src/body.js 的 attachBody、updateBody）。麥琪、隊友、感染者共用。
# 座標：下面說的「模型空間」＝模型原點在腳下、面向 +z、左手在 +x，還沒縮放。
const BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]   # 模型裡骨頭編號的順序
const HEIGHT := 1.8
const SWING := [[Vector3(-0.3, 1.5, 0.12), Vector3(-0.35, 0.85, 0.1)], [Vector3(-0.1, 1.35, 0.42), Vector3(0.1, 0.35, 0.93)], [Vector3(0.08, 1.08, 0.4), Vector3(0.7, -0.4, 0.5)]]   # 揮近戰：舉起、砸中、收勢（位置、方向）
const STAB := [[Vector3(-0.22, 1.12, -0.06), Vector3(0.08, 0.02, 1)], [Vector3(-0.06, 1.2, 0.5), Vector3(0.02, 0.0, 1)], [Vector3(-0.2, 1.1, 0.12), Vector3(0.1, -0.1, 1)]]   # 用刺的：往後拉、刺出去、收回來
const POLE := [[-0.24, 0.98, 0.16], [0.12, 0.72, 0.68]]   # 矛沒在打的時候：單手拿著，矛頭朝上，不會插進地板
const TOSS := [[-0.24, 1.06, 0.26], [0, 0.95, 0.3]]   # 準備要丟的東西：瓶口朝上拿在腰前面
const BOW := {"aimb": [[0.04, 1.45, 0.5], [0, 0.14, 1]], "nock": [[0.08, 1.14, 0.34], [0.35, -0.3, 0.85]], "lowb": [[0.27, 0.88, 0.12], [0, -0.75, 0.66]]}   # 弓、彈弓：左手拿著；瞄準時往前推，搭箭時收到胸前
static var skins := {}           # 模型 → 綁定（同一種模型共用）
static var held := {}            # 武器 → 模型
var model: Node3D
var skel: Skeleton3D
var ap: AnimationPlayer
var S: Transform3D               # 骨架 → 模型空間
var bone := {}                   # 骨頭名稱 → 編號
var cur := ""
var sp := 0.0                    # 平順化的速度：走、跑的切換標準不同，速度抖動時動作才不會一直從頭播
var run_f := 0.0
var run := false
var phase := 0.0
var gun := MeshInstance3D.new()
var gun_id := ""
var cord: Array[MeshInstance3D] = []   # 弓弩的弦（兩段）和搭著的箭
var wick: MeshInstance3D         # 燃燒瓶點著的火
var grab := 0.0                  # 右手抓到弦上了幾成
var holds := {}                  # 拿槍的位置 → 相對上半身的 Transform3D
var hold := Transform3D.IDENTITY
var t := 0.0
var lie := []                    # 坐下、躺下的程度與動作（lie.gd）；站著時是空的

func _init(mesh_name := "maggie", dress := [], layer := 0) -> void:   # layer：麥琪與隊友才有，拿得了武器；自己不擋自己的手電筒（view.gd）
	var hero := mesh_name == "maggie"
	if hero: layer = View.HERO_LAYER
	model = load("res://pack/anims.scn").instantiate()
	add_child(model)
	skel = model.find_children("*", "Skeleton3D", true, false)[0]
	ap = model.find_children("*", "AnimationPlayer", true, false)[0]
	ap.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL   # 自己推進：動作播完才接手，不然會被蓋掉；看不到的人也不用算
	for i in skel.get_bone_count(): bone[skel.get_bone_name(i)] = i
	S = Transform3D.IDENTITY
	var nd: Node3D = skel
	while nd != model:
		S = nd.transform * S
		nd = nd.get_parent()
	var inv := S.affine_inverse()
	model.scale = Vector3.ONE * HEIGHT * 0.5 / (rest("Head").y + 0.24)
	var arm_y := rest("upperarm_l").y
	var mesh: ArrayMesh = load("res://pack/%s.res" % mesh_name)
	var joints: Dictionary = mesh.get_meta("joints")
	for i in skel.get_bone_count():   # 骨架的關節移到這個模型的關節位置（父骨頭一定排在前面）
		var bn := skel.get_bone_name(i)
		if bn == "pelvis" or not joints.has(bn): continue
		var j: Array = joints[bn]
		var r := skel.get_bone_rest(i)
		r.origin = skel.get_bone_global_rest(skel.get_bone_parent(i)).affine_inverse() * (inv * Vector3(j[0], j[1], j[2]))
		skel.set_bone_rest(i, r)
		skel.set_bone_pose_position(i, r.origin)
	if not skins.has(mesh_name):
		var skin := Skin.new()
		var G: Array = mesh.get_meta("binds", [])   # 模型不是 T 字的：每根骨頭先把頂點擺成 T 字
		for i in BONES.size(): skin.add_named_bind(BONES[i], skel.get_bone_global_rest(bone[BONES[i]]).affine_inverse() * inv * (G[i] if G else Transform3D.IDENTITY))
		skins[mesh_name] = skin
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = Mats.make("hero", {"u_skin": load("res://pack/maggie-skin.res")}, 1, null, Mats.HERO) if hero else Mats.body(dress, layer > 0)
	mi.skin = skins[mesh_name]
	skel.add_child(mi)
	mi.skeleton = NodePath("..")
	if layer > 0:
		mi.layers = layer
		add_to_group("heroes")   # lens.gd 用螢幕原本的解析度畫
		gun.layers = layer
		gun.material_override = Mats.held
		model.add_child(gun)
		wick = Blaze.tongue(Vector3.ZERO, 0.22)
		wick.visible = false
		model.add_child(wick)
		for i in 3:
			var c := MeshInstance3D.new()
			c.layers = layer
			c.material_override = Mats.held
			cord.append(c)
			gun.add_child(c)
		var back := rigid(S * skel.get_bone_global_rest(bone.spine_03)).affine_inverse()
		var all: Dictionary = Foe.d.hold.merged({"pole": POLE, "toss": TOSS}).merged(BOW)
		for k: String in all:
			var h: Array = all[k]
			holds[k] = back * pose(Vector3(h[0][0], h[0][1] + rest("upperarm_l").y - arm_y, h[0][2]), Vector3(h[1][0], h[1][1], h[1][2]))
		hold = holds.low
	play("Idle_Loop")
	ap.advance(0.0)

# ---------------- 小工具 ----------------
func rest(b: String) -> Vector3: return (S * skel.get_bone_global_rest(bone[b])).origin
func at(b: String) -> Vector3: return S * skel.get_bone_global_pose(bone[b]).origin   # 關節現在在模型空間的哪裡
static func rigid(x: Transform3D) -> Transform3D: return Transform3D(x.basis.orthonormalized(), x.origin)
static func pose(p: Vector3, d: Vector3) -> Transform3D: return Transform3D(Basis(Quaternion(Vector3.BACK, d.normalized())), p)

func play(anim: String, k := 1.0) -> void:
	if cur != anim:
		cur = anim
		ap.play(anim, 0.15)
	ap.speed_scale = k

func turn(b: String, q: Quaternion) -> void:   # 讓骨頭在模型空間裡多轉 q
	var i: int = bone[b]
	var p := (S.basis * skel.get_bone_global_pose(skel.get_bone_parent(i)).basis).get_rotation_quaternion()
	skel.set_bone_pose_rotation(i, p.inverse() * q * p * skel.get_bone_pose_rotation(i))

func reach(side: String, to: Vector3, pole: Vector3) -> void:   # 兩節手臂：讓手碰到 to，手肘往 pole 折
	var a := at("upperarm_" + side)
	var e := at("lowerarm_" + side)
	var h := at("hand_" + side)
	var l1 := a.distance_to(e)
	var l2 := e.distance_to(h)
	var l := clampf(a.distance_to(to), l1 * 0.2, (l1 + l2) * 0.995)
	var v := a.direction_to(to)
	var k := (l1 * l1 - l2 * l2 + l * l) / (2.0 * l)
	var up := (v * k + (pole - v * pole.dot(v)).normalized() * sqrt(maxf(0.0, l1 * l1 - k * k))).normalized()
	turn("upperarm_" + side, Quaternion(a.direction_to(e), up))
	e = at("lowerarm_" + side)
	turn("lowerarm_" + side, Quaternion(e.direction_to(at("hand_" + side)), e.direction_to(a + v * l)))

# 走路、跑步的動作：速度先平順化，切換標準不同才不會一直從頭播
func gait(dt: float, speed: float, want_run: bool, sneak: bool, still: String, stride: float) -> void:
	sp += (speed - sp) * minf(1.0, dt * 10.0)
	var v := maxf(sp, 0.06) if speed > 0.05 else sp
	run_f += ((1.0 if want_run else 0.0) - run_f) * minf(1.0, dt * 10.0)
	run = run_f > 0.7 if run else run_f > 0.9
	if v <= 0.05: play("Crouch_Idle_Loop" if sneak else still)
	elif sneak: play("Crouch_Fwd_Loop", clampf(v / stride, 0.5, 1.8))
	elif run: play("Jog_Fwd_Loop", clampf(v / 1.6, 0.75, 1.6))
	else: play("Walk_Loop", clampf(v / stride, 0.5, 1.8))

# ---------------- 麥琪 ----------------
func hero_tick(dt: float, me: Player) -> void:
	t += dt
	var a := me.arms
	var v := me.vit
	if v.dead:
		lie = []
		gun.visible = false
		wick.visible = false
		if cur != "Death01": play("Death01")
		return ap.advance(dt)
	var id := a.bag.held() if a.bag.held() != "fists" else ""
	if held.is_empty():
		var r: Node = load("res://pack/held.scn").instantiate()
		for c: MeshInstance3D in r.get_children(): held[String(c.name)] = c.mesh
		r.free()
	if not held.has(id): id = ""
	if id != gun_id:
		gun_id = id
		gun.mesh = held.get(id)
		var of: Dictionary = Foe.d.guns.get(id, {})
		for i in 3: cord[i].mesh = held.get("cord" if i < 2 else of.shaft) if of.has("cord") else null
	var toss := Items.toss.has(id)
	gun.visible = id != "" and not (toss and (a.punch_t > 0.0 or a.cyc > 0.0 and a.bag.count(id) == 0))   # 剛丟出去，手是空的
	wick.visible = id == "molotov" and a.on and gun.visible
	var shoot: bool = Foe.d.guns.has(id)
	var aiming := a.on and shoot
	if not v.doing.is_empty(): play("Interact")
	elif id == "" and a.punch_t > 0.0: play("Punch_Jab")
	elif v.hurt_t > 0.35: play("Hit_Chest")
	else: gait(dt, me.speed, me.running, me.sneak, "Pistol_Aim_Neutral" if aiming else "Idle_Loop", 0.75)
	ap.advance(dt)
	if not lie.is_empty(): rest_pose()
	if id == "": return
	var short: bool = not shoot or Foe.d.guns[id].short
	var body := rigid(S * skel.get_bone_global_pose(bone.spine_03))
	var m: Dictionary = Items.melee.get(id, {})
	var pole: bool = m.get("cls", "") == "polearm"
	var bow: bool = shoot and Items.wpn[id].has("draw")   # 弓、彈弓：左手拿著，右手拉弦
	var want: Transform3D = holds.pole if pole else holds.toss if toss else holds.nock if bow and a.rel > 0.0 else holds[("aim" if aiming else "low") + ("b" if bow else "1" if short else "")]
	var k := 1.0 - exp(-dt * 14.0)
	var hit: bool = not shoot and (a.punch_t > 0.0 or a.on)
	if hit:   # 近戰：按著右搖桿先舉起來，放開從右上往左前砸下去；只打得到一隻的是用刺的
		var path := STAB if not toss and m.fall[1] == 0 else SWING
		var x := (1.0 - a.punch_t / 0.3) * 2.0 if a.punch_t > 0.0 else 0.0
		var i := mini(1, int(x))
		var f: float = x - i
		want = body.affine_inverse() * pose((path[i][0] as Vector3).lerp(path[i + 1][0], f), (path[i][1] as Vector3).normalized().slerp((path[i + 1][1] as Vector3).normalized(), f))
		if a.punch_t > 0.0: k = 1.0 - exp(-dt * 40.0)
	hold = Transform3D(Basis(hold.basis.get_rotation_quaternion().slerp(want.basis.get_rotation_quaternion(), k)), hold.origin.lerp(want.origin, k))
	var g := body * hold
	if not lie.is_empty(): g = g.interpolate_with(pose(Vector3(-0.06, 1.1 if short else 0.95, 0.17), Vector3(0.3, -0.95, 0.04)), lie[1])   # 睡覺：武器抱在胸前，槍口朝腳
	gun.transform = g * Transform3D(Basis.from_scale(Vector3(1.25, 1.25, 1.0) if shoot else Vector3.ONE), Vector3.ZERO)
	if wick.visible:   # 點著的布條
		wick.position = gun.transform * Vector3(0, 0, 0.26)
		wick.global_basis = View.FACING.scaled(Vector3.ONE * 0.22)
	var nock := string(a, Foe.d.guns[id]) if shoot and Foe.d.guns[id].has("cord") else Vector3.ZERO
	if bow:
		grab += ((1.0 if (a.rel > 0.0 or aiming and a.mag() > 0) and v.doing.is_empty() else 0.0) - grab) * (1.0 - exp(-dt * 18.0))
		reach("r", at("hand_r").lerp(gun.transform * (nock + Vector3(-0.02, 0, -0.03)), grab), Vector3(-1, -0.1, -0.5))
		if v.doing.is_empty(): reach("l", gun.transform * Vector3(0.01, -0.02, -0.05), Vector3(0.6, -1, -0.1))
		return
	reach("r", gun.transform * Vector3(0, -0.03 if shoot else 0.0, -0.07), Vector3(-0.5, -1, -0.4))
	if pole and hit and v.doing.is_empty(): reach("l", gun.transform * Vector3(0, 0, maxf(0.12, 0.46 - gun.transform.origin.z)), Vector3(0.5, -1, -0.3))   # 刺出去時左手在桿子上滑
	var rel := a.rel > 0.0
	if not shoot or not v.doing.is_empty() or (short and not aiming and not rel): return   # 用藥、單手拿短槍放低：左手照動作檔
	var fore: Array = Foe.d.guns[id].fore
	reach("l", gun.transform * (Vector3(0, -0.13 + sin(t * 8.33) * 0.025, -0.01 if short else 0.1) if rel else Vector3(fore[0] + 0.02, fore[1] - 0.02, fore[2] - 0.07)), Vector3(0.5, -1, -0.3))

func string(a: Arms, of: Dictionary) -> Vector3:   # 擺弦和箭，回傳弦的中間現在在哪裡（槍的座標）
	var g := a.w()
	var p: Array[Vector3] = [Vector3(of.cord[0][0], of.cord[0][1], of.cord[0][2]), Vector3(of.cord[1][0], of.cord[1][1], of.cord[1][2])]
	var m := (p[0] + p[1]) / 2.0
	m.z = lerpf(of.back[0], of.back[1], a.taut(g) if g.has("draw") else 1.0 if a.mag() > 0 else clampf(a.rel / a.reload_time(g), 0.0, 1.0))   # 十字弓：上好了就一直扣在後面
	for i in 2: cord[i].transform = pose(p[i], m - p[i]) * Transform3D(Basis.from_scale(Vector3(1, 1, p[i].distance_to(m))), Vector3.ZERO)
	cord[2].position = m
	cord[2].visible = a.mag() > 0
	return m

# ---------------- 坐下、躺下（lie.gd 把整個人擺到床上，這裡擺腿、手和頭） ----------------
func hip() -> Vector3: return model.scale * rest("pelvis")

func rest_pose() -> void:
	var a: float = lie[0]
	var b: float = lie[1]
	var sit := a * (1.0 - b)
	for n: String in ["pelvis", "spine_01", "spine_02", "thigh_l", "calf_l", "foot_l", "thigh_r", "calf_r", "foot_r"]:   # 先把身體擺直：站著的動作兩腳一前一後，躺下會有一隻沉進床裡。胸口照動作檔，看得出在呼吸
		skel.set_bone_pose_rotation(bone[n], skel.get_bone_pose_rotation(bone[n]).slerp(skel.get_bone_rest(bone[n]).basis.get_rotation_quaternion(), maxf(a, b)))
	for s: String in ["l", "r"]:
		var c: float = lie[2] * b * (1.0 if s == "l" else 0.8)   # 兩腿縮得不一樣多，才不像木頭人
		turn("thigh_" + s, Quaternion(Vector3.RIGHT, -(2.1 if lie[3] else 1.45) * sit - c))
		turn("calf_" + s, Quaternion(Vector3.RIGHT, (1.25 if lie[3] else 1.4) * sit + c * 1.9))
	turn("neck_01", Quaternion(Vector3.RIGHT, 0.35 * b + 0.15 * sit))
	turn("Head", Quaternion(Vector3.UP, 0.35 * b))
	reach("l", at("hand_l").lerp(Vector3(-0.02, 1.08, 0.17), b), Vector3(0.5, -1, -0.3))
	if gun_id == "": reach("r", at("hand_r").lerp(Vector3(0.03, 1.02, 0.18), b), Vector3(-0.5, -1, -0.3))

# ---------------- 感染者：上身前傾、歪頭，追人時雙手往前伸 ----------------
func lie_down() -> void:   # 讀檔時已經倒在地上
	play("Death01")
	ap.advance(9.0)
	t = 99.0

func foe_tick(dt: float, f: Foe) -> void:
	if f.dead:
		if t > 90.0: return   # 倒好了，不用再算
		play("Death01")
		ap.advance(dt)
		if f.dead_t > ap.current_animation_length + 0.3: t = 99.0
		return
	phase += f.speed * dt * 9.0
	if f.stag > 0.0: play("Hit_Chest")
	else: gait(dt, f.speed, f.running and f.speed > 0.9, false, "Idle_Loop", 0.55)
	ap.advance(dt)
	turn("spine_02", Quaternion(Vector3.RIGHT, 0.3 + 0.15 * run_f))   # 跑起來壓得更低
	turn("Head", Quaternion(Vector3(0.5, 0, 1).normalized(), 0.3))
	if f.state != "chase" and f.wind <= 0.0: return
	var s := sin(phase * 0.5) * (0.06 + 0.08 * run_f)
	var e := 0.12 if f.wind > 0.0 or not f.skill.is_empty() else 0.0
	reach("l", Vector3(0.16, 1.3 + s + e, 0.66 + e), Vector3(0.5, -1, -0.2))
	reach("r", Vector3(-0.16, 1.24 - s + e, 0.62 + e), Vector3(-0.5, -1, -0.2))
