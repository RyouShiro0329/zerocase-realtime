// 打光：引擎內建的燈與陰影（ATTENUATION），材質只算漫射。環境光（天空與地面的反光）與沒有影子的小光源寫在 EMISSION。
// 用法：vertex() 呼叫 lit_v、fragment() 最後呼叫 LIT(線性底色, 自發光倍率)，再加 light()。
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
uniform vec3 u_sky = vec3(0.0252, 0.0341, 0.0616);      // 天空、地面的環境光（線性，已乘強度、除以 π；game.gd 設）
uniform vec3 u_gnd = vec3(0.0018, 0.0016, 0.0012);
varying vec3 v_wp;
varying vec3 v_wn;
varying vec3 l_alb;
uniform vec4 u_muz = vec4(0.0);   // 槍口火光：位置、強度（7 格內）。寫在自發光裡：多開一盞燈要整個畫面重畫一次
uniform vec4 u_fire = vec4(0.0);  // 離主角最近的營火，同樣的算法
vec3 small_light(vec4 l, vec3 col, vec3 p, vec3 n) {
	if (l.w < 0.05) return vec3(0.0);
	vec3 v = l.xyz - p; float d2 = max(dot(v, v), 0.01); float w = clamp(1.0 - d2 * d2 / 2401.0, 0.0, 1.0);
	return col * l.w / PI * w * w / d2 * max(dot(n, v) / sqrt(d2), 0.0);
}
vec3 muzzle(vec3 p, vec3 n) { return small_light(u_muz, vec3(1.0, 0.6308, 0.2542), p, n) + small_light(u_fire, vec3(1.0, 0.55, 0.2), p, n); }
vec3 ambient(vec3 n) { return mix(u_gnd, u_sky, n.y * 0.5 + 0.5); }
#define LIT_V v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_wn = normalize(mat3(MODEL_MATRIX) * NORMAL);
#define LIT(alb, glow) l_alb = alb; ALBEDO = vec3(1.0); EMISSION = to_engine(inv_enc(l_alb * (ambient(normalize(v_wn)) + muzzle(v_wp, normalize(v_wn)) + glow))); ROUGHNESS = 1.0; SPECULAR = 0.0;
// 沒看過的地方整個不畫（不然鄰房家具的外框會露出來）；影子照樣要算
#define HIDE if (!IN_SHADOW_PASS && fog_at(v_wp.xz + 0.07) < 0.03) discard;
// 高光：暗色的地毯、木頭主要靠它才看得出被照亮（three.js 的標準材質有，F0＝0.04）
uniform float u_rough = 0.85;
void light() {
	float nl = clamp(dot(NORMAL, LIGHT), 0.0, 1.0); vec3 h = normalize(LIGHT + VIEW); float nv = clamp(dot(NORMAL, VIEW), 0.001, 1.0);
	float a2 = pow(u_rough, 4.0); float nh = clamp(dot(NORMAL, h), 0.0, 1.0); float q = nh * nh * (a2 - 1.0) + 1.0; float dis = a2 / (q * q);
	float vis = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), 0.001);
	float f = 0.04 + 0.96 * pow(1.0 - clamp(dot(VIEW, h), 0.0, 1.0), 5.0);
 	DIFFUSE_LIGHT += inv_enc((l_alb + f * vis * dis) * LIGHT_COLOR / PI * ATTENUATION * nl);
}
