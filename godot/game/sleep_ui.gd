class_name SleepUi
extends Control
# 眼皮（躺下慢慢闔上、醒來睜開、累到撐不住），以及睡著以後的黑畫面：時間、還要睡多久、半夢半醒聽到的動靜、「起來」鈕。
signal up
var eyes := ColorRect.new()
var lid := ShaderMaterial.new()
var night := ColorRect.new()
var title := Ui.label("", 20, Ui.GOLD)
var info := Ui.label("", 13, Color("a8a090"))
var heard := VBoxContainer.new()
var lines: Array[Dictionary] = []   # {l: 文字方塊, t: 過了幾秒}
var rain := 0.0
var saved := ""
var wait := Ui.label("", 13, Ui.INK)   # 一起玩：幾個人睡著了
var rise := Ui.button("起來", up.emit)

func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	lid.shader = load("res://shaders/eyelid.gdshader")
	eyes.material = lid
	eyes.mouse_filter = MOUSE_FILTER_IGNORE
	night.color = Color.BLACK
	for c: ColorRect in [eyes, night]:
		c.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
		c.visible = false
		add_child(c)
	var mid := CenterContainer.new()
	mid.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	night.add_child(mid)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	mid.add_child(v)
	heard.custom_minimum_size = Vector2(420, 66)
	heard.alignment = BoxContainer.ALIGNMENT_CENTER
	for l: Label in [title, info, wait]: l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	rise.custom_minimum_size = Vector2(160, 44)
	rise.size_flags_horizontal = SIZE_SHRINK_CENTER
	for c: Control in [title, info, wait, heard, rise]: v.add_child(c)

func begin(now: float, text: String) -> void:   # 睡著的那一刻
	for o in lines: o.l.queue_free()
	lines.clear()
	rain = now
	saved = text

func dream(t: String) -> void:   # 同一句話短時間內不重複，最多三句
	var D: Dictionary = Needs.d.dreamCfg
	if lines.any(func(o): return o.l.text == t and o.t < D.same): return
	var l := Ui.label(t, 13, Color("c8bfae"))
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	heard.add_child(l)
	lines.append({"l": l, "t": 0.0})
	if lines.size() > D.max: lines.pop_front().l.free()

func tick(dt: float, me: Player, b: Battle, shut: float, dark: bool, waiting := "") -> void:   # shut：眼睛閉了多少 0～1；dark：畫面全黑（睡著了）
	eyes.visible = shut > 0.0
	if eyes.visible:
		var E: Dictionary = Needs.d.eye
		var wide := pow(maxf(0.0, (1.0 - shut - E.wide) / (1.0 - E.wide)), 2.0)
		lid.set_shader_parameter("u_r", Vector2(E.rx + 250.0 * wide, E.ry * (1.0 - shut) + 200.0 * wide) / 100.0)
	var n := me.needs
	night.visible = dark
	if not night.visible: return
	var D: Dictionary = Needs.d.dreamCfg
	for i in range(lines.size() - 1, -1, -1):
		lines[i].t += dt
		lines[i].l.modulate.a = 1.0 - 0.75 * lines[i].t / D.life
		if lines[i].t > D.life:
			lines[i].l.queue_free()
			lines.remove_at(i)
	if b.now - rain >= D.rainEvery:
		rain = b.now
		dream(Needs.d.rain)
	for t: String in b.dreams: dream(t)
	b.dreams.clear()
	title.text = Needs.date(b.now)
	wait.text = waiting
	wait.visible = waiting != ""
	rise.visible = n.asleep()
	info.text = "隊友都睡著了。" if not n.asleep() else "%s，還要睡 %.1f 小時。疲勞 %d%%　%s" % [Needs.d.rest[n.sleep.kind].name, maxf(0.0, n.sleep.end - b.now) / 3600.0, int(n.tired), saved]
