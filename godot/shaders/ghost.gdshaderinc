// 被切掉的牆、門、窗半透明疊回來（照 src/doormark.js）：在後製之後畫。只疊自己這一側看過的，角色身上那一塊更淡。
// 分兩次畫：先只寫深度，再畫顏色，前後兩面牆重疊時才不會疊兩次變濃
#include "common.gdshaderinc"
#include "fog.gdshaderinc"
#include "wall.gdshaderinc"
uniform bool u_paper = false;
uniform float u_k = 1.0;        // 門是牆的 1.75 倍、玻璃 0.4 倍
uniform vec3 u_tint = vec3(1.0);   // 沒有頂點色的模型（窗玻璃）用這個顏色（sRGB）
uniform bool u_door = false;    // 門窗用自己的中心點判斷看過了沒
uniform float u_exp = 1.35;
varying vec3 v_wp; varying vec3 v_wn; varying vec3 v_at;
float ghost_k() {
	vec2 q = u_door ? v_at.xz : v_wp.xz;
	bool cut = cut_away(vec3(v_wp.x, 1.0, v_wp.z), u_me);
	// 這一點在哪個方向的牆上：只看那面牆的兩邊，不然隔間牆會往沒看過的房間露出一小段
	vec2 on = step(abs(fract(q) - 0.5), vec2(0.09)); if (on.x + on.y < 0.5) on = vec2(1.0);
	float a = max(on.x * fog_at(q - vec2(0.4, 0.0)), on.y * fog_at(q - vec2(0.0, 0.4))); float b = max(on.x * fog_at(q + vec2(0.3, 0.15)), on.y * fog_at(q + vec2(0.15, 0.3)));
	float s = max(a * (b < 0.1 || cut ? 1.0 : 0.0), cut ? b : 0.0);
	float g = mix(0.2 * smoothstep(0.05, 0.3, s), 0.4, smoothstep(0.45, 0.95, s)) * u_k;
	vec3 r = v_wp - vec3(u_me.x, 0.5, u_me.y); r -= dot(r, TO_CAM) * TO_CAM;
	return g * mix(0.35, 1.0, smoothstep(0.45, 1.1, length(r)));
}
bool ghost_off() { return dot(v_wn, TO_CAM) < 0.01 || ghost_k() < 0.02; }   // 背對鏡頭的面不用疊
#define GHOST_V v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_wn = normalize(mat3(MODEL_MATRIX) * NORMAL); v_at = MODEL_MATRIX[3].xyz; VERTEX += TO_CAM * mat3(MODEL_MATRIX) * 0.015;   // 往鏡頭挪一點點（正交鏡頭，畫面上位置不變）：不跟同一面牆搶深度
