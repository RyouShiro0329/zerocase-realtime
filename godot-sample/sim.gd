class_name Sim
extends RefCounted
# 樣品的遊戲規則。跟網頁測試場景的 webtest/sim.js 逐行對照：固定每秒 60 步、同一個亂數種子、同一張碰撞格子圖。
# 只有房主（multiplayer.is_server()）會跑這個；單人時自己就是房主。玩家用連線編號（peer id）當索引，第 3 段加第二個人不用改規則。
# 距離的單位是遊戲的格子（1 格約 1.9 公尺，跟即時版相同）

const TICK := 1.0 / 60.0
const PLAYER_SPEED := 1.7
const INF_SPEED := 0.7
const INF_R := 0.3
const REACH := 0.45
const WINDUP := 0.45
const ATTACK_CD := 1.3
const FIRE_CD := 0.12
const FIRE_RANGE := 13.0
const FIRE_DMG := 34.0
const HIT_R := 0.2
const INF_HP := 100.0
const DEAD_T := 2.6
const RESPAWN_MIN := 4.0
const M32 := 0xFFFFFFFF

var room: Dictionary
var gx0: float
var gz0: float
var gstep: float
var gw: int
var gh: int
var grid: PackedByteArray
var seed_a := 20261218
var players := {}          # 連線編號 → 玩家
var inf: Array[Dictionary] = []
var kills := 0
var shots := 0
var t := 0.0
var events: Array[Dictionary] = []   # 這一步發生的事（開槍），畫面那邊拿去畫彈道和火光
var auto := false
var wp := 0
var path: Array = []
var xs := PackedFloat64Array()
var zs := PackedFloat64Array()
var live := PackedByteArray()

func _init(room_: Dictionary) -> void:
	room = room_
	var g: Dictionary = room.grid
	gx0 = g.x0; gz0 = g.z0; gstep = g.step; gw = int(g.w); gh = int(g.h); grid = Marshalls.base64_to_raw(g.data)
	var r: Dictionary = room.room
	path = [[r.x0 + 2.2, r.z0 + 1.5], [r.x1 - 2.2, r.z0 + 1.5], [r.x1 - 2.2, r.z1 - 1.5], [r.x0 + 2.2, r.z1 - 1.5]]

# 跟 JavaScript 那邊同一個亂數（mulberry32），兩邊生出來的感染者位置才會一樣
func rand() -> float:
	seed_a = (seed_a + 0x6D2B79F5) & M32
	var x := seed_a
	x = ((x ^ (x >> 15)) * (x | 1)) & M32
	x = (x ^ ((x + (((x ^ (x >> 7)) * (x | 61)) & M32)) & M32)) & M32
	return float((x ^ (x >> 14)) & M32) / 4294967296.0

func add_player(id: int) -> Dictionary:
	var p := {"id": id, "x": float(room.spawn[0]) + 0.6 * players.size(), "z": float(room.spawn[1]), "fx": 1.0, "fz": 0.0, "mx": 0.0, "mz": 0.0, "aim": false, "fire_cd": 0.0, "moving": false, "bites": 0}
	players[id] = p
	return p

func blocked(x: float, z: float) -> bool:
	var i := int(floor((x - gx0) / gstep)); var j := int(floor((z - gz0) / gstep))
	return i < 0 or j < 0 or i >= gw or j >= gh or grid[j * gw + i] == 1

func move(u: Dictionary, dx: float, dz: float) -> void:
	if not blocked(u.x + dx, u.z): u.x += dx
	if not blocked(u.x, u.z + dz): u.z += dz

func nearest_player(x: float, z: float) -> Dictionary:
	var best := {}; var bd := 1e9
	for p: Dictionary in players.values():
		var d := Vector2(p.x - x, p.z - z).length()
		if d < bd: bd = d; best = p
	return best

func free_spot(min_d: float) -> Array:
	var r: Dictionary = room.room
	for k in 400:
		var x: float = r.x0 + rand() * (r.x1 - r.x0); var z: float = r.z0 + rand() * (r.z1 - r.z0)
		if blocked(x, z): continue
		var ok := true
		for p: Dictionary in players.values():
			if Vector2(x - p.x, z - p.z).length() < min_d: ok = false
		if ok: return [x, z]
	var p0: Dictionary = players.values()[0]
	return [p0.x, p0.z]

func set_count(n: int) -> void:
	while inf.size() > n: inf.pop_back()
	while inf.size() < n:
		var id := inf.size(); var s := free_spot(RESPAWN_MIN)
		inf.append({"id": id, "x": s[0], "z": s[1], "fx": 0.0, "fz": 1.0, "hp": INF_HP, "dead": 0.0, "wind": 0.0, "cd": 0.0, "sp": INF_SPEED * (0.85 + 0.3 * rand()), "look": id, "moving": false, "phase": rand() * 6.28})

# 自動測試：沿著房間繞圈，瞄準最近的感染者開槍
func autopilot(p: Dictionary) -> void:
	var w: Array = path[wp]; var dx: float = w[0] - p.x; var dz: float = w[1] - p.z; var d := sqrt(dx * dx + dz * dz)
	if d < 0.4: wp = (wp + 1) % path.size()
	var dd := d if d > 0.0 else 1.0
	p.mx = dx / dd; p.mz = dz / dd
	var best := {}; var bd := 6.0
	for e in inf:
		if e.dead > 0.0: continue
		var q := sqrt((e.x - p.x) * (e.x - p.x) + (e.z - p.z) * (e.z - p.z))
		if q < bd: bd = q; best = e
	p.aim = not best.is_empty()
	if p.aim: p.fx = (best.x - p.x) / bd; p.fz = (best.z - p.z) / bd

func step() -> void:
	var dt := TICK; t += dt; events.clear()
	for p: Dictionary in players.values():
		if auto and p.id == 1: autopilot(p)
		var ml := sqrt(p.mx * p.mx + p.mz * p.mz); p.moving = ml > 0.05
		if p.moving:
			var k: float = min(1.0, ml) / ml * PLAYER_SPEED * dt
			move(p, p.mx * k, p.mz * k)
			if not p.aim: p.fx = p.mx / ml; p.fz = p.mz / ml
		p.fire_cd -= dt
		if p.aim and p.fire_cd <= 0.0:
			p.fire_cd = FIRE_CD; shots += 1
			var hit := {}; var ht := FIRE_RANGE
			for e in inf:
				if e.dead > 0.0: continue
				var rx: float = e.x - p.x; var rz: float = e.z - p.z; var tt: float = rx * p.fx + rz * p.fz
				if tt < 0.0 or tt > ht: continue
				if absf(rx * p.fz - rz * p.fx) < HIT_R: ht = tt; hit = e
			if not hit.is_empty():
				hit.hp -= FIRE_DMG
				if hit.hp <= 0.0: hit.dead = dt; kills += 1
			events.append({"k": "fire", "x": p.x, "z": p.z, "fx": p.fx, "fz": p.fz, "len": ht, "hit": -1 if hit.is_empty() else hit.id})
	for e in inf:
		if e.dead > 0.0:
			e.dead += dt
			if e.dead > DEAD_T:
				var s := free_spot(RESPAWN_MIN); e.x = s[0]; e.z = s[1]; e.hp = INF_HP; e.dead = 0.0; e.wind = 0.0; e.cd = 0.0; e.look = (e.look + 1) % 1000
			continue
		var p := nearest_player(e.x, e.z)
		var dx: float = p.x - e.x; var dz: float = p.z - e.z; var d := sqrt(dx * dx + dz * dz)
		if d == 0.0: d = 1e-6
		e.fx = dx / d; e.fz = dz / d; e.cd -= dt; e.phase += dt * 4.0
		if e.wind > 0.0:
			e.wind -= dt; e.moving = false
			if e.wind <= 0.0:
				if d < REACH + 0.25: p.bites += 1
				e.cd = ATTACK_CD
			continue
		if d < REACH and e.cd <= 0.0: e.wind = WINDUP; e.moving = false; continue
		e.moving = d > REACH * 0.8
		if e.moving: move(e, e.fx * e.sp * dt, e.fz * e.sp * dt)
	# 互相推開，不要疊在一起。結果跟 sim.js 那個雙層迴圈相同；GDScript 讀字典比較慢，所以先把座標抄到陣列裡再比
	var n := inf.size(); var r2 := INF_R * INF_R
	if xs.size() != n: xs.resize(n); zs.resize(n); live.resize(n)
	for i in n: var e := inf[i]; xs[i] = e.x; zs[i] = e.z; live[i] = 0 if e.dead > 0.0 else 1
	for i in n:
		if live[i] == 0: continue
		var ax := xs[i]; var az := zs[i]
		for j in range(i + 1, n):
			if live[j] == 0: continue
			var dx := xs[j] - ax; var dz := zs[j] - az; var q := dx * dx + dz * dz
			if q >= r2 or q < 1e-8: continue
			var d := sqrt(q); var k := (INF_R - d) * 0.5 / d; var a := inf[i]; var b := inf[j]
			move(a, -dx * k, -dz * k); move(b, dx * k, dz * k)
			ax = a.x; az = a.z; xs[i] = ax; zs[i] = az; xs[j] = b.x; zs[j] = b.z
