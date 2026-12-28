class_name Mats
# 材質：全部樓層共用一份。每張畫面要跟著變的參數（主角位置、迷霧貼圖）用 put() 一次改全部。

# 透明的東西照 render_priority 由小到大畫：後製 100 → 窗玻璃 105 → 地上的東西、亮光、地面的紅線 → 半透明的前牆（先深度、再顏色）→ 門檻亮線 112 → 準心與箭頭 115
# 房間裡的東西一定要排在前牆之前：前牆會先佔住深度，排在後面的整個被擋掉（搜索點的亮光曾經因此有一半看不到，tests/seen.gd 在查）
const ITEM := 106
const GLOW := 107
const FLAT := 108
const GHOST_DEPTH := 110
const GHOST := 111

static var all: Array[ShaderMaterial] = []
static var solid: ShaderMaterial
static var wall: ShaderMaterial
static var paper: ShaderMaterial
static var door: ShaderMaterial
static var glass: ShaderMaterial
static var mark: ShaderMaterial
static var grounds := {}
static var gun: ShaderMaterial
static var held: ShaderMaterial      # 拿在手上的武器
static var flame: ShaderMaterial     # 營火的火焰
static var spot: ShaderMaterial      # 地上的血跡、碎玻璃
static var bodies := {}      # 感染者的衣服配色 → 材質
static var shared := {}      # put() 設過的值：之後才建立的材質也要套用

static func make(shader: String, params := {}, priority := 0, next: Material = null, stencil := "") -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://shaders/%s.gdshader" % shader) if stencil == "" else cut(shader, stencil)
	for set: Dictionary in [shared, params]:
		for k: String in set: m.set_shader_parameter(k, set[k])
	m.render_priority = priority
	m.next_pass = next
	all.append(m)
	return m

# 同一個著色器，多加模板緩衝的規則：角色把自己畫到的點記成 1（HERO），後面才分得出哪些點是角色（lens.gd）。
# 角色排在場景之後畫（順序 1），不然後畫的牆會留下人形。
# 角色改由正方形的小畫面畫時（u_solo），主畫面只留他的影子
const SOLO := "uniform bool u_solo = false;\nvoid fragment() {\n	if (u_solo && !IN_SHADOW_PASS && VIEWPORT_SIZE.x != VIEWPORT_SIZE.y) discard;\n"
const HERO := "write, compare_always, 1"
static var cuts := {}
static func cut(shader: String, mode: String) -> Shader:
	var k := shader + mode
	if not cuts.has(k):
		cuts[k] = Shader.new()
		cuts[k].code = (load("res://shaders/%s.gdshader" % shader) as Shader).code.replace("shader_type spatial;", "shader_type spatial;\nstencil_mode %s;" % mode).replace("#include \"", "#include \"res://shaders/")
		if mode == HERO: cuts[k].code = cuts[k].code.replace("void fragment() {", SOLO)
	return cuts[k]

static func ghost(params: Dictionary) -> ShaderMaterial:
	return make("ghost_depth", params, GHOST_DEPTH, make("ghost", params, GHOST))

static func ensure() -> void:
	if solid: return
	solid = make("solid")
	wall = make("wall", {}, 0, ghost({}))
	paper = make("wall", {"u_paper": true}, 0, ghost({"u_paper": true}))
	door = make("wall", {}, 0, ghost({"u_door": true, "u_k": 1.75}))
	glass = make("overlay", {"u_col": Color(0.3, 0.38, 0.45, 0.14)}, 105, ghost({"u_k": 0.4, "u_tint": Vector3(0.62, 0.77, 0.83)}))
	gun = make("solid")
	held = make("solid", {}, 1, null, HERO)
	flame = make("flame", {}, GLOW)
	spot = make("mark", {"u_tex": load("res://pack/marks.png")})
	mark = make("overlay", {"u_col": Color(0.72, 0.6, 0.41, 0.4), "u_mark": true}, 112)

static func ground(id: String) -> ShaderMaterial:
	if not grounds.has(id): grounds[id] = make("ground", {"u_tex": load("res://pack/%s.webp" % id)})
	return grounds[id]

static func body(dress: Array, human := false) -> ShaderMaterial:   # [上衣, 褲子] 的顏色；human：隊友，正常的膚色、沒有血
	if not bodies.has(dress): bodies[dress] = make("body", {"u_shirt": Color.hex(int(dress[0]) << 8 | 0xff), "u_pants": Color.hex(int(dress[1]) << 8 | 0xff), "u_human": human}, int(human), null, HERO if human else "")
	return bodies[dress]

static func put(k: String, v: Variant) -> void:
	shared[k] = v
	for m in all: m.set_shader_parameter(k, v)

static func reset() -> void:   # 離開遊戲場景：亮光、樓層的材質不留著
	all.clear()
	grounds.clear()
	bodies.clear()
	shared.clear()
	solid = null
