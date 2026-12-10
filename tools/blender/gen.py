# 用 MPFB（MakeHuman）產生一個人物，擺成動作庫的 T 字站姿，減面，把貼圖色轉成頂點色，輸出成遊戲用的 JSON
# 用法（細節見同資料夾的 README.md）：python tools/blender/gen.py <設定名> <輸出.json>，例如 python tools/blender/gen.py player assets/models/mh-player.json
import bpy, os, sys, json, base64, math
import numpy as np
from mathutils import Vector, Matrix
bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
D = LocationService.get_user_data()
def MAC(gender, age, muscle, weight, prop=.5, height=.5, cup=.5): return {'gender': gender, 'age': age, 'muscle': muscle, 'weight': weight, 'proportions': prop, 'height': height, 'cupsize': cup, 'firmness': .6, 'race': {'asian': 0.2, 'caucasian': 0.7, 'african': 0.1}}
SMALL = {'body': 900, 'hair': 350, 'clothes': 1500, 'shoes': 300, 'hat': 200}
CFG = {
  # 麥琪：照遊戲裡的頭像，金色長頭毛、白色上衣、牛仔褲，纖細的女性體型
  'player': dict(macro=MAC(0, .45, .35, .38, .85, .5, .62), skin='skins/young_caucasian_female/young_caucasian_female.mhmat', hair='hair/long01/long01.mhclo', hairTint=(.86, .68, .34),
    clothes=['clothes/female_casualsuit01/female_casualsuit01.mhclo', 'clothes/shoes04/shoes04.mhclo'], topTint=(.86, .84, .8), budget={'body': 1500, 'hair': 900, 'clothes': 1900, 'shoes': 500}),
  # 以下是隊友與敵人共用的身體，衣服、頭毛的色在遊戲裡再換
  'male_a': dict(macro=MAC(1, .4, .5, .5), skin='skins/young_caucasian_male/young_caucasian_male.mhmat', hair='hair/short02/short02.mhclo', clothes=['clothes/male_casualsuit02/male_casualsuit02.mhclo', 'clothes/shoes01/shoes01.mhclo'], budget=SMALL),
  'male_b': dict(macro=MAC(1, .6, .55, .6), skin='skins/middleage_caucasian_male/middleage_caucasian_male.mhmat', hair='hair/short04/short04.mhclo', clothes=['clothes/male_casualsuit01/male_casualsuit01.mhclo', 'clothes/shoes04/shoes04.mhclo'], budget=SMALL),
  'boss': dict(macro=MAC(1, .6, .75, .65), skin='skins/middleage_caucasian_male/middleage_caucasian_male.mhmat', hair='hair/short03/short03.mhclo', clothes=['clothes/male_casualsuit05/male_casualsuit05.mhclo', 'clothes/shoes04/shoes04.mhclo'], budget=SMALL),
  'female_b': dict(macro=MAC(0, .5, .4, .45, .7, .5, .5), skin='skins/young_caucasian_female2/young_caucasian_female2.mhmat', hair='hair/long01/long01.mhclo', clothes=['clothes/female_casualsuit01/female_casualsuit01.mhclo', 'clothes/shoes01/shoes01.mhclo'], budget=SMALL),
  'hunter': dict(macro=MAC(1, .9, .4, .5), skin='skins/old_caucasian_male/old_caucasian_male.mhmat', hair='hair/short03/short03.mhclo', clothes=['clothes/male_casualsuit03/male_casualsuit03.mhclo', 'clothes/shoes01/shoes01.mhclo', 'clothes/fedora01/fedora01.mhclo'], budget=SMALL),
  'brute': dict(macro=MAC(1, .5, 1.0, .85), skin='skins/young_caucasian_male/young_caucasian_male.mhmat', clothes=['clothes/male_casualsuit06/male_casualsuit06.mhclo', 'clothes/shoes04/shoes04.mhclo'], budget=SMALL),
  'thin': dict(macro=MAC(1, .6, .2, .15, .5, .7), skin='skins/middleage_caucasian_male/middleage_caucasian_male.mhmat', clothes=['clothes/male_casualsuit02/male_casualsuit02.mhclo', 'clothes/shoes01/shoes01.mhclo'], budget=SMALL),
  'fat': dict(macro=MAC(.6, .6, .2, 1.0), skin='skins/middleage_caucasian_male/middleage_caucasian_male.mhmat', hair='hair/short01/short01.mhclo', clothes=['clothes/male_casualsuit04/male_casualsuit04.mhclo', 'clothes/shoes01/shoes01.mhclo'], budget=SMALL),
}
name, out = sys.argv[-2], sys.argv[-1]; cfg = CFG[name]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
base = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=True, feet_on_ground=False, scale=0.1, macro_detail_dict=cfg['macro'])
HumanService.set_character_skin(os.path.join(D, cfg['skin']), base, skin_type='GAMEENGINE')
HumanService.add_builtin_rig(base, 'game_engine', import_weights=True)
parts = [('body', base)]
def add(kind, rel, tag):
    before = set(bpy.data.objects); HumanService.add_mhclo_asset(os.path.join(D, rel), base, asset_type=kind, subdiv_levels=0, material_type='GAMEENGINE')
    for o in set(bpy.data.objects) - before:
        if o.type == 'MESH': parts.append((tag, o))
add('Eyes', 'eyes/low-poly/low-poly.mhclo', 'eyes')
if cfg.get('hair'): add('Hair', cfg['hair'], 'hair')
for c in cfg['clothes']: add('Clothes', c, 'shoes' if 'shoes' in c else 'hat' if 'fedora' in c else 'clothes')
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
print('parts', [(t, o.name, len(o.data.vertices), [m.type for m in o.modifiers]) for t, o in parts])

# ---- 擺成動作庫的 T 字站姿（方向照動作庫；Blender 座標：x 左右、-y 前、z 上）
UAL = {'upperarm': (1, 0, 0), 'lowerarm': (1, 0, 0), 'hand': (1, 0, 0), 'thigh': (0, 0, -1), 'calf': (0, 0.085, -1), 'foot': (0, -1, -.6), 'ball': (0, -1, 0)}
bpy.context.view_layer.objects.active = arm
for side, sx in (('_l', 1), ('_r', -1)):
    for b in ['upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball']:
        pb = arm.pose.bones[b + side]; bpy.context.view_layer.update()
        M = pb.matrix.copy(); head = M.translation.copy(); cur = (M.to_3x3() @ Vector((0, 1, 0))).normalized()
        t = Vector(UAL[b]); t.x *= sx; t.normalize()
        R = cur.rotation_difference(t).to_matrix().to_4x4()
        pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ M
# ---- 手指握起來（放鬆的拳頭）：每根手指試一個方向，指尖往下（手心方向）才對，不對就反過來
bpy.context.view_layer.update()
for side in ('_l', '_r'):
    for f, ang in (('index', 1.0), ('middle', 1.05), ('ring', 1.1), ('pinky', 1.15), ('thumb', .45)):
        chain = [arm.pose.bones.get(f'{f}_0{k}{side}') for k in (1, 2, 3)]
        if not all(chain): continue
        tip = lambda: (arm.matrix_world @ chain[2].matrix @ Vector((0, chain[2].length, 0))).z
        for pb in chain: pb.rotation_mode = 'XYZ'
        z0 = tip(); chain[0].rotation_euler.x = .5; bpy.context.view_layer.update(); sign = 1 if tip() < z0 else -1
        for pb in chain: pb.rotation_euler.x = sign * ang
bpy.context.view_layer.update()
joints = {pb.name: (arm.matrix_world @ pb.matrix).translation.copy() for pb in arm.pose.bones}

# ---- 每個部位：減面 → 套用姿勢與遮罩 → 取出頂點、色、權重
OURS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
def bone_of(g):
    if g == 'head': return 'Head'
    if g == 'Root': return 'pelvis'
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        if g.startswith(f + '_'): return 'hand' + g[-2:]
    return g if g in OURS else None
def image_of(obj):
    for ms in obj.material_slots:
        if ms.material and ms.material.use_nodes:
            for n in ms.material.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image and 'normal' not in n.image.name.lower() and 'bump' not in n.image.name.lower(): return n.image
    return None
PART = {'body': 0, 'clothes': 1, 'shoes': 3, 'hair': 4, 'eyes': 5, 'hat': 6}   # 1 上衣、2 褲子（衣服照腰的高度分）
P, C, I, W, K, Q = [], [], [], [], [], []; base_i = 0; dg_stats = {}
for tag, o in parts:
    # 先算出不減面時的面數，再決定減面比例
    dg = bpy.context.evaluated_depsgraph_get(); me0 = o.evaluated_get(dg).to_mesh(); me0.calc_loop_triangles(); n0 = len(me0.loop_triangles); o.evaluated_get(dg).to_mesh_clear()
    want = cfg['budget'].get(tag)
    if want and n0 > want:
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = want / n0
        # 遮罩要在減面之前、姿勢之後也沒關係：把減面移到最前面會連看不到的面一起算，所以放最後
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
    nv = len(me.vertices); mw = o.matrix_world
    pos = np.array([(mw @ v.co)[:] for v in me.vertices], dtype=np.float32)
    # 色：貼圖在每個頂點的 UV 位置取樣
    col = np.ones((nv, 4), dtype=np.float32); img = image_of(o)
    if img and me.uv_layers.active:
        w, h = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, img.channels)
        uv = np.zeros((nv, 2), dtype=np.float32); uvl = me.uv_layers.active.data
        for l in me.loops: uv[l.vertex_index] = uvl[l.index].uv[:]
        xi = np.clip((uv[:, 0] % 1.0) * w, 0, w - 1).astype(int); yi = np.clip((uv[:, 1] % 1.0) * h, 0, h - 1).astype(int)
        # 取 5x5 平均，避免剛好取到細紋
        acc = np.zeros((nv, img.channels), dtype=np.float32)
        for dx in (-4, -2, 0, 2, 4):
            for dy in (-4, -2, 0, 2, 4): acc += px[np.clip(yi + dy, 0, h - 1), np.clip(xi + dx, 0, w - 1)]
        acc /= 25; col[:, :3] = acc[:, :3]
        if img.channels == 4: col[:, 3] = acc[:, 3]
    if tag == 'eyes': col[:, :3] = (.08, .07, .06)
    if tag == 'clothes' and cfg.get('topTint'):   # 上衣改色：腰以上只留貼圖的明暗，乘上指定的色（原本的圖案也會消失）
        top = pos[:, 2] > joints['pelvis'].z + .06; lum = col[top, :3].mean(axis=1, keepdims=True); lum = lum / max(float(lum.mean()), 1e-4); col[top, :3] = np.clip(lum * np.array(cfg['topTint'], dtype=np.float32), 0, 1)
    if tag == 'hair' and cfg.get('hairTint'):   # 頭毛改色：只留貼圖的明暗，乘上指定的色
        lum = col[:, :3].mean(axis=1, keepdims=True); lum = lum / max(float(lum.mean()), 1e-4); col[:, :3] = np.clip(lum * np.array(cfg['hairTint'], dtype=np.float32), 0, 1)
    # 權重：只留我們的 22 根骨頭，最多 4 根
    gname = {g.index: bone_of(g.name) for g in o.vertex_groups}
    wi = np.zeros((nv, 4), dtype=np.uint8); ww = np.zeros((nv, 4), dtype=np.float32)
    for v in me.vertices:
        acc = {}
        for g in v.groups:
            b = gname.get(g.group)
            if b: acc[b] = acc.get(b, 0) + g.weight
        if not acc: acc = {'Head' if tag in ('hair', 'eyes') else 'spine_02': 1}
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]; s = sum(x for _, x in top)
        for k, (b, x) in enumerate(top): wi[v.index, k] = OURS.index(b); ww[v.index, k] = x / s
    tris = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    if tag == 'hair':   # 透明的頭毛片拿掉
        keep = col[tris, 3].mean(axis=1) > .2; tris = tris[keep]
    dg_stats[tag] = dg_stats.get(tag, 0) + len(tris)
    part = np.full(nv, PART[tag], dtype=np.uint8)
    if tag == 'clothes': part[pos[:, 2] <= joints['pelvis'].z + .06] = 2
    if tag == 'hat': wi[:] = 0; ww[:] = 0; wi[:, 0] = OURS.index('Head'); ww[:, 0] = 1
    P.append(pos); C.append(col[:, :3]); W.append(ww); K.append(wi); Q.append(part); I.append(tris + base_i); base_i += nv
    ev.to_mesh_clear()
pos = np.concatenate(P); col = np.concatenate(C); tris = np.concatenate(I); ww = np.concatenate(W); wi = np.concatenate(K); part = np.concatenate(Q)
# 拿掉沒用到的頂點
used = np.unique(tris); remap = -np.ones(len(pos), dtype=np.int64); remap[used] = np.arange(len(used)); pos, col, ww, wi, part, tris = pos[used], col[used], ww[used], wi[used], part[used], remap[tris]
# ---- 對齊動作庫：腳底貼地、大腿根的高度和動作庫一樣（0.932 公尺），再轉成 three.js 的座標（x, z, -y）
zmin = pos[:, 2].min(); hip = joints['thigh_l'].z - zmin; s = 0.932 / hip
def conv(a): a = (np.asarray(a, dtype=np.float32) - np.array([0, 0, zmin], dtype=np.float32)) * s; return np.stack([a[..., 0], a[..., 2], -a[..., 1]], axis=-1)
pos3 = conv(pos); J = {('Head' if k == 'head' else k): [round(float(x), 4) for x in conv(np.array(v[:]))] for k, v in joints.items() if ('Head' if k == 'head' else k) in OURS}
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
# sRGB 貼圖色 → 存成 0–255
json.dump({'name': name, 'height': round(float(pos3[:, 1].max()), 3), 'tris': int(len(tris)), 'verts': int(len(pos3)), 'bones': OURS, 'joints': J,
  'position': b64(pos3.astype(np.float32)), 'color': b64((np.clip(col, 0, 1) * 255).astype(np.uint8)), 'index': b64(tris.astype(np.uint16)), 'part': b64(part.astype(np.uint8)), 'skinIndex': b64(wi.astype(np.uint8)), 'skinWeight': b64((ww * 255).round().astype(np.uint8))}, open(out, 'w'))
print('DONE', name, 'verts', len(pos3), 'tris', len(tris), dg_stats, 'height', pos3[:, 1].max(), 'scale', s, 'kb', os.path.getsize(out) // 1024)
print({k: J[k] for k in ['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'spine_03', 'Head']})
