// ===== 相容模式（Compatibility）的顏色規則，以及樣品怎麼配合 =====
// 1. 著色器寫出去的 ALBEDO 會被引擎當成 sRGB，用近似公式轉成線性：線性 = c(c(0.3053c + 0.6822) + 0.0125)。
// 2. 每一次繪製的結果，引擎都先編碼再存：存的值 = 1.055 × 線性^(1/2.4) − 0.055。
// 3. 有陰影的燈是「一盞燈畫一次、疊加上去」，疊加的是編碼後的值，所以兩盞燈一起開會比實際亮（實測亮 2.2 倍）。
// 樣品的做法：打光公式全部自己寫在 light() 裡（跟 three.js 的公式相同），每盞燈先把結果反算回去再交給引擎，
// 這樣存進畫面的就是線性亮度，多盞燈相加才正確；後製再讀這個線性亮度。
vec3 engine_fwd(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
// 反推：要給引擎什麼值，它用規則 1 轉完才剛好是 lin（牛頓法 3 次）
vec3 to_engine(vec3 lin) {
	lin = max(lin, vec3(0.0));
	vec3 c = sqrt(lin / 0.682171111);
	for (int i = 0; i < 3; i++) { vec3 f = engine_fwd(c) - lin; vec3 d = c * (c * 0.915918033 + 1.364342222) + 0.012522878; c = max(c - f / d, vec3(0.0)); }
	return c;
}
// 規則 2 的反函數：要存進畫面的值是 v，就先給引擎 inv_enc(v)
vec3 inv_enc(vec3 v) { return pow((max(v, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)); }
// 不打光的材質（彈道、後製）要讓畫面存的值剛好是 v
vec3 store(vec3 v) { return to_engine(inv_enc(v)) * step(vec3(0.00001), v); }
vec3 srgb_exact(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
// 鏡頭這一側擋住麥琪的牆只留牆腳（規則照 src/world.js 的 cutMat）
bool cut_away(vec3 wp, vec2 me) {
	if (wp.y <= 0.2) return false;
	vec2 d = wp.xz - me; float fr = dot(d, vec2(0.7071)); float la = abs(dot(d, vec2(0.7071, -0.7071)));
	return fr > 0.25 && fr < 9.0 && la < 2.2 + fr * 0.4;
}
