class_name Chore
extends RefCounted
# 要停下來做幾秒的事：用藥、吃喝、煮東西、保養、改裝、生火（規則照 src/main.js 的 HEAL、serviceGun、modJob、cookMenu、campBuild）。
# 一次一件，做的時候不能走動；做完才用掉東西，被打就中斷、東西還在。正在做的那件記在 vit.doing。
signal said(text: String, col: Color)
# t 要幾秒、label 背包裡的按鈕、snd 一開始的聲音、wrap 期間一直有纏繃帶的聲音
# 做的時候手怎麼動：hand（wrap 纏繃帶、mouth 送到嘴邊），第一下在第 first 秒，之後每 every 秒一下，每下播一次 again。動作在 rig.gd 的 work
const WRAP := {"hand": "wrap", "again": "bandage", "first": 0.0, "every": 0.95}
const RUMMAGE := {"again": "rummage", "first": 0.0, "every": 2.3}   # 保養、煮東西：手一直在動，聲音也一直有
const SWALLOW := {"hand": "mouth", "first": 0.65, "every": 9.0}
const MED := {
	"med": {"t": 3.0, "label": "使用"},
	"bandage": {"t": 2.0, "label": "包紮", "wrap": true},
	"painkiller": {"t": 1.0, "label": "服用", "snd": "pills"},
	"splint": {"t": 3.0, "label": "使用", "wrap": true},
	"antibiotic": {"t": 1.0, "label": "服用", "snd": "blister"},
}
const WRAPPED := ["bar", "nuts", "cookie", "noodle", "chips"]   # 有包裝的：先拆再吃
var loot: Loot
var b: Battle
var wrap_t := 0.0
var voice: AudioStreamPlayer   # 手上這件事的聲音：做完或中斷就收掉
var tape: AudioStream
var bag: Bag:
	get: return loot.bag
var me: Player:
	get: return loot.me
var d: Dictionary:
	get: return Needs.d

func say(t: String, col := Ui.INK) -> void: said.emit(t, col)
func no(t: String) -> bool:
	say(t, Ui.WARN)
	return false
func idle() -> bool: return not me.busy()
static func num(t: float) -> String: return str(snappedf(t, 0.1)).trim_suffix(".0")

func start(id: String, t: float, text: String, snd := "", vol := 0.8, more := {}) -> bool:
	loot.job = {}
	me.vit.doing = {"id": id, "t": t, "dur": t, "vol": vol}.merged(more)
	me.arms.drop_work()
	wrap_t = more.get("first", 0.0)
	if snd != "": hum(snd, vol)
	say("%s……（%s 秒，不能移動）" % [text, num(t)])
	return true

func hum(k: String, vol: float) -> void:
	voice = Sfx.play(k, vol)
	tape = voice.stream if voice else null

func quiet() -> void:
	Sfx.hush(voice, tape)
	tape = null

func tick(dt: float) -> void:
	var j := me.vit.doing
	if j.is_empty(): return quiet()
	j.t -= dt
	if j.has("again"):
		wrap_t -= dt
		if wrap_t <= 0.0 and j.t > 0.35:
			wrap_t += j.every
			hum(j.again, j.vol)
	if j.t > 0.0: return
	me.vit.doing = {}
	quiet()
	match j.id:
		"sink": say("你喝了幾口自來水，有一股鐵鏽味。" + me.needs.gain(d.sink.thi, 0.0, d.sink.inf), Ui.OK)
		"cook": cooked(j.k)
		"service": serviced(j.gun)
		"revive": b.rescued(j.who)
		"mod": modded(j.gun, j.slot, j.part)
		_: if bag.take(j.id, 1) > 0: used(j.id)

# ---------------- 背包裡直接用的 ----------------
static func label(id: String) -> String:   # 按鈕上寫什麼；不能直接用的是空字串
	return MED[id].label if MED.has(id) else Needs.d.food[id].verb if Needs.d.food.has(id) else "生火" if id == Needs.d.camp.fuel else ""

func why_not(id: String) -> String:
	var v := me.vit
	match id:
		"med": return "你沒有受傷。" if v.hp >= v.hp_max else ""
		"splint": return "目前沒有需要固定的傷。" if v.limb == "" else ""
		"antibiotic": return "目前沒有感染。" if v.infect <= 0.0 else ""
	if id == d.camp.fuel:
		if bag.count(d.camp.tool) == 0: return "你身上沒有打火機，生不了火。"
		return "旁邊已經有一堆營火了，走過去添柴就好。" if not loot.lv.camp_near(me.at, 1.2).is_empty() else ""
	if not d.food.has(id): return ""
	var f: Dictionary = d.food[id]   # 只解渴的已經不渴、只解餓的已經吃飽：不要白吃
	var full: bool = (not f.get("thi", 0.0) > 0.0 or me.needs.thirst >= 100.0) and (not f.get("hun", 0.0) > 0.0 or me.needs.hunger >= 100.0)
	return "" if not full else "你吃不下了。" if f.get("hun", 0.0) > 0.0 else "你不渴。"

func use(id: String) -> bool:
	if not idle() or label(id) == "" or bag.count(id) == 0: return false
	var w := why_not(id)
	if w != "": return no(w)
	if MED.has(id): return start(id, snappedf(MED[id].t * me.stats.quick("int") * me.needs.work(), 0.1), "你停下來處理傷勢", MED[id].get("snd", ""), 0.8, WRAP if MED[id].get("wrap", false) else SWALLOW if MED[id].has("snd") else {})
	if id == d.camp.fuel: return start(id, d.camp.build, "你蹲下來堆柴、點火", "wood_add")
	var f: Dictionary = d.food[id]
	var snd := "drink" if f.verb == "喝" else "eat"
	var pack_: bool = id in WRAPPED
	return start(id, f.t, "你停下來%s%s" % [f.verb, Items.title(id)], "unwrap" if pack_ else "", 0.8, {"hand": "mouth", "again": snd, "first": 1.1 if pack_ else 0.35, "every": 1.3})

func used(id: String) -> void:
	var v := me.vit
	match id:
		"med":
			var n := me.stats.heal(45)
			v.hp = mini(v.hp_max, v.hp + n)
			Sfx.play("heal", 0.9)
			return say("你用急救敷料包處理好傷口。（+%d）" % n, Ui.OK)
		"bandage":
			v.hp = mini(v.hp_max, v.hp + me.stats.heal(5))
			say("你用繃帶壓住傷口，止住了血。" if v.bleeding else "你把繃帶纏緊。", Ui.OK)
			v.bleeding = false
			return
		"painkiller":
			v.pain = 90.0
			return say("你乾吞了一顆止痛藥。疼痛慢慢退下去。（90 秒內體力恢復較快）", Ui.OK)
		"splint":
			v.limb = ""
			return say("你用夾板固定受傷的地方。", Ui.OK)
		"antibiotic":
			v.add_infect(-me.stats.heal(30))
			return say("你吞下抗生素。", Ui.OK)
	if id == d.camp.fuel: return build_fire()
	var f: Dictionary = d.food[id]
	var sum := me.needs.gain(f.get("thi", 0.0), f.get("hun", 0.0), f.get("inf", 0.0))
	var left: String = f.get("leaves", "")
	if left != "": give(left)
	say("你%s了%s。%s%s" % [f.verb, Items.title(id), sum, "（留下%s）" % Items.title(left) if left != "" else ""], Ui.OK)

func give(id: String, n := 1) -> void:   # 放不下的放在腳邊
	var k := bag.add(id, n)
	if k < n: loot.put(id, n - k)

# ---------------- 洗手台 ----------------
func sink_drink() -> void:
	if not idle(): return
	if me.needs.thirst >= 100.0:
		no("你不渴。")
		return
	me.noisy.emit(1.5)
	start("sink", d.sink.t, "你轉開水龍頭，用手捧著喝", "water", 0.5, {"hand": "mouth", "first": 0.6, "every": 1.0})

func can_fill() -> bool: return d.sink.fill.keys().any(func(k): return bag.count(k) > 0)
func sink_fill() -> void:   # 空瓶裝成沒消毒的自來水
	if not idle() or not can_fill(): return
	var got := PackedStringArray()
	for k: String in d.sink.fill:
		var n := bag.take(k, bag.count(k))
		if n == 0: continue
		give(d.sink.fill[k], n)
		got.append("%s ×%d" % [Items.title(d.sink.fill[k]), n])
	Sfx.play("water", 0.5)
	me.noisy.emit(1.5)
	say("你把空瓶都裝滿了自來水：%s。水沒有消毒過。" % "、".join(got), Color("c8b898"))

# ---------------- 營火：生火、添柴、煮東西 ----------------
func build_fire() -> void:   # 放在面前一步；面前是牆就放腳邊
	var p := me.at + me.dir * 0.7
	if not loot.lv.roomy(p, 0.1) or not loot.lv.los(me.at, p): p = me.at
	b.camp_new(p)
	Sfx.play("fire_on", 0.8)
	me.noisy.emit(2.0)
	say("火點起來了。一份木柴大約燒 %d 小時。火光會把遠處的東西引過來。" % int(d.camp.burnH), Ui.OK)

func feed(c: Dictionary) -> void:
	if not idle(): return
	var on: bool = c.until > b.now
	if bag.count(d.camp.fuel) == 0: return say("你身上沒有木柴可以添。" if on else "火熄了。要有木柴和打火機才能重新點燃。", Ui.WARN)
	if not on and bag.count(d.camp.tool) == 0: return say("火熄了，沒有打火機點不起來。", Ui.WARN)
	bag.take(d.camp.fuel, 1)
	b.camp_feed(c)
	Sfx.play("wood_add", 0.8)
	if not on: Sfx.play("fire_on", 0.8, 0.7)
	say("你添了一份木柴。（還能燒 %.1f 小時）" % ((c.until - b.now) / 3600.0) if on else "你把火重新點了起來。", Ui.OK)

func can_cook(k: String) -> Dictionary:   # {why, t}：why 空的＝可以煮
	var c: Dictionary = d.cook[k]
	var pot := ""
	for p: String in c.pots: if pot == "" and bag.count(p) > 0: pot = p
	var any := func(list: Array) -> bool: return list.any(func(w): return bag.count(w) > 0)
	var why := ""
	if pot == "": why = "要有鍋子或空罐" if c.pots.size() > 1 else "要有鍋子"
	elif k == "boil" and not any.call(d.clean.keys()): why = "身上沒有沒消毒的水"
	elif k != "boil" and bag.count(c.item) == 0: why = "身上沒有" + ("義大利麵" if k == "pasta" else "白米")
	elif k != "boil" and not any.call(d.cookWater): why = "要一瓶水"
	return {"why": why, "t": c.t * (d.tinSlow if pot == "tin" else 1.0)}

func menu() -> Array:   # 煮東西的清單 [[代號, 文字]]
	return d.cook.keys().map(func(k):
		var r := can_cook(k)
		return [k, d.cook[k].name + ("（%s 秒）" % num(r.t) if r.why == "" else "（%s）" % r.why)])

func by_fire() -> bool:
	var c := loot.lv.camp_near(me.at, 1.3)
	return not c.is_empty() and c.until > b.now

func cook(k: String) -> bool:
	if not idle(): return false
	var r := can_cook(k)
	if r.why != "": return no(r.why + "，煮不了。")
	if not by_fire(): return no("火已經熄了。")
	return start("cook", r.t, "你蹲在火邊" + d.cook[k].name, "", 0.6, RUMMAGE.merged({"k": k}))

func cooked(k: String) -> void:
	var r := can_cook(k)
	if r.why != "": return say(r.why + "，沒有煮成。", Ui.WARN)
	if not by_fire(): return say("火在你煮好之前熄了，東西沒有煮成，也沒有用掉。", Ui.WARN)
	if k == "boil":
		for raw: String in d.clean:
			if bag.take(raw, 1) == 0: continue
			give(d.clean[raw])
			return say("水滾了一陣子，你把它放涼。%s變成乾淨的%s。" % [Items.title(raw), Items.title(d.clean[raw])], Ui.OK)
	var it: String = d.cook[k].item
	for w: String in d.cookWater:   # 先用生水：煮過就乾淨了
		if bag.take(w, 1) == 0: continue
		bag.take(it, 1)
		give(d.bottleOf[w])
		return say("你把%s煮熟，趁熱吃掉了。%s（用掉一瓶水）" % [Items.title(it), me.needs.gain(0.0, d.cook[k].hun)], Ui.OK)

# ---------------- 槍的保養與改裝 ----------------
func service(id: String) -> bool:   # 狀態恢復到最大，最大狀態降一點
	if not idle() or bag.count(id) == 0 or bag.count("gunkit") == 0: return false
	var c := bag.state(id)
	if c[0] >= c[1] - 0.5 and not bag.jam.has(id): return no("這把槍的狀態已經是最好的了。")
	return start("service", snappedf(Jam.d.serviceT * me.stats.quick("int") * me.needs.work(), 0.1), "你停下來拆開%s保養" % Items.title(id), "", 0.7, RUMMAGE.merged({"gun": id}))

func serviced(id: String) -> void:
	if bag.count(id) == 0: return say("那把槍已經不在背包裡，保養中斷了（保養組沒有用掉）。", Ui.WARN)
	if bag.take("gunkit", 1) == 0: return
	var c := bag.state(id)
	var was: float = c[0]
	c[1] = maxf(0.0, c[1] - Jam.d.serviceLoss / me.stats.up("int"))
	c[0] = c[1]
	bag.jam.erase(id)
	bag.heat.erase(id)
	say("你把%s擦乾淨、上好油。狀態 %d%% → %d%%（最大狀態降到 %d%%）。" % [Items.title(id), roundi(was), roundi(c[0]), roundi(c[1])], Ui.OK)
	me.stats.earn("service")

func mod_time(p: String, on: bool) -> float: return snappedf((Items.part[p].t if on else Items.part[p].off) * me.stats.quick("int"), 0.1)   # 裝上、拆下要幾秒

func mod(id: String, slot: String, part: String) -> bool:   # part 空的＝拆下來
	if not idle() or bag.count(id) == 0: return false
	var cur: String = bag.mods.get(id, {}).get(slot, "")
	if part != "" and (cur != "" or not Bag.part_fits(part, id) or bag.count(part) == 0): return false
	if part == "" and cur == "": return false
	if part == "" and not bag.room_for(cur): return no("背包滿了，拆下來的%s放不下。" % Items.title(cur))
	var p := part if part != "" else cur
	return start("mod", mod_time(p, part != ""), ("你停下來把%s裝到%s上" if part != "" else "你停下來把%s從%s上拆下來") % [Items.title(p), Items.title(id)], "", 0.7, {"again": "click", "first": 0.3, "every": 1.0, "gun": id, "slot": slot, "part": part})

func modded(id: String, slot: String, part: String) -> void:
	if bag.count(id) == 0: return say("那把槍已經不在背包裡，改裝中斷了。", Ui.WARN)
	var m: Dictionary = bag.mods.get_or_add(id, {})
	if part != "":
		if m.has(slot) or bag.take(part, 1) == 0: return say("背包裡已經沒有%s了，改裝中斷了。" % Items.title(part), Ui.WARN)
		m[slot] = part
		Sfx.play("equip", 0.7)
		return say("%s裝好了。%s的%s：%s。" % [Items.title(part), Items.title(id), Items.d.slot[slot], Items.title(part)], Ui.OK)
	var cur: String = m.get(slot, "")
	if cur == "": return
	if bag.add(cur) == 0: return say("背包滿了，拆下來的%s放不下，改裝中斷了。" % Items.title(cur), Ui.WARN)
	m.erase(slot)
	if m.is_empty(): bag.mods.erase(id)
	Sfx.play("equip", 0.6)
	say("你把%s拆下來，放回背包。" % Items.title(cur), Ui.OK)
