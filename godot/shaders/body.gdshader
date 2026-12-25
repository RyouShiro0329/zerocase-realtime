shader_type spatial;
render_mode specular_disabled, ambient_light_disabled, cull_back;
// 感染者：兩個模型共用，換色在這裡做（照 src/body.js 的 variantGeo）
// CUSTOM0＝(明暗, 部位, 血管紋, 胸口血跡)。部位：0 皮膚、1 上衣、2 褲子、3 鞋、4 頭毛、5 眼
#include "lit.gdshaderinc"
uniform vec4 u_shirt : source_color = vec4(0.3, 0.3, 0.25, 1.0);
uniform vec4 u_pants : source_color = vec4(0.16, 0.16, 0.18, 1.0);
uniform bool u_human = false;   // 隊友：膚色照模型原本的，沒有血管紋與血跡
const vec3 SKIN = vec3(0.3231, 0.3515, 0.2542); const vec3 HAIR = vec3(0.0232, 0.0194, 0.0144); const vec3 VEIN = vec3(0.4342, 0.008, 0.008); const vec3 BLOOD = vec3(0.0685, 0.0018, 0.0018);
varying vec3 v_col;
void vertex() {
	LIT_V
	float p = CUSTOM0.y; vec3 c = inv_enc(COLOR.rgb);
	if (p < 0.5) { if (!u_human) c = mix(SKIN * CUSTOM0.x, VEIN, CUSTOM0.z); }
	else if (p < 1.5) c = mix(u_shirt.rgb * CUSTOM0.x, BLOOD, u_human ? 0.0 : CUSTOM0.w);
	else if (p < 2.5) c = u_pants.rgb * CUSTOM0.x;
	else if (p > 3.5 && p < 4.5) c = HAIR * CUSTOM0.x;
	v_col = c;
}
void fragment() { LIT(v_col, 0.0) }
