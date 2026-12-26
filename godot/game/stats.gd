class_name Stats
extends RefCounted
# 角色：名字、五項屬性、經驗與升級（規則照 src/stats.js、src/xp.js；數字在 pack/grow.res，由舊版程式讀出來）。
# 基準是 0 點：武器、道具資料裡寫的數字＝屬性 0 的人做這件事的結果。時間類 ÷ up()，效果類 × up()。
signal said(text: String, col: Color)
static var _d := {}
static var d: Dictionary:   # 用到才讀：轉檔前檔案還不存在
	get:
		if _d.is_empty(): _d = load("res://pack/grow.res").get_meta("d")
		return _d

var name := NOBODY
var attr := {"str": 0, "agi": 0, "con": 0, "per": 0, "int": 0}
var xp := 0.0
var spent := 0                  # 已經花掉的點數
const NOBODY := "倖存者"        # 沒取名字
const MAGGIE := "麥琪"          # 第 4 段以前的存檔沒有名字，畫面上一直這樣叫

func pt(k: String) -> int: return attr[k]
func up(k: String) -> float: return 1.0 + d.step * pt(k)       # 效果倍率
func quick(k: String) -> float: return 1.0 / up(k)             # 時間倍率

# ---------------- 力量需求、近戰、槍 ----------------
func short(w: Dictionary) -> float: return maxf(0.0, w.get("str", 0) - pt("str"))          # 差幾點
func lack(w: Dictionary) -> float: return 1.0 + d.short * short(w)                         # 沒達到：時間、後座加重
func weak(w: Dictionary) -> float: return maxf(0.1, 1.0 - d.short * short(w))              # 沒達到：近戰傷害減少
static func brawn(m: Dictionary) -> bool: return m.cls in ["unarmed", "heavyMelee", "polearm"]        # 吃力量的近戰
func melee_dmg(m: Dictionary) -> float: return (up("str") if brawn(m) else 1.0) * weak(m)
func melee_push(m: Dictionary) -> float: return up("str") if brawn(m) else 1.0
func melee_cd(m: Dictionary) -> float:   # 徒手類力量、敏捷各算一半
	var p: float = {"unarmed": (pt("str") + pt("agi")) / 2.0, "heavyMelee": pt("str"), "lightMelee": pt("agi"), "polearm": pt("agi")}.get(m.cls, 0)
	return m.cd / (1.0 + d.step * p) * lack(m)
func reload(w: Dictionary) -> float: return w.rt * quick("agi") * lack(w)
func swap(sec: float, w: Dictionary) -> float: return sec * quick("agi") * lack(w)
func cycle(w: Dictionary) -> float: return w.cycle * (quick("agi") if w.get("manual", false) else 1.0)   # 拉栓、泵動
func recoil(w: Dictionary) -> float: return w.rec * lack(w) / up("str")
func aim_time(w: Dictionary) -> float: return w.aimTime * (quick("per") if not w.has("draw") else (quick("str") * lack(w) + quick("per")) / 2.0)   # 自己拉弦的弓：一半吃力量

# ---------------- 身體、背包、醫療 ----------------
func hp_max() -> int: return roundi(d.hp * up("con"))
func rows() -> int: return int(Items.d.rows) + pt("str") / 2
func heal(n: float) -> int: return roundi(n * up("int"))

# ---------------- 經驗與升級：每級 1 點，門檻第一次 100，之後每級多 100 ----------------
static func need(l: int) -> int: return 50 * l * (l + 1)       # 等級 l 要累計多少
static func level_of(x: float) -> int:
	var l := 0
	while need(l + 1) <= x + 1e-9: l += 1
	return l
static func cost(v: int) -> int: return maxi(0, v) / 5 + 1     # 目前 v 點，再加 1 點要花幾點
static func worth(key: String) -> float: return d.tier[d.foe.get(key.trim_prefix("kill:"), "normal")] if key.begins_with("kill:") else d.src.get(key, 0.0)
func level() -> int: return level_of(xp)
func points() -> int: return level() - spent                   # 還沒分配的點數

var pool := Callable()                                         # 連線時換成「交給房主平分」（crew.gd）
func earn(key: String) -> void:   # key：kill:infected、search、jam、service、revive
	if pool.is_valid(): pool.call(key)
	else: gain(worth(key))

func gain(n: float) -> void:
	var was := level()
	xp += n
	if level() == was: return
	Sfx.play("equip", 0.7)
	said.emit("升級了！等級 %d，有 %d 點可以分配（上面的「角色」）。" % [level(), points()], Color("ffd76a"))

func grow(k: String) -> bool:   # 花點數加 1 點屬性。成功後要叫 Player.grown()，生命與背包才會跟著變
	var c := cost(attr[k])
	if points() < c: return false
	attr[k] += 1
	spent += c
	return true

# ---------------- 存檔 ----------------
func pack() -> Dictionary: return {"name": name, "attr": attr.duplicate(), "xp": xp, "spent": spent}

func unpack(o: Dictionary) -> void:   # 第 4 段以前的存檔沒有這一份：屬性 0、等級 0
	name = o.get("name", MAGGIE)
	for k: String in attr: attr[k] = maxi(0, int(o.get("attr", {}).get(k, 0)))
	xp = maxf(0.0, o.get("xp", 0.0))
	spent = maxi(0, int(o.get("spent", 0)))
