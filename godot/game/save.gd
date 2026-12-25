class_name Save
# 存檔（規則照 src/save.js）：一台手機一份，躺下休息那一刻存，存完整世界。版本不同、缺欄位都當成沒有存檔，不會讀到一半壞掉。
# 之後加新系統時，讀的地方一律用 get() 給預設值，舊存檔才接得上。
# 一起玩也用這一份，存在房主的手機：team 裡每個隊友一筆（裝置編號 → 角色、在哪一層、站在哪）。這次沒來的那一筆原封不動留著，下次用同一支手機加入就接回去。
const VER := 1
static var path := "user://save.json"
static var next := {}          # 主選單按「繼續」時放這裡，遊戲場景載入時拿走
static var id := ""

static func dev() -> String:   # 這支手機的編號：第一次用到時隨機產生，房主靠它認出上次的隊友
	const P := "user://device.txt"
	if id == "" and FileAccess.file_exists(P): id = FileAccess.get_file_as_string(P).strip_edges()
	if is_dev(id): return id
	id = "d"
	for i in 11: id += "abcdefghijklmnopqrstuvwxyz0123456789"[randi() % 36]
	var f := FileAccess.open(P, FileAccess.WRITE)
	if f: f.store_string(id)
	return id
static func is_dev(s: String) -> bool: return s.length() == 12 and s.begins_with("d") and s.is_valid_identifier()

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

static func mate(o: Variant) -> Dictionary:   # 隊友那一筆：缺東西就當成沒有
	if not o is Dictionary or not o.get("f") is String or not o.get("x") is float or not o.get("z") is float: return {}
	return o if ["vit", "needs", "stats", "bag"].all(func(k): return o.get(k) is Dictionary) else {}

static func remove() -> void: if FileAccess.file_exists(path): DirAccess.remove_absolute(path)

static func summary(s: Dictionary) -> String:   # 「旅館 2 樓・麥琪　12/25 16:52 存的」
	var t := Time.get_datetime_dict_from_unix_time(int(s.get("at", 0)) + Time.get_time_zone_from_system().bias * 60)
	var n: int = s.get("team", {}).size()
	return "%s・%s%s　%d/%d %02d:%02d 存的" % [s.get("name", "旅館"), s.me.get("stats", {}).get("name", Stats.MAGGIE), "和 %d 個隊友" % n if n > 0 else "", t.month, t.day, t.hour, t.minute]

static func mates(s: Dictionary) -> PackedStringArray:   # 上次一起的隊友叫什麼
	return PackedStringArray(s.get("team", {}).values().map(func(o): return str(o.get("stats", {}).get("name", "隊友"))))
