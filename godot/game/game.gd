extends Control
# 遊戲主場景：載入三層樓、每張畫面的流程、互動、換樓層。
# 測試參數（寫在 -- 後面）：--at=樓層,x,z,朝向度數 開場位置；--open 門全開；--see 整層都算看過；--shot=檔名 截圖後離開
const FLOORS := ["hotel_3f", "hotel_2f", "hotel_1f"]
const REACH := 1.0            # 互動距離（格）：門、調查點、樓梯都一樣
const MENU := "res://game/menu.tscn"

var view := View.new()
var me := Player.new()
var pad := Pad.new()
var ui := GameUi.new()
var loot := Loot.new()
var bag_ui := BagUi.new(loot)
var pick_ui := PickUi.new(loot)
var levels := {}
var lv: Level
var busy := true              # 載入、換樓層時整個停下
var acts: Array[Dictionary] = []   # 身邊可以互動的東西，近的在前：{k, dist, label, ref}
var b_act: Dictionary
var b_sneak: Dictionary
var b_light: Dictionary
var args := {}

func _ready() -> void:
	Ui.setup()
	Sfx.ensure()
	for a in OS.get_cmdline_user_args(): args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	add_child(view)
	view.vp.add_child(me)
	add_child(pad)
	add_child(bag_ui)
	add_child(pick_ui)
	add_child(ui)
	loot.me = me
	loot.said.connect(ui.say)
	loot.card.connect(func(title: String, text: String): ui.ask(title, text, ["關閉"]))
	b_act = pad.add("act", "互動", Vector2(217.9, 169.9), KEY_E)
	b_sneak = pad.add("sneak", "潛行", Vector2(229.9, 38.4), KEY_C)
	b_light = pad.add("light", "手電", Vector2(105.5, 239.4), KEY_F)
	pad.add("bag", "背包", Vector2(38.4, 229.9), KEY_TAB)
	pad.add("menu", "選單", Vector2(38.4, 322.0), KEY_ESCAPE)
	b_light.on = true
	pad.tapped.connect(tap)
	ui.fade(true, 0.0)
	for i in FLOORS.size():
		ui.black_text.text = "正在搭建旅館…（%d／%d）" % [i + 1, FLOORS.size()]
		await get_tree().process_frame
		await get_tree().process_frame
		levels[FLOORS[i]] = Level.new(FLOORS[i])
	var save := Save.next   # 主選單按了「繼續」
	Save.next = {}
	for id: String in save.get("fl", {}): if levels.has(id): levels[id].unpack(save.fl[id])
	await warm_up()
	ui.black_text.text = ""
	var at: PackedStringArray = args.get("--at", "").split(",")
	if at.size() == 4:
		me.dir = Vector2.from_angle(deg_to_rad(float(at[3])))
		use_floor(at[0], Vector2(float(at[1]), float(at[2])))
	elif not save.is_empty(): resume(save)
	else: use_floor("hotel_3f", levels["hotel_3f"].spawn)
	if "--open" in args:
		for o in lv.doors: lv.set_door(o, true)
	if "--see" in args: lv.fog.mats[2].shader.code = "shader_type canvas_item; void fragment() { COLOR = vec4(1.0); }"
	Sfx.ambient("rain_in", 0.25)
	busy = false
	ui.fade(false, 0.6)
	if "--shot" in args: shoot()

# 第一次畫某種材質時，手機要現場編譯，會頓一下：躲在黑幕後面先把每一層、每一種都畫過
func warm_up() -> void:
	var junk: Array[Drop] = [Drop.new("bandage", Vector2.ZERO), Drop.new("water", Vector2.ZERO)]   # 有圖示、沒圖示各一個
	for j in junk: view.vp.add_child(j)
	for id: String in FLOORS:
		levels[id].fog.preview = true
		use_floor(id, levels[id].spawn if levels[id].spawn != Vector2.INF else levels[id].stairs[0].at)
		for s in lv.spots:
			s.glint.position = Vector3(me.at.x, 0.5, me.at.y)
			s.glint.visible = true
			break
		for j in junk: j.position = Vector3(me.at.x, 0, me.at.y)
		for i in 3: await get_tree().process_frame
		var g: Dictionary = lv.spots[0]
		lv.fog.preview = false
		g.glint.visible = false
		g.glint.position = Vector3(lv.d.spots[0].at[0], lv.d.spots[0].at[1], lv.d.spots[0].at[2]) + View.CAMDIR * lv.d.spots[0].near
	for j in junk: j.queue_free()

func use_floor(id: String, at: Vector2) -> void:
	if lv:
		lv.fog.active(false)
		view.vp.remove_child(lv)
	lv = levels[id]
	loot.lv = lv
	view.vp.add_child(lv)
	lv.fog.active(true)
	me.at = lv.collide(at, Player.RADIUS)
	view.snap(me.at)
	lv.fog.tick(me.at, me.dir, 1.0)
	me.tick(0.0, Vector2.ZERO, lv)
	view.tick(0.0, me, lv)

func change_floor(id: String, at: Vector2, text: String) -> void:
	busy = true
	pad.release()
	pad.locked = true
	Sfx.play("stairs", 0.8)
	await ui.fade(true)
	use_floor(id, at)
	for i in 3: await get_tree().process_frame
	busy = false
	pad.locked = false
	ui.say(text)
	ui.fade(false)

func _process(dt: float) -> void:
	if busy: return
	dt = minf(dt, 0.05)
	var page := bag_ui.visible or pick_ui.visible
	var talk := ui.popup != null or page   # 看背包、看卡片時世界不停，但角色停下
	pad.locked = talk
	ui.hud(not page)
	pad.visible = not page
	var mv := pad.move()
	var msg := me.tick(dt, mv, lv, pad.aim())
	if msg != "": ui.say(msg, Ui.WARN)
	lv.fog.tick(me.at, me.dir, dt)
	view.tick(dt, me, lv)
	lv.tick(dt)
	lv.look(me, dt)
	if ui.popup == null: loot.tick(dt, mv.length() > 0.12)
	pick_ui.tick()
	ui.progress = -1.0 if page else loot.progress()
	find_acts()
	ui.tick(dt, me.stamina, me.winded)
	guide()
	if lv.exit_at != Vector2.INF and me.at.distance_to(lv.exit_at) < 0.9 and not talk: leave()

# 目前目標與箭頭
func guide() -> void:
	var to := lv.exit_at
	var t := "離開旅館"
	if to == Vector2.INF:
		t = "找到下樓的樓梯"
		for s in lv.stairs:
			if s.to != "" and Level.num(s.to) < Level.num(lv.id):
				to = s.at
				break   # 只指第一座（舊版也是）：3 樓的主樓梯鎖著，要走西側逃生梯
	var v := to - me.at
	ui.goal.text = "%s・%s\n約 %d 公尺" % [lv.d.name, t, roundi(v.length() * 1.9)]
	ui.arrow = Vector2(v.x - v.y, (v.x + v.y) * 0.63).angle()

# ---------------- 互動 ----------------
func see(p: Vector2) -> bool: return lv.reachable(me.at, p)

func find_acts() -> void:
	acts.clear()
	for o in lv.doors:
		var v: Vector2 = o.near - me.at
		var l := v.length()   # 關著的門本身擋視線：只看到門板前面那一段
		if l < REACH and (l < 0.5 or see(me.at + v * (l - 0.45) / l)): acts.append({"k": "door", "dist": l, "ref": o, "label": ("查看" if o.locked else "關上" if o.open else "打開") + o.name})
	for s in lv.stairs:
		var n := Vector2(clampf(me.at.x, s.rect[0], s.rect[2]), clampf(me.at.y, s.rect[1], s.rect[3]))
		var l := me.at.distance_to(n)
		if l < 0.7 and see(n): acts.append({"k": "stairs", "dist": l, "ref": s, "label": s.name if s.to != "" else "查看樓梯"})
	for s in lv.spots:
		if s.done and s.text == "": continue
		var l := Loot.spot_dist(s, me.at)
		if l < REACH and see(Loot.spot_near(s, me.at)): acts.append({"k": "read" if s.done else "spot", "dist": l, "ref": s, "label": ("再看一次：" if s.done else "搜索：") + s.name})
	var gs := loot.near()   # 地上的東西併成一列，點了進拾取清單
	if not gs.is_empty(): acts.append({"k": "pick", "dist": gs[0].at.distance_to(me.at), "ref": gs[0], "label": "撿起：" + Items.amount(gs[0].id, gs[0].n) + ("（身邊 %d 樣）" % gs.size() if gs.size() > 1 else "")})
	var bed := lv.bed_near(me.at)
	if not bed.is_empty(): acts.append({"k": "rest", "dist": bed.dist, "ref": bed.ref, "label": "休息：" + bed.ref.name})
	acts.sort_custom(func(a, b): return a.dist < b.dist)
	ui.hint("" if acts.is_empty() or ui.popup or bag_ui.visible or pick_ui.visible or not loot.job.is_empty() else acts[0].label if acts.size() == 1 else "互動：身邊 %d 樣" % acts.size())
	b_act.dim = acts.is_empty()
	pad.queue_redraw()

func tap(id: String) -> void:
	if busy: return
	match id:
		"light":
			me.light = not me.light
			b_light.on = me.light
			Sfx.play("switch_on" if me.light else "switch_off", 0.5)
		"sneak":
			me.sneak = not me.sneak
			b_sneak.on = me.sneak
		"menu": pause()
		"bag":
			pad.release()
			bag_ui.open()
		"act":
			if not loot.job.is_empty(): return   # 正在翻找：先讓它做完
			if acts.size() == 1: return do(acts[0])
			var list := acts.duplicate()   # 清單開著時時間照走：點的那一樣如果已經變了就不做
			var i := await ui.ask("互動", "", list.map(func(a): return a.label))
			if i < 0: return
			for a in acts:
				if is_same(a.ref, list[i].ref) and a.label == list[i].label: return do(a)
			ui.say("那邊的情況變了，再按一次。")

func do(a: Dictionary) -> void:
	match a.k:
		"door":
			var o: Dictionary = a.ref
			if o.locked:
				Sfx.play("door_locked", 0.9)
				var t: String = o.ob.get("lockText", "")
				if t.contains("鎖纏") or t.contains("鐵鍊") or t.contains("門鏈"): Sfx.play("chain", 0.7)
				return ui.say(t if t != "" else o.name + "鎖著。")
			if o.open and me.at.distance_to(o.at) < 0.45: return   # 人站在門口，關不起來
			lv.set_door(o, not o.open)
			Sfx.play("door_open" if o.open else "door_close", 0.9)
			ui.say("你推開了%s。" % o.name if o.open else "你把%s關上。" % o.name)
		"spot": loot.search(a.ref)
		"read": ui.ask(a.ref.name, a.ref.text, ["關閉"])
		"pick":
			pad.release()
			pick_ui.open()
		"rest": rest(a.ref)
		"stairs":
			var s: Dictionary = a.ref
			if s.to == "": return ui.say(s.block if s.block != "" else "堵住了，過不去。")
			var down := Level.num(s.to) < Level.num(lv.id)
			change_floor(s.to, s.arrive, ("你踩著積灰的樓梯往下走，來到%s。" if down else "你往上走，來到%s。") % levels[s.to].d.name + s.one_way)

# ---------------- 休息與存檔 ----------------
func rest(b: Dictionary) -> void:   # 躺下那一刻存檔。時間、疲勞在第 4 段接上
	if await ui.ask("休息", "地點：%s。\n\n躺下的時候會存檔。" % b.name, ["躺下"]) != 0 or busy: return
	busy = true
	pad.release()
	pad.locked = true
	ui.say("你在%s上躺下，閉上眼睛。" % b.name)
	await ui.fade(true, 1.0)
	var ok := Save.write(pack())
	await get_tree().create_timer(0.6).timeout
	busy = false
	pad.locked = false
	ui.say("（已存檔）" if ok else "存檔失敗，手機的空間可能滿了。", Ui.MUTED if ok else Ui.WARN)
	ui.fade(false, 1.0)

func pack() -> Dictionary:
	var fl := {}
	for id: String in levels: fl[id] = levels[id].pack()
	return {"v": Save.VER, "at": Time.get_unix_time_from_system(), "name": lv.d.name, "f": lv.id, "me": {"x": me.at.x, "z": me.at.y, "dx": me.dir.x, "dz": me.dir.y, "light": me.light}, "bag": loot.bag.pack(), "fl": fl}

func resume(s: Dictionary) -> void:   # 樓層在建好的時候就讀回來了，這裡放主角
	me.dir = Vector2(s.me.get("dx", 1.0), s.me.get("dz", 0.0))
	me.light = s.me.get("light", true)
	b_light.on = me.light
	loot.bag.unpack(s.bag)
	use_floor(s.f if levels.has(s.f) else "hotel_3f", Vector2(s.me.x, s.me.z))
	ui.say("你回到上次躺下的地方。", Ui.OK)

func leave() -> void:
	busy = true
	pad.release()
	Sfx.play("door_open", 0.9)
	await ui.fade(true, 0.8)
	await ui.ask("你離開了旅館", "你推開旅館的玻璃門，雨水打在臉上。街上比裡面更糟。\n\n（這一版到這裡結束。）", ["回主選單"], false)
	to_menu()

func pause() -> void:   # 返回鍵：先關掉開著的東西，都沒有才跳暫停
	if ui.popup: return ui.picked.emit(-1)
	if bag_ui.visible: return bag_ui.close()
	if pick_ui.visible: return pick_ui.close()
	pad.release()
	if await ui.ask("暫停", "", ["繼續", "回主選單"]) == 1: to_menu()

func to_menu() -> void:
	busy = true
	get_tree().change_scene_to_file(MENU)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and not busy: pause()   # 安卓的返回鍵

func _exit_tree() -> void:
	for id: String in levels: if levels[id] != lv: levels[id].queue_free()
	Mats.reset()

func shoot() -> void:
	for i in int(args.get("--frames", "40")): await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(args["--shot"])
	get_tree().quit()
