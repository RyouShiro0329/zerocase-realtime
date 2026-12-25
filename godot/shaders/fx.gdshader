shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 彈道、近戰扇形、撲抱預警：後製之後才畫，會被牆擋住。顏色與透明度都在頂點色（fx.gd）
#include "common.gdshaderinc"
void fragment() { ALBEDO = store(COLOR.rgb); ALPHA = COLOR.a; }
