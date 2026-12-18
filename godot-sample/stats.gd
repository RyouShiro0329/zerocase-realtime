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
# 停頓紀錄：一張畫面超過 100 毫秒就記下來，附上那段時間前後 2 秒內發生的事（啟動、切換設定、切換隻數、切到背景、回到前景、更新視窗）；
# 找不到任何事件的，就是遊戲進行中真的卡住
var events: Array = []    # [時間（毫秒）, 名稱]
var stalls: Array = []    # [毫秒, 原因]
var stall_n := 0
var had_dialog := false
func note(what: String) -> void:
	events.append([Time.get_ticks_msec(), what])
	if events.size() > 20: events.pop_front()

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
	if ft > 100.0:
		var why := "沒有對應的事件（遊戲中真的卡住）"; var tn := Time.get_ticks_msec()
		for i in range(events.size() - 1, -1, -1):
			if tn - int(events[i][0]) <= int(ft) + 2000: why = events[i][1]; break
		stall_n += 1; stalls.append([int(ft), why])
		if stalls.size() > 3: stalls.pop_front()
	if ft > worst: worst = ft
	sec_frames += 1
	if now - sec_start >= 1000.0:
		now_fps = sec_frames * 1000.0 / (now - sec_start); secs.append(now_fps); sec_frames = 0; sec_start = now
		if not running and secs.size() > 30: secs.pop_front()
	if running and now - t0 >= length * 1000.0: running = false; done = true; finish()

func text() -> String:
	var mn: float = secs.min() if secs.size() > 0 else 0.0
	var s := "%s\n感染者 %d 隻・每秒 %.1f 張・近 30 秒平均 %.1f・最低 %.1f\n畫面 %s\n載入 %.2f 秒・規則 %.2f 毫秒・打倒 %d・被咬 %d" % [name, count, now_fps, avg(secs), mn, res, load_ms / 1000.0, sim_ms, kills, bites]
	if stalls.size() > 0:
		var a: Array = []
		for x in stalls: a.append("%d 毫秒（%s）" % [x[0], x[1]])
		s += "\n停頓（超過 0.1 秒）共 %d 次，最近：%s" % [stall_n, "、".join(a)]
	if save_line != "": s += "\n" + save_line
	if update_line != "": s += "\n" + update_line
	if running:
		var e := int((prev - t0) / 1000.0)
		s += "\n測試中 %d:%02d / %d:00（自動操作，請不要碰螢幕）" % [e / 60, e % 60, length / 60]
	if not result.is_empty():
		s += "\n【測試結果・%d 隻・%d 分 %d 秒】\n平均 %.1f・最低 %.1f・最慢一張 %d 毫秒\n第 1 分鐘平均 %.1f・最後 1 分鐘平均 %.1f" % [result.count, result.secs / 60, result.secs % 60, result.avg, result.min, int(round(result.worst)), result.first, result.last]
	return s
