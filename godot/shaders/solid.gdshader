shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_back;
// 家具與地上的東西：顏色在頂點色（sRGB），alpha 0＝自己會發光
#include "lit.gdshaderinc"
void vertex() { LIT_V }
void fragment() { HIDE LIT(inv_enc(COLOR.rgb), (1.0 - COLOR.a) * 2.0) }
