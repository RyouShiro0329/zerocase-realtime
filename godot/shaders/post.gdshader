shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 細像素後製（照 src/main.js 的 post）：外框線、迷霧、顏色分階與網點。鋪滿畫面的四邊形，在所有不透明的東西之後畫。
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
uniform sampler2D scr : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D dep : hint_depth_texture, filter_nearest, repeat_disable;
uniform float u_exp = 1.35;
uniform float u_range = 24.0;   // 鏡頭的遠近距離差（格）
uniform float u_hurt = 0.0;   // 剛被打中、快死的時候：畫面邊緣發紅
uniform float u_tired = 0.0;   // 太累：畫面邊緣變暗
uniform float u_shut = 0.0;   // 眼睛閉了多少：半閉時畫面是糊的、暗一點
uniform vec2 u_res = vec2(640.0, 360.0);
uniform vec4 u_rect = vec4(0.0, 0.0, 1.0, 1.0);   // 這個畫面是主畫面的哪一塊（左上角、大小；角色的小畫面才用，lens.gd）
uniform float u_fine = 0.0;   // 顏色不分階、不加網點的程度（角色的小畫面才用）
uniform float u_pen = 1.0;   // 外框線多粗（低畫素的點）
float dz(vec2 uv, vec2 o) { return (1.0 - texture(dep, uv + o * u_pen / u_res).x) * u_range; }   // 深度是反過來存的（近 1、遠 0）；正交鏡頭的深度是線性的
void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }
void fragment() {
	vec2 uv = SCREEN_UV; float dr = texture(dep, uv).x; bool sky = dr < 0.0001;
	vec3 c = max(texture(scr, uv).rgb, vec3(0.0));
	if (u_shut > 0.01) {
		for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; c += max(texture(scr, uv + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 6.0 : 3.0) * u_shut / u_res).rgb, vec3(0.0)); }
		c *= (1.0 - 0.45 * u_shut) / 9.0;
	}
	vec4 wp = INV_VIEW_MATRIX * INV_PROJECTION_MATRIX * vec4(uv * 2.0 - 1.0, dr * 2.0 - 1.0, 1.0); wp /= wp.w;
	float f = sky ? 0.0 : fog_at(wp.xz + 0.07);
	// 平面上深度的二階差是 0；背後突然變遠＝外框線，折角往裡凹＝內線，往外突＝亮邊
	float z = (1.0 - dr) * u_range; float l = dz(uv, vec2(-1.0, 0.0)); float r = dz(uv, vec2(1.0, 0.0)); float u = dz(uv, vec2(0.0, 1.0)); float b = dz(uv, vec2(0.0, -1.0));
	float cx = l + r - 2.0 * z; float cy = u + b - 2.0 * z; float k = max(cx, cy); float n = max(-cx, -cy) / u_pen;
	float ink = max(smoothstep(0.14, 0.22, k) * 0.72, smoothstep(0.014, 0.035, n) * (1.0 - smoothstep(0.2, 0.3, n)) * 0.34);
	float lit = smoothstep(0.012, 0.03, k) * (1.0 - smoothstep(0.14, 0.2, k));
	c *= 1.7 + 2.0 * smoothstep(4.2, 0.4, distance(wp.xz, u_me));   // 室內的暗處整體提亮，主角身邊再亮一點
	vec3 col = aces(c * u_exp); col *= 1.0 - ink; col += col * lit * 0.45;
	float y = dot(col, vec3(0.3, 0.59, 0.11)); vec3 mem = mix(vec3(y), col, 0.55) * 0.3 * vec3(0.9, 0.95, 1.05);   // 看過、現在看不到的地方：暗、偏灰藍
	col = rich(mix(mem * smoothstep(0.04, 0.3, f), col, smoothstep(0.45, 0.95, f)));
	uv = u_rect.xy + uv * u_rect.zw; col = vignette(col, uv); float q = length(uv - 0.5); col = mix(col, col * vec3(1.0, 0.35, 0.3) + vec3(0.25, 0.0, 0.0) * q, u_hurt * smoothstep(0.2, 0.7, q));
	col *= 1.0 - u_tired * smoothstep(0.18, 0.62, q);
	ALBEDO = store(mix(grade(col, FRAGCOORD.xy), pow(max(col, vec3(0.0)), vec3(1.0 / 2.2)), u_fine));
}
