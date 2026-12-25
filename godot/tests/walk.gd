extends SceneTree
# 自動走完全程：312 醒來 → 3 樓西側逃生梯 → 2 樓主樓梯 → 1 樓 → 西側門 → 結尾畫面 → 回主選單。
# 用真的遊戲場景：推搖桿走路、按互動鈕開門與上下樓，跟人玩的一樣；只有「往哪走」是程式找路。
# 用法：godot --headless --fixed-fps 30 --path godot -s tests/walk.gd

const STEP := 0.1
var g: Node
var opened := 0

func _initialize() -> void: run()

func run() -> void:
	change_scene_to_file("res://game/game.tscn")
	await until(func(): return current_scene != null and current_scene.scene_file_path.ends_with("game.tscn") and not current_scene.busy, 600, "遊戲載入")
	g = current_scene
	ok("從 3 樓 312 醒來", g.lv.id == "hotel_3f" and g.me.at.distance_to(g.lv.spawn) < 0.3)
	await go(stair("hotel_2f"))
	await use("往下：2 樓")
	await until(func(): return not g.busy and g.lv.id == "hotel_2f", 300, "走到 2 樓")
	await go(stair("hotel_1f"))
	await use("往下：1 樓")
	await until(func(): return not g.busy and g.lv.id == "hotel_1f", 300, "走到 1 樓")
	await go(g.lv.exit_at)
	await until(func(): return g.ui.popup != null, 300, "走出西側門，出現結尾畫面")
	g.ui.picked.emit(0)
	await until(func(): return current_scene != null and current_scene.scene_file_path.ends_with("menu.tscn"), 300, "結尾畫面回到主選單")
	print("走完全程 全部通過（開了 %d 扇門）" % opened)
	quit()

func ok(name: String, cond: bool) -> void:
	print("通過 " if cond else "失敗 ", name)
	if not cond: quit(1)

func until(cond: Callable, frames: int, name: String) -> void:
	for i in frames:
		if cond.call(): return ok(name, true)
		await process_frame
	ok(name, false)
	await create_timer(99).timeout

func stair(to: String) -> Vector2:   # 目標箭頭指的那一座
	for s in g.lv.stairs: if s.to == to: return s.at
	return Vector2.INF

func path(lv: Level, from: Vector2, to: Vector2) -> Array[Vector2]:   # 沒上鎖的門當成開著找路
	var was := []
	for o in lv.doors:
		was.append(o.open)
		if not o.locked: o.open = true
	var a := Vector2i((from / STEP).round())
	var prev := {a: a}
	var q: Array[Vector2i] = [a]
	var end := a
	var i := 0
	while i < q.size():
		var c := q[i]
		i += 1
		if (Vector2(c) * STEP).distance_to(to) < 0.15:
			end = c
			break
		for v: Vector2i in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
			if prev.has(c + v) or not lv.roomy(Vector2(c + v) * STEP, 0.24): continue
			prev[c + v] = c
			q.append(c + v)
	for k in was.size(): lv.doors[k].open = was[k]
	var out: Array[Vector2] = []
	while end != a:
		out.push_front(Vector2(end) * STEP)
		end = prev[end]
	return out

func go(to: Vector2) -> void:
	var w := path(g.lv, g.me.at, to)
	if w.is_empty(): ok("%s 找得到路" % g.lv.d.name, false)
	var i := 0
	var stuck := 0
	while i < w.size() and not g.busy:
		while i < w.size() - 1 and g.me.at.distance_to(w[i]) < 0.18: i += 1
		if i == w.size() - 1 and g.me.at.distance_to(w[i]) < 0.12: break
		for a: Dictionary in g.acts:   # 路上有關著的門就開
			if a.k == "door" and not a.ref.open and not a.ref.locked and w.slice(i, i + 12).any(func(p): return p.distance_to(a.ref.at) < 0.3):
				g.do(a)
				opened += 1
				break
		var v: Vector2 = w[i] - g.me.at
		var s := Vector2(v.x - v.y, v.x + v.y).normalized() * Pad.R * 0.85   # 世界方向換回搖桿方向（Pad.to_world 的反函數）
		g.pad.l = {"id": 9, "o": Vector2.ZERO, "d": s}
		var was: Vector2 = g.me.at
		await process_frame
		if not is_instance_valid(g): return
		stuck = stuck + 1 if g.me.at.distance_to(was) < 0.002 else 0
		if stuck > 90:
			ok("%s 卡在 (%.2f, %.2f)" % [g.lv.d.name, g.me.at.x, g.me.at.y], false)
			await create_timer(99).timeout
	g.pad.l = {}

func use(label: String) -> void:
	for i in 10: await process_frame
	for a: Dictionary in g.acts: if a.label == label: return g.do(a)
	ok("站在樓梯口，互動清單有「%s」（實際：%s）" % [label, g.acts.map(func(a): return a.label)], false)
