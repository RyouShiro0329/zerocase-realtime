class_name Save
# 存檔（規則照 src/save.js）：一台手機一份，躺下休息那一刻存，存完整世界。版本不同、缺欄位都當成沒有存檔，不會讀到一半壞掉。
# 之後加新系統時，讀的地方一律用 get() 給預設值，舊存檔才接得上。
const VER := 1
static var path := "user://save.json"
static var next := {}          # 主選單按「繼續」時放這裡，遊戲場景載入時拿走

static func valid(s: Variant) -> bool:
	if not s is Dictionary or s.get("v", 0) != VER: return false
	return s.get("f") is String and s.get("fl") is Dictionary and s.get("bag") is Dictionary and s.get("me") is Dictionary and s.me.get("x") is float and s.me.get("z") is float

static func read() -> Dictionary:
	if not FileAccess.file_exists(path): return {}
	var j := JSON.new()   # 不用 parse_string：壞掉的存檔不必洗一排錯誤訊息
	return j.data if j.parse(FileAccess.get_file_as_string(path)) == OK and valid(j.data) else {}

# 先寫到旁邊的檔案、寫完整了才換上去：寫到一半沒電，舊的那一份還在
static func write(s: Dictionary) -> bool:
	var f := FileAccess.open(path + ".new", FileAccess.WRITE)
	if f == null: return false
	f.store_string(JSON.stringify(s))
	var ok := f.get_error() == OK
	f.close()
	return ok and DirAccess.rename_absolute(path + ".new", path) == OK

static func remove() -> void: if FileAccess.file_exists(path): DirAccess.remove_absolute(path)

static func summary(s: Dictionary) -> String:   # 「旅館 2 樓・麥琪　12/25 16:52 存的」
	var t := Time.get_datetime_dict_from_unix_time(int(s.get("at", 0)) + Time.get_time_zone_from_system().bias * 60)
	return "%s・%s　%d/%d %02d:%02d 存的" % [s.get("name", "旅館"), s.me.get("stats", {}).get("name", Stats.MAGGIE), t.month, t.day, t.hour, t.minute]
