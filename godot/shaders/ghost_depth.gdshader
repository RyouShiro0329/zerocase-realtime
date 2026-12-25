shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_always, cull_disabled, shadows_disabled, fog_disabled;
#include "ghost.gdshaderinc"
void vertex() { GHOST_V }
void fragment() { if (ghost_off()) discard; ALBEDO = vec3(0.0); ALPHA = 0.0; }
