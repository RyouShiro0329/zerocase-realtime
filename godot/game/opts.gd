class_name Opts
# 設定（音效、畫質、每秒張數），存在這支手機 user://settings.json。另外記開過幾局、走出去幾次。
const PATH := "user://settings.json"
static var d := {}

static func all() -> Dictionary:
	if d.is_empty():
		d = {"sound": true, "fine": true, "fps": true, "runs": 0, "wins": 0}
		var j := JSON.new()
		if FileAccess.file_exists(PATH) and j.parse(FileAccess.get_file_as_string(PATH)) == OK and j.data is Dictionary:
			for k: String in d: if typeof(j.data.get(k)) == typeof(d[k]) or k in ["runs", "wins"] and j.data.get(k) is float: d[k] = j.data[k]
	return d

static func on(k: String) -> bool: return all()[k]

static func put(k: String, v: Variant) -> void:
	all()[k] = v
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(d))
	apply()

static func apply() -> void: AudioServer.set_bus_mute(0, not on("sound"))
