shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_disabled;
// 麥琪：貼圖直接取自設定圖。畫得很小的時候改用頂點色（附近的平均），不然貼圖縮太小，不同零件的顏色會混在一起
#include "lit.gdshaderinc"
uniform sampler2D u_skin : filter_linear_mipmap, repeat_disable;
void vertex() { LIT_V }
void fragment() {
	float px = max(length(dFdx(UV)), length(dFdy(UV))) * 2048.0;   // 畫面一點跨過貼圖幾點
	LIT(mix(inv_enc(texture(u_skin, UV, -0.8).rgb), inv_enc(COLOR.rgb), smoothstep(26.0, 44.0, px)), 0.0)
}
