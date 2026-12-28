class_name View
extends TextureRect
# 3D 畫面：低解析度子視窗（短邊約 340 點）整數倍放大、斜俯視正交鏡頭、燈、後製。數字照 src/main.js。
const PIXN := 340.0
const ROUGH := 230.0                      # 設定把畫質調低時
const HEIGHT := 7.5                       # 畫面高度涵蓋幾格
const CLOSE := 5.8                        # 設定把鏡頭拉近時
const CAMDIR := Vector3(0.529999, 0.662499, 0.529999)   # (1, 1.25, 1) 的單位向量，同 common.gdshaderinc 的 TO_CAM
static var FACING := Basis.looking_at(-CAMDIR)          # 面向鏡頭的方向
const FLASH := 9.0 / PI                   # 手電筒多亮。three.js 的強度 ÷ π＝Godot 的 energy
const DIST := 20.0                        # 鏡頭離目標多遠；遠近只留需要的範圍，深度與月光的影子才夠細
const NEAR := 8.0
const FAR := 32.0
const HERO_LAYER := 2                     # 主角在這一層：自己不擋自己的手電筒。隊友接著往後排（mate.gd）
const HEROES := HERO_LAYER * 0x1F         # 主角和隊友的那幾層
const WORLD := 1
const SHEET := 1 << 19                    # 主畫面的後製

var vp := SubViewport.new()
var cam := Camera3D.new()
var flash := SpotLight3D.new()
var moon := DirectionalLight3D.new()
var post: ShaderMaterial
var target := Vector2.ZERO
var pix := 1
var lens: Array[Lens] = []
var hurt := 0.0
var tired := 0.0
var shut := 0.0                           # 眼睛閉了多少（game.gd 每張畫面給）
var shown := -1.0                         # 現在的天色是幾點的

func _init() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	stretch_mode = TextureRect.STRETCH_SCALE
	expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	screen(vp, 2048)
	add_child(vp)
	texture = vp.get_texture()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.BLACK
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var we := WorldEnvironment.new()
	we.environment = env
	vp.add_child(we)
	aim(cam)
	vp.add_child(cam)
	beam(flash)
	flash.shadow_caster_mask = 0xFFFFF & ~HERO_LAYER
	vp.add_child(flash)
	moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	moon.directional_shadow_max_distance = FAR
	moon.shadow_bias = 0.05
	moon.shadow_normal_bias = 1.0
	moon.basis = Basis.looking_at(Vector3(10, -25, -6))
	vp.add_child(moon)
	Mats.ensure()
	post = Mats.make("post", {"u_range": FAR - NEAR}, 100)
	cam.add_child(sheet(post, SHEET))
	sky(20.0)

static func screen(v: SubViewport, shadow: int) -> void:
	v.use_hdr_2d = true                  # 存得下超過 1 的亮度，多盞燈相加才正確（shaders/common.gdshaderinc）
	v.gui_disable_input = true
	v.msaa_3d = Viewport.MSAA_DISABLED
	v.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	v.positional_shadow_atlas_size = shadow
	v.positional_shadow_atlas_16_bits = false
	for i in 4: v.set_positional_shadow_atlas_quadrant_subdiv(i, Viewport.SHADOW_ATLAS_QUADRANT_SUBDIV_1)   # 四個人的手電筒各佔一格

static func aim(c: Camera3D) -> void:
	c.projection = Camera3D.PROJECTION_ORTHOGONAL
	c.keep_aspect = Camera3D.KEEP_HEIGHT
	c.size = HEIGHT
	c.near = NEAR
	c.far = FAR
	c.basis = FACING

static func sheet(m: Material, layer: int) -> MeshInstance3D:   # 鋪滿畫面的四邊形，放在鏡頭前面
	var q := MeshInstance3D.new()
	var qm := QuadMesh.new()
	qm.size = Vector2(2, 2)
	q.mesh = qm
	q.material_override = m
	q.layers = layer
	q.extra_cull_margin = 16384.0
	q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	q.position.z = -NEAR - 1.0
	return q

func _ready() -> void:
	cam.make_current()
	get_tree().root.size_changed.connect(fit)
	fit()

func fit() -> void:
	var w := get_tree().root
	var phys := Vector2(w.size)
	pix = maxi(1, roundi(minf(phys.x, phys.y) / (PIXN if Opts.on("fine") else ROUGH)))
	vp.size = Vector2i((phys / pix).ceil())
	size = Vector2(vp.size) * pix / w.content_scale_factor
	post.set_shader_parameter("u_res", Vector2(vp.size))
	cam.size = CLOSE if Opts.on("near") else HEIGHT
	cam.cull_mask = WORLD | SHEET | HEROES
	Mats.put("u_solo", sharp())

func sharp() -> bool: return Opts.on("sharp") and pix > 1

func people(dt: float) -> void:   # 角色的小畫面：有人加入、離開就跟著增減（lens.gd）
	var all: Array[Node] = []
	if sharp(): all = get_tree().get_nodes_in_group("heroes")
	for l: Lens in lens.duplicate():
		if is_instance_valid(l.who) and l.who in all: continue
		lens.erase(l)
		l.queue_free()
	for r: Rig in all:
		if lens.any(func(l: Lens) -> bool: return l.who == r): continue
		var slot := 0
		while lens.any(func(l: Lens) -> bool: return l.slot == slot): slot += 1
		lens.append(Lens.new(r, slot))
		add_child(lens[-1])
	for l in lens: l.tick(self, dt)

func rest(on: bool) -> void:   # 睡覺快轉：整個 3D 都不用畫
	vp.render_target_update_mode = SubViewport.UPDATE_DISABLED if on else SubViewport.UPDATE_ALWAYS
	for l in lens: l.vp.render_target_update_mode = vp.render_target_update_mode

func feel(k: String, x: Variant) -> void:   # 後製的參數：主畫面和每個角色的小畫面都要給
	post.set_shader_parameter(k, x)
	for l in lens: l.post.set_shader_parameter(k, x)

# 天色跟著時鐘走，日出日落前後偏橘（室內只亮一點，照 main.js 的 skyLight）
func sky(hour: float) -> void:
	if absf(hour - shown) < 0.02: return   # 遊戲裡過一分多鐘才換一次
	shown = hour
	var day := Needs.daylight(hour)
	var warm := Color8(0xe8, 0x9a, 0x58).srgb_to_linear()
	var w := Needs.warm(hour)
	var k := (0.55 + 0.35 * day) / PI
	var c := Color8(0x6a, 0x7a, 0xa0).srgb_to_linear().lerp(Color8(0xc4, 0xd2, 0xe6).srgb_to_linear(), day).lerp(warm, w * 0.35)
	var g := Color8(0x1a, 0x18, 0x14).srgb_to_linear()
	Mats.put("u_sky", Vector3(c.r, c.g, c.b) * k)
	Mats.put("u_gnd", Vector3(g.r, g.g, g.b) * k)
	Mats.put("u_exp", 1.35 * (1.0 + 0.1 * day))
	moon.light_color = Color8(0x9a, 0xb0, 0xe0).srgb_to_linear().lerp(Color8(0xff, 0xf2, 0xdc).srgb_to_linear(), day).lerp(warm, w * 0.6).linear_to_srgb()
	moon.light_energy = (0.18 + 0.2 * day) / PI

func on_screen(p: Vector3) -> Vector2: return cam.unproject_position(p) * size / Vector2(vp.size)   # 場景裡的一點在介面上的位置
func snap(p: Vector2) -> void: target = p

func tick(dt: float, me: Player, lv: Level, shake := 0.0, own := true) -> void:   # own：看的是自己（死亡觀戰時是隊友，他自己帶著燈）
	var a := me.arms   # 瞄準時鏡頭往前看；鎖定的目標很近就不用看那麼遠
	var far := 0.8 if not a.on else minf(1.6, a.tgt.at.distance_to(me.at) * 0.4) if a.tgt else 1.6
	target = target.lerp(me.at + me.dir * far, minf(1.0, dt * 4.0))
	cam.position = Vector3(target.x, 0, target.y) + CAMDIR * DIST
	if shake > 0.01: cam.position += Vector3(randf() - 0.5, 0, randf() - 0.5) * shake
	people(dt)
	hurt += dt
	feel("u_hurt", me.vit.hurt_t / 0.6 + (0.35 + 0.15 * sin(hurt * 4.0) if me.vit.hp < 60 else 0.0))
	tired += (me.needs.tier().get("vig", 0.0) - tired) * minf(1.0, dt * 1.5)   # 太累：慢慢暗下來，微微起伏
	feel("u_tired", tired * (0.8 + 0.08 * sin(hurt / 0.9)))
	feel("u_shut", shut)
	Mats.put("u_me", me.at)
	flash.visible = own and me.light and not me.vit.dead
	shine(flash, me, lv)

static func shine(l: SpotLight3D, me: Player, lv: Level) -> void:   # 手電筒擺在哪、照哪裡（隊友的也是）
	var o := flash_back(me, lv)   # 貼著牆時光源往後退，不然會伸進牆裡、整片變黑（照 main.js 的 flashAt）
	l.position = Vector3(me.at.x + me.dir.x * o, 0.78, me.at.y + me.dir.y * o)
	var to := Vector3(me.at.x + me.dir.x * 4.0, 0.2, me.at.y + me.dir.y * 4.0)
	var k := smoothstep(0.0, 1.0, me.lying) if me.bunk and not me.bunk.floor_ else 0.0   # 躺床：手電筒放在床邊照著人，不然光從頭上過去，看不到自己。離得近，光要調弱
	if k > 0.0: to = to.lerp(Vector3(me.bunk.hip.x, me.bunk.top, me.bunk.hip.y), k)
	l.light_energy = FLASH * lerpf(1.0, 0.16, k)
	l.look_at(to)

static func beam(l: SpotLight3D) -> void:   # 手電筒（隊友的也是同一種）
	l.light_color = Color8(0xff, 0xf1, 0xdc)
	l.light_energy = FLASH
	l.spot_range = 13.0
	l.spot_attenuation = 1.0
	l.spot_angle = rad_to_deg(0.42)
	l.spot_angle_attenuation = 0.62   # 邊緣的柔和程度，對齊舊版的 penumbra .55
	l.shadow_enabled = true
	l.shadow_bias = 0.03
	l.shadow_normal_bias = 0.5

static func flash_back(me: Player, lv: Level) -> float:
	var o := 0.2
	while o > -0.5:
		var p := me.at + me.dir * o
		var ok := not lv.opaque(p)
		for a: float in [-0.44, -0.22, 0.0, 0.22, 0.44]:
			if ok: ok = lv.los(p, p + me.dir.rotated(a) * (0.26 / cos(a) + 0.04))
		if ok: return o
		o -= 0.05
	return -0.1
