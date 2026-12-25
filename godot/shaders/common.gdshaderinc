// ===== 相容模式（Compatibility）的顏色規則，以及這個專案怎麼配合（雲端實測 2026-12-25） =====
// 1. ALBEDO、EMISSION 寫進去的值會被引擎當成 sRGB，用近似公式轉成線性：線性 = c(c(0.3053c + 0.6822) + 0.0125)。
// 2. 每一次繪製的結果，引擎都先編碼再存：存的值 = 1.055 × 線性^(1/2.4) − 0.055。
// 3. 有陰影的燈是「一盞燈畫一次、疊加上去」，疊加的是編碼後的值，兩盞燈一起開會比實際亮。
// 做法：3D 畫在 HDR 子視窗（存得下超過 1 的亮度），每盞燈先反算再交給引擎，存進畫面的就是線性亮度，相加才正確；後製再讀它。
vec3 engine_fwd(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
vec3 to_engine(vec3 lin) {   // 規則 1 的反函數（牛頓法 4 次）
	lin = max(lin, vec3(0.0));
	vec3 c = sqrt(lin / 0.682171111);
	for (int i = 0; i < 4; i++) { vec3 f = engine_fwd(c) - lin; vec3 d = c * (c * 0.915918033 + 1.364342222) + 0.012522878; c = max(c - f / d, vec3(0.0)); }
	return c;
}
vec3 inv_enc(vec3 v) { return pow((max(v, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)); }   // 規則 2 的反函數
vec3 store(vec3 v) { return to_engine(inv_enc(v)) * step(vec3(0.00001), v); }            // 不打光的材質：畫面存的值剛好是 v

const vec3 TO_CAM = vec3(0.529999, 0.662499, 0.529999);   // (1, 1.25, 1) 的單位向量：鏡頭在這個方向

// 主角和鏡頭之間的牆只留牆腳（規則照 src/world.js 的 cutMat）
bool cut_away(vec3 wp, vec2 me) {
	if (wp.y <= 0.2) return false;
	vec2 d = wp.xz - me; float fr = dot(d, vec2(0.7071)); float la = abs(dot(d, vec2(0.7071, -0.7071)));
	return fr > 0.25 && fr < 9.0 && la < 2.2 + fr * 0.4;
}

// ===== 線性亮度 → 要顯示的顏色（照 src/main.js 的 post） =====
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float bayer(vec2 p) { p = mod(floor(p), 4.0); float a = mod(p.x, 2.0); float b = mod(p.y, 2.0); float c = floor(p.x / 2.0); float d = floor(p.y / 2.0); float m = mod(a * 2.0 + b * 3.0 - a * b * 4.0, 4.0); float n = mod(c * 2.0 + d * 3.0 - c * d * 4.0, 4.0); return (m * 4.0 + n + 0.5) / 16.0; }
vec3 rich(vec3 col) { float y = dot(col, vec3(0.3, 0.59, 0.11)); col = max(vec3(0.0), mix(vec3(y), col, 1.18)); return col * smoothstep(-0.012, 0.05, y); }   // 顏色濃一點，黑的地方真的黑
vec3 vignette(vec3 col, vec2 uv) { vec2 q = uv - 0.5; return col * (1.0 - dot(q, q) * 0.9); }
vec3 grade(vec3 col, vec2 px) {   // 轉成顯示值、顏色分階、加網點
	col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
	float m = max(col.r, max(col.g, col.b)); float q = (bayer(px) - 0.5) * smoothstep(0.04, 0.3, m); float n = floor(m * 13.0 + q * 0.85 + 0.5) / 13.0;
	n = mix(floor(m * 26.0 + 0.5) / 26.0, n, smoothstep(0.1, 0.28, m)); col *= m > 0.004 ? mix(1.0, n / m, 0.8) : 1.0;
	return floor(col * 28.0 + q * 0.6 + 0.5) / 28.0;
}
