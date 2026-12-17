// 打光：跟 three.js（r160，物理單位）的漫射公式相同。三盞「真的」燈各畫一次：
//   基底燈（不投影、範圍很大的點光，顏色只有綠色當記號）：算半球光＋槍口火光
//   月光（平行光，有陰影）、手電筒（聚光燈，有陰影）：引擎只提供方向和陰影，亮度、衰減、光錐自己算
// 跟 three.js 的差別：沒有算高光（three.js 的材質粗糙度 0.82～0.92，高光很弱）。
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
global uniform float zc_flash_range;   // 手電筒在引擎裡的照射範圍（flash.spot_range；陰影面板可以改）
float dist_att(float d, float cutoff, float decay) { float f = 1.0 / max(pow(d, decay), 0.01); float w = clamp(1.0 - pow(d / cutoff, 4.0), 0.0, 1.0); return f * w * w; }
void light() {
	vec3 n = normalize(l_wn); vec3 L;
	if (LIGHT_IS_DIRECTIONAL) {
		L = l_alb * zc_moon * max(dot(NORMAL, LIGHT), 0.0) * ATTENUATION / PI;
	} else if (LIGHT_COLOR.r <= 0.0) {
		L = l_alb * mix(zc_gnd, zc_sky, 0.5 * n.y + 0.5) / PI;
		vec3 dm = zc_muz_pos - l_wp; float d = length(dm);
		L += l_alb * zc_muz_col * max(dot(n, dm / d), 0.0) * dist_att(d, 7.0, 2.0) / PI;
	} else {
		vec3 df = zc_flash_pos - l_wp; float d = length(df); vec3 ld = df / d;
		float sp = smoothstep(zc_flash_par.x, zc_flash_par.y, dot(-ld, zc_flash_dir));
		// 引擎給的 ATTENUATION ＝ 陰影 × 它自己的距離衰減（範圍 15、次方 0，也就是 (1 − (d/15)^4)²）。把後者除掉，只留陰影
		float ew = clamp(1.0 - pow(d / zc_flash_range, 4.0), 0.0, 1.0); ew *= ew;
		L = l_alb * zc_flash_col * max(dot(n, ld), 0.0) * sp * dist_att(d, zc_flash_par.z, zc_flash_par.w) * (ATTENUATION / max(ew, 0.02)) / PI;
	}
	DIFFUSE_LIGHT += inv_enc(L);
}
