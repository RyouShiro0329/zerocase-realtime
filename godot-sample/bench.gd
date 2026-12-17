extends SceneTree
# 量遊戲規則本身的速度（不含畫面）：godot --headless -s bench.gd
func _init() -> void:
	var room: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://pack/room.json"))
	for n: int in [20, 50, 100]:
		var s := Sim.new(room); s.add_player(1); s.auto = true; s.set_count(n)
		for i in 600: s.step()
		var t := Time.get_ticks_usec()
		for i in 1800: s.step()
		var p: Dictionary = s.players[1]
		print("GDScript %d 隻：每步 %.4f 毫秒；30 秒後 打倒 %d 開槍 %d 麥琪 (%.3f, %.3f)" % [n, (Time.get_ticks_usec() - t) / 1800.0 / 1000.0, s.kills, s.shots, p.x, p.z])
	quit()
