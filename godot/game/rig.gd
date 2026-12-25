class_name Rig
extends Node3D
# 人物：把模型綁到動作檔的骨架上、播動作（照 src/body.js 的 attachBody、updateBody）。這一段只有空手的麥琪；槍與感染者在第 3 段加。
const BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]   # 模型裡骨頭編號的順序
const HEIGHT := 1.8
var skel: Skeleton3D
var ap: AnimationPlayer
var cur := ""
var sp := 0.0       # 平順化的速度：走、跑的切換標準不同，速度抖動時動作才不會一直從頭播
var run_f := 0.0
var run := false

func _init() -> void:
	var model: Node3D = load("res://pack/anims.scn").instantiate()
	add_child(model)
	skel = model.find_children("*", "Skeleton3D", true, false)[0]
	ap = model.find_children("*", "AnimationPlayer", true, false)[0]
	var s := Transform3D.IDENTITY   # 骨架 → 模型原點
	var nd: Node3D = skel
	while nd != model:
		s = nd.transform * s
		nd = nd.get_parent()
	var inv := s.affine_inverse()
	model.scale = Vector3.ONE * HEIGHT * 0.5 / ((s * skel.get_bone_global_rest(skel.find_bone("Head"))).origin.y + 0.24)
	var mesh: ArrayMesh = load("res://pack/maggie.res")
	var joints: Dictionary = mesh.get_meta("joints")
	for i in skel.get_bone_count():   # 骨架的關節移到這個模型的關節位置（父骨頭一定排在前面）
		var bn := skel.get_bone_name(i)
		if bn == "pelvis" or not joints.has(bn): continue
		var j: Array = joints[bn]
		var r := skel.get_bone_rest(i)
		r.origin = skel.get_bone_global_rest(skel.get_bone_parent(i)).affine_inverse() * (inv * Vector3(j[0], j[1], j[2]))
		skel.set_bone_rest(i, r)
		skel.set_bone_pose_position(i, r.origin)
	var skin := Skin.new()
	for bn: String in BONES: skin.add_named_bind(bn, skel.get_bone_global_rest(skel.find_bone(bn)).affine_inverse() * inv)
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = Mats.make("hero", {"u_face": load("res://pack/maggie-face.webp"), "u_cloth": load("res://pack/maggie-cloth.webp")})
	mi.skin = skin
	mi.layers = View.HERO_LAYER
	skel.add_child(mi)
	mi.skeleton = NodePath("..")
	ap.play("Idle_Loop")

func play(anim: String, k := 1.0) -> void:
	if cur != anim:
		cur = anim
		ap.play(anim, 0.15)
	ap.speed_scale = k

func tick(dt: float, speed: float, running: bool, sneak: bool) -> void:
	sp += (speed - sp) * minf(1.0, dt * 10.0)
	var v := maxf(sp, 0.06) if speed > 0.05 else sp
	run_f += ((1.0 if running else 0.0) - run_f) * minf(1.0, dt * 10.0)
	run = run_f > 0.7 if run else run_f > 0.9
	if v <= 0.05: play("Crouch_Idle_Loop" if sneak else "Idle_Loop")
	elif sneak: play("Crouch_Fwd_Loop", clampf(v / 0.75, 0.5, 1.8))
	elif run: play("Jog_Fwd_Loop", clampf(v / 1.6, 0.75, 1.6))
	else: play("Walk_Loop", clampf(v / 0.75, 0.5, 1.8))
