class_name Blaze
extends Node3D
# 地上的火（燃燒瓶砸出來的）：先燒一塊，幾秒後往四邊蔓延成十字，再幾秒熄滅。這裡只管火在哪裡、長什麼樣子；燒到誰由 battle.gd 算。
# 連線時每支手機各燒各的：從同一個點、同一份地圖長出來的都一樣；中途加入的人從燒到一半接下去。不存檔。
const FADE := 0.6                # 熄滅前幾秒火光慢慢變暗
static var quad: QuadMesh
static var d: Dictionary:
	get: return Items.d.blaze
var at: Vector2
var t := 0.0
var spots: Array[Vector2] = []   # 每一塊的中心，一塊 1×1
var felt := {}                   # 誰上次在第幾秒被燒到
var lv: Level

func _init(p: Vector2, l: Level) -> void:
	at = p
	lv = l
	grow(p)

func grow(p: Vector2) -> void:
	spots.append(p)
	for i in 3:
		var q := p + Vector2.from_angle(TAU * i / 3.0 + p.x * 5.0) * 0.24
		add_child(tongue(Vector3(q.x, 0.36, q.y), 0.75 + 0.35 * fposmod(p.x * 7.0 + p.y * 3.0 + i * 0.37, 1.0)))

static func tongue(p: Vector3, k: float) -> MeshInstance3D:   # 一片面向鏡頭的火舌
	if quad == null:
		quad = QuadMesh.new()
		quad.size = Vector2(0.55, 0.8)
	var m := MeshInstance3D.new()
	m.mesh = quad
	m.material_override = Mats.flame
	m.basis = View.FACING.scaled(Vector3.ONE * k)
	m.position = p
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return m

func tick(dt: float) -> bool:   # 回傳還在不在燒
	t += dt
	if spots.size() == 1 and t >= d.spread:   # 隔著牆、關著的門、玻璃燒不過去
		for v: Vector2 in [Vector2.RIGHT, Vector2.LEFT, Vector2.DOWN, Vector2.UP]: if lv.open_to(at, at + v): grow(at + v)
		spots.append(at)   # 四邊都過不去的時候，也不要每次都重算
	return t < d.end

func glow() -> float: return clampf((d.end - t) / FADE, 0.0, 1.0)   # 火光多亮 0～1

func over(p: Vector2) -> bool:   # 這個位置有沒有燒到
	return spots.any(func(s): return absf(p.x - s.x) <= 0.5 and absf(p.y - s.y) <= 0.5 and lv.reachable(s, p))
