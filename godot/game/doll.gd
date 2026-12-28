class_name Doll
extends Control
# 背包頁的立體人物（主人 2026-12-28）：跟遊戲裡同一個模型、同樣的站法、手上拿著同一把武器，用螢幕原本的解析度畫。左右拖可以轉。
# 自己一個小場景、光不跟著遊戲裡的時間變，天黑也看得清楚；背包沒開就完全不畫。
const TALL := 1.0                # 畫面高度涵蓋幾格（人高 0.9 格）
const LIFT := -0.07              # 下巴抬高多少：低著頭眼睛會被前面的頭毛遮住，拿槍時也不能仰頭
const FAR := 5.0                 # 鏡頭離人多遠
var loot: Loot                   # 自己是 loot.me：換樓層、讀檔都不用重設
var rig: Hero
var vp := SubViewport.new()
var cam := Camera3D.new()
var pic := TextureRect.new()
var yaw := 0.35

func _init(l: Loot) -> void:
	loot = l
	mouse_filter = MOUSE_FILTER_STOP
	vp.own_world_3d = true
	vp.transparent_bg = true
	vp.gui_disable_input = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(vp)
	rig = Hero.new()
	rig.remove_from_group("heroes")   # 不是場景裡的人
	vp.add_child(rig)
	var body := ShaderMaterial.new()
	body.shader = load("res://shaders/doll.gdshader")
	body.set_shader_parameter("u_skin", load("res://pack/maggie-skin.res"))
	var held := body.duplicate() as ShaderMaterial
	held.set_shader_parameter("u_plain", true)
	for m: MeshInstance3D in rig.find_children("*", "MeshInstance3D", true, false):
		if m != rig.wick: m.material_override = held if m == rig.gun or m in rig.cord else body
	cam.keep_aspect = Camera3D.KEEP_HEIGHT
	cam.near = 1.0
	cam.far = 12.0
	cam.fov = rad_to_deg(2.0 * atan(TALL / 2.0 / FAR))
	cam.look_at_from_position(Vector3(0, 0.7, FAR), Vector3(0, TALL * 0.5 - 0.05, 0))
	vp.add_child(cam)
	pic.texture = vp.get_texture()
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_SCALE
	pic.mouse_filter = MOUSE_FILTER_IGNORE
	pic.set_anchors_preset(PRESET_FULL_RECT)
	pic.material = ShaderMaterial.new()
	pic.material.shader = load("res://shaders/doll_edge.gdshader")
	add_child(pic)
	visibility_changed.connect(wake)

func _ready() -> void: wake()

func wake() -> void:
	var on := is_visible_in_tree()
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	set_process(on)

func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and e.button_mask & MOUSE_BUTTON_MASK_LEFT: yaw = wrapf(yaw + e.relative.x * 0.012, -PI, PI)

func _process(dt: float) -> void:
	var me := loot.me
	if me.vit.dead or size.y < 1.0: return
	vp.size = Vector2i((size * Ui.root().content_scale_factor).ceil())
	rig.hero_tick(dt, me)
	rig.face("Head", rig.now("Head").slerp(Basis(Vector3.RIGHT, LIFT), 0.8))
	rig.rotation.y = yaw

func _draw() -> void:   # 腳下的影子
	for i in 6: draw_set_transform(Vector2(size.x / 2.0, size.y * (1.0 - 0.06 / TALL)), 0.0, Vector2(1.0, 0.24)); draw_circle(Vector2.ZERO, size.x * (0.42 - i * 0.05), Color(0, 0, 0, 0.12))
