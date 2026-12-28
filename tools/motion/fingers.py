# 替麥琪的手加上手指骨頭：沿著手的表面量「離哪根指尖最近」分出五指，再分兩節。python fingers.py 原檔 輸出
import json,base64,numpy as np,sys
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import dijkstra
B22=["pelvis","spine_01","spine_02","spine_03","neck_01","Head","clavicle_l","upperarm_l","lowerarm_l","hand_l","clavicle_r","upperarm_r","lowerarm_r","hand_r","thigh_l","calf_l","foot_l","ball_l","thigh_r","calf_r","foot_r","ball_r"]
m=json.load(open(sys.argv[1])); n=m['verts']; D=lambda k,t:np.frombuffer(base64.b64decode(m[k]),t)
V=D('position','<i2').reshape(n,3)/16000; I=D('skinIndex','u1').reshape(n,4).astype(int).copy(); W=D('skinWeight','u1').reshape(n,4)/255.; Bn=np.array(m['binds'][:22]); F=D('index','<u2').reshape(-1,3).astype(int)
T=np.zeros((n,3))
for k in range(4): b=Bn[I[:,k]]; T+=W[:,k:k+1]*((b[:,:9].reshape(-1,3,3)@V[:,:,None])[...,0]+b[:,9:])
key=np.unique((T*20000).round().astype(int),axis=0,return_inverse=True)[1].ravel(); K=key.max()+1; Q=np.zeros((K,3)); Q[key]=T
e=key[np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]])]; e=e[e[:,0]!=e[:,1]]; L=np.linalg.norm(Q[e[:,0]]-Q[e[:,1]],axis=1); A=coo_matrix((L,(e[:,0],e[:,1])),(K,K)).tocsr()
NAMES=['index','middle','ring','pinky','thumb']; Z=[.025,.007,-.008,-.024]
new=[]; WN=np.zeros((n,42)); 
for k in range(4): np.add.at(WN,(np.arange(n),I[:,k]),W[:,k])
sm=lambda x,a,b:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1)); nr=lambda v:np.array(v)/np.linalg.norm(v); names=list(B22)
for s,h,side in((1,9,'l'),(-1,13,'r')):
    j=np.array(m['joints']['hand_'+side]); P=(Q-j)*[s,1,1]; hw=np.zeros(K); hw[key]=WN[:,h]; q=(hw>.3)&(P[:,0]>0)
    seeds=[]
    for z in Z: c=np.nonzero(q&(np.abs(P[:,2]-z)<.009)&(P[:,0]>.078))[0]; seeds.append(c[np.argmin(np.linalg.norm(P[c]-[.09,-.062,z],axis=1))])
    c=np.nonzero(q&(P[:,2]>.02)&(P[:,0]<.085))[0]; seeds.append(c[np.argmin(np.linalg.norm(P[c]-[.075,-.068,.045],axis=1))])
    d=dijkstra(A,indices=seeds,limit=.3); lab=np.where(d[4]<d[:4].min(0),4,np.digitize(-P[:,2],[-.016,.0005,.0165])); d[:4]=d[:4].min(0); print(side,'指尖',P[seeds].round(3).tolist())
    for f,nm in enumerate(NAMES):
        i1=len(names); names+=[f'{nm}_01_{side}',f'{nm}_02_{side}']
        if nm=='thumb': p1,p2,p3=np.array([.034,-.010,.030]),np.array([.057,-.040,.040]),np.array([.075,-.065,.043])
        else: z=Z[f]; b=-.006 if nm=='pinky' else 0.; p1,p2,p3=np.array([.082+b,.002,z*.92]),np.array([.112+b*1.5,-.022,z]),np.array([.098+b,-.052,z])
        me=q&(lab==f)&np.isfinite(d[f]); w1=np.where(me,sm((P-p1)@nr(p2-p1),-.010,.012),0); w2=np.where(me,sm((P-p2)@nr(nr(p3-p2)+.35*nr(p2-p1)),-.008,.009),0); w2=np.minimum(w1,w2)
        g=WN[:,h].copy(); hh=hw>.0; WN[:,i1]=g*0
        a1=(w1-w2)[key]; a2=w2[key]; WN[:,i1]=a1; WN[:,i1+1]=a2
        for x,p in((i1,p1),(i1+1,p2)): m['joints'][names[x]]=[round(float(v),5) for v in (j+p*[s,1,1])]; new.append(m['binds'][h])
        print('  ',nm,int(me.sum()),'點')
    fg=WN[:,22+(0 if side=='l' else 10):32+(0 if side=='l' else 10)]
    t=fg.sum(1); t=np.minimum(t,1); base=WN[:,h].copy(); fg*=base[:,None]; WN[:,h]=base*(1-t)
o=np.argsort(-WN,1)[:,:4]; w=np.take_along_axis(WN,o,1); w/=w.sum(1,keepdims=True); b=np.floor(w*255).astype(int); b[:,0]+=255-b.sum(1); o[b==0]=0
m['skinIndex']=base64.b64encode(o.astype('u1').tobytes()).decode(); m['skinWeight']=base64.b64encode(b.astype('u1').tobytes()).decode(); m['binds']=m['binds'][:22]+new
json.dump(m,open(sys.argv[2],'w'),separators=(',',':')); print(len(names),'根骨頭',len(m['binds']))
