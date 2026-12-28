class_name Lens
extends TextureRect
# 角色用螢幕原本的解析度畫（主人 2026-12-28：遊戲裡角色最多四個，模型可以更清楚），場景照樣是細像素。
# 每個角色一塊小畫面：同一個場景、同一個鏡頭方向，只看他身邊 SPAN 格，格子對齊主畫面的像素；最後只留角色的點（模板緩衝，Mats.HERO），疊回主畫面。
# 牆照樣擋得住他，燈光、影子、迷霧、半透明的牆、受傷發紅都跟主畫面同一套。
const SPAN := 2.1                # 看幾格寬：躺下、拿長矛都放得下
const PEN := 0.5                 # 外框線多粗（低畫素的點）
const BIT := 12                  # 每一塊自己的後製放在第幾層以後（主畫面和別塊看不到）
var who: Rig
var slot := 0
var vp := SubViewport.new()
var cam := Camera3D.new()
var post: ShaderMaterial

func _init(r: Rig, i: int) -> void:
	who = r
	slot = i
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	stretch_mode = TextureRect.STRETCH_SCALE
	expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	View.screen(vp, 1024)
	add_child(vp)
	texture = vp.get_texture()
	material = ShaderMaterial.new()
	material.shader = load("res://shaders/lens.gdshader")
	View.aim(cam)
	cam.cull_mask = View.WORLD | View.HEROES | 1 << (BIT + slot)
	vp.add_child(cam)
	post = Mats.make("post", {"u_range": View.FAR - View.NEAR}, 100, null, "read, compare_equal, 1")
	for m: ShaderMaterial in [post, Mats.make("key", {}, 127, null, "read, compare_not_equal, 1")]: cam.add_child(View.sheet(m, 1 << (BIT + slot)))

func _ready() -> void: cam.make_current()

func tick(v: View) -> void:
	var u := View.HEIGHT / v.vp.size.y   # 低畫素的一點有幾格
	var n := ceili(SPAN / u / 2.0) * 2
	var full := Vector2(v.vp.size)
	var a := (v.cam.unproject_position(who.global_position + Vector3(0, 0.45, 0)) - Vector2.ONE * n / 2.0).round()   # 左上角在主畫面的哪一點
	visible = who.is_visible_in_tree() and Rect2(Vector2.ZERO, full).intersects(Rect2(a, Vector2.ONE * n))
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS if visible else SubViewport.UPDATE_DISABLED
	if not visible: return
	var o := a + Vector2.ONE * n / 2.0 - full / 2.0
	vp.size = Vector2i.ONE * n * v.pix
	cam.size = n * u
	cam.position = v.cam.position + View.FACING.x * o.x * u - View.FACING.y * o.y * u
	position = a * v.size / full
	size = Vector2.ONE * n * v.size / full
	post.set_shader_parameter("u_res", Vector2.ONE * n)
	post.set_shader_parameter("u_pen", maxf(PEN, 1.0 / v.pix))
	post.set_shader_parameter("u_rect", Vector4(a.x / full.x, a.y / full.y, n / full.x, n / full.y))
