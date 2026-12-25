extends SceneTree
# 看得到嗎：每個搜索點的亮光、丟在腳邊的東西，站在旁邊時真的有畫出來（數畫面上變了幾個像素）。要開畫面。
# 擋的是「程式說看得到，畫面上卻被半透明的前牆蓋掉」：曾經 42 個搜索點有 17 個的亮光完全看不到。
# 用法：xvfb-run godot --rendering-driver opengl3 --fixed-fps 30 --path godot -s tests/seen.gd -- 樓層
const MIN := 40   # 沒被擋住約 130，被旁邊家具擋到一角約 57，看不到是 0～6
var g: Node
var fails := 0

func _initialize() -> void: run()

func grab() -> PackedByteArray:
	await process_frame
	await RenderingServer.frame_post_draw
	var im := (g.view.vp as SubViewport).get_texture().get_image()
	im.convert(Image.FORMAT_RGB8)
	return im.get_data()

func changed(a: PackedByteArray, b: PackedByteArray) -> int:
	var n := 0
	for i in range(0, a.size(), 3): if absi(a[i] - b[i]) + absi(a[i + 1] - b[i + 1]) + absi(a[i + 2] - b[i + 2]) > 40: n += 1
	return n

func beside(p: Vector2) -> Vector2:   # 站得下、看得到它、離它大約 1 格的地方
	var best := Vector2.INF
	for x in range(-14, 15): for y in range(-14, 15):
		var q := p + Vector2(x, y) * 0.1
		if absf(q.distance_to(p) - 1.1) < absf(best.distance_to(p) - 1.1) and g.lv.roomy(q, 0.24) and Fog.can_see(g.lv, q, q.direction_to(p), p): best = q
	return best

func run() -> void:
	var fl := OS.get_cmdline_user_args()[0]
	Save.path = "user://seen-save.json"
	Save.remove()
	change_scene_to_file("res://game/game.tscn")
	while current_scene == null or not current_scene.scene_file_path.ends_with("game.tscn") or current_scene.busy: await process_frame
	g = current_scene
	g.busy = true   # 停下來，只動要量的東西
	g.use_floor(fl, g.levels[fl].spots[0].from)
	for o in g.lv.doors: g.lv.set_door(o, true)
	for i in 20: g.lv.tick(0.1)
	var bad := PackedStringArray()
	var items := PackedStringArray()
	for s in g.lv.spots:
		var p := beside(s.see)
		if p == Vector2.INF:
			bad.append(s.name + "（旁邊沒有站得到又看得到的地方）")
			continue
		g.me.at = p
		g.me.dir = p.direction_to(s.see)
		g.view.snap(p)
		g.me.show_body(0.0)
		for i in 3:
			g.lv.fog.tick(p, g.me.dir, 1.0)
			g.view.tick(0.0, g.me, g.lv)
			await process_frame
		for q in g.lv.spots: q.glint.visible = false
		var a := await grab()
		s.glint.seen = true
		s.glint.t = 0.2
		s.glint.tick(0.03)
		var n := changed(a, await grab())
		s.glint.visible = false
		if n < MIN: bad.append("%s（%d 個像素）" % [s.name, n])
		g.me.visible = false   # 丟在腳邊：人先藏起來才不會擋到
		a = await grab()
		var d := Drop.new("bandage", p)
		g.view.vp.add_child(d)
		d.tick(0.0, true)
		n = changed(a, await grab())
		d.free()
		g.me.visible = true
		if n < 12: items.append("%s（%d 個像素）" % [s.name, n])
	ok("%s：%d 個搜索點的亮光都看得到" % [g.lv.d.name, g.lv.spots.size()], bad)
	ok("%s：丟在搜索點旁邊的東西都看得到" % g.lv.d.name, items)
	print("看得到 全部通過" if fails == 0 else "看得到 有失敗")
	quit(mini(fails, 1))

func ok(name: String, bad: PackedStringArray) -> void:
	print("通過 " if bad.is_empty() else "失敗 ", name, "" if bad.is_empty() else "：" + "、".join(bad))
	if not bad.is_empty(): fails += 1
