class_name Mate
extends Player
# 隊友在這支手機上的樣子：位置、動作、手上的武器照他送來的擺。他的身體狀況只有他自己算，這裡被打就轉告他（Body）。
const COLS := [0x34507a, 0x7a3434, 0x34704a, 0x7a6530]   # 上衣（照 src/mp.js）
static func tint(i: int) -> Color: return Color.hex(COLS[i % COLS.size()] << 8 | 0xff).lightened(0.35)   # 名單、名牌用的同一個顏色，亮一點才看得清楚
const RUN := 1; const SNEAK := 2; const LIGHT := 4; const AIM := 8; const DEAD := 16; const OUT := 32; const WORK := 64; const PUNCH := 128; const HURT := 256; const LOAD := 512; const HELP := 1024; const BARE := 2048
var id := ""
var title := ""
var seat := 0                  # 第幾個位子：決定上衣顏色
var raw: Array = []             # 他最近一次送來的，房主原樣轉給別人
var away := false               # 斷線了：站在原地，感染者不理他
var out := false                # 死亡，只能看
var up_t := 0.0                 # 剛被救起來：這幾秒不信他舊的「倒下」
var help := false               # 正在救人
var lay := 0                    # 躺在哪裡（Lie.code），0＝站著
var slept := false              # 睡著了（房主才知道準不準：他睡著、醒來都會說一聲）
var nap := false                # 睡的是小睡：有東西走近就醒
var ch := {}                    # 他最近一次躺下時的角色，全隊都躺下時一起存
var here := false               # 他的遊戲載入好了
var net_at := Vector2.INF
var net_dir := Vector2.RIGHT
var net_vel := Vector2.ZERO
var net_t := 99.0
var torch := SpotLight3D.new()

func _init(i: int, who: String, name_: String) -> void:
	var layer := View.HERO_LAYER << (i + 1)
	super(Hero.new("male_b", [COLS[i % COLS.size()], 0x262626], layer))
	id = who
	title = name_
	seat = i
	arms.bag = Bag.new()
	vit = Body.new()
	needs.vit = vit
	View.beam(torch)
	torch.top_level = true   # 躺下時人會轉，燈不跟著轉
	torch.shadow_caster_mask = 0xFFFFF & ~layer
	add_child(torch)

class Body extends Vitals:   # 被打、被抱住、流血、感染：告訴本人
	var tell := Callable()
	func hurt(dm: int, text: String) -> void:
		hurt_t = 0.6
		tell.call(["hurt", dm, text])
	func start_bleed() -> void: tell.call(["bleed"])
	func add_infect(n: float) -> void: tell.call(["infect", n])
	func seized(f: Foe) -> void:
		super(f)
		tell.call(["seized", f])
	func let_go() -> void:
		if grab > 0.0: tell.call(["loose"])
		super()

static func brief(p: Player, gone := false) -> Array:   # 我（或房主自己）現在的樣子
	var v := p.vit
	var a := p.arms
	var f := RUN * int(p.running) | SNEAK * int(p.sneak) | LIGHT * int(p.light) | AIM * int(a.on) | DEAD * int(v.dead) | OUT * int(gone) | WORK * int(not v.doing.is_empty()) | PUNCH * int(a.punch_t > 0.0) | HURT * int(v.hurt_t > 0.35) | LOAD * int(a.rel > 0.0) | HELP * int(v.doing.get("id", "") == "revive") | BARE * int(a.mag() <= 0)
	return [PackedInt32Array([roundi(p.at.x * 100), roundi(p.at.y * 100), roundi(p.dir.angle() * 1000), roundi(p.vel.x * 100), roundi(p.vel.y * 100), f, v.hp, v.hp_max, p.bunk.code if p.bunk and not p.needs.sleep.is_empty() else 0]), a.bag.held()]

func take(a: Array) -> void:
	if a.size() != 2 or not a[0] is PackedInt32Array or a[0].size() != 9 or not a[1] is String: return
	raw = a
	var q: PackedInt32Array = a[0]
	net_at = Vector2(q[0], q[1]) / 100.0
	net_dir = Vector2.from_angle(q[2] / 1000.0)
	net_vel = Vector2(q[3], q[4]) / 100.0
	net_t = 0.0
	var f := q[5]
	running = f & RUN > 0
	sneak = f & SNEAK > 0
	light = f & LIGHT > 0
	arms.on = f & AIM > 0
	help = f & HELP > 0
	out = out or f & OUT > 0
	if up_t <= 0.0: vit.dead = f & DEAD > 0
	vit.doing = {"id": "revive" if help else "x"} if f & WORK > 0 else {}   # 救人的要蹲下
	if f & PUNCH > 0 and arms.punch_t <= 0.0: arms.punch_t = 0.3
	if f & HURT > 0 and vit.hurt_t <= 0.35: vit.hurt_t = 0.6
	arms.rel = maxf(arms.rel, 0.001) if f & LOAD > 0 else 0.0
	vit.hp = q[6]
	vit.hp_max = maxi(1, q[7])
	lay = q[8]
	var g := arms.bag
	if Items.gun(a[1]):
		g.firearm = a[1]
		g.hand = "gun"
		g.mags[a[1]] = 0 if f & (LOAD | BARE) > 0 else 1   # 只給 rig.gd 看：弦上有沒有箭
	elif Items.toss.has(a[1]):
		g.toss = a[1]
		g.hand = "throw"
	else:
		g.melee = a[1]
		g.hand = "melee"

func put(p: Vector2) -> void:   # 換樓層：直接站到新的地方
	at = p
	net_at = p
	net_vel = Vector2.ZERO
	lay = 0
	bunk = null
	lying = 0.0
	needs.sleep = {}
	slept = false

func follow(dt: float, lv: Level) -> void:   # 兩包之間照原本的方向繼續走，新的到了再慢慢靠過去
	net_t += dt
	up_t = maxf(0.0, up_t - dt)
	arms.punch_t = maxf(0.0, arms.punch_t - dt)
	arms.t = arms.t + dt if arms.on and arms.rel <= 0.0 else 0.0
	arms.pull = arms.t   # 拉弓拉了多少：只用來擺動作
	vit.hurt_t = maxf(0.0, vit.hurt_t - dt)
	visible = not out
	if net_at == Vector2.INF: return
	if lay == 0: needs.sleep = {}
	elif needs.sleep.is_empty():
		needs.sleep = {"closing": true}
		lie(Lie.make(lv, net_at, lay, rig.hip().y))
	var moving := net_t < 0.6 and not away
	if moving: net_at = lv.move(net_at, net_vel * dt, RADIUS)
	var v := net_at - at
	at = net_at if v.length() > 2.0 else at + v * minf(1.0, dt * 12.0)
	dir = Vector2.from_angle(lerp_angle(dir.angle(), net_dir.angle(), minf(1.0, dt * 14.0)))
	speed = net_vel.length() if moving else 0.0
	step -= dt * speed
	ground(lv)
	if step <= 0.0 and speed > 0.05:   # 倒下在爬：沒有腳步的動作，照爬了多遠
		step = 0.55
		if vit.dead: footstep()
	if arms.rel > 0.0: arms.rel = fmod(arms.rel + dt, arms.reload_time(arms.w())) if not arms.w().is_empty() else 0.0   # 裝填的動作自己往前走

func footstep() -> void: Sfx.at(tile, loud(), at, 12.0)

func draw(dt: float, lv: Level, lit: bool) -> void:
	show_body(dt)
	torch.visible = lit and light and not vit.dead and not out
	if torch.visible: View.shine(torch, self, lv)

func shines(p: Vector2) -> bool:   # 他的手電筒照不照得到那裡
	var l := at.distance_to(p)
	return light and not vit.dead and not out and l <= 13.0 and dir.dot(p - at) >= l * cos(0.42)
