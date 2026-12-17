shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
// 窗玻璃：很淡的一層顏色（只有 16 個三角面，大部分會被切掉）
#include "common.gdshaderinc"
uniform float opacity = 0.3;
global uniform vec2 zc_me;
varying vec3 v_col; varying vec3 v_wp;
void vertex() { v_col = CUSTOM0.rgb; v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() { if (cut_away(v_wp, zc_me)) discard; ALBEDO = store(v_col * 0.03); ALPHA = opacity; }
