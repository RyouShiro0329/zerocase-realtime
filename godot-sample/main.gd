extends Node3D
# 空白 3D 場景＋外掛檢查（rtc_check.gd）。畫面上顯示建置資訊、幀率，以及「啟動次數」（存在 user://，用來確認覆蓋安裝後存檔還在）。

const SAVE := "user://sample_save.json"

var build := "（沒有建置資訊）"
var runs := 0
var first := ""
var save_ok := true
var rtc: Node

func _ready() -> void:
	rtc = preload("res://rtc_check.gd").new()
	add_child(rtc)
	if FileAccess.file_exists("res://build_info.json"):
		var b = JSON.parse_string(FileAccess.get_file_as_string("res://build_info.json"))
		if b is Dictionary:
			build = "%s・%s" % [b.get("commit", "?"), b.get("time", "?")]
	if FileAccess.file_exists(SAVE):
		var s = JSON.parse_string(FileAccess.get_file_as_string(SAVE))
		if s is Dictionary:
			runs = int(s.get("runs", 0))
			first = str(s.get("first", ""))
	runs += 1
	if first == "":
		first = Time.get_datetime_string_from_system(false, true)
	var f := FileAccess.open(SAVE, FileAccess.WRITE)
	if f == null:
		save_ok = false
	else:
		f.store_string(JSON.stringify({"runs": runs, "first": first}))
		f.close()

func _process(dt: float) -> void:
	$Cube.rotate_y(dt * 0.9)
	$Cube.rotate_x(dt * 0.35)
	var t := "零號病例 Godot 樣品・外掛檢查\n"
	t += "建置：%s\n" % build
	t += "Godot %s・%s・%s\n" % [Engine.get_version_info().string, OS.get_name(), RenderingServer.get_current_rendering_method()]
	t += "畫面：%d x %d・每秒 %d 張\n" % [get_window().size.x, get_window().size.y, Engine.get_frames_per_second()]
	if save_ok:
		t += "啟動次數：%d（第一次：%s）\n覆蓋安裝後這個數字應該繼續增加，不會歸零" % [runs, first]
	else:
		t += "存檔讀寫失敗"
	t += "\n" + rtc.report()
	$UI/Info.text = t

# 自動檢查用：加 --check 參數時，檢查結束就把結果印出來並結束（給雲端的 Linux 跑）
func _physics_process(_dt: float) -> void:
	if "--check" in OS.get_cmdline_user_args() and rtc.done and rtc.stun != "查詢中" and rtc.https != "測試中":
		print("CHECK ", rtc.report().replace("\n", " | "))
		get_tree().quit(0 if rtc.state == "通過" else 1)
