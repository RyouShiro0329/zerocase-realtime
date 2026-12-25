class_name Player
extends Node3D
# 麥琪：移動、體力、朝向、腳步聲。數字照 src/main.js 的 update()。
const RADIUS := 0.22
const WINDED := 30.0     # 跑到沒體力以後，體力回到多少才能再跑
var at := Vector2.ZERO
var dir := Vector2(1, 0)
var stamina := 100.0
var winded := false
var running := false
var sneak := false
var light := true
var aiming := false
var speed := 0.0
var step := 0.0
var rig := Rig.new()

func _init() -> void: add_child(rig)

# mv：世界座標的移動方向（長度 0～1 是搖桿推多少）；aim：右搖桿指的方向（零＝沒推）。回傳要顯示的訊息（沒有就空字串）
func tick(dt: float, mv: Vector2, lv: Level, aim := Vector2.ZERO) -> String:
	aiming = aim != Vector2.ZERO
	var mag := mv.length()
	var msg := ""
	speed = 0.0
	running = false
	if mag > 0.12:
		running = mag > 0.92 and not aiming and not sneak and stamina > 5.0 and not winded
		speed = 0.55 if sneak else 0.5 if aiming else 1.75 if running else 0.95 * minf(1.0, mag / 0.8)
		if running:
			stamina = maxf(0.0, stamina - 14.0 * dt)
			if stamina <= 5.0:   # 改成走路，體力回來才能再跑；不然會在跑和走之間一張一張跳
				winded = true
				msg = "你喘不過氣，跑不動了。"
		var v := mv / mag
		at = lv.move(at, v * speed * dt, RADIUS)
		if not aiming: turn(v, dt * 12.0)
		step -= dt * speed
		if step <= 0.0:
			step = 0.55
			var x := clampi(floori(at.x), 0, lv.W - 1)
			var y := clampi(floori(at.y), 0, lv.H - 1)
			Sfx.play("step_hard" if lv.d.hard[lv.cell(x, y)] == 1 else "step", 0.6 if running else 0.2 if sneak else 0.4)
	if aiming: turn(aim.normalized(), dt * 16.0)
	if not running: stamina = minf(100.0, stamina + 9.0 * dt)
	if winded and stamina >= WINDED: winded = false
	position = Vector3(at.x, 0, at.y)
	rotation.y = atan2(dir.x, dir.y)
	rig.tick(dt, speed, running, sneak)
	return msg

func turn(to: Vector2, k: float) -> void:
	dir += (to - dir) * minf(1.0, k)
	dir = dir.normalized() if dir.length() > 0.001 else to
