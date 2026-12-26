extends Control
# 遊戲主場景：載入三層樓、每張畫面的流程、互動、換樓層。
# 每張畫面的順序：搖桿 → 世界往前走（world：身體狀況 → 移動 → 手上的武器 → 感染者 → 疲勞飢渴）→ 鏡頭 → 擺人物 → 打鬥的畫面。誰打中誰由 battle.gd 結算。
# 睡著時不畫 3D，同一張畫面讓世界連走很多小步（快轉），所有規則照常。
# 一起玩（Net.now 有東西）：battle 換成 host.gd 或 guest.gd，其他照單人的走；不能暫停，全隊都睡著才快轉、存檔（存在房主的手機），只有房主能帶大家換樓層。
# 測試參數（寫在 -- 後面）：--at=樓層,x,z,朝向度數 開場位置；--open 門全開；--see 整層都算看過；--shot=檔名 截圖後離開
const FLOORS := ["hotel_3f", "hotel_2f", "hotel_1f"]
const REACH := 1.0            # 互動距離（格）：門、調查點、樓梯都一樣
const MENU := "res://game/menu.tscn"

var view := View.new()
var me := Player.new()
var pad := Pad.new()
var ui := GameUi.new()
var loot := Loot.new()
var chore := Chore.new()
var bag_ui := BagUi.new(loot)
var pick_ui := PickUi.new(loot)
var char_ui := CharUi.new(me)
var equip_ui := EquipUi.new(loot)
var set_ui := SetUi.new(true)
var pages: Array[Control] = [bag_ui, pick_ui, char_ui, equip_ui, set_ui]   # 整頁的畫面，一次開一頁
var battle: Battle = Crew.setup(self)
var team: Crew = battle as Crew   # 一起玩才有
var fx: Fx
var levels := {}
var lv: Level
var busy := true              # 載入、換樓層時整個停下
var frozen := false           # 暫停選單開著
var met := false              # 看過感染者了嗎（說明卡只跳一次）
var kit := false              # 連線多帶的那份急救包拿過了
var chars := {}               # 隊友的角色：裝置編號 → 上次存的樣子（save.gd）
var clean := false
var night := false            # 睡著了：畫面停下、時間快轉
var thunder := 40.0            # 幾秒後打雷
var acts: Array[Dictionary] = []   # 身邊可以互動的東西，近的在前：{k, dist, label, ref}
var b_act: Dictionary
var b_sneak: Dictionary
var b_light: Dictionary
var b_rel: Dictionary
var b_swap: Dictionary
var b_bag: Dictionary
var args := {}

func _ready() -> void:
	Ui.setup()
	Sfx.ensure()
	Sfx.warm()
	for a in OS.get_cmdline_user_args(): args[a.get_slice("=", 0)] = a.get_slice("=", 1)
	if "--shot" in args: seed(7)   # 截圖比對：感染者每次都站一樣的方向
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	add_child(view)
	view.vp.add_child(me)
	fx = Fx.new()
	view.vp.add_child(fx)
	battle.me = me
	battle.fx = fx
	battle.said.connect(ui.say)
	me.arms.b = battle
	me.arms.bag = loot.bag
	me.arms.said.connect(ui.say)
	me.arms.acted.connect(func(): loot.job = {})
	me.arms.broke.connect(loot.broke)
	me.vit.said.connect(ui.say)
	me.vit.hit.connect(func():
		loot.job = {}
		me.needs.rise(true, "你被痛醒了。"))
	me.needs.said.connect(ui.say)
	me.vit.bled.connect(func(): battle.mark("blood", me.at))
	me.vit.fought.connect(func(): fx.shake(0.08))
	me.vit.died.connect(die)
	me.noisy.connect(func(r: float): battle.noise(me.at, r))
	ui.me = me
	ui.bar.open.connect(top)
	ui.drop.rest.connect(func():
		ui.drop.visible = false
		rest())
	set_ui.quit.connect(func():
		if await ui.ask(set_ui.leave[0], quit_text(), ["離開房間" if team else "離開這一局", "取消"]) == 0: to_menu())
	if team: set_ui.leave = ["離開房間", quit_text()]
	set_ui.changed.connect(view.fit)
	bag_ui.to_equip.connect(equip_ui.open)
	equip_ui.to_bag.connect(bag_ui.open)
	me.stats.said.connect(ui.say)
	ui.sleep.up.connect(func(): me.needs.rise(false, "你撐著坐起來。"))
	add_child(pad)
	for p in pages: add_child(p)
	add_child(ui)
	loot.me = me
	loot.b = battle
	ui.team = team
	loot.said.connect(ui.say)
	chore.loot = loot
	chore.b = battle
	chore.said.connect(ui.say)
	bag_ui.chore = chore
	loot.card.connect(func(title: String, text: String): ui.ask(title, text, ["關閉"]))
	b_act = pad.add("act", "互動", Vector2(217.9, 169.9), KEY_E)
	b_sneak = pad.add("sneak", "潛行", Vector2(229.9, 38.4), KEY_C)
	b_light = pad.add("light", "手電", Vector2(105.5, 239.4), KEY_F)
	b_rel = pad.add("rel", "裝填", Vector2(239.4, 105.5), KEY_R)
	b_swap = pad.add("swap", "切換", Vector2(169.9, 217.9), KEY_Q)
	b_bag = pad.add("bag", "背包", Vector2(38.4, 229.9), KEY_TAB)
	b_light.on = true
	pad.tapped.connect(tap)
	pad.let_go.connect(shoot_or_not)
	ui.fade(true, 0.0)
	for i in FLOORS.size():
		ui.black_text.text = "正在搭建旅館…（%d／%d）" % [i + 1, FLOORS.size()]
		await get_tree().process_frame
		await get_tree().process_frame
		levels[FLOORS[i]] = Level.new(FLOORS[i])
	var save := Save.next   # 主選單按了「繼續」
	Save.next = {}
	for id: String in save.get("fl", {}): if levels.has(id): levels[id].unpack(save.fl[id])
	if save.is_empty() and (OS.has_feature("template") or "--trial" in args): Trial.lay(levels["hotel_3f"])
	await warm_up()
	ui.black_text.text = ""
	var at: PackedStringArray = args.get("--at", "").split(",")
	if team:
		if not await team.begin(save): return
		ui.black_text.text = ""
	elif at.size() == 4:
		me.dir = Vector2.from_angle(deg_to_rad(float(at[3])))
		use_floor(at[0], Vector2(float(at[1]), float(at[2])))
	elif not save.is_empty(): resume(save)
	else:
		use_floor("hotel_3f", levels["hotel_3f"].spawn)
		Build.apply(Build.now, me, loot)
	if "--open" in args:
		for o in lv.doors: lv.set_door(o, true)
	if "--see" in args: lv.fog.mats[2].shader.code = "shader_type canvas_item; void fragment() { COLOR = vec4(1.0); }"
	Sfx.ambient("rain_in", 0.25)
	busy = false
	ui.fade(false, 0.6)
	if "--shot" in args: shoot()

# 第一次畫某種材質時，手機要現場編譯，會頓一下：躲在黑幕後面先把每一層、每一種都畫過
func warm_up() -> void:
	var junk: Array[Node3D] = [Drop.new("bandage", Vector2.ZERO), Drop.new("water", Vector2.ZERO), Camp.new(Vector2.ZERO)]   # 有圖示、沒圖示各一個，還有營火
	for j in junk: view.vp.add_child(j)
	fx.tracer(me.at, me.at + Vector2.RIGHT)
	for id: String in FLOORS:
		levels[id].fog.preview = true
		use_floor(id, levels[id].spawn if levels[id].spawn != Vector2.INF else levels[id].stairs[0].at)
		for s in lv.spots:
			s.glint.position = Vector3(me.at.x, 0.5, me.at.y)
			s.glint.visible = true
			break
		for f in lv.foes: f.build()
		var f := lv.foes[0] if not lv.foes.is_empty() else null
		if f:
			f.position = Vector3(me.at.x, 0, me.at.y)
			f.visible = true
		fx.mark(lv, "blood", me.at)
		fx.cues = [{"raw": 0.0, "a": 0.0, "t": 0.0}]
		fx.tick(0.0, lv, me, battle, true)
		for j in junk: j.position = Vector3(me.at.x, 0, me.at.y)
		for i in 3: await get_tree().process_frame
		if f: f.visible = false
		lv.marks.pop_back().queue_free()
		var g: Dictionary = lv.spots[0]
		lv.fog.preview = false
		g.glint.visible = false
		g.glint.position = Vector3(lv.d.spots[0].at[0], lv.d.spots[0].at[1], lv.d.spots[0].at[2]) + View.CAMDIR * lv.d.spots[0].near
	for j in junk: j.queue_free()
	fx.clear()

func use_floor(id: String, at: Vector2) -> void:
	battle.lobs.clear()
	if lv:
		lv.douse()
		lv.fog.active(false)
		view.vp.remove_child(lv)
	lv = levels[id]
	loot.lv = lv
	battle.lv = lv
	fx.clear()
	view.vp.add_child(lv)
	lv.fog.active(true)
	me.at = lv.collide(at, Player.RADIUS)
	view.snap(me.at)
	lv.fog.tick(me.at, me.dir, 1.0)
	Sfx.ear = me.at
	me.show_body(0.0)
	view.tick(0.0, me, lv)

func change_floor(id: String, at: Vector2, text: String, o := {}) -> void:   # o：房主送來的那一層現在的樣子
	busy = true
	if not o.is_empty():
		ui.picked.emit(-1)
		for p in pages: p.visible = false
	pad.release()
	pad.locked = true
	me.arms.aim(false, Vector2.ZERO, false)
	Sfx.play("stairs", 0.8)
	await ui.fade(true)
	if not o.is_empty(): levels[id].unpack(o)
	use_floor(id, at)
	if team is Host: team.arrive(text)
	for i in 3: await get_tree().process_frame
	busy = false
	pad.locked = false
	ui.say(text)
	ui.fade(false)

func _process(dt: float) -> void:
	battle.pulse(dt)
	if busy or frozen or not is_inside_tree(): return
	dt = minf(dt, 0.05)
	var page := pages.any(func(p): return p.visible)
	var n := me.needs
	var down := me.vit.dead and not me.vit.crawl
	var talk: bool = ui.popup != null or page or down or not n.sleep.is_empty() or team is Guest and team.cut > 4.0   # 看背包、看卡片時世界不停，但角色停下；和房主斷線時也停下
	pad.locked = talk
	ui.hud(not page and not night)
	pad.visible = not page and not night
	var mv := pad.move()
	view.shut = n.eyes(dt) if n.sleep.is_empty() or me.down() else 0.0   # 躺好了才開始闔眼
	var dark: bool = n.asleep() or team != null and team.ff and me.vit.dead   # 倒下、觀戰的人：大家都睡著時一起黑
	ui.sleep.tick(dt, me, battle, view.shut if not page else 0.0, dark, team.nap_text() if team else "")
	if dark != night: nod(dark)
	if team: team.doze()
	if night: return fast(dt)
	me.arms.aim(not pad.r.is_empty() and not talk and not me.vit.dead, pad.aim(), pad.aim_far())
	world(dt, mv)
	var e := battle.eye()
	Sfx.ear = e.at
	thunder -= dt
	if thunder <= 0.0:   # 外面在下雨，隔一陣子遠遠打一聲雷
		thunder = randf_range(70.0, 160.0)
		Sfx.play("thunder", 0.12)
	view.sky(Needs.hour(battle.now))
	lv.fog.tick(e.at, e.dir, dt)
	view.tick(dt, e, lv, fx.quake, e == me)
	lv.look(e, dt)
	me.show_body(dt)
	battle.draw(dt)
	for f in lv.foes:
		f.show_body(dt)
		if f.seen and not f.dead and not met and not talk:
			met = true
			ui.meet(f)
	fx.tick(dt, lv, e, battle, talk)
	if ui.popup == null: loot.tick(dt, mv.length() > 0.12 or me.busy())
	pick_ui.tick()
	var job: Dictionary = me.vit.doing if not me.vit.doing.is_empty() else me.arms.fix
	ui.progress = -1.0 if page else loot.progress() if job.is_empty() or not loot.job.is_empty() else 1.0 - job.t / job.dur
	find_acts()
	ui.tick(dt, lv.lit(e.at), battle.now, lv.d.name)
	guide()
	if lv.exit_at == Vector2.INF or me.at.distance_to(lv.exit_at) >= 0.9 or talk or me.vit.dead: return
	if not team is Guest:
		leave()
		return
	if not team.exit_said: ui.say("要由房主帶大家離開。在這裡等房主過來。", Ui.WARN)
	team.exit_said = true

func world(dt: float, mv: Vector2) -> void:   # 世界往前走一步
	me.vit.tick(dt, pad.side())
	chore.tick(dt)
	var msg := me.tick(dt, mv, lv)
	if msg != "": ui.say(msg, Ui.WARN)
	me.arms.tick(dt)
	battle.tick(dt)
	me.needs.tick(dt, me.doing(), battle.now)
	lv.tick(dt)

func nod(on: bool) -> void:   # 睡著、醒來的那一刻。睡著時存檔；一起玩時等全隊都睡著，由房主存（host.gd）
	night = on
	if on: ui.sleep.begin(battle.now, "" if team else "（已存檔）" if Save.write(pack()) else "（存檔失敗，手機的空間可能滿了）")
	if team and not me.vit.dead: team.slept(on)
	if not on and me.bunk: me.dir = me.bunk.out   # 起身時面向床外。畫面還是黑的，看不到轉身
	fx.clear()
	lv.fog.active(not on)
	view.vp.render_target_update_mode = SubViewport.UPDATE_DISABLED if on else SubViewport.UPDATE_ALWAYS

func fast(dt: float) -> void:   # 睡覺快轉：每張畫面最多花一點點時間，慢的手機就睡久一點
	var R: Dictionary = Needs.d.rest
	var t := Time.get_ticks_usec()
	if team and not team.ff: return world(dt, Vector2.ZERO)   # 還有人醒著：時間照常走
	Sfx.mute = true
	for i in maxi(1, roundi(R.ff * dt / R.step)):
		if team and not team.resting(): break
		world(R.step, Vector2.ZERO)
		if team == null and not me.needs.asleep() or Time.get_ticks_usec() - t > R.budget * 1000: break
	Sfx.mute = false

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
	for m in battle.fallen():   # 倒下的隊友：身上有急救包時排第一
		var l := m.at.distance_to(me.at)
		if l <= Crew.REV.r and see(m.at): acts.append({"k": "aid", "dist": -0.5 if loot.bag.count(Crew.REV.item) > 0 else l, "ref": m, "label": "急救：" + (m as Mate).title})
	for o in lv.doors:
		if o.broken: continue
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
	if not bed.is_empty(): acts.append({"k": "rest", "dist": bed.dist, "ref": bed.ref, "label": "休息：" + bed.ref.name + berth().tag})
	var sink := lv.sink_near(me.at)
	if not sink.is_empty():
		acts.append({"k": "drink", "dist": sink.dist + 0.001, "ref": sink.ref, "label": "喝水：" + sink.ref.name})
		if chore.can_fill(): acts.append({"k": "fill", "dist": sink.dist + 0.002, "ref": sink.ref, "label": "裝水：" + sink.ref.name})
	var c := lv.camp_near(me.at, REACH)
	if not c.is_empty() and see(c.at):
		var l: float = c.at.distance_to(me.at)
		acts.append({"k": "feed", "dist": l, "ref": c, "label": "添柴：營火（還能燒 %.1f 小時）" % ((c.until - battle.now) / 3600.0) if c.on else "點火：熄掉的營火"})
		if c.on and (loot.bag.count("pot") > 0 or loot.bag.count("tin") > 0): acts.append({"k": "cook", "dist": l + 0.001, "ref": c, "label": "煮東西：營火"})
	acts.sort_custom(func(a, b): return a.dist < b.dist)
	ui.hint("" if acts.is_empty() or ui.popup or not me.needs.sleep.is_empty() or not pad.visible or not loot.job.is_empty() else acts[0].label if acts.size() == 1 else "互動：身邊 %d 樣" % acts.size())
	b_act.text = verb(acts[0].label) if acts.size() == 1 else "互動"
	b_act.dim = acts.is_empty() or me.busy()
	var g := me.arms.w()
	var jam := me.arms.jammed()   # 卡彈時「裝填」變成「檢查」、「排除」
	b_rel.text = g.get("nock", "裝填") if jam.is_empty() else "排除" if jam.known else "檢查"
	b_rel.on = not jam.is_empty()
	b_rel.dim = g.is_empty() or jam.is_empty() and (me.arms.mag() >= int(g.cap) or loot.bag.count(g.ammo) == 0)
	for b: Dictionary in [b_sneak, b_light, b_bag]: b.dim = me.vit.dead
	b_swap.dim = me.vit.dead or me.vit.grab > 0.0 or me.vit.free > 0.0 or me.arms.hands().size() == 1
	pad.queue_redraw()

static func verb(label: String) -> String:   # 只有一樣可以做時，按鈕上直接寫要做的事
	for v: String in ["搜索", "撿起", "打開", "關上", "查看", "往下", "往上", "煮"]: if label.begins_with(v): return v
	return label.left(2)

func tap(id: String) -> void:
	if busy or me.vit.dead: return
	match id:
		"light":
			me.light = not me.light
			b_light.on = me.light
			Sfx.play("switch_on" if me.light else "switch_off", 0.5)
		"sneak":
			me.sneak = not me.sneak
			b_sneak.on = me.sneak
			ui.say("你壓低身體，放輕腳步。" if me.sneak else "你站直身體。")
		"rel": me.arms.reload()
		"swap": me.arms.swap_hand()
		"bag":
			pad.release()
			bag_ui.open()
		"act":
			if not loot.job.is_empty() or me.busy(): return   # 正在翻找、處理傷勢：先讓它做完
			if acts.size() == 1 or not acts.is_empty() and acts[0].dist < 0.0: return do(acts[0])   # 有急救包時，救人不用選
			var list := acts.duplicate()   # 清單開著時時間照走：點的那一樣如果已經變了就不做
			var i := await ui.ask("互動", "", list.map(func(a): return a.label))
			if i < 0: return
			for a in acts:
				if is_same(a.ref, list[i].ref) and a.k == list[i].k and (a.label == list[i].label or a.k == "feed"): return do(a)   # 營火的字裡有還能燒多久，會一直變
			ui.say("那邊的情況變了，再按一次。")

func shoot_or_not(v: Vector2, far: bool) -> void:   # 右搖桿放開：推得夠遠才開槍（或揮擊）
	if busy or frozen or me.vit.dead: return
	if not far: return ui.say("不丟了。" if loot.bag.hand == "throw" else "取消射擊。", Ui.MUTED)
	me.arms.aim(true, v, true)
	me.arms.fire()

func do(a: Dictionary) -> void:
	if me.busy(): return
	match a.k:
		"door":
			var o: Dictionary = a.ref
			if o.locked:
				Sfx.play("door_locked", 0.9)
				me.noisy.emit(1.2)
				var t: String = o.ob.get("lockText", "")
				if t.contains("鎖纏") or t.contains("鐵鍊") or t.contains("門鏈"): Sfx.play("chain", 0.7)
				return ui.say(t if t != "" else o.name + "鎖著。")
			if o.open and me.at.distance_to(o.at) < 0.45: return   # 人站在門口，關不起來
			battle.turn(o, not o.open)
			Sfx.play("door_open" if o.open else "door_close", 0.9)
			me.noisy.emit(2.5)
			ui.say("你推開了%s。" % o.name if o.open else "你把%s關上。" % o.name)
		"spot": loot.search(a.ref)
		"read": ui.ask(a.ref.name, a.ref.text, ["關閉"])
		"pick":
			pad.release()
			pick_ui.open()
		"rest": rest()
		"aid": team.rescue(a.ref)
		"drink": chore.sink_drink()
		"fill": chore.sink_fill()
		"feed": chore.feed(a.ref)
		"cook":
			var list := chore.menu()
			var i := await ui.ask("煮東西", "先用身上沒消毒的水，煮過就乾淨了。煮的時候不能走動。", list.map(func(m): return m[1]))
			if i >= 0: chore.cook(list[i][0])
		"stairs":
			var s: Dictionary = a.ref
			if s.to == "": return ui.say(s.block if s.block != "" else "堵住了，過不去。")
			if team is Guest: return ui.say("換樓層由房主帶隊：請房主走到樓梯。", Ui.WARN)
			var down := Level.num(s.to) < Level.num(lv.id)
			change_floor(s.to, s.arrive, ("你踩著積灰的樓梯往下走，來到%s。" if down else "你往上走，來到%s。") % levels[s.to].d.name + s.one_way)

# ---------------- 休息與存檔 ----------------
func no_rest() -> String:   # 現在不能躺下的原因
	if me.vit.grab > 0.0 or me.vit.dead or not me.needs.sleep.is_empty(): return "現在不是休息的時候。"
	if me.busy() or not loot.job.is_empty() or not me.arms.fix.is_empty(): return "先把手上的事做完。"
	if me.vit.bleeding: return "你還在流血。先包紮，不然睡下去就醒不來了。"
	if battle.in_chase(): return "這一層有東西正在追人，遲早會找過來，現在睡不得。"
	return "附近有東西察覺到你了，現在睡不得。" if battle.aware() else ""

func berth() -> Dictionary:   # 現在躺下會躺在哪裡：lie 位子（沒有就是 null）、ref 哪一張床或沙發（空的＝地板）、tag 和 why 身邊的床為什麼不能躺
	var who := battle.laid()
	var h := me.rig.hip().y
	var bed := lv.bed_near(me.at)
	var o := {"lie": null, "ref": {}, "tag": "", "why": ""}
	if not bed.is_empty():
		var r := Lie.room(lv, me.at, bed.ref, h, who)
		if r.lie: return {"lie": r.lie, "ref": bed.ref, "tag": "", "why": ""}
		o.tag = "（睡滿了）" if r.free == 0 else "（這一側有人）"
		o.why = "%s睡滿了，最多 %d 個人。" % [bed.ref.name, Lie.holds(bed.ref)] if r.free == 0 else "%s的這一側有人了，繞到另一側還睡得下。" % bed.ref.name
	o.lie = Lie.ground(lv, me.at, me.dir, who)
	return o

func rest() -> void:   # 床、沙發、地板都能睡。眼睛闔上、睡著的那一刻存檔（nod）
	pad.release()
	var bed := berth()
	var place: String = "floor" if bed.ref.is_empty() else "bed" if bed.ref.bed else "sofa"
	var fire := place == "floor" and lv.warm(me.at)
	var n := me.needs
	var R: Dictionary = Needs.d.rest
	var no := no_rest()
	if no == "" and bed.lie == null: no = "旁邊有人躺著，這裡躺不下。往旁邊走一步。"
	var body: String = bed.why + "\n" if bed.why != "" else ""
	body += "地點：%s，恢復 ×%s%s。疲勞 %d%%（%s），%s。\n\n%s" % ["營火旁的地板" if fire else "地板" if bed.ref.is_empty() else "%s（%s%s）" % [bed.ref.name, R.placeName[place], "，最多 %d 個人" % Lie.holds(bed.ref) if team else ""], Chore.num(Needs.quality(place, fire)), "，醒來會痠痛一陣子" if place == "floor" else "", int(n.tired), n.tier().name, Needs.date(battle.now),
		no if no != "" else "小睡淺眠，有東西走近就醒；深睡要等撞門或被打到才醒。睡著時外面的東西照樣在走動。" + ("睡著的時候會存檔。" if team == null else "大家都睡著，時間才會快轉，並且存檔（存在房主的手機）。")]
	var kinds := ["nap", "deep"]
	var i := await ui.ask("休息", body, ["知道了"] if no != "" else kinds.map(func(k): return "%s：%d 小時，疲勞 −%d%%" % [R[k].name, int(R[k].h), roundi(Needs.recover(k, place, fire))]))
	if no != "" or i < 0 or busy: return
	no = no_rest()   # 看著卡片的時候世界沒停：再確認一次
	if no != "": return ui.say(no, Ui.WARN)
	var at := me.at
	battle.claim(lv, "lie", bed.lie.code, func(_g: Dictionary) -> void:   # 隊友要先問過房主，這段時間可能走開了
		if no_rest() != "" or me.at.distance_to(at) > 0.2 or battle.laid().any(bed.lie.clash): return ui.say("沒有躺下。再試一次。", Ui.WARN)
		me.arms.drop_work()
		n.lie_down(kinds[i], place, fire)
		me.lie(bed.lie)
		Sfx.play("search_cloth", 0.5)
		ui.say("你靠著背包躺下，閉上眼睛。" if bed.ref.is_empty() else "你在%s上躺下，閉上眼睛。" % bed.ref.name))

func top(id: String) -> void:   # 上方列的按鈕
	if busy or ui.popup or not me.needs.sleep.is_empty() or me.vit.dead and not (team and id == "set"): return   # 倒下、觀戰時還是要離得開房間
	if id != "stat": ui.drop.visible = false
	match id:
		"stat": ui.drop.flip()
		"map", "quest", "memo": ui.say("%s還沒做好。" % ui.bar.nav[id].text, Ui.MUTED)
		_:
			pad.release()
			{"equip": equip_ui, "role": char_ui, "set": set_ui}[id].open()

func pack() -> Dictionary:
	var fl := {}
	for id: String in levels: fl[id] = levels[id].pack()
	return {"v": Save.VER, "at": Time.get_unix_time_from_system(), "name": lv.d.name, "f": lv.id, "now": battle.now, "me": body(), "bag": loot.bag.pack(), "fl": fl, "team": chars}

func body(whole := false) -> Dictionary:   # 主角自己。whole：連背包、在哪一層一起，隊友躺下時送給房主保管
	var o := {"x": me.at.x, "z": me.at.y, "dx": me.dir.x, "dz": me.dir.y, "light": me.light, "vit": me.vit.pack(), "needs": me.needs.pack(), "stats": me.stats.pack(), "met": met, "kit": kit}
	return o.merged({"f": lv.id, "bag": loot.bag.pack()}) if whole else o

func resume(s: Dictionary) -> void:   # 樓層在建好的時候就讀回來了，這裡放主角
	battle.now = s.get("now", 0.0)   # 第 3 段以前的存檔沒有時間、疲勞、飢渴：從第 1 天 20:00 算
	chars = s.get("team", {})
	wear(s.me, s.bag)
	use_floor(s.f if levels.has(s.f) else "hotel_3f", Vector2(s.me.x, s.me.z))
	ui.say("你回到上次躺下的地方。", Ui.OK)

func wear(o: Dictionary, bag: Dictionary) -> void:   # 把存下來的角色放回主角身上
	me.dir = Vector2(o.get("dx", 1.0), o.get("dz", 0.0))
	me.light = o.get("light", true)
	b_light.on = me.light
	met = o.get("met", false)
	kit = o.get("kit", false)
	me.stats.unpack(o.get("stats", {}))
	me.grown()   # 先有最大生命與背包大小，才放得進傷勢與物品
	me.vit.unpack(o.get("vit", {}))
	me.needs.unpack(o.get("needs", {}), battle.now)
	loot.bag.unpack(bag)

func leave() -> void:
	busy = true
	pad.release()
	if team is Host:
		team.over = true
		for id: String in team.mates: Net.now.send(id, ["end"])
	ui.picked.emit(-1)
	for p in pages: p.visible = false
	Sfx.play("door_open", 0.9)
	Opts.put("wins", Opts.all().wins + 1)
	await ui.fade(true, 0.8)
	var gone: bool = team != null and me.vit.dead
	await ui.ask("隊友離開了旅館" if gone else "你離開了旅館", "隊友推開旅館的玻璃門，走進雨裡。你沒能跟上。\n\n（這一版到這裡結束。）" if gone else "你推開旅館的玻璃門，雨水打在臉上。街上比裡面更糟。\n\n（這一版到這裡結束。）", ["回主選單"], false)
	to_menu()

func halt() -> void:   # 把開著的頁面、卡片都收掉
	ui.picked.emit(-1)
	for p in pages: p.visible = false
	ui.drop.visible = false
	pad.release()

func die() -> void:   # 死了：從上次躺下的地方再來，存檔不刪。一起玩的時候是倒下，等隊友來救
	halt()
	if team:
		team.fell()
		return
	await get_tree().create_timer(2.2).timeout
	var s := Save.read()
	var t := "雨水沖淡了地上的血。\n\n旅館裡的東西慢慢圍了過來。\n\n" + ("上次存檔：%s" % Save.summary(s) if not s.is_empty() else "你還沒有躺下休息過，沒有存檔。")
	if await ui.ask(me.stats.name + "倒下了", t, ["從上次躺下的地方繼續" if not s.is_empty() else "從頭開始", "回主選單"], false) == 1: return to_menu()
	busy = true
	await ui.fade(true)
	Save.next = s
	clean = true   # 新的場景會在這個場景收掉之前就建好：先清掉舊的材質
	Mats.reset()
	get_tree().change_scene_to_file("res://game/game.tscn")

func pause() -> void:   # 返回鍵：先關掉開著的東西，都沒有才跳暫停
	if me.vit.dead and team == null: return
	if ui.popup: return ui.picked.emit(-1)
	if ui.drop.visible:
		ui.drop.visible = false
		return
	for p in pages: if p.visible: return p.close()
	if not me.needs.sleep.is_empty(): return me.needs.rise(false, "你撐著坐起來。")
	pad.release()
	if team:   # 一起玩不能暫停
		if await ui.ask("離開房間", quit_text(), ["留下來", "離開房間"]) == 1: to_menu()
		return
	pad.locked = true
	frozen = true   # 感染者也停下
	var i := await ui.ask("暫停", "", ["繼續", "回主選單"])
	frozen = false
	if i == 1: to_menu()

func quit_text() -> String: return "上次躺下以後的進度會消失。" if team == null else "你是房主：你一離開，這一局對大家都結束了。上次全隊睡著以後的進度會消失。" if team is Host else "房主還在的話，用同一支手機、同一組房號可以再進來，角色會回到上次全隊睡著時的樣子。"

func to_menu() -> void:
	busy = true
	if team:
		team.over = true
		if Net.now: Net.now.close()
	get_tree().change_scene_to_file(MENU)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and not busy: pause()   # 安卓的返回鍵

func _unhandled_key_input(e: InputEvent) -> void:
	if e.physical_keycode == KEY_ESCAPE and e.pressed and not e.echo and not busy: pause()   # 電腦的 Esc

func _exit_tree() -> void:
	for id: String in levels: if levels[id] != lv: levels[id].queue_free()
	if not clean: Mats.reset()

func shoot() -> void:
	for i in int(args.get("--frames", "40")): await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(args["--shot"])
	get_tree().quit()
