class_name Pad
extends Control
# 雙搖桿（觸控）＋鍵盤滑鼠。左半邊移動，右半邊瞄準（推出去就開槍）。跟網頁測試場景的 webtest/input.js 對照。
# 鏡頭是斜 45 度俯視：螢幕的右＝世界的 (+x, -z)，螢幕的上＝世界的 (-x, -z)。

const S := 0.70710678
var R := 56.0
var l := {}    # {id, o, d}
var r := {}
var fire := false
var touch := false

func _ready() -> void:
	# 鋪滿整個畫面：只設錨點、不設邊界的話，大小會是 0，左右判斷就會全部當成右邊
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE
	touch = DisplayServer.is_touchscreen_available()

func _unhandled_input(ev: InputEvent) -> void:
	if ev is InputEventScreenTouch:
		touch = true
		var side := "l" if ev.position.x < get_viewport_rect().size.x * 0.5 else "r"   # 以整個畫面的左右半邊來分
		if ev.pressed:
			if get(side).is_empty(): set(side, {"id": ev.index, "o": ev.position, "d": Vector2.ZERO})
		else:
			if not l.is_empty() and l.id == ev.index: l = {}
			if not r.is_empty() and r.id == ev.index: r = {}
		queue_redraw()
	elif ev is InputEventScreenDrag:
		if not l.is_empty() and l.id == ev.index: l.d = ev.position - l.o
		if not r.is_empty() and r.id == ev.index: r.d = ev.position - r.o
		queue_redraw()
	elif ev is InputEventMouseButton and not touch and ev.button_index == MOUSE_BUTTON_LEFT:
		fire = ev.pressed

static func to_world(sx: float, sy: float) -> Vector2:   # 螢幕向量（右、下為正）→ 世界 (x, z)
	return Vector2((sx + sy) * S, (sy - sx) * S)

func apply(p: Dictionary) -> void:
	var sx := 0.0; var sy := 0.0
	if Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP): sy -= 1.0
	if Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN): sy += 1.0
	if Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT): sx -= 1.0
	if Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT): sx += 1.0
	if not l.is_empty(): sx = l.d.x / R; sy = l.d.y / R
	var m := sqrt(sx * sx + sy * sy); var k := 1.0 / m if m > 1.0 else 1.0
	var mv := to_world(sx * k, sy * k) if m > 0.15 else Vector2.ZERO
	p.mx = mv.x; p.mz = mv.y; p.aim = false
	if not r.is_empty():
		var d: float = r.d.length()
		if d > R * 0.3: var a := to_world(r.d.x / d, r.d.y / d); p.fx = a.x; p.fz = a.y; p.aim = true
	elif not touch and (fire or Input.is_physical_key_pressed(KEY_SPACE)):
		var c := get_viewport().get_mouse_position() - size * 0.5; c.y *= 1.6
		var d := c.length()
		if d > 0.0: var a := to_world(c.x / d, c.y / d).normalized(); p.fx = a.x; p.fz = a.y; p.aim = true

func _draw() -> void:
	for t: Dictionary in [l, r]:
		if t.is_empty(): continue
		draw_arc(t.o, R, 0.0, TAU, 40, Color(1, 1, 1, 0.28), 2.0)
		var d: Vector2 = t.d
		if d.length() > R: d = d.normalized() * R
		draw_circle(t.o + d, 20.0, Color(0.86, 0.31, 0.24, 0.5) if t == r else Color(1, 1, 1, 0.35))
