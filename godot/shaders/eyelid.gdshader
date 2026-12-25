shader_type canvas_item;
// 眼皮：中間一個橢圓形的開口，邊緣柔和（照 tpl.html 的 #dark）。u_r＝開口左右、上下的半徑（佔畫面寬、高的比例）
uniform vec2 u_r = vec2(3.12, 2.85);
void fragment() {
	float t = length((UV - 0.5) / max(u_r, vec2(0.001)));
	COLOR = vec4(0.0, 0.0, 0.0, t < 0.72 ? 0.8 * smoothstep(0.45, 0.72, t) : 0.8 + 0.2 * clamp((t - 0.72) / 0.28, 0.0, 1.0));
}
