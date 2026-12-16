# 捏模型的共用工具：距離場（SDF）捏出身體與衣服、加上管子與薄片、算遮蔽陰影、綁到遊戲的 22 根骨頭，輸出 JSON
import bpy,bmesh,math,json,base64,os
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.join(HERE,'../../..')
LOD=float(os.environ.get('LOD','.32'))   # 面數比例：遊戲用 .32（測試規定玩家模型 6,500 面以內）；0＝完整細節，給近看用
import numpy as np
from skimage.measure import marching_cubes
pi=math.pi
src=json.load(open(os.path.join(ROOT,'assets/models/mh-male_a.json')));BONES=src['bones'];J0={k:np.array(v) for k,v in src['joints'].items()}
BI={b:i for i,b in enumerate(BONES)}
A=np.array
KIND=dict(live=17,hairc=18,dusty=19,face=20,skin=10,flesh=11,cloth=12,bone=13,hair=14,boil=15,strap=16,dark=0,eye=3)
def sn(p,f,s=0):return (np.sin(p[:,0]*f+s)+np.sin(p[:,1]*f*1.13+s*2.1)+np.sin(p[:,2]*f*.91+s*3.3)+np.sin((p[:,0]+p[:,1])*f*.7+s))/4
def hsh(i):x=math.sin(i*127.1+3.7)*43758.5453;return x-math.floor(x)
class Layer:
    def __init__(s,mat,col,k=.03,tris=1500,wr=0,wf=30):s.mat=mat;s.col=col;s.k=k;s.tris=tris;s.P=[];s.C=[];s.D=None;s.wr=wr;s.wf=wf;s.uv=None
    def cone(s,a,b,ra,rb,bone,sq=(1,1,1)):s.P.append((A(a,float),A(b,float),ra,rb,bone,A(sq,float)));return s
    def ell(s,c,r,bone):r=A(r,float);m=r.max();s.P.append((A(c,float),A(c,float),m,m,bone,r/m));return s
    def cut(s,f):s.C.append(f);return s
    def prim(s,p,q):
        a,b,ra,rb,_,sq=q;w=(p-a)/sq;ba=(b-a)/sq;L=ba@ba
        t=np.clip(w@ba/L,0,1) if L>1e-9 else np.zeros(len(p));return (np.linalg.norm(w-np.outer(t,ba),axis=1)-(ra+(rb-ra)*t))*sq.min()**.5
    def sdf(s,p):
        d=None
        for q in s.P:
            e=s.prim(p,q)
            if d is None:d=e
            else:h=np.clip(.5+.5*(d-e)/s.k,0,1);d=d*(1-h)+e*h-s.k*h*(1-h)
        if s.wr:d=d+s.wr*sn(p,s.wf,len(s.P))
        if s.D:d=d+s.D(p)
        for f in s.C:d=np.maximum(d,f(p))
        return d
BW=[.064,.058,.056,.065,.050,.043,.042]
class Cr:
    def __init__(s,name,J=None,up=None):
        s.name=name;s.J={k:v.copy() for k,v in J0.items()}
        for k,v in (J or {}).items():
            s.J[k]=A(v,float)
            if k.endswith('_l') and k[:-2]+'_r' not in J:s.J[k[:-2]+'_r']=A(v)*[-1,1,1]
        s.L=[];s.M=[];s.n=0;s.uv=None
    def layer(s,*a,**k):l=Layer(*a,**k);s.L.append(l);return l
    def nid(s):s.n+=1;return (s.n*61+13)%251+1
    # curved tapering tube: strands, claws, spikes, tentacles
    def tube(s,pts,rs,mat,col,bones,n=5,flat=1,tip=True,id=None):
        if LOD:n=max(3,round(n*.62))
        pts=[A(p,float) for p in pts];V=[];F=[];W=[];bones=bones if isinstance(bones,list) else [bones]*len(pts);up=A([.31,.2,.93])
        for i,p in enumerate(pts):
            t=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)];t/=np.linalg.norm(t)+1e-9;u=np.cross(t,up);u/=np.linalg.norm(u)+1e-9;v=np.cross(t,u)
            for j in range(n):a=2*pi*j/n;V.append(p+rs[i]*(math.cos(a)*u+math.sin(a)*v*flat));W.append(bones[i])
        for i in range(len(pts)-1):
            for j in range(n):a=i*n+j;b=i*n+(j+1)%n;F+=[(a,a+n,b),(b,a+n,b+n)]
        for c,i,fl in((0,0,0),(len(pts)-1,len(pts)-1,1)):
            V.append(pts[i]);W.append(bones[i]);q=len(V)-1
            for j in range(n):a=i*n+j;b=i*n+(j+1)%n;F.append((q,a,b) if not fl else (q,b,a))
        s.add(V,F,W,mat,col,id)
    def ball(s,c,r,mat,col,bone,m=6,n=8,id=None):
        if LOD:m=max(3,round(m*.62));n=max(4,round(n*.62))
        c=A(c,float);r=A([r]*3 if np.isscalar(r) else r,float);V=[c+[0,r[1],0]];F=[]
        for i in range(1,m):
            t=pi*i/m
            for j in range(n):a=2*pi*j/n+i*.3;V.append(c+r*[math.sin(t)*math.cos(a),math.cos(t),math.sin(t)*math.sin(a)])
        V.append(c-[0,r[1],0])
        for j in range(n):
            k=(j+1)%n;F.append((0,1+k,1+j));q=1+(m-2)*n;F.append((len(V)-1,q+j,q+k))
            for i in range(m-2):a=1+i*n;F+=[(a+j,a+k,a+n+j),(a+k,a+n+k,a+n+j)]
        s.add(V,F,[bone]*len(V),mat,col,id)
    def add(s,V,F,W,mat,col,id=None):s.M.append((A(V),F,W,mat,col,s.nid() if id is None else id,s.uv))
    # ---- shared anatomy ----
    def arm(s,l,sd,r,hand=True,off=0):
        S='_'+sd;J=s.J;g=1 if sd=='l' else -1;a,b,c=J['upperarm'+S],J['lowerarm'+S],J['hand'+S];r=[x+off for x in r]
        l.cone(J['clavicle'+S]+[g*.05,-.03,-.01],a,r[0]*1.05,r[0],'clavicle'+S);m=(a+b)/2
        l.cone(a,m+[0,.006,0],r[0],r[1],'upperarm'+S).cone(m,b,r[1],r[2],'upperarm'+S);f=b+(c-b)*.35
        l.cone(b,f,r[2],r[3],'lowerarm'+S).cone(f,c,r[3],r[4],'lowerarm'+S)
        if hand:l.cone(c,c+[g*.075,-.004,.008],r[4]*1.05,.034,'hand'+S,(1,.6,1.25))
    def fingers(s,sd,ln,r,mat,col,claw=0,ccol=0xb8a888,spread=.5,n=4,thumb=True,curl=.35):
        S='_'+sd;g=1 if sd=='l' else -1;c=s.J['hand'+S];id=s.nid()
        for i in range(n+(1 if thumb else 0)):
            th=i==n;z=(.045-i*.09/(n-1)) if not th else .05;a=(z/.045)*spread*.5 if not th else 1.0;L=ln*(1-.16*abs(i-1.2)) if not th else ln*.7
            d=A([g*math.cos(a),0,math.sin(a)]);p=c+[g*(.085 if not th else .03),-.002,z*.9];q=p+d*L*.5+[0,.012,0];e=q+d*L*.45+[0,-L*curl,0]
            s.tube([p,q,e],[r,r*.95,r*.7],mat,col,'hand'+S,5,id=id)
            if claw:
                e2=e+d*claw*.45+[0,-claw*.5,0];e3=e2+d*claw*.05+[0,-claw*.55,0];s.tube([e-(e-q)*.15,e2,e3],[r*.85,r*.6,.002],'bone',ccol,'hand'+S,4,id=id+1)
    def leg(s,l,sd,r,off=0,foot=True):
        S='_'+sd;J=s.J;a,b,c=J['thigh'+S],J['calf'+S],J['foot'+S];r=[x+off for x in r];g=1 if sd=='l' else -1
        l.cone(a+[0,.02,0],(a+b)/2,r[0],r[1],'thigh'+S).cone((a+b)/2,b,r[1],r[2],'thigh'+S);f=b+(c-b)*.35+[0,0,-.012]
        l.cone(b,f,r[2],r[3],'calf'+S).cone(f,c+[0,.03,0],r[3],r[4],'calf'+S)
        if foot:l.cone(c+[0,-.03,-.03],J['ball'+S]+[0,.03,.0],.042,.04,'foot'+S,(1.05,.85,1)).cone(J['ball'+S]+[0,.028,0],J['ball'+S]+[0,.02,.06],.04,.03,'ball'+S,(1.2,.8,1))
    def boots(s,col,sole=0x14110f,h=.2):
        for sd in'lr':
            S='_'+sd;J=s.J;c=J['foot'+S];b=J['ball'+S];l=s.layer('strap',col,.02,230);l.uv=s.uv;l.cone(c+[0,h,0],c+[0,.0,0],BW[0],BW[1],'calf'+S).cone(c+[0,-.02,-.02],b+[0,.045,0],BW[2],.048,'foot'+S,(1,.9,1)).cone(b+[0,.045,0],b+[0,.035,BW[3]],BW[4],BW[5],'ball'+S,(1.1,.85,1))
            if l.uv:l.ell(b+[0,.036,.044],[.054,.040,.050],'ball'+S)
            l.cut(lambda p,q=c[1]+h:p[:,1]-q);l.cut(lambda p:.012-p[:,1]);id=s.nid()
            s.tube([c+[0,-.07,-.075],b+[0,.004,.01],b+[0,.004,BW[3]+(.036 if l.uv else .05)]],[.05,.060,BW[6]],'dark',sole,['foot'+S,'ball'+S,'ball'+S],6,.35,id=id)
            for i in range(0 if l.uv else 3):y=c[1]+.03+i*.05;s.tube([c+[-.035,y-c[1],.056],c+[.035,y-c[1],.056]],[.007,.007],'dark',0x0e0c0b,'calf'+S,4,id=id)
    def head(s,l,r=1,jaw=.0,c=None):
        h=s.J['Head'] if c is None else A(c);l.ell(h+[0,.10,-.005],[.079*r,.096*r,.095*r],'Head').cone(h+[0,.055,.035],h+[0,.0-jaw,.052],.054*r,.037*r,'Head',(1,1,.9)).cone(s.J['neck_01']+[0,-.04,-.005],h+[0,.03,0],.052,.047,'neck_01')
        l.ell(h+[0,.078,.087],[.016,.03,.02],'Head')
    def face(s,eye=0xe8e0b0,jaw=.0,glow=True):
        h=s.J['Head'];i=s.nid()
        for g in(-1,1):s.ball(h+[g*.033,.09,.078],[.021,.018,.014],'dark',0x1a0d0c,'Head',4,6,i);s.ball(h+[g*.033,.09,.089],[.0105,.009,.006],'eye',eye,'Head',4,5,i+1)
        s.ball(h+[0,.018-jaw*.6,.084],[.027,.016+jaw*.6,.018],'dark',0x250806,'Head',4,7,i+2)
        for k in range(5):x=(k-2)*.0095;s.tube([h+[x,.033,.097],h+[x,.021,.1]],[.0048,.002],'bone',0xc9bfa0,'Head',4,id=i+3)
def seg(p,a,b):
    a,b=A(a),A(b);w=p-a;t=np.clip(w@(b-a)/((b-a)@(b-a)),0,1);return np.linalg.norm(w-np.outer(t,b-a),axis=1)
def decimate(V,F,n):
    m=bpy.data.meshes.new('m');m.from_pydata(V.tolist(),[],F.tolist());m.update();o=bpy.data.objects.new('o',m);bpy.context.collection.objects.link(o)
    sm=o.modifiers.new('s','SMOOTH');sm.iterations=2;sm.factor=.4;d=o.modifiers.new('d','DECIMATE');d.ratio=min(1,n/len(F));d.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();b=bmesh.new();b.from_mesh(e);bmesh.ops.triangulate(b,faces=b.faces);b.verts.index_update()
    V=A([v.co[:] for v in b.verts]);F=A([[v.index for v in f.verts] for f in b.faces]);b.free();bpy.data.objects.remove(o);return V,F
def bake(s,out,h=.0125):
    allP=[];allN=[];allC=[];allI=[];allW=[];allF=[];allT=[];n0=0;U=[l.sdf for l in s.L]
    def field(p):return np.min([f(p) for f in U],axis=0)
    def push(V,F,N,mat,col,id,W,uv=None):
        nonlocal n0
        ao=np.ones(len(V))
        for d in(.03,.07,.13):ao*=np.clip(field(V+N*d)/d*.6+.5,.35,1)
        c=A([col>>16&255,col>>8&255,col&255]);allP.append(V);allN.append(N);allC.append(np.repeat(c[None],len(V),0));allI.append(np.c_[np.full(len(V),id),np.full(len(V),KIND[mat]),np.clip(ao,0,1)*255]);allW.append(W);allT.append(uv(V,N) if uv else np.zeros((len(V),3)));allF.append(F+n0);n0+=len(V)
    for l in s.L:
        lo=np.min([np.minimum(q[0]-q[2]*1.3,q[1]-q[3]*1.3) for q in l.P],0)-.03;hi=np.max([np.maximum(q[0]+q[2]*1.3,q[1]+q[3]*1.3) for q in l.P],0)+.03
        ax=[np.arange(lo[i],hi[i]+h,h) for i in range(3)];g=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
        d=np.concatenate([l.sdf(c) for c in np.array_split(g,max(1,len(g)//400000))]).reshape([len(a) for a in ax])
        V,F,_,_=marching_cubes(d,0,spacing=(h,)*3);V=V+lo;F=F[:,::-1];V,F=decimate(V,F,l.tris*(LOD or 1))
        a,b_,c_=V[F[:,0]],V[F[:,1]],V[F[:,2]];fn=np.cross(b_-a,c_-a);
        e=.004;N=np.stack([l.sdf(V+np.eye(3)[i]*e)-l.sdf(V-np.eye(3)[i]*e) for i in range(3)],1)
        if (fn*N[F[:,0]]).sum()<0:F=F[:,::-1];fn=-fn
        vn=np.zeros_like(V)
        for i in range(3):np.add.at(vn,F[:,i],fn)
        vn/=np.linalg.norm(vn,axis=1,keepdims=True)+1e-9
        W=np.zeros((len(V),len(BONES)))
        for q in l.P:W[:,BI[q[4]]]=np.maximum(W[:,BI[q[4]]],np.exp(-np.maximum(l.prim(V,q),-.03)/.02))
        push(V,F,vn,l.mat,l.col,getattr(l,'id',None) or s.nid(),W,l.uv)
    for V,F,bn,mat,col,id,uv in s.M:
        V=A(V,float);F=A(F);c=V.mean(0);a,b_,c_=V[F[:,0]],V[F[:,1]],V[F[:,2]];fn=np.cross(b_-a,c_-a)
        vol=np.einsum('ij,ij->i',a-c,fn).sum()
        if vol<0:F=F[:,::-1];fn=-fn
        W=np.zeros((len(V),len(BONES)))
        for i,x in enumerate(bn):
            for b_n,w_ in (x.items() if isinstance(x,dict) else ((x,1),)):W[i,BI[b_n]]=w_
        if len(V)==8:V=V[F.reshape(-1)];N=np.repeat(fn/np.linalg.norm(fn,axis=1,keepdims=True),3,0);W=W[F.reshape(-1)];F=np.arange(len(V)).reshape(-1,3)
        else:
            N=np.zeros_like(V)
            for i in range(3):np.add.at(N,F[:,i],fn)
            N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
        push(V,F,N,mat,col,id%256,W,uv)
    P=np.concatenate(allP);N=np.concatenate(allN);C=np.concatenate(allC);I=np.concatenate(allI);W=np.concatenate(allW);Tx=np.concatenate(allT);F=np.concatenate(allF)
    ix=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,ix,1);w[w<w[:,:1]*.06]=0;w/=w.sum(1,keepdims=True);w8=np.round(w*255).astype(int);w8[:,0]+=255-w8.sum(1)
    e=lambda a,t:base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
    json.dump(dict(**({'tex':e(np.round(np.c_[Tx[:,:2]*65535,Tx[:,2]]),'<u2')} if Tx[:,2].any() else {}),name=s.name,tris=len(F),verts=len(P),joints={k:[round(float(x),4) for x in v] for k,v in s.J.items()},position=e(np.round(P*4000),'<i2'),normal=e(np.round(N*127),'i1'),color=e(C,'u1'),info=e(I,'u1'),index=e(F,'<u2'),skinIndex=e(ix,'u1'),skinWeight=e(w8,'u1')),open(out,'w'))
    print(s.name,len(F),'tris',len(P),'verts',flush=True)
