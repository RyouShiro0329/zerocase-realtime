# 麥琪的頭：頭型逐層放樣、五官畫成貼圖、頭髮用有寬度的髮束
from lib import *
from PIL import Image,ImageDraw,ImageFilter
U=.000512                                   # one pixel of the enlarged reference, in metres
CH=1.535                                    # chin height
def smooth(xs,ys,x):                        # monotone-ish cubic through the control rows
    xs=A(xs,float);ys=A(ys,float);d=np.gradient(ys,xs);i=int(np.clip(np.searchsorted(xs,x)-1,0,len(xs)-2));h=xs[i+1]-xs[i];t=(x-xs[i])/h
    return (2*t**3-3*t*t+1)*ys[i]+(t**3-2*t*t+t)*h*d[i]+(-2*t**3+3*t*t)*ys[i+1]+(t**3-t*t)*h*d[i+1]
def skull(s,T,nose,col,hair,ny=30,nu=32):
    if LOD:ny,nu=16,18
    Y=A([r[0] for r in T]);W,F_,B_=[[r[i] for r in T] for i in(1,2,3)]
    ys=np.concatenate([np.linspace(Y[0],1.64,ny*2//3,endpoint=False),np.linspace(1.64,Y[-1]-.001,ny//3)]);V=[];F=[]
    for y in ys:
        w=max(.002,smooth(Y,W,y));zf=smooth(Y,F_,y);zb=smooth(Y,B_,y);zc=zb+(zf-zb)*.42
        for j in range(nu):
            q=j/nu*2-1;a=pi*(abs(q)**1.25)*np.sign(q);sn_,cs=math.sin(a),math.cos(a);e=.86 if cs>0 else 1
            x=w*np.sign(sn_)*abs(sn_)**e;z=zc+(zf-zc if cs>0 else zc-zb)*np.sign(cs)*abs(cs)**e
            if cs>0:
                t=np.clip((1.628-y)/(1.628-nose[1]),0,1.6);h=nose[0]*(t**1.6 if t<=1 else max(0,1-(t-1)/.22));z+=h*math.exp(-(x/(nose[2]*(.75+.5*min(t,1))))**2)
                for g in(-1,1):z-=.0035*math.exp(-((x-g*.036)/.017)**2-((y-1.617)/.012)**2)
                z+=.0022*math.exp(-(x/.014)**2-((y-nose[3])/.0055)**2)
            V.append([x,y,z])
    n=len(ys)
    for i in range(n-1):
        for j in range(nu):a=i*nu+j;b=i*nu+(j+1)%nu;F+=[(a,a+nu,b),(b,a+nu,b+nu)]
    for r in(0,n-1):
        V.append(np.mean(V[r*nu:r*nu+nu],0));q=len(V)-1
        for j in range(nu):a=r*nu+j;b=r*nu+(j+1)%nu;F.append((q,a,b) if r==0 else (q,b,a))
    s.add(V,F,['Head']*len(V),'face',col,200)
    K=A(V);c=A([0,1.65,-.005]);o=K-c;o/=np.linalg.norm(o,axis=1,keepdims=True);hl=np.where(K[:,2]>.0,1.706-1.9*np.clip(np.abs(K[:,0])-.040,0,1),1.632);ok=K[:,1]>hl   # painted-on hairline so no scalp shows between locks
    G=[f for f in F if all(ok[i] for i in f)];u=sorted({i for f in G for i in f});m={v:i for i,v in enumerate(u)};s.add(K[u]+o[u]*.0035,[tuple(m[i] for i in f) for f in G],['Head']*len(u),'hairc',hair,100)
def ear(s,g,x,y,z,col,dark):
    s.ball([g*x,y,z],[.0085,.026,.0155],'live',col,'Head',7,9,202);s.ball([g*(x+.0055),y+.002,z+.003],[.0045,.0165,.0085],'live',dark,'Head',5,8,202);s.ball([g*(x+.001),y-.018,z+.004],[.0075,.0085,.008],'live',col,'Head',4,7,202)
def hw(p):                                  # long hair follows the head, then the back
    S=[(1.50,'Head'),(1.36,'spine_03'),(1.20,'spine_02'),(1.05,'spine_01')];y=p[1]
    if y>=S[0][0]:return {'Head':1}
    for(a,b),(c,d) in zip(S,S[1:]):
        if y>=c:t=(y-c)/(a-c);return {b:t+1e-4,d:1-t+1e-4}
    return {'spine_01':1}
def crv(P,n):                               # Catmull-Rom
    P=A(P,float);P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]);o=[]
    for i in range(n+1):
        t=i/n*(len(P)-3);k=min(int(t),len(P)-4);t-=k;a,b,c,d=P[k:k+4];o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return A(o)
def lock(s,P,w,col,id,n=7,ctr=(0,1.64,-.005),th=.34,tip=.04,root=.55,tw=0,peak=.45):
    if LOD and w<.009:return                  # 遊戲鏡頭距離看不到的細髮絲
    K=[(-1,0),(-.5,.8),(0,1.1),(.5,.8),(1,0),(0,-.55)]
    if LOD:n=max(3,round(n*.5));K=[(-1,0),(0,1.0),(1,0)]
    Q=crv(P,n);V=[];F=[];W=[];O=[];T_=[];m=len(K)
    for i,p in enumerate(Q):
        t=Q[min(i+1,n)]-Q[max(i-1,0)];t/=np.linalg.norm(t)+1e-9;c=A(ctr,float);c=A([0,min(c[1],p[1]),c[2] if p[1]>1.5 else -.02]);o=p-c;o-=t*(o@t);o/=np.linalg.norm(o)+1e-9;sd=np.cross(t,o)
        if tw:a=tw*i/n;o,sd=o*math.cos(a)+sd*math.sin(a),sd*math.cos(a)-o*math.sin(a)
        u=i/n;r=w*(root+(1-root)*min(1,u/peak)) if u<peak else w*(tip+(1-tip)*(1-((u-peak)/(1-peak))**1.7))
        for a,b in K:V.append(p+sd*a*r+o*b*r*th);W.append(hw(p));O.append(o+sd*a*(.12 if LOD else .35));T_.append((a*.5+.5,u))
    for i in range(n):
        for j in range(m):a=i*m+j;b=i*m+(j+1)%m;F+=[(a,a+m,b),(b,a+m,b+m)]
    for r in(0,n):
        V.append(Q[r]);W.append(hw(Q[r]));O.append(O[r*m+m//2]);T_.append((.5,r/n));q=len(V)-1
        for j in range(m):a=r*m+j;b=r*m+(j+1)%m;F.append((q,a,b) if r==0 else (q,b,a))
    O=A(O);T_=A(T_)
    def uv(V_,N):
        N[:]=N*(.12 if LOD else .5)+O*.62;N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9;return np.c_[T_,np.full(len(T_),4.)]
    s.uv=uv;s.add(V,F,W,'hairc',col,id);s.uv=None
def sk(C,R,a,t,l=0):                        # point on the scalp: azimuth a (0 = front), polar t (0 = crown), lift l; hangs straight below the ears
    C=A(C,float);R=A(R,float);q=min(t,pi/2+.12);p=C+A([math.sin(q)*math.sin(a),math.cos(q),math.sin(q)*math.cos(a)])*(R+l)
    if t>q:p[1]-=(t-q)*R[1]
    return p
# ---------- painted faces (coordinates are those of the enlarged three-view, centre cx, chin cy) ----------
S_=6;N=256
REF=os.path.join(HERE,'ref.webp')
class Face:
    def __init__(f,skin,cx,cy):f.cx=cx;f.cy=cy;f.sz=int(.2/U);f.im=Image.new('RGB',(f.sz*S_,f.sz*S_),skin);f.o=(cx-f.sz/2,cy-(.2-(CH-1.52))/U)
    def ref(f,k,P,blur=5,al=1):               # skin shading, nose and mouth taken from the three-view itself
        x0,y0=310-85,25;im=Image.open(REF).convert('RGBA');bg=Image.new('RGBA',im.size,(233,230,223,255));bg.alpha_composite(im);r=170/600;s=r/S_
        w=bg.convert('RGB').transform(f.im.size,Image.AFFINE,(s,0,f.o[0]*r+x0,0,s,f.o[1]*r+y0),Image.BICUBIC).filter(ImageFilter.UnsharpMask(8,120,0))
        m=Image.new('L',f.im.size,0);ImageDraw.Draw(m).polygon(f.q(P),fill=255);m=m.filter(ImageFilter.GaussianBlur(blur*S_));f.im.paste(w,(0,0),m.point(lambda v:int(v*al)))
    def q(f,P):return [((x-f.o[0])*S_,(y-f.o[1])*S_) for x,y in P]
    def lay(f,draw,col,blur=0,al=1):
        m=Image.new('L',f.im.size,0);draw(ImageDraw.Draw(m));m=m.filter(ImageFilter.GaussianBlur(blur*S_)) if blur else m;f.im.paste(col,(0,0),m.point(lambda v:int(v*al)))
    def poly(f,P,col,blur=0,al=1):f.lay(lambda d:d.polygon(f.q(P),fill=255),col,blur,al)
    def ell(f,x,y,a,b,col,blur=0,al=1,clip=None):
        def dr(d):d.ellipse(f.q([(x-a,y-b)])+f.q([(x+a,y+b)]),fill=255)
        if clip is None:return f.lay(dr,col,blur,al)
        m=Image.new('L',f.im.size,0);dr(ImageDraw.Draw(m));k=Image.new('L',f.im.size,0);ImageDraw.Draw(k).polygon(f.q(clip),fill=255);z=Image.new('L',f.im.size,0);z.paste(m,(0,0),k);f.im.paste(col,(0,0),z.point(lambda v:int(v*al)))
    def line(f,P,w,col,blur=0,al=1):        # tapered stroke
        P=crv([(x,y,0) for x,y in P],24)[:,:2];W=np.interp(np.linspace(0,1,25),np.linspace(0,1,len(w)),w)
        def dr(d):
            for (x,y),r in zip(crv(np.c_[P,W],90),[0]*91) if False else [((p[0],p[1]),0) for p in crv(np.c_[P,W],4)]:pass
            for p in crv(np.c_[P,W],160):r=max(.3,p[2]/2);d.ellipse(f.q([(p[0]-r,p[1]-r)])+f.q([(p[0]+r,p[1]+r)]),fill=255)
        f.lay(dr,col,blur,al)
    def out(f,path):f.im.resize((N,N),Image.LANCZOS).save(path,quality=92)
def eye(f,g,cx,E,iris,c,lash,scale=1,sharp=False):           # one finished eye: shadowed white, layered iris, lights
    X=lambda x:cx+g*x;ix,iy,ia,ib=iris
    P=[(X(x),y) for x,y in E];f.poly(P,c['white']);top=sorted(E,key=lambda p:p[1])[0][1]
    f.ell(X(ix),top+2,44,10,c['whsh'],3,.85,clip=P)
    f.ell(X(ix),iy,ia,ib,c['rim'],clip=P);f.ell(X(ix),iy+1,ia-3,ib-3,c['mid'],clip=P);f.ell(X(ix),iy+ib*.42,ia*.72,ib*.50,c['lit'],2,.95,clip=P);f.ell(X(ix),iy+ib*.60,ia*.42,ib*.26,c['glow'],1.5,.95,clip=P)
    f.ell(X(ix),iy-ib*.72,ia,ib*.50,c['rim'],3,.75,clip=P);f.ell(X(ix),iy-1,ia*.36,ib*.42,c['pup'],clip=P)
    for k in range(9):a=pi*(.12+.095*k);f.line([(X(ix)+math.cos(a)*ia*.42,iy+math.sin(a)*ib*.42),(X(ix)+math.cos(a)*ia*.78,iy+math.sin(a)*ib*.80)],[1.2,1.0],c['ray'],0,.55)
    f.ell(cx+g*ix-ia*.36,iy-ib*.40,ia*.27,ib*.25,(255,255,255));f.ell(cx+g*ix+ia*.40,iy+ib*.36,ia*.14,ib*.13,(250,250,255),0,.9)
def face_maggie():
    f=Face((232,180,156),305,430);sh=(190,122,102)
    f.poly([(90,40),(520,40),(520,200),(420,222),(345,206),(305,222),(260,206),(190,224),(90,200)],(196,134,108),9,.9)
    f.poly([(90,40),(520,40),(520,150),(90,150)],(168,106,82),12,.8)
    f.ref('maggie',[(214,302),(398,302),(392,345),(350,394),(305,417),(260,394),(222,350)],6)
    for x in(230,380):f.ell(x,318,36,17,(228,122,104),11,.3)
    C=dict(white=(246,240,238),whsh=(188,168,176),rim=(62,58,92),mid=(112,112,158),lit=(158,162,204),glow=(206,212,240),pup=(30,26,46),ray=(176,180,220))
    for g in(-1,1):
        X=lambda x:305+g*x
        f.poly([(X(34),262),(X(50),240),(X(80),234),(X(112),246),(X(118),264),(X(98),296),(X(54),298)],(206,142,118),5,.55)          # soft socket
        eye(f,g,305,[(38,281),(42,262),(58,248),(80,245),(99,254),(109,266),(100,285),(82,295),(56,293)],(73,270,23,27),C,None)
        f.line([(X(33),274),(X(44),255),(X(68),242),(X(94),247),(X(114),261),(X(127),257)],[3,9,11,11,8,1.5],(44,24,24));f.line([(X(50),250),(X(72),243),(X(96),249)],[3,5,3],(96,56,50),1,.7)
        for p in([(104,254),(118,246),(124,241)],[(110,259),(123,253),(131,250)],[(96,248),(107,239),(112,234)]):f.line([(X(x),y) for x,y in p],[5,3,.8],(44,24,24))
        f.line([(X(50),294),(X(76),299),(X(102),287)],[1.5,2.5,3.5],(140,78,68),0,.9);f.line([(X(94),293),(X(101),297)],[2.5,1],(120,66,58),0,.8);f.line([(X(48),236),(X(76),228),(X(106),239)],[1.5,3,1.5],(160,96,80),0,.85)
        f.line([(X(38),223),(X(70),211),(X(114),221)],[4.5,7,2],(142,92,56),.4)
    f.ell(297,319,4.5,10,(255,236,220),2,.8);f.line([(299,342),(306,345.5),(313,342)],[1.5,3.5,1.5],(170,96,80),.4,.8)
    f.line([(281,374),(295,371.5),(305,373.5),(315,371.5),(331,374)],[2,4.5,4,4.5,2],(140,66,62),.3,.95);f.ell(306,384,13,4.5,(232,150,136),2,.7);f.ell(304,381,4,1.8,(255,214,200),1,.7)
    for P in([(206,349),(221,354)],[(224,374),(238,378)],[(212,358),(217,362)],[(388,352),(399,345)],[(394,360),(400,358)]):f.line(P,[1.5,4,1.5],(150,52,42))
    return f
# ---------- hair ----------
def hair_maggie(s):
    H=0xc88a54;M=0xb27544;L=0xdaa269;D=0x8a5834
    if LOD:M=0xbc7f4c;L=0xd1965e;D=0xa56d3f     # 遠看時深淺差太大會像一條條的辮子
    C=[0,1.655,-.006];R=[.088,.098,.100]
    l=s.layer('hairc',D,.03,620);l.ell(C,A(R)-.004,'Head');l.cut(lambda p:np.minimum(p[:,2]-.040,1.712-p[:,1]-2.2*np.clip(np.abs(p[:,0])-.045,0,1)));l.cut(lambda p:1.56-p[:,1]);l.cut(lambda p:np.minimum(1.640-p[:,1],p[:,2]+.012));l.id=100
    def fall(a,ln,w,c,id,side=0,amp=.013,ph=0,t0=.12,lift=.004,n=9,out=.0):          # crown -> over the scalp -> down the back in waves
        P=[sk(C,R,a*.75,t0,lift),sk(C,R,a,.75,lift),sk(C,R,a,1.35,lift+.002)];b=P[-1];x0,z0=b[0],b[2];e=ln;sx=np.sign(x0) if abs(x0)>.01 else 0;k=5
        for i in range(1,k+1):
            u=i/k;y=b[1]+(e-b[1])*u;back=-.052*math.sin(min(1,u*1.5)*pi/2)*max(0,-math.cos(a)) ;P.append([x0*(1+(.55+out)*u)+side*u+amp*math.sin(u*7.5+ph)*(u>.15),y,z0+back+.35*amp*math.cos(u*7+ph)+(.012*u if math.cos(a)>-.2 else 0)])
        lock(s,P,w,c,id,n,tip=.05,root=.5,peak=.4)
    c4=[H,M,L,M,H]
    for i in range(13):a=pi+(i-6)*.215;fall(a,1.06+.05*hsh(i)+.012*abs(i-6),.032,[M,D,M][i%3],101,ph=i*1.3,lift=-.001,amp=.012)
    for i in range(12):a=pi+(i-5.5)*.225;fall(a,1.11+.12*hsh(i+20),.025,c4[i%5],[106,107,108][i%3],side=.012*(i-5.5)/5.5,ph=i*2.1+1,lift=.007,amp=.017)
    for i in range(9):a=pi+(i-4)*.29;fall(a,1.24+.15*hsh(i+40),.017,[L,H][i%2],112+i%2,ph=i*2.7,lift=.013,amp=.020,out=.12)
    for g in(-1,1):                                                                                  # wide side masses, then flyaways that loosen the outline
        for i,(a,ln,w,o) in enumerate(((1.50 if g<0 else 2.0,1.12,.028,.62),(1.78 if g<0 else 2.15,1.05,.030,.55),(2.05 if g<0 else 2.35,1.14,.028,.80))):fall(g*a,ln+.02*g,w,[H,M,L][i],117+i+(g>0)*3,ph=i*1.7+g,lift=.004,amp=.017,out=o)
        for i in range(3):
            y=1.60-.095*i;x=.094+.014*i;lock(s,[[g*(x-.012),y,-.050-.012*i],[g*(x+.022),y-.055,-.035-.014*i],[g*(x+.040+.006*i),y-.12,-.040-.014*i],[g*(x+.022),y-.18,-.040-.012*i],[g*(x+.046+.005*i),y-.215,-.036-.01*i]],.0115,[L,H][i%2],117+i,8,tip=.1,root=.4)
    # front: centre parting, fringe to the eyes, long face-framing locks
    for g in(-1,1):
        z=lambda t:.104-.030*t*t
        lock(s,[[g*.004,1.757,.030],[g*.030,1.748,.070],[g*.060,1.708,.076],[g*.080,1.655,.054],[g*.085,1.60,.040],[g*.079,1.545,.038],[g*.084,1.49,.054],[g*.074,1.43,.090]],.0165,H,130+(g>0),11,tip=.05,root=.4,peak=.4)
        lock(s,[[g*.004,1.755,.018],[g*.042,1.748,.050],[g*.076,1.700,.050],[g*.089,1.640,.030],[g*.089,1.57,.024],[g*.096,1.50,.036],[g*.108,1.42,.072],[g*.094,1.34,.098],[g*.104,1.27,.108]],.0175,M,132+(g>0),12,tip=.04,root=.4,peak=.4)
        if g>0:lock(s,[[.012,1.757,.000],[.062,1.738,.012],[.090,1.690,.004],[.088,1.650,-.022],[.092,1.59,-.030],[.104,1.50,-.018],[.114,1.40,.024],[.104,1.32,.060]],.023,H,120,10,tip=.05,root=.5,peak=.4)
        else:lock(s,[[g*.012,1.757,.006],[g*.058,1.738,.026],[g*.088,1.690,.026],[g*.094,1.640,.010],[g*.096,1.57,.008],[g*.104,1.49,.020],[g*.112,1.40,.050],[g*.104,1.32,.072]],.026,H,117+(g>0)*3,10,tip=.05,root=.5,peak=.4)
        lock(s,[[g*.070,1.690,.072],[g*.080,1.630,.058],[g*.073,1.580,.060],[g*.064,1.548,.066]],.0075,L,134,7,tip=.1,root=.5)
        for i,(x1,x2,yt,w,c) in enumerate(((.052,.066,1.606,.015,M),(.036,.050,1.622,.0165,L),(.019,.030,1.632,.0155,H))):
            lock(s,[[g*.003,1.758,.028],[g*x1*.72,1.741,.076-.1*x1],[g*x1,1.695,.107-.30*x1],[g*(x1*.45+x2*.55),1.655,.115-.34*x2],[g*x2,yt,.116-.36*x2]],w,c,136+i+(g>0)*4,8,tip=.04,root=.5,peak=.5)
    lock(s,[[0,1.759,.030],[-.004,1.742,.080],[-.010,1.695,.107],[-.011,1.650,.117],[-.005,1.609,.119]],.0135,H,145,8,tip=.04,root=.5,peak=.5);lock(s,[[.002,1.759,.030],[.010,1.742,.080],[.013,1.695,.108],[.012,1.655,.118],[.016,1.618,.117]],.0115,L,146,8,tip=.04,root=.5,peak=.5)
    for i in range(6):t=i/5;s.ball([.079+.012*math.sin(t*2),1.700-.050*t,.030-.026*t],[.0075,.0075,.0095],'hairc',[L,H][i%2],'Head',4,6,150+i%2)      # small braid by her left ear
    for i in range(8):a=pi+(i-3.5)*.38;fall(a,1.16+.22*hsh(i+60),.0085,[L,H,M][i%3],114+i%2,ph=i*3.1+.6,lift=.017,amp=.024,out=.22,n=11)
    for g in(-1,1):
        for i in range(5):                                                                         # thin looping strands along the outline
            y=1.56-.062*i;x=.100+.010*i;w=.026+.014*hsh(i+g);lock(s,[[g*(x-.014),y+.05,-.040-.010*i],[g*(x+w*.8),y-.005,-.034-.012*i],[g*(x+w*1.35),y-.075,-.036-.012*i],[g*(x+w*.9),y-.135,-.038-.010*i],[g*(x+w*.35),y-.165,-.036-.010*i]],.0052,[L,H][i%2],124+i%2,10,tip=.12,root=.35,th=.5)
        for i,(x,yt,z) in enumerate(((.060,1.600,.092),(.044,1.628,.104),(.026,1.640,.111))):lock(s,[[g*.004,1.760,.028],[g*x*.75,1.744,.080-.1*x],[g*x*1.06,1.695,z+.004],[g*(x+.004),1.655,z+.005],[g*(x+.012),yt,z+.002]],.0062,[H,L][i%2],147+i%2,8,tip=.05,root=.45,peak=.5)
    for i,(a,q) in enumerate(((.7,.05),(2.6,.03),(-1.4,.04),(-2.4,.05))):lock(s,[sk(C,R,a,.1,.004),sk(C,R,a,.35,.016),sk(C,R,a+.2,.62,.020),sk(C,R,a+.35,.85,.012)],.004,L,152,6,tip=.1)
MT=[(1.535,.010,.080,.058),(1.541,.020,.0865,.046),(1.550,.031,.0905,.034),(1.563,.0435,.0945,.016),(1.580,.0545,.0970,-.015),(1.600,.0625,.0975,-.052),(1.625,.0685,.0965,-.078),(1.655,.0725,.0985,-.090),(1.690,.0720,.0950,-.086),(1.720,.0600,.0800,-.068),(1.742,.0380,.0550,-.040),(1.754,.0100,.0200,-.010)]
def head_maggie(s):skull(s,MT,(.0155,1.589,.0062,1.563),0xf0c2aa,0x8a5834);[ear(s,g,.0770,1.612,-.002,0xe6b79c,0xb9786a) for g in(-1,1)];hair_maggie(s)
