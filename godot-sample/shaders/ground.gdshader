shader_type spatial;
// 地面：貼圖是即時版開場時畫好的那一張（sRGB），換算成線性的反射率
#include "lit.gdshaderinc"
uniform sampler2D tex : filter_linear_mipmap_anisotropic, repeat_disable;
varying vec3 v_wp;
void vertex() { v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() { l_wp = v_wp; l_wn = vec3(0.0, 1.0, 0.0); l_alb = srgb_exact(texture(tex, UV).rgb); ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0; }
