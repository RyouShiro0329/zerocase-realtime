extends Node
# 第二關第 1 段：WebRTC 外掛檢查。
# 在同一台機器裡建兩個連線端互連（不經過任何伺服器），開資料通道來回送一次訊息；
# 另外用公開的 STUN 伺服器查一次對外位址，確認這臺機器的網路能做直連的第一步。
# 網頁版用瀏覽器內建的 WebRTC；APK、Windows 版用 webrtc-native 外掛。

const STUN := {"iceServers": [{"urls": ["stun:stun.l.google.com:19302"]}]}

var a: WebRTCPeerConnection
var b: WebRTCPeerConnection
var ca: WebRTCDataChannel
var cb: WebRTCDataChannel
var s: WebRTCPeerConnection
var sc: WebRTCDataChannel
var started := 0
var sent_at := 0
var state := "準備中"
var rtt_ms := -1
var open_ms := -1
var stun := "查詢中"
var native := "內建"
var done := false

func _ready() -> void:
	if OS.get_name() != "Web":
		native = "外掛已載入" if ClassDB.class_exists("WebRTCLibDataChannelExtension") or ClassDB.class_exists("WebRTCLibPeerConnection") else "外掛沒有載入"
	started = Time.get_ticks_msec()
	a = WebRTCPeerConnection.new()
	b = WebRTCPeerConnection.new()
	if a.initialize({}) != OK or b.initialize({}) != OK:
		state = "失敗：建立不了連線端"
		done = true
		return
	_wire(a, b)
	_wire(b, a)
	ca = a.create_data_channel("check", {"negotiated": true, "id": 1})
	cb = b.create_data_channel("check", {"negotiated": true, "id": 1})
	if ca == null or cb == null:
		state = "失敗：開不了資料通道"
		done = true
		return
	a.create_offer()
	state = "連線中"
	# STUN：只看有沒有查到對外位址
	s = WebRTCPeerConnection.new()
	if s.initialize(STUN) == OK:
		s.session_description_created.connect(func(type: String, sdp: String): s.set_local_description(type, sdp))
		s.ice_candidate_created.connect(func(_m: String, _i: int, cand: String):
			if cand.contains(" srflx "):
				stun = "有查到對外位址")
		sc = s.create_data_channel("stun", {"negotiated": true, "id": 1})
		s.create_offer()
	else:
		stun = "失敗"

func _wire(me: WebRTCPeerConnection, other: WebRTCPeerConnection) -> void:
	me.session_description_created.connect(func(type: String, sdp: String):
		me.set_local_description(type, sdp)
		other.set_remote_description(type, sdp))
	me.ice_candidate_created.connect(func(mid: String, index: int, cand: String):
		other.add_ice_candidate(mid, index, cand))

func _process(_dt: float) -> void:
	if s != null:
		s.poll()
		if stun == "查詢中" and Time.get_ticks_msec() - started > 8000:
			stun = "沒有查到"
	if done or a == null:
		return
	a.poll()
	b.poll()
	var now := Time.get_ticks_msec()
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
	elif now - started > 15000:
		state = "失敗：15 秒內沒有連上"
		done = true

func report() -> String:
	var t := "WebRTC（%s）：%s" % [native, state]
	if open_ms >= 0:
		t += "・%d 毫秒連上" % open_ms
	if rtt_ms >= 0:
		t += "・來回 %d 毫秒" % rtt_ms
	t += "\nSTUN：%s" % stun
	return t
