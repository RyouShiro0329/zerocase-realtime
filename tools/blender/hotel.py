# 旅館的建築與家具零件：用 Blender 做、算好遮蔽陰影、上頂點色，輸出成 data/furn.json（遊戲啟動時就在程式裡，不用另外下載）
# 用法：python tools/blender/hotel.py [零件名…]（要有 bpy、numpy、scikit-image；步驟見 README.md）
# 單位是公尺；x 左右、y 上、z 前後。有正反面的東西背面一律朝 -z（床例外：床頭朝 -x），原點在地板正中間
import bpy,bmesh,math,json,base64,sys,os
import numpy as np
from mathutils import Vector,Matrix,Euler
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.join(HERE,'../..');OUT=os.path.join(ROOT,'data/furn.json')
pi=math.pi
def hsh(i):x=math.sin(i*127.1+3.7)*43758.5453;return x-math.floor(x)
def rgb(c):return np.array([c>>16&255,c>>8&255,c&255],float)
def lerpc(a,b,t):p=rgb(a)*(1-t)+rgb(b)*t;return int(p[0])<<16|int(p[1])<<8|int(p[2])
class Part:
    def __init__(s,name):s.name=name;s.M=[]                                   # (bmesh 轉出的頂點, 面, 色, 平滑, 色的變化)
    def mesh(s,bm,col,T=None,smooth=False,grain=0):
        if T is not None:bm.transform(T)
        bm.normal_update();bmesh.ops.triangulate(bm,faces=bm.faces);bm.verts.index_update()
        s.M.append(([v.co.copy() for v in bm.verts],[[v.index for v in f.verts] for f in bm.faces],col,smooth,grain));bm.free();return s
    def T(s,p,r=(0,0,0)):return Matrix.Translation(p)@Euler(r,'XYZ').to_matrix().to_4x4()
    def box(s,w,h,d,x,y,z,col,bev=.012,r=(0,0,0),cut=.55,grain=.06,seg=1,piv=None):   # y 是底面高度
        bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bm.transform(Matrix.Diagonal((w,h,d,1)))
        for ax,L in((0,w),(1,h),(2,d)):
            n=int(L/cut)
            for k in range(1,n+1):v=Vector((0,0,0));v[ax]=-L/2+L*k/(n+1);nn=Vector((0,0,0));nn[ax]=1;bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=v,plane_no=nn)
        if bev and min(w,h,d)>=.045:bmesh.ops.bevel(bm,geom=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>.5],offset=min(bev,min(w,h,d)*.45),segments=seg,affect='EDGES',clamp_overlap=True)
        return s.mesh(bm,col,s.T((x,y+h/2,z),r),False,grain)
    def cyl(s,r1,r2,h,x,y,z,col,n=10,r=(0,0,0),smooth=True,grain=.03):
        bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h,matrix=Matrix.Rotation(-pi/2,4,'X'));return s.mesh(bm,col,s.T((x,y+h/2,z),r),smooth,grain)
    def ball(s,rx,ry,rz,x,y,z,col,u=9,v=6,r=(0,0,0)):
        bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=max(5,u-2),v_segments=max(4,v-1),radius=1);bm.transform(Matrix.Diagonal((rx,ry,rz,1)));return s.mesh(bm,col,s.T((x,y,z),r),True,.03)
    def sheet(s,f,nu,nv,col,th=.02,grain=.05):                                 # 布：f(u,v) → 點
        bm=bmesh.new();V=[[bm.verts.new(f(i/nu,j/nv)) for i in range(nu+1)] for j in range(nv+1)]
        for j in range(nv):
            for i in range(nu):bm.faces.new((V[j][i],V[j][i+1],V[j+1][i+1],V[j+1][i]))
        bm.normal_update();bmesh.ops.solidify(bm,geom=bm.faces[:],thickness=th);return s.mesh(bm,col,None,True,grain)
    def pipe(s,P,r,col,n=6):
        for a,b in zip(P,P[1:]):
            a=Vector(a);b=Vector(b);d=b-a;bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=d.length);s.mesh(bm,col,Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4(),True,0)
        return s
    def bake(s,ground=True):
        V=[];F=[]
        for v,f,_,_,_ in s.M:k=len(V);V+=v;F+=[[i+k for i in t] for t in f]
        lo=min(p.y for p in V)
        if ground and lo>-.2:k=len(V);V+=[Vector((-6,-.002,-6)),Vector((6,-.002,-6)),Vector((6,-.002,6)),Vector((-6,-.002,6))];F+=[[k,k+2,k+1],[k,k+3,k+2]]
        bvh=BVHTree.FromPolygons(V,F);P=[];N=[];C=[];I=[];dirs=[]
        for i in range(28):y=(i+.5)/28;a=i*2.39996;q=math.sqrt(1-y*y);dirs.append(Vector((q*math.cos(a),y,q*math.sin(a))))
        for mi,(v,f,col,sm,gr) in enumerate(s.M):
            vn=[Vector((0,0,0)) for _ in v];fn=[]
            for t in f:
                a,b,c=(v[i] for i in t);n=(b-a).cross(c-a);fn.append(n.normalized() if n.length>1e-12 else Vector((0,1,0)))
                for i in t:vn[i]+=n
            key={};base=rgb(col)
            for t,n in zip(f,fn):
                for i in t:
                    m=vn[i].normalized() if sm else n;k=(i,0 if sm else (round(m.x,2),round(m.y,2),round(m.z,2)))
                    if k not in key:
                        key[k]=len(P);p=v[i];R=m.to_track_quat('Y','X').to_matrix();hit=0
                        for d in dirs:
                            h=bvh.ray_cast(p+m*.006,R@d,.55)
                            if h[0] is not None:hit+=1-(h[3]/.55)*.6
                        ao=max(.28,1-hit/28*1.05);g=1+gr*(hsh(mi*31+i*7)-.5)*2;P.append(p[:]);N.append(m[:]);C.append(np.clip(base*ao*g,0,255))
                    I.append(key[k])
        e=lambda a,t:base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode();P=np.array(P)
        print(f'{s.name:14s} {len(I)//3:5d} 面 {len(P):5d} 點',flush=True);return dict(p=e(np.round(P*4000),'<i2'),n=e(np.round(np.array(N)*127),'i1'),c=e(np.array(C),'u1'),i=e(I,'<u2'))
W1=0x5b3b26;W2=0x74502f;W3=0x452b1b;BR=0xb08a4a;IRON=0x34363a;ST=0x8d949a;CR=0xd9d2c2;BLOOD=0x5a1210
PARTS={}
def part(f):PARTS[f.__name__]=f;return f
# ---------------- 床：床頭朝 -x，長 2.3、寬 1.7 ----------------
def bedbase(s,head=True):
    s.box(2.2,.16,1.62,.05,.10,0,W3);[s.cyl(.04,.03,.1,x,0,z,W3,6) for x in(-.95,1.05) for z in(-.7,.7)]
    s.box(2.16,.24,1.6,.05,.26,0,0xcfc8b8,.05,seg=2)
    s.box(.09,1.15,1.78,-1.10,0,0,W1,.02);s.box(.05,.62,1.60,-1.035,.45,0,0x6b3a34,.05,seg=2)                           # 床頭板與軟墊
    for z in(-.40,0,.40):s.box(.012,.6,.015,-1.008,.46,z,0x4c2824,0)
    for z in(-.86,.86):s.box(.11,1.2,.07,-1.10,0,z,W2,.015);s.ball(.05,.05,.05,-1.10,1.23,z,BR,7,5)
    s.box(.07,.42,1.74,1.18,0,0,W1,.02)
def pillow(s,x,z,ry=0,rz=.25,col=0xe9e4d8):
    def f(sg):
        return lambda u,v:(Matrix.Translation((x,.60,z))@Euler((0,ry,rz),'XYZ').to_matrix().to_4x4())@Vector(((u-.5)*.46,sg*.085*(max(0,1-abs(2*u-1)**3)*max(0,1-abs(2*v-1)**3))**.6,(v-.5)*.68))
    s.sheet(f(1),5,5,col,.006);s.sheet(f(-1),3,3,lerpc(col,0x000000,.15),.006)
def duvet(s,x0,x1,col,trim,mess=0,hang=.30,seed=1):
    def f(u,v):
        z=(v-.5)*2.28;a=abs(z);x=x0+(x1-x0)*u+mess*.10*math.sin(v*9+seed);y=.545+.018*math.sin(u*9+seed)*math.sin(v*11)+mess*.07*max(0,math.sin(u*5+v*7+seed))
        if a>.82:y=.53-(a-.82)*hang/.32*(1+.10*math.sin(u*17+seed));z=math.copysign(.84+.022*math.sin(u*21+seed),z)
        if u>.93 and not mess:y-=.02
        return Vector((x,y,z))
    s.sheet(f,8,12,col,.025)
    def g(u,v):p=f(u*.16,v);return p+Vector((0,.022,0)) if abs((v-.5)*2.28)<.82 else p+Vector((0,0,math.copysign(.02,p.z)))
    s.sheet(g,1,12,trim,.012)
def bench(s):s.box(.42,.10,1.35,1.62,.36,0,0x5d2f2b,.04,seg=2);s.box(.40,.05,1.32,1.62,.31,0,W1);[s.box(.05,.32,.05,x,0,z,W3) for x in(1.46,1.78) for z in(-.6,.6)]
@part
def bed0(s):                                                                  # 鋪得整齊
    bedbase(s);pillow(s,-.78,-.40);pillow(s,-.78,.40);pillow(s,-.55,0,.1,.5,0x8a3b35);duvet(s,-.50,1.16,0x7b2d2b,0xe6e0d2);s.box(.5,.03,1.66,.82,.56,0,0x3c2420,.01);bench(s)
@part
def bed1(s):                                                                  # 有人剛爬起來
    bedbase(s);pillow(s,-.76,-.42,.25,.2);pillow(s,-.60,.38,-.5,.1);duvet(s,-.12,1.10,0x33506b,0xd7d2c6,1,.34,2);bench(s);s.box(.30,.06,.42,1.6,.46,.25,0x8c8266,.02,(0,.4,0))
@part
def bed2(s):                                                                  # 床單扯開、有血
    bedbase(s);pillow(s,-.80,.30,.6,.3);duvet(s,.35,1.22,0x4f5540,0xcfc8b4,1,.42,4)
    for i in range(7):x=-.35+.5*hsh(i);z=-.2+.6*(hsh(i+9)-.5);q=.06+.12*hsh(i+3);s.cyl(q,q*.9,.008,x,.50,z,BLOOD,8)
    s.sheet(lambda u,v:Vector((1.25+.55*u,.02+.16*max(0,math.sin(u*6+v*4)),-.75+.7*v)),7,7,0xbdb6a4,.015);bench(s)
# ---------------- 小家具 ----------------
def lamp(s,x,y,z,lit=True):s.cyl(.075,.06,.02,x,y,z,BR,10);s.cyl(.022,.016,.22,x,y+.02,z,BR,8);s.cyl(.15,.10,.19,x,y+.23,z,0xe0cfa2,12)
def nstand(s):
    s.box(.52,.46,.44,0,.09,0,W1);s.box(.56,.035,.48,0,.55,0,W2);[s.box(.04,.09,.04,x,0,z,W3) for x in(-.22,.22) for z in(-.18,.18)]
    for y in(.14,.35):s.box(.45,.175,.02,0,y,.225,W2,.008);s.cyl(.016,.016,.03,0,y+.075,.245,BR,6,(pi/2,0,0))
@part
def nightstand0(s):nstand(s);lamp(s,-.08,.585,-.06);s.box(.15,.035,.11,.16,.585,.06,0x2e4a5c,.004,(0,.3,0));s.cyl(.028,.028,.10,.17,.585,-.12,0xb9ccd2,8)
@part
def nightstand1(s):nstand(s);s.box(.45,.17,.30,0,.35,.33,W2,.008);s.box(.17,.06,.08,.12,.585,.02,0x191a1c,.02);s.box(.20,.035,.05,.12,.645,.02,0x222326,.02);s.cyl(.10,.15,.19,.12,.05,.44,0xd6c596,10,(0,0,1.35))
@part
def wardrobe0(s):
    s.box(1.55,2.05,.58,0,.05,0,W1);s.box(1.63,.07,.64,0,2.10,0,W2,.02);s.box(1.58,.08,.60,0,0,0,W3)
    for g in(-1,1):
        s.box(.72,1.86,.025,g*.375,.14,.30,W2,.01);s.box(.54,.72,.014,g*.375,1.14,.315,W1,.01);s.box(.54,.72,.014,g*.375,.28,.315,W1,.01);s.box(.02,.20,.03,g*.06,.98,.33,BR,.006)
@part
def wardrobe1(s):                                                             # 門開著，衣服還在
    s.box(.05,2.05,.58,-.75,.05,0,W1);s.box(.05,2.05,.58,.75,.05,0,W1);s.box(1.55,2.05,.03,0,.05,-.275,W3);s.box(1.63,.07,.64,0,2.10,0,W2,.02);s.box(1.55,.10,.58,0,0,0,W3);s.box(1.5,.03,.5,0,.55,0,W2)
    s.pipe([(-.73,1.86,0),(.73,1.86,0)],.014,ST)
    for i,(x,c,l) in enumerate(((-.52,0x2c3038,.95),(-.36,0x6a5a42,.80),(-.16,0x7c2a28,1.0),(.10,0xc9c2b2,.72),(.42,0x3d4a3a,.9))):s.box(.07,l,.42,x,1.82-l,.02,c,.03,(0,.12*(i%3-1),0))
    s.box(.72,1.86,.03,-.94,.14,.59,W2,.01,(0,1.0,0));s.box(.72,1.86,.03,.86,.14,.63,W2,.01,(0,-1.25,0));s.box(.42,.20,.34,-.3,.59,.05,0x8a7a5c,.02);s.box(.30,.12,.26,.36,.59,.05,0x23262c,.02)
@part
def desk0(s):
    s.box(1.55,.045,.66,0,.73,0,W2,.012);s.box(1.46,.11,.55,0,.62,-.01,W1)
    for x in(-.71,.71):
        for z in(-.27,.27):s.box(.055,.64,.055,x,0,z,W3)
    for x in(-.37,.37):s.box(.62,.085,.02,x,.632,.275,W2,.006);s.box(.12,.016,.02,x,.67,.292,BR,.004)
    lamp(s,-.58,.775,-.12);s.box(.30,.012,.22,.02,.775,.06,0xe6e0cf,.002,(0,.2,0));s.box(.21,.012,.29,.26,.775,.04,0xd9d2bd,.002,(0,-.35,0));s.cyl(.04,.032,.09,.50,.775,.12,0x7a3a2e,8);s.box(.20,.07,.16,.56,.775,-.16,0x1b1c1f,.02);s.box(.24,.04,.055,.56,.845,-.16,0x232428,.02)
@part
def desk1(s):
    s.box(1.55,.045,.66,0,.73,0,W2,.012);s.box(1.46,.11,.55,0,.62,-.01,W1);s.box(.40,.62,.56,.52,0,0,W1)
    for z in(-.27,.27):s.box(.055,.64,.055,-.71,0,z,W3)
    for y in(.06,.25,.44):s.box(.35,.165,.02,.52,y,.285,W2,.006);s.cyl(.014,.014,.03,.52,y+.07,.305,BR,6,(pi/2,0,0))
    s.box(.86,.50,.05,-.16,.84,-.17,0x141518,.012);s.box(.80,.44,.01,-.16,.87,-.142,0x20262e,.002);s.box(.30,.07,.18,-.16,.775,-.17,0x1a1b1e);s.box(.22,.012,.30,.45,.775,.08,0xe2dcca,.002,(0,.5,0));s.cyl(.035,.035,.22,.62,.775,-.12,0x3c5a3c,8);s.cyl(.014,.014,.08,.62,.995,-.12,0x3c5a3c,6)
def chair(s):
    s.box(.50,.07,.48,0,.42,0,0x6b3a34,.03,seg=2);s.box(.50,.04,.48,0,.385,0,W1)
    for x in(-.21,.21):s.box(.045,.39,.045,x,0,.20,W3);s.box(.045,1.0,.045,x,0,-.215,W1,.01)
    s.box(.40,.36,.05,0,.56,-.205,0x6b3a34,.03,(-.06,0,0),seg=2);s.box(.46,.06,.05,0,.95,-.225,W2,.02);s.box(.40,.03,.03,0,.18,.20,W3);s.box(.03,.03,.40,-.21,.22,0,W3);s.box(.03,.03,.40,.21,.22,0,W3)
@part
def chair0(s):chair(s)
@part
def chair1(s):                                                                # 倒在地上
    chair(s);T=Matrix.Translation((0,.24,.35))@Euler((-pi/2,0,0),'XYZ').to_matrix().to_4x4()
    for k,(v,f,c,sm,g) in enumerate(s.M):s.M[k]=([T@p for p in v],f,c,sm,g)
@part
def fridge0(s):                                                               # 迷你吧：木櫃裡的小冰箱，上面有酒和杯子
    s.box(.78,.92,.60,0,0,0,W1);s.box(.84,.04,.64,0,.92,0,W2,.012);s.box(.60,.68,.03,0,.12,.30,0xcfd6d8,.02);s.box(.025,.30,.03,.24,.32,.33,ST,.008);s.box(.56,.03,.012,0,.72,.318,0x7fb4c8,.002)
    for i,(x,z,c,h) in enumerate(((-.28,-.14,0x2f4a2c,.24),(-.18,-.18,0x6a3a1c,.22),(-.08,-.12,0x9c8a52,.20))):s.cyl(.038,.038,h*.7,x,.96,z,c,8);s.cyl(.014,.016,h*.4,x,.96+h*.7,z,c,6)
    for x in(.10,.20,.30):s.cyl(.03,.024,.09,x,.96,-.06,0xb4c6cc,8)
    s.cyl(.10,.09,.14,.22,.96,-.2,ST,10)
@part
def fridge1(s):                                                               # 門開著、被翻過
    s.box(.06,.92,.60,-.36,0,0,W1);s.box(.06,.92,.60,.36,0,0,W1);s.box(.78,.92,.04,0,0,-.28,W3);s.box(.84,.04,.64,0,.92,0,W2,.012);s.box(.66,.08,.58,0,0,0,W3);s.box(.60,.02,.46,0,.42,-.02,0xb9c8cc,.004);s.box(.64,.80,.02,0,.1,-.25,0x9fb4bc,.004)
    s.box(.60,.72,.05,.48,.10,.58,0xcfd6d8,.02,(0,-1.15,0));s.cyl(.034,.034,.12,-.15,.44,0,0xa8322c,8);s.cyl(.034,.034,.12,.10,.035,.50,0x2f5a7c,8,(pi/2,0,.5));s.cyl(.036,.036,.17,-.22,.04,.62,0x2f4a2c,8,(pi/2,0,-.7))
@part
def sink0(s):
    s.box(.92,.66,.52,0,.08,0,W1);s.box(.88,.08,.48,0,0,0,W3);s.box(1.0,.05,.58,0,.74,.01,0xd8d6cf,.015)
    for g in(-1,1):s.box(.42,.54,.02,g*.22,.14,.265,W2,.008);s.cyl(.012,.012,.03,g*.04,.50,.285,ST,6,(pi/2,0,0))
    s.cyl(.17,.22,.10,0,.76,.03,0xf0eee8,14);s.cyl(.165,.10,.012,0,.852,.03,0x9aa3a6,14);s.cyl(.016,.016,.20,0,.79,-.20,ST,6);s.box(.03,.025,.16,0,.97,-.13,ST,.008)
    s.box(.80,.95,.035,0,1.10,-.27,0x4a3626,.015);s.box(.72,.87,.01,0,1.14,-.248,0x93a8b2,.002);s.box(.10,.03,.07,.34,.79,.10,0xd8c8a0,.01);s.cyl(.03,.026,.10,-.36,.79,-.08,0xbccdd2,8)
@part
def cabinet0(s):
    s.box(1.5,.86,.52,0,.06,0,W1);s.box(1.56,.04,.56,0,.92,0,W2,.012);s.box(1.46,.06,.48,0,0,0,W3)
    for x in(-.49,0,.49):s.box(.46,.72,.02,x,.13,.265,W2,.008);s.box(.02,.10,.02,x+.16,.46,.285,BR,.004)
@part
def vending(s):                                                               # 販賣機
    s.box(1.0,1.86,.78,0,.04,0,0x8c2420,.03);s.box(.94,.06,.72,0,0,0,0x17181a);s.box(.66,1.12,.02,-.12,.62,.39,0x1c242c,.006);s.box(.98,.16,.03,0,1.68,.385,0xd8cfb8,.01)
    for r in range(4):
        s.box(.62,.015,.03,-.12,.64+r*.27,.385,ST,0)
        for i in range(6):
            if hsh(r*7+i)<.82:s.cyl(.033,.033,.13,-.37+i*.10,.66+r*.27,.385,[0xb5372e,0x2f6a8c,0xc9a43a,0x3f7a44,0xd0d0c8][int(hsh(r*5+i*3)*5)],8)
    s.box(.20,.60,.03,.35,.95,.385,0x2a2c30,.008);s.box(.12,.07,.01,.35,1.40,.405,0x7fd08a,0)
    for r in range(4):
        for i in range(3):s.box(.03,.03,.012,.30+i*.05,1.08+r*.055,.405,0xb8b8b0,0)
    s.box(.60,.20,.03,-.10,.26,.385,0x101214,.01);s.box(.56,.05,.04,-.10,.42,.39,0x3a3c40,.01)
@part
def icemaker(s):                                                              # 製冰機
    s.box(.96,1.02,.74,0,.08,0,0xa9b1b6,.02);s.box(.90,.08,.68,0,0,0,0x1a1b1d);s.box(.98,.62,.60,0,1.10,-.06,0x98a1a7,.02);s.box(.74,.34,.03,0,.66,.36,0x7f8a90,.03,(-.30,0,0));s.box(.36,.03,.04,0,.68,.42,0x3c4044,.01)
    for i in range(6):s.box(.60,.018,.02,0,1.20+i*.05,.245,0x5a6268,0)
    s.box(.16,.06,.02,.32,1.60,.245,0x7fb4c8,.004);s.sheet(lambda u,v:Vector((-.42+.95*u,.006+.004*math.sin(u*9+v*8),.40+.5*v*(.6+.4*math.sin(u*pi)))),8,4,0x6f8894,.004)
@part
def luggage0(s):
    s.box(.46,.64,.26,0,.04,0,0x3a5066,.05,seg=2)
    for x in(-.12,.12):s.box(.045,.645,.265,x,.04,0,0x5c4630,.01)
    s.pipe([(-.10,.68,0),(-.10,.90,0),(.10,.90,0),(.10,.68,0)],.010,ST);s.box(.14,.025,.03,0,.69,0,0x1d1e20,.008);[s.ball(.03,.03,.02,x,.03,z,0x17181a,6,4) for x in(-.18,.18) for z in(-.1,.1)]
@part
def luggage1(s):                                                              # 攤開的行李箱
    s.box(.66,.14,.46,0,0,.12,0x6a2f28,.04,seg=2);s.box(.60,.02,.40,0,.135,.12,0x2c2420,.004);s.box(.66,.14,.46,0,.10,-.30,0x6a2f28,.04,(-1.25,0,0),seg=2)
    for i,(x,z,c) in enumerate(((-.18,.05,0x8d8566),(.05,.16,0x3c4d63),(.20,.03,0xc4bba8),(-.05,-.02,0x7c2a28))):s.box(.24,.06,.18,x,.14+.02*(i%2),z,c,.03,(0,.4*i,.1*(i%3-1)))
    s.box(.28,.04,.22,.50,0,.42,0x3c4d63,.02,(0,.6,0))
@part
def foodcart(s):                                                              # 送餐推車
    s.box(1.05,.04,.60,0,.78,0,CR,.012)
    s.sheet(lambda u,v:Vector((1.10*math.cos(u*2*pi)*.5*(1 if abs(math.cos(u*2*pi))<.7 else .95),.80-v*.42,.64*math.sin(u*2*pi)*.5*(1+.05*math.sin(u*40)*v))),28,2,0xd8d2c3,.012)
    for x in(-.46,.46):
        for z in(-.24,.24):s.cyl(.016,.016,.72,x,.08,z,ST,6);s.cyl(.045,.045,.03,x,.015,z,0x1a1b1d,8,(pi/2,0,0))
    s.box(1.0,.03,.54,0,.24,0,ST);s.pipe([(-.56,.80,-.22),(-.64,.95,-.22),(-.64,.95,.22),(-.56,.80,.22)],.013,ST)
    s.cyl(.15,.15,.015,-.22,.82,.02,0xb9bfc2,14);s.ball(.135,.11,.135,-.22,.835,.02,0xc4cacd,12,8);s.ball(.02,.02,.02,-.22,.955,.02,BR,6,4);s.cyl(.13,.13,.012,.14,.82,.10,0xe8e4da,12);s.ball(.07,.03,.06,.14,.835,.10,0x6a4a30,8,5);s.cyl(.035,.026,.11,.36,.82,-.10,0xb6c8ce,8);s.cyl(.05,.05,.16,.34,.82,.16,0xb9bfc2,10);s.box(.18,.01,.05,.12,.82,-.12,ST,.002,(0,.3,0))
    s.box(.36,.10,.30,.2,.255,0,0xd9d4c6,.03);s.box(.32,.08,.28,-.22,.255,0,0x9a3a34,.03)
# ---------------- 2026-12-17 補的家具（房間照真的客房擺） ----------------
def cushion(s,w,h,d,x,y,z,col,r=(0,0,0)):s.box(w,h,d,x,y,z,col,.05,r,seg=2)
@part
def armchair(s):
    c=0x5c6a52;s.box(.78,.20,.74,0,.12,0,lerpc(c,0,.25),.03);cushion(s,.52,.16,.58,0,.32,.06,c);cushion(s,.60,.56,.18,0,.36,-.28,c,(-.12,0,0))
    for g in(-1,1):cushion(s,.15,.46,.70,g*.33,.16,.02,lerpc(c,0,.08));[s.cyl(.02,.026,.12,g*.32,0,z,W3,6) for z in(-.3,.3)]
@part
def sofa(s):
    c=0x6b3f38;s.box(1.86,.20,.80,0,.12,0,lerpc(c,0,.25),.03)
    for g in(-1,1):cushion(s,.76,.17,.62,g*.39,.32,.08,c);cushion(s,.78,.50,.18,g*.39,.40,-.29,c,(-.12,0,0));cushion(s,.17,.46,.80,g*.86,.14,0,lerpc(c,0,.08));[s.cyl(.025,.03,.12,g*.82,0,z,W3,6) for z in(-.32,.32)]
    cushion(s,.36,.34,.12,-.55,.50,-.10,0xb9a884,(-.35,.2,.1))
@part
def sidetable(s):s.cyl(.28,.28,.03,0,.54,0,W2,14);s.cyl(.03,.03,.52,0,.03,0,W3,8);s.cyl(.18,.14,.03,0,0,0,W3,12);s.cyl(.035,.028,.10,.10,.57,.05,0xb4c6cc,8);s.box(.20,.02,.15,-.08,.57,-.04,0x8a3b35,.004,(0,.4,0))
@part
def coffeetable(s):
    s.box(1.10,.045,.60,0,.38,0,W2,.015);s.box(1.0,.03,.50,0,.14,0,W1,.01)
    for x in(-.49,.49):
        for z in(-.24,.24):s.box(.05,.38,.05,x,0,z,W3)
    s.box(.28,.015,.20,-.22,.425,.04,0xd9d2bd,.002,(0,.3,0));s.box(.26,.02,.19,.18,.425,-.06,0x2e4a5c,.004,(0,-.2,0));s.cyl(.07,.05,.06,.38,.425,.10,0xe0dcd0,10)
@part
def rug(s):
    s.box(2.5,.014,1.7,0,0,0,0x6a2f2c,.006,cut=.4,grain=.12);s.box(2.28,.004,1.48,0,.014,0,0xb09a6c,0,cut=.4,grain=.12);s.box(2.20,.004,1.40,0,.018,0,0x4c2325,0,cut=.4,grain=.12)
    for x in(-.7,0,.7):s.box(.42,.003,.42,x,.022,0,0x8a6a48,0,(0,pi/4,0),grain=.1)
@part
def floorlamp(s):s.cyl(.15,.13,.03,0,0,0,IRON,12);s.cyl(.014,.014,1.38,0,.03,0,BR,6);s.cyl(.20,.13,.26,0,1.36,0,0xe0cfa2,12)
@part
def tub(s):                                                                   # 浴缸：背面與左右都靠牆，放滿水
    c=0xe4e2da;s.box(1.70,.56,.10,0,0,.33,c,.03,seg=2);s.box(1.70,.56,.10,0,0,-.33,c,.03,seg=2);s.box(.10,.56,.76,-.80,0,0,c,.03,seg=2);s.box(.10,.56,.76,.80,0,0,c,.03,seg=2);s.box(1.52,.10,.58,0,.02,0,c,.01)
    s.box(1.50,.02,.56,0,.40,0,0x6d868c,0);s.pipe([(-.74,.56,-.1),(-.74,.70,-.1),(-.60,.70,-.1)],.016,ST);[s.cyl(.022,.022,.05,-.77,.56,z,ST,8) for z in(-.22,.04)]
    s.pipe([(-.84,2.0,.36),(.84,2.0,.36)],.012,ST);s.sheet(lambda u,v:Vector((.34+.48*u,1.99-1.62*v,.36+.04*math.sin(u*20)*(.4+.6*v))),14,6,0xc9d2cc,.008)
@part
def toilet(s):
    c=0xe9e7df;s.box(.42,.38,.17,0,.40,-.26,c,.03,seg=2);s.box(.44,.04,.19,0,.78,-.26,c,.012);s.cyl(.13,.17,.36,0,0,.02,c,12);s.ball(.19,.10,.25,0,.36,.06,c,14,8);s.ball(.185,.035,.245,0,.43,.06,lerpc(c,0,.06),14,6);s.box(.05,.02,.02,-.14,.70,-.165,ST,.004);s.cyl(.05,.05,.10,.34,.62,-.30,0xe6e0d2,10,(0,0,pi/2))
@part
def plantpot(s):
    s.cyl(.15,.20,.34,0,0,0,0x6f5240,12);s.cyl(.17,.17,.02,0,.33,0,0x241a14,12)
    for i in range(15):
        a=i*2.4;t=.5+.6*hsh(i);h=.45+.55*hsh(i+5);s.sheet(lambda u,v:Vector((math.cos(a)*(t*.34*u)-math.sin(a)*(v-.5)*.13*math.sin(pi*min(1,u*.95+.05)),.34+h*math.sin(u*1.9)*.95,math.sin(a)*(t*.34*u)+math.cos(a)*(v-.5)*.13*math.sin(pi*min(1,u*.95+.05)))),5,1,lerpc(0x5f7a3c,0x7a6a38,hsh(i+9)),.004)
@part
def bin(s):s.cyl(.14,.18,.52,0,0,0,0x3c4044,12);s.cyl(.185,.185,.03,0,.51,0,ST,12);s.ball(.12,.05,.12,.02,.53,0,0xcfc8b8,8,5);s.box(.16,.02,.12,.26,0,.12,0xcfc8b8,.004,(0,.6,0))
@part
def console(s):
    s.box(1.20,.04,.36,0,.80,0,W2,.012);s.box(1.10,.10,.30,0,.70,0,W1)
    for x in(-.53,.53):
        for z in(-.12,.12):s.box(.05,.70,.05,x,0,z,W3)
    lamp(s,-.38,.84,0);s.cyl(.06,.09,.24,.34,.84,0,0x3f5a66,10);s.box(.24,.02,.17,.02,.84,.03,0xe2dcca,.003,(0,.2,0))
    s.box(.90,.66,.03,0,1.20,-.165,0x4a3626,.015);s.box(.80,.56,.01,0,1.25,-.145,0x76806a,0)
@part
def firebox(s):                                                               # 消防栓箱
    s.box(.70,1.0,.20,0,.55,0,0x9a2a22,.02);s.box(.56,.50,.012,0,.95,.10,0x2c3438,.004);s.box(.60,.26,.012,0,.62,.10,0xb5372e,.004);s.box(.03,.12,.03,.28,.90,.12,ST,.006);s.box(.34,.05,.008,0,1.47,.10,0xe6e0d2,0)
# ---------------- 2026-12-17 搜索點說到、原本沒有畫出來的東西 ----------------
@part
def extinguisher(s):s.cyl(.085,.085,.42,0,0,0,0xa8261e,12);s.ball(.085,.05,.085,0,.42,0,0xa8261e,12,5);s.cyl(.025,.025,.06,0,.45,0,0x2a2c30,8);s.box(.16,.025,.03,.04,.51,0,0x1c1d20,.006);s.cyl(.028,.028,.02,0,.47,.035,0xd8dcd8,8,(pi/2,0,0));s.pipe([(.02,.47,0),(.11,.40,.02),(.11,.12,.03)],.014,0x1a1b1d);s.box(.10,.16,.01,0,.18,.085,0xe2dcca,0)
@part
def crowbar(s):                                                               # 卡在電梯門縫裡的鐵撬
    s.pipe([(0,.98,.04),(.10,1.02,.30),(.16,1.04,.52)],.020,0x2f4a6a,6);s.pipe([(.16,1.04,.52),(.16,1.00,.58),(.13,.95,.58)],.020,0x2f4a6a,6);s.box(.10,2.0,.02,0,.03,.03,0x08090a,0)
@part
def liftpanel(s):                                                             # 電梯面板：樓層按鈕、最底下一顆沒有字、旁邊鑰匙孔
    s.box(.30,.72,.035,0,.92,0,0x9aa2a8,.008);s.box(.22,.09,.01,0,1.50,.022,0x15181b,.002)
    for i in range(6):s.cyl(.026,.026,.016,-.04,1.40-i*.075,.022,0xd8d4c4,10,(pi/2,0,0))
    s.cyl(.026,.026,.016,-.04,.95,.022,0x6a1f1a,10,(pi/2,0,0));s.cyl(.016,.016,.016,.07,.95,.022,0x2a2c30,8,(pi/2,0,0))
@part
def dumbwaiter(s):                                                            # 送菜升降機：牆上的小門開著，裡面是黑的井道
    s.box(.86,.08,.12,0,.78,0,ST,.01);s.box(.86,.08,.12,0,1.62,0,ST,.01);[s.box(.08,.92,.12,x,.78,0,ST,.01) for x in(-.39,.39)];s.box(.70,.76,.02,0,.86,-.03,0x060708,0);s.box(.68,.30,.03,0,1.34,.02,0xa9b1b6,.008);[s.cyl(.006,.006,.50,x,.86,.0,0x55595c,5) for x in(-.12,.12)];s.box(.10,.16,.03,.52,1.10,.0,0x7c848a,.006)
@part
def noticeboard(s):                                                           # 公佈欄
    for x in(-.50,.50):s.box(.05,1.80,.05,x,0,-.03,0x4a3020,.01);s.box(.07,.05,.46,x,0,-.03,0x4a3020,.01)                 # 立地的架子
    s.box(1.10,.74,.04,0,1.02,0,0x5a3c26,.012);s.box(1.0,.64,.012,0,1.07,.022,0x8a6a44,.002)
    for i,(x,y,w,h,c,r) in enumerate(((-.28,1.22,.26,.34,0xe6e0d0,.05),(.06,1.30,.22,.28,0xd8d2b8,-.06),(.32,1.18,.20,.30,0xcfd6d2,.09),(.05,1.10,.20,.14,0xd9b8a0,.02),(-.30,1.10,.16,.09,0xe0d890,-.08))):s.box(w,h,.006,x,y,.032,c,0,(0,0,r));s.ball(.012,.012,.012,x,y+h-.02,.042,0xa8322c,5,4)
# ---------------- 門、窗 ----------------
def leafpanels(s,w,h,c,c2):
    s.box(w,h,.05,w/2,0,0,c,.008)
    for z in(-.028,.028):
        for y,hh in((.14,.62),(.90,h-1.08)):
            for x in(w*.28,w*.72):s.box(w*.34,hh,.012,x,y,z,c2,.008)
@part
def doorleaf(s):                                                              # 門板：原點在門軸，往 +x 伸出去
    leafpanels(s,1.37,2.06,0x6a4128,0x7d5233)
    for z in(-.05,.05):s.box(.16,.022,.022,1.20,.98,z,BR,.006);s.box(.05,.17,.016,1.27,.90,z*.75,BR,.004)
    s.box(.14,.10,.008,.685,1.62,.034,BR,.004);s.cyl(.012,.012,.01,.685,1.50,.034,0x111111,6,(pi/2,0,0))
@part
def doorframe(s):
    for g in(-1,1):s.box(.25,2.12,.22,g*.825,0,0,0x4c2f1d,.015);s.box(.07,2.12,.25,g*.735,0,0,0x5d3b25,.012);s.box(.27,.16,.24,g*.825,0,0,0x3a2315,.01)
    s.box(1.9,.10,.24,0,2.10,0,0x5d3b25,.015);s.box(1.9,.06,.27,0,2.19,0,0x6d472d,.015);s.box(1.38,.012,.20,0,0,0,0x7a5a38,.004)
@part
def doorwreck(s):                                                             # 破掉的門：門框上剩的碎片與地上的門板
    for i in range(5):s.box(.10+.10*hsh(i),.16+.30*hsh(i+4),.04,-.66+.05*hsh(i+2),.10+.40*i,0,0x6a4128,.004,(0,0,.3*(hsh(i+7)-.5)))
    s.box(.84,.05,1.15,.18,.01,.72,0x6a4128,.008,(.03,.5,.02));s.box(.40,.05,.70,-.42,.02,.95,0x7d5233,.008,(0,-.7,.05))
    for i in range(9):s.box(.05,.03,.16+.28*hsh(i),-.8+1.6*hsh(i+20),.005,.25+1.15*hsh(i+30),lerpc(0x6a4128,0xa98256,hsh(i+5)),.003,(0,3*hsh(i+11),0))
@part
def liftdoor(s):                                                              # 電梯門
    for g in(-1,1):s.box(.16,2.2,.26,g*.87,0,0,0x3a3d41,.01);s.box(.77,2.08,.05,g*.39,0,0,0x949ca2,.008);s.box(.02,1.9,.012,g*.22,.08,.03,0x7c848a,0);s.box(.02,1.9,.012,g*.55,.08,.03,0x7c848a,0)
    s.box(1.9,.20,.28,0,2.08,0,0x3a3d41,.01);s.box(.34,.10,.02,0,2.13,.145,0x1a1c1e,.004);s.box(.06,.05,.01,0,2.155,.158,0xb5372e,0);s.box(.012,2.06,.06,0,.01,0,0x24272a,0);s.box(1.5,.02,.22,0,0,0,0x6a7076,.004)
@part
def irondoor(s):
    s.box(1.37,2.06,.06,.685,0,0,0x5c666c,.01);s.box(1.1,.02,.07,.685,.98,0,0x3b4246,.004)
    for z in(-.06,.06):s.box(.95,.05,.04,.70,1.0,z,0xa9b0b4,.015)
    s.box(.34,.42,.07,.95,1.36,0,0x2a3036,.01);s.box(.40,.16,.008,.5,1.5,.036,0x3f8a56,.004)
@part
def window0(s):                                                               # 窗框（一格寬 1.9）：窗台以下、窗楣以上由牆補
    s.box(1.9,.07,.40,0,.80,.03,0x6d5238,.015);s.box(1.9,.08,.22,0,2.22,0,0x5d4630,.012)
    for x in(-.91,.91):s.box(.08,1.36,.18,x,.86,0,0x5d4630,.01)
    s.box(.05,1.36,.07,0,.86,0,0x6d5238,.008);s.box(1.76,.045,.06,0,1.72,0,0x6d5238,.008)
@part
def curtain(s):                                                               # 窗簾：掛在室內側（+z）的一邊
    s.sheet(lambda u,v:Vector((-.93+.40*u*(1-.35*math.sin(min(1,v*1.25)*pi)*.9),2.28-1.98*v,.20+.045*math.sin(u*17)*(.5+.5*v))),14,8,0x6d2c2a,.012)
    s.box(.40,.05,.10,-.74,1.12,.21,BR,.01)
@part
def curtainr(s):
    s.sheet(lambda u,v:Vector((.93-.40*u*(1-.35*math.sin(min(1,v*1.25)*pi)*.9),2.28-1.98*v,.20+.045*math.sin(u*17)*(.5+.5*v))),14,8,0x6d2c2a,.012)
    s.box(.40,.05,.10,.74,1.12,.21,BR,.01)
@part
def rod(s):s.pipe([(-.95,2.32,.20),(.95,2.32,.20)],.018,BR,6)
def shard(s,P,col=0xbfd4da):
    bm=bmesh.new();v=[bm.verts.new((x,y,z)) for x,y in P for z in(-.006,.006)];n=len(P)
    for i in range(n):a=i*2;b=(i+1)%n*2;bm.faces.new((v[a],v[b],v[b+1],v[a+1]))
    bm.faces.new([v[i*2] for i in range(n)][::-1]);bm.faces.new([v[i*2+1] for i in range(n)]);s.mesh(bm,col,None,False,.1)
@part
def glassbroken(s):                                                           # 打破後留在窗框上的尖玻璃
    for i in range(13):
        x=-.86+1.72*hsh(i*3+1);top=i%3==0;h=.10+.24*hsh(i+5);w=.06+.10*hsh(i+8);y=2.2 if top else .88;s_=-1 if top else 1
        shard(s,[(x-w,y),(x+w,y),(x+w*(hsh(i)-.5),y+s_*h)])
    for g in(-1,1):
        for i in range(4):y=1.0+1.1*hsh(i+g*5+20);shard(s,[(g*.87,y-.09),(g*.87,y+.09),(g*(.87-.10-.16*hsh(i+30)),y+.04)])
# ---------------- 折返樓梯（兩格寬、兩格深）：從南邊（+z）走進來 ----------------
def steps(s,x,w,z0,z1,y0,y1,n,col,fill):
    for k in range(n):
        t=(k+.5)/n;z=z0+(z1-z0)*t;d=abs(z1-z0)/n;y=y0+(y1-y0)*(k+(1 if y1>y0 else 1))/n;h=(y-fill) if fill is not None else .16
        s.box(w,max(.06,h),d+.01,x,y-max(.06,h),z,col,.006,cut=.9);s.box(w,.025,.05,x,y-.02,z+(d/2-.02)*(1 if z0>z1 else -1),0x8d8676,.004,cut=2)
def rail(s,P,col=0x2b2d30):
    s.pipe(P,.022,0x5a3a24);s.pipe([(x,y-.42,z) for x,y,z in P],.010,col)
    for a,b in zip(P,P[1:]):
        n=max(1,int(math.dist(a,b)/.42))
        for i in range(n+1):t=i/n;p=[a[k]+(b[k]-a[k])*t for k in range(3)];s.pipe([(p[0],p[1]-.88,p[2]),tuple(p)],.011,col)
@part
def stairdown(s):                                                             # 左半往下到轉角平台，右半是平台繼續往下
    CO=0x6f6a62;H=-2.3
    steps(s,-.93,1.76,1.80,-.75,0,H/2,9,CO,None);s.box(3.7,.14,1.05,0,H/2-.14,-1.32,CO,.01);steps(s,.93,1.76,-.75,1.80,H/2,H,9,lerpc(CO,0,.25),None)
    s.box(3.74,-H,.05,0,H,-1.86,0x4a4640,.0,cut=.8);s.box(.05,-H,3.7,-1.86,H,0,0x4a4640,0,cut=.8);s.box(.05,-H,3.7,1.86,H,0,0x3d3a35,0,cut=.8);s.box(3.74,.05,3.7,0,H-.05,0,0x15151a,0,cut=3);s.box(1.8,-H,.05,.93,H,1.84,0x2c2a27,0,cut=.8);s.box(1.8,-H/2,.05,-.93,H,1.84,0x1c1b1a,0,cut=.8)
    s.box(.10,.10,2.6,0,-.10,.55,CO,.01);rail(s,[(.02,.92,1.82),(.02,.92,-.80)]);rail(s,[(.02,.92,1.82),(1.82,.92,1.82)]);rail(s,[(-.06,.90,1.75),(-.06,H/2+.92,-.78)])
@part
def stairupblock(s):                                                          # 往上的樓梯（一格寬、兩格深），被家具堵住
    CO=0x77726a;steps(s,0,1.70,1.75,-1.80,0,2.35,11,CO,0);rail(s,[(-.86,.95,1.72),(-.86,3.0,-1.6)])
    s.box(1.35,.06,.75,.05,.95,.15,W2,.01,(.9,.2,.15));s.box(.55,.95,.50,-.40,.55,.45,W1,.015,(.15,.5,.25));s.box(.50,.07,.48,.45,1.05,.62,0x6b3a34,.03,(1.1,.4,.2),seg=2)
    for i in range(6):s.box(.05,.05,.9+.5*hsh(i),-.5+1.1*hsh(i+3),.6+.9*hsh(i+6),.2+.5*hsh(i+9),W3,.008,(2*hsh(i),3*hsh(i+2),2*hsh(i+4)))
    s.box(1.1,.22,1.5,.1,1.25,-.25,0xbdb4a0,.06,(.75,.1,.1),seg=2)
@part
def stairup(s):                                                               # 往上的折返梯：左半上到轉角平台，右半再往上
    CO=0x77726a;H=2.5;steps(s,-.93,1.76,1.80,-.75,0,H/2,8,CO,0);s.box(3.7,H/2,1.05,0,0,-1.32,CO,.01,cut=.9);steps(s,.93,1.76,-.75,1.20,H/2,H,7,CO,.0)
    rail(s,[(-.02,.95,1.78),(-.02,H/2+.95,-.78)])
# ---------------- 旅館 2 樓（主人 2026-12-17 看過擺法草圖後定案） ----------------
TOWEL=0xd6d0c2;PLAS=0xcfd3d2;DK=0x1b1c1f;STEEL=0xa9b1b6
def monitor(s,x,y,z):s.box(.56,.34,.035,x,y+.10,z,DK,.01);s.box(.52,.30,.008,x,y+.12,z+.02,0x222a33,0);s.box(.05,.12,.04,x,y,z-.02,DK,.006);s.box(.22,.015,.16,x,y,z,DK,.004)
def cup(s,x,y,z,col=0xe9e5da,r=(0,0,0)):s.cyl(.034,.027,.07,x,y,z,col,9,r)
def plate(s,x,y,z,r=.12):s.cyl(r,r*.7,.016,x,y,z,0xe9e5da,12)
def wheels(s,w,d,r=.045):[s.cyl(r,r,.03,x,.01,z,0x17181a,8,(pi/2,0,0)) for x in(-w,w) for z in(-d,d)]
# —— 自助洗衣間 ——
def washbase(s,c):
    s.box(.74,.98,.66,0,.03,-.02,c,.025,seg=2);s.box(.70,.04,.60,0,0,-.02,DK,0);s.box(.70,.15,.02,0,.82,.315,lerpc(c,0,.18),.006);s.box(.18,.06,.012,.20,.865,.33,0x1c2a2c,0);s.cyl(.032,.032,.03,-.18,.865,.335,ST,10,(pi/2,0,0))
def ring(s,r0,r1,y,z,col,n=16):                                                # 圓形的門框
    for i in range(n):a=(i+.5)*2*pi/n;s.box(2*pi*(r0+r1)/2/n*1.08,r1-r0,.035,math.cos(a)*(r0+r1)/2,y+math.sin(a)*(r0+r1)/2-(r1-r0)/2,z,col,0,(0,0,a+pi/2),cut=9)
@part
def washer(s):washbase(s,PLAS);ring(s,.17,.235,.46,.32,ST);s.cyl(.17,.17,.02,0,.45,.318,0x24323a,16,(pi/2,0,0));s.box(.04,.10,.03,.235,.41,.345,DK,.006)
def dryopen(s):
    washbase(s,0xc3c0b4);ring(s,.20,.25,.45,.32,ST);s.cyl(.20,.20,.02,0,.44,.312,0x060708,16,(pi/2,0,0))
    T=Matrix.Translation((-.25,.45,.33))@Matrix.Rotation(1.25,4,'Y').inverted();bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=16,radius1=.235,radius2=.235,depth=.045);bm.transform(Matrix.Translation((-.235,0,0)));s.mesh(bm,ST,T,True,.03)
@part
def dryer(s):dryopen(s)
@part
def dryerbag(s):                                                              # 最裡面那台：塞著一個背包，肩帶垂在外面
    dryopen(s);s.ball(.17,.15,.10,0,.42,.30,0x4c5a3a,12,8);s.box(.17,.12,.05,0,.34,.38,0x41502f,.02);s.pipe([(-.06,.50,.36),(-.10,.36,.42),(-.08,.18,.40),(-.02,.12,.37)],.014,0x2a2f20,5);s.box(.10,.02,.06,.05,.50,.36,0x23281b,.004)
@part
def utilsink(s):                                                              # 洗衣間的大水槽
    c=0xd4d5d0;s.box(.96,.05,.56,0,.42,0,c,.01)
    for z in(-.26,.26):s.box(.96,.40,.045,0,.46,z,c,.015)
    for x in(-.46,.46):s.box(.045,.40,.52,x,.46,0,c,.015);[s.box(.05,.44,.05,x*.93,0,z,ST,.006) for z in(-.22,.22)]
    s.box(.86,.01,.46,0,.56,0,0x7d9094,0);s.pipe([(0,.86,-.24),(0,1.14,-.24),(0,1.18,-.10),(0,1.08,-.04)],.018,ST);[s.cyl(.028,.028,.05,x,.88,-.24,ST,8) for x in(-.12,.12)];s.box(.14,.20,.09,.36,.86,-.22,0x3d6f94,.015);s.box(1.0,.40,.015,0,.95,-.285,0xb9bdb6,0)
@part
def ironboard(s):
    s.box(1.18,.035,.36,-.04,.86,0,0x8d9aa4,.015);s.ball(.18,.0175,.18,-.63,.8775,0,0x8d9aa4,12,5)
    for a,b in((-.45,.40),(.40,-.45)):s.pipe([(a,.02,-.12),(b,.86,-.04)],.013,ST);s.pipe([(a,.02,.12),(b,.86,.04)],.013,ST);s.pipe([(a,.02,-.16),(a,.02,.16)],.015,ST)
    s.box(.22,.05,.11,.36,.90,.02,0x2d4d63,.02,(0,.4,0));s.box(.16,.03,.03,.36,1.0,.02,DK,.01,(0,.4,0));s.sheet(lambda u,v:Vector((-.50+.52*u,.90-.5*max(0,v-.45)**1.3,-.10+.36*min(v,.62)+.02*math.sin(u*14))),8,6,0xbfc6cc,.008)
@part
def soapvend(s):                                                              # 洗衣粉販賣機
    s.box(.92,1.50,.46,0,.12,0,0x3a6b86,.025);s.box(.86,.12,.40,0,0,0,DK);s.box(.60,.86,.02,-.12,.60,.235,0x18232b,.004)
    for r in range(3):
        s.box(.58,.015,.02,-.12,.62+r*.27,.245,ST,0)
        for i in range(4):
            if hsh(r*9+i+2)<.6:s.box(.10,.15,.02,-.33+i*.14,.64+r*.27,.246,[0xd9822b,0x3f8ab0,0xe2dcc4,0xa8322c][(i+r)%4],.004)
    s.box(.14,.40,.02,.34,.86,.235,0x24282c,.006);s.box(.60,.16,.02,-.12,.30,.235,0x0f1113,.006);s.box(.80,.14,.01,0,1.46,.234,0xe4dfcf,0)
@part
def foldtable(s):                                                             # 摺衣桌
    s.box(2.0,.05,.90,0,.84,0,0xb9b4a6,.012);s.box(1.8,.03,.76,0,.26,0,0x9a968a)
    for x in(-.92,.92):
        for z in(-.38,.38):s.box(.05,.84,.05,x,0,z,ST,.006)
    for i in range(4):s.box(.36-.01*i,.05,.28,-.62,.89+.05*i,-.12,lerpc(TOWEL,0x8fa3ad,(i%2)*.5),.02,(0,.06*(i%3-1),0))
    s.box(.40,.05,.30,-.10,.89,.16,0x6f7f54,.02,(0,.5,0));s.sheet(lambda u,v:Vector((.28+.62*u+.03*math.sin(v*9),.895+.05*math.sin(u*7+v*5)**2,-.26+.56*v)),8,8,0xc9c3b6,.01)
    s.box(.60,.28,.42,-.5,.29,0,0x5f7c93,.03);s.ball(.22,.10,.16,-.5,.57,0,0xcac4b5,10,6)
@part
def laundrycart(s):                                                           # 洗衣推車
    wheels(s,.36,.22);s.box(.84,.03,.54,0,.10,0,ST);s.box(.80,.50,.02,0,.13,.26,0xb7b09e,.006);s.box(.80,.50,.02,0,.13,-.26,0xb7b09e,.006);[s.box(.02,.50,.52,x,.13,0,0xa9a290,.006) for x in(-.40,.40)]
    s.pipe([(-.42,.64,-.28),(.42,.64,-.28),(.42,.64,.28),(-.42,.64,.28),(-.42,.64,-.28)],.014,ST)
    for i,(x,z,c) in enumerate(((-.18,-.05,TOWEL),(.16,.06,0x8fa3ad),(.02,-.10,0xb9857a))):s.ball(.24,.13,.17,x,.56+.03*i,z,c,10,6)
# —— 商務中心 ——
@part
def pcdesk(s):
    s.box(1.40,.04,.68,0,.72,0,0x7a5a3c,.01);[s.box(.04,.72,.62,x,0,0,0x5d432c,.006) for x in(-.67,.67)];s.box(1.30,.34,.02,0,.36,-.30,0x5d432c,.004)
    monitor(s,-.05,.76,-.12);s.box(.44,.02,.15,-.05,.76,.14,0x26282b,.005);s.box(.06,.025,.10,.28,.76,.15,0x26282b,.01);s.box(.20,.42,.44,.50,.02,-.04,0x202226,.012);s.box(.16,.05,.01,.50,.36,.185,0x34373c,0);s.box(.21,.008,.29,-.50,.76,.08,0xe2dcca,0,(0,.3,0));cup(s,.46,.76,.10,0x6a3a30)
@part
def officechair(s):
    for i in range(5):a=i*2*pi/5;s.pipe([(0,.09,0),(math.cos(a)*.28,.06,math.sin(a)*.28)],.018,DK);s.ball(.03,.03,.03,math.cos(a)*.28,.03,math.sin(a)*.28,0x0f1011,6,4)
    s.cyl(.028,.028,.34,0,.08,0,ST,8);s.box(.48,.08,.46,0,.42,0,0x30343a,.03,seg=2);s.box(.44,.50,.06,0,.58,-.23,0x30343a,.03,(-.10,0,0),seg=2);[s.box(.04,.03,.26,g*.26,.64,0,DK,.01) for g in(-1,1)];[s.box(.03,.20,.03,g*.26,.46,-.02,DK,.006) for g in(-1,1)]
@part
def copier(s):                                                                # 大台印表機：出紙匣塞滿同一張尋人啟事
    s.box(.70,.78,.62,0,.04,-.02,0xbfc3c2,.015);s.box(.66,.04,.58,0,0,-.02,DK,0);[s.box(.60,.17,.02,0,.08+i*.21,.30,0xa7acac,.006) for i in range(3)];[s.box(.18,.025,.02,0,.16+i*.21,.315,0x4a4e50,.004) for i in range(3)]
    s.box(.70,.10,.62,0,1.02,-.02,0xaab0b0,.015);s.box(.16,.20,.60,-.27,.82,-.03,0xbfc3c2,.01);s.box(.70,.20,.10,0,.82,-.28,0xbfc3c2,.01);s.box(.26,.025,.16,.16,1.12,.20,0x2a2e32,.006,(.3,0,0));s.box(.12,.005,.08,.13,1.15,.20,0x3a4a50,0,(.3,0,0))
    for i in range(6):s.box(.28,.012,.38,.08+.03*(hsh(i)-.5),.825+i*.013,.06+.05*(hsh(i+3)-.5),0xe9e5d8,0,(0,.15*(hsh(i+6)-.5),0))
    s.box(.10,.004,.10,.08,.905,.04,0xb9907a,0)
def flyer(s,x,y,z,a):s.box(.21,.004,.29,x,y,z,0xe9e5d8,0,(0,a,0));s.box(.10,.003,.10,x+math.sin(a)*-.05,y+.004,z-math.cos(a)*.05,0x8f6a58,0,(0,a,0));s.box(.15,.003,.02,x+math.sin(a)*.07,y+.004,z+math.cos(a)*.07,0x5a2020,0,(0,a,0))
@part
def flyers(s):[flyer(s,-.42+.84*hsh(i*3),.003+.002*i,-.34+.68*hsh(i*5+1),6*hsh(i+2)) for i in range(9)]
@part
def filecab(s):
    s.box(.90,1.05,.44,0,.02,0,0x6f7672,.01);[(s.box(.42,.31,.02,x,.06+i*.335,.225,0x7d8581,.006),s.box(.12,.025,.02,x,.22+i*.335,.245,0x383c3a,.004)) for i in range(3) for x in(-.22,.22)]
    s.box(.30,.22,.23,-.22,1.07,0,0xb08a5c,.008);[s.box(.22,.03,.30,.20,1.07+i*.03,0,0xe4e0d4,.003,(0,.1*i,0)) for i in range(4)]
@part
def meettable(s):
    s.box(2.2,.05,1.10,0,.71,0,0x6b4a30,.02);[(s.box(.10,.66,.50,x,.05,0,0x4c3422,.01),s.box(.14,.05,.80,x,0,0,0x3c281a,.01)) for x in(-.75,.75)]
    flyer(s,-.4,.765,.1,.4);flyer(s,.1,.765,-.2,2.1);s.box(.30,.02,.22,.5,.76,.15,0x26282b,.005,(0,-.3,0));cup(s,-.7,.76,-.25,0x4a6a78);cup(s,.78,.76,-.1);s.box(.22,.015,.30,-.75,.76,.25,0x2f4a66,.003,(0,.2,0))
@part
def teaside(s):                                                               # 茶水邊桌
    s.box(1.20,.80,.36,0,.04,0,W1,.01);s.box(1.24,.04,.40,0,.84,0,W2,.012);[s.box(.36,.66,.015,x,.10,.185,W2,.006) for x in(-.39,0,.39)]
    s.box(.22,.34,.24,-.40,.88,-.02,0x26282b,.02);s.cyl(.06,.05,.13,-.40,.90,.11,0x3b2a20,10);[cup(s,-.10+i*.09,.88,-.06) for i in range(4)];s.cyl(.075,.075,.22,.40,.88,0,0x4d7688,12);s.box(.16,.08,.10,.10,.88,.08,0xb08a5c,.004)
@part
def shredder(s):s.box(.36,.40,.28,0,.02,0,0x3a3d41,.02);s.box(.38,.14,.30,0,.42,0,0x24272a,.02);s.box(.26,.01,.02,0,.555,0,0x08090a,0);s.box(.19,.12,.006,0,.55,0,0xe6e2d6,0,(.1,0,0));[s.box(.02,.008,.16,-.1+.3*hsh(i),.004,.18+.08*hsh(i+4),0xdcd8cc,0,(0,3*hsh(i+8),0)) for i in range(8)]
# —— 健身房 ——
@part
def treadmill(s):                                                             # 控制台在 -z（朝走廊玻璃）
    s.box(.80,.16,1.70,0,.04,.12,0x2b2e32,.03);s.box(.52,.012,1.56,0,.20,.14,0x111214,0);[s.box(.10,.03,1.60,g*.33,.20,.14,0x8b9196,.008) for g in(-1,1)]
    for g in(-1,1):s.box(.06,1.12,.08,g*.36,.16,-.78,0x3a3e43,.012,(-.12,0,0));s.box(.05,.05,.55,g*.36,.98,-.50,0x22252a,.02)
    s.box(.78,.34,.10,0,1.10,-.86,0x2b2e32,.03,(-.45,0,0));s.box(.40,.20,.02,0,1.18,-.80,0x1a242b,.004,(-.45,0,0));s.box(.10,.03,.03,0,1.08,-.76,0xa8322c,.006)
@part
def spinbike(s):
    for z in(-.46,.46):s.box(.50,.05,.08,0,0,z,0x24272a,.015)
    s.pipe([(0,.05,-.46),(0,.30,-.05),(0,.05,.46)],.035,0x3a3e43,8);s.cyl(.24,.24,.05,0,.12,-.30,0x8b9196,18,(0,0,pi/2));s.pipe([(0,.30,-.05),(0,.92,.28)],.028,0x3a3e43,8);s.pipe([(0,.28,-.12),(0,1.08,-.42)],.028,0x3a3e43,8);s.box(.22,.07,.28,0,.92,.30,DK,.03,seg=2);s.pipe([(-.22,1.16,-.24),(-.20,1.10,-.44),(.20,1.10,-.44),(.22,1.16,-.24)],.018,DK);s.box(.18,.11,.02,0,1.14,-.46,0x1a242b,.006,(-.4,0,0));s.pipe([(-.16,.18,-.02),(.16,.40,-.02)],.016,ST);[s.box(.10,.03,.10,g*.18,.29+g*.11,-.02,DK,.006) for g in(-1,1)]
def dumbbell(s,x,y,z,r,col=0x1d1f22):s.cyl(.016,.016,.14,x,y-.07+r,z,ST,6,(pi/2,0,0));[s.cyl(r,r,.06,x,y-.03+r,z+g*.09,col,10,(pi/2,0,0)) for g in(-1,1)]
@part
def dumbbells(s):                                                             # 啞鈴架（有血濺在上面）
    for x in(-1.12,1.12):s.box(.06,.95,.50,x,0,-.02,0x2b2e32,.01)
    for k,(y,z) in enumerate(((.16,.12),(.48,.02),(.80,-.08))):
        s.box(2.24,.035,.30,0,y,z,0x3a3e43,.006,(.18,0,0))
        for i in range(10):
            if hsh(k*13+i)<.86:dumbbell(s,-.98+i*.218,y+.04,z,.075-.014*k+.002*i)
    for i in range(7):s.ball(.03+.05*hsh(i),.03+.05*hsh(i+3),.012,-.25+.46*(hsh(i+6)-.5),.50+.36*(hsh(i+9)-.5),.17,BLOOD,7,5)
@part
def gymmirror(s):                                                             # 牆上的整面鏡子，裂了一角
    s.box(2.80,1.60,.04,0,.62,0,0x2a2d30,.006);s.box(2.70,1.50,.012,0,.67,.026,0x8ea3ad,0);[s.box(.012,1.5,.006,x,.67,.034,0x5a6a72,0) for x in(-.45,.45)]
    for i in range(9):a_=i*.7;l=.18+.34*hsh(i);s.pipe([(.95,1.75,.036),(.95+math.cos(a_)*l,1.75+math.sin(a_)*l*.8,.036)],.005,0x2c363c,4)
@part
def benchpress(s):
    s.box(.30,.08,1.25,0,.40,.10,0x7c2a28,.03,seg=2);[s.box(.06,.40,.06,0,0,z,0x2b2e32,.008) for z in(-.35,.60)];[s.box(.5,.05,.06,0,0,z,0x2b2e32,.008) for z in(-.35,.60)]
    for g in(-1,1):s.box(.07,1.15,.07,g*.50,0,-.42,0x2b2e32,.01);s.box(.07,.05,.70,g*.50,0,-.30,0x2b2e32,.01);s.box(.09,.06,.12,g*.50,1.0,-.36,ST,.008);s.cyl(.21,.21,.045,g*.62,.85,-.34,0x1d1f22,18,(0,0,pi/2));s.cyl(.15,.15,.04,g*.665,.91,-.34,0x7c2a28,16,(0,0,pi/2))
    s.cyl(.014,.014,1.36,0,.38,-.34,ST,8,(0,0,pi/2))
@part
def gymbench(s):s.box(.28,.07,.55,0,.40,.34,0x24262a,.03,seg=2);s.box(.28,.07,.70,0,.52,-.26,0x24262a,.03,(.55,0,0),seg=2);s.pipe([(0,.05,.55),(0,.38,.2),(0,.05,-.5)],.035,0x3a3e43,8);[s.box(.46,.05,.06,0,0,z,0x3a3e43,.008) for z in(-.52,.56)];dumbbell(s,.22,.0,.35,.07);dumbbell(s,-.24,.0,.15,.07)
@part
def cablemachine(s):
    for g in(-1,1):s.box(.08,2.05,.08,g*.74,0,-.30,0x2b2e32,.012);s.box(.10,.06,.80,g*.74,0,0,0x2b2e32,.012)
    s.box(1.56,.09,.09,0,2.0,-.30,0x2b2e32,.012);[s.box(.30,.055,.14,0,.10+i*.065,-.30,0x1a1c1f if i%2 else 0x26292d,.004) for i in range(14)];[s.cyl(.010,.010,1.9,g*.17,.08,-.30,ST,6) for g in(-1,1)]
    s.cyl(.06,.06,.03,0,1.93,-.18,ST,10,(0,0,pi/2));s.pipe([(0,1.96,-.14),(0,1.52,-.10)],.006,DK,4);s.pipe([(-.42,1.44,-.08),(-.20,1.52,-.10),(.20,1.52,-.10),(.42,1.44,-.08)],.016,ST);s.box(.42,.07,.34,0,.44,.16,0x7c2a28,.03,seg=2);s.box(.07,.44,.07,0,0,.16,0x2b2e32,.01);s.box(.50,.05,.07,0,.0,.16,0x2b2e32,.01);s.box(.46,.10,.10,0,.60,-.06,DK,.04)
@part
def lockers(s):                                                               # 置物櫃：一格上鎖，其他的門開著幾扇
    s.box(1.86,1.80,.04,0,.06,-.23,0x4d626c,0);s.box(1.86,.06,.50,0,0,0,DK,0);s.box(1.90,.05,.50,0,1.86,0,0x4d626c,.006);[s.box(.03,1.80,.48,-.93+i*.372,.06,0,0x4d626c,0,cut=2) for i in range(6)];s.box(1.86,.03,.48,0,.95,0,0x4d626c,0,cut=2)
    for i in range(5):
        for k in range(2):
            x=-.744+i*.372;y=.08+k*.90;o=(i,k) in((1,1),(3,0),(4,1))
            if o:s.box(.35,.86,.02,x-.17,y,.40,0x64808c,.004,(0,-1.45,0));s.ball(.12,.08,.12,x,y+.09,.0,[TOWEL,0x8a3a30,0x3c4d63][i%3],9,6)
            else:s.box(.35,.86,.02,x,y,.235,0x64808c,.004);[s.box(.20,.012,.006,x,y+.66+j*.04,.248,0x33444c,0) for j in range(3)];s.box(.02,.09,.03,x+.13,y+.38,.25,ST,.004)
    s.box(.06,.07,.03,-.744+.372*2+.13,.08+.90+.28,.26,BR,.008)
@part
def benchseat(s):s.box(1.2,.05,.36,0,.42,0,0x9a7248,.015);[(s.box(.06,.42,.30,x,0,0,0x2b2e32,.01)) for x in(-.48,.48)];s.box(.10,.09,.26,.25,.47,.0,0xb5b2a8,.03,(0,.3,0));s.box(.10,.08,.26,-.30,0,.22,0xb5b2a8,.03,(0,-.5,0))
@part
def towelrack(s):
    [s.box(.04,1.5,.36,x,0,0,0x6b4a30,.008) for x in(-.53,.53)]
    for k in range(4):
        y=.12+k*.40;s.box(1.04,.03,.36,0,y,0,0x7d5a3a,.006)
        for i in range(5):
            if hsh(k*7+i+1)<.66:[s.cyl(.065,.065,.30,-.40+i*.20,y+.03+.065-.15+j*.11,0,lerpc(TOWEL,0x7f97a3,hsh(i+k)),9,(pi/2,0,0)) for j in range(2 if hsh(i*3+k)<.5 else 1)]
@part
def watercooler(s):s.box(.32,.98,.32,0,.02,0,0xd5d8d6,.03);s.cyl(.135,.135,.30,0,1.06,0,0x8fb6c6,14);s.cyl(.06,.135,.06,0,1.0,0,0x8fb6c6,12);s.box(.22,.20,.02,0,.66,.155,0x4a5054,.006);[s.box(.03,.03,.04,x,.80,.17,c,.004) for x,c in((-.05,0x3f7ab0),(.05,0xa8322c))];s.box(.20,.02,.08,0,.64,.19,0x30343a,.004);[s.cyl(.03,.022,.07,.04+.2*hsh(i),.0,.22+.1*hsh(i+2),0xe6e8e6,7,(1.4,3*hsh(i+4),0)) for i in range(3)]
@part
def yogamat(s):s.box(.62,.012,1.55,0,0,.1,0x4b6b5c,0);s.cyl(.055,.055,.62,0,.0-.31+.055,-.70,0x4b6b5c,12,(0,0,pi/2))
def sculpt(s,G):                                                              # 捏出來的人：每一層各自轉成面、減面
    from skimage.measure import marching_cubes
    import lib
    for l in G:
        a=np.min([np.minimum(q[0]-q[2]*1.3,q[1]-q[3]*1.3) for q in l.P],0)-.03;z=np.max([np.maximum(q[0]+q[2]*1.3,q[1]+q[3]*1.3) for q in l.P],0)+.03;q=.016;ax=[np.arange(a[i],z[i]+q,q) for i in range(3)]
        g=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3);v,f,_,_=marching_cubes(l.sdf(g).reshape([len(t) for t in ax]),0,spacing=(q,)*3);v,f=lib.decimate(v+a,f[:,::-1],l.tris)
        n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
        if np.einsum('ij,ij->',v[f[:,0]]-v.mean(0),n)<0:f=f[:,::-1]
        s.M.append(([Vector(p) for p in v],f.tolist(),l.col,True,.04))
@part
def gunman(s):                                                                # 靠著啞鈴架坐著的男人：左前臂纏著毛巾和皮帶，右手握著貝瑞塔
    sys.path.insert(0,os.path.join(HERE,'maggie'));import lib
    L=lib.Layer;S=lambda m,c,t,k=.03:L(m,c,k,t);G=[]
    d=S('cloth',0x50545a,480);d.cone((0,.16,.02),(0,.60,-.16),.15,.17,'a',(1.15,1,.75)).cone((-.20,.58,-.14),(-.33,.32,-.04),.065,.055,'a').cone((.20,.58,-.14),(.33,.34,-.02),.065,.055,'a');G.append(d)
    p=S('cloth',0x2e3644,420);p.cone((0,.14,.0),(0,.15,.12),.15,.13,'a',(1.2,.8,1)).cone((-.09,.13,.08),(-.16,.11,.52),.085,.07,'a').cone((-.16,.11,.52),(-.20,.07,.92),.065,.05,'a').cone((.09,.14,.08),(.17,.34,.44),.085,.07,'a').cone((.17,.34,.44),(.20,.07,.74),.065,.05,'a');G.append(p)
    k=S('live',0xb9a08c,420,.02);k.cone((.33,.34,-.02),(.42,.12,.16),.042,.034,'a').ell((.43,.07,.21),(.04,.035,.055),'a').ell((.02,.84,-.12),(.085,.11,.10),'a').cone((0,.62,-.16),(.01,.74,-.13),.05,.05,'a').ell((-.17,.07,.26),(.04,.03,.055),'a');G.append(k)
    w=S('cloth',0xc9bda9,260,.02);w.cone((-.33,.32,-.04),(-.20,.12,.20),.062,.056,'a');G.append(w)
    h=S('hair',0x33261d,240,.03);h.ell((.02,.90,-.15),(.095,.085,.105),'a').ell((.02,.83,-.19),(.085,.10,.07),'a');G.append(h)
    b=S('dark',0x1b1a1c,180,.02);b.cone((-.20,.06,.92),(-.23,.14,1.0),.05,.045,'a').cone((.20,.06,.74),(.22,.04,.90),.05,.045,'a');G.append(b)
    sculpt(s,G)
    for t in(.15,.5,.85):p_=Vector((-.33,.32,-.04)).lerp(Vector((-.20,.12,.20)),t);s.cyl(.066,.066,.022,p_.x,p_.y-.011,p_.z,0x4a2c1a,9,(.95,0,-.5))
    s.box(.03,.12,.05,.44,.03,.22,0x1a1b1d,.006,(.2,.2,0));s.box(.03,.035,.20,.45,.12,.28,0x24262a,.006,(0,.2,0));s.ball(.05,.03,.05,.06,.93,-.10,BLOOD,8,5);s.box(.14,.30,.01,.03,.42,.0,BLOOD,0,(-.35,0,0))
# —— 早餐廳 ——
def chafer(s,x,y,z,open_=False):
    s.box(.56,.12,.36,x,y+.13,z,STEEL,.015);[s.box(.03,.14,.03,x+a,y,z+b,ST,.004) for a in(-.24,.24) for b in(-.14,.14)];s.cyl(.045,.045,.05,x-.12,y,z,0x3a5a7a,8);s.cyl(.045,.045,.05,x+.12,y,z,0x3a5a7a,8)
    s.ball(.28,.12,.18,x,y+.25,z,0xbcc4c9,14,8);s.box(.12,.025,.03,x,y+.37,z+.02,BR,.008)
@part
def buffet(s):                                                                # 自助餐檯：8 公尺長，保溫鍋、盤子、果汁機、麵包籃
    s.box(7.9,.84,.66,0,.06,0,W1,.015,cut=1.0);s.box(7.8,.06,.58,0,0,0,DK,0,cut=3);s.box(8.0,.05,.76,0,.90,0,0x8d8676,.015,cut=1.2);[s.box(.94,.62,.016,-3.42+i*.977,.16,.335,W2,.008) for i in range(8)]
    for x in(-2.9,-2.2,-1.5,-.8):chafer(s,x,.95,-.04)
    [plate(s,-3.62,.95+i*.017,-.05+.01*(i%2),.13) for i in range(11)];[plate(s,-3.62,.95+i*.015,.20,.09) for i in range(6)]
    for x in(.0,.42):s.box(.26,.10,.28,x,.95,-.05,0x30343a,.015);s.cyl(.11,.11,.32,x,1.05,-.08,[0xc98a3a,0xb8c4b0][x>.2],12);s.cyl(.115,.115,.03,x,1.37,-.08,0x30343a,12);s.box(.04,.05,.05,x,1.06,.06,ST,.006)
    [s.cyl(.032,.026,.10,.75+.075*(i%4),.95,-.14+.09*(i//4),0xbccdd2,8) for i in range(12)]
    for x,c in((1.45,0xa9793f),(2.0,0xb9894a)):
        s.ball(.22,.07,.16,x,1.0,0,0x7a5a36,12,6)
        for i in range(5):s.ball(.075,.045,.05,x-.12+.06*i,1.06+.02*(i%2),-.04+.08*hsh(i+x),lerpc(c,0x5f7048,.55*hsh(i*3)),8,5,(0,i,0))
    s.box(.34,.02,.26,2.55,.95,0,0xe4e0d6,.005);[s.ball(.05,.05,.05,2.45+.1*i,1.0,.05*(i%2),[0x8a4a2c,0x6a6a34,0xa8702c][i],8,6) for i in range(3)];s.box(.50,.34,.36,3.2,.95,-.10,STEEL,.03);s.box(.18,.02,.20,3.1,1.29,-.10,DK,0);s.cyl(.05,.05,.15,3.66,.95,.0,0xe6e2d8,10);[s.box(.012,.16,.02,3.64+.015*i,1.03,0,ST,0,(.1*i,0,.1)) for i in range(4)]
@part
def coffeebar(s):
    s.box(1.76,.84,.60,0,.06,0,W1,.015);s.box(1.70,.06,.54,0,0,0,DK,0);s.box(1.80,.05,.65,0,.90,0,0x8d8676,.015);[s.box(.54,.66,.016,x,.14,.305,W2,.008) for x in(-.57,0,.57)]
    s.box(.62,.46,.42,-.45,.95,-.06,0x2a2d31,.025);s.box(.50,.14,.02,-.45,1.22,.155,0x8b9196,.006);s.box(.56,.03,.16,-.45,.96,.20,ST,.006);[s.cyl(.02,.02,.08,x,1.12,.18,ST,8) for x in(-.58,-.32)];cup(s,-.58,.99,.20)
    [cup(s,.05+.08*(i%4),.95+.07*(i//8),-.16+.08*(i//4%2)) for i in range(14)];s.cyl(.09,.10,.30,.52,.95,-.06,STEEL,12);s.cyl(.09,.10,.30,.74,.95,-.06,STEEL,12);s.box(.20,.10,.14,.35,.95,.16,0xb9b09a,.006)
@part
def traycart(s):                                                              # 餐盤回收車
    wheels(s,.40,.22);[s.box(.03,1.40,.03,x,.08,z,ST,.004) for x in(-.46,.46) for z in(-.27,.27)]
    for k in range(5):
        y=.16+k*.27;s.box(.94,.02,.56,0,y,0,0x8b9196,.004)
        if hsh(k+3)<.8:s.box(.42,.02,.32,-.20,y+.02,0,0x7a4a38,.008);plate(s,-.26,y+.04,0,.10);cup(s,-.08,y+.04,.06)
        if hsh(k+8)<.7:[plate(s,.26,y+.02+i*.015,0,.12) for i in range(3)]
    s.pipe([(-.46,1.48,-.27),(-.52,1.52,-.27),(-.52,1.52,.27),(-.46,1.48,.27)],.014,ST)
@part
def hoststand(s):s.box(.62,1.02,.42,0,.04,0,W1,.015);s.box(.56,.04,.36,0,0,0,DK,0);s.box(.70,.04,.50,0,1.08,0,W2,.012,(.16,0,0));s.box(.46,.76,.016,0,.16,.215,W2,.008);s.box(.32,.02,.24,-.06,1.14,.02,0xe4e0d4,.003,(.16,.1,0));[s.box(.16,.30,.015,.20,1.06+.0*i,-.10+.03*i,0x6d2c2a,.003,(-.1,0,0)) for i in range(3)]
def dtable(s):
    s.box(.90,.035,.90,0,.71,0,W2,.015);s.sheet(lambda u,v:Vector(((u-.5)*.98,.752-.13*max(0,max(abs(u-.5),abs(v-.5))*2-.90)*10*(.9+.1*math.sin(u*31+v*27)),(v-.5)*.98)),12,12,0xd5cdbd,.006);s.cyl(.045,.045,.68,0,.03,0,IRON,10);s.box(.56,.03,.08,0,0,0,IRON,.008);s.box(.08,.03,.56,0,0,0,IRON,.008)
def setting(s,g):plate(s,g*.28,.758,0,.115);s.box(.15,.005,.015,g*.28,.760,.16,ST,0);s.box(.15,.005,.015,g*.28,.760,-.16,ST,0);s.box(.10,.03,.10,g*.28,.775,0,0x8a3a34,.01,(0,.7,0))
@part
def dinetable(s):dtable(s);setting(s,-1);setting(s,1);cup(s,-.12,.758,.22);cup(s,.12,.758,-.22);s.cyl(.028,.035,.12,0,.758,0,0x8fa3a0,8);s.box(.07,.05,.05,.10,.758,.05,0xd8d2c0,.006)
@part
def dineused(s):                                                              # 靠窗那一桌：兩個咖啡杯，一個翻倒了
    dtable(s);cup(s,-.18,.758,.08);s.cyl(.075,.06,.01,-.18,.756,.08,0xe9e5da,10);cup(s,.16,.775,-.06,0xe9e5da,(0,.6,1.5));s.sheet(lambda u,v:Vector((.16+.34*(u-.5)*(.7+.3*math.sin(v*5)),.762,-.04+.26*(v-.5)*(.7+.3*math.cos(u*6)))),8,8,0x4a2d1a,.003);plate(s,-.28,.758,-.22,.10);s.box(.16,.02,.12,.24,.758,.24,0xe4dfd0,.008,(0,.5,0))
@part
def highchair(s):
    for x in(-.20,.20):
        for z in(-.20,.20):s.pipe([(x,0,z),(x*.8,.95 if z<0 else .62,z*.8)],.018,0x9a7248)
    s.box(.34,.03,.32,0,.52,0,0x9a7248,.01);s.box(.34,.03,.03,0,.92,-.16,0x9a7248,.008);s.box(.40,.025,.20,0,.72,.18,0xb08a5c,.01);[s.pipe([(x,.54,-.165),(x,.93,-.165)],.010,0x9a7248,5) for x in(-.08,.08)]
@part
def curtainshut(s):                                                           # 整片拉上的窗簾（206 靠露台那一扇）
    s.sheet(lambda u,v:Vector((-.95+1.90*u,2.28-1.98*v,.20+.045*math.sin(u*38)*(.5+.5*v))),34,6,0x6d2c2a,.012)
# —— 露台 ——
def ptable(s):s.cyl(.45,.45,.03,0,.70,0,0x7f8a86,18);s.cyl(.03,.03,.70,0,.02,0,IRON,8);s.cyl(.24,.20,.03,0,0,0,IRON,12)
@part
def umbrella(s):                                                              # 傘桌：傘收起來
    ptable(s);s.cyl(.022,.022,2.35,0,.0,0,0xb9b4a6,8);s.cyl(.055,.13,1.15,0,1.12,0,0x7a3a30,10);s.cyl(.02,.06,.12,0,2.27,0,0x7a3a30,8);s.cyl(.13,.13,.03,0,1.40,0,0x4a2420,10)
@part
def ashtable(s):                                                              # 打火機那桌：菸灰缸、空菸盒
    ptable(s);s.cyl(.10,.08,.035,.05,.73,.05,0x59686c,12);[s.cyl(.008,.008,.06,.05+.12*(hsh(i)-.5),.755+.01*hsh(i+9),.05+.12*(hsh(i+4)-.5),[0xd8c8a0,0xe6e2d8][i%2],5,(1.3,6*hsh(i+6),0)) for i in range(12)];s.box(.06,.025,.09,-.16,.73,-.04,0xb5453a,.003,(0,.5,0));s.box(.025,.014,.07,-.19,.73,.10,0xd9a23a,.004,(0,-.4,0))
@part
def patiochair(s):
    s.box(.46,.03,.44,0,.42,0,0x9aa39c,.01)
    for x in(-.21,.21):s.pipe([(x,0,.20),(x,.43,.20)],.013,IRON);s.pipe([(x,0,-.20),(x,.43,-.20),(x,.86,-.27)],.013,IRON);s.pipe([(x,.62,-.23),(x,.62,.20),(x,.43,.20)],.013,IRON)
    [s.box(.42,.05,.015,0,.56+i*.10,-.235-.018*i,0x9aa39c,.004,(-.14,0,0)) for i in range(3)]
@part
def woodtable(s):                                                             # 拆掉的木椅：椅腳和木條整齊堆在桌上
    s.box(1.40,.05,.74,0,.70,0,0x7a6a54,.012,cut=.5);[s.box(.06,.70,.06,x,0,z,0x5f523f,.008) for x in(-.62,.62) for z in(-.30,.30)]
    for r in range(3):
        for i in range(6-r):s.box(.78-.1*hsh(i+r),.05,.06,-.12+.03*hsh(i*2+r),.75+r*.053,-.22+.085*i+.04*r,lerpc(0x8a6238,0x5f3f24,hsh(i*3+r)),.008,(0,.05*(hsh(i+7)-.5),0))
    s.box(.40,.04,.40,.02,.02,.06,0x8a6238,.01,(0,.3,0));s.box(.05,.28,.03,.52,.75,-.1,0x8a6238,.006,(1.5,.3,0));s.box(.16,.03,.10,.50,.75,.18,0x6a5a48,.004)
@part
def lounger(s):s.box(.62,.06,1.20,0,.30,.30,0x9aa39c,.015,cut=.3);s.box(.62,.06,.74,0,.44,-.58,0x9aa39c,.015,(.62,0,0),cut=.3);[s.pipe([(x,0,z),(x,.31,z)],.018,IRON) for x in(-.27,.27) for z in(.80,-.15)];[s.pipe([(x,.31,-.30),(x,.0,-.62)],.018,IRON) for x in(-.27,.27)];s.box(.50,.02,.52,0,.365,.45,0xb9b2a0,.01,(0,.12,0))
@part
def planter(s):
    s.box(1.60,.42,.44,0,0,0,0x75706a,.02);s.box(1.50,.02,.34,0,.41,0,0x2a2019,0)
    for i in range(22):a=i*2.4;h=.25+.35*hsh(i);x=-.70+1.4*hsh(i+3);z=-.10+.2*hsh(i+8);s.sheet(lambda u,v:Vector((x+math.cos(a)*.22*u-math.sin(a)*(v-.5)*.07,.42+h*math.sin(u*2.0),z+math.sin(a)*.16*u+math.cos(a)*(v-.5)*.07)),4,1,lerpc(0x5a6b38,0x7d6538,hsh(i+11)),.004)
@part
def acunit(s):s.box(1.05,.78,.40,0,.10,0,0xb9bdb8,.02);[s.box(.10,.10,.44,x,0,0,0x3a3d40,.006) for x in(-.4,.4)];ring(s,.25,.28,.48,.205,0x7c8280);s.cyl(.25,.25,.012,0,.474,.20,0x23272a,16,(pi/2,0,0));[s.box(.50,.012,.012,0,.30+i*.075,.215,0x8b918e,0) for i in range(6)];s.pipe([(.53,.30,-.05),(.60,.30,-.08),(.60,.02,-.18)],.018,0x2a2c2e)
@part
def railing(s):                                                               # 露台欄杆：一格 1.9 公尺
    s.box(1.94,.12,.22,0,0,0,0x7d786f,.01);s.box(1.94,.05,.10,0,1.02,0,0x3a3d41,.01,cut=2);s.box(1.94,.03,.04,0,.18,0,0x3a3d41,0,cut=2);s.box(.07,.95,.07,-.95,.10,0,0x3a3d41,.008,cut=2);[s.box(.02,.84,.02,-.78+i*.195,.19,0,0x3a3d41,0,cut=2) for i in range(9)]
@part
def awning(s):                                                                # 遮雨棚：布面破了一塊，兩支斜撐
    s.sheet(lambda u,v:Vector((-3.6+7.2*u,2.62-.30*v-.04*math.sin(u*pi*6)**2*v,-.52+1.05*v)),24,5,0x5d6f5c,.02);s.pipe([(-3.6,2.32,.54),(3.6,2.32,.54)],.03,IRON);[s.pipe([(x,1.85,-.53),(x,2.32,.54)],.022,IRON) for x in(-3.5,3.5)];s.sheet(lambda u,v:Vector((-3.6+7.2*u,2.32-.18*v*(.75+.25*math.cos(u*70)),.55)),48,1,0x4d5d4c,.01)
@part
def scorch(s):                                                                # 燻黑的地磚和燒剩的灰
    s.sheet(lambda u,v:Vector((math.cos(u*2*pi)*.62*v*(.85+.15*math.sin(u*31)),.004,math.sin(u*2*pi)*.55*v*(.85+.15*math.cos(u*23)))),24,3,0x17140f,.003);[s.box(.05,.04,.16+.2*hsh(i),.5*(hsh(i+2)-.5),.004,.45*(hsh(i+5)-.5),0x0e0c0a,.006,(0,6*hsh(i+8),0)) for i in range(7)];s.ball(.16,.03,.14,.03,.01,0,0x57524c,10,5)
# —— 203、204 的東西 ——
@part
def tvdown(s):s.box(.92,.06,.54,0,.02,0,0x141518,.012,(.05,0,.04));s.box(.30,.08,.14,.05,.07,.0,0x1d1f22,.02);s.pipe([(.3,.05,-.2),(.45,.01,-.36),(.30,.01,-.5),(.5,.01,-.6)],.008,DK,5);shard(s,[(.1,.0),(.2,.0),(.16,.05)])
@part
def binochair(s):                                                             # 窗前的椅子，上面放著望遠鏡
    chair(s);[s.cyl(.032,.026,.15,x,.49+.035-.075,.02,DK,10,(pi/2,0,0)) for x in(-.04,.04)];s.box(.05,.03,.06,0,.51,.0,DK,.006);s.pipe([(-.06,.50,-.05),(-.15,.49,.05),(-.06,.49,.16)],.005,0x3a2a1c,4)
@part
def sillwater(s):                                                             # 窗台上排好的兩瓶水（一瓶喝掉一半）與罐頭
    for x,h in((-.12,.15),(.06,.07)):s.cyl(.036,.036,.17,x,.87,.10,0xa9c6d0,9);s.cyl(.034,.034,h,x,.875,.10,0x6f9fb2,9);s.cyl(.014,.018,.04,x,1.04,.10,0x3f7ab0,7)
    [s.cyl(.034,.034,.10,.24+.09*i,.87,.10,c,9) for i,c in enumerate((0xa8322c,0x4d6f4a))];s.box(.12,.09,.05,.50,.87,.10,0xc9a43a,.006,(0,.2,0))
@part
def wardrobe2(s):                                                             # 204：保險箱開著，裡面是空的槍盒
    s.box(.05,2.05,.58,-.75,.05,0,W1);s.box(.05,2.05,.58,.75,.05,0,W1);s.box(1.55,2.05,.03,0,.05,-.275,W3);s.box(1.63,.07,.64,0,2.10,0,W2,.02);s.box(1.55,.10,.58,0,0,0,W3);s.box(1.5,.03,.5,0,.80,0,W2);s.pipe([(-.73,1.86,0),(.73,1.86,0)],.014,ST)
    for x,c in((-.5,0x3d4a3a),(-.30,0x6a5a42)):s.box(.07,.85,.42,x,.99,.02,c,.03)
    for a in((.50,.30,.03,.25,.83,-.22),(.50,.02,.40,.25,.83,0),(.50,.02,.40,.25,1.13,0),(.02,.30,.40,.01,.83,0),(.02,.30,.40,.49,.83,0)):s.box(*a,0x3a3f44,.004)
    s.box(.46,.28,.025,.62,.84,.40,0x4a5056,.006,(0,-1.2,0));s.box(.36,.06,.24,.25,.85,.04,0x1f2124,.01);s.box(.32,.01,.20,.25,.905,.04,0x4a4d52,0);s.box(.17,.012,.035,.23,.91,.01,0x101113,0);s.box(.045,.012,.10,.30,.91,.06,0x101113,0);s.box(.36,.24,.03,.25,.90,-.10,0x1f2124,.008,(-.25,0,0))
    s.box(.72,1.86,.03,-.94,.14,.59,W2,.01,(0,1.0,0));s.box(.72,1.86,.03,.94,.14,.59,W2,.01,(0,-1.0,0))
@part
def fridge2(s):                                                               # 204：迷你吧的門被扯掉，丟在地上
    s.box(.06,.92,.60,-.36,0,0,W1);s.box(.06,.92,.60,.36,0,0,W1);s.box(.78,.92,.04,0,0,-.28,W3);s.box(.84,.04,.64,0,.92,0,W2,.012);s.box(.66,.08,.58,0,0,0,W3);s.box(.60,.02,.46,0,.42,-.02,0xb9c8cc,.004);s.box(.64,.80,.02,0,.10,-.24,0xb9c8cc,.004)
    s.box(.60,.05,.72,.10,.01,.86,0xcfd6d8,.02,(0,.35,.03));s.cyl(.034,.034,.12,-.30,-.026,.62,0xa8322c,9,(pi/2,0,.6))
@part
def bedstuff(s):                                                              # 204 床上：撕開的襯衫、有牙印的皮帶
    s.sheet(lambda u,v:Vector((-.30+.55*u,.01+.03*abs(math.sin(u*9+v*6)),-.22+.45*v*(.7+.3*math.sin(u*7)))),9,7,0x9aa8b4,.008);s.ball(.12,.012,.10,-.05,.04,.0,BLOOD,9,5);s.pipe([(.35,.02,-.25),(.45,.02,-.05),(.36,.02,.12),(.50,.02,.25),(.62,.02,.18)],.017,0x4a2c1a,5);s.box(.05,.015,.06,.64,.015,.17,BR,.004)
# —— 長滿菌絲、往下的樓梯（一格寬、兩格深）——
@part
def stairmyc(s):
    CO=0x5f5850;H=-2.3;R1=0xb8141a;R2=0xe02a2c;R3=0x7c0d13
    steps(s,0,1.70,1.80,-1.75,0,H,12,CO,None);[s.box(.05,-H,3.7,x,H,0,0x3f2a27,0,cut=.8) for x in(-.88,.88)];s.box(1.8,-H,.05,0,H,-1.86,0x351c1b,0,cut=.8);s.box(1.8,.05,3.7,0,H-.05,0,0x12090a,0,cut=3)
    rail(s,[(-.86,.92,1.82),(-.86,.92,-1.8)]);f=lambda z:min(0,H*(1.80-z)/3.55)
    for i in range(26):                                                       # 沿著台階往上爬的粗血管
        x=-.75+1.5*hsh(i*3);z0=-1.6+2.2*hsh(i+5);P=[];n=6
        for k in range(n+1):z=min(1.9,z0+k*(.28+.12*hsh(i)));P.append((max(-.82,min(.82,x+.16*math.sin(k*1.3+i))),f(z)+.05+.04*hsh(i*k+1),z))
        s.pipe(P,.018+.030*hsh(i+9),[R1,R2,R3][i%3],6)
    for i in range(16):                                                       # 從扶手垂下來
        z=-1.5+3.2*hsh(i+40);l=.5+.9*hsh(i+41);s.pipe([(-.86,.94,z),(-.80+.1*hsh(i),.94-l*.5,z+.06),(-.72+.2*hsh(i+2),max(f(z)+.04,.94-l),z+.02)],.010+.016*hsh(i+42),[R2,R1][i%2],5)
    for i in range(15):z=-1.4+3.0*hsh(i+60);s.ball(.08+.14*hsh(i+61),.05+.08*hsh(i+62),.09+.14*hsh(i+63),-.70+1.4*hsh(i+64),f(z)+.04,z,[R3,R1,R2][i%3],9,6)
    for i in range(22):                                                       # 纏在扶手上、往外垂到地板
        z=-1.7+3.4*hsh(i+100);s.pipe([(-.86,.50+.4*hsh(i+101),z),(-.93,.94,z+.10),(-.98,.45,z+.16),(-1.02-.10*hsh(i+102),.03,z+.20)],.016+.026*hsh(i+103),[R2,R1,R2,R3][i%4],6)
    for i in range(10):z=-1.6+3.3*hsh(i+120);s.ball(.07+.05*hsh(i),.06+.05*hsh(i+1),.10+.10*hsh(i+2),-.90,.92,z,[R1,R2][i%2],9,6)
    s.pipe([(-.90,.95,-1.8),(-.84,.99,-.9),(-.92,.93,0),(-.85,.98,.9),(-.90,.95,1.8)],.045,R1,8);s.pipe([(.84,.9,-1.8),(.82,1.5,-1.0),(.84,1.1,-.2),(.82,1.7,.5),(.84,.8,1.3),(.82,.1,1.85)],.040,R1,7);s.pipe([(.84,2.2,-1.5),(.82,1.6,-.7),(.84,1.9,.2),(.82,1.2,1.0)],.030,R2,6)
    for i in range(16):                                                       # 樓梯口的地板
        a=-.85+1.7*hsh(i+130);l=.35+.65*hsh(i+131);b=a+.5*(hsh(i+132)-.5);s.pipe([(a,-.02,1.70),(a*.95+.05,.03,1.95),((a+b)/2,.025,1.95+l*.5),(b,.012,1.95+l)],.016+.024*hsh(i+133),[R2,R1,R3][i%3],6)
    for i in range(7):s.ball(.10+.10*hsh(i+140),.035,.10+.12*hsh(i+141),-.7+1.4*hsh(i+142),.01,1.95+.4*hsh(i+143),[R1,R3][i%2],9,6)
    for i in range(9):a=-.5+1.0*hsh(i+80);s.pipe([(a,.02,1.75),(a*1.2,.02,1.95+.1*hsh(i+81)),(a*1.2+.2*(hsh(i+82)-.5),.015,2.05+.30*hsh(i+83))],.012+.01*hsh(i+84),R2,5)
# —— 被家具頂住的木門（201、206）：外面是 +z、裡面是 -z，原點在門框正中間 ——
def jamleaf(s,hit):
    c,c2=0x6a4128,0x7d5233
    for i,(x,w,z,r) in enumerate(((-.50,.36,.00,0),(-.15,.33,.045,.03),(.18,.32,.060,-.03),(.49,.27,.085,-.07))):   # 門板裂成幾條、往外鼓
        s.box(w,2.04,.05,x,0,z,lerpc(c,0x3a2012,.12*(i%2)),.006,(0,0,0) if i==0 else (0,r,.004*i));[s.box(w*.72,h,.012,x,y,z+.030,c2,.006,(0,r,0)) for y,h in((.14,.62),(.90,.98))]
    s.box(.16,.022,.022,.44,.98,.15,BR,.006);s.box(.05,.17,.016,.52,.90,.135,BR,.004);s.box(.14,.10,.008,-.15,1.62,.085,BR,.004)
    s.box(.12,2.02,.50,.62,.02,-.22,W1,.01);s.box(.05,.05,.46,.655,.42,.12,W3,.008,(.12,.1,0));s.box(.05,.05,.40,.655,1.36,.10,W3,.008,(-.15,.05,0));s.box(.62,.30,.04,.05,1.44,-.06,W3,.006)
    s.box(.09,.012,.30,.66,1.02,.10,0xb9a884,0,(0,.2,.5))                      # 門縫裡夾著的床單
    for i in range(5):s.box(.018,.16+.2*hsh(i),.01,.02+.02*hsh(i+2),.5+.28*i,.10,0x120a06,0,(0,0,.4*(hsh(i+5)-.5)))
    for x,y,w,h,r in((-.325,.30,.055,1.35,.02),(.02,.62,.06,1.20,-.03),(.345,.10,.06,1.50,.03)):s.box(w,h,.03,x,y,.085,0x060403,0,(0,0,r));s.box(w*.45,h*.8,.02,x,y+.1,.098,0x9a7248,0,(0,0,r))   # 門縫後面的木頭
    s.box(.30,.42,.04,.02,1.18,.10,0x060403,0,(0,0,.12));s.box(.24,.34,.02,.03,1.22,.118,0x8a6238,0,(0,0,.12));s.box(.30,.03,.03,.03,1.38,.125,W3,0)            # 破洞：看得到衣櫃的背板
    s.pipe([(.12,1.28,-.05),(.17,1.14,.42)],.026,0x9a7248,6);s.pipe([(.36,.52,-.05),(.40,.40,.34)],.024,0x9a7248,6);s.box(.34,.02,.26,.60,.005,.26,0xb9a884,.006,(0,.5,0))   # 椅腳從洞裡戳出來、門縫塞著布
    if hit:
        for x,y,w,h in((-.02,1.05,.20,.34),(.30,.62,.16,.26)):s.box(w,h,.035,x,y,.085,0x0c0806,0,(0,0,.2));s.box(w*.62,h*.7,.02,x,y+.03,.098,W3,0,(0,0,.2))
        for i in range(14):s.box(.03,.02+.10*hsh(i),.015,-.12+.5*hsh(i+3),.60+.75*hsh(i+6),.12+.05*hsh(i+9),lerpc(0xa98256,0xc9a070,hsh(i)),.0,(1.2*(hsh(i+1)-.5),0,2*(hsh(i+2)-.5)))
        for i in range(10):s.box(.04,.02,.10+.20*hsh(i+20),-.5+1.1*hsh(i+21),.003,.28+.5*hsh(i+22),lerpc(0x6a4128,0xa98256,hsh(i+23)),.0,(0,3*hsh(i+24),0))
@part
def doorjam0(s):jamleaf(s,False)
@part
def doorjam1(s):jamleaf(s,True)                                               # 打過以後：多了破洞，看得到後面頂著的家具
@part
def keypad(s):s.box(.12,.22,.03,0,1.02,0,0x1d1f22,.008);s.box(.09,.03,.006,0,1.18,.017,0x2c3a34,0);[s.box(.02,.02,.008,-.03+.03*(i%3),1.05+.03*(i//3),.017,0xb9bdb8,0) for i in range(12)]
@part
def hydrantbox(s):s.box(.42,.78,.18,0,.62,0,0x9a2a22,.012);s.box(.35,.70,.02,0,.66,.085,0x120f0f,0);s.box(.40,.74,.02,.34,.64,.24,0xb03a30,.006,(0,-1.1,0));s.box(.28,.05,.008,0,1.34,.092,0xe6e0d2,0)
# ---------------- 倒臥的房務員 ----------------
@part
def maid(s):
    sys.path.insert(0,os.path.join(HERE,'maggie'));import lib
    L=lib.Layer;S=lambda m,c,t,k=.03:L(m,c,k,t);G=[]
    d=S('cloth',0x39414e,520);d.cone((0,.12,.30),(0,.13,-.12),.15,.13,'a',(1.15,.8,1)).cone((0,.13,-.14),(0,.13,-.40),.13,.14,'a',(1.15,.75,1)).cone((0,.10,.34),(.05,.07,.78),.17,.21,'a',(1.1,.55,1)).cone((-.16,.12,-.36),(-.40,.07,-.20),.06,.05,'a').cone((.16,.12,-.36),(.38,.07,-.58),.06,.05,'a');G.append(d)
    w=S('cloth',0xd2ccbe,220);w.cone((0,.20,.22),(.03,.15,.66),.11,.14,'a',(1,.35,1)).cone((0,.215,-.02),(0,.215,-.30),.075,.065,'a',(1,.35,1));G.append(w)
    k=S('live',0xc9a78e,420,.02);k.cone((-.40,.07,-.20),(-.56,.04,.02),.040,.032,'a').cone((.38,.07,-.58),(.52,.04,-.80),.040,.032,'a').ell((.0,.12,-.62),(.085,.095,.105),'a').cone((0,.11,-.50),(0,.12,-.58),.045,.045,'a').cone((-.05,.07,.74),(-.10,.05,1.06),.060,.048,'a').cone((.12,.07,.74),(.26,.05,1.02),.060,.048,'a').ell((-.58,.035,.06),(.035,.025,.05),'a').ell((.54,.035,-.85),(.035,.025,.05),'a');G.append(k)
    h=S('hair',0x2a1f1b,260,.03);h.ell((.0,.125,-.665),(.10,.10,.10),'a').cone((.05,.05,-.72),(.22,.03,-.80),.07,.04,'a',(1,.5,1));G.append(h)
    b=S('dark',0x1b1a1c,160,.02);b.cone((-.10,.05,1.06),(-.13,.05,1.22),.048,.042,'a').cone((.26,.05,1.02),(.34,.05,1.16),.048,.042,'a');G.append(b)
    sculpt(s,G)
    s.box(.10,.012,.07,.02,.235,.34,BLOOD,0)
# ---------------- 旅館 1 樓（主人 2026-12-25 看過擺法草圖後定案） ----------------
MARB=0xb3ab9c;LEA=0x66432f;GREEN=0x33493e;VEL=0x7d2229;SUIT=(0x3a5066,0x6a2f28,0x2c2e33,0x5c5a3c,0x7d5c3a,0x46364a,0x37504a)
def ring_y(s,r0,r1,y,col,n=28,h=.05):                                               # 平躺的圓環
    bm=bmesh.new();V=[[bm.verts.new((math.cos(i*2*pi/n)*r,y+dy,math.sin(i*2*pi/n)*r)) for i in range(n)] for r,dy in((r1,0),(r1,h),(r0,h),(r0,0))]
    for a in range(4):
        for i in range(n):bm.faces.new((V[a][i],V[a][(i+1)%n],V[(a+1)%4][(i+1)%n],V[(a+1)%4][i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);s.mesh(bm,col,None,False,.03)
def ringflat(s,x,y,z,r,t,col,n=14):s.pipe([(x+math.cos(i*2*pi/n)*r,y,z+math.sin(i*2*pi/n)*r) for i in range(n+1)],t*.5,col,4)
def tri(s,P,col):                                                             # 一片薄薄的碎玻璃（兩面都看得到）
    bm=bmesh.new();f=bm.faces.new([bm.verts.new(p) for p in P]);n=(Vector(P[1])-Vector(P[0])).cross(Vector(P[2])-Vector(P[0])).normalized()*.008;e=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=n,verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);s.mesh(bm,col,None,False,0)
def move(s,k,p=(0,0,0),r=(0,0,0),sc=(1,1,1)):                                 # 第 k 塊以後的整組：放大、轉、搬
    T=s.T(p,r)@Matrix.Diagonal((*sc,1));s.M[k:]=[([T@q for q in v],f,c,sm,g) for v,f,c,sm,g in s.M[k:]]
def slab(s,P,y,h,col,grain=.05):                                              # 任意形狀的板子：P 是俯視的外框 (x, z)
    bm=bmesh.new();f=bm.faces.new([bm.verts.new((x,y,z)) for x,z in P]);e=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=(0,h,0),verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]);return s.mesh(bm,col,None,False,grain)
def case_(s,x,y,z,w,h,d,col,r=(0,0,0),tag=True):                              # 行李箱：底面在 y，w 寬 h 高 d 厚
    k=len(s.M);s.box(w,h,d,0,0,0,col,.035);[s.box(.035,h+.008,d+.008,g*w*.30,-.004,0,lerpc(col,0,.45),0,cut=2) for g in(-1,1)];s.pipe([(-.07,h,0),(-.07,h+.05,0),(.07,h+.05,0),(.07,h,0)],.009,DK,4)
    if tag:s.box(.05,.09,.012,.10,h-.07,d/2+.008,0xe6dcb8,0,(0,0,.15))
    move(s,k,(x,y,z),r)
def bottle(s,x,y,z,col,h=.20,r=(0,0,0)):
    k=len(s.M);s.cyl(.036,.036,h,0,0,0,col,7);s.cyl(.034,.012,.05,0,h,0,col,7);s.cyl(.013,.013,.06,0,h+.05,0,lerpc(col,0,.4),6);s.box(.052,.07,.052,0,h*.35,0,0xd8cba6,0,cut=2);move(s,k,(x,y,z),r)
def glass_(s,x,y,z,r=(0,0,0)):s.cyl(.026,.032,.10,x,y,z,0xb4c6cc,8,r)
def reception(s,w):                                                           # 櫃檯：+z 朝客人，-z 是矮一截的工作檯
    s.box(w-.12,.08,.62,0,0,0,DK,0,cut=2);s.box(w,.99,.34,0,.08,.15,W1,.012,cut=.8);s.box(w-.04,.70,.40,0,.08,-.19,W3,.01,cut=.9);s.box(w,.04,.44,0,.78,-.18,W2,.01,cut=.8);s.box(w+.04,.055,.42,0,1.08,.18,MARB,.014,cut=.7)
    n=round(w/.9);p=w/n
    for i in range(n):x=-w/2+p*(i+.5);s.box(p-.12,.72,.02,x,.24,.325,W2,.008);s.box(p-.30,.50,.012,x,.35,.338,W1,.004)
    s.box(w,.03,.014,0,.155,.326,BR,0,cut=.9);s.box(w,.025,.014,0,1.02,.326,BR,0,cut=.9)
def leaflet(s,x,y,z,col,r=(0,0,0)):s.box(.10,.21,.008,x,y,z,col,0,r,cut=2);
def scrap(s,x,y,z,a,w=.21,d=.29,col=0xe4dfd0):s.box(w,.005,d,x,y,z,col,0,(0,a,0),cut=2)
@part
def frontdesk(s):                                                             # 長的那座：電腦都沒亮
    reception(s,7.2)
    for x in(-2.7,-1.1,.9,2.5):monitor(s,x,.82,-.20)
    s.cyl(.07,.075,.02,-1.9,1.135,.20,BR,12);s.ball(.055,.045,.055,-1.9,1.155,.20,BR,10,6);s.cyl(.008,.008,.02,-1.9,1.195,.20,ST,6)
    s.box(.20,.07,.22,1.75,.82,-.20,DK,.012);s.pipe([(1.68,.92,-.30),(1.68,.92,-.10)],.022,DK);s.pipe([(1.86,.86,-.10),(1.95,1.13,.10),(1.98,1.14,.30),(1.98,.86,.375)],.006,DK,4);s.pipe([(1.98,.68,.37),(1.98,.86,.37)],.022,DK)   # 話筒垂在櫃檯外面
    for i in range(6):scrap(s,-.35+.9*hsh(i),1.136+.002*i,.08+.2*hsh(i+4),6*hsh(i+2))
    s.box(.34,.012,.24,2.9,1.136,.18,0x2f4a66,.003,(0,.15,0));s.cyl(.05,.06,.16,3.3,1.135,.16,0x8c9aa0,10);[s.box(.012,.012,.17,3.29+.012*i,1.22,.16,[0xa03a30,0x2f4a66,DK][i],0,(1.3,.5*i,0),cut=2) for i in range(3)]
@part
def frontdesk2(s):                                                            # 短的那座：抽屜被拉出來
    reception(s,5.4);monitor(s,-1.6,.82,-.20);monitor(s,.9,.82,-.20)
    s.box(.52,.14,.42,-.35,.58,-.52,W2,.01);s.box(.46,.02,.36,-.35,.70,-.52,DK,0);s.box(.13,.03,.05,-.25,.715,-.55,0x9a3a30,.006,(0,.5,0));[s.box(.055,.005,.085,-.50+.03*hsh(i),.715+i*.005,-.48+.03*hsh(i+4),0xe8e4d8,0,(0,2*hsh(i),0),cut=2) for i in range(5)]
    [s.box(.055,.004,.085,.10+.30*hsh(i),1.136+.001*i,.06+.24*hsh(i+7),[0xe8e4d8,0xc9b98a][i%2],0,(0,6*hsh(i+3),0),cut=2) for i in range(12)]
    s.box(.24,.30,.03,2.1,1.14,.10,W1,.006,(-.22,0,0));s.box(.20,.25,.01,2.1,1.165,.120,0xe4dcc4,0,(-.22,0,0));s.box(.16,.005,.22,-2.0,1.136,.2,0x8a6a3a,.002,(0,.3,0))
    s.sheet(lambda u,v:Vector((1.2+.26*math.cos(u*2*pi)*v*(.7+.3*math.sin(u*17)),1.139,.18+.13*math.sin(u*2*pi)*v)),16,2,BLOOD,.002);[s.box(.02+.02*hsh(i),.16+.42*hsh(i+3),.004,1.02+.07*i,1.06-.16-.42*hsh(i+3),.336,BLOOD,0,cut=2) for i in range(6)]
@part
def regbook(s):                                                               # 備用登記簿：攤開，一枝筆、一顆印章
    [s.box(.22,.022,.30,g*.112,0,0,0xe6dfca,.006,(0,0,g*.04)) for g in(-1,1)];s.box(.47,.010,.33,0,-.002,0,0x3a2320,.004)
    [s.box(.17,.002,.006,g*.112,.026,-.11+i*.028,0x5b6470,0,(0,0,g*.04),cut=2) for g in(-1,1) for i in range(9) if hsh(i+g*5)<.85];s.box(.05,.003,.05,.15,.028,.10,0xa03030,0,(0,.2,0));s.pipe([(.27,.012,-.08),(.33,.012,.07)],.006,DK,5);s.cyl(.02,.02,.05,-.30,0,.06,W3,8)
@part
def keyrack(s):                                                               # 鑰匙格櫃：每格掛一把，少了好幾把
    s.box(2.6,.66,.30,0,.04,0,W1,.012);s.box(2.5,.04,.26,0,0,0,DK,0);s.box(2.66,.04,.32,0,.70,0,W2,.01);[s.box(.60,.52,.016,-.96+i*.64,.11,.152,W2,.006) for i in range(4)];s.box(2.6,1.32,.03,0,.74,-.13,W3,0);s.box(2.66,.06,.20,0,2.04,-.05,W2,.01)
    [s.box(.022,1.30,.16,-1.289+i*.258,.74,-.05,W1,0,cut=2) for i in range(11)];[s.box(2.6,.022,.16,0,.74+i*.26,-.05,W1,0,cut=.9) for i in range(6)]
    for r in range(5):
        for c in range(10):
            x=-1.16+c*.258;y=.78+r*.26;h=hsh(r*13+c*7)
            if h<.62:s.box(.035,.09,.012,x+.03,y+.05,.0,BR,0,(0,0,.2*(h-.3)),cut=2);s.box(.05,.07,.014,x+.02,y+.0,.01,0x7d2229,0,(0,0,.3*(h-.3)),cut=2)
            if .5<h<.8:s.box(.15,.012,.10,x-.02,y-.012,-.02,0xe2dbc6,0,(0,h,0),cut=2)
    s.box(.16,.18,.06,.8,.74,.06,0xb9a884,.01)
@part
def clocks(s):                                                                # 三面時鐘：停在同一刻的只有中間那面
    for x,h,m in((-.8,2.1,4.4),(0,5.2,1.1),(.8,.3,3.0)):
        k=len(s.M);ring(s,.225,.265,1.92,.0,0x4a3a26,18);s.cyl(.226,.226,.02,0,1.91,-.012,0x9c9584,18,(pi/2,0,0));s.cyl(.205,.205,.012,0,1.914,.004,0xf0ead8,18,(pi/2,0,0),False)
        for a,l,w in((h,.12,.022),(m,.18,.014)):s.box(w,l,.008,math.sin(a)*l/2,1.92-l/2+math.cos(a)*l/2,.016,DK,0,(0,0,-a),cut=2)
        [s.box(.012,.03,.006,math.sin(i*pi/6)*.185,1.905+math.cos(i*pi/6)*.185,.013,DK,0,(0,0,-i*pi/6),cut=2) for i in range(12)];s.box(.34,.07,.015,0,1.52,-.02,BR,.004);move(s,k,(x,0,0))
def post(s,x,z):s.cyl(.17,.15,.03,x,0,z,BR,12);s.cyl(.024,.024,.88,x,.03,z,BR,8);s.ball(.045,.045,.045,x,.93,z,BR,8,5)
def rope(s,a,b,sag=.26,n=8):s.pipe([tuple(a[i]+(b[i]-a[i])*t/n-(sag*4*(t/n)*(1-t/n) if i==1 else 0) for i in range(3)) for t in range(n+1)],.024,VEL,6)
@part
def ropes(s):[post(s,x,0) for x in(-1.42,0,1.42)];rope(s,(-1.40,.86,0),(-.02,.86,0));rope(s,(.02,.86,0),(1.40,.86,0))
@part
def ropesdown(s):
    post(s,-1.22,-.25);k=len(s.M);post(s,0,0);move(s,k,(-.05,.13,-.30),(pi/2-.03,.9,0));k=len(s.M);post(s,0,0);move(s,k,(.95,.13,.36),(pi/2-.03,-2.0,0))
    rope(s,(-1.2,.86,-.25),(-.3,.03,-.05),.05,6);s.pipe([(-.3,.03,-.05),(0,.026,.18),(.35,.026,.10),(.52,.026,-.12),(.30,.14,-.05)],.024,VEL,6);s.pipe([(.7,.026,-.1),(.95,.026,-.24),(1.22,.026,-.10),(1.28,.026,.2)],.024,VEL,6)
@part
def pillar(s):                                                                # 柱子：木護板到腰，上面是石材，頂上一圈線板
    s.box(.70,2.755,.70,0,0,0,0xa79f90,.02,cut=.45);s.box(.80,.13,.80,0,0,0,W3,.012);s.box(.76,.80,.76,0,.13,0,W1,.012,cut=.5);s.box(.80,.05,.80,0,.93,0,W2,.012);s.box(.78,.10,.78,0,2.65,0,W2,.015)
    for a in range(4):k=len(s.M);s.box(.52,.58,.02,0,.24,.385,W2,.008);move(s,k,(0,0,0),(0,a*pi/2,0))
    k=len(s.M);s.box(.40,.55,.02,0,1.35,.36,BR,.006);s.box(.35,.50,.012,0,1.375,.366,0x8f8a7c,0);move(s,k);[s.box(.03,.04+.14*hsh(i),.004,-.30+.07*i,.95+.2*hsh(i+5),.354,0x7d766a,0,cut=2) for i in range(8)]
def lounge3(s,c=LEA):
    s.box(2.12,.16,.86,0,.12,0,lerpc(c,0,.35),.03);[cushion(s,.60,.17,.66,x,.27,.08,c) for x in(-.61,0,.61)];[cushion(s,.60,.46,.17,x,.40,-.33,c,(-.13,0,0)) for x in(-.61,0,.61)]
    for g in(-1,1):cushion(s,.19,.50,.90,g*1.0,.14,0,lerpc(c,0,.10));[s.cyl(.028,.034,.12,g*.96,0,z,W3,6) for z in(-.36,.36)]
    [s.ball(.012,.012,.012,x+dx,.62,-.232,lerpc(c,0,.5),5,3) for x in(-.61,0,.61) for dx in(-.15,.15)]
@part
def lobbysofa(s):lounge3(s);cushion(s,.38,.36,.12,-.66,.46,-.12,0xb39a62,(-.35,.2,.1));s.box(.24,.02,.32,.42,.445,.12,0xd8d2c0,.003,(0,.4,0))
@part
def sofadown(s):                                                              # 被撞翻，背朝下
    lounge3(s);move(s,0,(0,.47,.43),(-pi/2,0,0));cushion(s,.60,.17,.62,.75,.01,.55,LEA,(.0,.5,.0));s.box(1.94,.72,.01,0,.11,.315,0x2a211b,0)
@part
def lobbyrug(s):
    s.box(3.8,.012,2.8,0,0,0,0x5c2426,.005,cut=.45,grain=.12);s.box(3.5,.004,2.5,0,.012,0,0xa88f5e,0,cut=.5,grain=.12);s.box(3.38,.004,2.38,0,.016,0,0x3b2a30,0,cut=.45,grain=.12);s.box(2.7,.003,1.7,0,.020,0,0x63292a,0,cut=.45,grain=.12)
    [s.box(.34,.003,.34,x,.023,z,0xa88f5e,0,(0,pi/4,0),grain=.1) for x in(-1.0,0,1.0) for z in(-.5,.5)];[s.box(.03,.004,.07,x,.003,g*1.43,0xc8b98c,0,cut=2) for g in(-1,1) for x in[-1.8+.2*i for i in range(19)]]
@part
def lobbytable(s):
    s.box(1.28,.04,.68,0,.38,0,MARB,.012);s.box(1.12,.03,.52,0,.14,0,W2,.01);[s.box(.045,.38,.045,x,0,z,BR,.006) for x in(-.56,.56) for z in(-.27,.27)]
    for i in range(3):s.box(.22,.012,.29,-.30+.03*i,.42+.012*i,.02*i,[0x2e4a5c,0xb0a080,0x8a3b35][i],.002,(0,.25*i,0))
    cup(s,.22,.42,.12);cup(s,.40,.455,-.12,0xe9e5da,(1.5,.4,0));s.cyl(.09,.075,.03,.10,.42,-.16,0x59686c,12);s.box(.30,.012,.22,-.28,.17,.02,0xcfc6ae,.002,(0,.3,0))
@part
def lampdown(s):                                                              # 立燈倒在地上，燈罩摔扁、燈泡碎了
    s.cyl(.15,.13,.03,-.76,.13,0,IRON,12,(0,0,pi/2));s.pipe([(-.74,.145,0),(.46,.12,.03)],.014,BR,6);s.cyl(.20,.13,.26,.58,.02,.03,0xd2bf92,12,(.0,.1,-1.45));shard(s,[(.60,.20),(.72,.16),(.68,.26)]);shard(s,[(.50,.24),(.56,.22),(.55,.28)])
def slumped(s,shirt,pants,hair):                                              # 靠著坐倒的人：背朝 -z、兩手垂著
    sys.path.insert(0,os.path.join(HERE,'maggie'));import lib
    S=lambda m,c,t,k=.03:lib.Layer(m,c,k,t);sk=0xa3917e
    d=S('cloth',shirt,380).cone((0,.16,.02),(.03,.60,-.16),.15,.17,'a',(1.15,1,.75)).cone((-.18,.58,-.14),(-.36,.30,-.02),.062,.05,'a').cone((.22,.58,-.14),(.36,.86,-.10),.062,.05,'a')
    p=S('cloth',pants,360).cone((0,.14,0),(0,.15,.12),.15,.13,'a',(1.2,.8,1)).cone((-.09,.13,.08),(-.20,.32,.40),.085,.07,'a').cone((-.20,.32,.40),(-.24,.07,.66),.065,.05,'a').cone((.09,.14,.08),(.14,.10,.52),.085,.07,'a').cone((.14,.10,.52),(.16,.07,.88),.065,.05,'a')
    k=S('live',sk,300,.02).cone((-.36,.30,-.02),(-.40,.10,.14),.04,.032,'a').ell((-.41,.06,.19),(.04,.03,.055),'a').cone((.36,.86,-.10),(.34,1.06,-.12),.038,.03,'a').ell((.34,1.12,-.13),(.04,.055,.025),'a').ell((.07,.80,-.08),(.085,.11,.10),'a').cone((.03,.62,-.16),(.05,.72,-.12),.05,.05,'a')
    h=S('hair',hair,160,.03).ell((.07,.86,-.11),(.095,.085,.105),'a').ell((.06,.79,-.15),(.085,.10,.07),'a')
    b=S('dark',0x1b1a1c,140,.02).cone((-.24,.06,.66),(-.26,.05,.78),.05,.045,'a').cone((.16,.06,.88),(.19,.13,.97),.05,.045,'a');sculpt(s,[d,p,k,h,b])
def cage(s):                                                                  # 行李推車：銅框、紅毯底板
    s.box(1.12,.05,.62,0,.17,0,BR,.012);s.box(1.02,.02,.54,0,.22,0,VEL,.004);[s.cyl(.075,.075,.035,x,.058,z,DK,10,(pi/2,0,0)) for x in(-.44,.44) for z in(-.26,.26)]
    for z in(-.27,.27):s.pipe([(-.52,.2,z),(-.52,1.45,z),(-.40,1.66,z*.6),(-.2,1.76,z*.2),(0,1.78,0)],.017,BR,6);s.pipe([(.52,.2,z),(.52,1.45,z),(.40,1.66,z*.6),(.2,1.76,z*.2),(0,1.78,0)],.017,BR,6)
    s.pipe([(-.52,1.2,-.27),(-.52,1.2,.27)],.014,BR);s.pipe([(.52,1.2,-.27),(.52,1.2,.27)],.014,BR);s.ball(.03,.03,.03,0,1.79,0,BR,7,5)
@part
def revolve(s):                                                               # 卡死的旋轉門：+z 朝大廳。推車和兩個人擠在同一格裡
    R=1.24;H=2.28
    s.cyl(R+.05,R+.05,.03,0,0,0,0x3a3c40,28);ring_y(s,R-.14,R+.06,H,0x4a3b28,28,.17);ring_y(s,R+.02,R+.075,H-.03,BR);[s.box(2*R-.2,.07,.07,0,H+.05,0,0x4a3b28,.006,(0,a,0)) for a in(.42,.42+pi/2)];s.cyl(.05,.05,H,0,.02,0,BR,10)
    for g in(-1,1):                                                           # 兩側固定的弧形玻璃：下緣金屬踢板、直框；西側（+x）整片玻璃，東側碎光了
        A_=[(-.98+1.96*i/6) for i in range(7)];P=lambda a,r=R:(g*math.cos(a)*r,math.sin(a)*r)
        for a in A_:x,z=P(a);s.pipe([(x,.02,z),(x,H,z)],.022,BR,6)
        s.sheet(lambda u,v:Vector((P(-.98+1.96*u)[0],.03+.30*v,P(-.98+1.96*u)[1])),12,1,0x4a3b28,.03)
        if g>0:s.sheet(lambda u,v:Vector((P(-.98+1.96*u)[0],.33+(H-.33)*v,P(-.98+1.96*u)[1])),12,6,0x39505a,.012)
        else:
            for i in range(6):a=A_[i];x0,z0=P(a);x1,z1=P(A_[i+1]);h=.10+.30*hsh(i*3);tri(s,[(x0,.33,z0),(x1,.33,z1),(x0+(x1-x0)*hsh(i),.33+h,z0+(z1-z0)*hsh(i))],0x7d97a2);tri(s,[(x0,H,z0),(x1,H,z1),(x0+(x1-x0)*hsh(i+7),H-.14-.2*hsh(i+4),z0+(z1-z0)*hsh(i+7))],0x7d97a2)
    for j,a in enumerate((.42,.42+pi/2,.42+pi,.42+3*pi/2)):                   # 四片門扇：停在半開的角度
        c,q=math.cos(a),math.sin(a);W_=lambda r,y:(c*r,y,q*r);s.pipe([W_(.06,.06),W_(1.16,.06),W_(1.16,H-.06),W_(.06,H-.06)],.024,BR,6);s.pipe([W_(.06,1.0),W_(1.16,1.0)],.020,BR,6)
        if j in(0,3):s.sheet(lambda u,v:Vector((c*(.08+1.06*u),.08+.90*v,q*(.08+1.06*u))),5,4,0x4a626c,.012)
    k=len(s.M);cage(s);case_(s,-.18,.24,0,.52,.40,.20,SUIT[1]);case_(s,.22,.24,.02,.40,.55,.22,SUIT[0]);move(s,k,(.42,.02,.50),(0,.75,.10))
    k=len(s.M);slumped(s,0x59626c,0x2a2d36,0x2a201a);move(s,k,(.93,.02,-.12),(0,-pi/2-.1,0));k=len(s.M);slumped(s,0x74443c,0x39404a,0x4a3626);move(s,k,(.36,.05,.62),(-.10,.9,0))
    for i in range(13):                                                       # 血手印與往下拖的血痕：西側玻璃內面
        a=-.75+1.35*hsh(i*3+1);y=.55+.95*hsh(i*5+2);r=R-.03;x,z=math.cos(a)*r,math.sin(a)*r;n=(0,-a,0)
        k=len(s.M);s.box(.008,.10,.09,0,0,0,BLOOD,0,cut=2);[s.box(.008,.075,.016,0,.095,-.034+f*.023,BLOOD,0,((f-1.5)*.13,0,0),cut=2) for f in range(4)];s.box(.006,.10+.35*hsh(i+8),.03,0,-.10-.3*hsh(i+8),.01,0x46100e,0,cut=2);move(s,k,(x,y,z),n)
    s.sheet(lambda u,v:Vector((.55+.62*math.cos(u*2*pi)*v*(.8+.2*math.sin(u*25)),.034,.15+.75*math.sin(u*2*pi)*v*(.8+.2*math.cos(u*19)))),24,3,BLOOD,.003)
@part
def doormat(s):s.box(3.0,.018,1.6,0,0,0,BR,.005,cut=.8);s.box(2.9,.006,1.5,0,.018,0,0x2a2624,0,cut=.4,grain=.15);[s.box(2.8,.004,.03,0,.024,-.68+i*.124,0x39332f,0,cut=.7) for i in range(12)];s.sheet(lambda u,v:Vector((-.5+.55*math.cos(u*2*pi)*v*(.7+.3*math.sin(u*21)),.030,.1+.40*math.sin(u*2*pi)*v)),20,2,0x3a0f0e,.002)
@part
def umbstand(s):
    s.box(.56,.03,.26,0,0,0,IRON,.006);[s.box(.02,.55,.02,x,.02,z,BR,0,cut=2) for x in(-.26,.26) for z in(-.11,.11)];[s.pipe([(-.26,y,z),(.26,y,z)],.010,BR,5) for y in(.30,.56) for z in(-.11,.11)]
    for x,c,a in((-.15,0x24262c,.05),(.02,0x5a2024,-.08),(.17,0x2c4038,.10)):k=len(s.M);s.cyl(.012,.045,.52,0,.06,0,c,8);s.cyl(.010,.010,.16,0,.56,0,W3,6);s.pipe([(0,.72,0),(.0,.76,.03),(0,.74,.07),(0,.70,.07)],.011,W3,5);move(s,k,(x,0,0),(a,0,a))
@part
def bellstand(s):                                                             # 行李員站檯：上面有鈴、行李牌
    s.box(.72,1.0,.46,0,.06,0,W1,.014);s.box(.66,.06,.40,0,0,0,DK,0);s.box(.80,.045,.55,0,1.06,0,W2,.012);s.box(.52,.70,.018,0,.18,.235,W2,.008);s.box(.30,.05,.014,0,.80,.25,BR,.004);s.cyl(.06,.065,.018,-.22,1.105,.08,BR,10);s.ball(.048,.04,.048,-.22,1.122,.08,BR,9,6);s.box(.22,.10,.16,.20,1.105,-.05,0x7d5c3a,.008);[s.box(.055,.10,.006,.13+.03*i,1.17,-.05+.01*i,0xe6dcb8,0,(.1,.2*i-.4,.1),cut=2) for i in range(5)];scrap(s,-.02,1.106,.12,.3,.16,.22)
@part
def bellcartdown(s):cage(s);move(s,0,(-.90,.33,0),(-pi/2,-pi/2,0));case_(s,.45,.0,.62,.56,.20,.40,SUIT[4],(0,.6,0));case_(s,-.35,.02,.66,.44,.18,.62,SUIT[2],(0,-.3,.0))
@part
def bellcart(s):cage(s);case_(s,-.20,.24,-.10,.58,.42,.22,SUIT[4]);case_(s,-.18,.24,.15,.50,.36,.20,SUIT[5],(0,.06,0));case_(s,.32,.24,0,.40,.60,.26,SUIT[0],(0,.12,0));case_(s,-.18,.67,-.06,.48,.18,.34,SUIT[1],(0,-.1,0))
@part
def bags(s):                                                                  # 散落的行李：一只摔開，衣服掉出來
    case_(s,-.52,0,-.18,.46,.62,.24,SUIT[2],(0,.35,0));case_(s,.18,0,-.24,.62,.20,.42,SUIT[6],(0,-.5,0));s.box(.62,.12,.42,.05,0,.24,SUIT[1],.03,(0,.25,0));s.box(.56,.02,.36,.05,.115,.24,0x2c2420,0,(0,.25,0));s.box(.62,.42,.10,.02,.08,.02,SUIT[1],.03,(-.35,.25,0))
    for i,(x,z,c) in enumerate(((.0,.24,0x8d8566),(.16,.18,0x3c4d63),(.42,.36,0xc4bba8),(.62,.10,0x7c2a28),(-.35,.34,0x50604a))):s.box(.26,.045,.20,x,.12 if i<2 else .004,z,c,.02,(0,1.1*i,.05*(i%3-1)))
    s.box(.09,.05,.24,-.12,.0,.44,0x3a2a20,.02,(0,.8,0));s.box(.09,.05,.24,.58,.0,-.30,0x3a2a20,.02,(0,-.5,0))
@part
def bagsmall(s):case_(s,-.20,0,-.05,.44,.60,.24,SUIT[0],(0,.2,0));case_(s,.20,0,.12,.40,.34,.18,SUIT[4],(0,-.5,0))
@part
def brochure(s):                                                              # 觀光簡介架
    s.box(.86,1.55,.04,0,.04,-.14,W1,.01);s.box(.90,.06,.34,0,0,0,W3,.01);[s.box(.03,1.45,.26,x,.06,-.03,W1,.006) for x in(-.42,.42)]
    for r in range(4):
        y=.30+r*.31;z=.06-.045*r;s.box(.82,.05,.05,0,y,z+.03,W2,.006)
        for c in range(6):
            h=hsh(r*9+c*4)
            if h<.80:leaflet(s,-.345+c*.138,y+.03,z-.015,[0x2f6a8c,0xc9a43a,0x3f7a44,0xb5372e,0xd8d2c0,0x7a4a78][int(hsh(r*5+c*11)*6)],(-.22,0,.12*(h-.4)))
    [s.box(.10,.006,.21,-.30+.55*hsh(i),.061,.05+.06*hsh(i+2),[0x2f6a8c,0xd8d2c0,0xb5372e][i],0,(0,5*hsh(i+4),0),cut=2) for i in range(3)]
@part
def atm(s):
    s.box(.58,1.42,.52,0,.04,-.02,0x5e676c,.025);s.box(.54,.05,.48,0,0,-.02,DK,0);s.box(.58,.18,.10,0,1.32,.22,0x2f5a86,.012);s.box(.34,.26,.015,-.03,.98,.245,0x10161a,.004,(-.12,0,0));s.box(.44,.05,.20,0,.84,.26,0x7d868a,.008,(.18,0,0));[s.box(.032,.012,.028,-.12+.045*(i%4),.893-.010*(i//4),.215+.040*(i//4),0xc4c8c6,0,(.18,0,0),cut=2) for i in range(12)]
    s.box(.10,.03,.02,.20,1.06,.245,0x2a7a4a,.003);s.box(.10,.03,.02,.20,1.16,.245,DK,.003);s.box(.30,.06,.02,-.03,.70,.245,DK,.004);[s.box(.07,.003,.15,-.06+.05*i,.71-.0*i,.27+.01*i,0x9aa88a,0,(.3,.3*i,0),cut=2) for i in range(2)]
@part
def floorsign(s):                                                             # 樓層指引：立柱加一塊牌子（沒有字，只有一行一行的線）
    s.cyl(.19,.17,.03,0,0,0,IRON,14);s.cyl(.022,.022,.90,0,.03,0,BR,8);s.box(.58,.66,.035,0,.90,0,0x2c2622,.008);s.box(.54,.62,.006,0,.92,.019,0x3a322c,0);s.box(.36,.045,.006,-.04,1.47,.023,BR,0)
    for i in range(6):s.box(.05,.045,.006,-.21,1.34-i*.075,.024,BR,0,cut=2);s.box(.20+.14*hsh(i),.022,.006,-.06+.07*hsh(i),1.352-i*.075,.024,0xd8d0bc,0,cut=2)
@part
def liftsign(s):                                                              # 故障立牌：電梯前的 A 字牌
    for g in(-1,1):s.box(.50,.92,.025,0,.02,g*.17,0xc79a24,.008,(-g*.30,0,0))
    s.box(.10,.30,.008,0,.46,.205,0x1b1a18,0,(-.30,0,0),cut=2);s.box(.10,.07,.008,0,.32,.248,0x1b1a18,0,(-.30,0,0),cut=2);s.box(.34,.035,.008,0,.18,.29,0x1b1a18,0,(-.30,0,0),cut=2);s.pipe([(-.08,.93,0),(0,.99,0),(.08,.93,0)],.012,DK,5)
# —— 辦公室 ——
@part
def whiteboard(s):                                                            # 排班白板：格線、姓名磁鐵、被塗掉的幾格
    s.box(1.8,.95,.03,0,.95,-.012,0x9aa0a2,.006);s.box(1.74,.89,.012,0,.98,.006,0xe3e4df,0,cut=.6);[s.box(1.66,.008,.006,0,1.06+i*.11,.014,0x7a868c,0,cut=2) for i in range(7)];[s.box(.008,.68,.006,-.82+i*.234,1.05,.014,0x7a868c,0,cut=2) for i in range(8)]
    for i in range(26):
        c,r=i%7,int(hsh(i)*6)
        if hsh(i+3)<.8:s.box(.13,.035,.008,-.70+c*.234,1.095+r*.11,.016,[0x2f4a86,0x2f4a86,0x9a2a26,0x2c6a3a][int(hsh(i+8)*4)],0,(0,0,.05*(hsh(i)-.5)),cut=2)
    s.pipe([(.30,1.62,.018),(.52,1.40,.018)],.006,0xa02424,4);s.pipe([(.52,1.62,.018),(.30,1.40,.018)],.006,0xa02424,4);s.box(.5,.02,.05,.3,.93,.02,0x9aa0a2,.003);[s.cyl(.009,.009,.11,.2+.1*i,.95,.03,[0x9a2a26,0x2f4a86,DK][i],6,(0,0,pi/2)) for i in range(3)]
@part
def binders(s):                                                               # 帳冊櫃
    s.box(1.8,.06,.40,0,0,0,W3,.008);s.box(1.8,1.94,.03,0,.06,-.18,W1,0);[s.box(.035,1.94,.40,x,.06,0,W1,.006) for x in(-.885,0,.885)];[s.box(1.8,.03,.38,0,.06+i*.47,0,W2,0,cut=.9) for i in range(5)]
    for r in range(4):
        for g in(-1,1):
            x=g*.445-.40;
            while x<g*.445+.36:
                q=hsh(int(x*90)+r*17);w=.05+.03*q
                if q<.80:s.box(w-.006,.30+.04*hsh(int(x*70)+r),.26,x+w/2,.09+r*.47,-.03,[0x2f4a66,0x7a3028,0x3a3c40,0x5c6a48,0xa08a5a,0x8d8d86][int(hsh(int(x*50)+r*3)*6)],0,(0,0,.12 if q>.74 else 0),cut=2);s.box(w*.55,.07,.006,x+w/2,.26+r*.47,.104,0xe4dfd0,0,cut=2)
                x+=w+(.10 if q>.80 else 0)
@part
def bossdesk(s):                                                              # 經理的桌子：-z 是朝訪客的擋板，+z 是坐的那邊
    s.box(2.0,.05,.95,0,.72,0,W2,.016,cut=.5);s.box(1.86,.62,.03,0,.08,-.40,W1,.01);[(s.box(.46,.66,.74,x,.05,.02,W1,.012),s.box(.40,.05,.68,x,0,.02,W3,0)) for x in(-.72,.72)];[s.box(.54,.44,.014,x,.17,-.418,W2,.006) for x in(-.60,0,.60)]
    [(s.box(.40,.17,.018,x,.10+i*.20,.395,W2,.006),s.box(.12,.02,.02,x,.18+i*.20,.41,BR,.003)) for x in(-.72,.72) for i in range(3)];s.box(.62,.006,.42,0,.77,.16,0x2c3a30,.002)
    scrap(s,-.06,.777,.16,.12,.24,.33);[s.box(.15,.003,.006,-.07,.783,.06+i*.028,0x59606a,0,(0,.12,0),cut=2) for i in range(7)];ringflat(s,-.05,.786,.17,.055,.012,0xb02222);s.pipe([(.10,.785,.10),(.20,.785,.20)],.006,0xb02222,5)   # 電費單上的紅圈
    s.cyl(.09,.08,.02,-.62,.77,-.14,BR,12);s.pipe([(-.62,.79,-.14),(-.62,1.02,-.14)],.012,BR,6);s.cyl(.075,.075,.34,-.62,.90,-.12,0x2c5a40,10,(0,0,pi/2));s.box(.20,.06,.22,.66,.77,-.05,DK,.012);s.box(.05,.045,.21,.59,.83,-.05,DK,.012)
    s.box(.34,.22,.02,.25,.775,-.22,DK,.006,(-.25,0,0));s.box(.34,.015,.22,.25,.77,-.08,0x2a2c30,.005);s.box(.26,.06,.04,-.15,.77,-.36,W3,.006);s.box(.22,.035,.006,-.15,.782,-.382,BR,0);[s.box(.22,.02,.30,.78,.77+.02*i,.24,0xd9d3c2,.003,(0,.12*i,0)) for i in range(3)];cup(s,-.36,.77,.30,0x4a2c26)
@part
def filedraw(s):                                                              # 檔案櫃：最下層拉開，露出白色急救箱
    s.box(.94,1.30,.44,0,.02,-.07,0x5f6a62,.012);s.box(.96,.03,.46,0,1.32,-.07,0x6d7870,.006)
    for i in range(4):
        for x in(-.225,.225):
            o=(i==0 and x>0)
            if o:s.box(.42,.20,.32,x,.06,.12,0x55605a,.004);s.box(.38,.02,.26,x,.245,.12,0x1c1f1d,0);s.box(.28,.13,.18,x-.02,.16,.12,0xe4e2da,.012);s.box(.08,.006,.025,x-.02,.29,.12,0xb02a2a,0,cut=2);s.box(.025,.006,.08,x-.02,.29,.12,0xb02a2a,0,cut=2)
            z=.29 if o else .155;s.box(.43,.29,.02,x,.05+i*.318,z,0x71807a,.006);s.box(.13,.025,.02,x,.22+i*.318,z+.018,0x2e3230,.004);s.box(.12,.05,.006,x,.12+i*.318,z+.013,0xd8d2c0,0,cut=2)
    s.box(.30,.20,.24,-.2,1.35,-.08,0xa9875a,.008);scrap(s,.22,1.352,-.05,.4)
@part
def safe(s):s.box(.58,.72,.52,0,.06,-.02,0x3c4246,.02);[s.box(.08,.06,.44,x,0,-.02,DK,0) for x in(-.22,.22)];s.box(.50,.62,.03,0,.11,.245,0x4a5257,.012);s.cyl(.065,.065,.03,-.08,.40,.27,ST,14,(pi/2,0,0));s.cyl(.03,.03,.03,-.08,.40,.29,DK,10,(pi/2,0,0));s.pipe([(.13,.40,.27),(.13,.40,.32)],.014,ST,6);[s.pipe([(.13,.40,.31),(.13+math.cos(a)*.08,.40+math.sin(a)*.08,.31)],.010,ST,5) for a in(.5,2.6,4.7)];s.box(.02,.50,.04,-.27,.16,.25,DK,.004)
# —— 行李房 ——
def lugrack(s,seed):
    [s.box(.045,2.0,.045,x,0,z,ST,.004,cut=.7) for x in(-1.12,1.12) for z in(-.30,.30)];[(s.box(2.28,.03,.64,0,y,0,0x7f878c,0,cut=.8),s.box(2.28,.05,.02,0,y-.01,.31,ST,0,cut=.9)) for y in(.10,.76,1.42)]
    for r,y in enumerate((.13,.79,1.45)):
        x=-1.06;i=0
        while x<.80:
            q=hsh(seed+r*11+i*3);w=.36+.26*q;h=(.36+.20*hsh(seed+i*5+r)) if r<2 else .26+.18*hsh(seed+i*5+r)
            if x+w>1.10:break
            if q<.84:case_(s,x+w/2,y,.03*(q-.5),w-.02,h,.40+.12*hsh(seed+i),SUIT[int(hsh(seed*3+i*7+r*5)*7)],(0,.12*(hsh(seed+i+r)-.5),0))
            x+=w+.04;i+=1
@part
def bagrack(s):lugrack(s,3)
@part
def bagrack2(s):lugrack(s,29)
@part
def guncase(s):                                                               # 撬開的長箱：襯墊凹成獵槍的形狀，箱底兩發霰彈
    c=0x24272b;s.box(1.28,.13,.38,0,0,.05,c,.02);s.box(1.18,.02,.30,0,.115,.05,0x55585c,0);k=len(s.M);s.box(1.28,.10,.38,0,0,.19,c,.02);s.box(1.18,.012,.30,0,-.012,.19,0x4a4d51,0);s.box(.70,.02,.18,-.05,-.03,.16,0x6d6a5a,.004);move(s,k,(0,.13,-.13),(-1.75,0,0))
    slab(s,[(-.52,.02),(-.30,.0),(-.20,.035),(.50,.04),(.50,.065),(-.18,.07),(-.24,.10),(-.52,.13)],.134,.004,0x15171a);s.box(.12,.004,.05,-.20,.134,.10,0x15171a,0,cut=2)
    for x,z,a in((.20,.13,.4),(.32,.0,1.2)):s.cyl(.011,.011,.055,x,.120,z,0xa3302a,7,(0,a,pi/2));s.cyl(.0115,.0115,.014,x-.028*math.cos(a),.140,z+.028*math.sin(a),BR,7,(0,a,pi/2))
    s.pipe([(.50,.02,.30),(.78,.02,.22)],.012,IRON,6);[s.box(.05,.05,.02,x,.09,.245,ST,.004) for x in(-.4,.4)];s.pipe([(-.35,.38,-.115),(.02,.40,-.115)],.007,ST,5);s.cyl(.016,.016,.10,.10,.37,-.115,W2,7,(0,0,pi/2));bottle(s,.22,.31,-.115,0x8a6a2a,.07)
@part
def duffel(s):                                                                # 旅行袋：沒有號碼牌，拉鍊開著，露出超市的東西
    c=0x4a5240;s.ball(.38,.17,.20,0,.16,0,c,14,8);s.box(.66,.06,.34,0,0,0,lerpc(c,0,.3),.03);s.box(.44,.03,.13,0,.29,.02,0x14130f,.01);s.box(.20,.05,.09,-.10,.30,.02,0xc9a24a,.008,(0,.2,.15));s.cyl(.04,.04,.10,.10,.28,.03,0xa03a2a,9);s.cyl(.041,.041,.012,.10,.375,.03,ST,9);s.box(.10,.004,.16,.02,.345,.07,0xe8e4d8,0,(.4,.5,0),cut=2)
    [s.pipe([(-.18,.26,z),(-.14,.40,z*1.15),(.14,.40,z*1.15),(.18,.26,z)],.012,0x2a2c26,5) for z in(-.13,.15)];s.sheet(lambda u,v:Vector((-.12+.55*u,.02+.02*math.sin(u*12),.24+.16*v+.03*math.sin(u*9))),8,2,0xd8d8d0,.006)
@part
def tagdesk(s):                                                               # 寄存檯：號碼牌、登記板
    s.box(1.26,.86,.48,0,.06,0,W1,.012);s.box(1.18,.06,.42,0,0,0,DK,0);s.box(1.30,.045,.55,0,.92,0,W2,.012);[s.box(.54,.66,.016,x,.15,.245,W2,.006) for x in(-.30,.30)];s.box(.34,.30,.03,-.40,.965,-.14,W3,.006,(-.2,0,0))
    [s.box(.045,.07,.01,-.53+.065*(i%5),1.02+.09*(i//5),-.105-.018*(i//5),[BR,0xe6dcb8][i%3>0],0,(-.2,0,.1*(hsh(i)-.5)),cut=2) for i in range(12) if hsh(i+2)<.8];s.box(.22,.012,.30,.10,.965,.06,W3,.003,(0,.2,0));scrap(s,.10,.978,.06,.2,.19,.26);s.pipe([(.24,.98,-.04),(.30,.98,.08)],.006,0x2f4a86,5);s.box(.26,.12,.20,.44,.965,-.06,0x8a8f92,.012);[s.box(.045,.07,.004,.40+.2*(hsh(i)-.5),1.086+.003*i,-.05+.12*(hsh(i+3)-.5),0xe6dcb8,0,(1.5,0,5*hsh(i)),cut=2) for i in range(5)]
# —— 監控室 ——
def screen(s,x,y,z,w,h,col=0x12171b):s.box(w,h,.05,x,y,z,DK,.006);s.box(w-.05,h-.05,.008,x,y+.025,z+.027,col,0,cut=2)
@part
def cctvdesk(s):                                                              # 監控台與螢幕牆：全黑，最右下那台小的亮著（發光的面在 world.js 加）
    s.box(6.36,.04,.80,0,.72,.0,0x5a5f64,.01,cut=.8);s.box(6.30,.62,.04,0,.08,-.30,0x33373b,0,cut=.9);[s.box(.05,.70,.70,x,.02,0,0x33373b,.006) for x in(-3.12,-1.56,0,1.56,3.12)];s.box(6.30,.06,.10,0,0,-.30,DK,0,cut=2)
    s.box(6.36,1.40,.06,0,.90,-.38,0x26292d,0,cut=.7);s.box(6.40,.05,.14,0,2.26,-.34,0x33373b,.008,cut=1.2)
    for r in range(2):
        for c in range(7):screen(s,-2.74+c*.86,1.62-r*.52,-.32,.80,.47,[0x12171b,0x171d22][int(hsh(r*7+c)*2)])
    screen(s,2.98,.80,-.12,.36,.30);s.box(.12,.10,.16,2.62,.76,-.14,0x7a7f3a,.01);s.pipe([(2.66,.80,-.10),(2.84,.78,-.06)],.006,DK,4)   # 自己接電池的小螢幕
    [s.box(.46,.02,.16,x,.76,.16,0x1f2225,.005) for x in(-1.3,.85)];[s.box(.34,.05,.22,x,.76,.05,0x2c3034,.008,(.14,0,0)) for x in(-2.4,-.2,1.75)];[s.cyl(.012,.010,.05,x,.80,.03,DK,6) for x in(-2.44,-.24,1.71)]
    s.box(.42,.13,.40,.85,.56,.30,0x474c51,.006);s.box(.36,.02,.34,.85,.68,.32,DK,0);s.box(.13,.06,.17,.78,.69,.34,0x3a3f2e,.012);s.box(.15,.05,.09,.95,.69,.30,0xd8d8d0,.004)   # 抽屜：彈匣袋、雷射瞄準器的盒子
    s.box(.26,.30,.16,1.36,.02,.22,0xa9875a,.01);[s.cyl(.045,.055,.11,1.30+.10*i,.30,.22,[0xc23a2a,0xd8d2c0][i],9) for i in range(2)];cup(s,-1.75,.76,.20,0x3a5a7a);cup(s,-1.62,.79,.10,0xe9e5da,(1.5,.5,0));scrap(s,-.75,.762,.14,.2);scrap(s,.18,.762,.18,-.3);s.box(.09,.18,.05,-2.95,.76,.12,DK,.01);s.pipe([(-2.93,.93,.12),(-2.93,1.08,.12)],.006,DK,4)
@part
def dvrrack(s):
    s.box(.58,1.84,.74,0,.05,0,0x202327,.012);s.box(.54,.05,.70,0,0,0,DK,0)
    for i in range(9):
        y=.16+i*.185;s.box(.48,.15,.02,0,y,.372,[0x34393e,0x2a2e32][i%2],.004);[s.box(.018,.018,.006,-.19+.035*k,y+.03,.385,0x3d4a40 if hsh(i*4+k)<.7 else 0x6a3a30,0,cut=2) for k in range(4)];s.box(.20,.05,.006,.09,y+.05,.385,0x15181b,0,cut=2)
@part
def cot(s):                                                                   # 值班行軍床
    [s.pipe([(x,.02,-.30),(x+.18,.36,.30)],.016,IRON) for x in(-.75,.0,.60)];[s.pipe([(x,.02,.30),(x+.18,.36,-.30)],.016,IRON) for x in(-.75,.0,.60)];[s.pipe([(-.93,.36,z),(.93,.36,z)],.018,IRON) for z in(-.31,.31)]
    s.sheet(lambda u,v:Vector((-.93+1.86*u,.365-.05*math.sin(v*pi),-.31+.62*v)),10,5,0x55603f,.02);s.ball(.21,.065,.15,-.69,.42,0,0xcfc9b8,12,7,(0,.1,.05));s.sheet(lambda u,v:Vector((-.30+1.18*u,.41+.035*math.sin(u*11+v*5)-.20*max(0,v-.80)*5*.5,-.30+.72*v)),14,8,0x4a5868,.02);s.box(.24,.05,.34,-.12,.0,.38*.5,0x20201e,.02,(0,.3,0))
@part
def keybox(s):                                                                # 鑰匙箱：門開著，掛鉤空了一半
    s.box(.44,.56,.09,0,1.18,-.02,0x6d767a,.008);s.box(.40,.52,.01,0,1.20,.028,0x2c3033,0);s.box(.42,.54,.02,.40,1.19,.05,0x7d868a,.006,(0,-.25,0))
    for i in range(20):
        x=-.16+.08*(i%5);y=1.62-.12*(i//5);s.box(.012,.012,.02,x,y,.036,ST,0,cut=2)
        if hsh(i+1)<.5:s.box(.022,.06,.008,x,y-.06,.045,BR,0,cut=2);s.box(.03,.03,.008,x,y-.085,.045,[0xa03a30,0x2f4a86,0xc9a43a][i%3],0,cut=2)
@part
def punch(s):                                                                 # 打卡鐘與卡片架
    s.box(.26,.34,.13,-.24,1.20,0,0x4a5055,.012);s.cyl(.085,.085,.01,-.24,1.35,.066,0xe4e0d4,14,(pi/2,0,0));s.box(.008,.06,.006,-.24,1.36,.076,DK,0,cut=2);s.box(.05,.008,.006,-.22,1.356,.076,DK,0,cut=2);s.box(.14,.02,.02,-.24,1.26,.066,DK,0);s.box(.42,.62,.05,.17,1.06,-.03,0x5b4632,.006)
    [s.box(.17,.02,.05,.07+.2*c,1.10+r*.095,.01,0x3f3022,0,cut=2) for c in range(2) for r in range(6)];[s.box(.09,.10,.006,.07+.2*(i%2),1.12+(i//2)*.095,.008,0xe2d8b4,0,(0,0,.06*(hsh(i)-.5)),cut=2) for i in range(12) if hsh(i+6)<.72]
@part
def stackchairs(s):                                                           # 疊起來的宴會椅，兩疊
    for g,n in((-1,6),(1,4)):
        x=g*.40
        for i in range(n):
            y=i*.10;z=-.05+i*.012;s.box(.44,.06,.42,x,.42+y,z,VEL,.02);s.box(.42,.36,.04,x,.60+y,z-.23,VEL,.02,(-.12,0,0));[s.pipe([(x+q*.20,y+.0 if i==0 else y+.30,z+.19),(x+q*.20,.42+y,z+.17)],.013,BR,5) for q in(-1,1)];[s.pipe([(x+q*.20,y+.0 if i==0 else y+.30,z-.22),(x+q*.20,.44+y,z-.19),(x+q*.20,.96+y,z-.27)],.013,BR,5) for q in(-1,1)]
@part
def stairgate(s):                                                             # 往地下室的樓梯口：鐵捲柵拉到地、鎖住，後面是往下的黑洞
    stairdown(s);move(s,0,(0,0,-.10),(0,0,0),(1.10,1,1.08));w=4.14;z=2.02;s.box(4.18,.12,.26,0,-.12,1.99,0x6f6a62,.0,cut=.8)
    [s.box(.12,2.60,.12,x,0,z,0x44474b,.01,cut=.7) for x in(-w/2+.04,w/2-.04)];s.box(w,.34,.26,0,2.26,z-.02,0x54585c,.02,cut=.6);s.box(w-.1,.07,.05,0,.0,z,0x6a6e72,.008,cut=.8)
    [s.box(.014,2.22,.014,-w/2+.16+i*(w-.32)/26,.05,z,0x8a8f93,0,cut=3) for i in range(27)];[s.box(w-.2,.02,.022,0,.30+i*.27,z,0x7a7f83,0,cut=3) for i in range(8)]
    s.box(.09,.10,.045,.0,.10,z+.045,BR,.012);s.pipe([(-.025,.19,z+.045),(-.025,.24,z+.045),(.025,.24,z+.045),(.025,.19,z+.045)],.008,ST,5);s.box(.10,.04,.09,0,.0,z+.05,ST,.006);s.box(.46,.30,.012,-1.05,1.20,z+.02,0xd8d2c0,.004);s.box(.36,.05,.006,-1.05,1.38,z+.03,0xa02a26,0,cut=2);[s.box(.30,.016,.006,-1.05,1.26+i*.035,z+.03,0x59554c,0,cut=2) for i in range(3)]
# —— 大廳酒吧 ——
@part
def barcounter(s):                                                            # 吧台：11 公尺，+z 朝客人。收銀機開著，鈔票還在
    s.box(10.9,.08,.50,0,0,-.03,DK,0,cut=2);s.box(10.96,.96,.50,0,.08,-.04,W1,.012,cut=.8);s.box(11,.06,.70,0,1.04,0,0x4a2c1a,.02,cut=.7);[s.box(.98,.66,.02,-4.9+i*1.09,.22,.215,W2,.010) for i in range(10)];s.box(10.96,.03,.015,0,.98,.215,BR,0,cut=.9)
    s.pipe([(-5.4,.20,.31),(5.4,.20,.31)],.024,BR,7);[s.pipe([(-5.2+i*1.3,.20,.31),(-5.2+i*1.3,.20,.20)],.014,BR,5) for i in range(9)]
    s.box(.40,.22,.38,3.0,1.10,-.08,0x3a3f44,.015);s.box(.40,.10,.34,3.0,1.10,-.34,0x50565b,.006);s.box(.34,.02,.28,3.0,1.185,-.36,DK,0);[s.box(.07,.012,.15,2.88+.08*i,1.20,-.36,0x8a9a78,0,(0,.1*(i-1),0),cut=2) for i in range(4)];s.box(.24,.14,.02,3.0,1.32,-.02,0x4a5056,.006,(-.3,0,0))
    for x,z in((-4.4,.12),(-3.3,-.02),(-1.2,.15),(-1.05,.05),(.5,.10),(1.6,.18),(4.3,.05)):glass_(s,x,1.10,z)
    glass_(s,-2.3,1.105,.10,(1.5,.6,0));glass_(s,.8,1.105,.16,(1.5,2.0,0));bottle(s,-3.05,1.10,.06,0x3a5a34);bottle(s,1.9,1.10,.02,0x6a4420);bottle(s,-.4,1.135,.05,0x3a5a34,.20,(1.57,.8,0));s.sheet(lambda u,v:Vector((-2.25+.34*math.cos(u*2*pi)*v*(.7+.3*math.sin(u*13)),1.103,.12+.16*math.sin(u*2*pi)*v)),16,2,0x3a1f12,.002)
    [s.box(.13,.006,.13,-4.4+i*1.45,1.10,.18,0x8a3a30,0,(0,.4*i,0),cut=2) for i in range(6)];s.box(.52,.012,.36,.0,1.10,-.12,0x24262a,.003);s.cyl(.09,.075,.06,4.75,1.10,.10,0x8f9ba0,12)
    s.box(.60,.80,.10,4.2,.10,-.30,0xc4c8c6,.012);s.box(.03,.24,.03,4.42,.42,-.36,ST,.004)   # 底下的小冰箱
@part
def backbar(s):                                                               # 酒櫃：掃空了一半
    s.box(2.28,.86,.38,0,.06,0,W1,.012);s.box(2.2,.06,.32,0,0,0,DK,0);s.box(2.30,.04,.40,0,.92,0,0x4a2c1a,.01);[s.box(.50,.66,.016,-.84+i*.56,.16,.192,W2,.006) for i in range(4)];s.box(2.28,1.22,.03,0,.96,-.18,0x4b5a5c,0,cut=.5);[s.box(.05,1.24,.28,x,.96,-.06,W1,.006) for x in(-1.115,1.115)];s.box(2.30,.06,.32,0,2.16,-.04,W2,.01)
    [s.box(2.2,.025,.24,0,y,-.06,W2,0,cut=.9) for y in(1.32,1.72)]
    for r,y in enumerate((.96,1.345,1.745)):
        for i in range(18):
            q=hsh(r*19+i*5)
            if q<.46:bottle(s,-1.02+i*.12,y,-.06+.05*(hsh(i+r)-.5),[0x3a5a34,0x6a4420,0x8fa8a8,0x7a2a20,0xb08a3a,0x2c3a4a][int(hsh(r*7+i*3)*6)],.15+.06*hsh(i*2+r))
    bottle(s,.35,1.0,.06,0x6a4420,.20,(1.57,1.0,0))
@part
def barsink(s):
    s.box(.98,.84,.46,0,.06,0,0x8b9298,.012);s.box(.92,.06,.40,0,0,0,DK,0);s.box(1.0,.05,.03,0,.92,.235,STEEL,.006);s.box(1.0,.05,.03,0,.92,-.235,STEEL,.006);[s.box(.10,.05,.46,x,.92,0,STEEL,.006) for x in(-.45,.45)];s.box(.06,.05,.46,.06,.92,0,STEEL,.006);s.box(.84,.02,.44,-.0,.90,0,0x59636a,0)
    s.pipe([(-.18,.95,-.20),(-.18,1.20,-.20),(-.18,1.24,-.12),(-.18,1.18,-.05)],.014,ST);[s.cyl(.02,.02,.05,-.18+g*.10,.96,-.20,ST,7) for g in(-1,1)];[glass_(s,.18+.09*(i%3),.93,-.10+.10*(i//3)) for i in range(5)];s.sheet(lambda u,v:Vector((-.42+.20*u,.99-.34*max(0,v-.25),.16+.10*min(1,v*4))),4,6,0xb8b09a,.008)
def stool(s):s.cyl(.20,.18,.03,0,0,0,IRON,14);s.cyl(.028,.028,.68,0,.03,0,ST,8);ringflat(s,0,.27,0,.15,.014,ST);[s.pipe([(0,.27,0),(math.cos(a)*.15,.27,math.sin(a)*.15)],.010,ST,5) for a in(0,2.1,4.2)];s.cyl(.185,.195,.07,0,.70,0,0x5a2a26,14);s.cyl(.198,.198,.02,0,.70,0,BR,14)
@part
def barstool(s):stool(s)
@part
def barstooldown(s):stool(s);move(s,0,(-.38,.195,0),(0,0,-pi/2))
@part
def booth(s):                                                                 # 卡座：三面高背軟座圍一張桌子，開口朝 +z
    c=GREEN;s.box(2.28,.22,.55,0,.06,-.56,W3,.01,cut=.8);cushion(s,2.24,.16,.56,0,.28,-.54,c);cushion(s,2.28,.72,.16,0,.40,-.76,c,(-.06,0,0));s.box(2.30,.05,.20,0,1.14,-.76,W2,.012)
    for g in(-1,1):s.box(.48,.22,1.16,g*.86,.06,.22,W3,.01,cut=.8);cushion(s,.46,.16,1.18,g*.85,.28,.22,c);cushion(s,.15,.72,1.55,g*1.06,.40,.04,c);s.box(.19,.05,1.62,g*1.05,1.14,.03,W2,.012)
    [s.box(.012,.55,.012,-.9+.225*i,.50,-.672,lerpc(c,0,.4),0,cut=2) for i in range(9)];s.box(.82,.04,1.0,0,.72,.25,0x4a2c1a,.014);s.cyl(.05,.05,.68,0,.04,.25,IRON,8);s.box(.42,.03,.42,0,.0,.25,IRON,.01)
    glass_(s,-.2,.76,.10);glass_(s,.18,.765,.42,(1.5,1,0));s.cyl(.05,.055,.08,.05,.76,.0,0x7a3a28,10);plate(s,-.18,.76,.50,.11);s.box(.18,.02,.24,.25,.76,.10,0x3a1f1c,.004,(0,.3,0))
@part
def bartable(s):s.cyl(.40,.40,.035,0,.71,0,0x4a2c1a,20);s.cyl(.405,.405,.012,0,.70,0,BR,20);s.cyl(.035,.035,.68,0,.03,0,IRON,8);s.cyl(.24,.20,.03,0,0,0,IRON,14);s.cyl(.05,.055,.08,0,.745,0,0x7a3a28,10);glass_(s,-.20,.745,.08);glass_(s,.20,.745,-.10);s.box(.12,.005,.12,.20,.746,-.10,0xd8d2c0,0,(0,.4,0),cut=2);s.box(.10,.018,.15,-.05,.745,.22,0x3a1f1c,.003,(0,.5,0))
@part
def piano(s):                                                                 # 平台鋼琴：鍵盤朝 +z，琴蓋撐開
    B=0x17171a;L_=[(-.76,.62),(-.76,-.95),(-.62,-1.0),(-.36,-.98),(-.16,-.80),(-.02,-.45),(.16,-.18),(.48,-.04),(.72,.10),(.76,.30),(.76,.62)];slab(s,L_,.66,.30,B);slab(s,[(x*.93-.01,(z+.17)*.93-.15) for x,z in L_],.955,.012,0x8a6a34);slab(s,[(-.66,.35),(-.66,-.80),(-.40,-.82),(-.22,-.62),(-.05,-.25),(.25,.0),(.62,.12),(.66,.35)],.966,.006,0x3a2c1c)
    [s.pipe([(-.62+.11*i,.980,.33),(-.62+.075*i,.980,-.70+.09*i)],.004,ST,3) for i in range(11)];s.box(1.52,.14,.36,0,.62,.80,B,.012);s.box(1.26,.03,.19,0,.76,.86,0xe2ddcd,.003,cut=.4);[s.box(.018,.02,.11,-.575+.048*i,.79,.825,0x0c0c0e,0,cut=2) for i in range(25) if i%7 not in(2,6)];[s.box(.12,.12,.34,x,.74,.80,B,.01) for x in(-.70,.70)];s.box(1.30,.16,.03,0,.84,.70,B,.006,(-.15,0,0))
    [s.cyl(.045,.065,.62,x,.05,z,B,8) for x,z in((-.62,.55),(.62,.55),(-.50,-.72))];[s.cyl(.03,.03,.03,x,.015,z,BR,8,(pi/2,0,0)) for x,z in((-.62,.55),(.62,.55),(-.50,-.72))];s.box(.30,.06,.14,0,.10,.55,B,.008);[s.box(.03,.012,.12,x,.08,.66,BR,.003) for x in(-.08,0,.08)];s.pipe([(-.06,.16,.55),(-.06,.64,.55)],.012,BR,5);s.pipe([(.06,.16,.55),(.06,.64,.55)],.012,BR,5)
    k=len(s.M);slab(s,[(x+.76,z) for x,z in L_[1:-1]]+[(1.52,.42),(0,.42)],0,.022,0x202024);move(s,k,(-.76,.97,0),(0,0,.50));s.pipe([(.55,.97,.30),(.30,1.50,.28)],.010,W3,5);[s.box(.21,.29,.004,x,.99,.60,0xe4dfcc,0,(-.35,.0,.05*g),cut=2) for x,g in((-.14,1),(.10,-1))]
@part
def podium(s):s.box(4.56,.036,3.36,0,0,0,0x5a3a24,0,cut=.5,grain=.12);s.box(4.60,.030,3.40,0,0,0,BR,.004,cut=.9);[s.box(4.54,.003,.008,0,.036,-1.45+i*.29,0x3a2416,0,cut=2) for i in range(11)]
@part
def menu(s):                                                                  # 酒單立牌
    for x in(-.24,.24):s.pipe([(x,0,.18),(x*.8,1.36,-.06)],.016,W3,6)
    s.pipe([(0,0,-.24),(0,1.30,-.07)],.016,W3,6);s.box(.52,.84,.025,0,.46,.045,W3,.008,(-.17,0,0));s.box(.46,.78,.008,0,.49,.062,0x24302b,0,(-.17,0,0));[s.box(.16+.16*hsh(i),.018,.006,-.06,1.10-i*.075,.034+i*.0129,0xd8d8c8,0,(-.17,0,0),cut=2) for i in range(8)]
@part
def flowertable(s):                                                           # 大花瓶圓桌：花謝了，花瓣掉了一桌
    s.cyl(.74,.74,.05,0,.72,0,MARB,28);s.cyl(.76,.74,.03,0,.70,0,W2,28);s.cyl(.16,.10,.62,0,.08,0,W1,14);s.cyl(.42,.30,.08,0,0,0,W3,18);s.cyl(.13,.19,.18,0,.77,0,0x3a5a6a,16);s.cyl(.19,.10,.16,0,.95,0,0x3a5a6a,16);s.cyl(.10,.13,.05,0,1.11,0,0x3a5a6a,16)
    for i in range(18):
        a=i*2.4;t=.30+.45*hsh(i);h=.28+.22*hsh(i+4);d=.25*hsh(i+8);T_=(math.cos(a)*t,1.14+h-d,math.sin(a)*t);s.pipe([(0,1.10,0),(math.cos(a)*t*.55,1.14+h,math.sin(a)*t*.55),T_],.007,0x55603a,4);s.ball(.055,.045,.055,*T_,[0x8a4a4a,0x9a7a52,0x7a5a3a][i%3],6,4)
        if i%2:s.sheet(lambda u,v:Vector((math.cos(a+.5)*t*.7*u-math.sin(a+.5)*(v-.5)*.09*math.sin(pi*min(1,u+.05)),1.12+h*.7*math.sin(u*2.2),math.sin(a+.5)*t*.7*u+math.cos(a+.5)*(v-.5)*.09)),4,1,0x5f6a3a,.004)
    [s.ball(.025,.005,.018,.62*hsh(i)*math.cos(i*2.4),.773,.62*hsh(i)*math.sin(i*2.4),[0x9a5a58,0xa98a62][i%2],6,3) for i in range(22)]
@part
def barricade(s):                                                             # 堵窗的家具堆：有人試過守住這裡
    lounge3(s,0x6b3f38);move(s,0,(-.45,.0,-.05),(0,.05,0),(1,1,.92));k=len(s.M);s.box(1.40,.05,.74,0,0,0,W2,.012);[s.box(.06,.68,.06,x,-.68,z,W1,.008) for x in(-.62,.62) for z in(-.30,.30)];move(s,k,(-.55,1.10,-.20),(1.25,.10,.06))
    k=len(s.M);chair(s);move(s,k,(1.05,.0,.10),(0,.6,0));k=len(s.M);chair(s);move(s,k,(1.12,.93,.02),(pi,.3,.10));s.box(.50,1.45,.42,1.42,.0,-.22,W1,.015,(0,.08,.05));s.box(.44,.42,.02,1.42,.20,.0,W2,.006,(0,.08,.05))
    [s.box(2.2-.4*hsh(i),.14,.03,-.2+.5*hsh(i+2),.62+.30*i,.36-.10*i,lerpc(0x8a6238,0x5f3f24,hsh(i+5)),.006,(-.2,.0,.16*(hsh(i+7)-.5))) for i in range(3)];cushion(s,.60,.17,.60,-.95,.46,.10,LEA,(.3,.2,.1));s.box(.9,.20,.55,.35,.50,.12,0xbdb4a0,.06,(.15,.2,.1),seg=2)
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True);D=json.load(open(OUT)) if os.path.exists(OUT) and len(sys.argv)>1 else {}
    for k,f in PARTS.items():
        if len(sys.argv)<2 or k in sys.argv[1:]:s=Part(k);f(s);D[k]=s.bake()
    json.dump(D,open(OUT,'w'),separators=(',',':'));print(len(D),'個零件',os.path.getsize(OUT)//1024,'KB')
