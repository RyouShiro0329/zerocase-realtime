// 旅館的壁紙、護牆板、踢腳板（照 src/world.js 的 WALLPAPER，1 格＝1.9 公尺）。vc：每一段牆的明暗（線性）
vec3 wallpaper(vec3 wp, vec3 wn, float vc) {
	float y = wp.y * 1.9; float s = (abs(wn.x) > abs(wn.z) ? wp.z : wp.x) * 1.9; float st = fract(s * 3.1);
	vec3 pap = mix(vec3(0.50, 0.47, 0.34), vec3(0.40, 0.40, 0.28), step(0.5, st)); float dm = length(vec2(fract(s * 3.1 + 0.25) - 0.5, fract(y * 3.1) - 0.5)); pap = mix(pap, vec3(0.60, 0.52, 0.30), step(dm, 0.13) * 0.7);
	float a = fract(sin(dot(floor(vec2(s * 1.3, 3.0)), vec2(12.9, 78.2))) * 43758.5); float b = 0.5 + 0.5 * sin(s * 2.3 + sin(y * 3.0) * 1.5 + a * 6.0); pap *= 1.0 - 0.34 * smoothstep(0.55, 1.0, b) * smoothstep(1.0, 2.7, y);
	vec3 wd = vec3(0.23, 0.125, 0.07); float p = fract(s / 0.62); float py = smoothstep(0.0, 0.012, abs(p - 0.07) - 0.01) * smoothstep(0.0, 0.012, abs(p - 0.93) - 0.01); wd *= 0.8 + 0.35 * step(0.07, p) * step(p, 0.93) * step(0.2, y) * step(y, 0.82); wd *= mix(0.55, 1.0, py); wd *= 0.92 + 0.16 * fract(sin(floor(s * 14.0) * 12.9) * 43758.5);
	vec3 q = y < 0.13 ? vec3(0.14, 0.075, 0.045) : y < 0.92 ? wd : y < 1.0 ? vec3(0.34, 0.19, 0.10) : y > 2.6 ? vec3(0.30, 0.17, 0.09) : pap; if (abs(y - 1.0) < 0.02 || abs(y - 0.13) < 0.015) q *= 0.55;
	return pow(q, vec3(1.35)) * (0.75 + 0.45 * vc);
}
