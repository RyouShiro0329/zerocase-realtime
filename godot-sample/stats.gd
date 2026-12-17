class_name Stats
extends RefCounted
# 測試數字：直接顯示在畫面上，主人截圖就能回報。算法跟網頁測試場景的 webtest/stats.js 相同。
# 平均＝每一秒的每秒張數取平均；最低＝最慢的那一秒；另外記第 1 分鐘與最後 1 分鐘的平均，看有沒有因為發燙變慢。

var name := ""
var count := 0
var res := ""
var load_ms := 0.0
var kills := 0
var bites := 0
var running := false
var done := false
var length := 0
var result := {}
var t0 := 0.0
var prev := 0.0
var sec_start := 0.0
var sec_frames := 0
var secs: Array[float] = []
var worst := 0.0
var now_fps := 0.0
var save_line := ""
var update_line := ""
var sim_ms := 0.0     # 每張畫面花在遊戲規則上的時間（平滑過）

func reset() -> void:
	t0 = 0.0; sec_start = 0.0; sec_frames = 0; secs.clear(); worst = 0.0; prev = 0.0; now_fps = 0.0

func start(len_: int) -> void:
	reset(); running = true; done = false; length = len_; result = {}

func stop() -> void:
	running = false; done = true; finish()

static func avg(a: Array) -> float:
	if a.is_empty(): return 0.0
	var s := 0.0
	for v: float in a: s += v
	return s / a.size()

func finish() -> void:
	result = {"secs": secs.size(), "avg": avg(secs), "min": (secs.min() if secs.size() > 0 else 0.0), "first": avg(secs.slice(0, 60)), "last": avg(secs.slice(maxi(0, secs.size() - 60))), "worst": worst, "count": count}

func frame(now: float) -> void:   # now：毫秒
	if t0 == 0.0: t0 = now; sec_start = now; prev = now; return
	var ft := now - prev; prev = now
	if ft > worst: worst = ft
	sec_frames += 1
	if now - sec_start >= 1000.0:
		now_fps = sec_frames * 1000.0 / (now - sec_start); secs.append(now_fps); sec_frames = 0; sec_start = now
		if not running and secs.size() > 30: secs.pop_front()
	if running and now - t0 >= length * 1000.0: running = false; done = true; finish()

func text() -> String:
	var mn: float = secs.min() if secs.size() > 0 else 0.0
	var s := "%s\n感染者 %d 隻・每秒 %.1f 張・平均 %.1f・最低 %.1f\n畫面 %s\n載入 %.2f 秒・規則 %.2f 毫秒・打倒 %d・被咬 %d" % [name, count, now_fps, avg(secs), mn, res, load_ms / 1000.0, sim_ms, kills, bites]
	if save_line != "": s += "\n" + save_line
	if update_line != "": s += "\n" + update_line
	if running:
		var e := int((prev - t0) / 1000.0)
		s += "\n測試中 %d:%02d / %d:00（自動操作，請不要碰螢幕）" % [e / 60, e % 60, length / 60]
	if not result.is_empty():
		s += "\n【測試結果・%d 隻・%d 分 %d 秒】\n平均 %.1f・最低 %.1f・最慢一張 %d 毫秒\n第 1 分鐘平均 %.1f・最後 1 分鐘平均 %.1f" % [result.count, result.secs / 60, result.secs % 60, result.avg, result.min, int(round(result.worst)), result.first, result.last]
	return s
