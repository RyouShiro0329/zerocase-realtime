extends SceneTree
# 連線的傳輸層：開房、加入、保證送達、轉送與直連互換、斷線重連、滿房、離開、資料庫清乾淨。
# 用法：node tests/fake_rtdb.cjs 9100 & godot --headless --path godot -s tests/net.gd -- --db=http://127.0.0.1:9100
# 換成官方模擬器：加上 --real --tail=&ns=…（沒有 __log、__cut，改看房間裡剩下什麼）
var heard := {}      # 誰 → 收到的訊息
var states := {}
var words := {}      # 誰 → 失敗或結束時的話
var bad := 0
var real := false
var room := ""

func _initialize() -> void: run()

func run() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--db="): Net.url = a.substr(5)
		if a.begins_with("--tail="): Net.tail = a.substr(7)
		if a == "--real": real = true
	Net.try_direct = false
	await process_frame
	var a := add("露涅希亞")
	a.host()
	await until("開房：四位數房號 %s", func(): return a.ready_, func(): return a.code)
	room = a.code
	ok("名單只有自己", a.roster.size() == 1 and a.code.length() == 4)
	var x := add("走錯的人")
	x.join("0001")
	var xid := x.me   # 進不去的會自己收掉，先記下來
	await until("沒有這個房間：%s", func(): return words.has(xid), func(): return words[xid])
	var b := add("麥琪")
	var bid := b.me
	b.join(a.code)
	await until("加入：兩邊的名單都有兩個人", func(): return b.ready_ and a.roster.size() == 2 and b.roster.size() == 2)
	ok("名字對：%s、%s" % [a.name_of(b.me), b.name_of(a.me)], a.name_of(b.me) == "麥琪" and b.name_of(a.me) == "露涅希亞")
	b.rename("改名的人")
	await until("改名：房主看得到", func(): return a.name_of(b.me) == "改名的人")
	await flood("轉送：來回各 200 則，一則不漏、照順序", a, b, 200)
	ok("走的是轉送：%s" % a.how(b.me), not a.links[b.me].direct())
	for i in 40:
		b.show(a.me, i)
		await wait(0.02)
	await until("狀態只看最新的", func(): return states.get(b.me, -1) == 39)
	await ask("__cut")
	await flood("推送被切斷：自己重連，一則不漏", a, b, 60)
	b.set_process(false)   # 手機切到背景：整個程式停住
	for i in 30: a.send(b.me, ["n", i])
	await wait(5.5)
	ok("對方切到背景 5 秒以上，看得出斷線", a.how(b.me) == "斷線")
	b.set_process(true)
	await until("回來以後自動接上，補齊這段時間的 30 則", func(): return count(b, "n") == 30)
	if ClassDB.class_exists("WebRTCLibPeerConnection"):
		Net.try_direct = true
		b.redial(b.links[a.me], 0)
		await until("直連接通：%s", func(): return a.links[b.me].direct() and b.links[a.me].direct(), func(): return a.how(b.me), 15.0)
		await flood("直連：來回各 200 則，一則不漏、照順序", a, b, 200)
		var puts: int = JSON.parse_string(await ask("__log")).puts
		for i in 30:
			b.show(a.me, i)
			await wait(0.03)
		puts = JSON.parse_string(await ask("__log")).puts - puts
		ok("直連時不再往資料庫寫東西（只剩名片，1 秒寫 %d 次）" % puts, puts <= 1)
		b.links[a.me].rtc.close()
		await flood("直連斷掉：改回轉送，一則不漏", a, b, 60)
		await until("過幾秒自己再撥通直連", func(): return a.links[b.me].direct() and b.links[a.me].direct(), Callable(), 30.0)
	else: ok("直連外掛有載入", false)
	Net.try_direct = false
	var more: Array[Net] = []
	var ids: Array[String] = []
	for i in 3:
		more.append(add("隊友%d" % (i + 3)))
		more[i].join(a.code)
		ids.append(more[i].me)
		if i < 2: await until("第 %d 個人進來" % (i + 3), func(): return more[i].ready_)
	await until("第 5 個人進不來：%s", func(): return words.has(ids[2]), func(): return words[ids[2]])
	await until("四個人的名單都一樣", func(): return [a, b, more[0], more[1]].all(func(n): return n.roster.size() == 4))
	more[1].close()
	await until("有人離開，大家的名單少一個", func(): return [a, b, more[0]].all(func(n): return n.roster.size() == 3))
	a.drop(a.links[more[0].me])   # 假裝他離線很久、位子讓給別人了
	more[0].send(a.me, ["n", 1])
	await until("離線太久才回來：%s", func(): return words.has(ids[0]), func(): return words[ids[0]])
	a.close()
	await until("房主離開，隊友知道", func(): return words.has(bid))
	await until("大家都收拾好", func(): return root.get_children().filter(func(n): return n is Net).is_empty(), Callable(), 10.0)
	var log: Dictionary = JSON.parse_string(await ask("__log"))
	ok("資料庫清乾淨、沒有一次被規則擋下（%d、%s）" % [log.bad, str(log.root)], log.bad == 0 and log.root.is_empty())
	a = add("被強制關掉的人")   # App 被系統收掉：沒有機會說再見
	a.host()
	await until("再開一間", func(): return a.ready_)
	room = a.code
	a.free()
	Net.sweep(self)
	await wait(1.5)
	log = JSON.parse_string(await ask("__log"))
	ok("下次打開 App 時把上次留下的清掉", log.root.is_empty() and not FileAccess.file_exists(Net.LEFT))
	print("連線傳輸 全部通過" if bad == 0 else "連線傳輸 有 %d 項失敗" % bad)
	quit(mini(bad, 1))

func add(name: String) -> Net:
	var n := Net.make(name)
	root.add_child(n)
	heard[n.me] = []
	n.listening = true
	n.got.connect(func(from, m): heard[n.me].append([from, m]))
	n.glimpse.connect(func(from, v): states[from] = v)
	n.failed.connect(func(t): words[n.me] = t)
	n.ended.connect(func(t): words[n.me] = t)
	return n

func count(n: Net, k: String) -> int: return heard[n.me].filter(func(q): return q[1][0] == k).size()

func flood(name: String, a: Net, b: Net, n: int) -> void:
	heard[a.me].clear()
	heard[b.me].clear()
	var t := Time.get_ticks_msec()
	for i in n:
		a.send(b.me, ["n", i])
		b.send(a.me, ["n", i])
		if i % 5 == 0: await process_frame
	await until(name + "（%s 毫秒）", func(): return count(a, "n") >= n and count(b, "n") >= n, func(): return Time.get_ticks_msec() - t)
	for q: Net in [a, b]: if heard[q.me].map(func(x): return x[1][1]) != range(n): ok(name + "：順序不對", false)
	heard[a.me].clear()
	heard[b.me].clear()

func ask(what: String) -> String:   # 問假資料庫
	var h := HTTPRequest.new()
	root.add_child(h)
	h.request(Net.url + ("/gdrooms/%s.json?x=1%s" % [room, Net.tail] if real else "/" + what))
	var r: Array = await h.request_completed
	h.queue_free()
	var s: String = r[3].get_string_from_utf8()
	return JSON.stringify({"puts": 0, "bad": 0, "root": JSON.parse_string(s) if s != "null" else {}}) if real else s

func wait(sec: float) -> void: await create_timer(sec).timeout

func ok(name: String, cond: bool) -> void:
	print("通過 " if cond else "失敗 ", name)
	if not cond: bad += 1

func until(name: String, cond: Callable, more := Callable(), sec := 8.0) -> void:
	var t := Time.get_ticks_msec()
	while Time.get_ticks_msec() - t < sec * 1000.0:
		if cond.call(): return ok(name % more.call() if more.is_valid() else name, true)
		await process_frame
	ok(name.replace("%s", "（等不到）"), false)   # 後面的都靠這一項：不用再試了
	print("資料庫：", (await ask("__log")).left(1500), "\n話：", words)
	quit(1)
	await create_timer(99).timeout
