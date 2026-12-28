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
var lobs: Array[Dictionary] = []  # 飛在半空中的投擲物 {id, from, to, t: 還有幾秒落地, by: 誰丟的, lv}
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
var calm := false # 結束畫面出來了：感染者的聲音全部停
var wait := 0.0   # 打中的聲音晚幾秒：揮近戰時等武器揮到（arms.gd 的 punch）
func thud(k: String, vol: float, p: Vector2, r := 18.0) -> void: if not calm: Sfx.at(k, vol, p, r, 0.0, wait)   # 打中的聲音：不會在腳邊指方向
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
	for i in range(lobs.size() - 1, -1, -1):
		lobs[i].t -= dt
		if lobs[i].t > 0.0: continue
		var q: Dictionary = lobs.pop_at(i)
		if q.lv == lv: land(q)
	for i in range(lv.blazes.size() - 1, -1, -1):
		var z := lv.blazes[i]
		if z.tick(dt): scald(z)
		else: lv.blazes.pop_at(i).queue_free()
	singe(dt)
	for f in lv.foes: f.tick(dt, self)
	var s := me.needs.sleep   # 小睡是淺眠：有東西走近、或正在追你就醒；站著不動的不算
	if s.get("kind", "") == "nap" and lv.foes.any(func(f): return f.stirs(me)): me.needs.rise(true, "有東西靠近，你驚醒了。")

func in_chase() -> bool: return lv.foes.any(func(f): return not f.dead and f.state == "chase")
func aware() -> bool: return lv.foes.any(func(f): return not f.dead and f.state == "investigate" and f.at.distance_to(me.at) <= 20.0)

# ---------------- 聲音 ----------------
func noise(p: Vector2, r: float, src: Foe = null) -> void:   # 引來感染者
	for f in lv.foes: if not f.dead and f != src: f.hear(p, r)

func sound(k: String, vol: float, p: Vector2, r := 18.0, _delay := 0.0, rate := 0.0) -> void:   # 播給玩家聽；隔著牆就在腳邊指個大概方向
	if calm: return
	var quiet := Sfx.mute   # 快轉時只播撞門、破門聲
	if k in BANG: Sfx.mute = false
	Sfx.at(k, vol, p, r, rate, wait)
	Sfx.mute = quiet
	heard(k, p, r)
	if k in BANG and me.at.distance_to(p) <= Needs.d.rest.bangWake: me.needs.rise(true, "撞門的聲音把你吵醒了。")

func curtain() -> void:   # 死亡、全隊倒下的畫面出來時
	calm = true
	Sfx.still()

func groan(vol: float, p: Vector2) -> void:
	if calm: return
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
	if f.hp <= 0: downed(f)
	elif f.state != "chase": f.provoke(self)

func downed(f: Foe) -> void:
	f.die()
	if f.seen: say(f.say_name("倒下了。"), Color("c0b0a0"))
	me.stats.earn("kill:infected")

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

# ---------------- 投擲與地上的火（燃燒瓶照縱火客的火，src/enemies.js） ----------------
static func fly_time(from: Vector2, to: Vector2) -> float: return maxf(0.25, Items.d.blaze.fly * from.distance_to(to) / 10.0)
func foe_at(p: Vector2, r: float) -> Foe:   # 離這一點最近、身體碰得到的感染者；隔著牆、門、玻璃的不算
	var best: Foe
	for f in lv.foes: if not f.dead and f.at.distance_to(p) <= r + Foe.RADIUS and lv.reachable(p, f.at) and (best == null or f.at.distance_to(p) < best.at.distance_to(p)): best = f
	return best

func lob(id: String, from: Vector2, to: Vector2) -> void:   # 我丟出去
	fx.lob(id, from, to)
	share(["lob", id, from, to])
	launch(id, from, to, me)

func launch(id: String, from: Vector2, to: Vector2, by: Player) -> void: lobs.append({"id": id, "from": from, "to": to, "t": fly_time(from, to), "by": by, "lv": lv})

func land(q: Dictionary) -> void:   # 落地：聲音引來感染者、砸中的受傷、玻璃碎掉、燃燒瓶燒起來
	var x: Dictionary = Items.toss[q.id]
	var p: Vector2 = q.to
	var v: Vector2 = q.from.direction_to(p)
	var fire := x.has("fire")
	noise(p, x.noise)
	var f := foe_at(p, 0.3)
	if f: f.who = q.by
	if fire:
		sound("glass", 0.9, p, 28.0)
		sound("fire_on", 1.0, p, 28.0, 0.0, 0.55)   # 轟的一聲燒起來：點火聲放慢
		mark("glass", p)
		scald(lv.blaze_add(p))
		if f and not f.dead:   # 直接砸中：全身是火，站不穩，也知道是誰丟的
			if f.state != "chase": f.provoke(self)
			f.stag = Items.d.blaze.stag
	else:
		match q.id:
			"glassBottle": sound("glass", 0.8, p, 24.0)
			"tin": sound("casing", 1.0, p, 20.0, 0.0, 0.55)
			_: sound("thud", 0.5, p, 16.0, 0.0, 1.5)
		if f:
			var dm := randi_range(int(x.dmg[0]), int(x.dmg[1]))
			damage(f, dm, v)
			tell(q.by, "%s砸中%s。（-%d）" % [Items.title(q.id), f.label, dm], Color("ffd0a0"))
		if not x.has("keep"): mark("glass", p)
		else: place(lv, {"id": q.id, "n": 1, "mag": 0, "at": settle(p, q.from).snapped(Vector2(0.01, 0.01)), "st": []})
	var o := lv.glass_at(p, v)   # 是被窗戶、玻璃門擋下來的：砸破；空罐太輕，彈開
	if o.is_empty(): return
	if q.id != "tin": hit_glass(o)
	else: thud("glass_hit", 0.5, p, 14.0)

func settle(p: Vector2, from: Vector2) -> Vector2:   # 滾到撿得到的地方：不留在家具裡面
	for i in 40:
		var q := p + Vector2.from_angle(i * 2.4) * 0.04 * i
		if lv.roomy(q, 0.1) and lv.open_to(p, q): return q
	return from

func scald(z: Blaze) -> void:   # 站在火裡：馬上燒一次，之後每 3 秒一次；感染者身上會著火，離開以後還繼續燒
	var D: Dictionary = Items.d.blaze
	var first := z.t <= 0.0
	for f in lv.foes:
		if f.dead or not z.over(f.at): continue
		if f.burn <= 0.0: f.sear = 0.0
		f.burn = D.burnT
		if z.t < z.felt.get(f, 0.0): continue
		z.felt[f] = z.t + D.every
		scorch(f, randi_range(int(Items.toss.molotov.dmg[0]), int(Items.toss.molotov.dmg[1])) if first else int(D.dmg))
	for p: Player in [me] + others():
		if p.vit.dead or z.t < z.felt.get(p, 0.0) or not z.over(p.at): continue
		var again := z.felt.has(p)
		z.felt[p] = z.t + D.every
		p.vit.hurt(randi_range(int(Items.toss.molotov.dmg[0]), int(Items.toss.molotov.dmg[1])) if first else int(D.dmg), "燃燒瓶在你腳邊炸開，火舌捲上身。" if first else "火焰還在燒，你被燙傷了。" if again else "你踩進火裡。")

func singe(dt: float) -> void:   # 身上著火的感染者
	for f in lv.foes:
		if f.dead or f.burn <= 0.0: continue
		f.sear -= dt
		if f.sear <= 0.0:
			f.sear += 1.0
			scorch(f, int(Items.d.blaze.burn))
		if not f.dead: f.burn = f.burn - dt if f.burn > dt * 1.5 else 0.0

func scorch(f: Foe, dm: int) -> void:   # 被火燒：只扣血，不會被打退，也不會因此知道你在哪裡
	if f.dead: return
	f.hp -= dm
	if f.hp <= 0: downed(f)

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
