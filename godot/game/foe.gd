class_name Foe
extends Node3D
# 感染者：察覺、追人、撞門、撕咬、撲抱、嘶吼（規則與數字照 src/enemies.js；數字在 pack/foes.res，由舊版程式讀出來）。
# 傷害、門、聲音一律交給 Battle 結算，這裡只決定「牠要做什麼」。
const RADIUS := 0.22
const FEAST := RADIUS + Player.RADIUS + 0.16   # 離倒下的人這麼近就趴下去啃
const TOUCH := RADIUS * 2 - 0.02   # 兩隻靠到這麼近就互相推開
const DRESS := [[0x4a4a3e, 0x2a2a30], [0x6a2a24, 0x30302c], [0x3a4a5a, 0x222428], [0x8a8070, 0x3a3428], [0x2a3a2a, 0x2a2622], [0x7a7a80, 0x1a1a22]]   # 上衣、褲子
const SKILL := {
	"grab": {"name": "撲抱", "max": 1.4, "p": 0.3, "cd": 7.0, "wind": 0.5, "say": "張開雙臂撲了過來——"},
	"call": {"name": "嘶吼召集", "max": 8.0, "p": 0.25, "cd": 999.0, "wind": 0.9, "say": "仰起頭，喉嚨裡擠出長長的嘶吼——"},
}
const RUN := 1.45                 # 看得到人就跑，不會累（主人 2026-12-25 選）：比走路 0.95 快、比麥琪跑步 1.75 慢；看不到才慢回 t.run
const RUN_SAY := "看到人就會一路跑過來，看不到才慢下來。"
static var _d := {}
static var d: Dictionary:   # 用到才讀：轉檔前檔案還不存在
	get:
		if _d.is_empty(): _d = load("res://pack/foes.res").get_meta("d")
		return _d

var t: Dictionary = d.infected
var label: String = t.name
var at: Vector2
var dir := Vector2.from_angle(randf() * TAU)
var hp: int = int(t.hp)
var hp_max: int = int(t.hp)
var dead := false
var dead_t := 0.0
var state := "idle"             # idle 站著、wander 亂走、investigate 去查看、chase 追人
var variant := randi() % 2      # 1＝女性
var dress := randi() % DRESS.size()
var speed := 0.0
var pace := 0.0                 # 腳步慢慢加快，停下來就重新起步
var running := false
var cd := 0.0
var wind := 0.0                 # 揮抓前的蓄力
var stag := 0.0                 # 被打得站不穩
var push := 0.0                 # 下一步要被推開多遠（現在距離的幾倍）
var alert := 0.0
var sees := false
var lost := 0.0                 # 追人時多久沒看到
var tgt := Vector2.INF
var path := PackedVector2Array()
var path_t := 0.0
var think_t := randf() * 0.3
var force_a := 0.0
var stuck := 0.0
var wander_t := 0.0
var wander_stop := false
var groan_t := randf_range(2.0, 8.0)
var step_t := 0.0
var bash_t := 0.3
var bashing := false            # 這張畫面正對著門
var feeding := false            # 正趴在倒下的人身上啃（沒有活人可追的時候）
var gnaw_t := 0.9               # 離下一口幾秒；第一口等人倒到地上
var gnaw_a := 9.0               # 上一口過了幾秒（擺動作用）
var meal := 0.0                 # 啃了多久
var who: Player                 # 現在盯著誰（連線時是最近的那個人，見 host.gd）
var puppet := false             # 隊友的手機上：自己不決定、不動，照房主送來的走（obey、echo）
var net_at := Vector2.ZERO
var net_dir := Vector2.RIGHT
var net_v := 0.0
var net_t := 99.0               # 上一次收到是幾秒前
var skill := {}                 # {id, t, act, dir, dist, hold, bite}
var skill_cd := {}
var look_t := randf() * 0.1
var clear := false              # 和主角之間沒有遮擋（每 0.1 秒更新）
var seen := false               # 主角現在看得到牠
var burn := 0.0                 # 身上著火，還會燒幾秒；要扣多少由 Battle 算
var sear := 0.0                 # 離下一次扣血幾秒
var flames: Array[MeshInstance3D] = []
var rig: Rig

func _init(p := Vector2.ZERO, name_ := "") -> void:
	at = p
	if name_ != "": label = name_

func say_name(text: String) -> String: return label + text
func noticed(b: Battle) -> bool: return seen if who == b.me else at.distance_to(who.at) <= Fog.FAR and Fog.in_view(who.at, who.dir, at) and b.lv.los(who.at, at)   # 牠盯著的那個人看不看得到牠

func stirs(p: Player) -> bool: return not dead and at.distance_to(p.at) <= Needs.d.rest.napWake and (state == "chase" or speed > 0.05)   # 會不會吵醒小睡的人

# ---------------- 察覺 ----------------
func alert_to(p: Vector2) -> void:
	if dead or puppet or state == "chase": return
	state = "investigate"
	tgt = p + Vector2(randf_range(-1, 1), randf_range(-1, 1))
	path.clear()
	path_t = 0.0

func hear(p: Vector2, r: float) -> void: if at.distance_to(p) <= r * t.hear: alert_to(p)

func provoke(b: Battle) -> void:   # 發現你了
	if dead or puppet: return
	if who == null: who = b.prey(self)
	var first := state != "chase"
	state = "chase"
	tgt = who.at
	lost = 0.0
	alert = 1.0
	if not first: return
	if noticed(b): b.tell(who, say_name("發現你了。"), Ui.RED)
	b.groan(1.0, at)

func shoved() -> void:   # 被掙脫、推開
	stag = 0.9
	push = 0.6

func think(b: Battle, v: Vector2, l: float) -> void:
	var me := who
	var r: float = t.sight * (0.8 if state == "idle" else 1.4 if state == "chase" else 1.0)
	if b.lv.lit(me.at): r *= 1.5
	if me.light and -v.dot(me.dir) / l > 0.7: r = maxf(r, 13.0)   # 手電筒照著牠：很遠就看到
	if me.sneak or not me.needs.sleep.is_empty(): r *= 0.6   # 躺著睡覺的人跟潛行一樣不顯眼
	var vis := not me.vit.dead and l < r and (v.dot(dir) / l > -0.2 or l < 1.2) and b.lv.los(at, me.at)
	if vis:
		if state == "chase":
			tgt = me.at
			lost = 0.0
		else:
			alert += 0.25 * 3.5 * maxf(0.25, 1.3 - l / r)
			if alert >= 1.0: provoke(b)
			elif alert > 0.3: dir = v / l
	else:
		alert = maxf(0.0, alert - 0.08)
		if state == "chase" and me.vit.dead: tgt = me.at   # 人已經倒下：不再攻擊，走過去啃
		elif state == "chase":
			lost += 0.25
			if lost > 5.0: state = "investigate"
	sees = vis and state == "chase"
	if skill.is_empty() and stag <= 0.0 and wind <= 0.0 and sees: try_skill(b, v, l)
	if (state != "chase" and state != "investigate") or tgt == Vector2.INF: return
	var to := me.at if sees else tgt
	force_a = maxf(0.0, force_a - 0.25)
	if force_a <= 0.0 and b.lv.walk_clear(at, to, RADIUS * 0.9): path = [to]   # 直線走得過去才直衝；看得到但中間有家具，改成繞路
	else:
		path_t -= 0.25
		if path_t <= 0.0 or path.is_empty() or (path.size() == 1 and force_a <= 0.0):
			path_t = 0.75
			var p := b.lv.way(at, to)
			if not p.is_empty(): path = p
			elif force_a <= 0.0:
				path.clear()
				if state == "investigate": give_up()   # 走不到那裡：當作到了。舊版會一直站在原地，附近的床就永遠不能躺

# ---------------- 技能 ----------------
func try_skill(b: Battle, v: Vector2, l: float) -> void:
	var ids := SKILL.keys()
	ids.shuffle()
	for id: String in ids:
		var s: Dictionary = SKILL[id]
		if not skill_cd.has(id): skill_cd[id] = randf_range(1.5, 4.0)
		if skill_cd[id] > 0.0 or l > s.max or (id == "call" and not b.lv.foes.any(can_call)) or randf() > s.p: continue
		skill = {"id": id, "t": 0.0, "act": false, "dir": v / l, "dist": 0.0, "hold": false, "bite": 0.0}
		dir = v / l
		wind = 0.0
		if id == "call": b.sound("roar", 1.0, at, 30.0, 0.0, randf_range(0.9, 1.1))
		if l < 7.0 or noticed(b): b.tell(who, "%s%s【%s】" % [label, s.say, s.name], Color("ff9a6a"))
		return

func can_call(o: Foe) -> bool: return o != self and not o.dead and o.state != "chase" and o.at.distance_to(at) < 10.0

func run_skill(b: Battle, dt: float) -> void:
	var s := skill
	s.t += dt
	speed = 0.0
	if not s.act:
		dir = s.dir
		if s.t < SKILL[s.id].wind: return
		s.act = true
		s.t = 0.0
		if s.id == "call":
			var n := 0
			for o in b.lv.foes:
				if o == self or o.dead or o.at.distance_to(at) >= 10.0: continue
				o.alert_to(who.at)
				n += 1
			b.noise(at, 10.0, self)
			if n > 0: b.tell(who, "附近有 %d 隻感染者被嘶吼聲吸引過來。" % n, Ui.RED)
			return end_skill()
	if not s.hold:
		if lunge(b, dt): end_skill()
		return
	var vit := who.vit
	if vit.grab_by != self or vit.grab <= 0.0 or stag > 0.0:
		if vit.grab_by == self:
			vit.let_go()
			b.tell(who, "你掙脫了感染者。", Ui.OK)
		return end_skill()
	var v := who.at - at
	var l := maxf(v.length(), 1e-4)
	dir = v / l
	if l > 0.5: at = b.lv.move(at, v / l * (l - 0.45), RADIUS)
	s.bite -= dt
	if s.bite <= 0.0:
		s.bite = 0.8
		vit.hurt(randi_range(5, 8), "感染者死命往你脖子咬。")
		vit.add_infect(2.0)
		b.sound("bite", 0.8, at)

func lunge(b: Battle, dt: float) -> bool:   # 往前撲。回傳 true＝撲完了（沒抓到、撞到東西）
	var s := skill
	var was := at
	var step := 4.0 * dt
	at = b.lv.move(at, s.dir * step, RADIUS)
	s.dist += step
	speed = 4.0
	if who.at.distance_to(at) < RADIUS + Player.RADIUS + 0.15 and not who.vit.dead:
		s.hold = true
		s.bite = 0.7
		who.vit.seized(self)
		who.vit.hurt(randi_range(6, 9), "感染者撲上來死死抱住你！（左搖桿左右甩動掙脫，或直接開槍）")
		b.sound("bite", 1.0, at)
		return false
	return at.distance_to(was) < step * 0.35 or s.dist >= SKILL.grab.max

func end_skill() -> void:
	if skill.is_empty(): return
	skill_cd[skill.id] = SKILL[skill.id].cd
	cd = maxf(cd, 0.5)
	skill = {}

# ---------------- 每張畫面 ----------------
func tick(dt: float, b: Battle) -> void:
	look_t -= dt
	if look_t <= 0.0:
		look_t = 0.1
		var e := b.eye()
		clear = b.lv.los(e.at, at) if e.at.distance_to(at) <= Fog.FAR else false
		seen = clear and Fog.in_view(e.at, e.dir, at)
	if dead:
		dead_t += dt
		burn = clampf(burn - dt, 0.0, 4.0)   # 倒下以後身上的火再燒一下子
		return
	if puppet: return echo(dt, b)
	who = b.prey(self)
	var me := who
	for k: String in skill_cd: skill_cd[k] -= dt
	cd = maxf(0.0, cd - dt)
	stag = maxf(0.0, stag - dt)
	if push > 0.0:
		at = b.lv.move(at, (at - me.at) * push, RADIUS)
		push = 0.0
	var v := me.at - at
	var l := maxf(v.length(), 1e-4)
	think_t -= dt
	if think_t <= 0.0:
		think_t = 0.25
		think(b, v, l)
	var mv := Vector2.ZERO
	var spd := 0.0
	speed = 0.0
	bashing = false
	running = false
	feeding = false
	gnaw_a += dt
	if me.vit.dead:
		sees = false
		wind = 0.0
		if not skill.is_empty(): end_skill()
	else:
		gnaw_t = 0.9 + fmod(absf(at.x) * 7.3, 0.9)   # 每一隻錯開
		meal = 0.0
	if not skill.is_empty(): run_skill(b, dt)
	elif stag > 0.0: pass
	elif wind > 0.0:
		dir = v / l
		wind -= dt
		if wind <= 0.0: b.foe_bite(self, l)
	elif state == "chase" or state == "investigate":
		var o := door_ahead(b)
		if state == "chase" and me.vit.dead and (l < FEAST or l < 1.3 and b.lv.foes.filter(func(f): return f.feeding).size() >= 3) and b.lv.reachable(at, me.at):   # 圍上去的先啃，擠不進去的站在旁邊；隔著門、玻璃咬不到
			dir = v / l
			if l < FEAST: gnaw(b, dt)
		elif not o.is_empty(): work_door(b, o, dt)
		elif state == "chase" and sees and l < t.melee.reach and cd <= 0.0:
			wind = t.melee.wind
			b.sound(t.melee.snd, 0.8, at)
		else:
			mv = follow()
			running = state == "chase" and sees and mv != Vector2.ZERO
			spd = RUN if running else t.run if state == "chase" else t.walk
	elif state == "wander":
		wander_t -= dt
		if wander_t <= 0.0:
			wander_t = randf_range(2.0, 5.0)
			dir = Vector2.from_angle(randf() * TAU)
			wander_stop = randf() < 0.35
		if not wander_stop:
			mv = dir
			spd = t.walk * 0.6
	pace = move_toward(pace, spd, dt * 3.0) if mv != Vector2.ZERO else 0.0
	if mv != Vector2.ZERO: walk(b, mv, pace, dt)
	steps(dt, b)
	crowd(b, v, l)
	at = b.lv.collide(at, RADIUS)
	if state == "chase" and not me.vit.dead:
		groan_t -= dt
		if groan_t <= 0.0:
			groan_t = randf_range(3.0, 7.0)
			b.groan(0.7, at)

func steps(dt: float, b: Battle) -> void:
	if speed <= 0.3: return
	if visible and rig:   # 看得到：腳落地才有聲音（rig.gd 的 go）
		if not rig.trod: return
		rig.trod = false
	else:   # 看不到，沒有在擺動作：用同樣的快慢
		step_t -= dt * Rig.beat(speed, running)
		if step_t > 0.0: return
		step_t = 1.0
	b.sound("zstep", 0.6 if running else 0.4, at, d.step.run if speed > t.walk * d.step.runK else d.step.walk)

func follow() -> Vector2:
	if path.is_empty(): return Vector2.ZERO
	var v := path[0] - at
	if v.length() >= 0.2: return v.normalized()
	path.remove_at(0)
	if path.is_empty() and state == "investigate": give_up()
	return Vector2.ZERO

func give_up() -> void:   # 到了，沒找到人：在附近晃
	state = "wander"
	wander_t = 3.0

func walk(b: Battle, mv: Vector2, spd: float, dt: float) -> void:
	var was := at
	if dir.dot(mv) < -0.99: dir = dir.rotated(0.15)   # 要去的地方在正背後：先偏一點，不然前後抵消，轉不過來
	dir += (mv - dir) * minf(1.0, dt * 6.0)
	dir = dir.normalized() if dir.length() > 0.001 else mv
	at = b.lv.move(at, dir * spd * dt, RADIUS)
	var moved := at.distance_to(was)
	speed = moved / dt
	if moved >= spd * dt * 0.3:
		stuck = 0.0
		return
	if state == "wander":
		wander_t = 0.0
		return
	stuck += dt
	if stuck > 0.4:   # 卡住了：接下來 2 秒強制繞路
		stuck = 0.0
		force_a = 2.0
		path_t = 0.0
		var p := b.lv.way(at, who.at if sees or tgt == Vector2.INF else tgt)
		if not p.is_empty(): path = p

func crowd(b: Battle, v: Vector2, l: float) -> void:   # 不和別隻、主角疊在一起
	for o in b.lv.foes:
		if o == self or o.dead: continue
		var q := at - o.at
		var n := q.length()
		if n < TOUCH and n > 1e-4:
			at += q / n * (TOUCH - n) / 2.0
	var mn := RADIUS + Player.RADIUS - 0.04
	if l < mn: at -= v / l * (mn - l)
	for p in b.others():
		var n := p.at.distance_to(at)
		if p != who and n < mn and n > 1e-4: at -= at.direction_to(p.at) * (mn - n)

func gnaw(b: Battle, dt: float) -> void:   # 啃：一口一口，啃夠了就不再出聲
	feeding = true
	meal += dt
	gnaw_t -= dt
	if gnaw_t > 0.0 or meal > 12.0: return
	gnaw_t = randf_range(1.7, 2.6)
	gnaw_a = 0.0
	b.sound("gnaw", 0.8, at, 12.0)

# ---------------- 撞門 ----------------
func door_ahead(b: Battle) -> Dictionary:
	var to := path[0] if not path.is_empty() else who.at if sees else tgt
	if to == Vector2.INF: return {}
	var v := (to - at).normalized()
	for k: float in [0.35, 0.7]:
		var o := b.lv.shut_door_at(at + v * k)
		if not o.is_empty(): return {} if Level.shut_for_good(o) else o
	return {}

func work_door(b: Battle, o: Dictionary, dt: float) -> void:
	dir = (o.at - at).normalized()
	bashing = true
	bash_t -= dt
	if bash_t > 0.0: return
	bash_t = d.bash.cd
	b.foe_bash(self, o)

func next_blow() -> float: return wind if wind > 0.0 else skill.bite if skill.get("hold", false) else bash_t if bashing else 9.0   # 還有幾秒打到人、咬下去、撞到門（只用來擺動作）

func die() -> void:
	dead = true
	dead_t = 0.0
	speed = 0.0
	wind = 0.0
	state = "idle"
	sees = false
	skill = {}

# ---------------- 連線：房主把每一隻縮成 6 個整數，隊友照著做 ----------------
const STATES := ["idle", "wander", "investigate", "chase"]
func brief() -> PackedInt32Array:
	return [roundi(at.x * 100), roundi(at.y * 100), roundi(dir.angle() * 1000), roundi(speed * 100), hp, STATES.find(state) | int(running) << 2 | int(wind > 0.0 or not skill.is_empty()) << 3 | int(stag > 0.0) << 4 | int(dead) << 5 | int(burn > 0.0) << 6]

func obey(a: PackedInt32Array, k: int, b: Battle) -> void:
	if dead: return
	net_at = Vector2(a[k], a[k + 1]) / 100.0
	net_dir = Vector2.from_angle(a[k + 2] / 1000.0)
	net_v = a[k + 3] / 100.0
	net_t = 0.0
	hp = mini(hp, a[k + 4])   # 只會變少：自己剛打的那一下，房主可能還沒收到
	var f := a[k + 5]
	state = STATES[f & 3]
	running = f & 4 > 0
	wind = 0.25 if f & 8 > 0 else minf(wind, 0.04)   # 房主那邊剛打出去：馬上接著打
	stag = 0.25 if f & 16 > 0 else 0.0
	burn = 1.0 if f & 64 > 0 else 0.0
	if f & 32 == 0: return
	at = net_at
	die()
	if seen: b.say(say_name("倒下了。"), Color("c0b0a0"))

func echo(dt: float, b: Battle) -> void:   # 兩包之間照原本的方向繼續走，新的到了再慢慢靠過去
	net_t += dt
	if net_t < 0.6: net_at = b.lv.move(net_at, net_dir * net_v * dt, RADIUS)
	var v := net_at - at
	at = net_at if v.length() > 2.0 else at + v * minf(1.0, dt * 10.0)
	speed = net_v if net_t < 0.6 else 0.0
	wind = maxf(0.0, wind - dt)
	stag = maxf(0.0, stag - dt)
	burn = maxf(0.0, burn - dt)
	gnaw_a += dt
	feeding = state == "chase" and speed < 0.1 and b.me.vit.dead and b.others().is_empty() and at.distance_to(b.me.at) < FEAST and b.lv.reachable(at, b.me.at)
	bash_t -= dt
	bashing = bash_t > 0.0 and speed < 0.3   # 隊友的手機：聽到撞門聲才知道牠在撞（guest.gd），之後照同樣的間隔
	dir = Vector2.from_angle(lerp_angle(dir.angle(), net_dir.angle(), minf(1.0, dt * 10.0)))
	steps(dt, b)

# ---------------- 畫面 ----------------
func show_body(dt: float) -> void:
	visible = seen or dead   # 屍體留在看過的地方（沒看過的地方由迷霧蓋住）
	position = Vector3(at.x, 0, at.y)
	if not visible: return
	build()
	rotation.y = atan2(dir.x, dir.y)
	rig.foe_tick(dt, self)
	if burn <= 0.0 and flames.is_empty(): return
	if flames.is_empty():   # 身上的火：胸口、肩膀、腿
		for q: Vector3 in [Vector3(0.02, 0.78, 0.06), Vector3(-0.08, 0.62, -0.04), Vector3(0.06, 0.4, 0.02)]:
			flames.append(Blaze.tongue(q, 0.62))
			add_child(flames[-1])
	for i in flames.size():
		var m := flames[i]
		m.visible = burn > 0.0
		m.global_basis = View.FACING.scaled(Vector3.ONE * 0.62)
		if dead: m.position = m.position.lerp(Vector3(0.0, 0.2, -0.75 + i * 0.35), minf(1.0, dt * 4.0))   # 往後倒，火跟著到地上

func build() -> void:   # 載入時先建好，第一次看到才不會頓一下
	if rig: return
	rig = Rig.new("female_b" if variant == 1 else "male_a", DRESS[dress])
	add_child(rig)
	if dead: rig.lie_down()

# ---------------- 存檔 ----------------
func pack() -> Array: return ["infected", snappedf(at.x, 0.01), snappedf(at.y, 0.01), hp, 1 if dead else 0, variant, dress, label, state, snappedf(dir.x, 0.01), snappedf(dir.y, 0.01)]

static func unpack(a: Array) -> Foe:   # 正在追、正在查看的：讀回來從頭開始（躺下時附近本來就不能有察覺到你的）
	var f := Foe.new(Vector2(a[1], a[2]), a[7])
	f.hp = int(a[3])
	f.variant = int(a[5])
	f.dress = int(a[6]) % DRESS.size()
	f.state = a[8] if a[8] in ["idle", "wander"] else "idle"
	f.dir = Vector2(a[9], a[10])
	if f.dir.length() < 0.1: f.dir = Vector2.RIGHT
	if int(a[4]) == 1:
		f.die()
		f.dead_t = 99.0
	return f
