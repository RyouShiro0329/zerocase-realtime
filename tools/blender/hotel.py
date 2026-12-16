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
    from skimage.measure import marching_cubes
    for l in G:
        a=np.min([np.minimum(q[0]-q[2]*1.3,q[1]-q[3]*1.3) for q in l.P],0)-.03;z=np.max([np.maximum(q[0]+q[2]*1.3,q[1]+q[3]*1.3) for q in l.P],0)+.03;q=.016;ax=[np.arange(a[i],z[i]+q,q) for i in range(3)]
        g=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3);v,f,_,_=marching_cubes(l.sdf(g).reshape([len(t) for t in ax]),0,spacing=(q,)*3);v,f=lib.decimate(v+a,f[:,::-1],l.tris)
        n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])
        if np.einsum('ij,ij->',v[f[:,0]]-v.mean(0),n)<0:f=f[:,::-1]
        s.M.append(([Vector(p) for p in v],f.tolist(),l.col,True,.04))
    s.box(.10,.012,.07,.02,.235,.34,BLOOD,0)
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True);D=json.load(open(OUT)) if os.path.exists(OUT) and len(sys.argv)>1 else {}
    for k,f in PARTS.items():
        if len(sys.argv)<2 or k in sys.argv[1:]:s=Part(k);f(s);D[k]=s.bake()
    json.dump(D,open(OUT,'w'),separators=(',',':'));print(len(D),'個零件',os.path.getsize(OUT)//1024,'KB')
