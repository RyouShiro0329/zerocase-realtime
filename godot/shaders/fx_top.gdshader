shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, depth_test_disabled, cull_disabled, shadows_disabled, fog_disabled;
// 瞄準線、血條、方向箭頭：同 fx.gdshader，但永遠看得到
#include "common.gdshaderinc"
void fragment() { ALBEDO = store(COLOR.rgb); ALPHA = COLOR.a; }
