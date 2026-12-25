class_name Camp
extends Node3D
# 一堆營火的樣子：五根木頭、兩片火焰。照亮地面的光寫在 lit.gdshaderinc（u_fire），位置與亮度由 fx.gd 每張畫面給
static var logs: ArrayMesh
var flames: Array[MeshInstance3D] = []

func _init(at: Vector2) -> void:
	position = Vector3(at.x, 0, at.y)
	if logs == null: logs = Level.block(Vector3(0.5, 0.08, 0.1), Color(Color8(0x24, 0x16, 0x0c), 0.8))
	for i in 5: add(logs, Mats.solid, Vector3(0, 0.08 if i > 2 else 0.0, 0)).rotation.y = i * 1.25
	var q := QuadMesh.new()
	q.size = Vector2(0.55, 0.8)
	for i in 2:
		var m := add(q, Mats.flame, Vector3(0.08 if i else -0.05, 0.42, -0.06 if i else 0.05))
		m.basis = View.FACING
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		flames.append(m)

func add(mesh: Mesh, mat: Material, p: Vector3) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = mesh
	m.material_override = mat
	m.position = p
	add_child(m)
	return m

func burn(on: bool) -> void: for m in flames: m.visible = on
