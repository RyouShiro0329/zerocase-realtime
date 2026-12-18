// 打光：跟 three.js（r160，物理單位）的漫射公式相同。三盞「真的」燈各畫一次：
//   基底燈（不投影、範圍很大的點光，顏色只有綠色當記號）：算半球光＋槍口火光
//   月光（平行光，有陰影）、手電筒（聚光燈，有陰影）：引擎只提供方向和陰影，亮度、衰減、光錐自己算
// 高光：跟 three.js（MeshStandardMaterial）相同的 GGX 公式；半球光（環境光）在 three.js 也沒有高光。
// 鏡頭是正交的，看過去的方向每一點都一樣（CAMDIR）。
#include "common.gdshaderinc"
global uniform vec3 zc_sky;        // 半球光：天空色 × 強度（線性）
global uniform vec3 zc_gnd;        // 半球光：地面色 × 強度
global uniform vec3 zc_moon;       // 月光：顏色 × 強度
global uniform vec3 zc_flash_col;  // 手電筒：顏色 × 強度
global uniform vec3 zc_flash_pos;
global uniform vec3 zc_flash_dir;  // 手電筒照的方向（世界座標）
global uniform vec4 zc_flash_par;  // cos(光錐角)、cos(光錐角 × (1 − 邊緣柔化))、最遠距離、衰減次方
global uniform vec3 zc_muz_pos;    // 槍口火光
global uniform vec3 zc_muz_col;
varying vec3 l_wp;    // 世界座標
varying vec3 l_wn;    // 世界法線
varying vec3 l_alb;   // 線性的反射率
varying float l_rough; // 粗糙度（材質給）
varying float l_metal; // 金屬感（材質給）
global uniform float zc_flash_range;   // 手電筒在引擎裡的照射範圍（flash.spot_range；陰影面板可以改）
const vec3 VIEW_W = vec3(0.5299, 0.6623, 0.5299);   // normalize(1, 1.25, 1)：從表面往鏡頭
vec3 brdf_ggx(vec3 L, vec3 N, vec3 f0, float rough) {
	float r = clamp(max(rough, 0.0525), 0.0, 1.0); float a = r * r; float a2 = a * a;
	vec3 H = normalize(L + VIEW_W); float nl = clamp(dot(N, L), 0.0, 1.0); float nv = clamp(dot(N, VIEW_W), 0.0, 1.0); float nh = clamp(dot(N, H), 0.0, 1.0); float vh = clamp(dot(VIEW_W, H), 0.0, 1.0);
	vec3 F = f0 + (vec3(1.0) - f0) * pow(1.0 - vh, 5.0);
	float gv = nl * sqrt(a2 + (1.0 - a2) * nv * nv); float gl = nv * sqrt(a2 + (1.0 - a2) * nl * nl); float V = 0.5 / max(gv + gl, 1e-6);
	float dn = nh * nh * (a2 - 1.0) + 1.0; float D = a2 / (PI * dn * dn);
	return F * (V * D);
}
// 一盞直射光：漫射＋高光（irradiance＝亮度 × cos）
vec3 direct(vec3 col, vec3 L, vec3 N) {
	float nl = max(dot(N, L), 0.0); vec3 alb = l_alb * (1.0 - l_metal); vec3 f0 = mix(vec3(0.04), l_alb, l_metal);
	return col * nl * (alb / PI + brdf_ggx(L, N, f0, l_rough));
}
float dist_att(float d, float cutoff, float decay) { float f = 1.0 / max(pow(d, decay), 0.01); float w = clamp(1.0 - pow(d / cutoff, 4.0), 0.0, 1.0); return f * w * w; }
void light() {
	vec3 n = normalize(l_wn); vec3 L;
	if (LIGHT_IS_DIRECTIONAL) {
		L = direct(zc_moon, normalize((INV_VIEW_MATRIX * vec4(LIGHT, 0.0)).xyz), n) * ATTENUATION;
	} else if (LIGHT_COLOR.r <= 0.0) {
		L = l_alb * (1.0 - l_metal) * mix(zc_gnd, zc_sky, 0.5 * n.y + 0.5) / PI;
		vec3 dm = zc_muz_pos - l_wp; float d = length(dm);
		L += direct(zc_muz_col, dm / d, n) * dist_att(d, 7.0, 2.0);
	} else {
		vec3 df = zc_flash_pos - l_wp; float d = length(df); vec3 ld = df / d;
		float sp = smoothstep(zc_flash_par.x, zc_flash_par.y, dot(-ld, zc_flash_dir));
		// 引擎給的 ATTENUATION ＝ 陰影 × 它自己的距離衰減（範圍 15、次方 0，也就是 (1 − (d/15)^4)²）。把後者除掉，只留陰影
		float ew = clamp(1.0 - pow(d / zc_flash_range, 4.0), 0.0, 1.0); ew *= ew;
		L = direct(zc_flash_col, ld, n) * sp * dist_att(d, zc_flash_par.z, zc_flash_par.w) * (ATTENUATION / max(ew, 0.02));
	}
	DIFFUSE_LIGHT += inv_enc(L);
}
