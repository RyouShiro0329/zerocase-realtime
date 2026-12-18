shader_type spatial;
// 麥琪：衣服的血跡、布紋和臉用兩張貼圖，頭毛的紋路用算的（從 src/body.js 的 HERO_COLOR 逐行搬過來）
// CUSTOM0＝(衣服貼圖 x, y, 貼法, 編號)，CUSTOM1＝(材質種類, 原始位置 x, y, 原始法線 z)，CUSTOM2＝頂點色
#include "lit.gdshaderinc"
uniform sampler2D u_face : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D u_cloth : filter_linear_mipmap_anisotropic, repeat_disable;
varying vec3 vT; varying vec2 vI; varying vec2 vL; varying float vLNz; varying vec3 vC; varying vec3 v_wp; varying vec3 v_wn;
float hh(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hh(i), hh(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hh(i + vec3(0.0, 1.0, 0.0)), hh(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(hh(i + vec3(0.0, 0.0, 1.0)), hh(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hh(i + vec3(0.0, 1.0, 1.0)), hh(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
void vertex() { vT = CUSTOM0.xyz; vI = vec2(CUSTOM0.w, CUSTOM1.x); vL = CUSTOM1.yz; vLNz = CUSTOM1.w; vC = CUSTOM2.rgb; v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_wn = MODEL_NORMAL_MATRIX * NORMAL; }
void fragment() {
	vec3 c = vC; float k = vI.y;
	if (k > 19.5) { vec2 uv = vec2(vL.x / 0.2 + 0.5, (vL.y - 1.52) / 0.2); c = mix(c, texture(u_face, vec2(uv.x, 1.0 - uv.y)).rgb, smoothstep(0.05, 0.35, vLNz) * step(uv.y, 1.0)); }
	else if (vT.z > 0.5 && vT.z < 3.5) { bool bk = vT.z > 2.5 || (vT.z < 1.5 && vLNz < 0.0); c = texture(u_cloth, vec2(bk ? 1.0 - vT.x : vT.x, vT.y)).rgb * 0.92; }
	else if (vT.z > 3.5) { float s = vI.x * 0.37 + c.g * 91.0; float s1 = ns(vec3(vT.x * 9.0 + s, vT.y * 1.6, s)); float s2 = ns(vec3(vT.x * 22.0 + s, vT.y * 2.4, s + 9.0)); c *= 0.94 + 0.12 * s2; c = mix(c, c * vec3(0.74, 0.63, 0.58), smoothstep(0.6, 0.8, s1) * 0.35); c *= 0.9 * mix(0.8, 1.0, smoothstep(0.0, 0.16, vT.y)) * (1.0 - 0.12 * smoothstep(0.3, 0.5, abs(vT.x - 0.5))); }
	l_wp = v_wp; l_wn = v_wn; l_alb = pow(max(c, vec3(0.0)), vec3(2.2)); l_rough = 0.85; l_metal = 0.0; ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
}
