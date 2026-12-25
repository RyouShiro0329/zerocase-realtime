class_name Net
extends Node
# 連線：開房、加入、送收訊息。掛在整個 App 上，換場景也不會斷。遊戲規則在 crew.gd、host.gd、guest.gd，這裡只管「送得到」。
# 形狀：每位隊友只跟房主連。一開始都走 Firebase 轉送，背後同時試 WebRTC 直連，通了就換過去；直連斷了立刻改回轉送。
# 保證送達：每一包都帶「還沒被確認的訊息」和「我收到第幾則」，兩條路共用同一套編號，換路不會漏、也不會重複。
# 資料庫只碰 gdrooms/<房號>：peers/<房主>＝名片（每 5 秒更新）、box/<收件人>/<寄件人>＝信箱，一格只留最新的一包。
signal opened                          # 房間開好了、或加入成功
signal failed(text: String)            # 開不成、進不去
signal changed                         # 名單或連線狀態變了
signal got(from: String, m: Array)     # 保證送達的訊息，照順序
signal glimpse(from: String, v: Variant)   # 狀態：只看最新的，舊的不補
signal launched                        # 房主按了「開始」
signal ended(text: String)             # 房主離開了，或房主不讓你留下
const URL := "https://zerocase-default-rtdb.asia-southeast1.firebasedatabase.app"
const ICE := {"iceServers": [{"urls": ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]}]}
const MAX := 4
const ALIVE := 15.0                    # 名片幾秒沒更新算離線
const WAIT := 15.0                     # 開房、加入最多等幾秒
const DIAL := 12.0                     # 直連試幾秒
const LEFT := "user://net.json"        # 上次的房間：App 被強制關掉時，下次打開再清
static var now: Net                    # 現在的房間；沒有連線時是 null
static var url := URL                  # 測試換成本機的模擬器
static var tail := ""                  # 模擬器要加的 &ns=…
static var try_direct := true

var me := ""
var my_name := ""
var code := ""
var hosting := false
var ready_ := false
var started := false                   # 房主按過「開始」
var listening := false                 # 遊戲場景準備好收訊息了嗎；還沒的話先留著（later）
var later: Array = []
var host_id := ""
var roster: Array = []                 # [{id, name, host, seat}]，房主排第一，房主說了算；seat 決定衣服顏色，別人來來去去也不會變
var links := {}                        # 對方 → Link。隊友只有一條：房主
var faces := {}                        # 代號 → 頭像檔（avatar.gd），沒選過的人就沒有
var db: Wire
var feed: Wire.Feed
var closing := false
var hush := false                      # 要清資料庫了：不再送東西，免得清完又寫進去
var gone := {}                         # 說過再見的人：他重送的「再見」不用理
var t_open := 0.0
var t_card := 0.0
var last := 0                          # 上一張畫面是什麼時候（毫秒）
var rng := RandomNumberGenerator.new()

class Link extends RefCounted:         # 和一個人的連線
	var id := ""
	var name := ""
	var dev := ""                      # 他的裝置編號（save.gd）
	var bad := false                   # 請他離開的：只送一句話就收掉
	var out: Array = []                # 還沒被對方確認的 [編號, 訊息]
	var seq := 0
	var had := 0                       # 我收到第幾則
	var n := 0                         # 第幾包
	var seen := 0                      # 收到的最新一包
	var state: Variant = null          # 等著送的狀態
	var due := false                   # 有新訊息、或收到東西還沒回確認
	var sent := 0
	var heard := 0                     # 最近一次收到東西（毫秒）
	var heard_direct := -99999
	var echo := [0, 0]                 # 對方上一包的時間、我什麼時候收到
	var ping := -1.0                   # 來回幾毫秒
	var wire: Wire
	var rtc: WebRTCPeerConnection
	var ch: WebRTCDataChannel
	var gen := 0                       # 第幾次連：舊的那次晚到的訊息不理
	var dialed := 0
	var redial := 0
	var tries := 0
	func open() -> bool: return ch != null and ch.get_ready_state() == WebRTCDataChannel.STATE_OPEN
	func direct() -> bool: return open() and Time.get_ticks_msec() - heard_direct < 2500
	func silence() -> float: return (Time.get_ticks_msec() - heard) / 1000.0   # 幾秒沒聽到對方

# ---------------- 開房、加入、離開 ----------------
static func make(name_: String) -> Net:
	var n := Net.new()
	n.my_name = name_
	return n

func _init() -> void:
	process_mode = PROCESS_MODE_ALWAYS
	rng.randomize()
	for i in 12: me += "abcdefghijklmnopqrstuvwxyz0123456789"[rng.randi() % 36]
	db = Wire.new(url)
	last = Time.get_ticks_msec()

static func path(s: String, silent := false) -> String: return "/gdrooms/%s.json?%s%s" % [s, "print=silent" if silent else "", tail]
static func build() -> int:   # 內容包的版本代碼：兩邊要一樣才能一起玩。雲端開發中是 0，不比
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json")) if FileAccess.file_exists("res://build_info.json") else null
	return int(d.code) if d is Dictionary else 0

func host() -> void:
	hosting = true
	host_id = me
	roster = [{"id": me, "name": my_name, "host": true, "seat": 0}]
	pick_code()

func pick_code() -> void:   # 隨機挑一個沒有人在用的房號
	code = str(rng.randi_range(1000, 9999))
	db.ask(HTTPClient.METHOD_GET, path(code), "", func(c: int, body: String, when: float) -> void:
		if closing or ready_: return
		if c != 200: return fail("連不上網路，沒辦法開房間。")
		var o: Variant = JSON.parse_string(body)
		if o is Dictionary:
			if not live_host(o.get("peers"), when).is_empty(): return pick_code()
			wipe(code, o)   # 別人沒收乾淨的
		card(func(k: int, _b: String, _w: float) -> void:
			if closing or ready_: return
			if k != 200 and k != 204: return fail("開不了房間（%d）。" % k)
			listen()
			opened.emit()))

func card(done := Callable()) -> void:   # 名片：讓人用房號找得到
	t_card = 0.0
	db.ask(HTTPClient.METHOD_PUT, path("%s/peers/%s" % [code, me], true), JSON.stringify({"t": {".sv": "timestamp"}, "p": JSON.stringify({"h": 1, "n": my_name, "b": build()})}), done)

static func live_host(peers: Variant, when: float) -> Dictionary:   # 還在線上的房主 {id, n, b}
	var out := {}
	if not peers is Dictionary: return out
	for id: String in peers:
		var q: Variant = peers[id]
		if not q is Dictionary or not q.get("p") is String or not q.get("t") is float: continue
		var o: Variant = JSON.parse_string(q.p)
		if not o is Dictionary or o.get("h", 0) != 1 or when - q.t / 1000.0 > ALIVE: continue
		if out.is_empty() or q.t > out.t: out = {"id": id, "t": q.t, "n": str(o.get("n", "")), "b": int(o.get("b", 0))}
	return out

func join(room: String) -> void:
	code = room
	db.ask(HTTPClient.METHOD_GET, path(code + "/peers"), "", func(c: int, body: String, when: float) -> void:
		if closing: return
		if c != 200: return fail("連不上網路，進不了房間。")
		var h := live_host(JSON.parse_string(body), when)
		if h.is_empty(): return fail("找不到房間 %s。跟房主核對一下房號。" % code)
		if h.b > 0 and build() > 0 and h.b != build(): return fail("你和房主的版本不一樣（房主比較%s）。把 App 關掉重開，更新到最新版再試。" % ("新" if h.b > build() else "舊"))
		host_id = h.id
		link(h.id, h.n)
		send(h.id, ["_hi", my_name, build(), Save.dev()])
		listen())

func listen() -> void:
	feed = Wire.Feed.new(url, path("%s/box/%s" % [code, me]))
	feed.data.connect(mail)
	if hosting: ready_ = true
	remember()

func fail(text: String) -> void:
	close()
	failed.emit(text)

func close() -> void:   # 離開：跟大家說一聲、清掉資料庫裡自己的東西，再把自己收掉。不會擋畫面
	if closing: return
	closing = true
	t_open = 0.0
	if now == self: now = null
	for l: Link in links.values(): if not l.bad: send(l.id, ["_bye"])

func rename(name_: String) -> void:
	my_name = name_
	if not hosting: return send(host_id, ["_name", name_])
	roster[0].name = name_
	card()
	tell_roster()

func remember() -> void:
	var f := FileAccess.open(LEFT, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify({"code": code, "me": me, "with": links.keys()}))

static func sweep(tree: SceneTree) -> void:   # 上次沒有好好離開：把留在資料庫裡的清掉
	if now or not FileAccess.file_exists(LEFT): return
	var o: Variant = JSON.parse_string(FileAccess.get_file_as_string(LEFT))
	if not o is Dictionary or not o.get("with") is Array: return
	var n := Net.new()
	n.code = str(o.get("code", ""))
	n.me = str(o.get("me", ""))
	for id: Variant in o.with: n.link(str(id), "")
	n.hosting = true
	n.closing = true
	n.hush = true
	n.t_open = 99.0
	tree.root.add_child.call_deferred(n)

func wipe(room: String, o: Dictionary) -> void:   # 規則只准一格一格刪
	var list: Array[String] = []
	for id: String in o.get("peers", {}): list.append("peers/" + id)
	for to: String in o.get("box", {}): for from: String in o.box[to]: list.append("box/%s/%s" % [to, from])
	for k in list: db.ask(HTTPClient.METHOD_DELETE, path("%s/%s" % [room, k], true))

# ---------------- 送 ----------------
func link(id: String, name_: String) -> Link:
	var l := Link.new()
	l.id = id
	l.name = name_
	l.wire = Wire.new(url)
	l.heard = Time.get_ticks_msec()
	links[id] = l
	return l

func send(id: String, m: Array) -> void:   # 保證送達、照順序
	var l: Link = links.get(id)
	if l == null: return
	l.seq += 1
	l.out.append([l.seq, m])
	l.due = true

func hint(id: String, m: Array) -> void:   # 聲音、火光這類過了就算的：對方斷線時不用留
	var l: Link = links.get(id)
	if l and l.silence() < 1.5: send(id, m)

func launch() -> void:   # 房主：開始
	started = true
	for id: String in links: send(id, ["_go"])
	launched.emit()

func listen_up() -> void:   # 遊戲場景好了：把先到的補上
	listening = true
	while not later.is_empty():
		var q: Array = later.pop_front()
		got.emit(q[0], q[1])

func show(id: String, v: Variant) -> void:   # 只送最新的狀態
	if links.has(id): links[id].state = v

func pump(l: Link) -> void:
	var t := Time.get_ticks_msec()
	var open := l.open()
	var gap := t - l.sent
	if gap < (62 if open else 110): return
	if l.state == null and not l.due and gap < (400 if not l.out.is_empty() else 1500): return
	var relay := not l.direct()
	if not open and not l.wire.idle(): return   # 上一包還在路上
	var list := l.out
	var b := pack(l, list, t)
	while b.size() > 22000 and list.size() > 1:   # 一格信箱最多 32000 字：放不下就先送前面一半
		list = list.slice(0, ceili(list.size() / 2.0))
		b = pack(l, list, t)
	if open: l.ch.put_packet(b)
	if relay and l.wire.idle(): l.wire.ask(HTTPClient.METHOD_PUT, path("%s/box/%s/%s" % [code, l.id, me], true), '{"t":{".sv":"timestamp"},"s":"%s"}' % Marshalls.raw_to_base64(b))
	l.sent = t
	l.due = false
	l.state = null

func pack(l: Link, list: Array, t: int) -> PackedByteArray:
	l.n += 1
	return var_to_bytes([l.n, l.had, list, l.state, t, l.echo[0], t - l.echo[1]]).compress(FileAccess.COMPRESSION_DEFLATE)

# ---------------- 收 ----------------
func mail(at: String, v: Variant) -> void:   # 信箱有動靜：剛連上時是整個信箱，之後一格一格
	var k := at.trim_prefix("/")
	var all: Dictionary = {}
	if k == "": all = v if v is Dictionary else {}
	elif not "/" in k: all[k] = v
	for from: String in all:
		var q: Variant = all[from]
		if q is Dictionary and q.get("s") is String: take(from, Marshalls.base64_to_raw(q.s), false)

func take(from: String, b: PackedByteArray, direct: bool) -> void:
	var raw := b.decompress_dynamic(1 << 20, FileAccess.COMPRESSION_DEFLATE)
	var p: Variant = bytes_to_var(raw) if raw.size() >= 4 else null
	if not p is Array or p.size() != 7 or not p[2] is Array: return
	var l: Link = links.get(from)
	if l == null:
		if not hosting or closing or gone.has(from) or p[2].is_empty(): return
		l = link(from, "")
		var hi: Variant = p[2][0][1] if p[2][0] is Array and p[2][0].size() == 2 else null
		if not hi is Array or hi.is_empty() or hi[0] != "_hi":
			l.seq = int(p[1])   # 接著他收到的編號往下送，他才看得到
			return turn_away(l, "你離線太久，已經離開房間了。")
	var t := Time.get_ticks_msec()
	l.heard = t
	if direct:
		if t - l.heard_direct > 2500: l.ping = -1.0   # 剛換到直連：延遲重新算
		l.heard_direct = t
	while not l.out.is_empty() and l.out[0][0] <= int(p[1]): l.out.pop_front()
	if int(p[0]) > l.seen:
		if int(p[5]) > 0:
			var rtt := maxf(0.0, t - int(p[5]) - int(p[6]))
			l.ping = rtt if l.ping < 0.0 else lerpf(l.ping, rtt, 0.15)
		l.echo = [int(p[4]), t]
	for m: Variant in p[2]:
		if not m is Array or m.size() != 2 or not m[1] is Array or m[1].is_empty(): continue
		l.due = true
		if int(m[0]) != l.had + 1: continue
		l.had += 1
		if str(m[1][0]).begins_with("_"): inside(l, m[1])
		elif l.bad or closing: pass
		elif listening: got.emit(from, m[1])
		else: later.append([from, m[1]])
	if int(p[0]) > l.seen:
		l.seen = int(p[0])
		if p[3] != null and not l.bad and not closing: glimpse.emit(from, p[3])

func inside(l: Link, m: Array) -> void:   # 連線自己用的訊息
	match m[0]:
		"_hi":
			if not hosting: return
			l.name = str(m[1]).left(10)
			if build() > 0 and int(m[2]) > 0 and int(m[2]) != build(): return turn_away(l, "你和房主的版本不一樣。把 App 關掉重開，更新到最新版再試。")
			l.dev = str(m[3]) if m.size() > 3 and Save.is_dev(str(m[3])) else ""
			for x: Link in links.values():
				if x == l or x.bad or l.dev == "" or x.dev != l.dev: continue
				if x.silence() > 3.0: drop(x)   # 同一支手機重開 App 再進來：原本那個位子收掉
				else: l.dev = ""   # 兩支手機的編號一樣（換手機時整個搬過去的）：後來的當成新的人
			var on := links.values().filter(func(x: Link): return x != l and not x.bad)
			if on.size() >= MAX - 1:   # 滿了：先看有沒有斷線很久的位子可以讓出來
				var gone := on.filter(func(x: Link): return x.silence() > 60.0)
				if gone.is_empty(): return turn_away(l, "房間滿了（最多 %d 人）。" % MAX)
				drop(gone[0])
			var seat := 1
			while roster.any(func(r): return r.seat == seat): seat += 1
			roster.append({"id": l.id, "name": l.name, "host": false, "seat": seat})
			remember()
			tell_roster()
			if not Avatar.mine().is_empty(): send(l.id, ["_face", me, Avatar.mine()])
			for id: String in faces: send(l.id, ["_face", id, faces[id]])
			if started: send(l.id, ["_go"])   # 已經出發了：直接進去找他們
		"_name":
			for r: Dictionary in roster: if r.id == l.id: r.name = str(m[1]).left(10)
			l.name = str(m[1]).left(10)
			tell_roster()
		"_all":   # 隊友收到名單＝進來了
			roster = m[1]
			for r: Dictionary in roster: if r.host: l.name = r.name
			if not ready_:
				ready_ = true
				opened.emit()
				redial(l, 0)
				if not Avatar.mine().is_empty(): send(l.id, ["_face", me, Avatar.mine()])
			changed.emit()
		"_face":
			var id := l.id if hosting else str(m[1])
			if id == me or not Avatar.valid(m[2]): return
			faces[id] = m[2]
			if hosting: for x: Link in links.values(): if x != l and not x.bad: send(x.id, ["_face", id, m[2]])
			changed.emit()
		"_go":
			started = true
			launched.emit()
		"_no":
			if not ready_: return fail(str(m[1]))
			ended.emit(str(m[1]))
			close()
		"_bye":
			if hosting:
				gone[l.id] = true
				drop(l)
			else:
				ended.emit("")
				close()
		"_rtc", "_ice": signal_in(l, m)

func tell_roster() -> void:
	for l: Link in links.values(): if not l.bad: send(l.id, ["_all", roster])
	changed.emit()

func turn_away(l: Link, text: String) -> void:
	l.bad = true
	send(l.id, ["_no", text])

func drop(l: Link) -> void:   # 有人離開
	hang_up(l)
	links.erase(l.id)
	faces.erase(l.id)
	roster = roster.filter(func(r): return r.id != l.id)
	db.ask(HTTPClient.METHOD_DELETE, path("%s/box/%s/%s" % [code, me, l.id], true))
	db.ask(HTTPClient.METHOD_DELETE, path("%s/box/%s/%s" % [code, l.id, me], true))
	tell_roster()

func name_of(id: String) -> String:
	for r: Dictionary in roster: if r.id == id: return r.name
	return "隊友"

# ---------------- 直連（WebRTC）：隊友先開口、房主接；開口用的資料走轉送 ----------------
static func can_dial() -> bool: return try_direct and ClassDB.class_exists("WebRTCLibPeerConnection")

func redial(l: Link, sec: float) -> void: l.redial = Time.get_ticks_msec() + int(sec * 1000.0)

func hang_up(l: Link) -> void:
	if l.rtc: l.rtc.close()
	l.rtc = null
	l.ch = null

func wire_up(l: Link, gen: int) -> bool:
	hang_up(l)
	l.gen = gen
	l.dialed = Time.get_ticks_msec()
	l.rtc = WebRTCPeerConnection.new()
	if l.rtc.initialize(ICE) != OK:
		l.rtc = null
		return false
	l.rtc.session_description_created.connect(func(type: String, sdp: String):
		if l.gen != gen or l.rtc == null: return
		l.rtc.set_local_description(type, sdp)
		send(l.id, ["_rtc", gen, type, sdp]))
	l.rtc.ice_candidate_created.connect(func(mid: String, i: int, c: String): if l.gen == gen: send(l.id, ["_ice", gen, mid, i, c]))
	l.ch = l.rtc.create_data_channel("game", {"negotiated": true, "id": 1, "ordered": false, "maxRetransmits": 0})
	if l.ch: l.ch.write_mode = WebRTCDataChannel.WRITE_MODE_BINARY
	return l.ch != null

func signal_in(l: Link, m: Array) -> void:
	if not can_dial(): return
	if m[0] == "_rtc":
		if m[2] == "offer":
			if hosting and int(m[1]) > l.gen and wire_up(l, int(m[1])): l.rtc.set_remote_description("offer", m[3])
		elif int(m[1]) == l.gen and l.rtc: l.rtc.set_remote_description("answer", m[3])
	elif int(m[1]) == l.gen and l.rtc: l.rtc.add_ice_candidate(m[2], int(m[3]), m[4])

func direct_tick(l: Link) -> void:
	var t := Time.get_ticks_msec()
	if l.rtc:
		l.rtc.poll()
		while l.open() and l.ch.get_available_packet_count() > 0: take(l.id, l.ch.get_packet(), true)
		if l.open() and l.heard_direct < l.dialed:
			l.heard_direct = t
			l.ping = -1.0
			l.due = true   # 剛開：先當成通的，2.5 秒內沒聲音就改回轉送
		if t - maxi(l.dialed, l.heard_direct) > DIAL * 1000.0:   # 沒接通、或通了又斷
			if l.heard_direct > l.dialed: l.tries = 0
			hang_up(l)
			l.tries += 1
			redial(l, 5.0 if l.tries <= 1 else 60.0)
	elif not hosting and ready_ and not closing and can_dial() and l.redial > 0 and t >= l.redial and l.tries < 6:
		l.redial = 0
		if wire_up(l, l.gen + 1): l.rtc.create_offer()

func how(id: String) -> String:   # 「直連 35 毫秒」「轉送 180 毫秒」
	var l: Link = links.get(id)
	if l == null: return ""
	if l.silence() > 5.0: return "斷線"
	return ("直連" if l.direct() else "轉送") + ("　%d 毫秒" % roundi(l.ping) if l.ping >= 0.0 else "")

# ---------------- 每張畫面 ----------------
func _process(_dt: float) -> void:
	var t := Time.get_ticks_msec()
	var dt := (t - last) / 1000.0
	last = t
	if dt > 3.0: wake()   # 剛從背景回來
	t_open += dt
	t_card += dt
	db.poll(dt)
	if feed: feed.poll(dt)
	for l: Link in links.values():
		l.wire.poll(dt)
		direct_tick(l)
		if links.has(l.id) and not hush: pump(l)
		if l.bad and l.out.is_empty() and not closing: links.erase(l.id)
		elif hosting and not closing and l.silence() > 600.0 and links.has(l.id): drop(l)   # 十分鐘沒聲音：不會回來了
	if closing: return leave()
	if not ready_:
		if t_open > WAIT: fail("房主沒有回應，再試一次。" if host_id != "" and not hosting else "連不上網路，再試一次。")
	elif hosting and t_card > 5.0: card()

func wake() -> void:
	db.reset()
	if feed: feed.reset()
	for l: Link in links.values():
		l.wire.reset()
		l.heard = Time.get_ticks_msec()   # 給對方一點時間，不要一回來就說他斷線

func _notification(what: int) -> void: if what == NOTIFICATION_APPLICATION_RESUMED and db: wake()

func leave() -> void:   # 告別的話送到了（或等了 2 秒）才清資料庫、收掉自己
	if not hush:
		if t_open < 2.0 and links.values().any(func(l: Link): return not l.out.is_empty()): return
		hush = true
		t_open = 95.0
	if t_open < 99.0 and links.values().any(func(l: Link): return not l.wire.idle()): return   # 還在路上的先等它落地
	t_open = maxf(t_open, 99.0)
	if feed or not links.is_empty() or (hosting and code != ""):
		feed = null
		if hosting: db.ask(HTTPClient.METHOD_DELETE, path("%s/peers/%s" % [code, me], true))
		for id: String in links:
			hang_up(links[id])
			for k: String in [me + "/" + id, id + "/" + me]: db.ask(HTTPClient.METHOD_DELETE, path("%s/box/%s" % [code, k], true))
		links.clear()
		hosting = false
		return
	if not db.idle() and t_open < 110.0: return
	if FileAccess.file_exists(LEFT): DirAccess.remove_absolute(LEFT)
	queue_free()
