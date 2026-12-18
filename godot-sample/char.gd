class_name CharRig
extends Node3D
# 一個人物：把素材包裡的模型綁到動作檔的骨架上、播動作，再用反向運動把手放到槍上（麥琪）或往前伸（感染者）。
# 做法照即時版的 src/body.js（跟網頁測試場景 webtest/main.js 的 makeChar、armIK、updateMaggie、updateInfected 對照）。

const FORE := Vector3(0.0, -0.025, 0.3)   # FN FAL 左手扶的位置

var d: Dictionary
var skel: Skeleton3D
var ap: AnimationPlayer
var gun: MeshInstance3D
var B := {}
var s_inv := Transform3D.IDENTITY     # 模型原點 → 骨架的座標
var cur := ""
var holds := {}
var hold := Transform3D.IDENTITY
var hero := false
var st: Dictionary = {}               # 這個人物目前的狀態（Sim 裡的那一筆）
var was_dead := false
var frozen := false

class Mod extends SkeletonModifier3D:
	var rig: CharRig
	func _process_modification_with_delta(delta: float) -> void:
		rig.modify(delta)

static func build_mesh(dd: Dictionary, is_hero: bool) -> ArrayMesh:
	var pf := Marshalls.base64_to_raw(dd.p).to_float32_array(); var nf := Marshalls.base64_to_raw(dd.n).to_float32_array()
	var n := pf.size() / 3; var pos := PackedVector3Array(); pos.resize(n); var nor := PackedVector3Array(); nor.resize(n)
	for i in n: pos[i] = Vector3(pf[i * 3], pf[i * 3 + 1], pf[i * 3 + 2]); nor[i] = Vector3(nf[i * 3], nf[i * 3 + 1], nf[i * 3 + 2])
	var si := Marshalls.base64_to_raw(dd.si); var bones := PackedInt32Array(); bones.resize(n * 4)
	for i in n * 4: bones[i] = si[i]
	var idx := Marshalls.base64_to_raw(dd.i).to_int32_array()
	for i in range(0, idx.size(), 3): var t := idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t   # Godot 的正面是順時針，跟 three.js 相反
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = pos; a[Mesh.ARRAY_NORMAL] = nor; a[Mesh.ARRAY_BONES] = bones; a[Mesh.ARRAY_WEIGHTS] = Marshalls.base64_to_raw(dd.sw).to_float32_array(); a[Mesh.ARRAY_INDEX] = idx
	var flags := 0
	if is_hero:
		var tx := Marshalls.base64_to_raw(dd.tex).to_float32_array(); var inf := Marshalls.base64_to_raw(dd.inf).to_float32_array(); var cf := Marshalls.base64_to_raw(dd.c).to_float32_array()
		var c0 := PackedFloat32Array(); c0.resize(n * 4); var c1 := PackedFloat32Array(); c1.resize(n * 4)
		for i in n:
			c0[i * 4] = tx[i * 3]; c0[i * 4 + 1] = tx[i * 3 + 1]; c0[i * 4 + 2] = tx[i * 3 + 2]; c0[i * 4 + 3] = inf[i * 2]
			c1[i * 4] = inf[i * 2 + 1]; c1[i * 4 + 1] = pf[i * 3]; c1[i * 4 + 2] = pf[i * 3 + 1]; c1[i * 4 + 3] = nf[i * 3 + 2]
		a[Mesh.ARRAY_CUSTOM0] = c0; a[Mesh.ARRAY_CUSTOM1] = c1; a[Mesh.ARRAY_CUSTOM2] = cf
		flags = (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT) | (Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT) | (Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM2_SHIFT)
	else:
		a[Mesh.ARRAY_CUSTOM0] = Marshalls.base64_to_raw(dd.c).to_float32_array()
		flags = Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, flags)
	m.custom_aabb = AABB(Vector3(-1.5, -0.5, -1.5), Vector3(3.0, 3.0, 3.0))
	return m

func setup(dd: Dictionary, anim: PackedScene, mesh: ArrayMesh, mat: Material, is_hero: bool) -> void:
	d = dd; hero = is_hero
	var model: Node3D = anim.instantiate(); add_child(model); model.scale = Vector3.ONE * float(d.scale)
	skel = model.find_children("*", "Skeleton3D", true, false)[0]; ap = model.find_children("*", "AnimationPlayer", true, false)[0]
	var s := Transform3D.IDENTITY; var nd: Node3D = skel
	while nd != model: s = nd.transform * s; nd = nd.get_parent()
	s_inv = s.affine_inverse()
	for bn: Dictionary in d.bones:
		var i := skel.find_bone(bn.name); B[bn.name] = i
		if bn.name != "pelvis":
			var p := Vector3(bn.pos[0], bn.pos[1], bn.pos[2]); var r := skel.get_bone_rest(i); r.origin = p; skel.set_bone_rest(i, r); skel.set_bone_pose_position(i, p)
	var skin := Skin.new()
	for bn: Dictionary in d.bones: skin.add_named_bind(bn.name, skel.get_bone_global_rest(B[bn.name]).affine_inverse() * s_inv)
	var mi := MeshInstance3D.new(); mi.mesh = mesh; mi.material_override = mat; mi.skin = skin; skel.add_child(mi); mi.skeleton = mi.get_path_to(skel)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	var m := Mod.new(); m.rig = self; skel.add_child(m)
	if d.get("gun") != null and hero:
		var g: Dictionary = d.gun; var pf := Marshalls.base64_to_raw(g.p).to_float32_array(); var nf := Marshalls.base64_to_raw(g.n).to_float32_array(); var n := pf.size() / 3
		var pos := PackedVector3Array(); pos.resize(n); var nor := PackedVector3Array(); nor.resize(n)
		for i in range(0, n, 3):
			for k in 3: var j: int = i + [0, 2, 1][k]; pos[i + k] = Vector3(pf[j * 3], pf[j * 3 + 1], pf[j * 3 + 2]); nor[i + k] = Vector3(nf[j * 3], nf[j * 3 + 1], nf[j * 3 + 2])
		var ce := Marshalls.base64_to_raw(g.c).to_float32_array(); var cc := PackedFloat32Array(); cc.resize(n * 3)
		for i in range(0, n, 3):
			for k in 3:
				var j: int = i + [0, 2, 1][k]
				for q in 3: cc[(i + k) * 3 + q] = ce[j * 3 + q]
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = pos; a[Mesh.ARRAY_NORMAL] = nor; a[Mesh.ARRAY_CUSTOM0] = cc
		var gm := ArrayMesh.new(); gm.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		gun = MeshInstance3D.new(); gun.mesh = gm; skel.add_child(gun)
		var gmat := ShaderMaterial.new(); gmat.shader = preload("res://shaders/vc.gdshader"); gmat.set_shader_parameter("rough", float(g.rough)); gmat.set_shader_parameter("metal", float(g.metal)); gun.material_override = gmat
		gun.set_meta("scale", Vector3(g.scale[0], g.scale[1], g.scale[2]))
		for k: String in d.holds: var h: Dictionary = d.holds[k]; holds[k] = Transform3D(Basis(Quaternion(h.q[0], h.q[1], h.q[2], h.q[3])), Vector3(h.p[0], h.p[1], h.p[2]))
		hold = holds.low

func play(anim: String, speed := 1.0) -> void:
	if frozen: return
	if cur != anim: cur = anim; ap.play(anim, 0.15)
	ap.speed_scale = speed

# 每張畫面由 game.gd 呼叫：位置、方向、要播的動作
func update(s: Dictionary) -> void:
	st = s
	position = Vector3(s.x, 0.0, s.z); rotation.y = atan2(s.fx, s.fz)
	if hero:
		play("Jog_Fwd" if s.moving else ("Pistol_Aim_Neutral" if s.aim else "Idle"))
		return
	if s.dead > 0.0:
		if not was_dead: was_dead = true; cur = "Death01"; ap.speed_scale = 1.0; ap.play("Death01", 0.15)
		return
	if was_dead: was_dead = false; cur = ""
	if s.moving: play("Walk", clampf(s.sp / 0.55, 0.5, 1.8))
	else: play("Idle")

func freeze_pose() -> void:
	if cur == "" or cur == "Death01": return
	ap.play(cur, 0.0); ap.seek(0.4, true); ap.speed_scale = 0.0; frozen = true

func gp(i: int) -> Vector3: return skel.get_bone_global_pose(i).origin

# 讓骨頭在骨架座標裡多轉 q
func rot_world(i: int, q: Quaternion) -> void:
	var g := skel.get_bone_global_pose(i); var pi := skel.get_bone_parent(i)
	var pb := skel.get_bone_global_pose(pi).basis if pi >= 0 else Basis.IDENTITY
	skel.set_bone_pose_rotation(i, (pb.inverse() * (Basis(q) * g.basis)).orthonormalized().get_rotation_quaternion())

# 兩節手臂的反向運動：讓手碰到 target，手肘往 pole 的方向折
func arm_ik(up: int, lo: int, hand: int, target: Vector3, pole: Vector3) -> void:
	var vs := gp(up); var ve := gp(lo); var vw := gp(hand)
	var l1 := ve.distance_to(vs); var l2 := vw.distance_to(ve)
	var vd := target - vs; var ln := clampf(vd.length(), l1 * 0.2, (l1 + l2) * 0.995); vd = vd.normalized()
	var a := (l1 * l1 - l2 * l2 + ln * ln) / (2.0 * ln); var h := sqrt(maxf(0.0, l1 * l1 - a * a))
	var vp := (pole - vd * pole.dot(vd)).normalized()
	var va := (vd * a + vp * h).normalized()
	rot_world(up, Quaternion((ve - vs).normalized(), va))
	ve = gp(lo); vw = gp(hand); va = (vs + vd * ln - ve).normalized()
	rot_world(lo, Quaternion((vw - ve).normalized(), va))

func modify(dt: float) -> void:
	if st.is_empty(): return
	var sb := s_inv.basis
	if hero:
		if gun == null: return
		var k := 1.0 if frozen else 1.0 - exp(-dt * 14.0); hold = hold.interpolate_with(holds["aim" if st.aim else "low"], k)
		var gx := skel.get_bone_global_pose(B.spine_03) * hold * Transform3D(Basis.from_scale(gun.get_meta("scale")), Vector3.ZERO)
		gun.transform = gx
		arm_ik(B.upperarm_r, B.lowerarm_r, B.hand_r, gx * Vector3(0.0, -0.03, -0.07), sb * Vector3(-0.5, -1.0, -0.4))
		arm_ik(B.upperarm_l, B.lowerarm_l, B.hand_l, gx * Vector3(FORE.x + 0.02, FORE.y - 0.02, FORE.z - 0.07), sb * Vector3(0.5, -1.0, -0.3))
		return
	if st.dead > 0.0: return
	rot_world(B.spine_02, Quaternion((sb * Vector3(1, 0, 0)).normalized(), 0.3))
	rot_world(B.Head, Quaternion((sb * Vector3(0.5, 0.0, 1.0)).normalized(), 0.3))
	var s := sin(st.phase * 0.5) * 0.06; var f := 0.12 if st.wind > 0.0 else 0.0   # 追人時雙手往前伸
	arm_ik(B.upperarm_l, B.lowerarm_l, B.hand_l, s_inv * Vector3(0.16, 1.3 + s + f, 0.66 + f), sb * Vector3(0.5, -1.0, -0.2))
	arm_ik(B.upperarm_r, B.lowerarm_r, B.hand_r, s_inv * Vector3(-0.16, 1.24 - s + f, 0.62 + f), sb * Vector3(-0.5, -1.0, -0.2))
