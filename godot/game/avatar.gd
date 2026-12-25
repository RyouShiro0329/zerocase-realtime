class_name Avatar
# 頭像（照 src/avatar.js）：從手機選一張圖片，取中間的正方形、縮成小張 JPG，存在這支手機。主頁、房間名單、遊戲裡都用它；連線時送給大家（net.gd 的 _face）。
# 選圖片用安卓內建的選檔畫面，不用另外要權限：只讀得到玩家自己選的那一張。
const SIDE := 96
const MAX := 6000                 # 最多幾個位元組：信箱一格放得下好幾個人的
static var path := "user://avatar.jpg"
static var made := {}             # 檔案內容 → 貼圖，同一張只轉一次
static var own: Variant = null

static func mine() -> PackedByteArray:   # 我的頭像檔；沒選過是空的
	if own == null:
		var b := FileAccess.get_file_as_bytes(path) if FileAccess.file_exists(path) else PackedByteArray()
		own = b if valid(b) else PackedByteArray()
	return own

static func put(b: PackedByteArray) -> void:   # 空的＝改回預設
	own = b
	if b.is_empty():
		if FileAccess.file_exists(path): DirAccess.remove_absolute(path)
		return
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f: f.store_buffer(b)

static func face() -> Texture2D: return tex(mine()) if not mine().is_empty() else load("res://pack/face.webp")

static func valid(b: Variant) -> bool: return tex(b) != null   # 別人送來的也用這個檢查
static func tex(b: Variant) -> Texture2D:   # 不是合法的頭像就回傳 null
	if not b is PackedByteArray or b.size() < 100 or b.size() > MAX * 2 or b[0] != 0xFF or b[1] != 0xD8 or b[2] != 0xFF: return null
	if made.has(b): return made[b]
	var img := Image.new()
	var good := sized(b) == Vector2i(SIDE, SIDE) and img.load_jpg_from_buffer(b) == OK and img.get_size() == Vector2i(SIDE, SIDE)
	made[b] = ImageTexture.create_from_image(img) if good else null
	return made[b]

static func sized(b: PackedByteArray) -> Vector2i:   # 只看 JPG 檔頭寫的大小：別人送來的先看過再打開，小小一個檔也可能寫著 65535×65535
	var i := 2
	while i + 9 < b.size() and b[i] == 0xFF:
		if b[i + 1] in [0xC0, 0xC1, 0xC2]: return Vector2i(b[i + 7] << 8 | b[i + 8], b[i + 5] << 8 | b[i + 6])
		i += 2 + (b[i + 2] << 8 | b[i + 3])
	return Vector2i.ZERO

static func shrink(src: PackedByteArray) -> PackedByteArray:   # 圖片檔 → 頭像檔；打不開就是空的
	var img := Image.new()
	var e := FAILED
	var turn := 1
	if src.size() < 16: return []
	if src[0] == 0xFF and src[1] == 0xD8:
		e = img.load_jpg_from_buffer(src)
		turn = turned(src)
	elif src[0] == 0x89 and src[1] == 0x50: e = img.load_png_from_buffer(src)
	elif src.slice(0, 4).get_string_from_ascii() == "RIFF": e = img.load_webp_from_buffer(src)
	if e != OK or img.is_empty(): return []
	var n := mini(img.get_width(), img.get_height())
	img = img.get_region(Rect2i((img.get_width() - n) / 2, (img.get_height() - n) / 2, n, n))
	img.convert(Image.FORMAT_RGBA8)
	img.resize(SIDE, SIDE, Image.INTERPOLATE_LANCZOS if n < 600 else Image.INTERPOLATE_TRILINEAR)
	var flat := Image.create_empty(SIDE, SIDE, false, Image.FORMAT_RGBA8)   # 透明的地方墊深色
	flat.fill(Color("111111"))
	flat.blend_rect(img, Rect2i(0, 0, SIDE, SIDE), Vector2i.ZERO)
	if turn in [5, 6]: flat.rotate_90(CLOCKWISE)
	elif turn in [7, 8]: flat.rotate_90(COUNTERCLOCKWISE)
	elif turn in [3, 4]: flat.rotate_180()
	if turn in [2, 4, 5, 7]: flat.flip_x()
	flat.convert(Image.FORMAT_RGB8)
	var q := 0.85
	var out := flat.save_jpg_to_buffer(q)
	while out.size() > MAX and q > 0.3:
		q -= 0.1
		out = flat.save_jpg_to_buffer(q)
	return out

static func turned(b: PackedByteArray) -> int:   # 手機拍的照片常常是躺著存的，要轉幾度寫在檔頭（EXIF 0x0112，1～8）
	var i := 2
	while i + 20 < b.size() and b[i] == 0xFF:
		var n := b[i + 2] << 8 | b[i + 3]
		if b[i + 1] == 0xE1 and b.slice(i + 4, i + 8).get_string_from_ascii() == "Exif":
			var o := i + 10
			var big := b[o] == 0x4D
			var num := func(p: int, k: int) -> int:
				var v := 0
				if p >= 0 and p + k <= b.size(): for j in k: v = v << 8 | b[p + (j if big else k - 1 - j)]
				return v
			var p: int = o + num.call(o + 4, 4)
			for k in mini(num.call(p, 2), 64): if num.call(p + 2 + k * 12, 2) == 0x0112: return clampi(num.call(p + 10 + k * 12, 2), 1, 8)
			return 1
		i += 2 + n
	return 1

static func choose(done: Callable) -> void:   # 打開手機的選檔畫面。done(頭像檔、要跟玩家說的話)；沒選就什麼都不做
	var cb := func(ok: bool, files: PackedStringArray, _i: int) -> void:
		if not ok or files.is_empty(): return
		var b := shrink(FileAccess.get_file_as_bytes(files[0]))
		done.call(b, "" if not b.is_empty() else "這張圖片打不開，換一張 JPG 或 PNG 試試。")
	var can := DisplayServer.has_feature(DisplayServer.FEATURE_NATIVE_DIALOG_FILE)
	if not can or DisplayServer.file_dialog_show("選頭像", "", "", false, DisplayServer.FILE_DIALOG_MODE_OPEN_FILE, ["*.jpg,*.jpeg,*.png,*.webp;圖片;image/jpeg,image/png,image/webp"], cb) != OK: done.call(PackedByteArray(), "這支手機開不了選圖片的畫面。")
