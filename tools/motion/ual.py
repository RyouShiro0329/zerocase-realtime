# 讀 Quaternius 的動作檔（glb）：每 1/30 秒一格的世界旋轉（相對 T 字站姿）與骨盆位置
import json,struct,numpy as np
T={5126:('<f4',4),5123:('<u2',2),5121:('u1',1),5122:('<i2',2),5125:('<u4',4)}; N={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}
def q2m(q):
    x,y,z,w=np.moveaxis(q/np.linalg.norm(q,axis=-1,keepdims=True),-1,0); return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(q.shape[:-1]+(3,3))
class U:
    def __init__(s,p):
        b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.b=b[20+n+8:]; s.nd=s.j['nodes']; s.par={c:i for i,x in enumerate(s.nd) for c in x.get('children',[])}
        s.name=[x.get('name') for x in s.nd]
    def acc(s,i):
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; t,z=T[a['componentType']]; k=N[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); r=np.frombuffer(s.b,t,a['count']*k,o).reshape(a['count'],k).astype(float)
        if a.get('normalized'): r/=np.iinfo(np.dtype(t)).max
        return r
    def world(s,rot,pos,F):
        W={}
        def go(i):
            if i in W: return W[i]
            x=s.nd[i]; R=rot.get(i,np.tile(np.array(x.get('rotation',[0,0,0,1]),float),(F,1))); P=pos.get(i,np.tile(np.array(x.get('translation',[0,0,0]),float),(F,1))); M=q2m(R)
            if i in s.par: A,B,k=go(s.par[i]); W[i]=(A@M,B+k*(A@P[...,None])[...,0],k*np.mean(x.get('scale',[1,1,1])))
            else: W[i]=(M,P,np.mean(x.get('scale',[1,1,1])))
            return W[i]
        for i in range(len(s.nd)): go(i)
        return W
    def anim(s,name,fps=30):
        a=[x for x in s.j['animations'] if x['name']==name][0]; ts=[s.acc(x['input'])[:,0] for x in a['samplers']]; T1=max(t[-1] for t in ts); F=int(round(T1*fps))+1; t=np.minimum(np.arange(F)/fps,T1); rot={};pos={}
        for c in a['channels']:
            k=a['samplers'][c['sampler']]; x=s.acc(k['input'])[:,0]; y=s.acc(k['output']).copy(); i=c['target']['node']; p=c['target']['path']
            if p=='scale': continue
            if p=='rotation':
                for q in range(1,len(y)):
                    if y[q]@y[q-1]<0: y[q]*=-1
            o=np.stack([np.interp(t,x,y[:,d]) for d in range(y.shape[1])],1); (rot if p=='rotation' else pos)[i]=o
        W=s.world(rot,pos,F); R=s.world({},{},1); return {s.name[i]:(W[i][0]@np.swapaxes(R[i][0],1,2),W[i][1]) for i in W},{s.name[i]:R[i][1][0] for i in R}
