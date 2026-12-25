class_name Wire
extends RefCounted
# 一條重複使用的 HTTP 連線，一次送一件；斷了自己重連、同一件再送。連線用（net.gd），不擋畫面：每張畫面叫一次 poll。
# 回覆交給 done(代碼, 內容, 伺服器時間，秒)；代碼 0＝連不上
static var tune := Callable()        # 雲端測試用：正式資料庫要經過代理伺服器。tune(HTTPClient) → TLSOptions
var h := HTTPClient.new()
var base := ""                       # https://主機 或 http://主機:9100
var jobs: Array[Dictionary] = []
var cur := {}
var sent := false
var buf := PackedByteArray()
var t := 0.0
var rest := 0.0                      # 連不上時隔一下再試

func _init(url: String) -> void: base = url

static func dial(h: HTTPClient, url: String) -> void:
	h.close()
	var safe := url.begins_with("https://")
	var host := url.get_slice("://", 1).get_slice("/", 0)
	var tls: TLSOptions = null
	if safe: tls = tune.call(h) if tune.is_valid() else TLSOptions.client()
	h.connect_to_host(host.get_slice(":", 0), int(host.get_slice(":", 1)) if ":" in host else 443 if safe else 80, tls)

func ask(method: int, path: String, body := "", done := Callable()) -> void: jobs.append({"m": method, "p": path, "b": body, "f": done, "n": 0})
func idle() -> bool: return cur.is_empty() and jobs.is_empty()

func reset() -> void:   # 從背景回來：舊的連線多半已經斷了，馬上重來
	h.close()
	sent = false
	rest = 0.0
	t = 0.0

func poll(dt: float) -> void:
	h.poll()
	rest -= dt
	if rest > 0.0: return
	if cur.is_empty():
		if jobs.is_empty(): return
		cur = jobs.pop_front()
		sent = false
		t = 0.0
	t += dt
	var st := h.get_status()
	if t > 8.0: return again()
	if sent:
		if st == HTTPClient.STATUS_BODY: buf.append_array(h.read_response_body_chunk())
		if h.get_status() == HTTPClient.STATUS_CONNECTED and h.has_response(): return finish(h.get_response_code())
		if not h.get_status() in [HTTPClient.STATUS_REQUESTING, HTTPClient.STATUS_BODY, HTTPClient.STATUS_CONNECTED]:
			if h.has_response(): finish(h.get_response_code())   # 伺服器講完就掛斷
			else: again()
		return
	match st:
		HTTPClient.STATUS_CONNECTED:
			buf.clear()
			sent = h.request(cur.m, cur.p, ["Content-Type: application/json"], cur.b) == OK
			if not sent: again()
		HTTPClient.STATUS_RESOLVING, HTTPClient.STATUS_CONNECTING: pass
		HTTPClient.STATUS_DISCONNECTED: dial(h, base)
		_: again()

func again() -> void:   # 同一件最多試 3 次
	h.close()
	cur.n += 1
	sent = false
	t = 0.0
	rest = 0.3
	if cur.n >= 3: finish(0)

func finish(code: int) -> void:
	var f: Callable = cur.f
	var when := 0.0
	for s in h.get_response_headers() if h.has_response() else PackedStringArray(): if s.to_lower().begins_with("date:"): when = http_time(s.substr(5).strip_edges())
	cur = {}
	sent = false
	if f.is_valid(): f.call(code, buf.get_string_from_utf8(), when)

static func http_time(s: String) -> float:   # 「Fri, 25 Dec 2026 08:00:00 GMT」→ 秒
	var p := s.split(" ", false)
	if p.size() < 5: return 0.0
	var m := ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].find(p[2]) + 1
	return Time.get_unix_time_from_datetime_string("%s-%02d-%sT%s" % [p[3], m, p[1], p[4]])

class Feed extends RefCounted:   # 即時推送（Server-Sent Events）：資料一變伺服器就送過來，不用一直問
	signal data(path: String, v: Variant)
	var h := HTTPClient.new()
	var base := ""
	var url := ""                    # 現在連的主機（可能被轉到別台）
	var path := ""
	var buf := PackedByteArray()
	var asked := false
	var quiet := 0.0
	var rest := 0.0

	func _init(b: String, p: String) -> void:
		base = b
		url = b
		path = p

	func reset(sec := 0.0) -> void:
		h.close()
		url = base
		buf.clear()
		asked = false
		quiet = 0.0
		rest = sec

	func poll(dt: float) -> void:
		h.poll()
		rest -= dt
		if rest > 0.0: return
		quiet += dt
		if quiet > (45.0 if asked else 10.0): return reset()   # 沒事時伺服器每 30 秒也會送一次，太久沒聲音就是斷了
		match h.get_status():
			HTTPClient.STATUS_DISCONNECTED:
				if asked: reset(0.5)
				else: Wire.dial(h, url)
			HTTPClient.STATUS_CONNECTED:
				if asked: return reset(0.5)
				buf.clear()
				asked = h.request(HTTPClient.METHOD_GET, path, ["Accept: text/event-stream"]) == OK
				if not asked: reset(0.5)
			HTTPClient.STATUS_BODY:
				if h.get_response_code() != 200:
					var to := ""
					for s in h.get_response_headers(): if s.to_lower().begins_with("location:"): to = s.substr(9).strip_edges()
					reset(0.0 if to != "" else 2.0)
					if to != "": url = "/".join(to.split("/").slice(0, 3))
					return
				for i in 20:
					var c := h.read_response_body_chunk()
					if c.is_empty(): break
					buf.append_array(c)
					quiet = 0.0
				read()
			HTTPClient.STATUS_RESOLVING, HTTPClient.STATUS_CONNECTING, HTTPClient.STATUS_REQUESTING: pass
			_: reset(0.5)

	func read() -> void:   # 一則一則拆：event: put ⏎ data: {"path":…,"data":…} ⏎ ⏎
		while true:
			var end := buf.find(10)
			while end >= 0 and (end + 1 >= buf.size() or buf[end + 1] != 10): end = buf.find(10, end + 1)
			if end < 0: return
			var lines := buf.slice(0, end).get_string_from_utf8().split("\n")
			buf = buf.slice(end + 2)
			var kind := ""
			var body := ""
			for l in lines:
				if l.begins_with("event:"): kind = l.substr(6).strip_edges()
				elif l.begins_with("data:"): body = l.substr(5).strip_edges()
			if kind in ["cancel", "auth_revoked"]: return reset(2.0)
			if not kind in ["put", "patch"]: continue
			var v: Variant = JSON.parse_string(body)
			if v is Dictionary and v.has("path"): data.emit(v.path, v.get("data"))
