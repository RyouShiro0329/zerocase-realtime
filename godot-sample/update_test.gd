class_name UpdateTest
extends Node
# 雲端自動測試：更新視窗開著時遊戲暫停、搖桿不收；按「稍後」關掉以後恢復。搭配 --update-base 指到有新版的假網站。
var g: Node
var t := 0.0
var step := 0
var t0 := 0.0
var res := []
func _process(dt: float) -> void:
	t += dt
	var u: Updater = g.updater
	if step == 0 and t > 3.0:
		step = 1; t0 = g.sim.t; res.append("視窗出現 %s" % u.is_open())
		var e := InputEventScreenTouch.new(); e.index = 0; e.position = Vector2(200, 500); e.pressed = true; get_viewport().push_input(e)
	elif step == 1 and t > 4.0:
		step = 2; res.append("開著時暫停 %s" % (g.sim.t == t0)); res.append("開著時不收搖桿 %s" % g.pad.l.is_empty())
		var e := InputEventScreenTouch.new(); e.index = 0; e.position = Vector2(200, 500); e.pressed = false; get_viewport().push_input(e)
		for b in u.box.find_children("*", "Button", true, false): if b.text == "稍後": b.pressed.emit()
		t0 = g.sim.t
	elif step == 2 and t > 5.0:
		res.append("關掉後恢復 %s" % (g.sim.t > t0 and not u.is_open()))
		var ok := not res.any(func(x: String): return x.ends_with("false"))
		print("UPDATE %s ｜ %s" % ["通過" if ok else "失敗", "・".join(res)])
		get_tree().quit(0 if ok else 1)
