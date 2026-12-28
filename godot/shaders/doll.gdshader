shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled;
// 背包頁的立體人物（doll.gd）：光自己算，不用場景的燈。天光、地面反光、左前方一道主光、背後一道冷光照亮邊緣
#include "common.gdshaderinc"
uniform sampler2D u_skin : filter_linear_mipmap, repeat_disable;
uniform bool u_plain = false;   // 武器沒有貼圖，顏色在頂點上
const vec3 KEY = vec3(0.4581, 0.2577, 0.8508); const vec3 BACK = vec3(-0.8407, 0.2627, -0.4729);
varying vec3 v_n;
void vertex() { v_n = mat3(MODEL_MATRIX) * NORMAL; }
void fragment() {
	vec3 n = normalize(v_n) * (FRONT_FACING ? 1.0 : -1.0);
	vec3 a = pow(u_plain ? COLOR.rgb : texture(u_skin, UV, -0.5).rgb, vec3(2.2));
	vec3 l = mix(vec3(0.46, 0.44, 0.43), vec3(0.72, 0.73, 0.77), n.y * 0.5 + 0.5) + vec3(0.62, 0.6, 0.57) * max(dot(n, KEY), 0.0) + vec3(0.42, 0.55, 0.85) * max(dot(n, BACK), 0.0);
	ALBEDO = store(pow(min(a * l, vec3(1.0)), vec3(1.0 / 2.2)));
}
