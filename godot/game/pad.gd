class_name Pad
extends Control
# 雙搖桿與圓按鈕（觸控），電腦用鍵盤。搖桿與圓鈕是自己畫的，每一根手指都在這裡處理；上方列、下拉是一般按鈕，點在那上面的手指不會到這裡。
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
static var ball: GradientTexture2D
const RING := Vector2(92.0, 92.0)   # 右下角瞄準圈的圓心，離右下角多遠
var ring := Control.new()           # 瞄準圈。自己一層：不會變，不用每張畫面重畫

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	font = Ui.theme.default_font
	ring.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ring.show_behind_parent = true
	ring.draw.connect(func():
		var m := Ui.safe()
		var o := ring.size - Vector2(m.z, m.w) - RING
		for i in 44: ring.draw_arc(o, 70.0, TAU * i / 44.0, TAU * (i + 0.55) / 44.0, 3, Color(Ui.GOLD, 0.4), 1.2, true)
		ring.draw_string(font, o + Vector2(-60, 4), "右手滑動瞄準", HORIZONTAL_ALIGNMENT_CENTER, 120, 12, Color(Ui.GOLD, 0.55)))
	add_child(ring)
	if ball: return
	ball = GradientTexture2D.new()
	ball.gradient = Gradient.new()
	ball.gradient.offsets = [0.0, 0.62, 0.93, 0.975, 1.0]
	ball.gradient.colors = [Color("2e2f29", 0.94), Color("1a1b17", 0.94), Color("070706", 0.94), Color("070706", 0.9), Color("070706", 0.0)]
	ball.fill = GradientTexture2D.FILL_RADIAL
	ball.fill_from = Vector2(0.5, 0.5)
	ball.fill_to = Vector2(1.0, 0.5)
	ball.width = 256
	ball.height = 256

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
			if ev.position.y < TopBar.H + Ui.safe().y: return   # 上方列不是搖桿的地方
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
	ring.visible = r.is_empty()
	for t: Dictionary in [l, r]:
		if t.is_empty(): continue
		var right := is_same(t, r)
		var hot := right and aim_far()   # 推得夠遠：放開就開槍，紅色
		var c := Color(0.9, 0.35, 0.27) if hot else Color(0.9, 0.88, 0.83)
		draw_circle(t.o, 60.0, Color(0, 0, 0, 0.22))
		draw_arc(t.o, 60.0, 0.0, TAU, 64, Color(c, 0.5 if hot else 0.28), 1.5, true)
		if right: draw_arc(t.o, 20.0, 0.0, TAU, 32, Color(Ui.INK, 0.4), 1.2, true)
		if right and not hot: Ui.shadowed(self, font, t.o + Vector2(-60, -68), "放開取消", 12, Ui.INK, HORIZONTAL_ALIGNMENT_CENTER, 120)
		var k: Vector2 = t.o + t.d
		draw_texture_rect(ball, Rect2(k - Vector2(26, 26), Vector2(52, 52)), false, Color(1, 1, 1, 0.75))
		draw_circle(k, 25.0, Color(c, 0.28))
		draw_arc(k, 25.0, 0.0, TAU, 48, Color(c, 0.7), 1.5, true)
	for b in buttons:
		var c := center(b)
		var k := 0.36 if b.dim else 1.0
		var held: bool = b.id in fingers.values()
		draw_circle(c + Vector2(0, 2), BR + 2.0, Color(0, 0, 0, 0.3 * k))
		draw_texture_rect(ball, Rect2(c - Vector2(BR, BR), Vector2(BR, BR) * 2.0), false, Color(1, 1, 1, k))
		if held: draw_circle(c, BR, Color(Ui.GOLD, 0.16))
		draw_arc(c, BR, 0.0, TAU, 64, Color(Ui.GOLD if b.on or held else Color("6a675c"), k), 1.5 if not b.on else 2.0, true)
		draw_string(font, c + Vector2(-BR, 6), b.text, HORIZONTAL_ALIGNMENT_CENTER, BR * 2, 16, Color(Ui.GOLD if b.on or held else Ui.INK, k))
