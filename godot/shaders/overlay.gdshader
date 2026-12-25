shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 後製之後才畫的半透明東西：窗玻璃（看過才畫、會被剖切）、門檻亮線（u_mark）
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
uniform vec4 u_col : source_color = vec4(0.62, 0.77, 0.83, 0.2);
uniform bool u_mark = false;
uniform float u_pulse = 0.0;   // 出口圈：一明一滅的幅度
varying vec3 v_wp; varying vec3 v_at; varying float v_h;
void vertex() { v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_at = MODEL_MATRIX[3].xyz; v_h = abs(MODEL_MATRIX[0].x); }
void fragment() {
	float a = u_col.a;
	if (u_mark) {   // 門的標示（src/doormark.js）：門看過、但現在畫不出來（被切掉，或朝鏡頭那一面沒看過）才標
		vec2 s = v_h > 0.5 ? vec2(0.0, 0.35) : vec2(0.35, 0.0); float fa = fog_at(v_at.xz - s); float ne = fog_at(v_at.xz + s); bool cut = cut_away(vec3(v_at.x, 1.0, v_at.z), u_me);
		float m = max(fa, ne); if (m < 0.2 || !(cut || ne < 0.2)) discard; a *= mix(0.42, 1.0, smoothstep(0.45, 0.95, m));
	} else { float f = max(fog_at(v_at.xz + 0.3), fog_at(v_at.xz - 0.3)); if (cut_away(vec3(v_wp.x, 1.0, v_wp.z), u_me)) discard; a *= smoothstep(0.1, 0.95, f); if (a < 0.01) discard; }
	ALBEDO = store(u_col.rgb); ALPHA = a * (1.0 - u_pulse * (0.5 + 0.5 * sin(TIME * 3.0)));
}
