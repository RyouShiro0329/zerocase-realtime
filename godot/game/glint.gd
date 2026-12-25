class_name Glint
extends MeshInstance3D
# 搜索點的亮光（照 src/glint.js）：看得到才閃，剛進視野先閃一下；離開視野 0.8 秒以上才重來，在視野邊緣晃不會一直重閃。
const PERIOD := 2.6
const FLASH := 0.5
const SIZE := 0.72
var seen := false      # 現在看得到嗎（game.gd 每張畫面設）
var t := -1.0
var unseen := 0.0
var extra := 0.0       # 每個點的週期錯開一點
var mat: ShaderMaterial

func _init(at: Vector3, near: float, gp: float) -> void:
	extra = gp
	mesh = QuadMesh.new()
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mat = Mats.make("glint", {}, Mats.GLOW)
	material_override = mat
	position = at + View.CAMDIR * near   # 往鏡頭移：畫面上的位置不變，但不會被家具自己擋住
	visible = false

func tick(dt: float) -> void:
	if not seen:
		visible = false
		unseen += dt
		if unseen > 0.8: t = -1.0
		return
	unseen = 0.0
	t = 0.0 if t < 0.0 else fmod(t + dt, PERIOD + extra)
	var k := t / FLASH
	visible = k < 1.0
	if not visible: return
	var e := pow(sin(PI * k), 0.8)
	basis = View.FACING * Basis(Vector3(0, 0, 1), (k - 0.5) * 0.9) * Basis.from_scale(Vector3.ONE * maxf(0.01, SIZE * e))
	mat.set_shader_parameter("u_a", minf(1.0, e * 1.3))
