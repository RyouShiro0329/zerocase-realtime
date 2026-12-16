"""從兩張 1536×1024 三視圖製作即時版一般感染者。於專案根目錄執行
blender -b -t 2 -P tools/blender/infected.py
以遊戲 T 姿勢建構剖面、UV 和骨頭權重，正背面各自取樣，原點在腳底。另需 ImageMagick 的 convert 輸出 WebP。
"""

import bpy, numpy as np, json, base64, random, subprocess
from pathlib import Path
from math import pi, sin, cos

folder = Path("assets/models")


def encode(a, dtype):
    return base64.b64encode(np.array(a, dtype=dtype).tobytes()).decode()


def bake(name):
    # 從布料、皮膚的局部明暗差烘出微表面法線，不把整片光影當成高度。
    im = bpy.data.images.load(str((folder / (name + ".webp")).resolve()))
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    y = np.sqrt(a.reshape(h, w, 4)[:, :, :3].mean(axis=2))
    dy, dx = np.gradient(y)
    n = np.stack((-dx * 3, -dy * 3, np.ones_like(dx)), axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    out = bpy.data.images.new("normal", w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    out.pixels.foreach_set(np.dstack((n * 0.5 + 0.5, np.ones_like(y))).ravel())
    out.filepath_raw = str((folder / (name + "-normal.png")).resolve())
    out.file_format = "PNG"
    out.save()
    png = Path(out.filepath_raw)
    subprocess.run(["convert", str(png), "-quality", "86", str(png.with_suffix(".webp"))], check=True)
    png.unlink()


def build(f):
    rng = random.Random(22)
    name = "infected-" + ("female" if f else "male")
    joints = json.loads((folder / ("mh-female_b.json" if f else "mh-male_a.json")).read_text())["joints"]
    pos, uv, idx, si, sw, color = [], [], [], [], [], []

    def vertex(p, u, v, b, c):
        pos.append(p)
        uv.append([u / 1536, 1 - v / 1024])
        i, j, w = b if isinstance(b, tuple) else (b, 0, 0)
        si.append([i, j, 0, 0])
        sw.append([255 - round(255 * w), round(255 * w), 0, 0])
        color.append(c)

    # 剖面資料為高度、半寬、半深、前移量、正面像素中心與半寬、背面像素中心、貼圖列、骨頭。
    def shell(rows, x=0, arm=0, count=14, slant=0, rag=0):
        for side in [1, -1]:
            for k, (y, r, d, z, a, w, b, v, bone) in enumerate(rows):
                for i in range(count + 1):
                    t = i * pi / count
                    q = -cos(t) * side
                    X = x + q * r
                    Y = y - (rag * (0.3 + 0.7 * sin(17 * t) ** 2) if k == len(rows) - 1 else 0)
                    Z = z + side * d * sin(t)
                    if arm:
                        X, Y = arm * y, 1.415 + arm * q * r
                    u = (a if side == 1 else b) + side * w * q
                    joint = bone
                    if f and x == 0 and 0.67 < y < 0.92 and r > 0.21:
                        joint = (0, 14 if X > 0 else 18, min(1, (0.92 - y) * 6) * min(1, abs(X) * 19))
                    vertex([X, Y, Z], u, min(148, v + side * slant * q * w) if slant else v, joint, [255] * 3)
                    if i and k:
                        j = len(pos) - 1
                        idx.extend([j - count - 2, j, j - 1, j - count - 2, j - count - 1, j])
        # 同位置的接縫在輸出時共用法線

    def strand(path, r, bone, c=(175, 36, 37), N=4):
        points = np.array(path)
        axis = np.eye(3)[np.argmin(abs(points[-1] - points[0]))]
        for k, p in enumerate(points):
            D = points[min(k + 1, len(path) - 1)] - points[max(k - 1, 0)]
            D /= np.linalg.norm(D)
            A = np.cross(D, axis)
            A /= np.linalg.norm(A)
            B = np.cross(D, A)
            rad = r * (1 - 0.93 * (k / (len(points) - 1)) ** 2)
            for i in range(N):
                t = i * 2 * pi / N
                vertex(
                    p + rad * (A * cos(t) + B * sin(t)),
                    5,
                    5,
                    bone,
                    [min(255, int(channel * (0.86 + 0.18 * cos(t) + 0.11 * sin(k * 2)))) for channel in c],
                )
            if k:
                for i in range(N):
                    j = len(pos) - N + i
                    l = len(pos) - N + (i + 1) % N
                    idx.extend([j - N, l - N, j, l - N, l, j])

    # 軀幹
    width = 0.89 if f else 1
    rows = []
    for y, r, d, z, v, w, bone in [
        (1.49, 0.055, 0.063, 0, 160, 32, 3),
        (1.46, 0.16, 0.09, 0, 185, 74, 3),
        (1.41, 0.21, 0.109, 0, 212, 88, 3),
        (1.32, 0.19, 0.13, 0.013, 260, 82, 3),
        (1.23, 0.163, 0.112, 0, 305, 72, 3),
        (1.15, 0.143, 0.10, 0, 345, 65, (2, 3, 0.45)),
        (1.07, 0.15, 0.11, 0, 390, 69, 2),
        (0.99, 0.18, 0.12, 0, 429, 80, 1),
        (0.92, 0.187, 0.12, 0, 469, 80, 0),
        (0.84, 0.19, 0.12, 0, 513, 84, 0),
    ]:
        rows.append(
            (
                y,
                r * width,
                d,
                z,
                (318 if f else 302),
                w * (0.78 if 285 < v < 400 else 0.91),
                (1230 if f else 1240),
                v,
                bone,
            )
        )
    shell(rows, count=20, rag=0.016 if f else 0.056)
    if f:
        shell(
            [
                (y, r, d, 0, 300, w, 1220, v, 0)
                for y, r, d, w, v in [
                    (0.99, 0.17, 0.131, 70, 416),
                    (0.9, 0.221, 0.151, 84, 456),
                    (0.78, 0.237, 0.16, 85, 504),
                    (0.73, 0.246, 0.165, 80, 526),
                ]
            ],
            rag=0.045,
        )
    # 頸部和頭；將原圖傾斜的臉回正，留給動作骨架控制角度。
    shell(
        [
            (y, r, r, z, 352 if not f else 300, 21, 1220, v, b)
            for y, r, z, v, b in [
                (1.67, 0.07, 0.043, 112, 5),
                (1.56, 0.061, 0.024, 145, 4),
                (1.44, 0.09, 0, 186, 3),
            ]
        ]
    )
    head = []
    for y, r, d, z, v, w in [
        (1.816, 0.0001, 0.0001, 0.032, 26, 3),
        (1.794, 0.059, 0.07, 0.026, 42, 33),
        (1.756, 0.089, 0.101, 0.036, 65, 46),
        (1.705, 0.098, 0.114, 0.038, 89, 48),
        (1.657, 0.091, 0.105, 0.047, 110, 43),
        (1.61, 0.077, 0.087, 0.062, 133, 39),
        (1.57, 0.055, 0.056, 0.085, 153, 26),
        (1.557, 0.026, 0.032, 0.09, 163, 13),
    ]:
        a = 218 if f else 401 - (v - 90) * 0.47
        b = 1340 - (v - 45) * 0.48 if f else 1137 + (v - 45) * 0.52
        head.append((y, r, d, z, a, w * 0.83, b, max(52, v), 5))
    shell(head, count=18, slant=-0.26 if f else 0.54)
    if f:
        for i in range(28):
            t = i * 2.399
            X, Z = 0.105 * cos(t), 0.123 * sin(t)
            strand(
                [
                    (X * 0.025, 1.822, 0.035 + Z * 0.025),
                    (X * 0.72, 1.793, 0.035 + Z * 0.72),
                    (X, 1.72, 0.046 + Z),
                    (X * 1.04, 1.596, 0.065 + Z),
                    (X * 0.89 - 0.025, 1.46 + rng.uniform(-0.09, 0.08), 0.096 + Z),
                ],
                rng.uniform(0.016, 0.026),
                5,
                rng.choice([(71, 57, 54), (97, 76, 65), (57, 43, 40)]),
            )
    else:
        for i in range(26):
            t = i * 2.399
            x, z = 0.093 * cos(t), 0.116 * sin(t)
            strand(
                [
                    (0.0, 1.82, 0.025),
                    (x * 0.74, 1.794, 0.03 + z * 0.74),
                    (x, 1.74, 0.036 + z),
                    (x - 0.014, 1.686 + rng.uniform(-0.03, 0.045), 0.044 + z),
                ],
                0.014,
                5,
                rng.choice([(51, 38, 35), (72, 58, 51), (63, 55, 46)]),
            )
    for s in [-1, 1]:
        left = s == 1
        upper = 7 if left else 11
        lower = upper + 1
        hand = upper + 2
        # 手臂沿 X 軸展開
        rows = []
        for y, r, v, u, w, bone in [
            (0.115, 0.025, 175, 182, 8, 3),
            (0.174, 0.075, 194, 181, 30, (3, upper, 0.55)),
            (0.237, 0.071, 227, 175, 30, upper),
            (0.32, 0.056, 275, 163, 24, upper),
            (0.402, 0.044, 321, 155, 19, upper),
            (0.436, 0.043, 345, 151, 19, (upper, lower, 0.55)),
            (0.49, 0.046, 380, 145, 20, lower),
            (0.59, 0.038, 436, 135, 16, lower),
            (0.692, 0.027, 492, 126, 13, (lower, hand, 0.45)),
            (0.75, 0.044, 528, 122, 18, hand),
            (0.797, 0.037, 554, 117, 16, hand),
            (0.805, 0.008, 555, 117, 4, hand),
        ]:
            # 各肢體取樣中心沿三視圖的手肘、手腕、指根移動，避開背景。
            Y = [175, 220, 300, 360, 440, 490, 555]
            if f:
                A = [391, 403, 418, 437, 461, 473, 486] if left else [194, 206, 202, 190, 170, 153, 146]
                B = (
                    [1157, 1147, 1134, 1115, 1086, 1075, 1061]
                    if left
                    else [1360, 1354, 1349, 1361, 1383, 1399, 1408]
                )
            else:
                A = [394, 413, 423, 425, 438, 443, 465] if left else [231, 210, 188, 166, 144, 128, 115]
                B = (
                    [1147, 1132, 1128, 1124, 1109, 1104, 1087]
                    if left
                    else [1308, 1337, 1356, 1376, 1393, 1414, 1420]
                )
            a, back = np.interp(v, Y, A), np.interp(v, Y, B)
            w = min(w, 10 if v > 380 else 15)
            rows.append((y, r, r * 0.96 if y < 0.69 else r * 0.54, 0.02, a, w, back, v, bone))
        shell(rows, arm=s, count=10, rag=0.008)
        for i in range(4):
            offset = (i - 1.5) * 0.019
            L = 0.883 + (0.053 if f else 0) - [0.009, 0, 0.008, 0.023][i]
            strand(
                [
                    (s * 0.777, 1.415 + offset, 0.02),
                    (s * 0.817, 1.415 + offset * 1.25, 0.025),
                    (s * (L - 0.02), 1.415 + offset * 1.65, 0.028),
                    (s * L, 1.415 + offset * 1.72, 0.016),
                    (s * (L + 0.006), 1.415 + offset * 1.7, -0.009),
                ],
                0.013,
                hand,
                (164, 123, 118),
            )
        strand(
            [
                (s * 0.73, 1.433, 0.035),
                (s * 0.768, 1.461, 0.045),
                (s * 0.8, 1.478, 0.037),
                (s * 0.82, 1.48, 0.024),
            ],
            0.017,
            hand,
            (161, 128, 116),
        )

        # 菌絲沿前臂表面繞行，從主幹分岔。
        def vein(t, angle):
            radius = np.interp(t, [0, 0.2, 0.6, 1], [0.043, 0.046, 0.038, 0.027])
            return (s * (0.436 + 0.256 * t), 1.415 + s * radius * sin(angle), 0.02 + 0.96 * radius * cos(angle))

        for i in range(2):

            def curve(t):
                return 0.8 * i + 0.24 * sin(t * 7 + i) + 0.085 * sin(t * 21)

            strand([vein(t, curve(t)) for t in np.linspace(0, 1, 13)], 0.005, lower, (209, 32, 33))
            for j in range(4):
                t0 = 0.12 + j * 0.17
                strand(
                    [vein(t0 + u, curve(t0) + u * (3 if j % 2 else -3)) for u in np.linspace(0, 0.21, 6)],
                    0.003,
                    lower,
                    (180, 40, 47),
                )
        # 褲管或裸腿
        thigh = 14 if left else 18
        calf = thigh + 1
        foot = thigh + 2
        rows = []
        for y, r, d, z, v, w in [
            (0.952, 0.081, 0.09, 0, 460, 35),
            (0.87, 0.099, 0.117, 0, 498, 44),
            (0.76, 0.093, 0.104, 0.003, 550, 42),
            (0.65, 0.081, 0.083, 0.01, 608, 37),
            (0.555, 0.068, 0.069, 0.013, 658, 31),
            (0.513, 0.066, 0.071, 0.014, 684, 31),
            (0.47, 0.062, 0.068, 0, 706, 28),
            (0.38, 0.068, 0.084, -0.012, 754, 30),
            (0.3, 0.057, 0.067, -0.015, 796, 25),
            (0.19, 0.045, 0.051, -0.023, 852, 19),
            (0.1, 0.042, 0.044, -0.03, 900, 18),
            (0.06, 0.043, 0.045, -0.03, 921, 18),
        ]:
            k = 1 if f else (1.13 if y > 0.32 else 1.58)
            Y = [460, 550, 640, 730, 810, 890, 921]
            if f:
                A = [356, 365, 322, 319, 312, 322, 326] if left else [270, 277, 289, 280, 285, 270, 266]
                B = (
                    [1187, 1196, 1213, 1210, 1216, 1221, 1222]
                    if left
                    else [1284, 1280, 1260, 1270, 1270, 1264, 1263]
                )
            else:
                A = [343, 355, 368, 380, 400, 410, 416] if left else [240, 242, 251, 250, 252, 264, 268]
                B = (
                    [1193, 1185, 1180, 1160, 1150, 1136, 1130]
                    if left
                    else [1304, 1310, 1300, 1295, 1296, 1284, 1280]
                )
            u, b = np.interp(v, Y, A), np.interp(v, Y, B)
            w = min(w, 11 if v > 630 else 21) if f else min(w, 26 / k)
            bone = thigh if y > 0.54 else calf if y < 0.48 else (thigh, calf, 0.52)
            rows.append((y, r * k, d * k, z, u, w if f else w * k, b, v, bone))
        shell(rows, x=0.099 * s, count=12)
        shell(
            [
                (
                    y,
                    r,
                    d,
                    z,
                    (296 + s * 33 if f else 345 + s * 81),
                    min(w, 13 if f else 24),
                    1244 - s * 24 if f else 1205 - s * 76,
                    v,
                    foot,
                )
                for y, r, d, z, w, v in [
                    (0.115, 0.039, 0.048, -0.026, 18, 901),
                    (0.074, 0.056, 0.086, 0.002, 24, 935),
                    (0.049, 0.063, 0.132, 0.038, 28, 950),
                    (0.017, 0.064, 0.134, 0.04, 28, 972),
                    (0.003, 0.054, 0.122, 0.034, 24, 975),
                ]
            ],
            x=0.102 * s,
            count=12,
        )
        # 腐殖沿外側前臂分岔
        for i in range(3):
            z = 0.025 + 0.015 * i
            strand(
                [
                    (s * 0.445, 1.415 + s * 0.035, z),
                    (s * 0.51, 1.415 + s * (0.045 - 0.008 * i), z + 0.002),
                    (s * 0.58, 1.415 + s * 0.03, z + 0.01),
                    (s * 0.69, 1.415 + s * 0.015, 0.044),
                ],
                0.0055,
                lower,
                (219, 44, 38),
            )
        if f:
            for i in range(5):
                strand(
                    [
                        (s * (0.068 + 0.017 * i), 0.033, 0.118),
                        (s * (0.068 + 0.017 * i), 0.026, 0.165 - 0.006 * i),
                        (s * (0.068 + 0.017 * i), 0.019, 0.188 - 0.008 * i),
                    ],
                    0.013,
                    foot,
                    (182, 146, 131),
                )
        for i in range(0 if f else 6):
            a = s * (0.11 + 0.012 * i)
            strand(
                [(a, 0.95, 0.065), (a, 0.85, 0.1), (a + s * 0.007, 0.72 - rng.random() * 0.1, 0.09)],
                0.012,
                thigh,
                (74, 64, 59),
            )
    # 女款的頸肩纏結、男款的單側頸部菌絲
    for i in range(20 if f else 6):
        a = rng.uniform(-0.1, 0.065) if f else -0.045
        b = rng.uniform(0.1, 0.2) if f else rng.uniform(-0.16, -0.08)
        z = rng.choice([-0.095, 0.095])
        path = [
            (a + (b - a) * t, 1.49 + 0.084 * cos(t * 2.65) + 0.023 * sin(11 * t + i), z + 0.024 * cos(i + 9 * t))
            for t in np.linspace(0, 1, 8)
        ]
        strand(path, rng.uniform(0.009, 0.018) if f else 0.005, 3, (124, 38, 39) if i % 3 else (202, 42, 37))
    # 共用接縫兩側的平滑法線
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pos, [], np.reshape(idx, (-1, 3)).tolist())
    mesh.update()
    normals = {}
    for v in mesh.vertices:
        key = tuple(round(x, 5) for x in v.co)
        normals.setdefault(key, np.zeros(3))[:] += v.normal
    normal = [normals[tuple(round(x, 5) for x in v.co)] for v in mesh.vertices]
    normal = np.array(normal)
    normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-6)
    data = dict(
        name=name,
        joints=joints,
        position=encode(pos, "f4"),
        index=encode(idx, "u2"),
        uv=encode(uv, "f4"),
        normal=encode(normal, "f4"),
        color=encode(color, "u1"),
        skinIndex=encode(si, "u1"),
        skinWeight=encode(sw, "u1"),
    )
    (folder / ("mh-" + name + ".json")).write_text(json.dumps(data, separators=(",", ":")))
    print(name, len(idx) // 3)
    bake(name)


for female in [False, True]:
    build(female)
