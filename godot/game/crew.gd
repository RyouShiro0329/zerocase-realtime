class_name Crew
extends Battle
# 一起玩，兩邊共用的部分：隊友的樣子、倒下與急救、送收訊息。房主結算在 host.gd，隊友那邊在 guest.gd；送不送得到由 net.gd 負責。
# 每個人只算自己的身體、背包、手上的武器；感染者、門、搜索點、地上的東西由房主說了算。每一則訊息的第一個字是種類，第二個是「第幾次換樓層」：換了樓層才到的舊訊息不算。
const REV := {"item": "ifak", "t": 12.0, "hp": 0.3, "r": 1.0, "far": 1.3, "dup": 2.0}   # 急救（照 src/rescue.js）：用什麼、幾秒、救起來剩幾成、多近能開始、離多遠會中斷、剛救起來幾秒內別人的不算
const SPOTS := [Vector2(0.5, 0), Vector2(0, 0.5), Vector2(-0.5, 0), Vector2(0, -0.5)]        # 換樓層時隊友站在房主旁邊
var g: Node                    # 遊戲場景（game.gd）
var net: Net
var mates := {}                # 代號 → Mate
var box: Array = []            # 收到、還沒處理的 [誰, 訊息]
var fn := 0                    # 第幾次換樓層
var out := false               # 我死亡了，只能看
var over := false              # 這一局結束了
var prowl := false             # 換樓層的那一刻，倒下的我旁邊有沒有感染者
var bites := 0                 # 死亡畫面還開著：還要啃幾口（按下觀戰就停）
var bite_t := 0.0
var bite_p: AudioStreamPlayer
var bite_s: AudioStream
var send_t := 0.0
var down_card := false
var ff := false                # 還站著的人全都睡著了：房主快轉，隊友的時鐘跟著跳
var lay := [0, 1]              # 幾個人睡著了、總共幾個人（還站著的）

static func setup(game: Node) -> Battle:   # 這一局要用哪一種
	if Net.now == null: return Battle.new()
	var c: Crew = Host.new() if Net.now.hosting else Guest.new()
	c.g = game
	c.net = Net.now
	return c

func begin(_save: Dictionary) -> bool:   # 樓層都建好了：開始收訊息，等大家到齊。回傳 false＝沒開成（房主離開了）
	me.vit.crawl = true
	me.stats.pool = earn
	net.got.connect(func(from: String, m: Array): box.append([from, m]))
	net.glimpse.connect(glimpse)
	net.changed.connect(roster)
	net.ended.connect(func(text: String): lost(text))
	roster()
	net.listen_up()
	return true

# ---------------- 名單 ----------------
func roster() -> void:
	if over: return   # 遊戲場景可能已經收掉了
	var on := {}
	for i in net.roster.size():
		var r: Dictionary = net.roster[i]
		on[r.id] = true
		if r.id == net.me or mates.has(r.id): continue
		var m := Mate.new(r.seat, r.id, r.name)
		m.stats.name = r.name
		(m.vit as Mate.Body).tell = tell_body.bind(m)
		mates[r.id] = m
		g.view.vp.add_child(m)
		m.put(me.at)
	for id: String in mates.keys():
		if on.has(id): continue
		if not over: say("%s離開了。" % mates[id].title, Ui.WARN)
		part(mates[id])
		mates[id].queue_free()
		mates.erase(id)
	fx.mates = mates.values()

func part(_m: Mate) -> void: pass                 # 有人離開
func tell_body(_x: Array, _m: Mate) -> void: pass   # 他被打了（房主才會用到）
func earn(_key: String) -> void: pass
func glimpse(_from: String, _v: Variant) -> void: pass
func handle(_from: String, _m: Array) -> void: pass
func early(_m: Array) -> bool: return false        # 還在載入、換樓層時也要馬上處理的
func post() -> void: pass                          # 送我的狀態
func slept(_on: bool) -> void: pass                # 我睡著了、醒了
func doze() -> void: pass                          # 每張畫面：要不要快轉（房主決定）
func laid(but: Player = me) -> Array: return ([me] + mates.values()).filter(func(p): return p != but and p.bunk != null).map(func(p): return p.bunk)
func resting() -> bool: return ff                  # 快轉到一半，還要不要繼續

func kit() -> void:   # 連線時每個角色多帶一份單兵急救包，只給一次
	if g.kit: return
	g.kit = true
	if me.arms.bag.add(REV.item) == 0: g.loot.put(REV.item, 1)
func ask(_m: Array) -> void: pass                  # 送給房主（房主自己就直接做）

func how(id: String) -> String: return net.how(id) if not over else ""   # 連線方式與延遲

func others() -> Array[Player]:
	var a: Array[Player] = []
	for m: Mate in mates.values(): if not m.vit.dead and not m.out and not m.away: a.append(m)
	return a

func fallen() -> Array[Player]:
	var a: Array[Player] = []
	for m: Mate in mates.values(): if m.vit.dead and not m.out: a.append(m)
	return a

func eye() -> Player:   # 死亡：鏡頭與視野跟著一位還活著的隊友
	if out: for m: Mate in mates.values(): if not m.vit.dead and not m.out: return m
	return me

# ---------------- 每張畫面 ----------------
func pulse(dt: float) -> void:   # 載入、換樓層時也照跑：收訊息、送狀態
	while not box.is_empty() and not over and (not g.busy or early(box[0][1])):
		var q: Array = box.pop_front()
		if mates.has(q[0]): handle(q[0], q[1])
	send_t += dt
	if send_t < 0.05 or over: return
	send_t = 0.0
	post()

func tick(dt: float) -> void:
	super(dt)
	for m: Mate in mates.values(): m.follow(dt, lv)
	aid(dt)
	bite_t -= dt
	if bites > 0 and bite_t <= 0.0:
		bites -= 1
		bite_t = randf_range(1.8, 2.4)
		bite_p = Sfx.play("gnaw", 0.8)
		bite_s = bite_p.stream if bite_p else null

func draw(dt: float) -> void:   # 每一盞有影子的手電筒都要整個畫面多畫一次：太遠的不點；畫質調低時只點最近的那一盞
	var e := eye()
	var list: Array = mates.values()
	list.sort_custom(func(a, b): return a.at.distance_squared_to(e.at) < b.at.distance_squared_to(e.at))
	for i in list.size(): list[i].draw(dt, lv, list[i].at.distance_to(e.at) < 22.0 and (i == 0 or Opts.on("fine")))

# ---------------- 聲音、火光、血跡：讓別人也看到 ----------------
func share(m: Array) -> void: spread(["fx", fn] + m)
func spread(_m: Array, _but := "") -> void: pass
func mark(kind: String, p: Vector2) -> void:
	super(kind, p)
	share(["mark", kind, p])

func play(m: Array) -> void:   # 別人的
	match m[2]:
		"mark": fx.mark(lv, m[3], m[4])
		"swing": Sfx.at(m[3], 0.8, m[4], 14.0, 0.0, Arms.STRIKE * (0.4 if m[3] == "whoosh" else 1.0))
		"lob":
			if not Items.toss.has(m[3]): return
			Sfx.at("whoosh", 0.7, m[4], 14.0)
			fx.lob(m[3], m[4], m[5])
		"shot":
			if not Items.gun(m[3]): return
			var w: Dictionary = Items.wpn[m[3]]
			var far := 40.0 if w.cls != "bow" else 10.0   # 弓弩很小聲
			Sfx.at(w.fire, 1.0 if w.cls != "bow" else 0.5, m[4], far)
			heard("shot", m[4], far)
			if not w.has("fly"): fx.muzzle(lv, m[4], m[5])
			for e: Vector2 in m[6]: fx.tracer(m[4] + (m[4] as Vector2).direction_to(e) * 0.4, e, w.get("fly", 0.0))

# ---------------- 倒下、急救 ----------------
func fell() -> void:   # 血量歸零：背包裡的東西全部掉在身邊，只能爬
	g.pad.release()
	me.sneak = false
	me.arms.drop_work()
	g.loot.job = {}
	var b := me.arms.bag
	b.unequip("gun")
	b.unequip("melee")
	b.unequip("throw")
	while not b.items.is_empty(): g.loot.drop(b.items[0], true)
	for m: Dictionary in [b.mags, b.cond, b.jam, b.heat, b.mods]: m.clear()
	me.vit.bleeding = false
	down_card = true
	await g.ui.ask("你倒下了", "你還有一口氣，但站不起來了。背包裡的東西掉在身邊，隊友可以撿走。\n\n隊友蹲在你旁邊用單兵急救包，就能把你救起來。在那之前你只能慢慢爬，感染者不會再理你。", ["繼續"])
	down_card = false

func stand_up(by: String) -> void:   # 被救起來了
	var v := me.vit
	if not v.dead or out: return
	v.dead = false
	v.hp = maxi(1, roundi(v.hp_max * REV.hp))
	v.bleeding = false
	if down_card: g.ui.picked.emit(-1)
	Sfx.play("heal", 0.9)
	say("%s用單兵急救包把你救了起來：止血帶勒緊、傷口塞進止血紗布。你站起來了。（生命 %d/%d）" % [by, v.hp, v.hp_max], Ui.OK)

func pass_away() -> void:   # 倒下的時候隊伍換了樓層：死亡，只能看
	if out: return
	out = true
	me.vit.dead = true
	me.vit.crawl = false
	me.visible = false
	g.ui.picked.emit(-1)
	bites = 5 if prowl else 0
	bite_t = 0.0
	await g.ui.ask("你死了", "隊伍往別的樓層走了，沒有人能把你帶上。%s\n\n接下來你只能看著隊友。" % ("旅館裡的東西圍了過來。" if prowl else "你在原地斷了氣。"), ["觀戰"])
	bites = 0
	Sfx.hush(bite_p, bite_s, 0.4)

func left_behind(m: Mate) -> void:
	m.out = true
	say("%s倒在原地，沒能被帶走。" % m.title, Ui.RED)

func nap_text() -> String: return "" if ff else "%d／%d 個人睡著了。全部睡著，時間才會快轉。" % lay   # 黑畫面上的字

func rescue(m: Mate) -> void:   # 互動鈕「急救」
	if me.arms.bag.count(REV.item) == 0: return say("要有單兵急救包才能救%s。" % m.title, Ui.WARN)
	g.chore.start("revive", snappedf(REV.t * me.stats.quick("int") * me.needs.work(), 0.1), "你蹲到%s旁邊，打開單兵急救包" % m.title, "", 0.8, {"again": "bandage", "first": 0.0, "every": 0.95, "who": m.id})

func aid(_dt: float) -> void:   # 救到一半：自己推搖桿、對方離開或已經起來，就停下
	var j := me.vit.doing
	if j.get("id", "") != "revive": return
	var m: Mate = mates.get(j.who)
	var up: bool = m != null and not m.vit.dead
	var moved: bool = g.pad.move().length() > 0.4
	if not up and not moved and m and not m.out and m.at.distance_to(me.at) <= REV.far: return
	me.vit.doing = {}
	say("%s已經被救起來了。" % m.title if up else "你一動，急救就停下了。" if moved else "急救被打斷了。", Ui.WARN)

func rescued(id: String) -> void: if me.arms.bag.count(REV.item) > 0: ask(["revive", fn, id])
func thanked(done: bool, name_: String) -> void:   # 房主說救成功了才用掉急救包
	if not done: return say("%s已經被救起來了，急救包沒有用掉。" % name_, Ui.WARN)
	me.arms.bag.take(REV.item, 1)
	Sfx.play("heal", 0.9)
	say("你把%s救起來了。單兵急救包用掉一份。" % name_, Ui.OK)

# ---------------- 結束 ----------------
func finish(title: String, text: String) -> void:   # 出現一張卡片，按了就回主選單
	if over: return
	over = true
	curtain()
	g.halt()
	await g.ui.ask(title, text, ["回到選單"], false)
	g.to_menu()

func wiped() -> void: finish("全隊倒下了", "最後一個人也倒下了。雨水沖淡了地上的血，沒有人再站起來。\n\n這一局結束。")
func lost(text: String) -> void: finish("房主離線了" if text == "" else "離開房間", "和房主的連線中斷，這一局結束。" if text == "" else text)
func link_text() -> String: return ""               # 上方列的小字
