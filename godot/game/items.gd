class_name Items
# 道具、槍、近戰、改裝的資料表。內容由 tools/pack 從舊版 src/gear.js 帶過來，這裡只讀不改。
static var _d := {}
static var d: Dictionary:        # 用到才讀：轉檔的時候這個檔還不存在
	get:
		if _d.is_empty(): _d = load("res://pack/items.res").get_meta("d")
		return _d
static var defs: Dictionary:
	get: return d.items
static var wpn: Dictionary:
	get: return d.wpn
static var melee: Dictionary:
	get: return d.melee
static var toss: Dictionary:     # 丟得出去的東西
	get: return d.toss
static var part: Dictionary:
	get: return d.part
const ORDER := ["firearm", "melee-weapon", "healing", "treatment", "food", "tool", "ammunition", "material"]   # 背包照這個順序排
const MODE := {"bolt": "栓動，每發手動拉槍機", "semi": "半自動", "pump": "泵動，每發手動上膛", "one": "單發"}

static func has(id: String) -> bool: return defs.has(id)
static func title(id: String) -> String: return defs[id].name
static func amount(id: String, n: int) -> String: return title(id) + (" ×%d" % n if n > 1 else "")   # 「繃帶 ×2」
static func gun(id: String) -> bool: return wpn.has(id)   # 遠程武器都算，弓弩也在裡面
static func bow(id: String) -> bool: return wpn.has(id) and wpn[id].cls == "bow"   # 弓弩、彈弓：沒有狀態，不卡彈、不能保養改裝
static func dur(id: String) -> int: return int(melee.get(id, {}).get("dur", 0))   # 近戰武器全新時的耐久；0＝不會壞
static func wear(id: String, n: int) -> String: return "%d/%d" % [n if n > 0 else dur(id), dur(id)]
static func worn(id: String, n: int) -> bool: return n > 0 and n * 5 <= dur(id)    # 剩兩成，快壞了

static var icons := {}            # 要留著：畫到介面上的圖沒有人留著就會被收掉，變成白塊
static func icon(id: String) -> Texture2D:   # 有些道具還沒有圖：回傳 null，畫名字
	if not icons.has(id):
		var f: String = defs[id].icon
		icons[id] = load("res://pack/icons/" + f.get_file()) if f != "" else null
	return icons[id]

# 搜到東西時的叫法（照舊版：醫療用品、材料用簡短的名字）
static func found_name(id: String) -> String: return d.found.get(id, title(id))

# 翻找的聲音照搜的是什麼（照 main.js 的 srchSnd）
static func search_sound(ob: Dictionary) -> String:
	var n: String = ob.get("name", "")
	var any := func(s: String, words: Array) -> bool: return words.any(func(w): return w in s)
	if "紙箱" in n + ob.get("text", ""): return "search_box"
	if any.call(n, ["印表機", "登記簿", "公佈欄"]): return "search_paper"
	if any.call(n, ["置物櫃", "檔案櫃", "烘衣機"]): return "search_metal"
	return d.sound.get(ob.kind, "rummage")
