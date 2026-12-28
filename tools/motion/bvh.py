# 讀 BVH 動作檔：每一格每個關節的世界旋轉與位置
import numpy as np,re
def rot(ax,a):
    c,s=np.cos(a),np.sin(a); o,z=np.ones_like(a),np.zeros_like(a)
    m={'X':[o,z,z,z,c,-s,z,s,c],'Y':[c,z,s,z,o,z,-s,z,c],'Z':[c,-s,z,s,c,z,z,z,o]}[ax]; return np.stack(m,-1).reshape(a.shape+(3,3))
class B:
    def __init__(s,p):
        t=open(p).read(); h,m=t.split('MOTION'); s.n=[];s.par=[];s.off=[];s.ch=[];st=[];cur=None
        for l in h.splitlines():
            w=l.split()
            if not w: continue
            if w[0] in('ROOT','JOINT'): s.par.append(st[-1] if st else -1); s.n.append(w[1]); s.off.append(None); s.ch.append([]); cur=len(s.n)-1
            elif w[0]=='End': s.par.append(st[-1]); s.n.append(s.n[st[-1]]+'_end'); s.off.append(None); s.ch.append([]); cur=len(s.n)-1
            elif w[0]=='{': st.append(cur)
            elif w[0]=='}': st.pop()
            elif w[0]=='OFFSET': s.off[cur]=np.array(w[1:4],float)
            elif w[0]=='CHANNELS': s.ch[cur]=w[2:]
        L=m.strip().splitlines(); s.d=np.array([x.split() for x in L[2:] if x.strip()],float); s.off=np.array(s.off)
        F=len(s.d); s.R=np.zeros((F,len(s.n),3,3)); s.P=np.zeros((F,len(s.n),3)); k=0
        for i in range(len(s.n)):
            r=np.tile(np.eye(3),(F,1,1)); p=np.tile(s.off[i],(F,1))
            for c in s.ch[i]:
                v=s.d[:,k]; k+=1
                if c.endswith('position'): p[:,'XYZ'.index(c[0])]=v+(0 if s.par[i]<0 else s.off[i]['XYZ'.index(c[0])]*0)
                else: r=r@rot(c[0],np.radians(v))
            if s.par[i]<0: s.R[:,i]=r; s.P[:,i]=p
            else: q=s.par[i]; s.R[:,i]=s.R[:,q]@r; s.P[:,i]=s.P[:,q]+(s.R[:,q]@s.off[i][:,None])[...,0]
    def i(s,n): return s.n.index(n)
