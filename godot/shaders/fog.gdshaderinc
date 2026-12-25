// 迷霧：u_now 現在看得到、u_seen 看過的地方（fog.gd 每張畫面更新）。回傳 0 沒看過、0.36 看過、1 看得到
uniform sampler2D u_now : filter_linear, repeat_disable;
uniform sampler2D u_seen : filter_linear, repeat_disable;
uniform vec2 u_map = vec2(41.0, 29.0);
uniform vec2 u_me;   // 主角的位置（x, z）
float fog_at(vec2 p) { vec2 q = p / u_map; return max(texture(u_now, q).r, texture(u_seen, q).r * 0.36); }
