class_name Sfx
# 音效。同一個名稱有好幾個檔案時隨機挑，不會連續兩次一樣（照 src/gear.js 的 play）。檔案由 tools/pack 從 assets/sfx/ 帶進來。
static var sets := {}
static var last := {}
static var pool: Array[AudioStreamPlayer] = []
static var loop: AudioStreamPlayer
static var played: Array[String] = []   # 最近播過的，測試用

static func ensure() -> void:
	if not sets.is_empty(): return
	var re := RegEx.create_from_string("^(.*?)(_\\d+)?\\.mp3$")
	for f in ResourceLoader.list_directory("res://pack/sfx"):
		var m := re.search(f)
		if m: sets.get_or_add(m.get_string(1), []).append(load("res://pack/sfx/" + f))
	for i in 12: pool.append(node())
	loop = node()

static func node() -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	(Engine.get_main_loop() as SceneTree).root.add_child.call_deferred(p)
	return p

static func play(k: String, vol := 1.0) -> void:
	ensure()
	played.append(k)
	if played.size() > 40: played.pop_front()
	if not sets.has(k): return
	var a: Array = sets[k]
	var i := randi() % a.size()
	if a.size() > 1 and i == last.get(k, -1): i = (i + 1) % a.size()
	last[k] = i
	for p in pool:
		if p.is_inside_tree() and not p.playing:
			p.stream = a[i]
			p.volume_linear = vol
			p.pitch_scale = randf_range(0.96, 1.04)
			p.play()
			return

static func ambient(k: String, vol: float) -> void:   # 一直循環的背景聲（室內的雨聲）
	ensure()
	if not loop.is_inside_tree() or not sets.has(k) or loop.playing: return
	loop.stream = sets[k][0]
	loop.stream.loop = true
	loop.volume_linear = vol
	loop.play()
