class_name Lie
extends RefCounted
# 躺下與起身：走到床邊坐下 → 轉身躺平（頭在床頭那一端）→ 才開始闔眼；起身反過來。沙發躺在坐墊上，地板找一個躺得下的方向。
# 只有畫面上的人移到床上，規則用的位置（Player.at）還是站著的那一點：感染者走得到、存檔讀回來不會卡在床裡。
# 床與沙發的尺寸照 tools/blender/hotel.py（單位公尺，乘 Level.U 換成格）。
const DOWN := 1.5        # 躺下要幾秒
const UP := 1.0          # 起身要幾秒
const TALL := Rig.HEIGHT * 0.5
const SIT := 0.45        # 前面這一段是坐下，後面是躺平
# 每一款：躺的那一面多高 top、頭頂離家具那一端多遠 crown、坐的地方離邊緣多遠 edge、腿縮多少 curl、可以躺的位置離中線多遠 lanes（床照鋪面上頭該放的位置，正的是面向床頭時的左手邊；沙發是往外的那一側）
const KIND := {
	"bed0": {"top": 0.56, "crown": 0.20, "edge": 0.26, "curl": 0.0, "lanes": [-0.42, 0.42]},
	"bed1": {"top": 0.54, "crown": 0.20, "edge": 0.26, "curl": 0.0, "lanes": [-0.42, 0.38]},
	"bed2": {"top": 0.52, "crown": 0.20, "edge": 0.26, "curl": 0.0, "lanes": [0.30]},   # 只剩一邊有得靠
	"sofa": {"top": 0.49, "crown": 0.20, "edge": 0.22, "curl": 0.75, "lanes": [0.10]},   # 比人短：腿要縮起來
	"lobbysofa": {"top": 0.45, "crown": 0.22, "edge": 0.22, "curl": 0.25, "lanes": [0.10]},
}
const BACK := {"N": Vector2.UP, "S": Vector2.DOWN, "W": Vector2.LEFT, "E": Vector2.RIGHT}
var out := Vector2.RIGHT     # 坐著時面向哪邊
var feet := Vector2.RIGHT    # 躺著時腳朝哪邊
var seat := Vector2.ZERO     # 坐在哪裡
var hip := Vector2.ZERO      # 躺平時骨盆在哪裡
var top := 0.0               # 躺的那一面多高
var curl := 0.0
var floor_ := false

static func on(lv: Level, p: Vector2, o: Dictionary, h: float) -> Lie:   # o：床或沙發。h：骨盆離腳底多高
	var r: Array = o.rect
	var l := Lie.new()
	var c := Vector2(r[0] + r[2], r[1] + r[3]) / 2.0
	var half := Vector2(r[2] - r[0], r[3] - r[1]) / 2.0
	var K: Dictionary = KIND[o.model]
	var head := Vector2.ZERO
	var side := Vector2.ZERO
	if o.bed:
		head = BACK[o.to]
		side = Vector2(-head.y, head.x)
		if (p - c).dot(side) < 0.0: side = -side
		if not lv.roomy(c + side * (absf(half.dot(side)) + Player.RADIUS + 0.02), Player.RADIUS): side = -side   # 站在床尾、那一側貼著牆：換另一側
	else:
		side = -BACK[o.to]
		head = Vector2(-side.y, side.x)   # 靠墊在這一端
	var end := absf(half.dot(head))      # 中心到頭那一端
	var wide := absf(half.dot(side))
	l.out = side
	l.feet = -head
	l.top = K.top * Level.U
	l.curl = K.curl
	var lanes: Array = K.lanes
	var left := Vector2(head.y, -head.x) if o.bed else side
	var lane := left * float(lanes[0])
	for x: float in lanes: if (left * x).dot(side) > lane.dot(side): lane = left * x   # 靠自己這一側的位置
	l.hip = c + lane * Level.U + head * (end - K.crown * Level.U - (TALL - h))
	var along := clampf((p - c).dot(head), (l.hip - c).dot(head) - 0.25, (l.hip - c).dot(head) + 0.05)
	l.seat = c + side * (wide - K.edge * Level.U) + head * along
	return l

static func ground(lv: Level, p: Vector2, dir: Vector2) -> Lie:   # 地板：先試背後，再往兩邊找躺得下的方向
	var l := Lie.new()
	l.floor_ = true
	l.curl = 0.12
	var best := -1
	for i in 16:
		var a := -dir.rotated((i + 1) / 2 * (1 if i % 2 else -1) * TAU / 16.0)   # 頭朝這邊
		var n := 0
		while n < 9 and lv.roomy(p + a * 0.1 * (n - 4), 0.13): n += 1
		if n > best:
			best = n
			l.feet = -a
		if n == 9: break
	l.out = l.feet
	l.seat = p
	l.hip = p
	return l

# k：躺下的程度 0～1。把人擺好，動作（縮腿、坐著的腿）交給 Rig.rest_pose
func put(me: Player, k: float) -> void:
	var a := smoothstep(0.0, SIT, k)
	var b := smoothstep(SIT, 1.0, k)
	var h := me.rig.hip()
	var q := yaw(me.dir).slerp(yaw(out), a).slerp(yaw(feet) * Quaternion(Vector3.RIGHT, -PI / 2.0), b)
	var up := Vector3(me.at.x, h.y, me.at.y)
	var low := Vector3(seat.x, top + 0.055, seat.y)
	var flat := Vector3(hip.x, top + 0.06, hip.y)
	me.quaternion = q
	me.position = up.lerp(low, a).lerp(flat, b) - q * h
	me.rig.lie = [a, b, curl, floor_]

static func yaw(d: Vector2) -> Quaternion: return Quaternion(Vector3.UP, atan2(d.x, d.y))
