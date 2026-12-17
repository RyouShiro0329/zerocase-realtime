shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled;
// 細像素後製：從 src/main.js 的 post 逐行搬過來（跟網頁測試場景 webtest/main.js 用的是同一段，拿掉迷霧、雨、受傷紅邊）。
// 讀到的畫面是線性亮度（見 common.gdshaderinc 的說明）；寫出去的是要直接顯示的值，用 store() 反算給引擎。
#include "common.gdshaderinc"
uniform sampler2D scr : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D dep : hint_depth_texture, filter_nearest, repeat_disable;
uniform float u_exp = 1.485;
uniform bool u_dbg = false;   // 校正用：直接輸出還沒後製的場景亮度
uniform float u_far = 199.9;
uniform vec2 u_res = vec2(640.0, 360.0);
global uniform vec2 zc_me;
float bayer(vec2 p) { p = mod(floor(p), 4.0); float a = mod(p.x, 2.0); float b = mod(p.y, 2.0); float c = floor(p.x / 2.0); float d = floor(p.y / 2.0); float m = mod(a * 2.0 + b * 3.0 - a * b * 4.0, 4.0); float n = mod(c * 2.0 + d * 3.0 - c * d * 4.0, 4.0); return (m * 4.0 + n + 0.5) / 16.0; }
float dz(vec2 uv, vec2 o) { return (1.0 - texture(dep, uv + o / u_res).x) * u_far; }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }
void fragment() {
	vec2 uv = SCREEN_UV;
	float dr = texture(dep, uv).x; float d = 1.0 - dr;   // 深度是反過來存的（近 1、遠 0），轉回「近 0、遠 1」
	vec3 c = max(texture(scr, uv).rgb, vec3(0.0));
	if (u_dbg) { ALBEDO = store(pow(c * 0.5, vec3(1.0 / 2.2))); }
	else {
	vec4 wp = INV_VIEW_MATRIX * INV_PROJECTION_MATRIX * vec4(uv * 2.0 - 1.0, dr * 2.0 - 1.0, 1.0); wp /= wp.w;
	float z = d * u_far; float l = dz(uv, vec2(-1.0, 0.0)); float r = dz(uv, vec2(1.0, 0.0)); float u = dz(uv, vec2(0.0, 1.0)); float b = dz(uv, vec2(0.0, -1.0));
	float far = max(max(l, r), max(u, b)) - z; float cx = l + r - 2.0 * z; float cy = u + b - 2.0 * z;
	float ink = smoothstep(0.14, 0.22, max(cx, cy)) * 0.72; float lit = smoothstep(0.012, 0.03, max(cx, cy)) * (1.0 - smoothstep(0.14, 0.2, max(cx, cy)));
	ink = max(ink, smoothstep(0.014, 0.035, max(-cx, -cy)) * (1.0 - smoothstep(0.2, 0.3, max(-cx, -cy))) * 0.34); if (far > 20.0) ink *= 0.6;
	if (d < 0.9999) c *= 1.7 + 2.0 * smoothstep(4.2, 0.4, distance(wp.xz, zc_me));
	vec3 col = aces(c * u_exp); col *= 1.0 - ink; col += col * lit * 0.45;
	float y = dot(col, vec3(0.3, 0.59, 0.11)); col = max(vec3(0.0), mix(vec3(y), col, 1.18)); col *= smoothstep(-0.012, 0.05, y);
	vec2 q = uv - 0.5; col *= 1.0 - dot(q, q) * 0.9;
	col = pow(col, vec3(1.0 / 2.2));
	float m = max(col.r, max(col.g, col.b)); float qq = (bayer(FRAGCOORD.xy) - 0.5) * smoothstep(0.04, 0.3, m); float n = floor(m * 13.0 + qq * 0.85 + 0.5) / 13.0; n = mix(floor(m * 26.0 + 0.5) / 26.0, n, smoothstep(0.1, 0.28, m)); col *= m > 0.004 ? mix(1.0, n / m, 0.8) : 1.0; col = floor(col * 28.0 + qq * 0.6 + 0.5) / 28.0;
	ALBEDO = store(col);
	}
}
