class_name Sfx
# 音效。同一個名稱有好幾個檔案時隨機挑，不會連續兩次一樣（照 src/gear.js 的 play）。檔案由 tools/pack 從 assets/sfx/ 帶進來。
# 對準動作：每個檔開頭的空白跳過去（lead）；手機把聲音放出來要一點時間（late），事先知道哪一刻會打中、會落地的就提早那麼多播。
static var sets := {}
static var last := {}
static var lead := {}                             # 音檔 → 開頭空了幾秒
static var late := -1.0                            # 聲音真的放出來要幾秒
static var pool: Array[AudioStreamPlayer] = []
static var far: Array[AudioStreamPlayer2D] = []   # 有左右聲道的（別人發出來的聲音）
static var ear := Vector2.ZERO                    # 主角的位置
static var loop: AudioStreamPlayer
static var groans: Array[AudioStreamWAV] = []
static var mute := false        # 睡覺快轉時不出聲
static var played: Array[String] = []   # 最近播過的，測試用

static func ensure() -> void:
	if not sets.is_empty(): return
	lead = load("res://pack/leads.res").get_meta("d")
	var re := RegEx.create_from_string("^(.*?)(_\\d+)?\\.mp3$")
	for f in ResourceLoader.list_directory("res://pack/sfx"):
		var m := re.search(f)
		if not m: continue
		var s: AudioStream = load("res://pack/sfx/" + f)
		s.set_meta("lead", lead.get(f, 0.0))
		sets.get_or_add(m.get_string(1), []).append(s)
	for i in 12: pool.append(node())
	for i in 12:
		var p := AudioStreamPlayer2D.new()   # 只用它分左右聲道：音量自己照距離算
		p.attenuation = 0.0001
		p.max_distance = 1e6
		(Engine.get_main_loop() as SceneTree).root.add_child.call_deferred(p)
		far.append(p)
	loop = node()

static func node() -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	(Engine.get_main_loop() as SceneTree).root.add_child.call_deferred(p)
	return p

static func pick(k: String) -> AudioStream:
	ensure()
	if mute: return null
	played.append(k)
	if played.size() > 40: played.pop_front()
	if not sets.has(k): return null
	var a: Array = sets[k]
	var i := randi() % a.size()
	if a.size() > 1 and i == last.get(k, -1): i = (i + 1) % a.size()
	last[k] = i
	return a[i]

static func lag() -> float:
	if late < 0.0: late = clampf(AudioServer.get_output_latency(), 0.0, 0.12)
	return late

static func free_one(list: Array) -> Node:   # 空的播放器；全都在播就搶播最久的那一個（連發的槍尾音很長，不搶的話後面的聲音會不見）
	var best: Node
	for p in list:
		if not p.is_inside_tree(): continue
		if not p.playing: return p
		if best == null or p.get_playback_position() > best.get_playback_position(): best = p
	return best

static func hush(p: Node, s: AudioStream, sec := 0.12) -> void:   # 動作做完或中斷了，聲音還沒播完：很快收掉。s 是當初播的那個檔，這個播放器已經拿去播別的就不管
	if s == null or not is_instance_valid(p) or not p.playing or p.stream != s: return
	unfade(p)
	var w := p.create_tween()
	p.set_meta("fade", w)
	w.tween_property(p, "volume_linear", 0.0, sec)
	w.tween_callback(func(): if p.stream == s: p.stop())

static func unfade(p: Node) -> void:   # 收到一半的播放器拿去播別的：不要再收
	if not p.has_meta("fade"): return
	(p.get_meta("fade") as Tween).kill()
	p.remove_meta("fade")

static func still() -> void: for p in far: hush(p, p.stream, 0.8)   # 別人發出來的聲音全部慢慢收掉：倒下的那一刻、結束畫面出來時

static func soon(delay: float, f: Callable) -> void: (Engine.get_main_loop() as SceneTree).create_timer(delay).timeout.connect(f)

static func play(k: String, vol := 1.0, delay := 0.0, rate := 0.0) -> AudioStreamPlayer:
	if delay > 0.0:
		soon(delay, func(): play(k, vol, 0.0, rate))
		return null
	var s := pick(k)
	var p: AudioStreamPlayer = free_one(pool) if s else null
	if p == null: return null
	unfade(p)
	p.stream = s
	p.volume_linear = vol
	p.pitch_scale = rate if rate > 0.0 else randf_range(0.96, 1.04)
	p.play(s.get_meta("lead"))
	return p

static func fit(k: String, vol: float, sec: float) -> AudioStreamPlayer:   # 讓聲音跟動作一起做完：快一點、慢一點都行，差太多就不硬拉
	ensure()
	if not sets.has(k): return null
	var s: AudioStream = sets[k][0]
	return play(k, vol, 0.0, clampf((s.get_length() - s.get_meta("lead") - 0.1) / sec, 0.8, 1.35))

# 世界裡某個位置的聲音：離越遠越小聲，超過 r 格聽不到；左右聲道照畫面上的方向（照 gear.js 的 play）
static func at(k: String, vol: float, p: Vector2, r := 18.0, rate := 0.0, delay := 0.0) -> void:
	if delay > 0.0: return soon(delay, at.bind(k, vol, p, r, rate))
	var s := pick(k)
	if s: send(s, vol * pow(maxf(0.0, 1.0 - p.distance_to(ear) / r), 1.3), p, rate if rate > 0.0 else randf_range(0.96, 1.04))

static func send(s: AudioStream, vol: float, p: Vector2, rate: float) -> void:
	if vol < 0.01: return
	var n: AudioStreamPlayer2D = free_one(far)
	if n == null: return
	var v := n.get_viewport_rect().size
	n.position = Vector2(v.x * (0.5 + 0.5 * clampf(((p.x - ear.x) - (p.y - ear.y)) * 0.07, -1.0, 1.0)), v.y / 2)
	unfade(n)
	n.stream = s
	n.volume_linear = vol
	n.pitch_scale = rate
	n.play(s.get_meta("lead", 0.0))

# 感染者低吼：沒有素材，用算的（60～105 Hz 的鋸齒波、只留 420 Hz 附近，1.3 秒；照 gear.js 的 groan）
static func groan(vol: float, p: Vector2) -> void:
	if mute: return
	played.append("groan")
	warm()
	send(groans.pick_random(), vol * maxf(0.0, 1.0 - p.distance_to(ear) / 16.0), p, randf_range(0.95, 1.12))

static func warm() -> void: if groans.is_empty(): for i in 3: groans.append(make_groan(60.0 + i * 20.0))   # 要算一下子，載入時先做好

static func make_groan(hz: float) -> AudioStreamWAV:
	var n := 11025 * 13 / 10
	var b := PackedByteArray()
	b.resize(n * 2)
	var ph := 0.0
	var w := TAU * 420.0 / 11025.0   # 只留 420 Hz 附近（band-pass，Q 2.5）
	var al := sin(w) / 5.0
	var x1 := 0.0; var x2 := 0.0; var y1 := 0.0; var y2 := 0.0
	for i in n:
		var t := i / 11025.0
		ph = fmod(ph + hz * (1.0 - 0.32 * minf(1.0, t / 1.2)) / 11025.0, 1.0)
		var x := ph * 2.0 - 1.0
		var y := (al * (x - x2) + 2.0 * cos(w) * y1 - (1.0 - al) * y2) / (1.0 + al)
		x2 = x1; x1 = x; y2 = y1; y1 = y
		b.encode_s16(i * 2, clampi(int(y * 0.32 * minf(t / 0.25, (1.3 - t) / 1.05) * 32767.0), -32768, 32767))
	var s := AudioStreamWAV.new()
	s.format = AudioStreamWAV.FORMAT_16_BITS
	s.mix_rate = 11025
	s.data = b
	return s

static func ambient(k: String, vol: float) -> void:   # 一直循環的背景聲（室內的雨聲）
	ensure()
	if not loop.is_inside_tree() or not sets.has(k) or loop.playing: return
	loop.stream = sets[k][0]
	loop.stream.loop = true
	loop.volume_linear = vol
	loop.play()
