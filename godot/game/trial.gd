class_name Trial
# T-037 第 3 批試玩用，收尾前整個檔刪掉（連同 game.gd 叫它的那一行）：新開一局時，312 房地上放一排投擲物和兩把一樣的球棒。
# 只有手機上的正式版才放；自己測試、跑檢查時不放，加參數 --trial 才放。
const LIST := [["molotov", 2], ["molotov", 2], ["stone", 3], ["tin", 3], ["glassBottle", 3], ["glassBottle", 3], ["bat", 1], ["bat", 1], ["compBow", 1], ["arrow", 12]]

static func lay(lv: Level) -> void:
	for i in LIST.size(): lv.ground_add({"id": LIST[i][0], "n": LIST[i][1], "mag": 0, "at": Vector2(27.2 + (i % 5) * 0.4, 19.1 + i / 5 * 0.8), "st": []})
