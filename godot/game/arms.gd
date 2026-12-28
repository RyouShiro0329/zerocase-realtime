class_name Arms
extends RefCounted
# 主角手上的東西：瞄準、開槍、換彈、換手、揮近戰、投擲（規則照 src/main.js 的射擊與近戰）。打中什麼、扣多少由 Battle 結算。
# 瞄準進度 t（秒）和瞄準線寬度是同一件事：0＝腰射，full()＝合完（這一槍打中鎖定的目標必定爆頭），負的＝移動中比腰射還寬。
# 弓弩（cls 是 bow）：搭箭、上弦的時候不能瞄準，射完一箭從頭來；弓和彈弓（draw）沒拉滿就放開＝慢慢放回去，箭不會射出去。
# 弦拉了多少（pull）跟著瞄準進度一起走，只有換目標時不一樣：準度退一半，弦還是拉著。
# 卡彈（機率在 jam.gd）：卡住時「裝填」變成「檢查」→「排除」，可以邊走邊做。
signal said(text: String, col: Color)
signal acted                    # 開槍、揮擊：翻找到一半的事停下來
signal broke                    # 手上的近戰武器耐久用完了（loot.gd 處理）
const STRIKE := 0.08             # 揮下去到打中幾秒：聲音、動作（rig.gd）都對這一刻
var bag: Bag
var me: Player
var b: Battle
var on := false                 # 右搖桿按著
var ready_ := false             # 推得夠遠：放開就會開槍（拖回中間放開＝取消）
var stick := Vector2.RIGHT      # 搖桿指的方向
var dir := Vector2.RIGHT        # 實際瞄的方向（有鎖定就對準目標）
var t := 0.0
var pull := 0.0                 # 弓、彈弓的弦拉了多久（秒），full()＝拉滿
var tgt: Foe
var prev: Foe                   # 上次放開時鎖定的
var shot_tgt: Foe
var cyc := 0.0                  # 拉槍機、兩槍之間
var burst := 0
var burst_t := 0.0
var swap := 0.0
var rel := 0.0                  # 裝填了多久；0＝沒在裝
var fix := {}                   # 正在檢查或排除卡彈 {k: "inspect"/"clear", t, dur}
var rack := 0.0                 # 這次拉槍機、拉泵總共幾秒；0＝沒在拉（只給動作和聲音用，能不能開槍看 cyc）
var rack_t := 0.0               # 還剩幾秒
var voice: AudioStreamPlayer    # 換彈匣的聲音：中斷時要停掉
var tape: AudioStream
var punch_cd := 0.0
var punch_t := 0.0
var creak := false              # 這次拉弓的聲音播過了
var push := 0.0                 # 右搖桿推了多少 0～1：投擲物丟多遠
var last_off := 0.0             # 最近一槍偏了多少、有沒有爆頭（測試會讀）
var last_head := false
var roll := Jam.roll            # 測試可以換成固定的結果

func say(text: String, col := Ui.INK) -> void: said.emit(text, col)

# ---------------- 數字 ----------------
func w() -> Dictionary: return Items.wpn[bag.firearm] if bag.hand == "gun" and bag.firearm != "" else {}
func m() -> Dictionary: return Items.melee[bag.melee]
func mag() -> int: return bag.mags.get(bag.firearm, 0)
func hip() -> float:   # 改裝讓腰射變窄的倍率
	var k := 1.0
	for p: String in bag.mods.get(bag.firearm, {}).values(): k *= Items.part[p].get("hip", 1.0) if Items.part.has(p) else 1.0
	return k
func slope(g: Dictionary) -> float: return (g.spread[0] - g.spread[1]) / me.stats.aim_time(g)   # 每秒縮多少半角
func full(g: Dictionary) -> float: return (g.spread[0] * hip() - g.spread[1]) / slope(g)
func widest(g: Dictionary) -> float: return -Foe.d.aim.move * hip() / slope(g)
func spread(g: Dictionary) -> float: return ((0.06 if me.vit.limb == "arm" else 0.0) + g.spread[0] * hip() - slope(g) * clampf(t, widest(g), full(g))) * me.needs.spread()   # 越累越寬
func tight(g: Dictionary) -> float: return clampf(t / full(g), 0.0, 1.0)   # 瞄準線合起了幾成
func taut(g: Dictionary) -> float: return clampf(pull / full(g), 0.0, 1.0)   # 弦拉開了幾成
func reload_time(g: Dictionary) -> float: return me.stats.reload(g) * (1.4 if me.vit.limb == "arm" else 1.0) * me.needs.slow()
func jammed() -> Dictionary: return bag.jam.get(bag.firearm, {}) if bag.hand == "gun" else {}

# ---------------- 瞄準 ----------------
func aim(held: bool, v: Vector2, far: bool) -> void:   # 每張畫面：held 按著右搖桿、v 方向（零＝還沒推）、far 推得夠遠
	if held and not on:
		stick = me.dir
	elif on and not held: release()
	on = held
	ready_ = far
	if not on: return
	if v != Vector2.ZERO:
		stick = v.normalized()
		push = minf(1.0, v.length())
	retarget(pick() if bag.hand != "throw" else spot())
	dir = me.at.direction_to(tgt.at) if tgt else stick

func release() -> void:   # 放開或中斷：進度不歸零，慢慢退回去
	on = false
	if tgt: prev = tgt
	tgt = null

func pick() -> Foe:   # 搖桿大致指著的感染者。近戰不鎖定：照搖桿方向揮
	var g := w()
	if g.is_empty(): return null
	var best: Foe
	var bs := INF
	for f in b.lv.foes:
		if f.dead or not f.seen or not f.clear: continue
		var v := f.at - me.at
		var l := v.length()
		if l > g.range * 1.4 or l < 0.05: continue
		var a := absf(stick.angle_to(v))
		if a > (0.6 if f == tgt else 0.4) + minf(0.4, 0.6 / l): continue   # 已鎖定的比較黏；近的角度放寬
		if a + l * 0.03 < bs:
			bs = a + l * 0.03
			best = f
	return best

func retarget(f: Foe) -> void:   # 換成別的目標：準度退一半（弦不會鬆）
	if f == tgt: return
	var was := tgt if tgt else prev
	if is_instance_valid(was) and f and f != was and t > 0.0: t *= 0.5
	tgt = f
	if f: prev = null

# ---------------- 開槍 ----------------
func fire() -> void:   # 右搖桿放開。被抱住時還是可以開槍
	if me.vit.dead or not me.vit.doing.is_empty() or not me.needs.sleep.is_empty(): return
	if bag.hand == "melee": return punch()
	if bag.hand == "throw": return toss()
	var g := w()
	if g.is_empty() or cyc > 0.0 or swap > 0.0 or burst > 0 or not fix.is_empty(): return
	var j := jammed()
	if not j.is_empty():
		say("槍卡住了（%s），按「排除」。" % Jam.kind[j.k].name if j.known else "槍卡住了，按「檢查」看是哪裡卡住。", Ui.WARN)
		Sfx.play("dryfire", 0.8)
		return
	if rel > 0.0:
		if g.reload != "single" or mag() <= 0: return
		rel = 0.0   # 一發一發裝的：隨時可以停下來打
	if mag() <= 0:
		var bow: bool = g.cls == "bow"
		var what := Items.title(g.ammo) if bow else "子彈"
		say("沒%s了，先%s。" % [what, g.get("nock", "裝填")] if bag.count(g.ammo) > 0 else "沒%s了，背包裡也沒有%s。" % [what, "" if bow else "這種彈藥"], Ui.WARN)
		if not bow: Sfx.play("dryfire", 0.8)
		return
	if g.has("draw") and pull < full(g): return say("還沒拉滿，慢慢放回去了。", Ui.MUTED)
	burst = int(g.burst) if g.mode == "burst" else 1
	burst_t = 0.0
	shot_tgt = tgt

func shoot() -> void:
	var g := w()
	if g.is_empty() or mag() <= 0 or not jammed().is_empty():
		burst = 0
		Sfx.play("dryfire", 0.7)
		return
	acted.emit()
	var id := bag.firearm
	var c := bag.state(id)
	var bad: String = roll.call(g, c[0], bag.heat.get(id, 0.0))
	if bad == "misfire":
		burst = 0
		cyc = 0.25
		Sfx.play("dryfire", 0.9)
		if not g.has("revolver"): return stuck(bad)
		bag.mags[id] = mag() - 1   # 左輪：再扣一次扳機就轉到下一發，不用排除
		return say("喀——這發沒有擊發。再扣一次扳機，彈巢會轉到下一發。", Ui.WARN)
	bag.mags[id] = mag() - 1
	burst -= 1
	c[0] = maxf(0.0, c[0] - g.rec * Jam.d.wear)   # 每開一發照後座力磨損、變燙
	bag.heat[id] = minf(1.0, bag.heat.get(id, 0.0) + g.heat)
	var st := shot_tgt if is_instance_valid(shot_tgt) and not shot_tgt.dead and b.lv.los(me.at, shot_tgt.at) else null
	if st: dir = me.at.direction_to(st.at)
	var done := t >= full(g)
	last_off = randf_range(-1.0, 1.0) * spread(g)   # 子彈在兩條瞄準線之間平均分布
	var v := dir.rotated(last_off)
	Sfx.play(g.fire, 1.0 if g.cls != "bow" else 0.5)
	if g.has("shell"): Sfx.play(g.shell, 0.5, (g.get("cycDelay", 0.0) + 0.15 if g.has("cyc") else 0.0) + 0.45 + randf() * 0.12)   # 彈殼從胸口高的地方往上彈再掉到地上，大約半秒；手動槍機要拉開才會掉
	if not g.has("fly"): b.fx.muzzle(b.lv, me.at, v)
	var ends := PackedVector2Array()
	var hits := {}
	var things := []   # [東西, 傷害]
	for k in int(g.pel):
		var a := v.rotated(randf_range(-1.0, 1.0) * g.get("pelSpread", 0.0) if g.pel > 1 else 0.0)
		var skip := []
		var h := {}
		for q in int(g.get("pen", 1)):
			h = b.ray(me.at, a, g.range * 1.3, skip)
			if h.foe == null: break
			hits[h.foe] = hits.get(h.foe, 0.0) + randi_range(int(g.dmg[0]), int(g.dmg[1])) * (0.55 if h.t > g.range else 1.0)
			skip.append(h.foe)
		for o in b.lv.glass_on(me.at, h.at): if not things.any(func(x): return is_same(x[0], o)): things.append([o, 0.0])
		var o := b.lv.shut_door_at(h.at + a * 0.03) if h.foe == null else {}
		if not o.is_empty() and not o.glass:
			var dm := randi_range(int(g.dmg[0]), int(g.dmg[1])) * (0.65 if g.pel > 1 else 0.5)
			var i := things.find_custom(func(x): return is_same(x[0], o))
			if i < 0: things.append([o, dm])
			else: things[i][1] += dm
		b.fx.tracer(me.at + a * 0.4, h.at, g.get("fly", 0.0))
		ends.append(h.at)
	b.share(["shot", id, me.at, v, ends])
	for x: Array in things:
		if x[1] == 0.0: b.hit_glass(x[0])
		else: b.hit_door(x[0], x[1])
	last_head = false
	for f: Foe in hits:
		var head: bool = g.pel == 1 and done and f == st   # 爆頭不擲骰：合完才開槍、打中鎖定的那一隻才算
		var dm := roundi(hits[f] * (2.0 if head else 1.0))
		if head: last_head = true
		b.damage(f, dm, me.at.direction_to(f.at), head)
		say("爆頭。%s%s。（-%d）" % [f.label, "直接倒下" if f.dead else "晃了一下", dm] if head else "命中%s。（-%d）" % [f.label, dm], Color("ffd0a0"))
	b.noise(me.at, g.noise)
	var kick := me.stats.recoil(g)   # 後座：瞄準線張開一段，鏡頭跟著震
	t = maxf(widest(g), minf(t, full(g) if g.cls != "bow" else 0.0) - Foe.d.rec.kick * kick / slope(g))   # 弓弩沒有後座，從頭瞄
	pull = 0.0
	b.fx.shake(minf(Foe.d.rec.shakeMax, Foe.d.rec.shake * kick))
	if bad != "": return stuck(bad)   # 這發打出去了，但下一發卡住
	if burst > 0: burst_t = g.bi
	else:
		cyc = me.stats.cycle(g)
		if g.has("cyc"):
			rack = cyc
			rack_t = cyc
			var k: float = g.cycle / cyc   # 動作快，聲音也跟著快
			Sfx.soon(maxf(0.01, g.get("cycDelay", 0.0) / k - Sfx.lag()), func(): if rack > 0.0: Sfx.play(g.cyc, 0.8, 0.0, clampf(k, 0.8, 1.35)))

# ---------------- 卡彈 ----------------
func stuck(k: String) -> void:
	var known: bool = me.stats.pt("int") >= Jam.d.skipInt or w().has("dud")   # 智力夠高，或只有一種可能：一看就知道卡在哪裡
	bag.jam[bag.firearm] = {"k": k, "known": known}
	burst = 0
	rel = 0.0
	say("槍卡住了：%s。按「排除」。" % Jam.kind[k].name if known else "槍卡住了！按「檢查」看是哪裡卡住。", Ui.RED)

func clear_jam() -> void:   # 先檢查、再排除
	var j := jammed()
	if j.is_empty() or not fix.is_empty() or swap > 0.0 or me.busy(): return
	var big: bool = Jam.kind[j.k].major > 0
	var sec: float = (Jam.d.inspectT if not j.known else Jam.d.majorT if big else Jam.d.minorT) * me.stats.quick("int") * me.needs.slow()
	rel = 0.0
	burst = 0
	fix = {"k": "clear" if j.known else "inspect", "t": sec, "dur": sec}
	if j.known and big: sound_work(w().rl, 0.7, sec)
	else: Sfx.play("click", 0.7)
	say("你低頭檢查槍膛……" if not j.known else w().said[1] if w().has("said") else "你拔掉彈匣，清空槍膛……" if big else "你用力拉了一下槍機……")

func fixed() -> void:
	var j := jammed()
	var was: String = fix.k
	fix = {}
	if j.is_empty(): return
	var m: Dictionary = Jam.kind[j.k]
	if was == "inspect":
		j.known = true
		return say("%s：%s" % [m.name, m.tip], Ui.WARN)
	bag.jam.erase(bag.firearm)
	if m.lose > 0 and mag() > 0: bag.mags[bag.firearm] = mag() - 1
	if w().has("cyc"): slam(w())
	else: Sfx.play("equip", 0.7)
	say("排除了。退掉一發子彈。（槍內 %d 發）" % mag() if m.lose > 0 else "排除了，槍可以用了。", Ui.OK)
	me.stats.earn("jam")

# ---------------- 換彈、換手 ----------------
func reload() -> void:
	if not jammed().is_empty(): return clear_jam()
	var g := w()
	if g.is_empty() or me.vit.dead or not me.vit.doing.is_empty() or rel > 0.0 or swap > 0.0 or not fix.is_empty() or mag() >= int(g.cap): return
	if bag.count(g.ammo) == 0: return say("背包裡沒有%s。" % Items.title(g.ammo), Ui.WARN)
	rel = 0.001
	burst = 0
	if g.has("rl") and g.reload == "mag":
		sound_work(g.rl, 0.9, reload_time(g))
	elif g.has("rl"): Sfx.play(g.rl, 0.9 if g.cls != "bow" else 0.5)
	if g.has("draw"): return   # 搭箭很快、每一箭都要，不用每次說
	if g.has("said"): say(g.said[0])
	elif g.reload == "mag": say("你換上新的彈匣。")
	else: say("你一發一發把霰彈塞進管狀彈倉。" if g.mode == "pump" else "你一顆一顆把子彈壓進彈倉。")

func sound_work(k: String, vol: float, sec: float) -> void:   # 換彈匣的聲音：跟動作一起做完，中斷就跟著停
	voice = Sfx.fit(k, vol, sec)
	tape = voice.stream if voice else null

func slam(g: Dictionary) -> void:   # 裝完、排除完，拉一下槍機
	rack = g.cycle
	rack_t = g.cycle - g.get("cycDelay", 0.0)
	Sfx.play(g.cyc, 0.7)

func reload_tick(dt: float) -> void:
	var g := w()
	if g.is_empty():
		rel = 0.0
		return
	rel += dt
	if rel < reload_time(g): return
	if g.reload == "mag":
		bag.mags[bag.firearm] = mag() + bag.take(g.ammo, int(g.cap) - mag())
		rel = 0.0
		return
	rel = 0.001
	if mag() < int(g.cap) and bag.take(g.ammo, 1) > 0:
		bag.mags[bag.firearm] = mag() + 1
		if g.has("rlEach"): Sfx.play(g.rlEach, 0.75)
	if mag() >= int(g.cap) or bag.count(g.ammo) == 0:
		rel = 0.0
		if g.has("cyc"): slam(g)
		else: Sfx.play(g.rlEnd, 0.7)

func hands() -> Array[String]:   # 切換鈕輪得到哪些：槍、近戰、投擲物（從背包拿到手上的才算）
	var a: Array[String] = ["melee"]
	if bag.firearm != "": a.push_front("gun")
	if bag.toss != "": a.append("throw")
	return a

func swap_hand(to := "") -> void:   # to：直接換成這一個（裝備頁）；沒寫就換下一個
	if me.busy() or me.vit.free > 0.0: return
	var a := hands()
	if a.size() == 1: return say("你沒有槍。", Ui.MUTED)
	if to == "": to = a[(a.find(bag.hand) + 1) % a.size()]
	if to == bag.hand or not to in a: return
	if to == "throw": bag.was = bag.hand
	bag.hand = to
	drawn(0.5)
	Sfx.play("equip", 0.7)
	say("你改用拳頭。" if bag.held() == "fists" else "你%s%s。" % ["改用" if to == "melee" else "拿起", Items.title(bag.held())])

func drop_work() -> void:   # 裝填、排除到一半的停下來
	if rel > 0.0 or not fix.is_empty(): Sfx.hush(voice, tape)
	tape = null
	rel = 0.0
	fix = {}
	burst = 0

func drawn(sec: float) -> void:   # 手上換了東西：手上的動作全部重來
	drop_work()
	cyc = 0.0
	t = 0.0
	pull = 0.0
	swap = me.stats.swap(sec, Items.wpn.get(bag.firearm, {})) * me.needs.slow()

# ---------------- 近戰 ----------------
func punch() -> void:
	if me.vit.grab > 0.0: return me.vit.struggle()   # 被抱住時揮不開，只能掙扎
	var x := m()
	if me.busy() or punch_cd > 0.0 or swap > 0.0 or me.stamina < x.st: return
	if on: me.dir = dir
	acted.emit()
	punch_cd = me.stats.melee_cd(x)
	punch_t = 0.3
	me.stamina -= x.st
	me.needs.swing()
	var hits := Battle.swing(x, me.at, me.dir, b.lv.foes, func(f): return b.lv.reachable(me.at, f.at))
	b.wait = maxf(0.0, STRIKE - Sfx.lag())   # 打中的聲音等武器真的揮到
	if hits.is_empty(): Sfx.play("whoosh", 0.6, b.wait * 0.4)
	else: Sfx.play(x.snd, 1.0, b.wait)
	b.share(["swing", x.snd if not hits.is_empty() else "whoosh", me.at])
	var base := randi_range(int(x.dmg[0]), int(x.dmg[1])) * me.stats.melee_dmg(x) * me.needs.melee()   # 餓壞了：傷害、打退都少一成
	for h: Array in hits:
		var dm := roundi(base * h[1])
		var k: float = h[1] * me.stats.melee_push(x) * me.needs.melee()
		b.damage(h[0], dm, me.dir, false, x.stag * k, 0.4 * k)
		say("%s%s身上。（-%d）" % [x.verb, h[0].label, dm], Color("ffd0a0"))
	if smash(x, base) if hits.is_empty() else true: wear()
	b.wait = 0.0
	b.noise(me.at, 3.5)

func wear() -> void:   # 打中東西才扣耐久，一揮打中幾隻都只扣 1
	var it := bag.blade()
	if not it.has("d"): return
	it.d -= 1
	if it.d <= 0: broke.emit()
	elif it.d == Items.dur(it.id) / 5: say("%s快壞了。（耐久 %s）" % [Items.title(it.id), Items.wear(it.id, it.d)], Ui.WARN)

func smash(x: Dictionary, base: float) -> bool:   # 沒打到人：砸前面的窗戶或關著的門。回傳有沒有砸到東西
	var r := 0.2
	while r <= x.reach + 0.15:
		var p := me.at + me.dir * r
		var o := b.lv.shut_door_at(p)
		if not o.is_empty():
			b.hit_door(o, 99.0 if o.glass else base * x.get("door", Items.d.door))
			return true
		var q: Dictionary = b.lv.panes.get(b.lv.cell(floori(p.x), floori(p.y)), {})
		if not q.is_empty() and not q.broken:
			b.hit_pane(q, 99.0)
			return true
		if b.lv.opaque(p): return false
		r += 0.05
	return false

# ---------------- 投擲：搖桿推得越遠丟得越遠，附近有看得到的感染者就對準牠 ----------------
const NEAR := 1.5   # 最近丟到多遠
func far() -> float: return Items.toss[bag.toss].range * me.stats.up("str")
func want() -> Vector2: return me.at + stick * lerpf(NEAR, far(), clampf(inverse_lerp(Pad.FIRE, 1.0, push), 0.0, 1.0))   # 搖桿指的地方

func spot() -> Foe:
	if bag.toss == "": return null
	var p := want()
	var best: Foe
	var bs := INF
	for f in b.lv.foes:
		if f.dead or not f.seen or not f.clear or f.at.distance_to(me.at) > far(): continue
		var v := (f.at - p).rotated(-stick.angle())
		var l := Vector2(v.x / 2.2, v.y / 0.9).length()   # 搖桿推多遠很難推準：遠近放寬，左右嚴一點；已經對準的比較黏
		if l > (1.35 if f == tgt else 1.0) or l > bs or not b.lv.open_to(me.at, f.at): continue
		best = f
		bs = l
	return best

func landing() -> Vector2:   # 會落在哪裡；對準感染者時照牠走的方向抓提前量
	var p := want()
	if tgt:
		p = tgt.at + tgt.dir * tgt.speed * Battle.fly_time(me.at, tgt.at)
		p = me.at + (p - me.at).limit_length(far())
	return b.lv.fling(me.at, p)

func toss() -> void:
	if me.vit.grab > 0.0: return me.vit.struggle()
	var id := bag.toss
	if me.busy() or cyc > 0.0 or swap > 0.0 or bag.count(id) == 0: return
	var p := landing()
	if on: me.dir = me.at.direction_to(p) if p.distance_to(me.at) > 0.05 else dir
	acted.emit()
	bag.take(id)
	cyc = Items.toss[id].cd * me.needs.slow()
	punch_t = 0.3
	Sfx.play("whoosh", 0.8, maxf(0.0, STRIKE - Sfx.lag()) * 0.4)
	b.lob(id, me.at, p)

# ---------------- 每張畫面 ----------------
func settle(g: Dictionary, x: float, dt: float) -> float:   # 移動時勻速張到最寬；站著瞄準勻速縮；沒在瞄準就退回腰射
	var cap := full(g)
	var lo := widest(g)
	var free: bool = g.cls != "bow" or mag() > 0 and rel <= 0.0
	if me.speed > 0.05: return maxf(lo, minf(x, cap) - dt * (cap - lo) / Foe.d.aim.open)
	if on and free: return minf(cap, x + dt / me.needs.slow())
	if x < 0.0: return minf(0.0, x + dt)
	return maxf(0.0, x - dt * cap / Foe.d.aim.drop) if burst <= 0 else x

func tick(dt: float) -> void:
	punch_cd = maxf(0.0, punch_cd - dt)
	punch_t = maxf(0.0, punch_t - dt)
	cyc = maxf(0.0, cyc - dt)
	rack_t = maxf(0.0, rack_t - dt)
	if rack_t <= 0.0: rack = 0.0
	swap = maxf(0.0, swap - dt)
	for id: String in bag.heat: bag.heat[id] = maxf(0.0, bag.heat[id] - Jam.d.cool * dt)
	if bag.toss != "" and cyc <= 0.0 and bag.count(bag.toss) == 0:   # 丟完了（或放到地上了）：換回原本拿的
		var mine := bag.hand == "throw"
		bag.unequip("throw")
		if mine: drawn(0.3)
	if me.vit.dead: drop_work()   # 倒下了：手上的事和聲音都停
	if not fix.is_empty():
		fix.t -= dt
		if fix.t <= 0.0: fixed()
	var g := w()
	if g.is_empty():
		t = 0.0
		pull = 0.0
	else:
		t = settle(g, t, dt)
		pull = settle(g, pull, dt) if g.has("draw") else 0.0
	if burst > 0:
		burst_t -= dt
		if burst_t <= 0.0: shoot()
	if g.has("pull") and pull > 0.0 and on and not creak: Sfx.play(g.pull, 0.4)
	creak = pull > 0.0 and (on or creak)
	if g.has("draw") and mag() <= 0 and cyc <= 0.0 and rel <= 0.0 and bag.count(g.ammo) > 0 and not me.busy(): reload()   # 弓、彈弓射完自己搭下一發
	if rel > 0.0: reload_tick(dt)
