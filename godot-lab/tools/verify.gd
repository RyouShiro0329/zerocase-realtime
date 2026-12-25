extends SceneTree
# 給 tools/verify.sh 用
const Store := preload("res://boot/pack_store.gd")
func _init() -> void:
	var a := OS.get_cmdline_user_args()
	var r := Store.read_signed(FileAccess.get_file_as_string(a[0]))
	var why: String = r.why if r.why != "" else Store.check_file(a[1], r.m)
	print("核對 正確：版本代碼 %d，殼第 %d 代" % [r.m.code, r.m.shell] if why == "" else "核對 失敗：" + why)
	quit()
