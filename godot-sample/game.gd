extends Control
# Godot 樣品的主場景：2 樓早餐廳＋麥琪＋FN FAL＋N 隻感染者，細像素畫風。
# 素材來自 tools/pack/bake.cjs（跟網頁測試場景同一包）；畫面設定跟 webtest/main.js 一項一項對照。
# 遊戲規則走 Godot 的多人介面：輸入用 RPC 送給房主，只有房主跑 Sim，開槍等事件再用 RPC 發給所有人。
# 單人時引擎預設的離線連線讓自己就是房主，所以同一套程式第 3 段接上 WebRTC 就能兩人玩，之後也能換成 Steam 連線。

const CAMDIR := Vector3(1.0, 1.25, 1.0)
const PIXN := 340.0      # 短邊幾個像素點（即時版畫質「高」）
const FAR := 200.0
const NEAR := 0.1

var room: Dictionary
var chars: Dictionary
var sim: Sim
var stats := Stats.new()
var pad: Pad
var vp: SubViewport
var view: TextureRect
var cam: Camera3D
var moon: DirectionalLight3D
var flash: SpotLight3D
var base: OmniLight3D
var muzzle_e := 0.0
var muzzle_pos := Vector3(0, -100, 0)
var post_mat: ShaderMaterial
var anim: PackedScene
var maggie: CharRig
var infected: Array[CharRig] = []
var inf_mesh := {}
var body_mat: ShaderMaterial
var tracers: Array = []
var label: Label
var hud: Control
var buttons := {}
var acc := 0.0
var view_h := 7.5
var booted := false
var pending_sp := ""
var freeze := 0.0     # 對照截圖用：規則跑到第幾秒就停住（兩邊停在同一刻）
var shadow_panel: ShadowPanel
var fixed := false            # 陰影面板的「固定照遠牆」：麥琪站著不動、燈固定照牆、規則停住
var fixed_saved := 20
var FIX_POS := Vector2(31.0, 21.5)   # 從這裡照向約 6.6 格外的北牆（碰撞圖上挑的，中間沒有東西擋，光錐兩側照到的也是牆）
var FIX_DIR := Vector2(0.5735764, -0.8191520)   # 305 度：在畫面上往右偏上
var build_commit := ""
var build_code := 0
var updater: Updater
const SAVE := "user://sample_save.json"   # 第一關就開始用的存檔（啟動次數、第一次啟動時間）：用來確認覆蓋安裝後存檔還在

# 啟動次數：每開一次遊戲加 1，跟第一關同一個檔，所以從第一關裝到現在都接得上
func load_runs() -> void:
	var runs := 0; var first := ""
	if FileAccess.file_exists(SAVE):
		var d = JSON.parse_string(FileAccess.get_file_as_string(SAVE))
		if d is Dictionary: runs = int(d.get("runs", 0)); first = str(d.get("first", ""))
	runs += 1
	if first == "": first = Time.get_datetime_string_from_system(false, true)
	var f := FileAccess.open(SAVE, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify({"runs": runs, "first": first})); f.close(); stats.save_line = "存檔：啟動 %d 次（第一次 %s）" % [runs, first]
	else: stats.save_line = "存檔：寫入失敗"

var my_input := {"mx": 0.0, "mz": 0.0, "fx": 1.0, "fz": 0.0, "aim": false}

# 校正與測試用的參數：電腦版從命令列（godot -- --n=20 …），網頁版從網址的 g=（例：?g=--fb=0.03,0.5,0.1+--only=flash）
func args() -> PackedStringArray:
	var a := OS.get_cmdline_user_args()
	if OS.has_feature("web"):
		var q := str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('g') || ''"))
		for x in q.split(" ", false): a.append(x)
	return a

func now_ms() -> float:
	if OS.has_feature("web"): return float(JavaScriptBridge.eval("performance.now()"))
	return Time.get_ticks_usec() / 1000.0

# 貼圖：補上縮小時用的小圖（mipmap），跟 three.js 的預設相同；不然低解析度下地板花紋會閃
func tex(path: String) -> Texture2D:
	var img: Image = (load(path) as Texture2D).get_image()
	if img.is_compressed(): img.decompress()
	img.generate_mipmaps(); return ImageTexture.create_from_image(img)

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	# 這個節點鋪滿整個畫面。Control 預設會把點到它的觸控吃掉，觸控就傳不到雙搖桿（pad.gd 收的是沒人要的觸控），所以設成不攔截
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	stats.name = "Godot 網頁版" if OS.has_feature("web") else ("Godot APK" if OS.get_name() == "Android" else "Godot 電腦版")
	if FileAccess.file_exists("res://build_info.json"):
		var bi = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json"))
		if bi is Dictionary: build_commit = str(bi.get("commit", "")); build_code = int(bi.get("code", 0)); stats.name += "・建置 " + build_commit
	load_runs()
	room = JSON.parse_string(FileAccess.get_file_as_string("res://pack/room.json"))
	chars = JSON.parse_string(FileAccess.get_file_as_string("res://pack/chars.json"))
	view_h = float(room.viewH)
	build_view(); build_lights(); build_room(); build_chars(); build_hud()
	sim = Sim.new(room); sim.add_player(1)
	get_viewport().size_changed.connect(resize); resize()
	var n := 20
	for a in args():
		if a.begins_with("--n="): n = int(a.substr(4))
		if a == "--auto": sim.auto = true
		if a == "--touchtest": var tt := TouchTest.new(); tt.g = self; add_child(tt)
		if a == "--uptest": var ut := UpdateTest.new(); ut.g = self; add_child(ut)
		if a == "--paneltest": var pt := PanelTest.new(); pt.g = self; add_child(pt)
		if a.begins_with("--freeze="): freeze = float(a.substr(9))
		if a == "--dbg": post_mat.set_shader_parameter("u_dbg", true)
		if a.begins_with("--only="):   # 校正用：只開一盞燈
			var o := a.substr(7)
			if o != "hemi": gset("zc_sky", Vector3.ZERO); gset("zc_gnd", Vector3.ZERO)
			if o != "moon": gset("zc_moon", Vector3.ZERO)
			if o != "flash": gset("zc_flash_col", Vector3.ZERO)
		if a == "--noflashshadow": flash.shadow_opacity = 0.0   # 校正用（不能用 shadow_enabled = false，原因見 shadow_panel.gd 的 apply）
		if a.begins_with("--sp="): pending_sp = a.substr(5)
		if a.begins_with("--fixat="): var q := a.substr(8).split(","); FIX_POS = Vector2(float(q[0]), float(q[1])); FIX_DIR = Vector2(float(q[2]), float(q[3])).normalized()   # 校正用：固定照牆的站位與方向   # 雲端截圖用：--sp=fix,panel,preset1,q0 …
		if a.begins_with("--sq="): RenderingServer.positional_soft_shadow_filter_set_quality(int(a.substr(5)) as RenderingServer.ShadowQuality)   # 校正用：陰影柔化品質 0～5
		if a.begins_with("--fb="): var q := a.substr(5).split(","); flash.shadow_bias = float(q[0]); flash.shadow_normal_bias = float(q[1]); flash.shadow_blur = float(q[2])   # 校正用：手電筒陰影的偏移、法線偏移、模糊
	if OS.has_feature("web"):
		var q := str(JavaScriptBridge.eval("location.search"))
		if q.contains("auto=1"): sim.auto = true
		var rf := RegEx.new(); rf.compile("[?&]freeze=([0-9.]+)"); var mf := rf.search(q)
		if mf: freeze = float(mf.get_string(1))
		var rx := RegEx.new(); rx.compile("[?&]n=(\\d+)"); var m := rx.search(q)
		if m: n = int(m.get_string(1))
	set_count(n)
	for L in [base, moon, flash]: assert(L.is_inside_tree(), "燈沒有放進場景：%s" % L)
	if not flash.is_inside_tree(): push_error("手電筒沒有放進場景")
	updater = Updater.new(); updater.my_code = build_code; updater.my_commit = build_commit; add_child(updater)
	shadow_panel = ShadowPanel.new(); shadow_panel.g = self; add_child(shadow_panel); layout_hud()
	for c in pending_sp.split(",", false):
		match c:
			"panel": shadow_panel.visible = true; layout_hud()
			"fix": set_fixed(true)
			"p1": shadow_panel.preset({"bits16": false, "size": 2048, "bias": 0.02, "nbias": 0.3, "q": 2})
			"p2": shadow_panel.preset({"bits16": false, "size": 2048, "bias": 0.008, "nbias": 0.05, "q": 2})
			"depthonly": shadow_panel.preset({"bits16": false, "size": 1024, "bias": 0.03, "nbias": 0.5, "q": 0})
			"saver": shadow_panel.preset(ShadowPanel.SAVER)
			"old": shadow_panel.preset({"bits16": true, "size": 1024, "bias": 0.03, "nbias": 0.5, "q": 0})
			"back": shadow_panel.vals.back = true; shadow_panel.apply()
			"p3": shadow_panel.preset({"bias": 0.08, "nbias": 1.5, "q": 2})
			"q0": shadow_panel.vals.q = 0; shadow_panel.apply()
			"off": shadow_panel.shadow_off = true; shadow_panel.apply()

# ---------------- 畫面：低解析度的子視窗 → 整數倍放大 ----------------
func build_view() -> void:
	vp = SubViewport.new(); vp.use_hdr_2d = true; vp.msaa_3d = Viewport.MSAA_DISABLED; vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	vp.positional_shadow_atlas_size = 1024; vp.positional_shadow_atlas_16_bits = false; vp.positional_shadow_atlas_quad_0 = Viewport.SHADOW_ATLAS_QUADRANT_SUBDIV_1   # 手電筒的陰影圖 1024、24 位元深度（16 位元在主人手機上整面點點，2026-12-18 實測，見 shadow_panel.gd）
	add_child(vp)
	var env := Environment.new(); env.background_mode = Environment.BG_COLOR; env.background_color = Color.BLACK; env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; env.ambient_light_color = Color.BLACK; env.ambient_light_energy = 0.0; env.ambient_light_sky_contribution = 0.0; env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var we := WorldEnvironment.new(); we.environment = env; vp.add_child(we); set_meta("env", env)
	cam = Camera3D.new(); cam.projection = Camera3D.PROJECTION_ORTHOGONAL; cam.keep_aspect = Camera3D.KEEP_HEIGHT; cam.size = view_h; cam.near = NEAR; cam.far = FAR; vp.add_child(cam); cam.make_current()
	var q := MeshInstance3D.new(); var qm := QuadMesh.new(); qm.size = Vector2(2, 2); q.mesh = qm; q.extra_cull_margin = 16384.0; q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	post_mat = ShaderMaterial.new(); post_mat.shader = preload("res://shaders/post.gdshader"); post_mat.set_shader_parameter("u_far", FAR - NEAR); q.material_override = post_mat
	cam.add_child(q); q.position = Vector3(0, 0, -1)
	view = TextureRect.new(); view.texture = vp.get_texture(); view.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST; view.stretch_mode = TextureRect.STRETCH_SCALE; view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(view)

func resize() -> void:
	var w := get_viewport().get_visible_rect().size
	var k: int = maxi(1, roundi(minf(w.x, w.y) / PIXN))
	var pw := int(w.x / k); var ph := int(w.y / k)
	vp.size = Vector2i(pw, ph); view.position = Vector2.ZERO; view.size = Vector2(pw * k, ph * k)
	post_mat.set_shader_parameter("u_res", Vector2(pw, ph))
	stats.res = "%d x %d（放大 %d 倍，螢幕 %d x %d）" % [pw, ph, k, int(w.x), int(w.y)]
	if hud: layout_hud()

# ---------------- 燈（照即時版室內、停電的設定；亮度公式寫在 shaders/lit.gdshaderinc） ----------------
func gset(k: String, v: Variant) -> void: RenderingServer.global_shader_parameter_set(k, v)
func v3(c: Array, k := 1.0) -> Vector3: return Vector3(c[0], c[1], c[2]) * k

func build_lights() -> void:
	var L := {}
	for x: Dictionary in room.lights:
		if x.intensity > 0.0: L[x.type] = x
	var h: Dictionary = L.HemisphereLight; var dl: Dictionary = L.DirectionalLight; var sl: Dictionary = L.SpotLight
	gset("zc_sky", v3(h.color, h.intensity)); gset("zc_gnd", v3(h.ground, h.intensity)); gset("zc_moon", v3(dl.color, dl.intensity))
	gset("zc_flash_col", v3(sl.color, sl.intensity)); gset("zc_flash_par", Vector4(cos(sl.angle), cos(sl.angle * (1.0 - sl.penumbra)), sl.distance, sl.decay))
	gset("zc_muz_col", Vector3.ZERO); gset("zc_muz_pos", Vector3(0, -100, 0))
	# 基底燈：不投影、範圍涵蓋整個場景；顏色只有綠色，著色器靠這個認出它
	base = OmniLight3D.new(); base.light_color = Color(0, 1, 0); base.light_energy = 1.0; base.omni_range = 500.0; base.omni_attenuation = 0.0; base.shadow_enabled = false; vp.add_child(base)
	moon = DirectionalLight3D.new(); moon.light_color = Color.WHITE; moon.light_energy = 1.0; moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL; moon.directional_shadow_max_distance = 90.0; moon.shadow_bias = 0.05; moon.shadow_normal_bias = 1.0; vp.add_child(moon)
	# 手電筒：引擎只負責陰影。衰減次方設 0、光錐邊緣的衰減設成幾乎沒有；引擎自己的距離衰減在著色器裡除掉，實際的衰減和光錐由著色器算
	flash = SpotLight3D.new(); flash.light_color = Color.WHITE; flash.light_energy = 1.0; flash.spot_range = 15.0; flash.spot_attenuation = 0.0
	flash.spot_angle = rad_to_deg(sl.angle) + 2.0; flash.spot_angle_attenuation = 0.02; flash.shadow_enabled = true; flash.shadow_bias = 0.03; flash.shadow_normal_bias = 0.5; flash.shadow_blur = 0.1; vp.add_child(flash)
	# 陰影：24 位元深度＋偏移 0.03／0.5（太小會有顆粒、16 位元會整面點點；主人手機 2026-12-18 實測，見 shadow_panel.gd）

# ---------------- 房間 ----------------
func build_room() -> void:
	for s: Dictionary in room.static:
		var pf := Marshalls.base64_to_raw(s.p).to_float32_array(); var nf := Marshalls.base64_to_raw(s.n).to_float32_array(); var n := pf.size() / 3
		var pos := PackedVector3Array(); pos.resize(n); var nor := PackedVector3Array(); nor.resize(n)
		for i in n: pos[i] = Vector3(pf[i * 3], pf[i * 3 + 1], pf[i * 3 + 2]); nor[i] = Vector3(nf[i * 3], nf[i * 3 + 1], nf[i * 3 + 2])
		var idx := Marshalls.base64_to_raw(s.i).to_int32_array()
		for i in range(0, idx.size(), 3): var t := idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = pos; a[Mesh.ARRAY_NORMAL] = nor; a[Mesh.ARRAY_INDEX] = idx; a[Mesh.ARRAY_CUSTOM0] = Marshalls.base64_to_raw(s.c).to_float32_array()
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
		var mi := MeshInstance3D.new(); mi.mesh = m; var mat := ShaderMaterial.new()
		if s.kind == "glass":
			mat.shader = preload("res://shaders/glass.gdshader"); mat.set_shader_parameter("opacity", float(s.opacity)); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		else:
			mat.shader = preload("res://shaders/vc.gdshader"); mat.set_shader_parameter("cut", s.kind == "cut"); mat.set_shader_parameter("rough", float(s.rough)); mat.set_shader_parameter("metal", float(s.get("metal", 0.0))); mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
		mi.material_override = mat; vp.add_child(mi)
	for gd: Dictionary in room.ground:
		var r: Array = gd.rect; var uv: Array = gd.uv; var y: float = gd.y; var fl: bool = gd.flipY
		var a := []; a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(r[0], y, r[1]), Vector3(r[2], y, r[1]), Vector3(r[2], y, r[3]), Vector3(r[0], y, r[3])])
		a[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.UP, Vector3.UP, Vector3.UP, Vector3.UP])
		var v0: float = 1.0 - uv[1] if fl else uv[1]; var v1: float = 1.0 - uv[3] if fl else uv[3]
		a[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(uv[0], v0), Vector2(uv[2], v0), Vector2(uv[2], v1), Vector2(uv[0], v1)])
		a[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 1, 2, 0, 2, 3])
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var mi := MeshInstance3D.new(); mi.mesh = m; var mat := ShaderMaterial.new(); mat.shader = preload("res://shaders/ground.gdshader")
		mat.set_shader_parameter("tex", tex("res://pack/" + gd.tex)); mat.set_shader_parameter("rough", float(gd.rough))
		if gd.get("rtex"): mat.set_shader_parameter("rtex", tex("res://pack/" + gd.rtex))
		mi.material_override = mat; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; vp.add_child(mi)

# ---------------- 人物 ----------------
func build_chars() -> void:
	anim = load("res://pack/quaternius-ual-anims.glb")
	# 動作只管轉動（和骨盆的位置）：骨頭的長度每個人物自己設。動作資源是共用的，改一次就好
	var tmp: Node = anim.instantiate(); var ap: AnimationPlayer = tmp.find_children("*", "AnimationPlayer", true, false)[0]
	for nm in ap.get_animation_list():
		var an := ap.get_animation(nm)
		for i in range(an.get_track_count() - 1, -1, -1):
			var ty := an.track_get_type(i); var bone := str(an.track_get_path(i)).get_slice(":", 1)
			if ty == Animation.TYPE_SCALE_3D or (ty == Animation.TYPE_POSITION_3D and bone != "root" and bone != "pelvis"): an.remove_track(i)
		an.loop_mode = Animation.LOOP_NONE if nm == "Death01" else Animation.LOOP_LINEAR
	tmp.free()
	var hm := ShaderMaterial.new(); hm.shader = preload("res://shaders/hero.gdshader"); hm.set_shader_parameter("u_face", tex("res://pack/maggie-face.webp")); hm.set_shader_parameter("u_cloth", tex("res://pack/maggie-cloth.webp"))
	maggie = CharRig.new(); vp.add_child(maggie); maggie.setup(chars.maggie, anim, CharRig.build_mesh(chars.maggie, true), hm, true)
	body_mat = ShaderMaterial.new(); body_mat.shader = preload("res://shaders/vc.gdshader"); body_mat.set_shader_parameter("rough", float(chars.infected[0].get("rough", 0.85)))

func set_count(n: int) -> void:
	sim.set_count(n)
	while infected.size() > n: var r: CharRig = infected.pop_back(); r.queue_free()
	while infected.size() < n:
		var e: Dictionary = sim.inf[infected.size()]; var k: int = int(e.id) % chars.infected.size()
		if not inf_mesh.has(k): inf_mesh[k] = CharRig.build_mesh(chars.infected[k], false)
		var r := CharRig.new(); vp.add_child(r); r.setup(chars.infected[k], anim, inf_mesh[k], body_mat, false); infected.append(r)
	stats.count = n; stats.reset(); stats.note("切換隻數"); update_buttons()

# ---------------- 多人介面：輸入 → 房主；事件 → 所有人 ----------------
@rpc("any_peer", "call_local", "unreliable_ordered")
func send_input(mx: float, mz: float, fx: float, fz: float, aim: bool) -> void:
	if not multiplayer.is_server(): return
	var id := multiplayer.get_remote_sender_id()
	if id == 0: id = multiplayer.get_unique_id()
	if not sim.players.has(id): return
	var p: Dictionary = sim.players[id]
	p.mx = clampf(mx, -1.0, 1.0); p.mz = clampf(mz, -1.0, 1.0); p.aim = aim
	if aim: var d := sqrt(fx * fx + fz * fz); if d > 0.001: p.fx = fx / d; p.fz = fz / d

@rpc("authority", "call_local", "unreliable")
func on_fire(x: float, z: float, fx: float, fz: float, ln: float) -> void:
	var t: Dictionary = {}
	for q: Dictionary in tracers:
		if q.t <= 0.0: t = q; break
	if t.is_empty():
		var mi := MeshInstance3D.new(); var qm := QuadMesh.new(); qm.size = Vector2(1.0, 0.02); qm.orientation = PlaneMesh.FACE_Y; qm.center_offset = Vector3(0.5, 0, 0); mi.mesh = qm
		var m := ShaderMaterial.new(); m.shader = preload("res://shaders/tracer.gdshader"); mi.material_override = m; mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; vp.add_child(mi)
		t = {"m": mi, "t": 0.0}; tracers.append(t)
	var mi2: MeshInstance3D = t.m; mi2.position = Vector3(x + fx * 0.35, 0.66, z + fz * 0.35); mi2.rotation = Vector3(0, atan2(-fz, fx), 0); mi2.scale = Vector3(maxf(0.1, ln - 0.35), 1, 1); mi2.visible = true; t.t = 0.08
	muzzle_pos = Vector3(x + fx * 0.4, 0.8, z + fz * 0.4); muzzle_e = 34.0

# ---------------- 每張畫面 ----------------
func _process(dt: float) -> void:
	dt = minf(dt, 0.25); stats.frame(now_ms())
	if not stats.running and sim.auto and stats.done: sim.auto = false; update_buttons()
	var hold := (updater != null and updater.is_open()) or fixed   # 更新視窗開著、陰影面板固定照牆：暫停遊戲，不收搖桿
	if updater != null and updater.is_open() and not stats.had_dialog: stats.had_dialog = true; stats.note("更新視窗")
	if hold: pad.l = {}; pad.r = {}; my_input.mx = 0.0; my_input.mz = 0.0; my_input.aim = false
	if not sim.auto and not hold:
		pad.apply(my_input)
		send_input.rpc_id(1, my_input.mx, my_input.mz, my_input.fx, my_input.fz, my_input.aim)
	if multiplayer.is_server():
		acc += dt; var n := 0; var t0 := Time.get_ticks_usec()
		if hold: acc = 0.0
		while acc >= Sim.TICK and n < 5 and (freeze <= 0.0 or sim.t < freeze):
			sim.step(); acc -= Sim.TICK; n += 1
			for ev: Dictionary in sim.events:
				if ev.k == "fire": on_fire.rpc(ev.x, ev.z, ev.fx, ev.fz, ev.len)
		if n == 5: acc = 0.0
		stats.sim_ms += ((Time.get_ticks_usec() - t0) / 1000.0 - stats.sim_ms) * 0.05
	var p: Dictionary = sim.players[1]
	if fixed: p.x = FIX_POS.x; p.z = FIX_POS.y; p.fx = FIX_DIR.x; p.fz = FIX_DIR.y; p.aim = false; p.moving = false
	maggie.update(p)
	for i in infected.size(): infected[i].update(sim.inf[i])
	if freeze > 0.0 and sim.t >= freeze:   # 對照截圖：動作也停在同一格
		for r: CharRig in [maggie] + infected: r.freeze_pose()
	for t: Dictionary in tracers:
		if t.t > 0.0:
			t.t -= dt
			if t.t <= 0.0: t.m.visible = false
	muzzle_e *= exp(-dt * 30.0); gset("zc_muz_pos", muzzle_pos); gset("zc_muz_col", Vector3(1.0, 0.6308, 0.2542) * muzzle_e)   # 0xffd08a 的線性值
	var ct := Vector3(p.x, 0.0, p.z)
	if fixed: ct += Vector3(0.7071, 0.0, -0.7071) * 1.15   # 固定照牆時鏡頭往右移一點：麥琪在面板右邊、被照的牆整面在畫面裡
	cam.position = ct + CAMDIR.normalized() * 60.0; cam.look_at(ct, Vector3.UP)
	moon.position = ct + Vector3(-10, 25, 6); moon.look_at(ct, Vector3.UP)
	var fp := Vector3(p.x + p.fx * 0.35, 0.78, p.z + p.fz * 0.35); var ft := Vector3(p.x + p.fx * 4.0, 0.2, p.z + p.fz * 4.0)
	flash.position = fp; flash.look_at(ft, Vector3.UP); base.position = ct
	gset("zc_flash_pos", fp); gset("zc_flash_dir", (ft - fp).normalized())
	RenderingServer.global_shader_parameter_set("zc_me", Vector2(p.x, p.z))
	stats.kills = sim.kills; stats.bites = p.bites
	if Engine.get_frames_drawn() % 15 == 0 or not booted:
		stats.update_line = (("版本代碼 %d・更新檢查：%s" % [build_code, updater.status]) if updater else "") + (("\n" + shadow_panel.gpu_line() + "\n" + shadow_panel.summary()) if shadow_panel else "")
		label.text = stats.text()
		if shadow_panel and shadow_panel.visible: layout_hud.call_deferred()
	if not booted and Engine.get_frames_drawn() > 2:
		booted = true; stats.load_ms = now_ms(); stats.note("啟動")
		if OS.has_feature("web"): JavaScriptBridge.eval("window.__READY = true")
		for a in args():
			if a.begins_with("--shot="): shot(a.substr(7))

# 陰影面板的「固定照遠牆」：只留一隻感染者站在光裡（看腳底的影子有沒有接上），規則停住
func set_fixed(on: bool) -> void:
	if on == fixed: return
	fixed = on
	if on:
		fixed_saved = stats.count; set_count(1)
		var e: Dictionary = sim.inf[0]; e.x = FIX_POS.x + FIX_DIR.x * 3.0 + 0.3; e.z = FIX_POS.y + FIX_DIR.y * 3.0 + 0.3; e.dead = 0.0; e.wind = 0.0; e.moving = false; e.fx = -FIX_DIR.x; e.fz = -FIX_DIR.y
	else:
		set_count(fixed_saved)

# 切到背景、回到前景（手機按主畫面鍵、拉下通知、網頁切到別的分頁）：記下來，停頓才知道是不是這個造成的
func _notification(what: int) -> void:
	if stats == null: return
	match what:
		NOTIFICATION_APPLICATION_FOCUS_OUT, NOTIFICATION_APPLICATION_PAUSED: stats.note("切到背景")
		NOTIFICATION_APPLICATION_FOCUS_IN, NOTIFICATION_APPLICATION_RESUMED: stats.note("回到前景")

func shot(path: String) -> void:   # 雲端自動截圖用：godot -- --shot=檔名 [--wait=秒]
	var w := 6.0
	for a in args():
		if a.begins_with("--wait="): w = float(a.substr(7))
	await get_tree().create_timer(w).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(path)
	print("SHOT ", path, " | ", stats.text().replace("\n", " | "))
	get_tree().quit()

# ---------------- 介面 ----------------
func build_hud() -> void:
	pad = Pad.new(); add_child(pad)
	hud = Control.new(); hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); hud.mouse_filter = Control.MOUSE_FILTER_IGNORE; add_child(hud)
	label = Label.new(); label.add_theme_constant_override("outline_size", 6); label.add_theme_color_override("font_outline_color", Color.BLACK); label.add_theme_color_override("font_color", Color.html("#f0ece0")); label.mouse_filter = Control.MOUSE_FILTER_IGNORE; hud.add_child(label)
	var box := HBoxContainer.new(); box.add_theme_constant_override("separation", 8); hud.add_child(box); set_meta("box", box)
	for n: int in [20, 50, 100]:
		var b := Button.new(); b.text = "%d 隻" % n; b.focus_mode = Control.FOCUS_NONE; b.pressed.connect(set_count.bind(n)); box.add_child(b); buttons[n] = b
	var sp := Button.new(); sp.text = "陰影調整"; sp.focus_mode = Control.FOCUS_NONE; box.add_child(sp); buttons["shadow"] = sp
	sp.pressed.connect(func(): shadow_panel.visible = not shadow_panel.visible; layout_hud(); update_buttons())
	var run := Button.new(); run.focus_mode = Control.FOCUS_NONE; box.add_child(run); buttons["run"] = run
	run.pressed.connect(func():
		if stats.running: stats.stop(); sim.auto = false
		else: stats.start(300); sim.auto = true
		update_buttons())
	layout_hud(); update_buttons()

# 避開前鏡頭、圓角的安全範圍（網頁版問瀏覽器，APK 問系統）
func safe_insets() -> Vector4:   # 左、上、右、下（實際像素）
	var w := get_viewport().get_visible_rect().size
	if OS.has_feature("web"):
		var js := "(function(){var d=document.getElementById('zc-safe');if(!d){d=document.createElement('div');d.id='zc-safe';d.style.cssText='position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';document.body.appendChild(d);}var s=getComputedStyle(d),r=window.devicePixelRatio||1;return [s.paddingLeft,s.paddingTop,s.paddingRight,s.paddingBottom].map(function(v){return parseFloat(v)*r}).join(',');})()"
		var a := str(JavaScriptBridge.eval(js)).split(",")
		if a.size() == 4: return Vector4(float(a[0]), float(a[1]), float(a[2]), float(a[3]))
		return Vector4.ZERO
	var sa := DisplayServer.get_display_safe_area(); var ss := DisplayServer.screen_get_size()
	if sa.size.x <= 0 or ss.x <= 0: return Vector4.ZERO
	return Vector4(maxf(0.0, sa.position.x), maxf(0.0, sa.position.y), maxf(0.0, ss.x - sa.end.x), maxf(0.0, ss.y - sa.end.y)) * (w.x / float(ss.x))

func layout_hud() -> void:
	var w := get_viewport().get_visible_rect().size; var k := clampf(w.y / 720.0 * 1.15, 0.6, 3.5); var s := safe_insets()
	pad.R = 56.0 * k
	label.add_theme_font_size_override("font_size", int(19 * k)); label.position = Vector2(s.x + 10 * k, s.y + 8 * k)
	var box: HBoxContainer = get_meta("box")
	for b: Button in box.get_children(): b.add_theme_font_size_override("font_size", int(19 * k)); b.custom_minimum_size = Vector2(0, 40 * k)
	box.reset_size(); box.position = Vector2(w.x - s.z - 10 * k - box.get_combined_minimum_size().x, s.y + 8 * k)
	if shadow_panel:   # 陰影面板：左邊、左上角數字的下面（麥琪在畫面正中，手電筒照向右上，右半邊留給被照的牆）
		var top := label.position.y + label.get_combined_minimum_size().y + 6 * k
		shadow_panel.position = Vector2(s.x + 10 * k, top); shadow_panel.size = Vector2(w.x * 0.40 - s.x - 10 * k, w.y - top - s.w - 8 * k)

func update_buttons() -> void:
	if buttons.is_empty(): return
	for n: int in [20, 50, 100]: buttons[n].modulate = Color(1.0, 0.55, 0.5) if stats.count == n else Color.WHITE
	buttons.run.text = "停止測試" if stats.running else "開始 5 分鐘測試"
	if buttons.has("shadow") and shadow_panel: buttons.shadow.modulate = Color(1.0, 0.55, 0.5) if shadow_panel.visible else Color.WHITE
	layout_hud()
