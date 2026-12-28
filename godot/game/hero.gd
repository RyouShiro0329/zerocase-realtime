class_name Hero
extends Rig
# 麥琪和隊友：用自己的骨架與動作（own.scn，每根骨頭的座標方向都跟人一樣：左 +x、上 +y、前 +z）。
# 順序：播動作 → 擺上半身 → 決定武器在哪裡 → 兩手去握武器（握的時候算手掌根、手掌、手指）。
# 每種拿法：at＝握把在哪裡，從兩肩中間算起（長槍除了 port 都是槍托底在哪裡，從右肩算起），dir＝槍口往哪裡，turn、lean＝胸口往右轉、往前彎，tilt＝頭往槍托歪，firm＝上半身不跟著腳步晃的程度，el、er＝左右手肘往哪裡垂
const STANCE := {
	"low": {"at": Vector3(-0.02, -0.05, 0.115), "dir": Vector3(0.36, -0.56, 0.75), "turn": 0.3, "lean": 0.05, "tilt": 0.0, "firm": 0.75, "el": Vector3(0.35, -1, 0.0), "er": Vector3(-0.55, -1, -0.35)},
	"aim": {"at": Vector3(0.03, 0.02, 0.06), "dir": Vector3(0, 0, 1), "turn": 0.6, "lean": 0.14, "tilt": 0.25, "firm": 1.0, "el": Vector3(0.25, -1, 0.0), "er": Vector3(-0.8, -1, -0.2)},
	"port": {"at": Vector3(-0.16, -0.26, 0.2), "dir": Vector3(0.62, 0.66, 0.25), "turn": 0.1, "lean": 0.16, "tilt": 0.0, "firm": 0.6, "el": Vector3(0.6, -1, 0.0), "er": Vector3(-0.7, -0.8, -0.6)},
	"duck": {"at": Vector3(-0.02, -0.04, 0.115), "dir": Vector3(0.36, -0.3, 0.88), "turn": 0.35, "lean": 0.3, "tilt": 0.0, "firm": 0.9, "el": Vector3(0.35, -1, 0.0), "er": Vector3(-0.6, -1, -0.3)},
	"load": {"at": Vector3(-0.015, -0.05, 0.11), "dir": Vector3(0.3, 0.12, 0.95), "turn": 0.35, "lean": 0.05, "tilt": 0.1, "firm": 0.9, "el": Vector3(0.4, -1, 0.0), "er": Vector3(-0.6, -1, -0.3)},
	"low1": {"at": Vector3(-0.03, -0.33, 0.27), "dir": Vector3(0.12, -0.72, 0.68), "turn": 0.0, "lean": 0.03, "tilt": 0.0, "firm": 0.7, "el": Vector3(0.55, -1, -0.4), "er": Vector3(-0.55, -1, -0.4)},
	"aim1": {"at": Vector3(-0.015, 0.075, 0.45), "dir": Vector3(0, 0, 1), "turn": 0.08, "lean": 0.12, "tilt": 0.05, "firm": 1.0, "el": Vector3(0.6, -1, 0.0), "er": Vector3(-0.6, -1, 0.0)},
	"duck1": {"at": Vector3(-0.03, -0.2, 0.33), "dir": Vector3(0.1, -0.4, 0.9), "turn": 0.0, "lean": 0.3, "tilt": 0.0, "firm": 0.9, "el": Vector3(0.6, -1, -0.2), "er": Vector3(-0.6, -1, -0.2)},
	"load1": {"at": Vector3(-0.06, -0.1, 0.29), "dir": Vector3(0.3, 0.35, 0.88), "turn": 0.0, "lean": 0.05, "tilt": 0.0, "firm": 0.8, "el": Vector3(0.5, -1, -0.2), "er": Vector3(-0.7, -1, -0.2)},
	"aimb": {"at": Vector3(0.05, 0.06, 0.52), "dir": Vector3(0, 0.05, 1), "turn": 0.9, "lean": 0.03, "tilt": 0.0, "firm": 1.0, "el": Vector3(0.6, -1, 0.0), "er": Vector3(-1, 0.1, -0.5)},
	"nock": {"at": Vector3(0.1, -0.27, 0.34), "dir": Vector3(0.35, -0.3, 0.85), "turn": 0.3, "lean": 0.05, "tilt": 0.0, "firm": 0.8, "el": Vector3(0.6, -1, -0.1), "er": Vector3(-1, -0.4, -0.3)},
	"pole": {"at": Vector3(-0.23, -0.4, 0.2), "dir": Vector3(0.06, 0.92, 0.38), "turn": 0.0, "lean": 0.0, "tilt": 0.0, "firm": 0.3, "el": Vector3(0.5, -1, -0.3), "er": Vector3(-0.5, -1, -0.5)},
	"toss": {"at": Vector3(-0.2, -0.36, 0.24), "dir": Vector3(0.1, 0.95, 0.25), "turn": 0.0, "lean": 0.0, "tilt": 0.0, "firm": 0.3, "el": Vector3(0.5, -1, -0.3), "er": Vector3(-0.4, -1, -0.5)}}
# 揮：舉過肩、砸中、收勢；刺：往後拉、刺出去、收回來。[握的地方（從兩肩中間算起）, 尖端的方向, 胸口往右轉多少]
const SWING2 := [[Vector3(-0.22, 0.08, 0.1), Vector3(-0.2, 0.85, -0.45), 0.55], [Vector3(-0.06, -0.08, 0.42), Vector3(0.1, 0.4, 0.9), -0.15], [Vector3(0.1, -0.34, 0.34), Vector3(0.6, -0.5, 0.6), -0.45]]
const CHOP2 := [[Vector3(-0.17, 0.02, 0.14), Vector3(-0.3, 0.8, -0.5), 0.65], [Vector3(-0.02, -0.1, 0.4), Vector3(0.05, 0.35, 0.93), -0.1], [Vector3(0.1, -0.32, 0.32), Vector3(0.55, -0.5, 0.65), -0.4]]   # 兩手握的長武器
const STAB2 := [[Vector3(-0.22, -0.26, 0.08), Vector3(0.1, 0.05, 1), 0.45], [Vector3(-0.06, -0.1, 0.5), Vector3(0.05, 0.05, 1), -0.35], [Vector3(-0.16, -0.26, 0.24), Vector3(0.1, 0.0, 1), 0.0]]
# 換彈匣時左手的時間：拔出來、插進去、拉槍機（佔整段幾成，對準換彈聲裡的那幾下）；拉槍機：開始往後、到底、開始往前、推回去
const MAG := {"pistol_reload": [0.21, 0.73, 0.82], "mp5_reload": [0.24, 0.55, 0.84], "fal_reload": [0.11, 0.35, 0.79], "m500_reload": [0.15, 0.41, 0.87]}
const RACK := {"pump": [0.38, 0.47, 0.62, 0.73], "bolt": [0.32, 0.43, 0.6, 0.73]}
var hold2 := Transform3D.IDENTITY   # 握把的位置（從兩肩中間算起）與武器的方向，平順化過的
var st := {"turn": 0.0, "lean": 0.0, "tilt": 0.0, "nod": 0.0, "firm": 0.0, "el": Vector3(0.5, -1, -0.3), "er": Vector3(-0.5, -1, -0.3)}   # 現在的拿法，平順化過的
var wl := 0.0                    # 左手扶著武器幾成
var fing := {}                   # 每根手指現在彎多少
var gaits := {}                  # 走、跑、蹲走：右、左腳落地的時刻、一步幾公尺
var dig := {"l": 0.0, "r": 0.0, "t": 0.0}   # 翻找的手
var grab := 0.0                  # 右手抓到弦上了幾成
var step := 0.0                  # 這張畫面過了幾秒
var lie := []                    # 坐下、躺下的程度與動作（lie.gd）；站著時是空的
var brace := 0.0                 # 被抱住時兩手撐著幾成
var mid := Vector3.ZERO          # 兩肩中間現在在哪裡
var bent := {"l": 0.0, "r": 0.0, "missl": 0.0, "missr": 0.0}   # 手掌根彎多少（檢查用）

func _init(mesh_name := "maggie", dress := [], layer := 0) -> void:
	super(mesh_name, dress, layer if layer > 0 else View.HERO_LAYER)
	gaits = model.get_meta("gait")

# ---------------- 擺骨頭 ----------------
func face(b: String, to: Basis) -> void:   # 讓骨頭在模型空間裡朝向 to
	var i: int = bone[b]
	skel.set_bone_pose_rotation(i, (skel.get_bone_global_pose(skel.get_bone_parent(i)).basis.inverse() * to).get_rotation_quaternion())

func now(b: String) -> Basis: return skel.get_bone_global_pose(bone[b]).basis.orthonormalized()

func torso(dt: float, z: Dictionary, k: float) -> void:   # 上半身：轉向、前彎；頭一直看前面
	for n: String in st: st[n] = lerp(st[n], z.get(n, 0.0 if not st[n] is Vector3 else st[n]), k)
	if st.firm < 0.01: return
	var p := now("pelvis")
	var want := Basis(Vector3.UP, -st.turn) * Basis(Vector3.RIGHT, st.lean)
	for i in 3:
		var b: String = ["spine_01", "spine_02", "spine_03"][i]
		face(b, now(b).slerp(p.slerp(want, (i + 1) / 3.0), st.firm))
	var look := Basis(Vector3.BACK, st.tilt) * Basis(Vector3.RIGHT, 0.05 + st.nod)
	face("neck_01", now("neck_01").slerp(now("spine_03").slerp(look, 0.5), st.firm))
	face("Head", now("Head").slerp(look, st.firm))

func limb(side: String, to: Vector3, pole: Vector3) -> Vector3:   # 上臂、前臂：手掌根到 to，手肘往 pole 垂，手肘內側朝著彎的那一邊。回傳前臂的方向
	var s := 1.0 if side == "l" else -1.0
	var a := at("upperarm_" + side)
	var l1 := rest("upperarm_" + side).distance_to(rest("lowerarm_" + side))
	var l2 := rest("lowerarm_" + side).distance_to(rest("hand_" + side))
	var l := clampf(a.distance_to(to), absf(l1 - l2) + 0.05, (l1 + l2) * 0.995)
	var v := a.direction_to(to)
	var k := (l1 * l1 - l2 * l2 + l * l) / (2.0 * l)
	var e := a + v * k + (pole - v * pole.dot(v)).normalized() * sqrt(maxf(0.0, l1 * l1 - k * k))
	var up := a.direction_to(e)
	var f := e.direction_to(a + v * l)
	var z := -(pole - up * pole.dot(up)).normalized()
	var y := z.cross(up * s)
	face("upperarm_" + side, Basis(up * s, y, z))
	face("lowerarm_" + side, Basis(f * s, y, (f * s).cross(y)))
	return f

func wrist(side: String, to: Basis) -> void:   # 手掌朝向 to；前臂跟著轉一半
	var b := now("lowerarm_" + side)
	var y := to.y - b.x * to.y.dot(b.x)
	if y.length() > 0.1: face("lowerarm_" + side, b.rotated(b.x, clampf(b.y.signed_angle_to(y, b.x), -2.0, 2.0) * 0.5))
	face("hand_" + side, to)
	bent[side] = rad_to_deg(now("lowerarm_" + side).x.angle_to(to.x))

# 握住一根桿子：p＝握的地方，u＝大指那一頭的方向，palm＝手心朝哪裡（不給就照前臂自然的角度），thick＝桿子中心離手掌多遠，skew＝手可以斜多少
func grasp(side: String, p: Vector3, u: Vector3, palm: Vector3, pole: Vector3, thick: float, skew: float, w: float) -> void:
	if w < 0.01: return
	var was := [skel.get_bone_pose_rotation(bone["upperarm_" + side]), skel.get_bone_pose_rotation(bone["lowerarm_" + side]), skel.get_bone_pose_rotation(bone["hand_" + side])]
	var s := 1.0 if side == "l" else -1.0
	var to := p
	var h := Basis.IDENTITY
	for i in 4:
		var f := limb(side, to, pole)
		var n := (palm - u * palm.dot(u)).normalized()
		var g := u.cross(n) * s   # 手指的方向：跟桿子垂直，再往前臂的方向斜過去一點
		var x := f - n * f.dot(n)
		if x.length() > 0.05: g = g.rotated(n, clampf(g.signed_angle_to(x, n), -skew, skew))
		h = Basis(g * s, -n, (g * s).cross(-n))
		to = p - g * 0.082 - n * thick
	wrist(side, h)
	bent["miss" + side] = (at("hand_" + side) - to).length() * 100.0
	for i in 3:
		var b: int = bone[["upperarm_", "lowerarm_", "hand_"][i] + side]
		skel.set_bone_pose_rotation(b, was[i].slerp(skel.get_bone_pose_rotation(b), w))

func fist(side: String, k: float, index: float) -> void:   # 手指：0＝模型原本半握的樣子，負的是張開，正的是握緊；食指另外給
	for n: String in ["index", "middle", "ring", "pinky", "thumb"]:
		var key := n + side
		var want := index if n == "index" else k * 0.5 if n == "thumb" else k
		fing[key] = lerpf(fing.get(key, want), want, 1.0 - exp(-step * 12.0))
		for j in 2:
			var i: int = bone.get("%s_0%d_%s" % [n, j + 1, side], -1)
			if i >= 0: skel.set_bone_pose_rotation(i, Quaternion(Vector3.BACK, (-1.0 if side == "l" else 1.0) * fing[key]))

# ---------------- 走路 ----------------
func gait(dt: float, speed: float, want_run: bool, sneak: bool, still: String) -> void:
	sp += (speed - sp) * minf(1.0, dt * 10.0)
	var v := maxf(sp, 0.06) if speed > 0.05 else sp
	run_f += ((1.0 if want_run else 0.0) - run_f) * minf(1.0, dt * 10.0)
	run = run_f > 0.7 if run else run_f > 0.9
	if v <= 0.05: return play("Crouch_Idle_Loop" if sneak else still, 1.0, 0.25)
	var n := "Crouch_Fwd_Loop" if sneak else "Jog_Fwd_Loop" if run else "Aim_Walk_Loop" if v < 0.62 else "Walk_Loop"
	if cur != n: play(n, 1.0, 0.2, fposmod(ap.current_animation_position / ap.current_animation_length + gaits[n][0] - gaits[cur][0], 1.0) if gaits.has(cur) else 0.1)   # 走換成跑：接著同一隻腳，不會重踩
	ap.speed_scale = v / (gaits[n][2] * skel.motion_scale * model.scale.x) * ap.current_animation_length / 2.0   # 一步多長就走多遠，腳才不會在地上滑

func go(dt: float) -> void:   # 動作往前播，順便看有沒有腳落地
	ap.advance(dt)
	trod = false
	if not gaits.has(cur):
		stride = -1.0
		return
	var x := fposmod((ap.current_animation_position + Sfx.lag() * ap.speed_scale) / ap.current_animation_length, 1.0)
	var d := fposmod(x - stride, 1.0)
	if stride >= 0.0 and d > 0.5: return
	trod = stride >= 0.0 and [gaits[cur][0], gaits[cur][1]].any(func(y: float) -> bool: return fposmod(x - y, 1.0) < d)
	stride = x

# ---------------- 每張畫面 ----------------
# 武器自己的握法：c＝握把中心，u＝大指那頭，f＝指節那頭（武器的座標）
func handle(id: String) -> Array:
	if not Foe.d.guns.has(id): return [Vector3.ZERO, Vector3.BACK, Vector3.DOWN, 0.03]   # 近戰、丟的東西：大指朝著尖端
	if id in ["fal", "mp5"]: return [Vector3(0, -0.075, -0.03), Vector3(0, 0.97, 0.25), Vector3(0, -0.25, 0.97), 0.034]
	if id == "pistol": return [Vector3(0, -0.055, -0.015), Vector3(0, 0.98, 0.2), Vector3(0, -0.2, 0.98), 0.031]
	if id == "sw_model500": return [Vector3(0, -0.055, -0.03), Vector3(0, 0.955, 0.295), Vector3(0, -0.295, 0.955), 0.031]
	return [Vector3(0, -0.03, -0.09), Vector3(0, 0.88, 0.47), Vector3(0, -0.47, 0.88), 0.036]   # 獵槍、霰彈槍、弩：握在槍托的細腰

func hero_tick(dt: float, me: Player) -> void:
	t += dt
	step = dt
	var a := me.arms
	var v := me.vit
	if v.dead:
		trod = false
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
	gun.visible = id != "" and not (toss and (a.punch_t > 0.0 or a.cyc > 0.0 and a.bag.count(id) == 0))
	wick.visible = id == "molotov" and a.on and gun.visible
	var shoot: bool = Foe.d.guns.has(id)
	var aiming := a.on and shoot
	var busy: bool = not v.doing.is_empty() or me.rummage > 0.0 and me.speed <= 0.05   # 翻找、包紮、救人
	if v.doing.get("id", "") == "revive": play("Crouch_Idle_Loop", 1.0, 0.3)
	elif busy: play("Idle_Loop", 1.0, 0.3)
	elif id == "" and a.punch_t > 0.0: play("Punch_Jab", 1.25, 0.04, 0.115)
	elif v.hurt_t > 0.35: play("Hit_Chest")
	else: gait(dt, me.speed, me.running, me.sneak, "Aim_Idle_Loop" if a.on or a.punch_t > 0.0 else "Idle_Loop")
	go(dt)
	if not lie.is_empty(): rest_pose()
	var short: bool = not shoot or Foe.d.guns[id].short
	var m: Dictionary = Items.melee.get(id, {})
	var pole: bool = m.get("cls", "") == "polearm"
	var bow: bool = shoot and Items.wpn[id].has("draw")
	var rel := shoot and (a.rel > 0.0 or not a.fix.is_empty())
	var jog: bool = run and cur == "Jog_Fwd_Loop"
	var hit: bool = id != "" and not shoot and (a.punch_t > 0.0 or a.on)
	# 現在該用哪一種拿法；空字串＝手照動作自然擺，武器跟著右手
	var z := ""
	if bow: z = "nock" if a.rel > 0.0 else "aimb" if aiming else ""
	elif pole: z = "pole"
	elif toss: z = "toss" if a.on else ""
	elif shoot and short: z = "load1" if rel else "aim1" if aiming else "" if jog else "duck1" if me.sneak else "low1"
	elif shoot: z = "load" if rel else "aim" if aiming else "port" if jog else "duck" if me.sneak else "low"
	if not lie.is_empty(): z = ""
	var S0: Dictionary = STANCE.get(z, {})
	var both: bool = m.size() > 0 and not pole and held[id].get_aabb().end.z > 0.54   # 球棒、斧頭這種長的兩手握
	var path := STAB2 if hit and not toss and m.fall[1] == 0 else CHOP2 if both else SWING2
	var x := 0.0
	if hit and a.punch_t > 0.0:   # 先慢後快砸下去，STRIKE 那一刻打中，剩下的時間收勢
		var e := 0.3 - a.punch_t
		x = pow(e / Arms.STRIKE, 1.5) if e < Arms.STRIKE else minf(2.0, 1.0 + (e - Arms.STRIKE) / (0.3 - Arms.STRIKE))
	var leg := mini(1, int(x))
	var kt := 1.0 - exp(-dt * (45.0 if hit and a.punch_t > 0.0 else 10.0))
	if busy and v.hurt_t <= 0.35 and not v.doing.has("hand"): S0 = S0.merged({"lean": 0.32, "turn": 0.0, "nod": 0.35, "firm": 0.8}, true)
	torso(dt, S0 if not hit else {"turn": lerpf(path[leg][2], path[leg + 1][2], x - leg), "lean": 0.1, "firm": 0.8, "el": Vector3(0.6, -1, 0.1), "er": Vector3(-0.7, -1, -0.2)}, kt)
	mid = (at("upperarm_l") + at("upperarm_r")) * 0.5
	brace += ((1.0 if v.grab > 0.0 else 0.0) - brace) * (1.0 - exp(-dt * 10.0))
	if id == "":
		var k := 0.35 if a.punch_t > 0.0 else -0.35
		fist("l", k, k)
		fist("r", k, k)
		wl = 0.0
		if v.doing.has("hand"): work(v.doing)
		else: rummage(me, "r")
		rummage(me, "l")
		shove(v, "l")
		return shove(v, "r")
	var H: Array = handle(id)
	var grip: Vector3 = H[0]
	# 武器要在哪裡
	var want: Transform3D
	var side := "l" if bow else "r"
	var own := skel.get_bone_global_pose(bone["hand_" + side])   # 動作裡這隻手原本的位置
	# 手垂著的時候，手肘照動作原本彎的方向（固定一個方向的話，擺臂經過那裡手肘會翻面）
	var bend: String = "e" + side
	var elbow := (at("lowerarm_" + side) - (at("upperarm_" + side) + own.origin) * 0.5) * 8.0 + Vector3(0.1 if bow else -0.1, -0.1, -0.35)
	if hit:
		want = pose((path[leg][0] as Vector3).lerp(path[leg + 1][0], x - leg) * Vector3(1, 1, 0.7 if pole else 1.0), (path[leg][1] as Vector3).normalized().slerp((path[leg + 1][1] as Vector3).normalized(), x - leg))
	elif z != "":
		var d: Vector3 = S0.dir.normalized()
		if z == "aimb": S0 = S0.merged({"at": S0.at - Vector3(0, 0, 0.13 * (1.0 - a.taut(Items.wpn[id]))) - Vector3(0, 0.07 if id == "slingshot" else 0.0, 0)}, true)   # 弓：還沒拉開時手彎一點，拉滿時左手推直
		want = pose(S0.at, d)
		if shoot and not short: want.origin = at("upperarm_r") - mid + S0.at + d * (grip.z - gun.mesh.get_aabb().position.z) + want.basis * Vector3(0, grip.y, 0) if z != "port" else S0.at
	else:   # 垂在身邊：手在動作裡的位置，武器跟前臂垂直往前伸、尖端往下斜一點
		var s := 1.0 if side == "l" else -1.0
		var F := now("lowerarm_" + side).x * s
		var T := (Vector3(0.05 * s, 0, 1) - F * Vector3(0.05 * s, 0, 1).dot(F)).normalized()
		var dn := 0.0 if shoot else 0.3
		var at_ := own * Vector3(0.082 * s, -0.03, 0) - mid + Vector3(0.045 * s, 0, 0.03)
		if bow: want = Transform3D(Basis(T.cross(F), T, F).orthonormalized(), at_)   # 弓：弓身跟前臂垂直
		else:
			var u := T * cos(dn) + F * sin(dn)
			var f := F * cos(dn) - T * sin(dn)
			want = Transform3D(Basis(u.cross(f), u, f) * Basis(Vector3.RIGHT, H[1], H[2]).inverse(), at_)
	var k := 1.0 - exp(-dt * (90.0 if hit and a.punch_t > 0.0 else 30.0 if z == "" else 13.0))
	hold2 = Transform3D(Basis(hold2.basis.get_rotation_quaternion().slerp(want.basis.get_rotation_quaternion(), k)), hold2.origin.lerp(want.origin, k))
	var g := Transform3D(hold2.basis, mid + hold2.origin) * Transform3D(Basis.IDENTITY, -grip)
	if not lie.is_empty(): g = g.interpolate_with(pose(Vector3(-0.06, 1.1 if short else 0.95, 0.17), Vector3(0.3, -0.95, 0.04)), lie[1])
	gun.transform = g * Transform3D(Basis.from_scale(Vector3(1.25, 1.25, 1.0) if shoot else Vector3.ONE), Vector3.ZERO)
	if wick.visible:
		wick.position = gun.transform * Vector3(0, 0, 0.26)
		wick.global_basis = View.FACING.scaled(Vector3.ONE * 0.22)
	var nock := string(a, Foe.d.guns[id]) if shoot and Foe.d.guns[id].has("cord") else Vector3.ZERO
	var B := g.basis
	if z == "" and not hit: st[bend] = elbow
	if bow:
		grasp("l", g * grip, B.y, -B.x, st.el, 0.032, 0.3, 1.0)
		fist("l", 0.0, 0.0)
		grab += ((1.0 if (a.rel > 0.0 or aiming and a.mag() > 0) and v.doing.is_empty() else 0.0) - grab) * (1.0 - exp(-dt * 18.0))
		grasp("r", gun.transform * nock + B.z * 0.03, B.y, (B.x - B.z * 0.4).normalized(), st.er, 0.03, 0.6, grab)
		fist("r", 0.1 if grab > 0.5 else -0.35, 0.1 if grab > 0.5 else -0.4)
		return
	var w: Dictionary = Items.wpn.get(id, {})
	var pull := 0.0
	if a.rack > 0.0 and RACK.has(w.get("mode", "")):
		var q: Array = RACK[w.mode]
		pull = smoothstep(q[0], q[1], 1.0 - a.rack_t / a.rack) - smoothstep(q[2], q[3], 1.0 - a.rack_t / a.rack)
	grasp("r", g * (grip + (Vector3(-0.05, 0.09, -0.05) * pull if w.get("mode", "") == "bolt" else Vector3.ZERO)), B * H[1], B.x, st.er, H[3], 0.45 if shoot else 0.8, 1.0)
	fist("r", 0.05 if shoot else 0.15, -0.35 if shoot and not aiming else 0.0 if shoot else 0.15)
	# 左手
	var two: bool = not busy and v.grab <= 0.0 and (shoot and (z != "" or rel) or hit and (both or pole))
	wl += ((1.0 if two else 0.0) - wl) * (1.0 - exp(-dt * 14.0))
	if wl > 0.01:
		if rel: grasp("l", gun.transform * load_hand(a, w, short), B.y, -B.x, st.el, 0.035, 0.6, wl)
		elif not shoot: grasp("l", g * Vector3(0, 0, -0.085 if both else minf(0.36, extent(g, 0.0))), B.z, -B.x, st.el, 0.03, 0.8, wl)
		elif short: grasp("l", g * (grip + Vector3(0, 0, 0.022)), B * H[1], -B.x, st.el, 0.042, 0.4, wl)
		else:
			var fore: Array = Foe.d.guns[id].fore
			var far := minf(fore[2], extent(g, fore[1] * 1.25 - 0.04))
			grasp("l", g * Vector3(0, fore[1] * 1.25 + 0.025, far - (0.09 * pull if w.mode == "pump" else 0.0)), B.z, (B * Vector3(-0.45, 0.9, 0)).normalized(), st.el, 0.045, 0.9, wl)
	fist("l", -0.1 if wl > 0.5 else -0.35, -0.1 if wl > 0.5 else -0.4)
	if v.doing.has("hand"): work(v.doing)
	rummage(me, "l")
	shove(v, "l")

func rummage(me: Player, side: String) -> void:   # 翻東西、救人：兩手在身前輪流翻，搜得快手就動得快
	var on: bool = me.vit.doing.is_empty() and me.rummage > 0.0 and me.speed <= 0.05 or not me.vit.doing.is_empty() and not me.vit.doing.has("hand")
	dig[side] = lerpf(dig[side], 1.0 if on else 0.0, 1.0 - exp(-step * 8.0))
	if side == "l": dig.t += step * (me.rummage if me.rummage > 0.0 else 1.0)
	var s := 1.0 if side == "l" else -1.0
	var x: float = dig.t * 5.2 + (0.0 if side == "l" else 2.4)
	palm(side, mid + Vector3(s * (0.09 + 0.05 * sin(x * 0.61)), -0.24 + 0.035 * sin(x), 0.34 + 0.07 * sin(x * 0.79 + 1.0)), Vector3(0.7 * s, -1, -0.2), dig[side])

func extent(g: Transform3D, y: float) -> float:   # 左手沿著武器最遠握得到哪裡（手肘還有一點彎）：手短，構不到護木前面
	var o := g * Vector3(0, y, 0) - at("upperarm_l")
	var c := o.dot(g.basis.z)
	return maxf(0.11, -c + sqrt(maxf(0.0, c * c - o.length_squared() + 0.54 * 0.54)))

func palm(side: String, p: Vector3, pole: Vector3, w: float, back := false) -> void:   # 手心到 p；back＝手掌根往上折，用手掌推
	if w < 0.01: return
	var s := 1.0 if side == "l" else -1.0
	var b := [bone["upperarm_" + side], bone["lowerarm_" + side], bone["hand_" + side]]
	var was := b.map(func(i: int) -> Quaternion: return skel.get_bone_pose_rotation(i))
	var to := p
	for i in 3:
		var f := limb(side, to, pole)
		if back: to = p - Vector3(0, 0.08, 0.02)
		else: to = p - f * 0.085
	if back: wrist(side, Basis(Vector3(0, 0.95, 0.3) * s, Vector3(0, 0.3, -0.95), Vector3(-s, 0, 0)))   # 指尖朝上、手心朝前
	for i in 3: skel.set_bone_pose_rotation(b[i], was[i].slerp(skel.get_bone_pose_rotation(b[i]) if i < 2 or back else Quaternion.IDENTITY, w))

func shove(v: Vitals, side: String) -> void:   # 被抱住：手撐在感染者胸口，掙扎一下就用力推一把
	var s := 1.0 if side == "l" else -1.0
	palm(side, mid + Vector3(0.12 * s, -0.08, 0.24 + (0.2 * sin(PI * sqrt(1.0 - clampf(v.wig_cd / 0.18, 0.0, 1.0))) if v.wig_cd > 0.0 else 0.0)), Vector3(0.6 * s, -1, -0.2), brace, true)

func work(j: Dictionary) -> void:   # 包紮、吃喝：手跟著聲音動（聲音每 every 秒一次，見 chore.gd）
	var x: float = (j.dur - j.t - j.first) / j.every
	if j.hand == "wrap":   # 左手繞著右前臂，一次聲音一圈
		if gun_id == "": palm("r", mid + Vector3(0.06, -0.26, 0.3), Vector3(-0.6, -1, -0.2), 1.0)
		var p := at("lowerarm_r").lerp(at("hand_r"), 0.6)
		var d := at("lowerarm_r").direction_to(at("hand_r"))
		var u := d.cross(Vector3.UP).normalized()
		return palm("l", p + (u * cos(TAU * x) + d.cross(u) * sin(TAU * x)) * 0.05, Vector3(0.6, -1, -0.2), 1.0)
	var f := fposmod(x * j.every + 0.3, j.every)   # 送到嘴邊：聲音響的前 0.3 秒開始舉手，響的時候剛好到
	var k := smoothstep(0.0, 0.27, f) - smoothstep(0.65, 0.95, f)
	palm("l", (mid + Vector3(0.08, -0.26, 0.3)).lerp(at("Head") + now("Head") * Vector3(0.015, 0.0, 0.13), k), Vector3(0.7, -1, 0.0), 1.0)

func load_hand(a: Arms, g: Dictionary, short: bool) -> Vector3:   # 裝填、排除卡彈時左手在哪裡（槍的座標）
	var port := Vector3(0, -0.13, -0.01 if short else 0.1)
	var pouch := gun.transform.affine_inverse() * (at("pelvis") + Vector3(0.17, 0.06, 0.18))   # 左前腰的彈袋
	if not a.fix.is_empty(): return port + Vector3(0.03, 0.1, -0.08) * absf(sin(PI * 2.0 * (a.fix.dur - a.fix.t)))   # 一下一下拉槍機
	var x := clampf(a.rel / a.reload_time(g), 0.0, 1.0)
	if g.reload != "mag": return port.lerp(pouch, sin(PI * pow(x, 0.7)))   # 一發一發裝：伸到腰間拿，塞進去的那一刻剛好裝好
	var m: Array = MAG.get(g.get("rl", ""), [0.15, 0.6, 0.85])
	return port.lerp(pouch, smoothstep(m[0], m[0] + 0.1, x) - smoothstep(m[1] - 0.12, m[1], x)) + Vector3(0.02, 0.15, -0.06) * sin(PI * smoothstep(m[2] - 0.07, m[2] + 0.07, x))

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
