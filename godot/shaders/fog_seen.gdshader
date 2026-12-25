shader_type canvas_item;
render_mode unshaded, blend_add;
// 迷霧第 3 步：看過的地方只增不減
uniform sampler2D u_now : filter_nearest, repeat_disable;
uniform float u_on = 0.0;   // 剛進樓層的前幾張畫面，u_now 還是舊的，先不記
void fragment() { COLOR = vec4(vec3(step(0.45, texture(u_now, UV).r) * u_on), 1.0); }
