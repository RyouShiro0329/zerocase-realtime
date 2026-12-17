class_name Updater
extends Control
# 安卓試玩版的更新檢查（主人 2026-12-18 同意方案 1）。
# 開遊戲時讀成品網站上的 version.json；網站上的版本代碼比自己大，就跳出新舊版本，主人按「更新」才用瀏覽器下載 APK，再由主人按安裝。
# - 只連我們自己的網址：下載連結用下面寫死的 BASE 組出來，不用 version.json 裡給的任何網址。
# - 沒有網路、逾時、檔案讀不懂：什麼都不顯示，照常玩。檢查是背景進行，不會擋住遊戲。
# - 存檔：同一個套件名稱、同一把簽章、版本代碼變大，覆蓋安裝不會動到 user:// 裡的存檔。

const BASE := "https://ryoushiro0329.github.io/zerocase-godot-sample/"
const APK := "zerocase-godot-sample.apk"

var my_code := 0
var my_commit := ""
var base := BASE
var req: HTTPRequest
var box: PanelContainer
var status := "沒有檢查"   # 給畫面上顯示用

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT); mouse_filter = Control.MOUSE_FILTER_IGNORE
	var test := false
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--update-base="): base = a.substr(14); test = true   # 雲端測試用：改連本機的假網站
	if OS.get_name() != "Android" and not test: return   # 只有 APK 要檢查（網頁版本來就是最新的）
	req = HTTPRequest.new(); req.timeout = 6.0; add_child(req)
	req.request_completed.connect(_done)
	status = "檢查中"
	if req.request(base + "version.json?t=%d" % Time.get_unix_time_from_system()) != OK: status = "檢查失敗"

func _done(result: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
	if result != HTTPRequest.RESULT_SUCCESS or code != 200: status = "檢查失敗（沒有網路或網站沒回應）"; return
	var v = JSON.parse_string(body.get_string_from_utf8())
	if not (v is Dictionary) or not v.has("code"): status = "檢查失敗（格式不對）"; return
	var new_code := int(v.code)
	if new_code <= my_code: status = "已是最新版"; return
	status = "有新版"
	show_box(new_code, str(v.get("commit", "?")), str(v.get("time", "")))

func is_open() -> bool: return box != null and is_instance_valid(box) and not box.is_queued_for_deletion()

func show_box(new_code: int, new_commit: String, new_time: String) -> void:
	var k := clampf(get_viewport().get_visible_rect().size.y / 720.0 * 1.15, 0.6, 3.5)
	box = PanelContainer.new()
	var sb := StyleBoxFlat.new(); sb.bg_color = Color(0.07, 0.08, 0.1, 0.96); sb.border_color = Color.html("#b4322b"); sb.set_border_width_all(int(2 * k)); sb.set_content_margin_all(18 * k)
	box.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", int(12 * k)); box.add_child(v)
	var t := Label.new(); t.add_theme_font_size_override("font_size", int(21 * k))
	t.text = "有新版本\n目前：建置 %s（版本代碼 %d）\n新版：建置 %s（版本代碼 %d）%s\n按「更新」會用瀏覽器下載，下載完再按「安裝」。存檔會留著。" % [my_commit, my_code, new_commit, new_code, ("\n新版建置時間：" + new_time) if new_time != "" else ""]
	v.add_child(t)
	var h := HBoxContainer.new(); h.add_theme_constant_override("separation", int(16 * k)); h.alignment = BoxContainer.ALIGNMENT_END; v.add_child(h)
	var later := Button.new(); later.text = "稍後"; later.add_theme_font_size_override("font_size", int(21 * k)); later.custom_minimum_size = Vector2(120 * k, 48 * k); h.add_child(later)
	var go := Button.new(); go.text = "更新"; go.add_theme_font_size_override("font_size", int(21 * k)); go.custom_minimum_size = Vector2(120 * k, 48 * k); h.add_child(go)
	later.pressed.connect(func(): box.queue_free(); box = null; status = "有新版（稍後）")
	go.pressed.connect(func(): OS.shell_open(base + APK); box.queue_free(); box = null; status = "已開啟下載")
	add_child(box)
	box.reset_size(); box.position = (get_viewport().get_visible_rect().size - box.get_combined_minimum_size()) * 0.5
