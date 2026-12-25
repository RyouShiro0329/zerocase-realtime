shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_disabled;
// 地上的血跡、碎玻璃：貼圖六格橫排，每一塊用自己的 UV
#include "lit.gdshaderinc"
uniform sampler2D u_tex : filter_nearest, repeat_disable;
void vertex() { LIT_V }
void fragment() { vec4 t = texture(u_tex, UV); if (t.a < 0.3) discard; HIDE LIT(inv_enc(t.rgb), 0.0) }
