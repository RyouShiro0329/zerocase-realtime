class_name SetUi
extends Control
# 設定頁（照舊版 #set）：主選單和遊戲中共用。遊戲中打開時角色停下、時間照走。
const ADDON := "res://addons/webrtc_native"
signal changed
signal quit                # 遊戲中：回到選單
var in_game := false
var leave := ["回到選單", "上次躺下以後的進度會消失。"]   # 遊戲中「離開」那一列：按鈕、說明（一起玩時 game.gd 會換掉）
var body: VBoxContainer
var grid := GridContainer.new()
var back := Ui.button("回設定", func(): credits(false), 14)
var paper := ScrollContainer.new()

func _init(game := false) -> void:
	in_game = game
	visible = false

func _ready() -> void:
	back.custom_minimum_size = Vector2(80, 34)
	body = Ui.page(self, "設定", [Ui.spring(), back], close, "關閉", not in_game)
	paper.size_flags_vertical = SIZE_EXPAND_FILL
	paper.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	body.add_child(paper)
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 34)
	body.add_child(grid)

func open() -> void:
	visible = true
	refresh()
	credits(false)

func close() -> void: visible = false

func credits(on: bool) -> void:   # 製作與授權：內容取自 docs/CREDITS.md
	grid.visible = not on
	back.visible = on
	paper.visible = on
	if not on or paper.get_child_count() > 0: return
	var v := VBoxContainer.new()
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 5)
	for t: Array in load("res://pack/credits.res").get_meta("d").lines: v.add_child(Ui.pure(Ui.text(t[1], 15 if t[0] else 12, Ui.GOLD if t[0] else Color("a8a090"))))
	paper.add_child(v)
	for f in DirAccess.get_files_at(ADDON):   # 直連外掛要求附上授權全文
		if not f.begins_with("LICENSE"): continue
		v.add_child(Ui.text(f.trim_prefix("LICENSE."), 15, Ui.GOLD))
		for part in FileAccess.get_file_as_string(ADDON + "/" + f).split("\n\n", false): v.add_child(Ui.text(part, 10, Color("a8a090")))   # 一段一個標籤：整份塞在一個裡面排版會卡住

func refresh() -> void:
	for c in grid.get_children():
		grid.remove_child(c)
		c.queue_free()
	row("音效", "sound", "開", "關", "所有聲音，包含雨聲。")
	row("畫質", "fine", "高", "低", "畫面卡的時候改成低，像素會變粗。")
	volume()
	hero()
	row("鏡頭", "near", "近", "遠", "近：人物大三成，四周少看到兩成多。")
	row("張數", "fps", "開", "關", "左下角顯示每秒幾張。")
	add("授權", Ui.button("製作與授權", func(): credits(true), 14), "用到的字型、模型、音效的作者與授權。")
	if in_game: add("離開", Ui.button(leave[0], quit.emit, 14), leave[1])
	else: grid.add_child(Ui.text("%s\n%s" % [Ui.version(), Engine.get_meta("pack_status", "")], 11, Ui.MUTED))

func row(name_text: String, k: String, yes: String, no: String, tip: String) -> void:
	var on := Opts.on(k)
	var b := Ui.button(yes if on else no, func():
		Opts.put(k, not on)
		changed.emit()
		refresh(), 14)
	Ui.lit(b, on)
	add(name_text, b, tip)

func hero() -> void:   # 角色：最細 → 清楚 → 像素，按一下換一種
	var now := 0 if not Opts.on("sharp") else 2 if Opts.on("smooth") else 1
	var b := Ui.button(["像素", "清楚", "最細"][now], func():
		Opts.put("smooth", now != 2)
		Opts.put("sharp", now != 1)
		changed.emit()
		refresh(), 14)
	Ui.lit(b, now > 0)
	add("角色", b, "主角和隊友畫得多細。畫面會卡就換成清楚或像素。")

func volume() -> void:   # 音量：－、＋，中間寫幾 %。音效關掉時不能按
	var n: int = Opts.all().vol
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 8)
	var mid := VBoxContainer.new()
	mid.alignment = BoxContainer.ALIGNMENT_CENTER
	mid.add_theme_constant_override("separation", 4)
	var l := Ui.strong(Ui.label("%d%%" % n, 14, Ui.INK if Opts.on("sound") else Ui.MUTED))
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	for c: Control in [l, Ui.Bar.new(n / 100.0, Ui.GOLD if Opts.on("sound") else Ui.MUTED, 56)]: mid.add_child(c)
	for d: int in [-Opts.STEP, Opts.STEP]:
		var b := Ui.button("−" if d < 0 else "＋", func():
			Opts.put("vol", n + d)
			refresh(), 17)
		b.custom_minimum_size = Vector2(46, 38)
		b.disabled = not Opts.on("sound") or n + d < Opts.STEP or n + d > 100
		h.add_child(b)
		if d < 0: h.add_child(mid)
	add("音量", h, "所有聲音一起調。" if Opts.on("sound") else "音效打開才能調。")

func add(name_text: String, b: Control, tip: String) -> void:
	var v := VBoxContainer.new()
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 9)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	var l := Ui.strong(Ui.label(name_text, 15))
	l.custom_minimum_size.x = 48
	b.custom_minimum_size = Vector2(104, 38)
	var t := Ui.text(tip, 11, Ui.MUTED)
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	t.size_flags_vertical = SIZE_SHRINK_CENTER
	for c: Control in [l, b, t]: h.add_child(c)
	v.add_child(h)
	v.add_child(Ui.rule())
	grid.add_child(v)
