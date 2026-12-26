class_name Jam
# 槍的狀態與卡彈（規則照 src/jam.js，數字在 pack/life.res）：狀態越差、越燙越容易卡。用機率決定，機率由看得到的狀態算出來。
static var d: Dictionary:
	get: return Needs.d.jam
static var kind: Dictionary:   # 故障種類：major 大故障（要拔彈匣）、lose 排除時掉一發、tip 說明
	get: return Needs.d.malf

static func cond_p(c: float) -> float: return 0.0 if c >= d.safe else d.p30 * pow((d.safe - maxf(0.0, c)) / (d.safe - 30.0), d.curve)
static func mag_p(g: Dictionary, c: float) -> float:   # 大彈匣比較容易供彈不良
	return cond_p(c) * (g.cap - d.magBase) / d.magPer if g.reload == "mag" and not g.has("revolver") and g.cap > d.magBase else 0.0
static func heat_p(h: float) -> float: return 1.0 if h >= 1.0 else 0.0 if h <= d.heatHot else pow((h - d.heatHot) / (1.0 - d.heatHot), 2.0)
static func major_share(c: float) -> float: return d.majorMin + (d.majorMax - d.majorMin) * clampf((d.safe - c) / d.safe, 0.0, 1.0)
static func chance(g: Dictionary, c: float, h := 0.0) -> float: return 1.0 - (1.0 - minf(1.0, cond_p(c) + mag_p(g, c))) * (1.0 - heat_p(h))

# 扣一次扳機：回傳故障種類，正常是空字串。左輪、鐵管霰彈槍只會不擊發；栓動、泵動沒有大故障
static func roll(g: Dictionary, c: float, h: float, rnd := randf) -> String:
	if rnd.call() >= chance(g, c, h): return ""
	if g.has("revolver") or g.has("dud"): return "misfire"
	if not g.has("manual"):
		var m := mag_p(g, c)
		var base := 1.0 - (1.0 - minf(1.0, cond_p(c))) * (1.0 - heat_p(h))
		if rnd.call() < m / (base + m): return "feed"
		if rnd.call() < major_share(c): return "feed" if rnd.call() < 0.5 else "bolt"
	return "misfire" if rnd.call() < 0.5 else "eject"

static func word(c: float) -> String: return "良好" if c >= d.safe else "磨損" if c >= 60.0 else "很差" if c >= 30.0 else "快壞了"
static func color(c: float) -> Color: return Color("9fc79a") if c >= d.safe else Color("e0c46a") if c >= 60.0 else Color("e0a46a") if c >= 30.0 else Color("e06a5a")
