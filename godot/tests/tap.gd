extends SceneTree
# 用模擬的手指從開機場景一路點過去：更新提示按「更新」→ 封面 → 主頁 → 建立倖存者 → 左手推搖桿走路、右手同時按手電與上方列 → 背包、撿東西 → 右手瞄準開槍、裝填、切換、用藥 → 設定 → 回到選單。
# 擋的是「看得到、點不到」（鋪滿畫面的介面節點把觸控吃掉）與「第二根手指按不到」。
# 加 --life：另一半，卡彈的檢查與排除、改裝、保養、喝水、休息（分成兩個一起跑，比較快）。
# 用法：xvfb-run godot --rendering-driver opengl3 --path godot -s tests/tap.gd -- --site=假網站資料夾 --update-base=http://127.0.0.1:埠/
# 內容包在這裡現做（只換掉 build_info.json），用臨時鑰匙。

const Store := preload("res://boot/pack_store.gd")
const GAME := "res://game/game.tscn"
const MENU := "res://game/menu.tscn"

func _initialize() -> void: run()

func run() -> void:
	var site := ""
	if "--life" in OS.get_cmdline_user_args():
		await life()
		return
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--site="): site = a.substr(7)
	var crypto := Crypto.new()
	var key := crypto.generate_rsa(2048)
	Store.pem = key.save_to_string(true)
	Store.dir = site + "/手機"
	var info := FileAccess.open(site + "/info.json", FileAccess.WRITE)
	info.store_string('{"code":999999999,"name":"點按測試"}')
	info.close()
	var p := PCKPacker.new()
	p.pck_start(site + "/pack-999999999.pck")
	p.add_file("res://build_info.json", site + "/info.json")
	p.flush()
	var bytes := FileAccess.get_file_as_bytes(site + "/pack-999999999.pck")
	var m := JSON.stringify({"app": Store.APP, "code": 999999999, "name": "點按測試", "shell": Store.SHELL, "size": bytes.size(), "sha256": FileAccess.get_sha256(site + "/pack-999999999.pck")})
	var f := FileAccess.open(site + "/update.json", FileAccess.WRITE)
	f.store_string(JSON.stringify({"m": m, "s": Marshalls.raw_to_base64(crypto.sign(HashingContext.HASH_SHA256, m.sha256_buffer(), key))}))
	f.close()
	change_scene_to_file("res://boot/boot.tscn")
	await tap("更新")
	await expect("更新提示按得到「更新」，更新完進選單", func(): return at(MENU) and find_text(root, "點按測試・999999999"))
	Build.path = "user://build_tap.json"
	await tap("進入遊戲")
	await card("倖存者")
	await make_one()
	await expect("按「開始」進遊戲，三層樓載得完", func(): return at(GAME) and not current_scene.busy)
	ok("建好的角色有帶進來：力量 2、智力 1，礦泉水在背包", current_scene.me.stats.pt("str") == 2 and current_scene.me.stats.pt("int") == 1 and current_scene.loot.bag.count("water") == 1)
	await expect("馬上點進遊戲也算開機成功（記號有清掉）", func(): return not FileAccess.file_exists(Store.dir + "/pending"))
	var g: Node = current_scene
	var from: Vector2 = g.me.at
	var size: Vector2 = root.get_visible_rect().size
	var stick := size * Vector2(0.2, 0.6)
	touch(0, stick, true)
	drag(0, stick + Vector2(0, -60))
	for i in 8: await process_frame
	var pos: Vector2 = pad_button("light")
	touch(1, pos, true)
	await process_frame
	touch(1, pos, false)
	for i in 8: await process_frame
	ok("左手推搖桿，麥琪會走", g.me.at.distance_to(from) > 0.02)
	ok("左手推著搖桿時，右手按得到手電", not g.me.light)
	for on: bool in [true, false]:
		pos = g.ui.stat.get_global_rect().get_center()
		touch(1, pos, true)
		for i in 3: await process_frame
		touch(1, pos, false)
		for i in 3: await process_frame
		ok("左手推著搖桿時，右手按得到上方列的「狀態」（%s）" % ("展開" if on else "收起來"), g.ui.drop.visible == on and not g.pad.l.is_empty())
	touch(0, stick, false)
	g.loot.bag.items.clear()
	await bag_and_pick(g)
	await guns_and_wounds(g)
	await settings(g)
	await expect("設定頁點得回主選單，直接到主頁", func(): return at(MENU) and current_scene.home.visible)
	await card("倖存者")
	await expect("上次配的角色還在", func(): return current_scene.create.visible and current_scene.create.b.st.str == 2)
	await tap("開始")
	await expect("可以再進一次遊戲", func(): return at(GAME) and not current_scene.busy)
	print("點按 全部通過")
	quit()

func settings(g: Node) -> void:
	await tap("設定")
	await expect("上方列點得開設定頁", func(): return g.set_ui.visible and not g.pad.visible)
	var rows: Array = g.set_ui.grid.get_children()
	await tap_at(rows[0], "開")
	ok("音效關得掉", AudioServer.is_bus_mute(0) and not Opts.on("sound"))
	ok("音效關掉時，音量的「−」「＋」不能按", ["−", "＋"].all(func(x): return find_btn(g.set_ui.grid.get_child(2), x).disabled))
	await tap_at(g.set_ui.grid.get_child(0), "關")
	ok("音效開得回來", not AudioServer.is_bus_mute(0))
	var loud := AudioServer.get_bus_volume_db(0)
	for i in 5: await tap_at(g.set_ui.grid.get_child(2), "−")
	Opts.d = {}   # 重開遊戲：從手機裡的檔案讀回來
	Opts.apply()
	var half := AudioServer.get_bus_volume_db(0)
	ok("音量按「−」變小聲、寫著幾 %%，重開還記得（%d%%、小 %.0f 分貝）" % [Opts.all().vol, loud - half], Opts.all().vol == 50 and find_text(g.set_ui.grid.get_child(2), "50%") and absf(loud - half - 10.0) < 0.5)
	for i in 5: await tap_at(g.set_ui.grid.get_child(2), "−")
	ok("音量最小 10%：不會調到沒聲音", Opts.all().vol == 10 and find_btn(g.set_ui.grid.get_child(2), "−").disabled)
	var file := FileAccess.get_file_as_string(Opts.PATH)
	var read := []
	for v: Variant in [-5, 53, 9999, "x"]:   # 檔案裡的數字怪怪的
		var j: Dictionary = JSON.parse_string(file)
		j.vol = v
		FileAccess.open(Opts.PATH, FileAccess.WRITE).store_string(JSON.stringify(j))
		Opts.d = {}
		read.append(Opts.all().vol)
	ok("設定檔裡的音量怪怪的：拉回 10～100%%、整數的 10%%（%s）" % [read], read == [10, 50, 100, 100])
	Opts.put("vol", 10)
	for i in 10: await tap_at(g.set_ui.grid.get_child(2), "＋")
	ok("音量按「＋」調得回 100%，不會再往上", Opts.all().vol == 100 and is_equal_approx(AudioServer.get_bus_volume_db(0), loud) and find_btn(g.set_ui.grid.get_child(2), "＋").disabled)
	var was: Vector2i = g.view.vp.size
	await tap_at(g.set_ui.grid.get_child(1), "高")
	ok("畫質調低：3D 畫面的像素變少（%s → %s）" % [was, g.view.vp.size], g.view.vp.size.y < was.y)
	await tap_at(g.set_ui.grid.get_child(1), "低")
	ok("畫質調回來", g.view.vp.size == was)
	var far: float = g.view.cam.size
	await tap_at(g.set_ui.grid.get_child(4), "遠")
	Opts.d = {}   # 重開遊戲：從手機裡的檔案讀回來
	ok("鏡頭拉近：看到的範圍變小，重開還記得", g.view.cam.size < far and Opts.on("near"))
	await tap_at(g.set_ui.grid.get_child(4), "近")
	ok("鏡頭拉遠：跟原來一樣", g.view.cam.size == far and not Opts.on("near"))
	var sizes := []
	for t: String in ["最細", "清楚", "像素"]:
		await tap_at(g.set_ui.grid.get_child(3), t)
		for i in 2: await process_frame
		sizes.append(g.view.lens.size())
	ok("角色換三種畫法：清楚、像素、最細，按得動、不會壞（%s）" % [sizes], sizes == [1, 0, 1])
	var l: Lens = g.view.lens[0]
	var corner: Vector2 = l.get_global_transform() * l.box.position * root.content_scale_factor / g.view.pix
	ok("角色的小畫面對齊場景的像素格，走動不會抖", corner.distance_to(corner.round()) < 0.01)
	await tap("製作與授權")
	await expect("看得到授權", func(): return find_text(g.set_ui, "Source Serif 4"))
	await tap("回設定")
	await tap("回到選單")
	await expect("會先問要不要離開", func(): return g.ui.popup != null and find_text(g.ui.popup, "進度會消失"))
	await tap("離開這一局")

func card(t: String) -> void:   # 主頁的角色卡
	await expect("主頁看得到「%s」" % t, func(): return at(MENU) and current_scene.home.is_visible_in_tree())
	for i in 3: await process_frame
	press((current_scene.home.find_child(t, true, false) as Control).get_global_rect().get_center())

func bag_and_pick(g: Node) -> void:
	var l: Loot = g.loot
	l.bag.add("water", 2)
	await process_frame
	press(pad_button("bag"))
	await expect("按得到「背包」", func(): return g.bag_ui.visible)
	for i in 3: await process_frame
	var doll: Doll = g.bag_ui.doll
	var yaw := doll.yaw
	var mid := doll.get_global_rect().get_center()
	touch(0, mid, true)
	var e := InputEventScreenDrag.new()   # 真的手指會帶「移動了多少」
	e.position = root.get_final_transform() * (mid + Vector2(40, 0))
	e.relative = root.get_final_transform().basis_xform(Vector2(40, 0))
	Input.parse_input_event(e)
	for i in 2: await process_frame
	touch(0, mid + Vector2(40, 0), false)
	ok("背包頁看得到自己，手指左右拖會轉", doll.is_visible_in_tree() and doll.vp.size.y > 100 and doll.yaw != yaw)
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap("丟在地上")
	ok("背包裡點得到東西，「丟在地上」有用", l.bag.items.is_empty() and g.lv.ground.size() == 1)
	await tap("關閉")
	await expect("背包關得掉", func(): return not g.bag_ui.visible)
	ok("背包關掉後，背包的人物不再畫", doll.vp.render_target_update_mode == SubViewport.UPDATE_DISABLED)
	for i in 3: await process_frame
	ok("互動提示變成撿起地上的東西", not g.acts.is_empty() and g.acts.any(func(a): return a.k == "pick"))
	g.do(g.acts.filter(func(a): return a.k == "pick")[0])
	for i in 4: await process_frame
	var p: PickUi = g.pick_ui
	press(p.list.global_position + Vector2(60, 20))
	await expect("清單點一下就撿起來", func(): return l.bag.count("water") == 2 and g.lv.ground.is_empty())
	for i in 3: await process_frame
	var from: Vector2 = p.grid.global_position + Vector2(25, 25)
	var to: Vector2 = p.bin.get_global_rect().get_center()
	touch(0, from, true)
	for i in 6:
		drag(0, from.lerp(to, i / 5.0))
		await process_frame
	touch(0, to, false)
	await expect("從背包拖到右邊就丟掉", func(): return l.bag.items.is_empty() and g.lv.ground.size() == 1)
	await tap("關閉")
	await expect("撿東西頁關得掉", func(): return not p.visible)
	for i in 3: await process_frame

func guns_and_wounds(g: Node) -> void:
	var l: Loot = g.loot
	var a: Arms = g.me.arms
	l.bag.add("pistol", 1)
	l.bag.set_gun("pistol", 2, [100, 100, "", false, {}])
	press(pad_button("bag"))
	for i in 4: await process_frame
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap_at(g.bag_ui.side, "裝備")
	await tap("關閉")
	await expect("背包裡按「裝備」，手槍拿到手上", func(): return a.w() == Items.wpn.pistol and l.bag.hand == "gun" and a.swap <= 0.0 and not g.pad.locked)
	var size: Vector2 = root.get_visible_rect().size
	var left := size * Vector2(0.2, 0.6)
	var right := size * Vector2(0.62, 0.45)
	touch(0, left, true)
	drag(0, left + Vector2(0, -50))
	touch(1, right, true)
	drag(1, right + Vector2(50, 10))
	for i in 10: await process_frame
	ok("左手走路、右手拖開：一邊走一邊瞄準", a.on and g.me.speed > 0.0)
	touch(0, left, false)
	for i in 10: await process_frame
	touch(1, right + Vector2(50, 10), false)
	await expect("右手放開就開槍", func(): return a.mag() == 1)
	for i in 30: await process_frame
	touch(1, right, true)
	drag(1, right + Vector2(12, 0))
	for i in 5: await process_frame
	touch(1, right + Vector2(12, 0), false)
	for i in 10: await process_frame
	ok("拖不夠遠就放開：取消，不會開槍", a.mag() == 1 and not a.on)
	l.bag.add("ammo9", 20)
	for i in 3: await process_frame
	press(pad_button("rel"))
	await expect("「裝填」：子彈補滿", func(): return a.mag() == 15 and l.bag.count("ammo9") == 6)
	press(pad_button("swap"))
	await expect("「切換」：換成拳頭", func(): return l.bag.hand == "melee" and a.swap <= 0.0)
	touch(1, right, true)
	drag(1, right + Vector2(50, 0))
	for i in 5: await process_frame
	touch(1, right + Vector2(50, 0), false)
	await expect("近戰也是右手放開就揮", func(): return a.punch_t > 0.0)
	l.bag.items.clear()
	l.bag.add("bandage", 1)
	g.me.vit.start_bleed()
	press(pad_button("bag"))
	for i in 4: await process_frame
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap(Chore.MED.bandage.label)
	await expect("背包裡按繃帶，止住了血", func(): return not g.me.vit.bleeding and l.bag.count("bandage") == 0)
	var f: Foe = g.lv.foes[0]
	f.at = g.me.at + Vector2(0.9, 0)
	f.stag = 99.0
	g.me.dir = Vector2.RIGHT
	await expect("第一次看到感染者，右上角跳出說明卡", func(): return g.met and g.ui.met != null)
	for i in 3: await process_frame
	press(g.ui.met.get_global_rect().get_center())
	await expect("說明卡點得開，看得到招式", func(): return g.ui.popup != null and find_text(g.ui.popup, "撲抱"))
	await tap("關閉")
	await expect("招式說明關得掉", func(): return g.ui.popup == null)
	f.at = Vector2(1, 1)

func life() -> void:
	change_scene_to_file(GAME)
	await expect("直接進遊戲", func(): return at(GAME) and not current_scene.busy)
	await gun_care(current_scene)
	await rest_and_drink(current_scene)
	await grow_up(current_scene)
	print("點按 全部通過")
	quit()

func make_one() -> void:   # 建立倖存者：三個分頁、加減、返回，全部用手指點
	await expect("點倖存者卡片，先到建立倖存者", func(): return current_scene.create.visible)
	var c: CreateUi = current_scene.create
	await tap("屬性")
	for i in 3: await tap_at(c.body.get_child(1), "＋")
	await tap_at(c.body.get_child(1), "−")
	await tap_at(c.body.get_child(9), "＋")
	ok("屬性頁：力量按 3 下「＋」、1 下「−」＝2，智力 1，剩 5 點", c.b.st.str == 2 and c.b.st.int == 1 and Build.left(c.b) == 5 and words(c.foot).begins_with("屬性點　剩5／8"))
	await tap("物品")
	await tap_at(c.body.get_child(1).get_child(0), "＋")
	ok("物品頁：第一樣（礦泉水）按得到「＋」", c.b.items == {"water": 1})
	await tap("返回")
	await expect("「返回」回到主頁", func(): return not c.visible)
	await card("倖存者")
	await expect("再進來，配好的還在", func(): return c.visible and c.b.st.str == 2 and c.b.items == {"water": 1})
	await tap("開始")

func words(n: Node) -> String:   # 這一塊裡的字接起來
	return "".join(n.get_children().map(func(c): return c.text if c is Label else words(c)))

func grow_up(g: Node) -> void:   # 上方列「角色」：有點數時變成「角色 ＋1」，點開、加點、關掉
	g.me.stats.xp = 99.0
	g.me.stats.earn("search")
	await tap("角色 ＋1")
	await expect("上方列的「角色」點得開", func(): return g.char_ui.visible and not g.pad.visible)
	await tap_at(g.char_ui.rows.get_child(4), "＋")
	ok("角色頁按得到「＋」：體質 0 → 1，生命上限 210", g.me.stats.pt("con") == 1 and g.me.vit.hp_max == 210 and g.me.stats.points() == 0)
	await tap("關閉")
	await expect("角色頁關得掉，回到遊戲", func(): return not g.char_ui.visible and g.ui.role.text == "角色")

func tap_at(row: Node, t: String) -> void:   # 這一列裡的按鈕
	for i in 3: await process_frame
	press(find_btn(row, t).get_global_rect().get_center())
	for i in 2: await process_frame

func hurry(g: Node, id: String, sec: float) -> void:   # 要幾秒在 life.gd 測過了：這裡確認開始做了就快轉到最後
	await expect("開始做，背包自己關上，要 %d 秒" % sec, func(): return not g.bag_ui.visible and g.me.vit.doing.get("id", "") == id and is_equal_approx(g.me.vit.doing.dur, sec))
	g.me.vit.doing.t = 0.1

func gun_care(g: Node) -> void:   # 卡彈的「檢查」「排除」、保養、改裝，全部用手指點
	var bag: Bag = g.loot.bag
	bag.items.clear()
	for id: String in ["pistol", "gunkit", "laser"]: bag.add(id)
	bag.set_gun("pistol", 5, [60, 90, "feed", false, {}])
	g.loot.equip("pistol")
	for f: Foe in g.lv.foes: f.at = Vector2(1, 1)
	bag.jam.pistol = {"k": "eject", "known": false}
	await expect("手槍拿好", func(): return g.me.arms.swap <= 0.0)
	for t: String in ["檢查", "排除"]:
		await expect("卡彈時右邊的鈕變成「%s」" % t, func(): return g.b_rel.text == t and not g.b_rel.dim and g.me.arms.fix.is_empty())
		press(pad_button("rel"))
	await expect("按完兩次，卡彈排除了", func(): return bag.jam.is_empty() and g.b_rel.text == "裝填")
	press(pad_button("bag"))
	for i in 4: await process_frame
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap("改裝")
	await tap("選零件")
	await tap("裝上雷射瞄準器（6 秒）")
	await hurry(g, "mod", 6.0)
	await expect("背包裡點得到「改裝」，雷射裝上去了", func(): return bag.mods.get("pistol", {}).get("side", "") == "laser")
	await tap("裝備")
	await expect("上方列點得開裝備頁，看得到裝著的雷射", func(): return g.equip_ui.visible and find_text(g.equip_ui.right, "雷射瞄準器"))
	press(g.equip_ui.left.get_child(1).get_global_rect().position + Vector2(20, 20))
	await expect("點「近戰」那一格，換成拿近戰", func(): return bag.hand == "melee")
	for i in 3: await process_frame
	press(g.equip_ui.left.get_child(0).get_global_rect().position + Vector2(20, 20))
	await expect("點「槍」那一格，換回來", func(): return bag.hand == "gun")
	await tap("改裝")
	await expect("裝備頁按「改裝」，到背包的改裝欄位", func(): return g.bag_ui.visible and not g.equip_ui.visible and find_text(g.bag_ui.side, "改裝：貝瑞塔 92F"))
	await tap("關閉")
	await expect("手槍又拿好了", func(): return g.me.arms.swap <= 0.0 and not g.pad.locked)
	press(pad_button("bag"))
	for i in 4: await process_frame
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap("保養")
	await hurry(g, "service", 8.0)
	await expect("背包裡點得到「保養」，狀態回到最大", func(): return bag.cond.pistol[0] == bag.cond.pistol[1] and bag.count("gunkit") == 0)

func rest_and_drink(g: Node) -> void:   # 上方列「狀態」→ 下拉 → 休息 → 睡著 → 起來；背包喝水
	var bag: Bag = g.loot.bag
	bag.items.clear()
	bag.add("water")
	press(pad_button("bag"))
	for i in 4: await process_frame
	press(g.bag_ui.grid.global_position + Vector2(30, 30))
	await tap("喝")
	await hurry(g, "water", 3.0)
	await expect("背包裡按「喝」，口渴補回來，留下空瓶", func(): return bag.count("bottle") == 1 and g.me.needs.thirst > 95.0)
	await tap("狀態")
	await expect("「狀態」點得開下拉", func(): return g.ui.drop.visible and find_text(g.ui.drop, "狀況"))
	await tap("休息")
	await tap("小睡片刻：4 小時，疲勞 −21%")
	await expect("躺下，眼睛闔上，睡著", func(): return g.night)
	var was: float = g.battle.now
	await expect("睡著時時間快轉", func(): return g.battle.now - was > 1200.0)
	await tap("起來")
	await expect("按得到「起來」，畫面回來", func(): return not g.night and g.me.needs.sleep.is_empty() and g.view.vp.render_target_update_mode == SubViewport.UPDATE_ALWAYS)
	await expect("眼睛完全睜開", func(): return g.view.shut == 0.0 and not g.pad.locked)

func press(pos: Vector2) -> void:
	touch(0, pos, true)
	touch(0, pos, false)

func ok(name: String, cond: bool) -> void:
	print("通過 " if cond else "失敗 ", name)
	if not cond: quit(1)

func pad_button(id: String) -> Vector2:
	for b: Dictionary in current_scene.pad.buttons: if b.id == id: return current_scene.pad.center(b)
	return Vector2.ZERO

func touch(i: int, pos: Vector2, down: bool) -> void:   # pos：介面座標
	var e := InputEventScreenTouch.new()
	e.index = i
	e.position = root.get_final_transform() * pos
	e.pressed = down
	Input.parse_input_event(e)

func drag(i: int, pos: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = i
	e.position = root.get_final_transform() * pos
	Input.parse_input_event(e)

func at(path: String) -> bool: return current_scene != null and current_scene.scene_file_path == path

func find_text(n: Node, t: String) -> bool:
	if n is Label and t in n.text: return true
	for c in n.get_children():
		if find_text(c, t): return true
	return false

func find_btn(n: Node, t: String) -> Button:
	if n is Button and n.text == t and n.is_visible_in_tree(): return n
	for c in n.get_children():
		var b := find_btn(c, t)
		if b: return b
	return null

func tap(t: String) -> void:
	var b: Button
	for i in 600:
		b = find_btn(root, t)
		if b: break
		await process_frame
	if b == null:
		print("失敗 找不到按鈕「", t, "」")
		quit(1)
		return
	for i in 3: await process_frame   # 等版面排好
	var pos := b.get_global_rect().get_center()
	touch(0, pos, true)
	await process_frame
	touch(0, pos, false)
	await process_frame

func expect(name: String, cond: Callable) -> void:
	for i in 1200:
		if cond.call():
			print("通過 ", name)
			return
		await process_frame
	print("失敗 ", name)
	quit(1)
	await create_timer(5).timeout
