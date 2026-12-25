shader_type canvas_item;
render_mode unshaded, blend_mix;
// 迷霧第 2 步：現在看得到的地方。用透明度慢慢蓋過去，視野轉動時才是漸變的（規則照 src/sense.js 的 VIEW）
uniform sampler2D u_rays : filter_nearest, repeat_enable;
uniform vec2 u_map; uniform vec2 u_me; uniform vec2 u_dir; uniform float u_k = 1.0;
uniform float u_cone = 0.5; uniform float u_near = 1.0; uniform float u_far = 15.0;
float reach(float a) { vec2 c = texture(u_rays, vec2(a, 0.5)).rg; return (c.r * 255.0 + c.g) / 255.0 * 16.0; }
void fragment() {
	vec2 d = UV * u_map - u_me; float l = length(d); float v = 0.0;
	if (l <= u_far) {   // 邊緣留 0.2 格的漸層，視野的邊才不會一格一格的
		float in_cone = clamp((dot(d, u_dir) - l * u_cone) / 0.2 + 0.5, 0.0, 1.0); float in_near = clamp((u_near - l) / 0.2 + 0.5, 0.0, 1.0);
		float a = atan(d.y, d.x) / TAU; float w = 0.6 / 1024.0;
		v = max(in_cone, in_near) * clamp((max(reach(a - w), reach(a + w)) + 0.12 - l) / 0.1, 0.0, 1.0);   // 多給一點：牆腳邊的地板才不會留一條黑
	}
	COLOR = vec4(vec3(v), u_k);
}
