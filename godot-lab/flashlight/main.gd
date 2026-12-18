extends Control
# 手電筒最小場景（docs/proposals/PLAN_godot_migration.md 8.2）
# 目的：查「手電筒朝某些方向整個不亮」是引擎的問題，還是樣品自己寫的打光造成的。
# 只用引擎內建的 SpotLight3D、DirectionalLight3D、OmniLight3D 與 StandardMaterial3D，沒有任何自己寫的著色器。
# 鏡頭、手電筒的高度與朝向、陰影設定照樣品 godot-sample/game.gd。
#
# 雲端自動掃描：xvfb-run godot --rendering-driver opengl3 --path . -- --sweep [--step=1] [--out=結果.csv]
# 手機：按「手電筒轉一圈」朝 16 個方向各照一次；「全部掃描」每 5 度、所有位置、三組燈各掃一次。
# 手電筒用紅光、月光用藍光、基底燈用綠光：只讀紅色就是手電筒自己的亮度，不會被另外兩盞燈混到。

const CAMDIR := Vector3(1.0, 1.25, 1.0)   # 鏡頭方向（同樣品）
const PIXN := 340.0                       # 短邊幾個像素點（同樣品）
const VIEW_H := 7.5
const WALL_H := 2.6
const CUT_H := 0.4                        # 靠鏡頭那兩面牆切低，不然照到的地方會被牆擋住、量起來像沒亮
const WALL_T := 0.2
# 房間 x -6～6、z -4～4。北＝-z（北牆有門框），西＝-x。
const POSITIONS := [
	Vector2(-4, -2.5), Vector2(0, -2.5), Vector2(4, -2.5),
	Vector2(-4, 0), Vector2(0, 0), Vector2(4, 0),
	Vector2(-4, 2.5), Vector2(0, 2.5), Vector2(4, 2.5),
	Vector2(-2.6, -1.5), Vector2(2.6, 1.5), Vector2(0, -3.3), Vector2(-5.3, -3.3),
]
const DARK := 0.1   # 正中央紅色低於這個值（滿分 1）就算不亮
const VARIANTS := {
	"A": "只有手電筒，開陰影",
	"B": "只有手電筒，關陰影",
	"C": "手電筒＋月光＋基底燈（同樣品的三盞燈），都用內建打光",
}

var vp: SubViewport
var cam: Camera3D
var flash: SpotLight3D
var moon: DirectionalLight3D
var base: OmniLight3D
var body: MeshInstance3D
var view: TextureRect
var info: Label
var result: Label
var busy := false
var pos_i := 4
var variant := "A"
var angle := 0.0
var boxes: Array[AABB] = []   # 場景裡每個方塊的範圍：用來算手電筒正中央那條光線打到哪裡

func _ready() -> void:
	build_view()
	build_room()
	build_lights()
	build_ui()
	get_viewport().size_changed.connect(resize)
	resize()
	set_variant("A")
	place(POSITIONS[pos_i], 0.0)
	var args := OS.get_cmdline_user_args()
	if "--sweep" in args:
		var step := 1.0
		var out := "user://flashlight_sweep.csv"
		for a: String in args:
			if a.begins_with("--step="): step = float(a.substr(7))
			if a.begins_with("--out="): out = a.substr(6)
		await sweep(["A", "B", "C"], range(POSITIONS.size()), step, out)
		get_tree().quit()
	for a: String in args:   # 雲端截整個畫面（含按鈕）：--shot=檔名.png，先按一次「手電筒轉一圈」
		if a.begins_with("--shot="):
			await spin16()
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(a.substr(7))
			get_tree().quit()

# ---------------- 畫面：低解析度子視窗 → 整數倍放大（同樣品，但沒有後製） ----------------
func build_view() -> void:
	vp = SubViewport.new()
	vp.use_hdr_2d = true
	vp.msaa_3d = Viewport.MSAA_DISABLED
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	vp.positional_shadow_atlas_size = 1024
	vp.positional_shadow_atlas_16_bits = false   # 24 位元深度（主人手機實測，評估文件 3.4）
	vp.positional_shadow_atlas_quad_0 = Viewport.SHADOW_ATLAS_QUADRANT_SUBDIV_1
	add_child(vp)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0, 0, 0.5)   # 很淡的藍色環境光：手機上看得出房間輪廓，又不影響紅色（手電筒）的量測
	env.ambient_light_energy = 0.3
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var we := WorldEnvironment.new()
	we.environment = env
	vp.add_child(we)
	cam = Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.keep_aspect = Camera3D.KEEP_HEIGHT
	cam.size = VIEW_H
	cam.near = 0.1
	cam.far = 200.0
	vp.add_child(cam)
	cam.make_current()
	view = TextureRect.new()
	view.texture = vp.get_texture()
	view.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	view.stretch_mode = TextureRect.STRETCH_SCALE
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(view)

func resize() -> void:
	var w := get_viewport().get_visible_rect().size
	var k: int = maxi(1, roundi(minf(w.x, w.y) / PIXN))
	vp.size = Vector2i(int(w.x / k), int(w.y / k))
	view.position = Vector2.ZERO
	view.size = Vector2(vp.size) * k

# ---------------- 房間：牆、柱子都是有厚度的封閉方塊（內建 BoxMesh，三角形方向正確） ----------------
func box(size: Vector3, center: Vector3, col := Color(0.8, 0.8, 0.8)) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var m := BoxMesh.new()
	m.size = size
	mi.mesh = m
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mat.roughness = 1.0
	mat.metallic_specular = 0.0
	mi.material_override = mat
	mi.position = center
	vp.add_child(mi)
	boxes.append(AABB(center - size / 2, size))
	return mi

func build_room() -> void:
	box(Vector3(40, 0.1, 40), Vector3(0, -0.05, 0), Color(0.6, 0.6, 0.6))   # 地板（比房間大，切低的牆外面也有地板）
	box(Vector3(WALL_T, WALL_H, 8 + WALL_T), Vector3(-6, WALL_H / 2, 0))     # 西牆
	box(Vector3(WALL_T, CUT_H, 8 + WALL_T), Vector3(6, CUT_H / 2, 0))        # 東牆（切低）
	box(Vector3(12 + WALL_T, CUT_H, WALL_T), Vector3(0, CUT_H / 2, 4))       # 南牆（切低）
	# 北牆：中間留 1 公尺寬的門，兩邊有門框柱
	box(Vector3(5.6, WALL_H, WALL_T), Vector3(-3.3, WALL_H / 2, -4))
	box(Vector3(5.6, WALL_H, WALL_T), Vector3(3.3, WALL_H / 2, -4))
	box(Vector3(1.0, 0.5, WALL_T), Vector3(0, WALL_H - 0.25, -4))           # 門楣
	box(Vector3(0.1, WALL_H, 0.3), Vector3(-0.55, WALL_H / 2, -4))          # 門框柱
	box(Vector3(0.1, WALL_H, 0.3), Vector3(0.55, WALL_H / 2, -4))
	box(Vector3(0.4, WALL_H, 0.4), Vector3(-2, WALL_H / 2, -1.5))           # 柱子
	box(Vector3(0.4, WALL_H, 0.4), Vector3(2, WALL_H / 2, 1.5))
	box(Vector3(1.2, 0.75, 0.8), Vector3(-3.5, 0.375, 2), Color(0.7, 0.55, 0.4))   # 桌子
	# 麥琪的替身：膠囊，會投影（樣品裡麥琪也會投影）
	body = MeshInstance3D.new()
	var cm := CapsuleMesh.new()
	cm.radius = 0.25
	cm.height = 1.7
	body.mesh = cm
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color(0.5, 0.5, 0.55)
	body.material_override = bm
	vp.add_child(body)

# ---------------- 燈：參數同樣品，但亮度、衰減、光錐全部交給引擎算 ----------------
func build_lights() -> void:
	flash = SpotLight3D.new()
	flash.light_color = Color(1, 0, 0)
	flash.light_energy = 3.0
	flash.spot_range = 13.0                    # 即時版 SpotLight(…, 13, .42, .55, 1)
	flash.spot_attenuation = 1.0
	flash.spot_angle = rad_to_deg(0.42) + 2.0  # 同樣品
	flash.spot_angle_attenuation = 0.5
	flash.shadow_enabled = true
	flash.shadow_bias = 0.03
	flash.shadow_normal_bias = 0.5
	flash.shadow_blur = 0.1
	vp.add_child(flash)
	moon = DirectionalLight3D.new()
	moon.light_color = Color(0, 0, 0.35)
	moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	moon.directional_shadow_max_distance = 90.0
	moon.shadow_bias = 0.05
	moon.shadow_normal_bias = 1.0
	vp.add_child(moon)
	base = OmniLight3D.new()
	base.light_color = Color(0, 0.15, 0)
	base.omni_range = 500.0
	base.omni_attenuation = 0.0
	base.shadow_enabled = false
	vp.add_child(base)

func set_variant(v: String) -> void:
	variant = v
	flash.shadow_enabled = v != "B"
	moon.visible = v == "C"
	base.visible = v == "C"
	update_info()

# 站在 p、朝 deg 度（0＝東 +x、90＝南 +z、180＝西、270＝北 -z）
func place(p: Vector2, deg: float) -> void:
	angle = deg
	var f := Vector2(cos(deg_to_rad(deg)), sin(deg_to_rad(deg)))
	var ct := Vector3(p.x, 0.0, p.y)
	cam.position = ct + CAMDIR.normalized() * 60.0
	cam.look_at(ct, Vector3.UP)
	moon.position = ct + Vector3(-10, 25, 6)
	moon.look_at(ct, Vector3.UP)
	base.position = ct
	body.position = Vector3(p.x, 0.85, p.y)
	var fp := Vector3(p.x + f.x * 0.35, 0.78, p.y + f.y * 0.35)
	var ft := Vector3(p.x + f.x * 4.0, 0.2, p.y + f.y * 4.0)
	flash.position = fp
	flash.look_at(ft, Vector3.UP)

# 光線打到最近的方塊：回傳距離，沒打到回傳 INF（板塊法）
func ray_hit(o: Vector3, d: Vector3, extra: Array[AABB] = []) -> float:
	var best := INF
	for bx: AABB in boxes + extra:
		var t0 := -INF
		var t1 := INF
		var ok := true
		for k in 3:
			if absf(d[k]) < 1e-9:
				if o[k] < bx.position[k] or o[k] > bx.end[k]: ok = false; break
			else:
				var a := (bx.position[k] - o[k]) / d[k]
				var b := (bx.end[k] - o[k]) / d[k]
				t0 = maxf(t0, minf(a, b))
				t1 = minf(t1, maxf(a, b))
		if ok and t1 >= maxf(t0, 0.0) and t0 > 1e-4: best = minf(best, t0)
	return best

# 量一次：
# x＝手電筒正中央那條光線打到的點，在畫面上（周圍 5×5 個像素）紅色的最大值；-1＝那個點被擋住、鏡頭看不到；-2＝超出手電筒範圍
# y＝整個畫面紅色的平均值（只供參考：光被牆擋住時本來就會變暗）
func measure() -> Vector2:
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var img := vp.get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	var d := img.get_data()
	var s := 0
	for i in range(0, d.size(), 4): s += d[i]
	var mean := float(s) / (d.size() / 4) / 255.0
	var dir := -flash.global_transform.basis.z
	var t := ray_hit(flash.global_position, dir)
	if t > flash.spot_range: return Vector2(-2, mean)
	var hit := flash.global_position + dir * t
	# 鏡頭看不看得到這個點：方塊和麥琪的替身（用外框近似）都可能擋住
	var body_box := AABB(body.position - Vector3(0.25, 0.85, 0.25), Vector3(0.5, 1.7, 0.5))
	if ray_hit(hit - dir * 0.005, CAMDIR.normalized(), [body_box]) < INF: return Vector2(-1, mean)
	var px := cam.unproject_position(hit)
	var best := 0
	for yy in range(-2, 3):
		for xx in range(-2, 3):
			var q := Vector2i(int(px.x) + xx, int(px.y) + yy)
			if q.x >= 0 and q.y >= 0 and q.x < img.get_width() and q.y < img.get_height():
				best = maxi(best, d[(q.y * img.get_width() + q.x) * 4])
	return Vector2(best / 255.0, mean)

# 掃描：每個燈組、每個位置轉一圈。手電筒正中央照到的點（鏡頭看得到的話）紅色低於 DARK 就算「不亮」
func sweep(vs: Array, ps: Array, step: float, out: String) -> Dictionary:
	busy = true
	var lines := PackedStringArray(["variant,pos,x,z,angle,center_red,mean_red"])
	var skipped := 0
	var dark := []
	var t0 := Time.get_ticks_msec()
	for v: String in vs:
		set_variant(v)
		for pi: int in ps:
			var p: Vector2 = POSITIONS[pi]
			var deg := 0.0
			while deg < 360.0 - 0.0001:
				place(p, deg)
				var m: Vector2 = await measure()
				lines.append("%s,%d,%.2f,%.2f,%.2f,%.4f,%.6f" % [v, pi, p.x, p.y, deg, m.x, m.y])
				if m.x < 0.0: skipped += 1
				elif m.x < DARK: dark.append("%s 位置%d(%.1f,%.1f) %.1f° 正中央 %.3f" % [v, pi, p.x, p.y, deg, m.x])
				deg += step
			result.text = "掃描中：燈組 %s 位置 %d／%d，目前不亮 %d 個" % [v, pi + 1, POSITIONS.size(), dark.size()]
	var f := FileAccess.open(out, FileAccess.WRITE)
	if f:
		f.store_string("\n".join(lines) + "\n")
		f.close()
	var total := lines.size() - 1
	var summary := "掃描完成：%d 次，不亮 %d 次（另有 %d 次照到的點鏡頭看不到或超出範圍，不算），%.0f 秒。%s" % [total, dark.size(), skipped, (Time.get_ticks_msec() - t0) / 1000.0, gpu_line()]
	print("SWEEP ", summary)
	for x: String in dark: print("DARK ", x)
	result.text = summary + ("\n" + "\n".join(dark.slice(0, 12)) if dark.size() > 0 else "\n每個方向都亮。")
	busy = false
	place(POSITIONS[pos_i], angle)
	return {"total": total, "dark": dark}

# ---------------- 手機上的按鈕 ----------------
func gpu_line() -> String:
	return "GPU：%s（%s）" % [RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_api_version()]

func update_info() -> void:
	if info:
		info.text = "手電筒最小場景・燈組 %s：%s\n位置 %d／%d，朝 %.0f°（0＝東、270＝北）\n%s" % [variant, VARIANTS[variant], pos_i + 1, POSITIONS.size(), angle, gpu_line()]

func build_ui() -> void:
	# 中文字用系統字型（安卓內建 Noto CJK）：實驗場景不放字型檔
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Noto Sans CJK TC", "Noto Sans TC", "WenQuanYi Zen Hei", "sans-serif"])
	theme = Theme.new()
	theme.default_font = font
	var box := VBoxContainer.new()
	box.position = Vector2(12, 12)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(box)
	info = Label.new()
	box.add_child(info)
	var row := HBoxContainer.new()
	box.add_child(row)
	var defs := [
		["手電筒轉一圈", func(): spin16()],
		["換位置", func(): pos_i = (pos_i + 1) % POSITIONS.size(); place(POSITIONS[pos_i], angle); update_info()],
		["換燈組", func(): set_variant({"A": "B", "B": "C", "C": "A"}[variant]); place(POSITIONS[pos_i], angle)],
		["全部掃描", func(): sweep(["A", "B", "C"], range(POSITIONS.size()), 5.0, "user://flashlight_sweep.csv")],
	]
	for d: Array in defs:
		var b := Button.new()
		b.text = d[0]
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(0, 56)
		b.add_theme_font_size_override("font_size", 24)
		var cb: Callable = d[1]
		b.pressed.connect(func(): if not busy: cb.call())
		row.add_child(b)
	result = Label.new()
	result.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	result.custom_minimum_size = Vector2(700, 0)
	box.add_child(result)
	for l: Label in [info, result]:
		l.add_theme_font_size_override("font_size", 20)
		l.add_theme_color_override("font_outline_color", Color.BLACK)
		l.add_theme_constant_override("outline_size", 6)

# 16 個方向各照一次，每個方向停一下讓人看得到
func spin16() -> void:
	busy = true
	var res := PackedStringArray()
	var bad := PackedStringArray()
	var hidden := 0
	for i in 16:
		var deg := i * 22.5
		place(POSITIONS[pos_i], deg)
		update_info()
		var m: Vector2 = await measure()
		res.append("%.1f°:%s" % [deg, "看不到" if m.x < 0.0 else "%.2f" % m.x])
		if m.x < 0.0: hidden += 1
		elif m.x < DARK: bad.append("%.1f°" % deg)
		await get_tree().create_timer(0.25).timeout
	var head := ("看得到的 %d 個方向都亮" % (16 - hidden)) if bad.is_empty() else ("不亮的方向：" + "、".join(bad))
	if hidden > 0: head += "；另外 %d 個方向照到的點被擋住、鏡頭看不到（換位置再試）" % hidden
	result.text = head + "\n" + "  ".join(res)
	busy = false
