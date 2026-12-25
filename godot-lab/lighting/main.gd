extends Control
# 打光實驗（docs/proposals/PLAN_godot_migration.md 8.3）：只用引擎內建的燈與材質，沒有自己寫的著色器。
# 同一個場景分別用「相容模式」和「Mobile 渲染」開，主人在手機上看哪一個能接受（渲染方式在選單切換，要重開 App）。
# 「疊加檢查」：分別只開月光、手電筒、營火各拍一張，再全開拍一張，算「全開 ÷ 三張相加」。
# 1.00 表示燈疊在一起時亮度算對了；樣品在相容模式用自己的打光量到約 2.2（偏亮）。

const CAMDIR := Vector3(1.0, 1.25, 1.0)   # 鏡頭方向、像素大小同樣品
const PIXN := 340.0
const VIEW_H := 7.5
const WALL_H := 2.6
const CUT_H := 0.4
const WALL_T := 0.2
const RX := 7.0   # 房間 x -7～7、z -5～5（北＝-z）
const RZ := 5.0
const ME := Vector2(0.5, 0.8)

var vp: SubViewport
var cam: Camera3D
var env: Environment
var moon: DirectionalLight3D
var flash: SpotLight3D
var fire: OmniLight3D
var infected: Array[MeshInstance3D] = []
var on := {"月光": true, "手電筒": true, "營火": true, "環境光": true}
var auto_spin := true
var frozen := false
var t := 0.0
var btns := {}
var result: Label

func _ready() -> void:
	Hud.ensure()
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	build_view()
	build_room()
	build_lights()
	build_ui()
	get_viewport().size_changed.connect(resize)
	resize()
	apply_lights()
	var me := Vector3(ME.x, 0.0, ME.y)
	cam.position = me + CAMDIR.normalized() * 60.0
	cam.look_at(me, Vector3.UP)
	for a: String in OS.get_cmdline_user_args():   # 雲端：--check 印出疊加比後結束；--shot=檔名 截圖後結束
		if a == "--check":
			await get_tree().create_timer(1.0).timeout
			print("CHECK ", await overlap_check())
			get_tree().quit()
		if a.begins_with("--shot="):
			await get_tree().create_timer(3.0).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png(a.substr(7))
			get_tree().quit()

# ---------------- 畫面：低解析度子視窗 → 整數倍放大（同樣品，沒有後製） ----------------
func build_view() -> void:
	vp = SubViewport.new()
	vp.use_hdr_2d = false   # 不能開：Mobile 渲染開了會輸出沒轉換的線性亮度，貼到螢幕上整片偏暗（相容模式會忽略這個選項）。樣品開它是因為自己寫的後製要讀線性亮度
	vp.msaa_3d = Viewport.MSAA_DISABLED
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	vp.positional_shadow_atlas_size = 2048
	vp.positional_shadow_atlas_16_bits = false   # 24 位元深度（主人手機實測，評估文件 3.4）
	add_child(vp)
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.10, 0.11, 0.16)   # 停電的室內：很暗、偏藍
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
	var view := TextureRect.new()
	view.name = "View"
	view.texture = vp.get_texture()
	view.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	view.stretch_mode = TextureRect.STRETCH_SCALE
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(view)

func resize() -> void:
	Hud.fit_view(vp, get_node("View"), PIXN)

# ---------------- 房間：早餐廳大小，牆與家具都是有厚度的方塊 ----------------
func mat(c: Color, rough := 0.9) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	return m

func box(size: Vector3, center: Vector3, m: StandardMaterial3D, shadow_only := false) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	mi.mesh = b
	mi.material_override = m
	mi.position = center
	if shadow_only: mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
	vp.add_child(mi)
	return mi

func build_room() -> void:
	var floor_m := mat(Color(0.36, 0.25, 0.16), 0.8)   # 木地板
	var wall_m := mat(Color(0.55, 0.50, 0.42))         # 壁紙
	var wood := mat(Color(0.42, 0.28, 0.17), 0.7)
	var cloth := mat(Color(0.75, 0.73, 0.68))          # 桌巾
	var stone := mat(Color(0.5, 0.5, 0.5))
	box(Vector3(40, 0.1, 40), Vector3(0, -0.05, 0), floor_m)
	# 北牆
	box(Vector3(2 * RX + WALL_T, WALL_H, WALL_T), Vector3(0, WALL_H / 2, -RZ), wall_m)
	# 西牆：三扇窗（窗臺 0.9 公尺、窗高 1.3 公尺），月光從這裡進來
	var zs := [-RZ, -3.0, -2.0, 0.0, 1.0, 3.0, 4.0, RZ]   # 牆段的邊界，窗在 -3～-2、0～1、3～4
	for i in range(0, zs.size() - 1):
		var z0: float = zs[i]
		var z1: float = zs[i + 1]
		var c := Vector3(-RX, 0, (z0 + z1) / 2)
		if i % 2 == 1:   # 窗
			box(Vector3(WALL_T, 0.9, z1 - z0), c + Vector3(0, 0.45, 0), wall_m)
			box(Vector3(WALL_T, WALL_H - 2.2, z1 - z0), c + Vector3(0, (WALL_H + 2.2) / 2, 0), wall_m)
		else:
			box(Vector3(WALL_T, WALL_H, z1 - z0), c + Vector3(0, WALL_H / 2, 0), wall_m)
	# 靠鏡頭的東牆、南牆：看得到的只有 0.4 公尺，上面的部分只投影不顯示（跟遊戲裡切開牆面一樣，月光不會從切開的地方灌進來）
	box(Vector3(WALL_T, CUT_H, 2 * RZ), Vector3(RX, CUT_H / 2, 0), wall_m)
	box(Vector3(WALL_T, WALL_H - CUT_H, 2 * RZ), Vector3(RX, (WALL_H + CUT_H) / 2, 0), wall_m, true)
	box(Vector3(2 * RX, CUT_H, WALL_T), Vector3(0, CUT_H / 2, RZ), wall_m)
	box(Vector3(2 * RX, WALL_H - CUT_H, WALL_T), Vector3(0, (WALL_H + CUT_H) / 2, RZ), wall_m, true)
	# 柱子、自助餐檯、桌椅
	for p in [Vector2(-2.5, -1.0), Vector2(2.5, -1.0)]:
		box(Vector3(0.45, WALL_H, 0.45), Vector3(p.x, WALL_H / 2, p.y), stone)
	box(Vector3(5.0, 0.9, 0.7), Vector3(0, 0.45, -RZ + 0.55), wood)
	for tx in [-4.5, -1.5, 1.5, 4.5]:
		for tz in [-2.5, 1.0, 3.5]:
			if Vector2(tx, tz).distance_to(ME) < 1.5: continue
			box(Vector3(1.0, 0.75, 1.0), Vector3(tx, 0.375, tz), cloth)
			for d in [Vector2(0.75, 0), Vector2(-0.75, 0), Vector2(0, 0.75), Vector2(0, -0.75)]:
				box(Vector3(0.42, 0.9, 0.42), Vector3(tx + d.x, 0.45, tz + d.y), wood)
	box(Vector3(0.6, 0.25, 0.6), Vector3(4.6, 0.125, -1.0), mat(Color(0.25, 0.2, 0.15)))   # 營火的柴堆
	# 麥琪（替身）與 20 個感染者（替身，會走動，讓每秒張數有參考價值）
	var me := MeshInstance3D.new()
	var cm := CapsuleMesh.new()
	cm.radius = 0.25
	cm.height = 1.7
	me.mesh = cm
	me.material_override = mat(Color(0.45, 0.45, 0.5))
	me.position = Vector3(ME.x, 0.85, ME.y)
	vp.add_child(me)
	var inf_m := mat(Color(0.35, 0.38, 0.33))
	for i in 20:
		var mi := MeshInstance3D.new()
		mi.mesh = cm
		mi.material_override = inf_m
		vp.add_child(mi)
		infected.append(mi)

func build_lights() -> void:
	moon = DirectionalLight3D.new()
	moon.light_color = Color(0.62, 0.70, 0.95)
	moon.light_energy = 0.9
	moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	moon.directional_shadow_max_distance = 40.0
	moon.shadow_bias = 0.05
	moon.shadow_normal_bias = 1.0
	moon.rotation_degrees = Vector3(-35, -70, 0)   # 從西邊斜斜照進窗戶
	vp.add_child(moon)
	flash = SpotLight3D.new()
	flash.light_color = Color(1.0, 0.95, 0.86)   # 即時版 0xfff1dc
	flash.light_energy = 3.0
	flash.spot_range = 13.0
	flash.spot_attenuation = 1.0
	flash.spot_angle = rad_to_deg(0.42)
	flash.spot_angle_attenuation = 0.6
	flash.shadow_enabled = true
	flash.shadow_bias = 0.03
	flash.shadow_normal_bias = 0.5
	vp.add_child(flash)
	fire = OmniLight3D.new()
	fire.light_color = Color(1.0, 0.55, 0.22)
	fire.light_energy = 1.5
	fire.omni_range = 6.0
	fire.omni_attenuation = 1.2
	fire.shadow_enabled = true
	fire.shadow_bias = 0.05
	fire.position = Vector3(4.6, 0.6, -1.0)
	vp.add_child(fire)

func apply_lights() -> void:
	moon.visible = on["月光"]
	flash.visible = on["手電筒"]
	fire.visible = on["營火"]
	env.ambient_light_energy = 1.0 if on["環境光"] else 0.0
	for k: String in btns:
		if on.has(k): btns[k].text = "%s：%s" % [k, "開" if on[k] else "關"]
	if btns.has("spin"): btns.spin.text = "手電筒自動轉：%s" % ("開" if auto_spin else "關")

func _process(dt: float) -> void:
	if frozen: return
	t += dt
	# 手電筒：朝畫面上方（背對鏡頭）左右來回掃
	var deg := 225.0 + (sin(t * 0.6) * 70.0 if auto_spin else 0.0)
	var f := Vector2(cos(deg_to_rad(deg)), sin(deg_to_rad(deg)))
	flash.position = Vector3(ME.x + f.x * 0.35, 0.78, ME.y + f.y * 0.35)
	flash.look_at(Vector3(ME.x + f.x * 4.0, 0.2, ME.y + f.y * 4.0), Vector3.UP)
	fire.light_energy = 1.5 + 0.25 * sin(t * 13.0) * sin(t * 7.3)
	for i in infected.size():   # 在兩排桌子之間的走道繞圈
		var a := t * 0.25 + i * TAU / infected.size()
		infected[i].position = Vector3(cos(a) * 5.6, 0.85, -0.6 + sin(a) * 3.6)

# ---------------- 疊加檢查 ----------------
func grab() -> Image:
	for _w in 3: await RenderingServer.frame_post_draw
	var img := vp.get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	img.srgb_to_linear()   # 畫面存的是編碼過的值（sRGB），先換回線性亮度，相加才有物理意義
	img.convert(Image.FORMAT_RGBAF)
	return img

func lum_sum(img: Image) -> PackedFloat32Array:
	var d := img.get_data().to_float32_array()
	var out := PackedFloat32Array()
	out.resize(d.size() / 4)
	for i in out.size():
		out[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]
	return out

func overlap_check() -> String:
	var keep := on.duplicate()
	frozen = true
	var shots := {}
	for k in ["無", "月光", "手電筒", "營火", "全開"]:
		for x in ["月光", "手電筒", "營火"]:
			on[x] = k == "全開" or k == x
		on["環境光"] = false
		apply_lights()
		shots[k] = lum_sum(await grab())
	var base: PackedFloat32Array = shots["無"]
	var sums := {}
	for k in ["月光", "手電筒", "營火", "全開"]:
		var a: PackedFloat32Array = shots[k]
		var s := 0.0
		for i in a.size(): s += a[i] - base[i]
		sums[k] = s
	var parts: float = sums["月光"] + sums["手電筒"] + sums["營火"]
	var ratio: float = sums["全開"] / parts if parts > 0.0 else 0.0
	on = keep
	frozen = false
	apply_lights()
	return "疊加比 %.2f（%s；1.00＝燈疊在一起亮度正確，大於 1 就是偏亮。樣品自己的打光在相容模式是 2.2）" % [ratio, Hud.renderer_name()]

# ---------------- 手機上的按鈕 ----------------
func build_ui() -> void:
	var box := VBoxContainer.new()
	box.position = Vector2(12, 12)
	box.custom_minimum_size = Vector2(700, 0)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(box)
	var title := Hud.label("打光實驗：只用引擎內建打光。在選單切換相容模式／Mobile 渲染後比較")
	box.add_child(title)
	var row := HFlowContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(row)
	for k in ["月光", "手電筒", "營火", "環境光"]:
		btns[k] = Hud.button(row, k, func(): on[k] = not on[k]; apply_lights())
	btns["spin"] = Hud.button(row, "手電筒自動轉", func(): auto_spin = not auto_spin; apply_lights())
	Hud.button(row, "疊加檢查", func():
		result.text = "量測中…"
		result.text = await overlap_check())
	result = Hud.label("")
	box.add_child(result)
