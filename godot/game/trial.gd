class_name Trial
# T-037 試玩用，收尾前整個檔刪掉（連同 game.gd 叫它的那一行）：新開一局時，312 房地上放一排新武器。
# 只有手機上的正式版才放；自己測試、跑檢查時不放，加參數 --trial 才放。
const LIST := ["screwdriver", "kitchenKnife", "pan", "hammer", "baton", "pipe", "bat", "nailBat", "woodSpear", "spear", "machete", "nailBat"]   # 最後一把釘棒快壞了，拿來看壞掉的樣子
const FAR := [["slingshot", 1], ["pvcBow", 1], ["compBow", 1], ["crossbow", 1], ["pipeGun", 1], ["steelShot", 40], ["arrow", 20], ["arrow", 20], ["crossBolt", 12], ["shell", 12]]

static func lay(lv: Level) -> void:
	for i in LIST.size(): lv.ground_add({"id": LIST[i], "n": 1, "mag": 21 if i == LIST.size() - 1 else 0, "at": Vector2(27.0 + (i % 6) * 0.36, 19.1 + i / 6 * 0.8), "st": []})
	for i in FAR.size(): lv.ground_add({"id": FAR[i][0], "n": FAR[i][1], "mag": 1 if i < 5 else 0, "at": Vector2(27.4 + (i % 5) * 0.4, 20.4 + i / 5 * 0.5), "st": []})
