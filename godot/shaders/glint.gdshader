shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 搜索點的亮光（照 src/glint.js）：中心亮、四道細長的光，斜的四道短一點。COLOR 不用貼圖，直接算
#include "common.gdshaderinc"
uniform float u_a = 1.0;
float ray(float p, float q, float len, float w) { return pow(max(0.0, 1.0 - abs(p) / len), 1.6) * max(0.0, 1.0 - abs(q) / (w * (1.0 - min(0.92, abs(p) / len)))); }
void fragment() {
	vec2 p = UV * 2.0 - 1.0; float r = length(p); vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.7071;
	float i = min(1.0, max(0.0, 1.0 - r / 0.15) * 1.2 + ray(p.x, p.y, 1.0, 0.11) + ray(p.y, p.x, 1.0, 0.11) + 0.6 * (ray(q.x, q.y, 0.5, 0.1) + ray(q.y, q.x, 0.5, 0.1)) + 0.12 * pow(max(0.0, 1.0 - r / 0.5), 2.0));
	ALBEDO = store(vec3(1.0, 0.98, 0.9)); ALPHA = i * u_a;
}
