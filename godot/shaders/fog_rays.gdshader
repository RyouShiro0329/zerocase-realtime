shader_type canvas_item;
render_mode unshaded, blend_disabled;
// 迷霧第 1 步：畫面是一條橫線，每一點代表一個方向，存「往那個方向看得到多遠」（高位、低位各一個 8 位元）
uniform sampler2D u_occ : filter_nearest, repeat_disable;   // 擋視線的東西，1 格 16 點（跟程式裡的 los 用同一份）
uniform vec2 u_map; uniform vec2 u_me; uniform float u_far = 15.0;
void fragment() {
	float a = UV.x * TAU; vec2 d = vec2(cos(a), sin(a)); float t = 0.0;
	for (int i = 0; i < 260; i++) { if (t >= u_far) break; vec2 q = (u_me + d * t) / u_map; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || texture(u_occ, q).r > 0.5) break; t += 0.06; }
	float v = min(t / 16.0, 0.9999) * 255.0; COLOR = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0);
}
