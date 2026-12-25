class_name Vitals
extends RefCounted
# 麥琪的身體：生命、流血、感染、重傷、被抱住、死亡（規則照 src/main.js 的 hurt、struggle）。被打走 hurt()，脫水、餓壞了走 waste()。
signal said(text: String, col: Color)
signal bled                     # 地上多一灘血
signal hit                      # 被打中：手上的事都中斷
signal fought                   # 掙扎了一下
signal died
const LIMB := {"arm": "手臂", "leg": "腿", "torso": "軀幹"}
var stats: Stats
var hp_max: int = int(Stats.d.hp)   # 體質會加，見 Player.grown()
var hp := hp_max
var bleeding := false
var bleed_t := 0.0
var infect := 0.0
var limb := ""                  # 哪裡受了重傷
var pain := 0.0                 # 止痛藥還有幾秒
var hurt_t := 0.0               # 剛被打中：畫面邊緣發紅
var doing := {}                 # 停下來做到一半的事 {id, t, dur, …}：用藥、吃喝、保養……（chore.gd）
var cough := 20.0
var grab := 0.0                 # 被抱住：掙脫還要多少
var grab_by: Foe
var free := 0.0                 # 剛掙脫：這段時間切換鈕沒作用，狂按不會順手換了武器
var wig := 0                    # 左搖桿上次甩到哪一邊
var wig_cd := 0.0
var dead := false
var crawl := false              # 連線：血量歸零是倒下，還能慢慢爬、等隊友來救（crew.gd）；單人就是死了

func say(t: String, col := Ui.INK) -> void: said.emit(t, col)
func busy() -> bool: return dead or grab > 0.0 or not doing.is_empty()   # 不能走動

func tick(dt: float, stick: float) -> void:   # stick：左搖桿的左右（-1～1）
	hurt_t = maxf(0.0, hurt_t - dt)
	pain = maxf(0.0, pain - dt)
	wig_cd = maxf(0.0, wig_cd - dt)
	free = maxf(0.0, free - dt)
	var was := grab > 0.0
	if was:
		var side := 1 if stick >= 0.5 else -1 if stick <= -0.5 else 0
		if side != 0 and side != wig:
			if wig != 0: struggle()
			wig = side
		if grab > 0.0:
			grab -= dt * 0.15
			if not is_instance_valid(grab_by) or grab_by.dead or grab <= 0.0:
				if is_instance_valid(grab_by) and grab_by.dead: say("抱住你的感染者鬆開了。", Ui.OK)
				let_go()
	else: wig = 0
	if was and grab <= 0.0: free = 0.6
	if bleeding and not dead:
		bleed_t -= dt
		if bleed_t <= 0.0:   # 流血不會直接致死，最少剩 1
			bleed_t = 1.5
			hp = maxi(1, hp - 1)
			if randf() < 0.25: bled.emit()
	if infect > 0.0 and not dead:   # 感染會咳嗽，越嚴重越常咳；不會引來敵人
		cough -= dt
		if cough <= 0.0:
			cough = (20.0 if infect >= 50.0 else 45.0) * randf_range(1.0, 2.0)
			Sfx.play("cough", 0.5)

func let_go() -> void:
	grab = 0.0
	grab_by = null

func seized(f: Foe) -> void:
	grab = 2.4
	grab_by = f
	free = 0.0

func struggle() -> void:   # 左右甩一次掙脫一點
	if grab <= 0.0 or wig_cd > 0.0: return
	wig_cd = 0.18
	grab -= 0.6 * stats.up("agi")
	Sfx.play("fist", 0.8)
	fought.emit()
	if grab > 0.0: return say("你拚命掙扎……")
	var f := grab_by
	let_go()
	free = 0.6
	if is_instance_valid(f) and not f.dead: f.shoved()
	say("你用力把它推開！", Ui.OK)

func hurt(dm: int, text: String) -> void:
	if dead: return
	hurt_t = 0.6
	doing = {}
	hit.emit()
	if randf() < 0.5: bled.emit()
	waste(dm, text)

func waste(dm: int, text: String) -> void:   # 只扣血：手上的事不會停
	if dead: return
	hp = maxi(0, hp - dm)
	say("%s（-%d）" % [text, dm], Ui.RED)
	if hp > 0: return
	doing = {}
	dead = true
	let_go()
	died.emit()

func start_bleed() -> void:
	if bleeding or dead: return
	bleeding = true
	bleed_t = 1.5
	say("傷口在流血。打開背包用繃帶包紮。", Ui.RED)

func add_infect(n: float) -> void: infect = clampf(infect + n, 0.0, 100.0)

func status(lit: bool, sneak: bool) -> Array:   # 生命條下面那行字：[[文字, 顏色]]
	var out := [["%d/%d　" % [hp, hp_max], Ui.MUTED], ["站在亮處", Color("ffcf70")] if lit else ["暗處", Ui.MUTED]]
	if sneak: out.append(["・潛行", Ui.MUTED])
	if bleeding: out.append(["・流血", Ui.RED])
	if limb != "": out.append(["・%s重傷" % LIMB[limb], Ui.RED])
	if grab > 0.0: out.append(["・被抱住（左搖桿左右甩動掙脫）", Ui.RED])
	if infect >= 1.0: out.append(["・感染 %d%%" % int(infect), Ui.MUTED])
	if pain > 0.0: out.append(["・止痛中", Ui.MUTED])
	return out

# ---------------- 存檔（躺下時沒有在流血，讀回來從不流血開始） ----------------
func pack() -> Dictionary: return {"hp": hp, "infect": snappedf(infect, 0.1), "limb": limb, "pain": snappedf(pain, 0.1)}

func unpack(o: Dictionary) -> void:
	hp = clampi(int(o.get("hp", hp_max)), 1, hp_max)
	infect = clampf(o.get("infect", 0.0), 0.0, 100.0)
	limb = o.get("limb", "")
	if not LIMB.has(limb): limb = ""
	pain = o.get("pain", 0.0)
