class_name ShadowPanel
extends PanelContainer
# 陰影調整面板（主人 2026-12-18 要的）：手機上即時調整手電筒陰影，畫面直接顯示實際用到的值，截圖就能回報。
# 對照用：建議 1（24 位元＋2048＋稍小偏移）、建議 2（24 位元＋2048＋偏移 0.008／0.05，主人手機上還有淡淡的顆粒）、建議 3 加大偏移；三組都把柔化品質設成 2。「舊設定」＝16 位元（主人手機上整面點點）。
# 「只畫背面」單獨一個開關：雲端試過會在遠牆上做出網狀點點（房間的牆只有一層面），留著讓主人在手機上比較。
# 也顯示手機 GPU 的資訊、陰影圖的深度位元數、柔化品質（引擎對手機另有一組預設值）與著色器浮點精度的實測結果。

# 預設＝主人手機實測的「只改深度」那組（2026-12-18，APK 0f9cfee，三星 Xclipse 940，Godot 透過 ANGLE 跑在 Vulkan 上）：
#   24 位元深度、陰影圖 1024、偏移 0.03／0.5、柔化品質 0 → 遠牆完全乾淨、影子接在腳底；100 隻 5 分鐘平均 119.8、最低 105.4，規則 0.71 毫秒。
#   舊設定（16 位元，其餘相同）→ 整面網狀點點；建議 2（24 位元，但偏移 0.008／0.05、圖 2048、品質 2）→ 還有一層淡淡的顆粒。
#   結論（主人）：深度精度和偏移都有關，16 位元不夠、偏移太小也不行；陰影圖和柔化不用加大。
const DEF_BIAS := 0.03
const DEF_NBIAS := 0.5
const DEF_SIZE := 1024
const DEF_BITS16 := false
const DEF_Q := 0
const DEF_RANGE := 15.0
const DEF_BLUR := 0.1
const SIZES := [512, 1024, 2048, 4096]
# 省效能（較弱的手機）：深度維持 24 位元（16 位元會整面點點，這一項不能省）；手電筒陰影圖 512、月光陰影圖 1024、柔化 0。
# 陰影圖變小、一格變大，法線偏移換算到世界的距離會跟著變大，所以法線偏移減半，影子才不會離開腳底
const SAVER := {"size": 512, "msize": 1024, "bias": 0.03, "nbias": 0.25, "q": 0}
const Q_NAME := ["0 硬邊", "1 很低", "2 低", "3 中", "4 高", "5 最高"]

var g: Node            # game.gd
var k := 1.0
var vals := {}
var labels := {}
var info: Label
var prec := "測試中"
var def_q := 0
var def_msize := 2048
var ui_ready := false
var shadow_off := false

func q_default() -> int:   # 引擎對這個平臺的預設柔化品質（手機另有一組 .mobile 的設定）
	return int(ProjectSettings.get_setting_with_override("rendering/lights_and_shadows/positional_shadow/soft_shadow_filter_quality"))

func defaults() -> Dictionary:
	return {"bias": DEF_BIAS, "nbias": DEF_NBIAS, "size": DEF_SIZE, "bits16": DEF_BITS16, "range": DEF_RANGE, "blur": DEF_BLUR, "q": DEF_Q, "back": false, "moon": true, "msize": def_msize}

func _ready() -> void:
	def_q = q_default(); def_msize = int(ProjectSettings.get_setting_with_override("rendering/lights_and_shadows/directional_shadow/size")); vals = defaults()
	visible = false; mouse_filter = Control.MOUSE_FILTER_STOP
	k = clampf(get_viewport().get_visible_rect().size.y / 720.0 * 1.15, 0.6, 3.5)
	var sb := StyleBoxFlat.new(); sb.bg_color = Color(0.06, 0.07, 0.09, 0.88); sb.border_color = Color.html("#b4322b"); sb.set_border_width_all(int(2 * k)); sb.set_content_margin_all(10 * k)
	add_theme_stylebox_override("panel", sb)
	var sc := ScrollContainer.new(); sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED; add_child(sc)
	var v := VBoxContainer.new(); v.add_theme_constant_override("separation", int(6 * k)); v.size_flags_horizontal = Control.SIZE_EXPAND_FILL; sc.add_child(v)
	var h1 := HBoxContainer.new(); h1.add_theme_constant_override("separation", int(6 * k)); v.add_child(h1)
	h1.add_child(btn("建議 1 提高精度", func(): preset({"bits16": false, "size": 2048, "bias": 0.02, "nbias": 0.3, "q": 2})))
	h1.add_child(btn("建議 2 精度＋小偏移", func(): preset({"bits16": false, "size": 2048, "bias": 0.008, "nbias": 0.05, "q": 2})))
	var h2 := HBoxContainer.new(); h2.add_theme_constant_override("separation", int(6 * k)); v.add_child(h2)
	h2.add_child(btn("建議 3 加大偏移", func(): preset({"bias": 0.08, "nbias": 1.5, "q": 2})))
	h2.add_child(btn("還原預設", func(): vals = defaults(); shadow_off = false; apply()))
	var h4 := HBoxContainer.new(); h4.add_theme_constant_override("separation", int(6 * k)); v.add_child(h4); v.move_child(h4, 3)
	h4.add_child(btn("省效能（較弱手機）", func(): preset(SAVER)))
	h4.add_child(btn("舊設定（16 位元）", func(): preset({"bits16": true, "size": 1024, "bias": 0.03, "nbias": 0.5, "q": 0})))   # ce976a8～2a179ec 在手機上的實際設定
	var h3 := HBoxContainer.new(); h3.add_theme_constant_override("separation", int(6 * k)); v.add_child(h3)
	labels["off"] = btn("關閉手電筒陰影", func(): shadow_off = not shadow_off; apply()); h3.add_child(labels.off)
	labels["fix"] = btn("固定照遠牆", func(): g.set_fixed(not g.fixed); refresh()); h3.add_child(labels.fix)
	h3.add_child(btn("收起", func(): visible = false; g.update_buttons()))
	row(v, "偏移", "bias", func(d): vals.bias = clampf(vals.bias + d * 0.005, 0.0, 0.5))
	row(v, "法線偏移", "nbias", func(d): vals.nbias = clampf(vals.nbias + d * 0.05, 0.0, 5.0))
	row(v, "陰影圖大小", "size", func(d): vals.size = SIZES[clampi(SIZES.find(vals.size) + d, 0, SIZES.size() - 1)])
	row(v, "深度位元數", "bits16", func(_d): vals.bits16 = not vals.bits16)
	row(v, "照射範圍（陰影遠平面）", "range", func(d): vals.range = clampf(vals.range + d, 13.0, 40.0))
	row(v, "柔化程度", "blur", func(d): vals.blur = clampf(vals.blur + d * 0.05, 0.0, 4.0))
	row(v, "柔化品質", "q", func(d): vals.q = clampi(vals.q + d, 0, 5))
	row(v, "只畫背面進陰影圖", "back", func(_d): vals.back = not vals.back)
	row(v, "月光陰影", "moon", func(_d): vals.moon = not vals.moon)
	row(v, "月光陰影圖大小", "msize", func(d): vals.msize = SIZES[clampi(SIZES.find(vals.msize) + d, 0, SIZES.size() - 1)])
	info = lab(""); info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART; v.add_child(info)
	precision_test()
	apply()
	ui_ready = true

func lab(t: String) -> Label:
	var l := Label.new(); l.text = t; l.add_theme_font_size_override("font_size", int(15 * k)); l.add_theme_color_override("font_color", Color.html("#f0ece0")); return l

func btn(t: String, f: Callable) -> Button:
	var b := Button.new(); b.text = t; b.focus_mode = Control.FOCUS_NONE; b.add_theme_font_size_override("font_size", int(15 * k)); b.custom_minimum_size = Vector2(0, 40 * k); b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.pressed.connect(f); return b

func row(parent: Control, name: String, key: String, f: Callable) -> void:
	var h := HBoxContainer.new(); h.add_theme_constant_override("separation", int(6 * k)); parent.add_child(h)
	var l := lab(name); l.size_flags_horizontal = Control.SIZE_EXPAND_FILL; h.add_child(l)
	var minus := btn("－", func(): f.call(-1); apply()); minus.custom_minimum_size = Vector2(48 * k, 40 * k); minus.size_flags_horizontal = Control.SIZE_SHRINK_END; h.add_child(minus)
	var vl := lab(""); vl.custom_minimum_size = Vector2(90 * k, 0); vl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; h.add_child(vl); labels[key] = vl
	var plus := btn("＋", func(): f.call(1); apply()); plus.custom_minimum_size = Vector2(48 * k, 40 * k); plus.size_flags_horizontal = Control.SIZE_SHRINK_END; h.add_child(plus)

func preset(p: Dictionary) -> void:
	vals = defaults(); shadow_off = false
	for key in p: vals[key] = p[key]
	apply()

func apply() -> void:
	if ui_ready: g.stats.note("切換陰影設定")
	var fl: SpotLight3D = g.flash
	# 「關閉手電筒陰影」用陰影透明度 0，不是把陰影關掉：沒有陰影的燈引擎會跟其他燈合在同一次畫，樣品自己算的亮度換算就會錯（整個畫面變白）
	fl.shadow_enabled = true; fl.shadow_opacity = 0.0 if shadow_off else 1.0
	fl.shadow_bias = vals.bias; fl.shadow_normal_bias = vals.nbias; fl.shadow_blur = vals.blur; fl.shadow_reverse_cull_face = vals.back
	fl.spot_range = vals.range; RenderingServer.global_shader_parameter_set("zc_flash_range", vals.range)
	g.vp.positional_shadow_atlas_size = vals.size; g.vp.positional_shadow_atlas_16_bits = vals.bits16
	RenderingServer.positional_soft_shadow_filter_set_quality(vals.q as RenderingServer.ShadowQuality)
	RenderingServer.directional_shadow_atlas_set_size(vals.msize, false)   # 月光也用 24 位元
	g.moon.shadow_enabled = vals.moon   # 月光陰影另外一個開關（關掉的話月光會穿過屋頂照進室內，整個畫面變亮）
	refresh()

func summary() -> String:
	if shadow_off: return "陰影：手電筒陰影關閉・月光 %s" % ("開" if vals.moon else "關")
	return "陰影：偏移 %.3f・法線 %.2f・圖 %d・%s\n　　　範圍 %d・柔化 %.2f・品質 %d・背面 %s・月光 %s（%d）" % [vals.bias, vals.nbias, vals.size, "16 位元" if vals.bits16 else "24 位元", int(vals.range), vals.blur, vals.q, "開" if vals.back else "關", "開" if vals.moon else "關", vals.msize]

func gpu_line() -> String:   # 放在左上角數字裡，截圖一定拍得到
	return "GPU：%s・浮點 %s・預設柔化 %d" % [RenderingServer.get_video_adapter_name(), prec.get_slice("（", 0), def_q]

func refresh() -> void:
	if labels.is_empty(): return
	labels.bias.text = "%.3f" % vals.bias; labels.nbias.text = "%.2f" % vals.nbias; labels.size.text = str(vals.size)
	labels.bits16.text = "16 位元" if vals.bits16 else "24 位元"; labels.range.text = "%d" % int(vals.range); labels.blur.text = "%.2f" % vals.blur
	labels.msize.text = str(vals.msize); labels.q.text = Q_NAME[vals.q]; labels.back.text = "開" if vals.back else "關"; labels.moon.text = "開" if vals.moon else "關"
	labels.off.text = "打開手電筒陰影" if shadow_off else "關閉手電筒陰影"; labels.fix.text = "取消固定" if g.fixed else "固定照遠牆"
	info.text = "GPU：%s（%s）\n繪圖介面：%s\n裝置：%s・%s\n著色器浮點精度：%s\n這個平臺預設的柔化品質：%s\n手電筒陰影：%s・%s，%s，近平面由引擎固定（沒有設定可調）\n%s" % [
		RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_vendor(), RenderingServer.get_video_adapter_api_version(),
		OS.get_name(), OS.get_model_name(), prec, Q_NAME[def_q],
		"陰影圖 %d×%d" % [vals.size, vals.size], "深度 16 位元" if vals.bits16 else "深度 24 位元", "遠平面 %d" % int(vals.range), summary()]

# 著色器浮點精度：讓 GPU 算 (1 + 1/4096) − 1。高精度（highp）算得出來，中精度（mediump）會變成 0
func precision_test() -> void:
	var sv := SubViewport.new(); sv.size = Vector2i(4, 4); sv.render_target_update_mode = SubViewport.UPDATE_ONCE; sv.transparent_bg = false; add_child(sv)
	var cr := ColorRect.new(); cr.size = Vector2(4, 4); sv.add_child(cr)
	var m := ShaderMaterial.new(); m.shader = Shader.new()
	m.shader.code = "shader_type canvas_item; uniform float e = 0.000244140625; uniform float e2 = 0.000000059604645; void fragment(){ float a = ((1.0 + e) - 1.0) / e; float b = ((1.0 + e2) - 1.0) / e2; COLOR = vec4(clamp(a, 0.0, 1.0), clamp(b, 0.0, 1.0), 0.0, 1.0); }"
	cr.material = m
	await RenderingServer.frame_post_draw; await RenderingServer.frame_post_draw
	var c := sv.get_texture().get_image().get_pixel(1, 1)
	prec = ("高精度（highp）" if c.g > 0.5 else "高精度（1/4096 有，更細的沒有）") if c.r > 0.5 else "中精度（mediump，1/4096 算不出來）"
	sv.queue_free(); refresh()
