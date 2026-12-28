class_name Rig
extends Node3D
# 人物：把模型綁到骨架上、播動作。感染者用動作檔原本的骨架（anims.scn）；麥琪和隊友用自己的（own.scn），拿武器、做事的動作在 hero.gd。
# 座標：下面說的「模型空間」＝模型原點在腳下、面向 +z、左手在 +x，還沒縮放。
const BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]   # 模型裡骨頭編號的順序
const HEIGHT := 1.8
# 走跑時兩腳（右、左）落地的時刻：動作播到幾成。直接量骨架得到的，腳步聲照這個播（go、player.gd 的 footstep）
const FEET := {"Walk_Loop": [0.457, 0.957], "Jog_Fwd_Loop": [0.508, 0.004], "Crouch_Fwd_Loop": [0.478, 0.968]}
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
var t := 0.0

func _init(mesh_name := "maggie", dress := [], layer := 0) -> void:   # layer：麥琪與隊友才有，拿得了武器；自己不擋自己的手電筒（view.gd）
	var hero := mesh_name == "maggie"
	if hero: layer = View.HERO_LAYER
	model = load("res://pack/%s.scn" % ("own" if layer > 0 else "anims")).instantiate()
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
	var mesh: ArrayMesh = load("res://pack/%s.res" % mesh_name)
	var joints: Dictionary = mesh.get_meta("joints")
	for i in skel.get_bone_count():   # 骨架的關節移到這個模型的關節位置（父骨頭一定排在前面）
		var bn := skel.get_bone_name(i)
		if not joints.has(bn) or (bn == "pelvis" and layer == 0): continue
		var j: Array = joints[bn]
		var r := skel.get_bone_rest(i)
		if bn == "pelvis":   # 腿長不一樣：骨盆的高低照比例
			r.origin = Vector3(j[0], j[1], j[2])
			skel.set_bone_rest(i, r)
			skel.motion_scale = (joints.thigh_l[1] - joints.foot_l[1]) / (rest("thigh_l").y - rest("foot_l").y)
			continue
		r.origin = skel.get_bone_global_rest(skel.get_bone_parent(i)).affine_inverse() * (inv * Vector3(j[0], j[1], j[2]))
		skel.set_bone_rest(i, r)
		skel.set_bone_pose_position(i, r.origin)
	if not skins.has(mesh_name):
		var skin := Skin.new()
		var G: Array = mesh.get_meta("binds", [])   # 模型不是 T 字的：每根骨頭先把頂點擺成 T 字
		var names: Array = mesh.get_meta("bones", BONES)
		for i in names.size(): skin.add_named_bind(names[i], skel.get_bone_global_rest(bone[names[i]]).affine_inverse() * inv * (G[i] if G else Transform3D.IDENTITY))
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
	play("Idle_Loop")
	ap.advance(0.0)

# ---------------- 小工具 ----------------
func rest(b: String) -> Vector3: return (S * skel.get_bone_global_rest(bone[b])).origin
func at(b: String) -> Vector3: return S * skel.get_bone_global_pose(bone[b]).origin   # 關節現在在模型空間的哪裡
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
