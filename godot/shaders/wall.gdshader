shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_disabled;
// 牆、門、窗框：會擋住主角的那一塊只留牆腳。影子照整面牆算，光不會從被切掉的地方漏過去
#include "lit.gdshaderinc"
#include "wall.gdshaderinc"
uniform bool u_paper = false;
void vertex() { LIT_V }
void fragment() {
	if (!IN_SHADOW_PASS && cut_away(v_wp, u_me)) discard;
	HIDE
	vec3 c = u_paper ? wallpaper(v_wp, normalize(v_wn), COLOR.r) : inv_enc(COLOR.rgb);
	LIT(c, (1.0 - COLOR.a) * 2.0)
}
