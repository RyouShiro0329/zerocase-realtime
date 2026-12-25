shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 搜索點的亮光（照 src/glint.js）：中心亮、四道細長的光，斜的四道短一點。COLOR 不用貼圖，直接算
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
uniform float u_a = 1.0;
uniform float u_exp = 1.35;
float ray(float p, float q, float len, float w) { return pow(max(0.0, 1.0 - abs(p) / len), 1.6) * max(0.0, 1.0 - abs(q) / (w * (1.0 - min(0.92, abs(p) / len)))); }
void fragment() {
	vec2 p = UV * 2.0 - 1.0; float r = length(p); vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.7071;
	float i = min(1.0, max(0.0, 1.0 - r / 0.15) * 1.2 + ray(p.x, p.y, 1.0, 0.11) + ray(p.y, p.x, 1.0, 0.11) + 0.6 * (ray(q.x, q.y, 0.5, 0.1) + ray(q.y, q.x, 0.5, 0.1)) + 0.12 * pow(max(0.0, 1.0 - r / 0.5), 2.0));
	// 舊版的光是 2.6 倍過曝，再經過後製（主角附近提亮、色調）：四道光才會又粗又亮。這裡在後製之後畫，所以自己先算好
	float near = 1.7 + 2.0 * smoothstep(4.2, 0.4, distance(NODE_POSITION_WORLD.xz, u_me));
	ALBEDO = store(grade(rich(aces(vec3(2.6, 2.5, 2.2) * i * u_a * near * u_exp)), FRAGCOORD.xy)); ALPHA = 1.0;
}
