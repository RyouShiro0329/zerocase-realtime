class_name Drop
extends Node3D
# 地上的一樣東西：圖示立著面向鏡頭，上面一顆浮動的藍色小標記（照 main.js 的 giMesh）。沒有圖示的畫一個小盒子。
static var mats := {}      # 道具 → 圖示材質
static var tag_mesh: SphereMesh
var tag := MeshInstance3D.new()
var t := randf() * TAU

func _init(id: String, at: Vector2) -> void:
	position = Vector3(at.x, 0, at.y)
	var tex := Items.icon(id)
	var m := MeshInstance3D.new()
	if tex:
		if not mats.has(id): mats[id] = Mats.make("item", {"u_tex": tex}, Mats.ITEM)
		var q := QuadMesh.new()
		q.size = Vector2(0.34 * tex.get_width() / tex.get_height(), 0.34)
		m.mesh = q
		m.material_override = mats[id]
		m.basis = View.FACING
		m.position = Vector3(0, 0.22, 0)
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	else:
		m.mesh = Level.block(Vector3(0.22, 0.08, 0.16), Color8(0x5a, 0x50, 0x40))
		m.material_override = Mats.solid
		m.position.y = 0.04
	add_child(m)
	if tag_mesh == null:
		tag_mesh = SphereMesh.new()   # 四邊、一圈＝八面體
		tag_mesh.radius = 0.06
		tag_mesh.height = 0.12
		tag_mesh.radial_segments = 4
		tag_mesh.rings = 1
	if not mats.has(""): mats[""] = Mats.make("item", {"u_flat": true, "u_col": Color8(0x9f, 0xd0, 0xff)}, Mats.ITEM)
	tag.mesh = tag_mesh
	tag.material_override = mats[""]
	tag.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(tag)

func tick(dt: float, seen: bool) -> void:
	visible = seen
	if not seen: return
	t += dt
	tag.rotation.y = t * 2.0
	tag.position.y = 0.48 + sin(t * 2.63) * 0.04
