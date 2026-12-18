class_name PanelTest
extends Node
# 雲端自動測試：用模擬觸控按陰影面板的按鈕（跟手機一樣先經過介面那一關），確認按得到、數值有變
var g: Node
var t := 0.0
var step := 0
var res := []
func tap_btn(pred: Callable) -> bool:
	for b in g.shadow_panel.find_children("*", "Button", true, false) + g.find_children("*", "Button", true, false):
		if b.is_visible_in_tree() and pred.call(b):
			var c: Vector2 = b.get_global_rect().get_center()
			for pr in [true, false]:
				var e := InputEventScreenTouch.new(); e.index = 0; e.position = c; e.pressed = pr; get_viewport().push_input(e)
			return true
	return false
func _process(dt: float) -> void:
	t += dt
	var sp: ShadowPanel = g.shadow_panel
	if step == 0 and t > 2.0:
		step = 1; res.append("開面板 %s" % tap_btn(func(b): return b.text == "陰影調整"))
	elif step == 1 and t > 2.6:
		step = 2; res.append("面板打開 %s" % sp.visible)
		tap_btn(func(b): return b.text.begins_with("建議 1"))
	elif step == 2 and t > 3.2:
		step = 3; res.append("建議 1 生效 %s" % (absf(sp.vals.bias - 0.02) < 0.0001 and absf(g.flash.shadow_bias - 0.02) < 0.0001))
		var b0: float = sp.vals.bias
		var rows := sp.find_children("*", "HBoxContainer", true, false)
		for r in rows:
			var ls := r.find_children("*", "Label", false, false)
			if ls.size() > 0 and ls[0].text == "偏移":
				var plus: Button = r.get_child(r.get_child_count() - 1)
				var c := plus.get_global_rect().get_center()
				for pr in [true, false]:
					var e := InputEventScreenTouch.new(); e.index = 0; e.position = c; e.pressed = pr; get_viewport().push_input(e)
		set_meta("b0", b0)
	elif step == 3 and t > 3.8:
		step = 4; res.append("偏移＋ %s" % (absf(sp.vals.bias - (float(get_meta("b0")) + 0.005)) < 0.0001 and absf(g.flash.shadow_bias - sp.vals.bias) < 0.0001))
		tap_btn(func(b): return b.text == "固定照遠牆")
	elif step == 4 and t > 4.4:
		step = 5; res.append("固定照遠牆 %s" % g.fixed)
		tap_btn(func(b): return b.text == "還原預設")
	elif step == 5 and t > 5.0:
		res.append("還原預設 %s" % (not sp.vals.bits16 and g.vp.positional_shadow_atlas_size == 1024 and absf(sp.vals.bias - 0.03) < 0.0001 and sp.vals.q == 0 and not g.vp.positional_shadow_atlas_16_bits))
		var ok := not res.any(func(x: String): return x.ends_with("false"))
		print("PANEL %s ｜ %s" % ["通過" if ok else "失敗", "・".join(res)])
		get_tree().quit(0 if ok else 1)
