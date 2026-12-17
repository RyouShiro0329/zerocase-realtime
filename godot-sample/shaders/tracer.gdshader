shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
#include "common.gdshaderinc"
void fragment() { ALBEDO = store(srgb_exact(vec3(1.0, 0.847, 0.565))); }
