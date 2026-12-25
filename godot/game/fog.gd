class_name Fog
extends Node
# 迷霧：每層樓一份，全部在顯示晶片上算（三張小貼圖，規則寫在 shaders/fog_*.gdshader）。
# 1. rays：往每個方向看得到多遠　2. now：現在看得到的地方（漸變）　3. seen：看過的地方（只增不減，離開樓層再回來還在）
const RES := 8          # 1 格 8 點
const FAR := 15.0       # 視野的數字照 src/sense.js 的 VIEW
const NEAR := 1.0
const CONE := 0.5       # cos 60°：左右各 60°

var rays: SubViewport
var now: SubViewport
var seen: SubViewport
var mats: Array[ShaderMaterial] = []
var preview := false    # 開場預熱時不算看過
var fresh := 3          # 剛進這層的前幾張畫面直接到位，不漸變

func _init(lv: Level) -> void:
	var map := Vector2(lv.W, lv.H)
	rays = pass_node(Vector2i(1024, 2), "fog_rays", {"u_occ": lv.occ_tex, "u_map": map, "u_far": FAR})
	now = pass_node(Vector2i(map) * RES, "fog_now", {"u_rays": rays.get_texture(), "u_map": map, "u_far": FAR, "u_near": NEAR, "u_cone": CONE})
	seen = pass_node(Vector2i(map) * RES, "fog_seen", {"u_now": now.get_texture()})
	for v: SubViewport in [now, seen]: v.render_target_clear_mode = SubViewport.CLEAR_MODE_ONCE   # 清一次之後就留著累積

func pass_node(size: Vector2i, shader: String, params: Dictionary) -> SubViewport:
	var v := SubViewport.new()
	v.size = size
	v.disable_3d = true
	v.transparent_bg = true   # 不然會用預設的灰色清空，整層變成「看過」
	v.gui_disable_input = true
	v.render_target_update_mode = SubViewport.UPDATE_DISABLED
	var r := ColorRect.new()
	r.size = size
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % shader)
	for k: String in params: m.set_shader_parameter(k, params[k])
	r.material = m
	v.add_child(r)
	add_child(v)
	mats.append(m)
	return v

func active(on: bool) -> void:
	for v: SubViewport in [rays, now, seen]: v.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	fresh = 3
	if on:
		Mats.put("u_now", now.get_texture())
		Mats.put("u_seen", seen.get_texture())

func tick(me: Vector2, dir: Vector2, dt: float) -> void:
	mats[0].set_shader_parameter("u_me", me)
	mats[1].set_shader_parameter("u_me", me)
	mats[1].set_shader_parameter("u_dir", dir)
	mats[1].set_shader_parameter("u_k", 1.0 if fresh > 0 else minf(1.0, dt * 7.0))
	mats[2].set_shader_parameter("u_on", 0.0 if fresh > 0 or preview else 1.0)
	fresh -= 1

# 存檔：看過的地方存成一張黑白小圖。沒有畫面（雲端測試）時是空字串
func pack() -> String:
	var img := seen.get_texture().get_image() if DisplayServer.get_name() != "headless" else null
	if img == null or img.is_empty(): return ""
	img.convert(Image.FORMAT_L8)
	return Marshalls.raw_to_base64(img.save_png_to_buffer())

func unpack(s: String) -> void:
	var img := Image.new()
	if s != "" and img.load_png_from_buffer(Marshalls.base64_to_raw(s)) == OK and img.get_size() == seen.size: mats[2].set_shader_parameter("u_load", ImageTexture.create_from_image(img))

# 程式要問「現在看得到這一點嗎」時用（亮光、敵人、互動）；跟貼圖同一套規則
static func can_see(lv: Level, me: Vector2, dir: Vector2, p: Vector2) -> bool: return in_view(me, dir, p) and lv.los(me, p)

static func in_view(me: Vector2, dir: Vector2, p: Vector2) -> bool:   # 只看距離與角度，不管有沒有遮擋
	var v := p - me
	var l := v.length()
	return l <= FAR and (l <= NEAR or v.dot(dir) >= l * CONE)
