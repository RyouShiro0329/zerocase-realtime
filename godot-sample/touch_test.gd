class_name TouchTest
extends Node
# 雲端自動測試：模擬兩根手指同時操作雙搖桿（走 get_viewport().push_input，跟手機上的觸控一樣先經過介面那一關）。
# 用法：godot -- --touchtest   結果印在 TOUCH 那一行，通過時程式回傳 0
var g: Node
var t := 0.0
var step := 0
var p0 := Vector2.ZERO
var fired0 := 0
var ok_move := false
var ok_aim := false
var ok_two := false
var ok_vis := false

func touch(i: int, pos: Vector2, pressed: bool) -> void:
	var e := InputEventScreenTouch.new(); e.index = i; e.position = pos; e.pressed = pressed; get_viewport().push_input(e)

func drag(i: int, pos: Vector2, rel: Vector2) -> void:
	var e := InputEventScreenDrag.new(); e.index = i; e.position = pos; e.relative = rel; get_viewport().push_input(e)

func _process(dt: float) -> void:
	t += dt
	var w := get_viewport().get_visible_rect().size
	var p: Dictionary = g.sim.players[1]
	if step == 0 and t > 2.0:
		step = 1; p0 = Vector2(p.x, p.z); fired0 = g.sim.shots
		touch(0, Vector2(w.x * 0.2, w.y * 0.75), true); drag(0, Vector2(w.x * 0.2 + 60, w.y * 0.75), Vector2(60, 0))   # 左手：往右推
	elif step == 1 and t > 2.3:
		step = 2
		touch(1, Vector2(w.x * 0.8, w.y * 0.7), true); drag(1, Vector2(w.x * 0.8, w.y * 0.7 - 60), Vector2(0, -60))   # 右手同時：往上推（瞄準、開槍）
	elif step == 2 and t > 3.5:
		step = 3
		ok_vis = not g.pad.l.is_empty() and not g.pad.r.is_empty()   # 兩個搖桿都在（畫面上看得到）
		ok_move = Vector2(p.x, p.z).distance_to(p0) > 0.5
		ok_aim = p.aim and g.sim.shots > fired0
		ok_two = ok_move and ok_aim
		touch(0, Vector2.ZERO, false); touch(1, Vector2.ZERO, false)
	elif step == 3 and t > 3.8:
		var released: bool = g.pad.l.is_empty() and g.pad.r.is_empty() and not p.aim
		var ok: bool = ok_move and ok_aim and ok_two and ok_vis and released and not g.sim.auto
		print("TOUCH %s ｜ 左手移動 %s（移動 %.2f 格）・右手瞄準開槍 %s・兩手同時 %s・搖桿顯示 %s・放開後停止 %s・自動模式關著 %s" % ["通過" if ok else "失敗", ok_move, Vector2(p.x, p.z).distance_to(p0), ok_aim, ok_two, ok_vis, released, not g.sim.auto])
		get_tree().quit(0 if ok else 1)

