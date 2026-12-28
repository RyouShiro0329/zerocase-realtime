shader_type canvas_item;
// 角色小畫面疊回主畫面：只留角色的點（其他的點由 key.gdshader 塗成特別亮）。u_ss：螢幕一點由幾乘幾點平均，邊緣才不會有鋸齒
uniform int u_ss = 1;
void fragment() {
	ivec2 b = ivec2(floor(UV / TEXTURE_PIXEL_SIZE / float(u_ss))) * u_ss; vec3 c = vec3(0.0); float n = 0.0;
	for (int y = 0; y < u_ss; y++) for (int x = 0; x < u_ss; x++) {
		vec3 t = texelFetch(TEXTURE, b + ivec2(x, y), 0).rgb;
		if (t.r <= 2.0) { c += t; n += 1.0; }
	}
	if (n < 0.5) discard;
	COLOR = vec4(c / n, n / float(u_ss * u_ss));
}
