class_name Needs
extends RefCounted
# 時間過去，身體會怎樣：疲勞、飢餓口渴、睡覺、眼皮（規則照 src/fatigue.js、food.js、rest.js；數字在 pack/life.res，由舊版程式讀出來）。
# 時鐘是世界的（Battle.now，遊戲秒），這裡每個人各算各的：以後連線時由房主送時間過來。
signal said(text: String, col: Color)
signal woke
static var _d := {}
static var d: Dictionary:   # 用到才讀：轉檔前檔案還不存在
	get:
		if _d.is_empty(): _d = load("res://pack/life.res").get_meta("d")
		return _d
var vit: Vitals
var tired := 0.0                # 疲勞 0～100，越高越累
var thirst: float = d.needs.start   # 100＝不渴、吃飽，越低越糟
var hunger: float = d.needs.start
var dry := 0.0                  # 見底以後過了幾秒，到了就扣一次生命
var starve := 0.0
var sleep := {}                 # 睡覺中 {kind, place, name, fire, t0, last, end, per, from, closing}；空的＝醒著
var grog := 0.0                 # 剛被驚醒：動作遲鈍幾秒（真實時間）
var sore := -1.0                # 睡地板的痠痛到什麼時候（遊戲秒）
var now := 0.0                  # 最近一次的時鐘
var faint_t := 0.0
var fainted := false
var shut := 1.0                 # 躺下時闔眼的進度，1＝闔好了
var wake := 1.0                 # 睜眼的進度，1＝睜開了
var startled := false

func say(t: String, col := Ui.WARN) -> void: said.emit(t, col)

# ---------------- 時鐘：開場是第 1 天 20:00，真實 1 秒＝遊戲 30 秒 ----------------
static func hour(s: float) -> float: return fmod(d.time.hour0 + s / 3600.0, 24.0)
static func clock(s: float) -> String:
	var m := floori(hour(s) * 60.0 + 1e-6)
	return "%02d:%02d" % [m / 60, m % 60]
static func date(s: float) -> String: return "第 %d 天 %s" % [d.time.day0 + floori((d.time.hour0 + s / 3600.0) / 24.0), clock(s)]
static func daylight(h: float) -> float: return minf(clampf((h - 5.0) / 3.0, 0.0, 1.0), 1.0 - clampf((h - 17.0) / 3.0, 0.0, 1.0))   # 0 夜晚、1 白天
static func warm(h: float) -> float: return 4.0 * daylight(h) * (1.0 - daylight(h))   # 日出、日落前後偏橘

# ---------------- 現在在哪一段 ----------------
static func stage(list: Array, v: float) -> int:   # 口渴、飢餓：數值越低越糟，編號越大越糟；見底再多一段
	if v <= 0.0: return list.size()
	for i in list.size(): if v >= list[i].from: return i
	return list.size() - 1
func tier_ix() -> int:
	var i := 0
	for k in d.tiers.size(): if tired >= d.tiers[k].from: i = k
	return i
func tier() -> Dictionary: return d.tiers[tier_ix()]
func thirst_ix() -> int: return stage(d.thirst, thirst)
func hunger_ix() -> int: return stage(d.hunger, hunger)
func thirst_tier() -> Dictionary: return d.thirst[mini(thirst_ix(), d.thirst.size() - 1)]
func hunger_tier() -> Dictionary: return d.hunger[mini(hunger_ix(), d.hunger.size() - 1)]
func thirst_name() -> String: return d.empty.thi if thirst <= 0.0 else thirst_tier().name
func hunger_name() -> String: return d.empty.hun if hunger <= 0.0 else hunger_tier().name

# ---------------- 影響：移動、瞄準、搜索那邊乘上這些倍率 ----------------
func slow() -> float: return tier().slow * (d.rest.grogSlow if grog > 0.0 else 1.0) * thirst_tier().slow   # 瞄準線合起來、換彈、換槍、排除卡彈的時間
func work() -> float: return tier().work * thirst_tier().work   # 搜索、醫療用品、保養的時間
func walk() -> float: return tier().move * (d.rest.grogMove if grog > 0.0 else 1.0) * thirst_tier().move   # 走路的速度；跑步不受影響
func stamina() -> float: return tier().stam   # 跑步消耗體力
func spread() -> float: return tier().spread * (d.rest.soreSpread if is_sore() else 1.0) * thirst_tier().spread   # 瞄準線寬度
func melee() -> float: return d.empty.melee if hunger <= 0.0 else 1.0   # 近戰傷害、打退
func is_sore() -> bool: return now < sore

# ---------------- 時間過去 ----------------
# act：站著是空字串、"move" 走路、"run" 跑步。t：現在的時鐘
func tick(dt: float, act: String, t: float) -> void:
	var sec := maxf(0.0, t - now)
	now = t
	grog = maxf(0.0, grog - dt)
	if vit.dead: return
	if not sleep.is_empty():
		act = ""
		var to := minf(now, sleep.end)
		tired = maxf(0.0, tired - sleep.per * maxf(0.0, to - sleep.last))
		sleep.last = maxf(sleep.last, to)
	else: worse(func(): tired = minf(100.0, tired + 100.0 / d.fat.full * (1.0 + d.fat.get(act, 0.0)) * maxf(thirst_tier().tire, hunger_tier().tire) * sec / 3600.0))
	worse(func():
		var k: float = (1.0 + d.needs.get(act, 0.0)) * (d.needs.sleep if not sleep.is_empty() else 1.0) * sec / 3600.0
		thirst = maxf(0.0, thirst - d.needs.thi * k)
		hunger = maxf(0.0, hunger - d.needs.hun * k))
	dry = dry + sec if thirst <= 0.0 else 0.0
	starve = starve + sec if hunger <= 0.0 else 0.0
	while dry >= d.needs.thirstEvery and not vit.dead:
		dry -= d.needs.thirstEvery
		suffer("你渴醒了。", d.hpMsg.thi, int(d.needs.thirstHp))
	while starve >= d.needs.hungerEvery and not vit.dead:
		starve -= d.needs.hungerEvery
		suffer("你餓醒了。", d.hpMsg.hun, int(d.needs.hungerHp))
	if not sleep.is_empty() and now >= sleep.end: rise(false, "你睡飽了。")

func suffer(wake_text: String, text: String, dm: int) -> void:   # 脫水、餓壞了扣生命：睡著時會被弄醒
	rise(true, wake_text)
	vit.waste(dm, text)

func worse(cb: Callable) -> void:   # 做完以後，哪一項跨進更糟的一段就提示一次
	var a := tier_ix()
	var b := thirst_ix()
	var c := hunger_ix()
	cb.call()
	if tier_ix() > a: say(d.tierMsg[tier_ix()])
	if thirst_ix() > b: say(d.thiMsg[thirst_ix()])
	if hunger_ix() > c: say(d.hunMsg[hunger_ix()])

func swing() -> void:   # 近戰每揮一下
	worse(func():
		tired = minf(100.0, tired + d.fat.swing)
		thirst = maxf(0.0, thirst - d.needs.swing))

func gain(thi: float, hun: float, inf := 0.0) -> String:   # 吃喝。回傳「口渴 +25　飢餓 +4」
	var a := thirst
	var b := hunger
	thirst = clampf(thirst + thi, 0.0, 100.0)
	hunger = clampf(hunger + hun, 0.0, 100.0)
	if inf > 0.0: vit.add_infect(inf)
	var out := PackedStringArray()
	if thirst != a: out.append("口渴 %+d" % roundi(thirst - a))
	if hunger != b: out.append("飢餓 %+d" % roundi(hunger - b))
	if inf > 0.0: out.append("感染 +%d" % int(inf))
	return "　".join(out)

# ---------------- 睡覺 ----------------
func asleep() -> bool: return not sleep.is_empty() and not sleep.closing   # 還在闔眼的不算
static func quality(place: String, fire: bool) -> float: return d.rest.fireFloor if place == "floor" and fire else d.rest.place[place]
static func recover(kind: String, place: String, fire: bool) -> float: return d.rest[kind].rec * quality(place, fire)

func lie_down(kind: String, place: String, fire: bool) -> void:
	var sec: float = d.rest[kind].h * 3600.0
	sleep = {"kind": kind, "place": place, "fire": fire, "t0": now, "last": now, "end": now + sec, "per": recover(kind, place, fire) / sec, "from": tired, "closing": true}
	shut = 0.0
	wake = 1.0

func rise(hard: bool, text: String) -> void:   # hard：被驚醒，有幾秒動作遲鈍
	if sleep.is_empty(): return
	var s := sleep
	sleep = {}
	shut = 1.0
	wake = 0.0
	startled = hard
	if hard: grog = d.rest.grog
	var h: float = (now - s.t0) / 3600.0
	say("%s睡了 %d 小時 %d 分，疲勞 %d%% → %d%%。" % [text, floori(h + 1e-6), floori(fmod(h + 1e-6, 1.0) * 60.0), roundi(s.from), roundi(tired)], Ui.WARN if hard else Ui.OK)
	if s.place == "floor" and h >= d.rest.soreMin:
		sore = now + d.rest.soreH * 3600.0
		say("地板太硬，你全身痠痛。（瞄準線暫時變粗）")
	woke.emit()

# ---------------- 眼皮：躺下慢慢闔上、醒來睜開、累到 100% 時每 60 秒撐不住一下 ----------------
static func curve(k: String, p: float) -> float:   # 舊版的曲線，取 41 點
	var a: Array = d[k]
	var x := clampf(p, 0.0, 1.0) * (a.size() - 1)
	return lerpf(a[int(x)], a[mini(int(x) + 1, a.size() - 1)], x - int(x))

func eyes(dt: float) -> float:   # 每張畫面呼叫一次（真實時間），回傳眼睛閉了多少 0～1
	var v := faint(dt)
	if not sleep.is_empty() and sleep.closing:
		shut = minf(1.0, shut + dt / d.close.t)
		v = maxf(v, curve("shut", shut))
		if shut >= 1.0: sleep.closing = false
	if wake < 1.0:
		wake = minf(1.0, wake + dt / (d.rest.wakeFade if startled else d.rest.wakeSoft))
		v = maxf(v, curve("startle", wake) if startled else 1.0 - smoothstep(0.0, 1.0, wake))
	return v

func faint(dt: float) -> float:
	var F: Dictionary = d.faint
	if vit.dead or not sleep.is_empty() or tier_ix() < d.tiers.size() - 1:
		faint_t = 0.0
		fainted = false
		return 0.0
	faint_t += dt
	var end: float = F.every + F.dark
	if faint_t >= end + F.open:
		faint_t = 0.0
		fainted = false
		return 0.0
	if faint_t >= F.every and not fainted:
		fainted = true
		say("你的眼皮撐不住，闔上了一下。", Ui.RED)
	if faint_t >= end: return 1.0 - smoothstep(0.0, 1.0, (faint_t - end) / F.open)
	return 1.0 if faint_t >= F.every else curve("droop", (faint_t - F.every + F.warn) / F.warn) if faint_t > F.every - F.warn else 0.0

# ---------------- 顯示與存檔 ----------------
func status() -> Array:   # 接在生命條下面那行字後面：[[文字, 顏色]]
	var out := []
	for a: Array in [[tier_ix(), 0, tier().name], [thirst_ix(), 1, thirst_name()], [hunger_ix(), 1, hunger_name()]]:
		if a[0] > a[1]: out.append(["・" + a[2], Ui.RED if a[0] > 2 else Ui.WARN])
	if grog > 0.0: out.append(["・剛被驚醒", Ui.MUTED])
	if is_sore(): out.append(["・痠痛", Ui.MUTED])
	return out

func pack() -> Dictionary: return {"fat": tired, "thi": thirst, "hun": hunger, "dry": dry, "starve": starve, "sore": sore}

func unpack(o: Dictionary, t: float) -> void:   # 第 3 段以前的存檔沒有這些：當成剛開場
	now = t
	tired = clampf(o.get("fat", 0.0), 0.0, 100.0)
	thirst = clampf(o.get("thi", d.needs.start), 0.0, 100.0)
	hunger = clampf(o.get("hun", d.needs.start), 0.0, 100.0)
	dry = maxf(0.0, o.get("dry", 0.0))
	starve = maxf(0.0, o.get("starve", 0.0))
	sore = o.get("sore", -1.0)
