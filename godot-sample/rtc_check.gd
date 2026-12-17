extends Node
# 第二關第 1 段：WebRTC 外掛檢查。
# 在同一臺機器裡建兩個連線端互連（不經過任何伺服器），開資料通道來回送一次訊息；
# 另外用公開的 STUN 伺服器查一次對外位址，並試一次一般的 HTTPS 連線。
# 網頁版用瀏覽器內建的 WebRTC；APK、Windows 版用 webrtc-native 外掛。

const STUN := {"iceServers": [{"urls": ["stun:stun.l.google.com:19302"]}]}
const HTTPS_URL := "https://ryoushiro0329.github.io/zerocase-godot-sample/"
const CONN := ["新建", "連線中", "已連上", "中斷", "失敗", "已關閉"]
const CHAN := ["連線中", "已開", "關閉中", "已關"]
const TIMEOUT_MS := 15000

var a: WebRTCPeerConnection
var b: WebRTCPeerConnection
var ca: WebRTCDataChannel
var cb: WebRTCDataChannel
var s: WebRTCPeerConnection
var sc: WebRTCDataChannel
var started := 0
var sent_at := 0
var state := "準備中"
var reason := ""
var rtt_ms := -1
var open_ms := -1
var cand_a := 0
var cand_b := 0
var cand_stun := 0
var stun := "查詢中"
var https := "測試中"
var native := "內建"
var done := false

func _ready() -> void:
	if OS.get_name() != "Web":
		native = "外掛已載入" if ClassDB.class_exists("WebRTCLibPeerConnection") else "外掛沒有載入"
	started = Time.get_ticks_msec()
	_start_https()
	a = WebRTCPeerConnection.new()
	b = WebRTCPeerConnection.new()
	if a.initialize({}) != OK or b.initialize({}) != OK:
		_fail("建立不了連線端")
		return
	_wire(a, b, func(): cand_a += 1)
	_wire(b, a, func(): cand_b += 1)
	ca = a.create_data_channel("check", {"negotiated": true, "id": 1})
	cb = b.create_data_channel("check", {"negotiated": true, "id": 1})
	if ca == null or cb == null:
		_fail("開不了資料通道")
		return
	if a.create_offer() != OK:
		_fail("送不出連線請求")
		return
	state = "連線中"
	# STUN：只看有沒有查到對外位址
	s = WebRTCPeerConnection.new()
	if s.initialize(STUN) == OK:
		s.session_description_created.connect(func(type: String, sdp: String): s.set_local_description(type, sdp))
		s.ice_candidate_created.connect(func(_m: String, _i: int, cand: String):
			cand_stun += 1
			if cand.contains(" srflx "):
				stun = "有查到對外位址")
		sc = s.create_data_channel("stun", {"negotiated": true, "id": 1})
		s.create_offer()
	else:
		stun = "失敗"

func _start_https() -> void:
	var req := HTTPRequest.new()
	req.timeout = 10.0
	add_child(req)
	req.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, _b: PackedByteArray):
		https = "通（%d）" % code if result == HTTPRequest.RESULT_SUCCESS else "不通（代碼 %d）" % result)
	if req.request(HTTPS_URL) != OK:
		https = "不通（送不出去）"

func _wire(me: WebRTCPeerConnection, other: WebRTCPeerConnection, count: Callable) -> void:
	me.session_description_created.connect(func(type: String, sdp: String):
		me.set_local_description(type, sdp)
		other.set_remote_description(type, sdp))
	me.ice_candidate_created.connect(func(mid: String, index: int, cand: String):
		count.call()
		other.add_ice_candidate(mid, index, cand))

func _fail(why: String) -> void:
	state = "失敗"
	reason = why
	done = true

func _process(_dt: float) -> void:
	var now := Time.get_ticks_msec()
	if s != null:
		s.poll()
		if stun == "查詢中" and now - started > 8000:
			stun = "沒有查到"
	if done or a == null:
		return
	a.poll()
	b.poll()
	if ca.get_ready_state() == WebRTCDataChannel.STATE_OPEN and cb.get_ready_state() == WebRTCDataChannel.STATE_OPEN:
		if open_ms < 0:
			open_ms = now - started
			sent_at = Time.get_ticks_usec()
			ca.put_packet("ping".to_utf8_buffer())
			state = "通道已開，等回音"
		while cb.get_available_packet_count() > 0:
			if cb.get_packet().get_string_from_utf8() == "ping":
				cb.put_packet("pong".to_utf8_buffer())
		while ca.get_available_packet_count() > 0:
			if ca.get_packet().get_string_from_utf8() == "pong":
				rtt_ms = int((Time.get_ticks_usec() - sent_at) / 1000.0)
				state = "通過"
				done = true
	if not done and now - started > TIMEOUT_MS:
		if cand_a + cand_b == 0:
			_fail("15 秒內沒有產生任何候選位址（多半是沒有網路權限，或開不了網路插槽）")
		elif open_ms >= 0:
			_fail("通道開了，但訊息沒有送回來")
		else:
			_fail("有候選位址，但 15 秒內沒有連上")

func report() -> String:
	var t := "WebRTC（%s）：%s" % [native, state]
	if reason != "":
		t += "：" + reason
	if open_ms >= 0:
		t += "・%d 毫秒連上" % open_ms
	if rtt_ms >= 0:
		t += "・來回 %d 毫秒" % rtt_ms
	if a != null and ca != null:
		t += "\n連線狀態：%s／%s・通道：%s／%s・候選位址：%d／%d" % [
			CONN[a.get_connection_state()], CONN[b.get_connection_state()],
			CHAN[ca.get_ready_state()], CHAN[cb.get_ready_state()], cand_a, cand_b]
	t += "\nSTUN：%s（候選位址 %d）・HTTPS：%s" % [stun, cand_stun, https]
	return t
