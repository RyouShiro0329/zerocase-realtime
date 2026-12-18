shader_type spatial;
// 地面：貼圖是即時版開場時畫好的那一張（sRGB），換算成線性的反射率
#include "lit.gdshaderinc"
uniform sampler2D tex : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D rtex : filter_linear_mipmap_anisotropic, repeat_disable, hint_default_white;   // 粗糙度貼圖（three.js 讀綠色那一格）
uniform float rough = 0.9;
varying vec3 v_wp;
void vertex() { v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() { l_wp = v_wp; l_wn = vec3(0.0, 1.0, 0.0); l_alb = srgb_exact(texture(tex, UV).rgb); l_rough = rough * texture(rtex, UV).g; l_metal = 0.0; ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0; }
