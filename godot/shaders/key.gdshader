shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// 角色小畫面（game/lens.gd）最後一層：不是角色的點塗成特別亮，lens.gdshader 看到就不畫
void vertex() { POSITION = vec4(VERTEX.xy, 1.0, 1.0); }
void fragment() { ALBEDO = vec3(8.0); }
