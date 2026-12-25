shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 地上的東西：圖示（u_tex）或上面那顆浮動的小標記（u_flat）。後製之後才畫，顏色照原圖
#include "common.gdshaderinc"
uniform sampler2D u_tex : filter_linear_mipmap, repeat_disable;
uniform vec4 u_col = vec4(1.0);
uniform bool u_flat = false;
void fragment() {
	vec4 c = u_flat ? u_col : texture(u_tex, UV);
	ALBEDO = store(c.rgb); ALPHA = c.a;
}
