class_name Lens
extends Control
# 角色用螢幕原本的解析度畫（主人 2026-12-28：遊戲裡角色最多四個，模型可以更清楚），場景照樣是細像素。
# 每個角色一塊小畫面：同一個場景、同一個鏡頭方向，只看他身邊那一塊，格子對齊主畫面的像素；最後只留角色的點（模板緩衝，Mats.HERO），疊回主畫面。
# 牆照樣擋得住他，燈光、影子、迷霧、半透明的牆、受傷發紅都跟主畫面同一套。
const SPANS: Array[float] = [1.2, 1.6, 2.1]   # 看幾格寬：照身體和武器伸得多遠挑一種，才不會白畫；最大的躺下、拿長矛都放得下
const EDGE := 0.17               # 骨頭外面還有肉、頭毛、手指
const FINE := 0.8                # 最細的畫法：顏色保留多少漸層
const PEN := 0.5                 # 外框線多粗（低畫素的點）
const BIT := 12                  # 每一塊自己的後製放在第幾層以後（主畫面和別塊看不到）
var who: Rig
var slot := 0
var vp := SubViewport.new()
var cam := Camera3D.new()
var post: ShaderMaterial
var mine: Array[ShaderMaterial] = []
var span := SPANS[-1]
var box := Rect2()               # 貼在主畫面的哪裡。不用元件自己的位置：那會被取成整數，人和地板會差一兩點，走動時抖
var small := 0.0                 # 用不到這麼寬多久了

func _init(r: Rig, i: int) -> void:
	who = r
	slot = i
	texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	View.screen(vp, 1024)
	add_child(vp)
	material = ShaderMaterial.new()
	material.shader = load("res://shaders/lens.gdshader")
	View.aim(cam)
	cam.cull_mask = View.WORLD | View.HEROES | 1 << (BIT + slot)
	vp.add_child(cam)
	post = Mats.make("post", {"u_range": View.FAR - View.NEAR}, 100, null, "read, compare_equal, 1")
	mine = [post, Mats.make("key", {}, 127, null, "read, compare_not_equal, 1")]
	for m in mine: cam.add_child(View.sheet(m, 1 << (BIT + slot)))

func _ready() -> void: cam.make_current()
func _exit_tree() -> void: for m in mine: Mats.all.erase(m)   # 自己的材質自己收掉，不然開關幾次就越積越多

func _draw() -> void: draw_texture_rect(vp.get_texture(), box, false)

func reach() -> float:   # 身體和武器在畫面上離中心最遠幾格
	var c := who.global_position + Vector3(0, 0.45, 0)
	var far := 0.0
	var x := who.skel.global_transform
	for b: String in Rig.BONES: far = maxf(far, off(x * who.skel.get_bone_global_pose(who.bone[b]).origin - c))
	far += EDGE
	if who.gun.visible and who.gun.mesh:
		var b := who.gun.mesh.get_aabb()
		for i in 8: far = maxf(far, off(who.gun.global_transform * b.get_endpoint(i) - c) + 0.05)
	return far

static func off(d: Vector3) -> float: return maxf(absf(d.dot(View.FACING.x)), absf(d.dot(View.FACING.y)))

func fit(dt: float) -> void:   # 不夠寬馬上放大；太寬要過一秒才縮，不會一直換大小
	var need := reach() * 2.0
	var want := SPANS[-1]
	for s in SPANS: if s >= need and s < want: want = s
	small = small + dt if want < span else 0.0
	if want > span or small > 1.0: span = want

func tick(v: View, dt := 0.0) -> void:
	fit(dt)
	var ss := 2 if Opts.on("smooth") else 1
	var u := v.cam.size / v.vp.size.y   # 低畫素的一點有幾格
	var n := ceili(span / u / 2.0) * 2
	var full := Vector2(v.vp.size)
	var a := (v.cam.unproject_position(who.global_position + Vector3(0, 0.45, 0)) - Vector2.ONE * n / 2.0).round()   # 左上角在主畫面的哪一點
	visible = who.is_visible_in_tree() and Rect2(Vector2.ZERO, full).intersects(Rect2(a, Vector2.ONE * n))
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS if visible else SubViewport.UPDATE_DISABLED
	if not visible: return
	var o := a + Vector2.ONE * n / 2.0 - full / 2.0
	vp.size = Vector2i.ONE * n * v.pix * ss
	(material as ShaderMaterial).set_shader_parameter("u_ss", ss)
	post.set_shader_parameter("u_fine", FINE if ss > 1 else 0.0)
	cam.size = n * u
	cam.position = v.cam.position + View.FACING.x * o.x * u - View.FACING.y * o.y * u
	box = Rect2(a * v.size / full, Vector2.ONE * n * v.size / full)
	queue_redraw()
	post.set_shader_parameter("u_res", Vector2.ONE * n)
	post.set_shader_parameter("u_pen", maxf(PEN, 1.0 / v.pix))
	post.set_shader_parameter("u_rect", Vector4(a.x / full.x, a.y / full.y, n / full.x, n / full.y))
