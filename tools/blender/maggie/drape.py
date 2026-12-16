# 把三視圖的布料細節對應到模型：每個部位用「模型高度→圖上高度」和「圖上每一列的左右邊界」去貼
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
A=np.array
R_=dict(base=105,cF=313,cB=1227,gain=1.06)      # 圖上正面、背面的中心
def atlas(ref,out):                        # 正面、背面各 512 格寬；人物以外的地方用最近的布料色補滿，邊緣才不會透出底色
    a=np.asarray(Image.open(ref).convert('RGBA')).astype(float);o=np.zeros((1024,1024,3))
    for i,c in enumerate((R_['cF'],R_['cB'])):
        p=a[:,c-256:c+256];al=p[...,3]>250;ix=distance_transform_edt(~al,return_distances=False,return_indices=True);o[:,i*512:i*512+512]=p[ix[0],ix[1],:3]
    Image.fromarray((np.clip(o/255*R_['gain'],0,1)*255).astype('u1')).save(out,quality=86)
def tab(T,y):T=sorted(T);return A([np.interp(y,[t[0] for t in T],[t[i] for t in T]) for i in range(1,len(T[0]))])
def ext(x,y,dy):                          # left and right edge of the part at each vertex's height
    lo=np.empty(len(x));hi=np.empty(len(x))
    for i in range(len(x)):m=np.abs(y-y[i])<dy;lo[i]=x[m].min();hi[i]=x[m].max()
    return lo,hi
class Drape:
    def __init__(s):s.r=R_
    def pack(s,X,y,w):                    # display column, reference row -> atlas
        u=X/2+s.r['base']-s.r['cF'];return np.c_[np.clip((u+256)/1024,.002,.498),np.clip((y+.5)/1024,0,1),np.broadcast_to(w,len(X))]
    def fit(s,ymap,rows,w=1,inset=.05,dy=.03,own=True,half=None,wf=None):
        def f(V,N):
            x,y=V[:,0],V[:,1];yr=tab(ymap,y)[0];L,R=tab(rows,yr)
            if half is not None:q=np.clip(x/half,-1,1)*.5+.5
            else:lo,hi=ext(x,y,dy);q=(x-lo)/np.maximum(hi-lo,1e-4)
            q=inset+(1-2*inset)*q;return s.pack(L+(R-L)*q,yr,w if wf is None else wf(yr))
        return f
    def legs(s,ymap,rl,rr,w=1,inset=.06,dy=.03,wf=None,split=0):
        def f(V,N):
            o=np.zeros((len(V),3))
            for m,rows in((V[:,0]<split,rl),(V[:,0]>=split,rr)):
                if m.any():o[m]=s.fit(ymap,rows,w,inset,dy,wf=wf)(V[m],None)
            return o
        return f
    def arm(s,xs,ys,y0,r,rl,rr,w=1,inset=.06):   # T pose arm: distance along x -> row, upper edge -> outer edge of the hanging arm
        def f(V,N):
            yr=np.interp(np.abs(V[:,0]),xs,ys);q=np.clip((V[:,1]-y0)/r,-1,1)*(.5-inset)+.5;o=np.zeros((len(V),3))
            for m,rows,g in((V[:,0]<0,rl,-1),(V[:,0]>=0,rr,1)):
                if m.any():L,R=tab(rows,yr[m]);a=q[m] if g>0 else 1-q[m];o[m]=s.pack(L+(R-L)*a,yr[m],w)
            return o
        return f
    def box(s,X0,X1,y0,y1):              # one flat picture on a box, whichever way its faces look
        def f(V,N):
            a=(V[:,1]-V[:,1].min())/np.ptp(V[:,1]);d=V[:,0]*np.abs(N[:,2])-V[:,2]*N[:,0];d=(d-d.min())/max(np.ptp(d),1e-5);return s.pack(X0+(X1-X0)*d,y1+(y0-y1)*a,2)
        return f
    def mix(s,fa,fb,xs):                 # fb beyond the shoulder, fa inside
        def f(V,N):
            m=np.abs(V[:,0])>xs;o=np.zeros((len(V),3))
            if (~m).any():o[~m]=fa(V[~m],None)
            if m.any():o[m]=fb(V[m],None)
            return o
        return f
