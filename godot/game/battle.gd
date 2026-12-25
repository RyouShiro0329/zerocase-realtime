class_name Battle
extends RefCounted
# 打鬥的結算中心：聲音引來感染者、誰被打中、扣多少血、門和玻璃壞了沒，全部在這裡決定（規則照 src/main.js、src/enemies.js）。
# 主角（Arms）和感染者（Foe）都只提出「我要做什麼」。這一份是單人的；連線時換成 host.gd（房主結算）或 guest.gd（隊友，要改世界的都送給房主）。
signal said(text: String, col: Color)
const HITMSG := "感染者撲上來咬住你。"
const HIT_SOUND := {"iron": "iron_hit", "jam": "jam_crack"}
var me: Player
var lv: Level
var fx: Fx
var clock := 0.0                # 真實秒數
var now := 0.0                  # 遊戲裡的時鐘：開場後過了幾秒（第 1 天 20:00 起算，走得比真實時間快 30 倍）
var dreams := []                # 睡著時聽到的動靜（sleep_ui.gd 拿去顯示）
const BANG := ["door_bang", "iron_hit", "jam_crack", "glass_hit", "crack", "glass"]   # 撞門、破門、砸玻璃：睡得再沉也會醒

func say(text: String, col := Ui.INK) -> void: said.emit(text, col)

# ---------------- 連線時會不一樣的地方：單人馬上成立 ----------------
func prey(_f: Foe) -> Player: return me                                             # 感染者追誰
func others() -> Array[Player]: return []                                           # 這一層還站著的隊友
func eye() -> Player: return me                                                     # 從誰的眼睛看（死亡觀戰時是隊友）
func fallen() -> Array[Player]: return []                                           # 倒下、等人救的隊友
func tell(_p: Player, text: String, col := Ui.INK) -> void: say(text, col)          # 只跟這個人說
func share(_m: Array) -> void: pass                                                 # 讓隊友也看到、聽到：開槍、揮擊
func thud(k: String, vol: float, p: Vector2, r := 18.0) -> void: Sfx.at(k, vol, p, r)   # 打中的聲音：不會在腳邊指方向
func mark(kind: String, p: Vector2) -> void: fx.mark(lv, kind, p)                   # 地上留下血跡、碎玻璃
func turn(o: Dictionary, open: bool) -> void: lv.set_door(o, open)                  # 開關門
func place(l: Level, g: Dictionary) -> void: l.ground_add(g)                        # 放到地上
func laid(_but: Player = me) -> Array: return []                                     # 別人躺在哪裡（Lie），不能疊上去
func claim(l: Level, k: String, i: int, done: Callable) -> void:                    # 搜到、撿到、要躺下的位子：先完成的人拿到，拿到才叫 done
	if k == "lie":
		done.call({})
		return
	if k == "spot":
		if l.mark_spot(i): done.call({})
		return
	var g := l.ground_remove(i)
	if not g.is_empty(): done.call(g)
func camp_new(p: Vector2) -> void: lv.camp_add({"at": p.snapped(Vector2(0.01, 0.01)), "until": now + Needs.d.camp.burnH * 3600.0})
func camp_feed(c: Dictionary) -> void: lv.camp_burn(c, minf(now + Needs.d.camp.maxH * 3600.0, maxf(c.until, now) + Needs.d.camp.burnH * 3600.0))
func rescued(_id: String) -> void: pass                                             # 急救做完了
func pulse(_dt: float) -> void: pass                                                # 每張畫面，載入時也會叫：收送訊息
func draw(_dt: float) -> void: pass                                                 # 擺隊友
func near_say(p: Vector2, r: float, text: String, col: Color) -> void: if me.at.distance_to(p) < r: say(text, col)

func tick(dt: float) -> void:
	clock += dt
	now += dt * Needs.d.time.scale
	lv.camp_tick(self)
	for f in lv.foes: f.tick(dt, self)
	var s := me.needs.sleep   # 小睡是淺眠：有東西走近、或正在追你就醒；站著不動的不算
	if s.get("kind", "") == "nap" and lv.foes.any(func(f): return f.stirs(me)): me.needs.rise(true, "有東西靠近，你驚醒了。")

func in_chase() -> bool: return lv.foes.any(func(f): return not f.dead and f.state == "chase")
func aware() -> bool: return lv.foes.any(func(f): return not f.dead and f.state == "investigate" and f.at.distance_to(me.at) <= 20.0)

# ---------------- 聲音 ----------------
func noise(p: Vector2, r: float, src: Foe = null) -> void:   # 引來感染者
	for f in lv.foes: if not f.dead and f != src: f.hear(p, r)

func sound(k: String, vol: float, p: Vector2, r := 18.0, _delay := 0.0, rate := 0.0) -> void:   # 播給玩家聽；隔著牆就在腳邊指個大概方向
	var quiet := Sfx.mute   # 快轉時只播撞門、破門聲
	if k in BANG: Sfx.mute = false
	Sfx.at(k, vol, p, r, rate)
	Sfx.mute = quiet
	heard(k, p, r)
	if k in BANG and me.at.distance_to(p) <= Needs.d.rest.bangWake: me.needs.rise(true, "撞門的聲音把你吵醒了。")

func groan(vol: float, p: Vector2) -> void:
	Sfx.groan(vol, p)
	heard("groan", p, 16.0)

func heard(k: String, p: Vector2, r: float) -> void:   # 隔著牆的聲音：醒著時在腳邊指方向，睡著時寫在黑畫面上
	if not fx.cue(lv, me, p, r) or not me.needs.asleep(): return
	var t: String = Needs.d.dream.get("bang" if k in BANG and not k in ["crack", "glass"] else k, "")
	var l := me.at.distance_to(p)
	if t != "": dreams.append("隔著牆，%s%s。" % ["就在附近" if l <= Needs.d.dreamCfg.near else "不遠處" if l <= Needs.d.dreamCfg.mid else "遠處", t])

# ---------------- 打在人身上 ----------------
# 一條射線先碰到什麼：{at, t, foe}；foe 空的＝牆或到了射程盡頭
func ray(from: Vector2, v: Vector2, r: float, skip: Array) -> Dictionary:
	var out := {"at": from + v * r, "t": r, "foe": null}
	var t := 0.3
	while t < r:
		if lv.opaque(from + v * t):
			out = {"at": from + v * t, "t": t, "foe": null}
			break
		t += 0.05
	for f in lv.foes:
		if f.dead or f in skip: continue
		var q := f.at - from
		var a := q.dot(v)
		var off := q.length_squared() - a * a
		if off >= Foe.RADIUS * Foe.RADIUS: continue
		var h := sqrt(Foe.RADIUS * Foe.RADIUS - off)
		if a + h < 0.3: continue   # 在身後，或貼得比槍口還近
		var c := maxf(0.3, a - h)
		if c < out.t: out = {"at": from + v * c, "t": c, "foe": f}
	return out

func damage(f: Foe, dm: int, v: Vector2, head := false, stag := 0.45, push := 0.0) -> void:
	if f.dead: return
	f.hp -= dm
	f.stag = stag
	f.at = lv.move(f.at, v * (0.25 + push), Foe.RADIUS)
	thud("headshot" if head else "flesh", 0.95 if head else 0.85, f.at)
	if randf() < 0.6: mark("blood", f.at + v * 0.3)
	if f.hp <= 0:
		f.die()
		if f.seen: say(f.say_name("倒下了。"), Color("c0b0a0"))
		me.stats.earn("kill:infected")
	elif f.state != "chase": f.provoke(self)

func foe_bite(f: Foe, l: float) -> void:   # 感染者揮抓、撕咬
	var m: Dictionary = f.t.melee
	f.cd = m.cd
	if l > m.reach + 0.15:
		if f.noticed(self): tell(f.who, f.say_name("撲了個空。"))
		return
	sound(m.hit, 1.0, f.at)
	f.who.vit.hurt(randi_range(int(f.t.dmg[0]), int(f.t.dmg[1])), HITMSG)
	if randf() < f.t.bite: f.who.vit.start_bleed()
	f.who.vit.add_infect(f.t.infect)

# 一揮打到哪些：身體碰到扇形就算，由近到遠吃不同倍率 [[感染者, 倍率]]（照 src/gear.js 的 meleeTargets）
static func swing(m: Dictionary, p: Vector2, dir: Vector2, list: Array[Foe], see: Callable) -> Array:
	var arc := deg_to_rad(m.arc)
	var out := []
	for f in list:
		var v := f.at - p
		var l := v.length()
		if f.dead or l - Foe.RADIUS > m.reach: continue
		var a := dir.angle_to(v)
		if absf(a) > arc:   # 中心在扇形外：看身體有沒有碰到比較近的那條邊
			var e := dir.rotated(signf(a) * arc)
			if v.distance_to(e * clampf(v.dot(e), 0.0, m.reach)) > Foe.RADIUS: continue
		if see.call(f): out.append([f, l])
	out.sort_custom(func(a, b): return a[1] < b[1])
	for i in out.size(): out[i][1] = m.fall[mini(i, m.fall.size() - 1)]
	return out.filter(func(h): return h[1] > 0.0)

# ---------------- 門與玻璃 ----------------
static func door_sound(o: Dictionary) -> String: return "glass_hit" if o.glass else "iron_hit" if o.look == "shutter" else HIT_SOUND.get(o.tough, "wood_hit")
static func door_hp(o: Dictionary) -> float: return Foe.d.door.get(o.look, Foe.d.door.door)

func hit_door(o: Dictionary, dm: float) -> void:   # 主角打門
	if o.open: return
	thud(door_sound(o), 0.9, o.at, 24.0)
	noise(o.at, 7.0)
	if Level.tough(o): return tough_hit(o)
	wear(o, dm)
	if o.hp <= 0.0: wreck(o, null)

func wear(o: Dictionary, dm: float) -> void:
	if o.hp < 0.0: o.hp = door_hp(o)
	o.hp = maxf(0.0, o.hp - dm)
	o.shake = 0.3

func tough_hit(o: Dictionary) -> void:   # 打不破的門：馬上說原因，之後隔一陣子才再說；頂住的會裂得更開
	if o.tough == "jam" and not o.cracked:
		lv.crack_door(o)
		o.told = -99.0
	if clock - o.told < 6.0: return
	o.told = clock
	var own: String = o.ob.get("toughText", "")
	near_say(o.at, 12.0, own if own != "" else Foe.d.tough.get(o.tough, Foe.d.tough.iron), Ui.WARN)

func foe_bash(f: Foe, o: Dictionary) -> void:   # 感染者撞門
	wear(o, Foe.d.bash.dmg)
	sound(door_sound(o) if o.glass or o.tough != "" else "door_bang", 1.0, o.at, 24.0)
	noise(o.at, 7.0, f)
	if not o.warned and (me.at.distance_to(o.at) < 10.0 or others().any(func(p): return p.at.distance_to(o.at) < 10.0)):
		o.warned = true
		near_say(o.at, 10.0, "有東西在撞%s……" % o.name, Ui.WARN)
	if o.hp > 0.0: return
	if not Level.tough(o): return wreck(o, f)
	o.hp = -1.0   # 沒鎖的鐵門撞不破，但是會被推開
	lv.set_door(o, true)
	sound("iron_hit", 1.0, o.at, 24.0)
	sound("door_open", 1.0, o.at, 20.0)
	noise(o.at, 7.0, f)
	near_say(o.at, 12.0, "%s被推開了！" % o.name, Ui.RED)

func wreck(o: Dictionary, f: Foe) -> void:
	lv.break_door(o)
	sound("glass" if o.glass else "crack", 1.0, o.at, 30.0)
	noise(o.at, 10.0, f)
	if o.glass: mark("glass", o.at)
	near_say(o.at, 12.0, ("玻璃門被撞得粉碎！" if f else "玻璃門碎了一地！") if o.glass else "%s被%s爛了！" % [o.name, "撞" if f else "打"], Ui.RED)

func hit_pane(p: Dictionary, dm: float) -> void:
	if p.broken: return
	p.hp -= dm
	if p.hp > 0.0: return thud("glass_hit", 0.5, p.c, 14.0)
	lv.break_pane(p)
	thud("glass", 1.0, p.c, 30.0)
	noise(p.c, 10.0)
	mark("glass", p.at)
	near_say(p.c, 12.0, "窗戶玻璃碎了一地。", Color("c0b0a0"))

func hit_glass(o: Dictionary) -> void:   # 子彈穿過玻璃：窗戶或玻璃門
	if o.has("rot"): hit_pane(o, 99.0)
	else: hit_door(o, 99.0)
