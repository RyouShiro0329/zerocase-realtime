shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_back;
// 地板：整層一張貼圖，往下的樓梯與樓板以外是透明的洞
#include "lit.gdshaderinc"
uniform sampler2D u_tex : filter_linear_mipmap, repeat_disable;   // 不加 source_color：相容模式不會幫忙轉線性，自己轉
void vertex() { LIT_V }
void fragment() { vec4 t = texture(u_tex, UV); if (t.a < 0.5) discard; HIDE LIT(inv_enc(t.rgb), 0.0) }
