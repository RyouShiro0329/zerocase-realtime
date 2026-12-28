shader_type canvas_item;
// 角色小畫面疊回主畫面：只留角色的點（其他的點由 key.gdshader 塗成特別亮）
void fragment() { vec3 c = texture(TEXTURE, UV).rgb; if (c.r > 2.0) discard; COLOR = vec4(c, 1.0); }
