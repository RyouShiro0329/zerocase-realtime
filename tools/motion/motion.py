# 把真人動作捕捉（BVH）整理成遊戲用的動作：對齊方向、找出步伐循環、多步平均、頭尾接起來、照麥琪的腿長擺腳（make.py 用）
# 來源：100STYLE（CC BY 4.0）、ACCAD Open Motion（CC BY 3.0）、Quaternius UAL（CC0，受擊、倒下、出拳）
import sys,json,base64,struct,numpy as np
import os; from bvh import *
FPS=30
BONES=["pelvis","spine_01","spine_02","spine_03","neck_01","Head","clavicle_l","upperarm_l","lowerarm_l","hand_l","clavicle_r","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","ball_l","thigh_r","calf_r","foot_r","ball_r"]
PAR=[-1,0,1,2,3,4,3,6,7,8,3,10,11,12,0,14,15,16,0,18,19,20]; ix=BONES.index
MODEL=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/../../godot/tools/pack/maggie/model.json')); J=np.array([MODEL['joints'][b] for b in BONES],float); LEG=J[ix('thigh_l'),1]-J[ix('foot_l'),1]
STYLE=dict(zip(BONES,["Hips","Chest","Chest2","Chest4","Neck","Head"]+[s+x for s in("Left","Right") for x in("Collar","Shoulder","Elbow","Wrist")]+[s+x for s in("Left","Right") for x in("Hip","Knee","Ankle","Toe")]))
ACC=dict(zip(BONES,["Hips","Spine",("Spine","Spine1"),"Spine1","Neck","Head"]+[s+x for s in("Left","Right") for x in("Shoulder","Arm","ForeArm","Hand")]+[s+x for s in("Left","Right") for x in("UpLeg","Leg","Foot","ToeBase")]))
# ---- 旋轉小工具（矩陣 ↔ 四元數 xyzw）
def m2q(M):
    M=M.reshape(-1,3,3); q=np.zeros((len(M),4)); t=np.trace(M,axis1=1,axis2=2)
    c=np.stack([M[:,0,0],M[:,1,1],M[:,2,2],t],1).argmax(1)
    for k in range(4):
        w=np.nonzero(c==k)[0]
        if not len(w): continue
        m=M[w]
        if k==3: s=np.sqrt(1+t[w])*2; q[w]=np.stack([(m[:,2,1]-m[:,1,2])/s,(m[:,0,2]-m[:,2,0])/s,(m[:,1,0]-m[:,0,1])/s,s/4],1)
        else:
            i,j,l=k,(k+1)%3,(k+2)%3; s=np.sqrt(1+m[:,i,i]-m[:,j,j]-m[:,l,l])*2; r=np.zeros((len(w),4)); r[:,i]=s/4; r[:,j]=(m[:,j,i]+m[:,i,j])/s; r[:,l]=(m[:,l,i]+m[:,i,l])/s; r[:,3]=(m[:,l,j]-m[:,j,l])/s; q[w]=r
    return q/np.linalg.norm(q,axis=1,keepdims=True)
def q2m(q):
    x,y,z,w=np.moveaxis(q/np.linalg.norm(q,axis=-1,keepdims=True),-1,0); return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(q.shape[:-1]+(3,3))
def same(q,r): return np.where((q*r).sum(-1,keepdims=True)<0,-q,q)
def mix(A,B,t):   # 兩個旋轉之間 t 成
    a=m2q(A); b=same(m2q(B),a); return q2m(a*(1-t)+b*t).reshape(A.shape)
def aa(ax,a): ax=np.array(ax,float)/np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def between(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); s=np.linalg.norm(v); return np.eye(3) if s<1e-8 else aa(v,np.arctan2(s,a@b))
# ---- 讀進來變成：每根骨頭的世界旋轉 G[幀,22,3,3]、骨盆與腳踝位置（以「腿長」為單位）
def load(path,mp,step,rng=None):
    b=B(path); f=slice(*(rng or (0,None))); R=[]
    for n in BONES:
        k=mp[n]; R.append(mix(b.R[f][:,b.i(k[0])],b.R[f][:,b.i(k[1])],.5) if isinstance(k,tuple) else b.R[f][:,b.i(k)])
    G=np.stack(R,1)[::step]; hip,kn,an=[b.i(mp[x]) for x in('thigh_l','calf_l','foot_l')]; leg=np.linalg.norm(b.off[kn])+np.linalg.norm(b.off[an])
    P=b.P[f][::step]/leg; foot=np.stack([P[:,b.i(mp['foot_l'])],P[:,b.i(mp['foot_r'])]],1); ball=np.stack([P[:,b.i(mp['ball_l'])],P[:,b.i(mp['ball_r'])]],1)
    fl=np.percentile(ball[:,:,1],3); rest=np.linalg.norm(b.off[b.i(mp['ball_l'])]/leg*[0,1,0]); 
    hm=(P[:,b.i(mp['thigh_l'])]+P[:,b.i(mp['thigh_r'])])/2   # 兩腿根的中間
    return dict(G=G,hip=hm-[0,fl,0],foot=foot-[0,fl,0],ball=ball-[0,fl,0],drop=rest)
def turn(c,a):
    Y=rot('Y',np.array(a)); c['G']=Y@c['G']
    for k in('hip','foot','ball'): c[k]=c[k]@Y.T
    return c
def cut(c,a,b): return {k:(v[a:b].copy() if isinstance(v,np.ndarray) else v) for k,v in c.items()}
def heading(c): f=c['G'][:,0]@np.array([0,0,1.]); f=f.mean(0); return np.arctan2(f[0],f[2])
def cycles(c,lo,hi):   # 左腳伸到最前面的時刻，連續兩次之間就是一個循環
    v=c['hip'][-1]-c['hip'][0]; d=np.array([v[0],0,v[2]])/np.hypot(v[0],v[2]); x=(c['foot'][:,0]-c['hip'])@d; x=np.convolve(x,[.25,.5,.25],'same'); k=[i for i in range(2,len(x)-2) if x[i]==x[i-2:i+3].max() and x[i]>x.mean()]
    o=[]
    for i in k:
        if o and i-o[-1]<lo: 
            if x[i]>x[o[-1]]: o[-1]=i
        else: o.append(i)
    return [(a,b) for a,b in zip(o,o[1:]) if lo<=b-a<=hi]
def resample(c,n):   # 一個循環變成 n 格（最後一格＝第一格，不輸出）
    m=len(c['G'])-1; t=np.arange(n+1)/n*m; i=np.minimum(t.astype(int),m-1); f=(t-i); o=dict(drop=c['drop'])
    q=m2q(c['G']).reshape(m+1,22,4); a=q[i]; b=same(q[i+1],a); o['G']=q2m(a*(1-f)[:,None,None]+b*f[:,None,None])
    for k in('hip','foot','ball'): sh=(slice(None),)+(None,)*(c[k].ndim-1); o[k]=c[k][i]*(1-f)[sh]+c[k][i+1]*f[sh]
    return o
def inplace(c,vel):   # 拿掉往前走的份：骨盆留在原地，腳相對骨盆
    n=len(c['G'])-1; t=np.arange(n+1)/n; adv=(c['hip'][-1]-c['hip'][0])*[1,0,1]; base=c['hip'][0]*[1,0,1]
    c['adv']=np.linalg.norm(adv); mv=base+t[:,None]*adv; c['hip']=c['hip']-mv; c['foot']=c['foot']-mv[:,None]; c['ball']=c['ball']-mv[:,None]
    m=c['hip'][:-1].mean(0)*[1,0,1]; c['hip']-=m; c['foot']-=m; c['ball']-=m; return c
def close(c):   # 頭尾差多少，平均分到整個循環
    n=len(c['G'])-1; t=np.arange(n+1)/n
    for k in('hip','foot','ball'): e=c[k][-1]-c[k][0]; c[k]=c[k]-(t-.5)[(slice(None),)+(None,)*(c[k].ndim-1)]*e
    for j in range(22):
        E=c['G'][0,j]@c['G'][-1,j].T; q=m2q(E)[0]; q=q if q[3]>=0 else -q; a=2*np.arccos(np.clip(q[3],-1,1)); ax=q[:3] if np.linalg.norm(q[:3])>1e-9 else np.array([1,0,0.])
        for i in range(n+1): c['G'][i,j]=aa(ax,a*(t[i]-.5))@c['G'][i,j]
    return c
def gait(path,mp,step,n,rng=None,lo=10,hi=60,pick=6,straight=.12):
    c=load(path,mp,step,rng); L=[]
    for a,b in cycles(c,lo,hi):
        s=cut(c,a,b+1); v=s['hip'][-1]-s['hip'][0]; h=np.arctan2(v[0],v[2]); hs=np.unwrap([np.arctan2(*(x@np.array([0,0,1.]))[[0,2]]) for x in s['G'][:,0]]); bend=abs(hs[-1]-hs[0])
        if bend>straight: continue
        s=turn(s,-h); s['T']=(b-a)/FPS; L.append((bend,s))
    if not L: raise SystemExit('沒有直走的循環 '+path)
    T=np.median([s['T'] for _,s in L]); L=sorted(L,key=lambda x:x[0]+abs(x[1]['T']/T-1))[:pick]; S_=[inplace(resample(s,n),0) for _,s in L]
    q0=m2q(S_[0]['G']).reshape(n+1,22,4); o=dict(G=q2m(sum(same(m2q(s['G']).reshape(n+1,22,4),q0) for s in S_)),drop=S_[0]['drop'])
    for k in('hip','foot','ball'): o[k]=sum(s[k] for s in S_)/len(S_)
    o=close(o); o['step']=np.mean([s['adv'] for s in S_])/2; o['T']=np.mean([s['T'] for _,s in L]); print(path.split('/')[-1],'用',len(S_),'個循環，一步',round(o['step']*LEG,2),'公尺，一秒',round(2/o['T'],2),'步'); return o
def still(path,mp,step,a,n,blend=20):   # 站著：取一段，尾巴混回開頭
    c=load(path,mp,step,(a*step,(a+n+blend)*step)); c=turn(c,-heading(c)); m=c['hip'].mean(0)*[1,0,1]
    for k in('hip','foot','ball'): c[k]=c[k]-m
    o=cut(c,0,n+1)
    w=np.clip((np.arange(n+1)-(n-blend))/blend,0,1); w=w*w*(3-2*w); G0=o['G'][0]
    q=m2q(o['G']).reshape(n+1,22,4); r=same(np.broadcast_to(m2q(G0),q.shape),q); o['G']=q2m(q*(1-w)[:,None,None]+r*w[:,None,None])
    for k in('hip','foot','ball'): sh=(slice(None),)+(None,)*(o[k].ndim-1); o[k]=o[k]*(1-w)[sh]+o[k][0]*w[sh]
    o['foot'][:]=o['foot'].mean(0); o['foot'][...,1]=o['foot'][...,1].min(); return o
SW=[ix(b[:-1]+{'l':'r','r':'l'}[b[-1]]) if b[-2:] in('_l','_r') else i for i,b in enumerate(BONES)]; FL=np.diag([-1,1,1.])
def even(c):   # 左右對稱：左半個循環和鏡射的右半個循環平均
    n=len(c['G'])-1; h=n//2; r=(np.arange(n)+h)%n; a=c['G'][:n]; b=FL@a[r][:,SW]@FL; qa=m2q(a).reshape(n,22,4); G=q2m(qa+same(m2q(b).reshape(n,22,4),qa)); o=dict(c); o['G']=np.concatenate([G,G[:1]])
    for k in('hip','foot','ball'):
        x=c[k][:n]; y=x[r]*[-1,1,1]; y=y[:,::-1] if y.ndim==3 else y; x=(x+y)/2; o[k]=np.concatenate([x,x[:1]])
    return o
# ---- 套到麥琪的骨架：骨盆高度照腿長，兩腳用 IK 踩在該踩的地方
def dress(c,low=0.,lean=0.,head=0.,wide=1.,stride=1.,arm=0.,ground=True,flat=False):
    G=c['G'].copy(); n=len(G); hip=c['hip']*LEG; foot=c['foot']*LEG; hip=hip-[0,low,0]; foot=foot*[wide,1,1]; m=foot.mean((0,1))[2]; foot[...,2]=(foot[...,2]-0*m)*stride
    ank=J[ix('foot_l'),1]; base=c['drop']*LEG; foot[...,1]+=ank-base   # 麥琪的靴子比較高：腳踝離地照她的
    w=[(ix(k),t) for k,t in(('spine_01',.35),('spine_02',.7),('spine_03',1.),('clavicle_l',1.),('clavicle_r',1.),('neck_01',.6))]
    for j,t in w: G[:,j]=aa([1,0,0],lean*t)@G[:,j]
    for j in(7,8,9,11,12,13): G[:,j]=aa([1,0,0],arm)@G[:,j]
    for j,t in((4,.4),(5,1.)): G[:,j]=aa([1,0,0],head*t)@G[:,j]
    fe=G[:,[ix('foot_l'),ix('foot_r')]]; ba=foot+(fe@(J[ix('ball_l')]-J[ix('foot_l')])[:,None])[...,0]; he=foot+(fe@np.array([0,-J[ix('foot_l'),1],-.05])[:,None])[...,0]; low1=np.percentile(np.minimum(ba[...,1]-J[ix('ball_l'),1],he[...,1]),1)
    if flat: G[:,[ix('foot_l'),ix('foot_r')]]=rot('Y',np.arctan2(fe[...,0,2],fe[...,2,2])); G[:,[ix('ball_l'),ix('ball_r')]]=G[:,[ix('foot_l'),ix('foot_r')]]; low1=(foot[...,1]-J[ix('foot_l'),1]).min()
    if ground: foot[...,1]-=low1; hip=hip-[0,low1,0]
    pel=np.zeros((n,3)); mid=(J[ix('thigh_l')]+J[ix('thigh_r')])/2-J[0]
    for i in range(n):
        pel[i]=hip[i]-G[i,0]@mid
        for s,side in enumerate('lr'):
            th,ca,fo=ix('thigh_'+side),ix('calf_'+side),ix('foot_'+side); a=pel[i]+G[i,0]@(J[th]-J[0]); u=J[ca]-J[th]; l=J[fo]-J[ca]; L1,L2=np.linalg.norm(u),np.linalg.norm(l)
            t=foot[i,s].copy(); d=t-a; D=np.linalg.norm(d); D2=min(D,(L1+L2)*.998); v=d/D; t=a+v*D2
            k=(L1*L1-L2*L2+D2*D2)/(2*D2); pole=G[i,th]@u/L1+0; kd=(a+G[i,th]@u)-a; fw=G[i,ca]@np.array([0,0,1.]); p=kd-v*(kd@v); p=p/ (np.linalg.norm(p)+1e-9)*.4*np.linalg.norm(p)/L1*4+ (fw-v*(fw@v)); p/=np.linalg.norm(p)
            knee=a+v*k+p*np.sqrt(max(0,L1*L1-k*k)); G[i,th]=between(G[i,th]@u,knee-a)@G[i,th]; G[i,ca]=between(G[i,ca]@l,t-knee)@G[i,ca]
    return dict(G=G,pel=pel,step=c.get('step',0)*LEG*stride,T=c.get('T',n/FPS))
def fk(c):
    n=len(c['G']); P=np.zeros((n,22,3)); P[:,0]=c['pel']
    for j in range(1,22): p=PAR[j]; P[:,j]=P[:,p]+(c['G'][:,p]@(J[j]-J[p])[:,None])[...,0]
    return P
def pack(c,loop):
    G=c['G']; loc=G.copy()
    for j in range(1,22): loc[:,j]=np.swapaxes(G[:,PAR[j]],1,2)@G[:,j]
    q=m2q(loc).reshape(len(G),22,4)
    for i in range(1,len(q)): q[i]=same(q[i],q[i-1])
    return dict(n=len(G),loop=loop,rot=base64.b64encode(np.round(q*32767).astype('<i2').tobytes()).decode(),pos=base64.b64encode(np.round((c['pel'])*10000).astype('<i2').tobytes()).decode(),step=round(float(c['step']),3))
