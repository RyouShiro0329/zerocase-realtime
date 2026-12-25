shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "ghost.gdshaderinc"
void vertex() { GHOST_V }
void fragment() {
	if (ghost_off()) discard;
	vec3 n = normalize(v_wn); vec3 c = u_paper ? wallpaper(v_wp, n, COLOR.r) : inv_enc(COLOR.rgb * u_tint);
	c *= (mix(vec3(0.138, 0.138, 0.147), vec3(0.552, 0.631, 0.807), n.y * 0.5 + 0.5) * 0.5 + vec3(0.686, 0.716, 0.839) * 0.5 * max(dot(n, vec3(0.379, 0.531, 0.758)), 0.0)) / PI * 1.9;
	ALBEDO = store(grade(rich(aces(c * u_exp)), FRAGCOORD.xy)); ALPHA = min(ghost_k(), 0.85);
}
