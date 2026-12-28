extends SceneTree
# 把 bake.cjs 讀出來的原始資料（pack/raw/）轉成 Godot 的 .scn／.res。由 bake.cjs 呼叫，不用自己跑。
const RAW := "res://pack/raw/"
const OUT := "res://pack/"
const LOOPS := ["Idle_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Pistol_Aim_Neutral", "Crouch_Idle_Loop", "Crouch_Fwd_Loop"]

const PARENT := {"spine_01": "pelvis", "spine_02": "spine_01", "spine_03": "spine_02", "neck_01": "spine_03", "Head": "neck_01", "clavicle_l": "spine_03", "upperarm_l": "clavicle_l", "lowerarm_l": "upperarm_l", "hand_l": "lowerarm_l", "clavicle_r": "spine_03", "upperarm_r": "clavicle_r", "lowerarm_r": "upperarm_r", "hand_r": "lowerarm_r", "thigh_l": "pelvis", "calf_l": "thigh_l", "foot_l": "calf_l", "ball_l": "foot_l", "thigh_r": "pelvis", "calf_r": "thigh_r", "foot_r": "calf_r", "ball_r": "foot_r"}

const BONES := ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head", "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l", "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r", "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]   # 和 game/rig.gd 一樣。這裡不能直接用 Rig：全新下載的倉庫要先轉檔，Godot 才認得遊戲裡的類別

func _initialize() -> void:
	for id: String in ["hotel_3f", "hotel_2f", "hotel_1f"]: floor_scene(id)
	parts("parts")
	parts("held")
	maggie()
	body("male_a")
	body("female_b")
	body("male_b")
	anims()
	own()
	leads()
	for k: String in ["items", "foes", "life", "grow", "credits"]:   # 數值表存成資源檔：json 要改匯出設定才會進內容包，那會動到殼
		var it := Resource.new()
		it.set_meta("d", read(k))
		keep(it, k + ".res")
	print("轉檔完成")
	quit()

func read(name: String) -> Dictionary: return JSON.parse_string(FileAccess.get_file_as_string(RAW + name + ".json"))
func raw(s: String) -> PackedByteArray: return Marshalls.base64_to_raw(s)
func s8(b: PackedByteArray, i: int) -> float: return (b[i] - 256 if b[i] > 127 else b[i]) / 127.0

func keep(res: Resource, name: String) -> void:
	var e := ResourceSaver.save(res, OUT + name, ResourceSaver.FLAG_COMPRESS)
	if e != OK: print("失敗 存不了 ", name, " ", e)

func mesh(d: Dictionary) -> ArrayMesh:
	var p := raw(d.p).to_float32_array()
	var nb := raw(d.n)
	var cb := raw(d.c)
	var n := p.size() / 3
	var pos := PackedVector3Array(); pos.resize(n)
	var nor := PackedVector3Array(); nor.resize(n)
	var col := PackedColorArray(); col.resize(n)
	for i in n:
		pos[i] = Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])
		nor[i] = Vector3(s8(nb, i * 3), s8(nb, i * 3 + 1), s8(nb, i * 3 + 2)).normalized()
		col[i] = Color8(cb[i * 4], cb[i * 4 + 1], cb[i * 4 + 2], cb[i * 4 + 3])
	return build(pos, nor, col, raw(d.i).to_int32_array())

func build(pos: PackedVector3Array, nor: PackedVector3Array, col: PackedColorArray, idx: PackedInt32Array, more := {}, flags := Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES) -> ArrayMesh:
	for i in range(0, idx.size(), 3):   # Godot 的正面是順時針，跟 three.js 相反
		var t := idx[i + 1]
		idx[i + 1] = idx[i + 2]
		idx[i + 2] = t
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = pos
	a[Mesh.ARRAY_NORMAL] = nor
	a[Mesh.ARRAY_COLOR] = col
	a[Mesh.ARRAY_INDEX] = idx
	for k: int in more: a[k] = more[k]
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, flags)
	return m

func pack(root: Node, name: String) -> void:
	for c in root.find_children("*", "", true, false): c.owner = root
	var s := PackedScene.new()
	s.pack(root)
	keep(s, name)
	root.free()

func floor_scene(id: String) -> void:
	var d := read(id)
	var root := Node3D.new()
	root.name = id
	var ms: Dictionary = d.mesh
	d.erase("mesh")
	for k: String in ["solid", "opq", "hard", "lit"]: d[k] = raw(d[k])
	root.set_meta("floor", d)
	for k: String in ms:
		var mi := MeshInstance3D.new()
		mi.name = k
		mi.mesh = mesh(ms[k])
		root.add_child(mi)
	pack(root, id + ".scn")

func parts(name: String) -> void:
	var d := read(name)
	var root := Node3D.new()
	root.name = name
	for k: String in d:
		var mi := MeshInstance3D.new()
		mi.name = k
		mi.mesh = mesh(d[k])
		root.add_child(mi)
	pack(root, name + ".scn")

# 麥琪：照設定圖做的模型（docs/CREDITS.md）。頂點停在設定圖的站姿，binds＝站姿 → 動作檔的 T 字；COLOR 是遠看用的顏色（附近 1.6 公分的平均）
func maggie() -> void:
	var d := read("maggie")
	var n := int(d.verts)
	var pb := raw(d.position)
	var nb := raw(d.normal)
	var ub := raw(d.uv)
	var cb := raw(d.color)
	var pos := PackedVector3Array(); pos.resize(n)
	var nor := PackedVector3Array(); nor.resize(n)
	var uv := PackedVector2Array(); uv.resize(n)
	var col := PackedColorArray(); col.resize(n)
	for i in n:
		pos[i] = Vector3(pb.decode_s16(i * 6), pb.decode_s16(i * 6 + 2), pb.decode_s16(i * 6 + 4)) / 16000.0
		nor[i] = Vector3(s8(nb, i * 3), s8(nb, i * 3 + 1), s8(nb, i * 3 + 2)).normalized()
		uv[i] = Vector2(ub.decode_u16(i * 4), ub.decode_u16(i * 4 + 2)) / 65535.0
		col[i] = Color8(cb[i * 3], cb[i * 3 + 1], cb[i * 3 + 2])
	var xb := raw(d.index)
	var idx := PackedInt32Array(); idx.resize(xb.size() / 2)
	for i in idx.size(): idx[i] = xb.decode_u16(i * 2)
	var w := PackedFloat32Array(); w.resize(n * 4)
	var wb := raw(d.skinWeight)
	for i in n * 4: w[i] = wb[i] / 255.0
	var m := build(pos, nor, col, idx, {Mesh.ARRAY_TEX_UV: uv, Mesh.ARRAY_BONES: PackedInt32Array(Array(raw(d.skinIndex))), Mesh.ARRAY_WEIGHTS: w}, 0)
	m.custom_aabb = AABB(Vector3(-1.5, -0.5, -1.5), Vector3(3, 3, 3))   # 動作會讓身體超出原本的範圍
	m.set_meta("joints", d.joints)
	m.set_meta("bones", BONES + d.joints.keys().filter(func(b: String) -> bool: return b not in BONES))   # 後面接手指
	m.set_meta("binds", d.binds.map(func(r: Array) -> Transform3D: return Transform3D(Basis(Vector3(r[0], r[3], r[6]), Vector3(r[1], r[4], r[7]), Vector3(r[2], r[5], r[8])), Vector3(r[9], r[10], r[11]))))
	keep(m, "maggie.res")
	var im := Image.load_from_file(ProjectSettings.globalize_path(RAW + "maggie.webp"))
	im.generate_mipmaps()
	var t := PortableCompressedTexture2D.new()
	t.keep_compressed_buffer = true   # 不設的話存檔時是空的
	t.create_from_image(im, PortableCompressedTexture2D.COMPRESSION_MODE_LOSSY, false, 0.9)
	keep(t, "maggie-skin.res")

# 感染者：換色在 body.gdshader 做，兩個模型就夠。CUSTOM0＝(明暗, 部位, 血管紋, 胸口血跡)，算法照 src/body.js 的 variantGeo
func body(name: String) -> void:
	var d := read(name)
	var pb := raw(d.position).to_float32_array()
	var cb := raw(d.color)
	var part := raw(d.part)
	var n := part.size()
	var pos := PackedVector3Array(); pos.resize(n)
	var nor := PackedVector3Array(); nor.resize(n)
	var col := PackedColorArray(); col.resize(n)
	var lum := PackedFloat32Array(); lum.resize(n)
	var mean := {}
	var cnt := {}
	for i in n:
		pos[i] = Vector3(pb[i * 3], pb[i * 3 + 1], pb[i * 3 + 2])
		col[i] = Color8(cb[i * 3], cb[i * 3 + 1], cb[i * 3 + 2])
		var l := col[i].srgb_to_linear()
		lum[i] = (l.r + l.g + l.b) / 3.0
		mean[part[i]] = mean.get(part[i], 0.0) + lum[i]
		cnt[part[i]] = cnt.get(part[i], 0) + 1
	var xb := raw(d.index)
	var idx := PackedInt32Array(); idx.resize(xb.size() / 2)
	for i in idx.size(): idx[i] = xb.decode_u16(i * 2)
	for i in range(0, idx.size(), 3):   # 模型檔沒有附法線：照三角形面積加權平均
		var f := (pos[idx[i + 1]] - pos[idx[i]]).cross(pos[idx[i + 2]] - pos[idx[i]])
		for k in 3: nor[idx[i + k]] += f
	var c0 := PackedFloat32Array(); c0.resize(n * 4)
	var J: Dictionary = d.joints
	for i in n:
		nor[i] = nor[i].normalized()
		var h := sin(i * 12.9898) * 43758.5453
		c0[i * 4] = lum[i] / maxf(mean[part[i]] / cnt[part[i]], 1e-4)
		c0[i * 4 + 1] = part[i]
		c0[i * 4 + 2] = 1.0 if part[i] == 0 and h - floorf(h) > 0.8 else 0.0
		c0[i * 4 + 3] = 1.0 if part[i] == 1 and pos[i].z > 0.04 and pos[i].y > J.spine_02[1] - 0.02 and pos[i].y < J.spine_03[1] + 0.2 and absf(pos[i].x) < 0.1 else 0.0
	var w := PackedFloat32Array(); w.resize(n * 4)
	var wb := raw(d.skinWeight)
	for i in n * 4: w[i] = wb[i] / 255.0
	var m := build(pos, nor, col, idx, {Mesh.ARRAY_CUSTOM0: c0, Mesh.ARRAY_BONES: PackedInt32Array(Array(raw(d.skinIndex))), Mesh.ARRAY_WEIGHTS: w}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.custom_aabb = AABB(Vector3(-2, -0.5, -2), Vector3(4, 3, 4))
	m.set_meta("joints", J)
	keep(m, name + ".res")

# 動作只管轉動（和骨盆的位置）：骨頭的縮放、長度由每個人物自己設
func anims() -> void:
	var doc := GLTFDocument.new()
	var st := GLTFState.new()
	if doc.append_from_file(ProjectSettings.globalize_path(RAW + "anims.glb"), st) != OK:
		print("失敗 動作檔讀不進來")
		return
	var root := doc.generate_scene(st)
	var ap: AnimationPlayer = root.find_children("*", "AnimationPlayer", true, false)[0]
	for nm in ap.get_animation_list():
		var an := ap.get_animation(nm)
		for i in range(an.get_track_count() - 1, -1, -1):
			var ty := an.track_get_type(i)
			var bone := str(an.track_get_path(i)).get_slice(":", 1)
			if ty == Animation.TYPE_SCALE_3D or (ty == Animation.TYPE_POSITION_3D and bone != "root" and bone != "pelvis"): an.remove_track(i)
		an.loop_mode = Animation.LOOP_PINGPONG if nm == "Interact" else Animation.LOOP_LINEAR if nm in LOOPS or nm + "_Loop" in LOOPS else Animation.LOOP_NONE
	var sk: Array = root.find_children("*", "Skeleton3D", true, false)
	if sk.is_empty(): print("失敗 動作檔沒有骨架")
	print("轉檔：動作 ", ap.get_animation_list(), "，骨頭 ", sk[0].get_bone_count())
	pack(root, "anims.scn")

# 麥琪和隊友自己的骨架與動作（tools/motion/ 產生的 motion.json）：T 字站姿，每根骨頭的座標方向都跟人一樣（左手 +x、上 +y、前 +z），擺動作時不用換算
func own() -> void:
	var d := read("motion")
	var J: Dictionary = read("maggie").joints
	var names: Array = BONES + J.keys().filter(func(b: String) -> bool: return b not in BONES)
	var root := Node3D.new()
	root.name = "own"
	root.set_meta("gait", d.gait)
	var sk := Skeleton3D.new()
	sk.name = "Skeleton3D"
	root.add_child(sk)
	for b: String in names:
		var i := sk.add_bone(b)
		var up: String = PARENT.get(b, "") if b in BONES else "hand" + b.right(2) if b.contains("_01_") else b.replace("_02_", "_01_")
		var o := Vector3(J[b][0], J[b][1], J[b][2])
		if up != "":
			sk.set_bone_parent(i, names.find(up))
			o -= Vector3(J[up][0], J[up][1], J[up][2])
		sk.set_bone_rest(i, Transform3D(Basis.IDENTITY, o))
	sk.reset_bone_poses()
	var ap := AnimationPlayer.new()
	ap.name = "AnimationPlayer"
	root.add_child(ap)
	var lib := AnimationLibrary.new()
	for k: String in d.clips:
		var c: Dictionary = d.clips[k]
		var an := Animation.new()
		var n := int(c.n)
		an.length = (n - 1) / 30.0
		an.loop_mode = Animation.LOOP_LINEAR if c.loop else Animation.LOOP_NONE
		var q := raw(c.rot)
		var p := raw(c.pos)
		for j in BONES.size():
			var t := an.add_track(Animation.TYPE_ROTATION_3D)
			an.track_set_path(t, "Skeleton3D:" + BONES[j])
			for i in n:
				var a := (i * BONES.size() + j) * 8
				an.rotation_track_insert_key(t, i / 30.0, Quaternion(q.decode_s16(a), q.decode_s16(a + 2), q.decode_s16(a + 4), q.decode_s16(a + 6)).normalized())
		var t := an.add_track(Animation.TYPE_POSITION_3D)
		an.track_set_path(t, "Skeleton3D:pelvis")
		for i in n: an.position_track_insert_key(t, i / 30.0, Vector3(p.decode_s16(i * 6), p.decode_s16(i * 6 + 2), p.decode_s16(i * 6 + 4)) / 10000.0)
		lib.add_animation(k, an)
	ap.add_animation_library("", lib)
	print("轉檔：自己的動作 ", ap.get_animation_list(), "，骨頭 ", sk.get_bone_count())
	pack(root, "own.scn")

# 每個音檔開頭有幾秒是空的（手槍 0.22 秒、撕咬 0.2 秒……）：播的時候跳過，聲音才對得上動作（sfx.gd）
func leads() -> void:
	var o := {}
	for f in DirAccess.get_files_at(OUT + "sfx"):
		if not f.ends_with(".mp3"): continue
		var s := AudioStreamMP3.load_from_file(OUT + "sfx/" + f)
		if s == null or s.get_length() > 5.0: continue   # 雨聲、雷聲、音樂不用
		var p := s.instantiate_playback()
		p.start()
		var a := p.mix_audio(1.0, int(s.get_length() * AudioServer.get_mix_rate()))
		var e := PackedFloat32Array()   # 每 2 毫秒最大多大聲
		var n := int(AudioServer.get_mix_rate() / 500.0)
		for i in range(0, a.size() - n, n):
			var m := 0.0
			for q in a.slice(i, i + n): m = maxf(m, maxf(absf(q.x), absf(q.y)))
			e.append(m)
		var top := 0.0
		for v in e: top = maxf(top, v)
		var i := 0
		var low := 0.4 if f.get_slice(".", 0).get_slice("_", 0) in ["step", "zstep", "stab", "bite"] else 0.12   # 前面先有一段悶悶的摩擦聲，真正那一下在後面：對準那一下
		while i < e.size() and e[i] < top * low: i += 1
		o[f] = snappedf(maxf(0.0, i / 500.0 - 0.004), 0.001)
	print("音檔開頭空白最多：", o.values().max(), " 秒，共 ", o.size(), " 個")
	var it := Resource.new()
	it.set_meta("d", o)
	keep(it, "leads.res")
