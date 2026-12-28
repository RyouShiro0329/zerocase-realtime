shader_type canvas_item;
// 背包頁的人物貼到頁面上：轉到側面時，長的武器在兩邊淡出，不會硬生生切斷
void fragment() { vec4 t = texture(TEXTURE, UV); COLOR = vec4(t.rgb / max(t.a, 0.001), t.a * smoothstep(0.0, 0.1, UV.x) * smoothstep(0.0, 0.1, 1.0 - UV.x)); }
