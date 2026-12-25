shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 營火的火焰（照 src/world.js 的 flameMat）：後製之後才畫，所以跟搜索點的亮光一樣自己先算好提亮與色調
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
uniform float u_exp = 1.35;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void fragment() {
	vec2 p = vec2(UV.x, 1.0 - UV.y); float s = fract(NODE_POSITION_WORLD.x * 7.3 + NODE_POSITION_WORLD.z * 3.1) * 10.0; float t = TIME * 1.6 + s; float y = p.y;
	float off = (n(vec2(y * 3.0 - t * 2.0, s)) - 0.5) * 0.35 * y; float x = abs(p.x - 0.5 + off);
	float w = (1.0 - y) * 0.42 * (0.85 + 0.15 * sin(t * 5.0 + y * 7.0));
	float f = (1.0 - smoothstep(w * 0.25, w, x)) * (1.0 - smoothstep(0.2, 1.0, y)) * smoothstep(0.0, 0.06, y);
	f *= 0.55 + 0.7 * n(vec2(p.x * 5.0, p.y * 6.0 - t * 5.0));
	vec3 c = mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.85, 0.45), smoothstep(0.35, 1.0, f));
	float near = 1.7 + 2.0 * smoothstep(4.2, 0.4, distance(NODE_POSITION_WORLD.xz, u_me)); float see = smoothstep(0.45, 0.95, fog_at(NODE_POSITION_WORLD.xz));
	ALBEDO = store(grade(rich(aces(c * f * f * 1.8 * near * u_exp)), FRAGCOORD.xy) * see); ALPHA = 1.0;
}
