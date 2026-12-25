class_name Pad
extends Control
# 雙搖桿與圓按鈕（觸控），電腦用鍵盤。所有手指都在這裡處理：Godot 內建的按鈕只認第一根手指，左手推著搖桿時右手會按不到。
# 鏡頭是斜 45 度俯視：螢幕的右＝世界的 (+x, -z)，螢幕的上＝世界的 (-x, -z)。
signal tapped(id: String)
signal let_go(v: Vector2, far: bool)   # 右搖桿放開：指著哪裡、推得夠不夠遠（不夠遠＝取消）

const S := 0.70710678
const R := 55.0
const BR := 31.0
const FIRE := 0.35       # 右搖桿推超過這個比例，放開才開槍
var l := {}              # {id, o, d}：按下的手指、起點、推了多少
var r := {}
var fingers := {}        # 手指編號 → 按著的按鈕
var buttons: Array[Dictionary] = []   # {id, text, from: 離右下角多遠, on, dim, key}
var locked := false      # 換樓層、看卡片時不收
var font: Font

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	font = Ui.theme.default_font

func add(id: String, text: String, from: Vector2, key: Key) -> Dictionary:
	var b := {"id": id, "text": text, "from": from, "on": false, "dim": false, "key": key}
	buttons.append(b)
	return b

func center(b: Dictionary) -> Vector2:
	var s := Ui.safe()
	return size - Vector2(s.z, s.w) - b.from

func release() -> void:
	l = {}
	r = {}
	fingers.clear()
	queue_redraw()

func _unhandled_input(ev: InputEvent) -> void:
	if ev is InputEventScreenTouch:
		if not ev.pressed:
			if not l.is_empty() and l.id == ev.index: l = {}
			if not r.is_empty() and r.id == ev.index:
				var v := aim()
				var far := aim_far()
				r = {}
				let_go.emit(v, far)
			fingers.erase(ev.index)
		elif not locked:
			for b in buttons:
				if ev.position.distance_to(center(b)) <= BR + 4.0:
					fingers[ev.index] = b.id
					if not b.dim: tapped.emit(b.id)
					queue_redraw()
					return
			var t := {"id": ev.index, "o": ev.position, "d": Vector2.ZERO}
			if ev.position.x < size.x * 0.45:
				if l.is_empty(): l = t
			elif r.is_empty(): r = t
		queue_redraw()
	elif ev is InputEventScreenDrag:
		for t: Dictionary in [l, r]:
			if not t.is_empty() and t.id == ev.index: t.d = ((ev.position - t.o) as Vector2).limit_length(R)
		queue_redraw()
	elif ev is InputEventKey and ev.pressed and not ev.echo and not locked:
		for b in buttons:
			if ev.physical_keycode == b.key and not b.dim: tapped.emit(b.id)

static func to_world(v: Vector2) -> Vector2: return Vector2(v.x + v.y, v.y - v.x) * S   # 螢幕向量（右、下為正）→ 世界 (x, z)

func move() -> Vector2:
	if locked: return Vector2.ZERO
	if not l.is_empty(): return to_world(l.d / R)
	var k := Vector2(float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)), float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	return to_world(k.normalized()) * (1.0 if Input.is_physical_key_pressed(KEY_SHIFT) else 0.8)

func side() -> float: return 0.0 if locked else l.d.x / R if not l.is_empty() else float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A))   # 左搖桿的左右：被抱住時用來掙扎

func aim_far() -> bool: return not locked and not r.is_empty() and r.d.length() > R * FIRE

func aim() -> Vector2:   # 右搖桿：面向哪裡（沒有推就是零）
	return to_world(r.d / R) if not locked and not r.is_empty() and r.d.length() > R * 0.3 else Vector2.ZERO

func _draw() -> void:
	for t: Dictionary in [l, r]:
		if t.is_empty(): continue
		var hot := is_same(t, r) and aim_far()   # 推得夠遠：放開就開槍，紅色
		draw_circle(t.o, 60.0, Color(0, 0, 0, 0.18))
		draw_arc(t.o, 60.0, 0.0, TAU, 48, Color(0.9, 0.35, 0.27, 0.45) if hot else Color(0.9, 0.88, 0.83, 0.25), 2.0, true)
		if is_same(t, r): draw_arc(t.o, 20.0, 0.0, TAU, 32, Color(Ui.INK, 0.5), 1.5, true)
		if is_same(t, r) and not hot: draw_string_outline(font, t.o + Vector2(-60, -66), "放開取消", HORIZONTAL_ALIGNMENT_CENTER, 120, 12, 5, Color(0, 0, 0, 0.8))
		if is_same(t, r) and not hot: draw_string(font, t.o + Vector2(-60, -66), "放開取消", HORIZONTAL_ALIGNMENT_CENTER, 120, 12, Ui.INK)
		draw_circle(t.o + t.d, 25.0, Color(0.9, 0.35, 0.27, 0.45) if hot else Color(0.9, 0.88, 0.83, 0.35))
	for b in buttons:
		var c := center(b)
		var k := 0.38 if b.dim else 1.0
		draw_circle(c, BR, Color(0.09, 0.09, 0.08, 0.82 * k))
		draw_arc(c, BR, 0.0, TAU, 48, Color(Ui.GOLD if b.on or b.id in fingers.values() else Color("5a574e"), k), 1.5, true)
		draw_string(font, c + Vector2(-BR, 6), b.text, HORIZONTAL_ALIGNMENT_CENTER, BR * 2, 17, Color(Ui.GOLD if b.on else Ui.INK, k))
