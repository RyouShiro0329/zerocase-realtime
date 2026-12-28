class_name Player
extends Node3D
# 麥琪：移動、體力、朝向、腳步聲。數字照 src/main.js 的 update()。身體狀況在 vitals.gd、疲勞與飢渴在 needs.gd、手上的武器在 arms.gd。
signal noisy(r: float)    # 發出聲音：多遠聽得到（腳步、開門、翻找）
const RADIUS := 0.22
const CRAWL := 0.5       # 連線時倒下：爬行的速度（照 src/rescue.js）
const WINDED := 30.0     # 跑到沒體力以後，體力回到多少才能再跑
var at := Vector2.ZERO
var dir := Vector2(1, 0)
var stamina := 100.0
var winded := false
var running := false
var sneak := false
var light := true
var speed := 0.0
var step := 0.0
var tile := "step"      # 腳下地板的腳步聲
var rummage := 0.0        # 正在翻找、撿東西：手的動作要多快；0＝沒有
var vit := Vitals.new()
var needs := Needs.new()
var stats := Stats.new()
var arms := Arms.new()
var rig: Hero
var vel := Vector2.ZERO  # 這張畫面真的走了多快（連線時送給隊友）
var lying := 0.0         # 躺下的程度 0～1（睡覺）
var bunk: Lie            # 躺在哪裡、怎麼躺；站著時是空的

func _init(body: Hero = null) -> void:   # body：連線時隊友用別的模型（mate.gd）
	rig = body if body else Hero.new()
	arms.me = self
	needs.vit = vit
	vit.stats = stats
	add_child(rig)

# mv：世界座標的移動方向（長度 0～1 是搖桿推多少）。瞄準的方向看 arms。回傳要顯示的訊息（沒有就空字串）
func tick(dt: float, mv: Vector2, lv: Level) -> String:
	var aiming := arms.on and not vit.dead
	var crawl := vit.dead and vit.crawl
	var mag := 0.0 if busy() and not crawl else mv.length()
	var msg := ""
	var was := at
	speed = 0.0
	running = false
	if mag > 0.12:
		running = mag > 0.92 and not crawl and not aiming and not sneak and stamina > 5.0 and not winded and vit.limb != "leg"
		speed = CRAWL if crawl else (0.55 if sneak else 0.5 if aiming else 1.75 if running else 0.95 * minf(1.0, mag / 0.8)) * (0.7 if vit.limb == "leg" else 1.0) * (1.0 if running else needs.walk())   # 疲勞只拖慢走路；跑步的差別在體力掉得快
		if running:
			stamina = maxf(0.0, stamina - 14.0 * needs.stamina() * dt)
			if stamina <= 5.0:   # 改成走路，體力回來才能再跑；不然會在跑和走之間一張一張跳
				winded = true
				msg = "你喘不過氣，跑不動了。"
		var v := mv.normalized()
		at = lv.move(at, v * speed * dt, RADIUS)
		if not aiming: turn(v, dt * 12.0)
		step -= dt * speed
		if step <= 0.0:
			step = 0.55   # 感染者聽到的動靜照走了多遠算；玩家聽到的腳步聲照動作（footstep）
			if crawl: footstep()
			noisy.emit(5.0 if running else 0.9 if sneak or crawl else 2.2)
	ground(lv)
	if aiming: turn(arms.dir, dt * 16.0)
	if not running: stamina = minf(100.0, stamina + (15.0 if vit.pain > 0.0 else 9.0) * (0.5 if vit.limb == "torso" else 1.0) * dt)
	if winded and stamina >= WINDED: winded = false
	vel = (at - was) / maxf(dt, 1e-4)
	return msg

func ground(lv: Level) -> void: tile = "step_hard" if lv.d.hard[lv.cell(clampi(floori(at.x), 0, lv.W - 1), clampi(floori(at.y), 0, lv.H - 1))] == 1 else "step"
func loud() -> float: return 0.6 if running else 0.2 if sneak or vit.dead else 0.4
func footstep() -> void: Sfx.play(tile, loud())   # 腳落地的那一刻（rig.gd 的 go）

func grown() -> void:   # 屬性變了：最大生命（傷勢照比例）、背包排數
	var m := stats.hp_max()
	vit.hp = maxi(1 if vit.hp > 0 else 0, roundi(float(vit.hp) / vit.hp_max * m))
	vit.hp_max = m
	arms.bag.rows = stats.rows()

func busy() -> bool: return vit.busy() or not needs.sleep.is_empty()   # 不能走動、不能做別的事
func doing() -> String: return "run" if running else "move" if speed > 0.05 else ""

func show_body(dt: float) -> void:   # 這張畫面的位置都算好以後才擺人物
	if not needs.sleep.is_empty(): lying = minf(1.0, lying + dt / Lie.DOWN)
	elif speed > 0.05 or needs.wake > 0.3: lying = maxf(0.0, lying - dt / Lie.UP * (2.0 if speed > 0.05 else 1.0))   # 眼睛睜開一點才起身；急著走就快一點
	if lying <= 0.0 or vit.dead: bunk = null
	if bunk: bunk.put(self, lying)
	else:
		rig.lie = []
		position = Vector3(at.x, 0.0, at.y)
		rotation = Vector3(0.0, atan2(dir.x, dir.y), 0.0)
	rig.hero_tick(dt, self)
	if rig.trod and speed > 0.05: footstep()

func lie(b: Lie) -> void:   # 躺下：動作從頭開始
	bunk = b
	lying = 0.0
func down() -> bool: return bunk == null or lying >= 1.0   # 躺好了，可以開始闔眼

func turn(to: Vector2, k: float) -> void:
	dir += (to - dir) * minf(1.0, k)
	dir = dir.normalized() if dir.length() > 0.001 else to
