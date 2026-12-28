class_name Rig
extends Node3D
# 人物：把模型綁到動作檔的骨架上、播動作，再把手接到槍上（照 src/body.js 的 attachBody、updateBody）。麥琪、隊友、感染者共用。
# 座標：下面說的「模型空間」＝模型原點在腳下、面向 +z、左手在 +x，還沒縮放。
const BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]   # 模型裡骨頭編號的順序
const HEIGHT := 1.8
const SWING := [[Vector3(-0.3, 1.5, 0.12), Vector3(-0.35, 0.85, 0.1)], [Vector3(-0.1, 1.35, 0.42), Vector3(0.1, 0.35, 0.93)], [Vector3(0.08, 1.08, 0.4), Vector3(0.7, -0.4, 0.5)]]   # 揮近戰：舉起、砸中、收勢（位置、方向）
const STAB := [[Vector3(-0.28, 1.14, -0.04), Vector3(0.08, 0.02, 1)], [Vector3(-0.06, 1.2, 0.5), Vector3(0.02, 0.0, 1)], [Vector3(-0.2, 1.1, 0.12), Vector3(0.1, -0.1, 1)]]   # 用刺的：往後拉、刺出去、收回來
const POLE := [[-0.24, 0.98, 0.16], [0.12, 0.72, 0.68]]   # 矛沒在打的時候：單手拿著，矛頭朝上，不會插進地板
const TOSS := [[-0.24, 1.06, 0.26], [0, 0.95, 0.3]]   # 準備要丟的東西：瓶口朝上拿在腰前面
const BOW := {"aimb": [[0.04, 1.45, 0.5], [0, 0.14, 1]], "nock": [[0.08, 1.14, 0.34], [0.35, -0.3, 0.85]], "lowb": [[0.27, 0.88, 0.12], [0, -0.75, 0.66]]}   # 弓、彈弓：左手拿著；瞄準時往前推，搭箭時收到胸前
# 蹲著：胸口幾乎壓到大腿，沒在瞄準的武器改成伸到大腿前面拿。位置照站著的肩膀算，蹲下時跟著肩膀走，方向不跟著上半身往前倒
const DUCK := {"duck": [[-0.14, 1.34, 0.3], [0.6, -0.12, 0.79]], "duck1": [[-0.2, 1.24, 0.34], [0.15, -0.35, 0.92]], "duckb": [[0.2, 1.22, 0.36], [-0.3, 0.2, 0.93]], "duckp": [[-0.22, 1.2, 0.26], [0.1, 0.42, 0.9]]}
# 跑步（port）：長槍斜舉在胸前，短的收到腰前面，抬腿時大腿才不會撞到。手槍換彈（load1）：舉到胸口前面，左手才不用橫過肚子
const PORT := {"port": [[-0.17, 1.24, 0.27], [0.62, 0.5, 0.6]], "port1": [[-0.22, 1.22, 0.3], [0.1, 0.2, 0.97]], "portp": [[-0.25, 1.12, 0.3], [0.1, 0.55, 0.83]], "load1": [[-0.08, 1.3, 0.36], [0.3, 0.25, 0.92]]}
# 走跑時兩腳（右、左）落地的時刻：動作播到幾成。直接量骨架得到的，腳步聲照這個播（go、player.gd 的 footstep）
const FEET := {"Walk_Loop": [0.457, 0.957], "Jog_Fwd_Loop": [0.508, 0.004], "Crouch_Fwd_Loop": [0.478, 0.968]}
# 換彈匣時左手的時間：拔出來、插進去、拉槍機（佔整段幾成，對準換彈聲裡的那幾下）；拉槍機：開始往後、到底、開始往前、推回去
const MAG := {"pistol_reload": [0.21, 0.73, 0.82], "mp5_reload": [0.24, 0.55, 0.84], "fal_reload": [0.11, 0.35, 0.79], "m500_reload": [0.15, 0.41, 0.87]}
const RACK := {"pump": [0.38, 0.47, 0.62, 0.73], "bolt": [0.32, 0.43, 0.6, 0.73]}
const SIDES := 24                # 身體表面的表一圈幾格（import.gd 的 hull）
const FALL := 0.94               # 倒下的動作：第幾秒碰到地板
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
var stride := -1.0                # 走跑的動作播到幾成（含聲音要提早的份）；沒在走是負的
var trod := false                # 這張畫面有一隻腳落地
var blow := 0.0                  # 感染者撲打：打出去的程度 0～1
var rear := 0.0                  # 感染者撲打前舉起手的程度
var gun := MeshInstance3D.new()
var gun_id := ""
var cord: Array[MeshInstance3D] = []   # 弓弩的弦（兩段）和搭著的箭
var wick: MeshInstance3D         # 燃燒瓶點著的火
var grab := 0.0                  # 右手抓到弦上了幾成
var holds := {}                  # 拿槍的位置 → 相對上半身的 Transform3D
var hold := Transform3D.IDENTITY
var hull := {}                   # 身體表面離中心多遠：手和槍碰到就往外推。麥琪和隊友才有
var skin: Skin
var flesh := []                  # 這張畫面身體每一塊在哪裡：[位置, 反過來, 表]
var t := 0.0
var low := 0.0                   # 蹲下去幾成
var lean := 0.0                  # 跑起來上半身往前傾幾成
var soft := {}                   # 手和槍現在被身體推開多少（nudge）
var step := 0.0                  # 這張畫面過了幾秒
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
		skin = Skin.new()
		var G: Array = mesh.get_meta("binds", [])   # 模型不是 T 字的：每根骨頭先把頂點擺成 T 字
		for i in BONES.size(): skin.add_named_bind(BONES[i], skel.get_bone_global_rest(bone[BONES[i]]).affine_inverse() * inv * (G[i] if G else Transform3D.IDENTITY))
		skins[mesh_name] = skin
	skin = skins[mesh_name]
	hull = mesh.get_meta("hull", {})
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = Mats.make("hero", {"u_skin": load("res://pack/maggie-skin.res")}, 1, null, Mats.HERO) if hero else Mats.body(dress, layer > 0)
	mi.skin = skin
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
		var all: Dictionary = Foe.d.hold.merged({"pole": POLE, "toss": TOSS}).merged(BOW).merged(DUCK).merged(PORT)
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

func play(anim: String, k := 1.0, blend := 0.15, from := 0.0) -> void:   # from：從幾成開始
	if cur != anim:
		cur = anim
		ap.play(anim, blend)
		if from > 0.0: ap.seek(from * ap.current_animation_length)
	ap.speed_scale = k

func go(dt: float) -> void:   # 動作往前播，順便看有沒有腳落地
	ap.advance(dt)
	trod = false
	if not FEET.has(cur):
		stride = -1.0
		return
	var x := fposmod((ap.current_animation_position + Sfx.lag() * ap.speed_scale) / ap.current_animation_length, 1.0)
	var d := fposmod(x - stride, 1.0)
	if stride >= 0.0 and d > 0.5: return   # 剛換速度，算出來稍微倒退：等它追上，才不會多響一步
	trod = stride >= 0.0 and FEET[cur].any(func(y: float) -> bool: return fposmod(x - y, 1.0) < d)
	stride = x

# 每秒幾步，照真人的習慣：走快一點，步子變大也變密，差不多各佔一半；跑步時主要是步子變大
static func beat(v: float, running: bool, sneak := false) -> float:
	return 2.6 * pow(v / 1.75, 0.25) if running else 1.6 * pow(v / 0.55, 0.45) if sneak else 1.72 * pow(v / 0.5, 0.45)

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

# ---------------- 手不插進身體 ----------------
func feel() -> void:   # 身體擺好以後、擺手之前：記下每一塊在哪裡
	flesh.clear()
	for b: String in hull:
		var x := S * skel.get_bone_global_pose(bone[b]) * skin.get_bind_pose(BONES.find(b))
		flesh.append([x, x.affine_inverse(), hull[b]])

func out(p: Vector3, m: float, legs := true) -> Vector3:   # 離身體表面不到 m 的點，往外推要推多少
	var from := p
	for i in flesh.size() if legs else 4:   # 後面兩塊是大腿
		var f: Array = flesh[i]
		var q: Vector3 = f[1] * p
		var h: Dictionary = f[2]
		var y: float = (q.y - h.lo) / 0.03
		if y <= 0.0 or y >= h.n - 1: continue
		var v := Vector2(q.x, q.z) - (h.mid as Vector2)
		var l := v.length()
		if l > h.far + m or l < 0.001: continue
		var a := fposmod(atan2(v.x, v.y) / TAU * SIDES, SIDES)
		var row := int(y) * SIDES
		var j := int(a) % SIDES
		var k := (j + 1) % SIDES
		var s: PackedFloat32Array = h.r
		var r := lerpf(lerpf(s[row + j], s[row + k], a - int(a)), lerpf(s[row + SIDES + j], s[row + SIDES + k], a - int(a)), y - int(y))
		r += m * minf(1.0, r / 0.05)
		if l >= r: continue
		v = v * (r / l) + (h.mid as Vector2)
		p = f[0] * Vector3(v.x, q.y, v.y)
	return p - from

func nudge(key: String, by: Vector3) -> void:   # 推開的量每張畫面慢慢跟上，沒碰到就慢慢收回來：每次重算的話手會抖
	soft[key] = soft.get(key, Vector3.ZERO) * exp(-step * 2.5) + (by * minf(0.8, step * 30.0)).limit_length(step * 1.5)

func hand(side: String, to: Vector3, pole: Vector3) -> void:   # 跟 reach 一樣，但是手、前臂、手肘都留在身體外面
	if flesh.is_empty(): return reach(side, to, pole)
	reach(side, to + soft.get(side, Vector3.ZERO), pole.normalized() + soft.get("e" + side, Vector3.ZERO) * 5.0)
	var e := at("lowerarm_" + side)
	var h := at("hand_" + side)
	var d := e.direction_to(h)
	var a := out(h + d * 0.09, 0.05)    # 手掌
	var tip := out(h + d * 0.16, 0.035)   # 指尖
	var b := out(e.lerp(h, 0.55), 0.045)
	nudge(side, (tip if tip.length() > a.length() else a) + b * 0.6)
	nudge("e" + side, b + out(e, 0.045))

func loose(side: String) -> void:   # 照動作檔擺的手：碰到身體才推開
	var a := at("upperarm_" + side)
	var h := at("hand_" + side)
	hand(side, h, at("lowerarm_" + side) - (a + h) * 0.5 + Vector3(0, -0.001, 0))

func settle(g: Transform3D, grips: Array, z: Array) -> Transform3D:   # 整把武器往外推：握的地方留手的厚度，其他地方不碰到身體就好
	if flesh.is_empty(): return g
	g.origin += soft.get("g", Vector3.ZERO)
	var by := Vector3.ZERO   # 推最多的那一點說了算
	for p: Vector3 in grips:
		var o := out(g * p, 0.08, false)
		if o.length() > by.length(): by = o
	for d: float in z:
		var o := out(g * Vector3(0, 0, d), 0.025, false)
		if o.length() > by.length(): by = o
	nudge("g", by)
	return g

# 走路、跑步的動作：速度先平順化，切換標準不同才不會一直從頭播
func gait(dt: float, speed: float, want_run: bool, sneak: bool, still: String) -> void:
	sp += (speed - sp) * minf(1.0, dt * 10.0)
	var v := maxf(sp, 0.06) if speed > 0.05 else sp
	run_f += ((1.0 if want_run else 0.0) - run_f) * minf(1.0, dt * 10.0)
	run = run_f > 0.7 if run else run_f > 0.9
	if v <= 0.05: return play("Crouch_Idle_Loop" if sneak else still)
	var n := "Crouch_Fwd_Loop" if sneak else "Jog_Fwd_Loop" if run else "Walk_Loop"
	if cur != n: play(n, 1.0, 0.15, fposmod(ap.current_animation_position / ap.current_animation_length + FEET[n][0] - FEET[cur][0], 1.0) if FEET.has(cur) else 0.1)   # 走換成跑：接著同一隻腳，不會重踩
	ap.speed_scale = beat(v, run and not sneak, sneak) * ap.current_animation_length / 2.0

# ---------------- 麥琪 ----------------
func hero_tick(dt: float, me: Player) -> void:
	t += dt
	step = dt
	var a := me.arms
	var v := me.vit
	if v.dead:
		trod = false   # 倒下以後不走路；不歸零的話，爬行時每張畫面都會響一次腳步
		lie = []
		gun.visible = false
		wick.visible = false
		if cur != "Death01": play("Death01")
		return collapse(dt, me.at)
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
	elif id == "" and a.punch_t > 0.0: play("Punch_Jab", 1.25, 0.04, 0.115)   # 拳頭在 Arms.STRIKE 那一刻伸到底
	elif v.hurt_t > 0.35: play("Hit_Chest")
	elif me.rummage > 0.0 and me.speed <= 0.05: play("Interact", me.rummage)
	else: gait(dt, me.speed, me.running, me.sneak, "Pistol_Aim_Neutral" if aiming else "Idle_Loop")
	go(dt)
	if not lie.is_empty(): rest_pose()
	feel()
	if v.doing.has("hand"): work(v.doing)
	elif v.grab > 0.0 and v.wig_cd > 0.0:   # 掙扎：用力推一把
		var h := 0.26 + 0.2 * sin(PI * sqrt(1.0 - v.wig_cd / 0.18))
		hand("l", Vector3(0.13, 1.28, h), Vector3(0.6, -1, -0.2))
		if id == "": hand("r", Vector3(-0.13, 1.28, h), Vector3(-0.6, -1, -0.2))
	elif lie.is_empty(): loose("l")
	if id == "":
		if v.doing.is_empty() and v.grab <= 0.0 and lie.is_empty(): loose("r")
		return
	var short: bool = not shoot or Foe.d.guns[id].short
	var body := rigid(S * skel.get_bone_global_pose(bone.spine_03))
	var m: Dictionary = Items.melee.get(id, {})
	var pole: bool = m.get("cls", "") == "polearm"
	var bow: bool = shoot and Items.wpn[id].has("draw")   # 弓、彈弓：左手拿著，右手拉弦
	var kind := "b" if bow else "1" if short else ""
	var rel := shoot and (a.rel > 0.0 or not a.fix.is_empty())
	var sink := Vector3.ZERO   # 蹲下時揮、刺的位置要低多少（還要往前避開大腿）
	low += ((1.0 if cur.begins_with("Crouch") else 0.0) - low) * (1.0 - exp(-dt * 10.0))
	var jog: bool = run and cur == "Jog_Fwd_Loop"
	lean += ((0.85 if jog else 0.0) - lean) * (1.0 - exp(-dt * 10.0))
	if maxf(low, lean) > 0.01:   # 蹲著、跑步時上半身往前倒：武器只跟著肩膀，不跟著倒，槍口才不會指著地板
		var was := rigid(S * skel.get_bone_global_rest(bone.spine_03))
		var up := (at("upperarm_l") + at("upperarm_r") - rest("upperarm_l") - rest("upperarm_r")) * 0.5
		body = body.interpolate_with(Transform3D(was.basis, was.origin + up), maxf(low, lean))
		sink = (up + Vector3(-0.04, 0.06, 0.12)) * low
	var want: Transform3D = holds["aim" + kind] if aiming and not (bow and a.rel > 0.0) else holds.nock if bow and a.rel > 0.0 else holds["duckp" if pole else "duck" + kind] if low > 0.5 and not (rel and kind == "1") else holds["portp" if jog else "pole"] if pole else holds.load1 if rel and kind == "1" else holds["port" + kind] if jog and not bow and not toss else holds.toss if toss else holds["low" + kind]
	var k := 1.0 - exp(-dt * 14.0)
	var hit: bool = not shoot and (a.punch_t > 0.0 or a.on)
	if hit:   # 近戰：按著右搖桿先舉起來，放開從右上往左前砸下去；只打得到一隻的是用刺的
		var path := STAB if not toss and m.fall[1] == 0 else SWING
		var e := 0.3 - a.punch_t   # 先慢後快砸下去，STRIKE 那一刻打中，剩下的時間收勢
		var x := 0.0 if a.punch_t <= 0.0 else pow(e / Arms.STRIKE, 1.5) if e < Arms.STRIKE else minf(2.0, 1.0 + (e - Arms.STRIKE) / (0.3 - Arms.STRIKE))
		var i := mini(1, int(x))
		var f: float = x - i
		want = body.affine_inverse() * pose((path[i][0] as Vector3).lerp(path[i + 1][0], f) + sink, (path[i][1] as Vector3).normalized().slerp((path[i + 1][1] as Vector3).normalized(), f))
		if a.punch_t > 0.0: k = 1.0 - exp(-dt * 90.0)
	hold = Transform3D(Basis(hold.basis.get_rotation_quaternion().slerp(want.basis.get_rotation_quaternion(), k)), hold.origin.lerp(want.origin, k))
	var g := body * hold
	if not lie.is_empty(): g = g.interpolate_with(pose(Vector3(-0.06, 1.1 if short else 0.95, 0.17), Vector3(0.3, -0.95, 0.04)), lie[1])   # 睡覺：武器抱在胸前，槍口朝腳
	var fore: Array = Foe.d.guns[id].fore if shoot else [0, 0, 0]
	var two: bool = shoot and not bow and v.doing.is_empty() and (not short or aiming or rel)   # 左手也扶著
	var grip := Vector3(0, -0.03 if shoot else 0.0, -0.07)
	var prop := Vector3(fore[0] + 0.02, fore[1] - 0.02, fore[2] - 0.07)
	g = settle(g, [grip, prop] if two else [grip], [-0.2, 0.1, 0.25] if two else [0.1] if shoot else [0.1, 0.3])
	gun.transform = g * Transform3D(Basis.from_scale(Vector3(1.25, 1.25, 1.0) if shoot else Vector3.ONE), Vector3.ZERO)
	if wick.visible:   # 點著的布條
		wick.position = gun.transform * Vector3(0, 0, 0.26)
		wick.global_basis = View.FACING.scaled(Vector3.ONE * 0.22)
	var nock := string(a, Foe.d.guns[id]) if shoot and Foe.d.guns[id].has("cord") else Vector3.ZERO
	if bow:
		grab += ((1.0 if (a.rel > 0.0 or aiming and a.mag() > 0) and v.doing.is_empty() else 0.0) - grab) * (1.0 - exp(-dt * 18.0))
		hand("r", at("hand_r").lerp(gun.transform * (nock + Vector3(-0.02, 0, -0.03)), grab), Vector3(-1, -0.1, -0.5))
		if v.doing.is_empty(): hand("l", gun.transform * Vector3(0.01, -0.02, -0.05), Vector3(0.6, -1, -0.1))
		return
	var w: Dictionary = Items.wpn.get(id, {})
	var pull := 0.0   # 拉槍機、拉泵：往後拉了幾成
	if a.rack > 0.0 and RACK.has(w.get("mode", "")):
		var q: Array = RACK[w.mode]
		pull = smoothstep(q[0], q[1], 1.0 - a.rack_t / a.rack) - smoothstep(q[2], q[3], 1.0 - a.rack_t / a.rack)
	hand("r", gun.transform * (grip + (Vector3(-0.05, 0.07, -0.05) * pull if w.get("mode", "") == "bolt" else Vector3.ZERO)), Vector3(-0.9, -0.8, -0.6))
	if pull == 0.0 and lie.is_empty(): gun.position += at("hand_r") - gun.transform * grip   # 手伸不到、被身體擋開時，武器跟著手
	if pole and hit and v.doing.is_empty(): hand("l", gun.transform * Vector3(0, 0, maxf(0.12, 0.34 - gun.transform.origin.z + sink.z)), Vector3(0.5, -1, -0.3))   # 刺出去時左手在桿子上滑
	if not two: return   # 用藥、單手拿短槍放低：左手照動作檔
	hand("l", gun.transform * (load_hand(a, w, short) if rel else prop - Vector3(0, 0, 0.09 * pull if w.mode == "pump" else 0.0)), Vector3(0.5, -1, -0.3))

func load_hand(a: Arms, g: Dictionary, short: bool) -> Vector3:   # 裝填、排除卡彈時左手在哪裡（槍的座標）
	var port := Vector3(0, -0.13, -0.01 if short else 0.1)
	var pouch := gun.transform.affine_inverse() * (at("pelvis") + Vector3(0.17, 0.06, 0.18))   # 左前腰的彈袋
	if not a.fix.is_empty(): return port + Vector3(0.03, 0.1, -0.08) * absf(sin(PI * 2.0 * (a.fix.dur - a.fix.t)))   # 一下一下拉槍機
	var x := clampf(a.rel / a.reload_time(g), 0.0, 1.0)
	if g.reload != "mag": return port.lerp(pouch, sin(PI * pow(x, 0.7)))   # 一發一發裝：伸到腰間拿，塞進去的那一刻剛好裝好
	var m: Array = MAG.get(g.get("rl", ""), [0.15, 0.6, 0.85])
	return port.lerp(pouch, smoothstep(m[0], m[0] + 0.1, x) - smoothstep(m[1] - 0.12, m[1], x)) + Vector3(0.02, 0.15, -0.06) * sin(PI * smoothstep(m[2] - 0.07, m[2] + 0.07, x))

func work(j: Dictionary) -> void:   # 包紮、吃喝：手跟著聲音動（聲音每 every 秒一次，見 chore.gd）
	var x: float = (j.dur - j.t - j.first) / j.every
	if j.hand == "wrap":   # 左手繞著右前臂，一次聲音一圈
		if gun_id == "": reach("r", Vector3(0.02, 1.14, 0.3), Vector3(-0.6, -1, -0.2))
		var p := at("lowerarm_r").lerp(at("hand_r"), 0.6)
		var d := at("lowerarm_r").direction_to(at("hand_r"))
		var u := d.cross(Vector3.UP).normalized()
		return reach("l", p + (u * cos(TAU * x) + d.cross(u) * sin(TAU * x)) * 0.09, Vector3(0.6, -1, -0.2))
	var f := fposmod(x * j.every + 0.3, j.every)   # 送到嘴邊：聲音響的前 0.3 秒開始舉手，響的時候剛好到
	var k := smoothstep(0.0, 0.27, f) - smoothstep(0.65, 0.95, f)
	if gun_id == "": loose("r")
	hand("l", Vector3(0.1, 1.12, 0.3).lerp(at("Head") + Vector3(0.06, -0.115, 0.1), k), Vector3(0.7, -1, 0.0))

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
func collapse(dt: float, p: Vector2) -> void:   # 倒下：身體碰到地板的那一刻悶響一聲（只是聽得到，不會引來感染者）
	var was := ap.current_animation_position
	ap.advance(dt)
	if was < FALL and ap.current_animation_position >= FALL: Sfx.at("thud", 0.5, p, 14.0, 0.8)

func lie_down() -> void:   # 讀檔時已經倒在地上
	play("Death01")
	ap.advance(9.0)
	t = 99.0

func eat(dt: float, f: Foe) -> void:   # 趴在倒下的人身上啃：低頭咬住，每一口往後扯一下（對準聲音）
	stride = -1.0
	trod = false
	play("Crouch_Idle_Loop", 1.0, 0.4)
	ap.advance(dt)
	rear += (1.0 - rear) * (1.0 - exp(-dt * 5.0))   # 慢慢彎下去
	var tug := sin(PI * clampf(f.gnaw_a / 0.6, 0.0, 1.0))
	turn("spine_02", Quaternion(Vector3.RIGHT, (0.75 - 0.4 * tug) * rear))
	turn("Head", Quaternion(Vector3(0.6, 0.0, sin(f.gnaw_a * 17.0) * tug).normalized(), (0.35 - 0.3 * tug) * rear))
	for s: String in ["l", "r"]:
		var side := 1.0 if s == "l" else -1.0
		reach(s, at("hand_" + s).lerp(Vector3(0.15 * side, 0.24 + 0.05 * tug, 0.55), rear), Vector3(0.7 * side, -0.3, -0.6))

func foe_tick(dt: float, f: Foe) -> void:
	if f.dead:
		if t > 90.0: return   # 倒好了，不用再算
		play("Death01")
		collapse(dt, f.at)
		if f.dead_t > ap.current_animation_length + 0.3: t = 99.0
		return
	if f.feeding: return eat(dt, f)
	phase += f.speed * dt * 9.0
	if f.stag > 0.0: play("Hit_Chest")
	else: gait(dt, f.speed, f.speed > (0.9 if f.running else 1.2), false, "Idle_Loop")   # 1.2 以上：撲過來的時候
	go(dt)
	var n := f.next_blow()   # 還有多久打到人、打到門：先舉手，最後一下往前撲，打中的那一刻剛好到底
	rear += ((1.0 if n < 0.45 else 0.0) - rear) * (1.0 - exp(-dt * 12.0))
	blow = 1.0 - n / 0.08 if n < 0.08 else maxf(0.0, minf(blow, 1.0) - dt / 0.3)
	turn("spine_02", Quaternion(Vector3.RIGHT, 0.3 + 0.15 * run_f - 0.12 * rear + 0.3 * blow))   # 跑起來壓得更低
	turn("Head", Quaternion(Vector3(0.5, 0, 1).normalized(), 0.3))
	if f.state != "chase" and f.wind <= 0.0 and blow <= 0.0 and rear < 0.05: return
	var s := sin(phase * 0.5) * (0.06 + 0.08 * run_f)
	var e := (0.12 if not f.skill.is_empty() else 0.0) + 0.2 * rear * (1.0 - blow) - 0.12 * blow
	var z := -0.14 * rear * (1.0 - blow) + 0.12 * blow
	reach("l", Vector3(0.16, 1.3 + s + e, 0.66 + z), Vector3(0.5, -1, -0.2))
	reach("r", Vector3(-0.16, 1.24 - s + e, 0.62 + z), Vector3(-0.5, -1, -0.2))
