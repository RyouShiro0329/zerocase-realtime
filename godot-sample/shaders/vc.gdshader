shader_type spatial;
render_mode cull_disabled;
// 頂點色的模型（房間、家具、感染者、槍）。顏色是線性的，放在 CUSTOM0（浮點數）
#include "lit.gdshaderinc"
uniform bool cut = false;
uniform float rough = 0.85;
uniform float metal = 0.0;
global uniform vec2 zc_me;
varying vec3 v_col; varying vec3 v_wp; varying vec3 v_wn;
void vertex() { v_col = CUSTOM0.rgb; v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_wn = MODEL_NORMAL_MATRIX * NORMAL; }
void fragment() {
	if (cut && cut_away(v_wp, zc_me)) discard;
	l_wp = v_wp; l_wn = FRONT_FACING ? v_wn : -v_wn; l_alb = v_col; l_rough = rough; l_metal = metal;
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
}
