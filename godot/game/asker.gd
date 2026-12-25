class_name Asker
extends Control
signal picked(i: int)
var popup: Control

# 跳出來的清單或卡片，等玩家選。回傳選了第幾個；按旁邊空白或返回鍵是 -1
func ask(title: String, body: String, options: Array, cancel := true, extra: Control = null) -> int:   # extra：放在說明上面的量表
	close()
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	popup = ColorRect.new()
	popup.color = Color(0, 0, 0, 0.55)
	popup.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	add_child(popup)
	if cancel: popup.gui_input.connect(func(e: InputEvent): if e is InputEventMouseButton and e.pressed: picked.emit(-1))
	var c := CenterContainer.new()
	c.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	c.mouse_filter = MOUSE_FILTER_IGNORE
	popup.add_child(c)
	var p := PanelContainer.new()
	p.custom_minimum_size.x = 340
	c.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8 if options.size() < 6 else 5)
	p.add_child(v)
	v.add_child(Ui.label(title, 18, Ui.GOLD))
	if extra: v.add_child(extra)
	if body != "":
		var l := Ui.label(body, 15)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 380
		v.add_child(l)
	for i in options.size():
		var b := Ui.button(options[i], func(): picked.emit(i))
		if options.size() > 5: b.custom_minimum_size.y = 33   # 身邊東西多的時候也要放得進一個畫面
		v.add_child(b)
	var got: int = await picked
	close()
	return got

func close() -> void:
	if popup: popup.queue_free()
	popup = null
