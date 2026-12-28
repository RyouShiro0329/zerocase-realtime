class_name Opts
# 設定（音效、音量、畫質、角色畫得多清楚、鏡頭遠近、每秒張數），存在這支手機 user://settings.json。另外記開過幾局、走出去幾次。
const PATH := "user://settings.json"
const STEP := 10                 # 音量按一下調幾 %；最小就是一格，要完全沒聲音就關掉音效
static var d := {}

static func all() -> Dictionary:
	if d.is_empty():
		d = {"sound": true, "vol": 100, "fine": true, "sharp": true, "smooth": true, "near": false, "fps": true, "runs": 0, "wins": 0}
		var j := JSON.new()
		if FileAccess.file_exists(PATH) and j.parse(FileAccess.get_file_as_string(PATH)) == OK and j.data is Dictionary:
			for k: String in d: if typeof(j.data.get(k)) == typeof(d[k]) or k in ["vol", "runs", "wins"] and j.data.get(k) is float: d[k] = j.data[k]
			d.vol = snappedi(clampf(d.vol, STEP, 100), STEP)
	return d

static func on(k: String) -> bool: return all()[k]

static func put(k: String, v: Variant) -> void:
	all()[k] = v
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(d))
	apply()

static func apply() -> void:
	AudioServer.set_bus_mute(0, not on("sound"))
	AudioServer.set_bus_volume_db(0, linear_to_db(pow(all().vol / 100.0, 1.67)))   # 人耳聽到的大小大約是訊號大小的 0.6 次方：這樣 50% 聽起來才是一半
