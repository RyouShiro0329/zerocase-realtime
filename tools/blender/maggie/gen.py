# 用主人提供的三視圖（ref.webp）做麥琪的模型，步驟見 ../README.md
# 用法：python tools/blender/maggie/gen.py
from lib import *
import lib
from drape import Drape,atlas,tab,ext
from heads import head_maggie,face_maggie
lib.BW[:]=[.057,.053,.052,.040,.055,.051,.056]
def shell(s,f,nu,nv,th,mat,col,wf,id=None):      # double sided sheet: f(u,v) -> outer point
    if LOD:nu=max(12,round(nu*.6));nv=max(3,round(nv*.6))
    O=A([[f(j/nu,i/nv) for j in range(nu+1)] for i in range(nv+1)],float)
    du=np.gradient(O,axis=1);dv=np.gradient(O,axis=0);n=np.cross(du,dv);n/=np.linalg.norm(n,axis=2,keepdims=True)+1e-9
    ctr=A([0,0,0.]);r=O.copy();r[...,1]=0
    if (n*r).sum()<0:n=-n
    I=O-n*th;w=nu+1;K=w*(nv+1);V=np.concatenate([O.reshape(-1,3),I.reshape(-1,3)]);F=[]
    q=lambda a,b,c,d:F.extend([(a,b,c),(a,c,d)])
    for i in range(nv):
        for j in range(nu):a=i*w+j;q(a,a+1,a+w+1,a+w);q(K+a,K+a+w,K+a+w+1,K+a+1)
    for j in range(nu):a=j;q(a,K+a,K+a+1,a+1);a=nv*w+j;q(a,a+1,K+a+1,K+a)
    for i in range(nv):a=i*w;q(a,a+w,K+a+w,K+a);a=i*w+nu;q(a,K+a,K+a+w,a+w)
    s.add(V,F,[wf(p) for p in V],mat,col,id)
def cube(s,c,h,col,bone,mat='strap',rot=0,id=None):
    c=A(c,float);V=[]
    for x in(-1,1):
        for y in(-1,1):
            for z in(-1,1):p=A(h)*[x,y,z];V.append(c+[p[0]*math.cos(rot)+p[2]*math.sin(rot),p[1],-p[0]*math.sin(rot)+p[2]*math.cos(rot)])
    s.add(V,[(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)],[bone]*8,mat,col,id)
def ringt(s,y,rx,rz,r,mat,col,bone,n=14,cz=0,id=None,fl=1,cx=0):s.tube([[cx+rx*math.cos(2*pi*i/n),y,cz+rz*math.sin(2*pi*i/n)] for i in range(n+1)],[r]*(n+1),mat,col,bone,5,fl,id=id)
def legw(k):          # cloth hanging from the waist: k(p) is how much it follows the thighs
    def f(p):
        t=min(1,max(0,k(p)));l=min(1,max(0,(p[0]+.09)/.18));return {'pelvis':1-t+1e-4,'thigh_l':t*l,'thigh_r':t*(1-l)}
    return f
def boots2(s,col,sole,lace,h=.21):
    s.boots(col,sole,h);tx=s.uv;s.uv=None
    for sd in'lr':
        S='_'+sd;c=s.J['foot'+S];b=s.J['ball'+S];ringt(s,c[1]+h-.008,.058,.058,.008,'strap',col,'calf'+S,10,cz=c[2],cx=c[0]);id=s.nid()
        if tx:
            for g in(-1,1):s.tube([c+[0,h-.03,.062],c+[g*.030,h-.024,.072],c+[g*.034,h-.055,.070],c+[g*.008,h-.036,.068]],[.0035]*4,'dark',lace,'calf'+S,4,id=id)
            continue
        for i in range(4):y=c[1]+.02+i*.045;g=(-1)**i;s.tube([c+[-.03*g,y-c[1],.06],c+[.03*g,y-c[1]+.03,.06]],[.006,.006],'dark',lace,'calf'+S,4,id=id)
        for g in(-1,1):s.tube([c+[0,h-.03,.066],c+[g*.03,h-.02,.074],c+[g*.026,h-.055,.072]],[.005,.005,.003],'dark',lace,'calf'+S,4,id=id)
# ============ 麥琪 ============
def maggie():
    src2=json.load(open(os.path.join(HERE,'joints.json')))   # 舊模型的關節位置，手臂往內收 3 公分
    J2={k:A(v,float) for k,v in src2.items()}
    for k in J2:
        for q,d in(('clavicle',0),('upperarm',.030),('lowerarm',.030),('hand',.030)):
            if k.startswith(q):J2[k][0]-=d*np.sign(J2[k][0])
    s=Cr('maggie',J2);J=s.J;D=Drape();sk=0xe6b79c
    b=s.layer('live',sk,.03,2300);b.id=210;xa,xb,xc=J['upperarm_l'][0],J['lowerarm_l'][0],J['hand_l'][0]
    arm=D.arm([xa,xb,xc,xc+.08],[236,335,450,462],J['lowerarm_l'][1],.040,[(200,236,283),(250,229,281),(300,222,282),(335,200,262),(400,168,225),(450,132,176),(470,118,172)],[(200,543,600),(250,546,603),(300,548,604),(335,566,625),(400,608,668),(450,656,702),(470,658,712)],2)
    leg=D.legs([(.82,535),(.66,590),(.5,655),(.38,710),(.26,803)],[(535,268,402),(590,275,392),(655,272,376),(710,240,350),(750,234,344),(803,243,320)],[(535,444,598),(590,462,580),(655,471,568),(710,492,600),(750,493,603),(803,514,594)],wf=lambda y:np.where(y<582,2,1))
    def skin(V,N):
        o=np.zeros((len(V),3));r=np.abs(V[:,0]);a=(V[:,1]>1.2)&(r>.07);l=V[:,1]<.95               # neighbours get coordinates too, only their weight stays 0
        if a.any():o[a]=arm(V[a],None);o[a&(r<xa+.05),2]=0
        if l.any():o[l]=leg(V[l],None)
        return o
    b.uv=skin;b.cut(lambda p:np.minimum(p[:,1]-.845,1.03-p[:,1]))
    b.cone([0,1.14,0],[0,1.3,0],.074,.094,'spine_02',(1.12,1,.82)).cone([-.075,1.378,-.006],[.075,1.378,-.006],.070,.070,'spine_03',(1,1,.82)).cone([0,1.0,0],[0,1.13,0],.098,.074,'spine_01',(1.12,1,.84))
    b.cone([0,1.41,-.006],[0,1.575,.004],.041,.036,'neck_01')
    for sd in'lr':s.arm(b,sd,[.041,.034,.028,.030,.021]);s.leg(b,sd,[.080,.066,.046,.050,.034],foot=False)
    for sd in'lr':s.fingers(sd,.078,.0095,'live',0xdcaa90,curl=.4,spread=.35)
    t=s.layer('cloth',0x988a84,.035,1300,.003,44)                                  # blood-stained camisole
    t.id=211;t.uv=D.fit([(1.39,231),(1.335,239),(1.292,256),(1.22,288),(1.12,320),(1.02,350)],[(206,330,502),(230,294,536),(252,284,554),(288,307,530),(320,324,513),(350,318,525)],2,.03)
    t.cone([0,1.0,0],[0,1.13,0],.110,.083,'spine_01',(1.12,1,.86)).cone([0,1.14,0],[0,1.29,.0],.082,.106,'spine_02',(1.12,1,.85)).cone([-.062,1.33,-.004],[.062,1.33,-.004],.088,.088,'spine_03',(1,1,.86))
    for g in(-1,1):t.ell([g*.062,1.292,.072],[.066,.062,.058],'spine_03')
    t.cut(lambda p:p[:,1]-np.where(p[:,2]>0,1.335+.9*np.clip(np.abs(p[:,0])-.045,0,.06),1.33)).cut(lambda p:1.0-p[:,1])
    for g in(-1,1):s.tube([[g*.092,1.375,.09],[g*.098,1.435,.045],[g*.098,1.452,-.005],[g*.085,1.40,-.075],[g*.07,1.32,-.092]],[.006]*5,'cloth',0x988a84,'spine_03',4,id=15)
    q=s.layer('dusty',0x34363c,.022,700,.003,40);q.ell([0,.955,0],[.142,.1,.110],'pelvis')         # shorts
    for sd in'lr':q.cone(J['thigh_'+sd]+[0,.0,0],J['thigh_'+sd]+[0,-.13,0],.080,.084,'thigh_'+sd)
    q.cut(lambda p:.80-p[:,1]).cut(lambda p:p[:,1]-1.035)
    for g in(-1,1):ringt(s,.806,.087,.087,.007,'dusty',0x6d5a48,'thigh_l' if g>0 else 'thigh_r',12,cx=g*.108,id=19,cz=.005)
    ringt(s,1.025,.136,.104,.012,'strap',0x1d1917,'pelvis',16,id=21);cube(s,[0,1.025,.114],[.02,.014,.006],0x9a948a,'pelvis','dark')
    sh=0x5f5358;sh2=0x50464b                                                       # shirt tied round the waist
    s.uv=D.fit([(1.03,364),(.94,396)],[(364,285,565),(380,268,588),(396,262,592)],2,.04,half=.185)
    R=[]
    for i in range(19):a=2*pi*i/18;R.append([.152*math.sin(a),.985+.016*math.sin(a*5),.004+.122*math.cos(a)])
    s.tube(R,[.027+.006*math.sin(i*1.7) for i in range(19)],'dusty',sh,'pelvis',7,.9,id=31)
    s.uv=D.fit([(1.0,428),(.66,552),(.45,556)],[(428,228,610),(500,190,642),(556,160,672)],3,.05,dy=.05)
    def skirt(u,v):                                                                # front tips hang lowest, back is short
        a=(u-.5)*2*pi*.82+pi;e=abs(u-.5)*2;L=.335+.03*math.sin(u*pi*6)+(.16*max(0,1-abs(e-.78)/.2))-(.10*max(0,(e-.90)/.1));f=.013*math.sin(u*pi*17+1)*min(1,v*2)
        k=min(1,v*2.4);rx=.163+.062*k+.026*v+f;rz=.130+.036*k+.055*v+f;return [math.sin(a)*rx,1.0-v*L,.002+math.cos(a)*rz]
    shell(s,skirt,46,7,.008,'dusty',sh,legw(lambda p:(1.0-p[1])*2.1),33)
    s.uv=D.fit([(1.02,364),(.95,386)],[(364,395,470),(386,395,470)],2,.02)
    s.ball([0,.982,.142],[.036,.030,.026],'dusty',sh2,'pelvis',5,8,36)
    for g,L,i in((-1,.20,0),(1,.27,1)):
        s.uv=[D.fit([(.98,388),(.76,482)],[(388,400,448),(430,386,442),(482,380,434)],2,.05,dy=.06),D.fit([(.98,395),(.68,523)],[(395,484,556),(450,492,572),(523,502,578)],2,.05,dy=.06)][i]
        P_=[[g*.012,.975,.150],[g*.03,.90,.158],[g*.045,.975-L*.75,.150],[g*.05,.975-L,.146]];W_=legw(lambda p:(1.0-p[1])*1.6);s.tube(P_,[.022,.030,.030,.033],'dusty',sh if i else sh2,[W_(A(p)) for p in P_],7,.45,id=38+i)
        c=P_[-1];s.tube([[c[0],c[1]+.025,c[2]],[c[0]+g*.001,c[1]-.006,c[2]]],[.036,.036],'dusty',0x6d6064,W_(A(c)) and [W_(A(c))]*2,7,.5,id=42+i)
    s.uv=None;tx,ty=-.108,.742;ringt(s,ty,.0765,.0765,.013,'strap',0x2c251e,'thigh_r',12,cx=tx,cz=.006,id=44);cube(s,[tx+.02,ty,.084],[.014,.014,.005],0xa09a8e,'thigh_r','dark')   # thigh pouch on her right
    s.uv=D.box(213,292,497,562);cube(s,[tx-.076,ty-.02,.040],[.030,.062,.040],0x4b4034,'thigh_r','strap',-.9,46);s.uv=D.box(212,290,495,526);cube(s,[tx-.081,ty+.022,.043],[.033,.024,.044],0x5d5040,'thigh_r','strap',-.9,47);s.uv=None;s.tube([[tx-.075,ty+.04,.04],[tx-.075,.86,.03],[tx-.06,.96,.03]],[.009]*3,'strap',0x2c251e,['thigh_r','thigh_r','pelvis'],4,.5,id=48)
    for sd in'lr':
        c=J['foot_'+sd];k=s.layer('dusty',0x2f2d31,.01,120);k.uv=D.fit([(.35,810),(.29,842)],[(810,238,322),(842,244,318)] if sd=='r' else [(810,510,596),(842,516,592)],1);k.cone(c+[0,.2,.0],c+[0,.262,.0],.052,.053,'calf_'+sd);k.cut(lambda p,q=c[1]+.262:p[:,1]-q);ringt(s,c[1]+.258,.052,.052,.009,'dusty',0x3d3a40,'calf_'+sd,10,cx=c[0],cz=c[2],id=51)
    s.uv=D.legs([(.295,848),(.21,885),(.12,925),(.06,952),(0,986)],[(848,224,330),(870,230,322),(900,234,318),(950,224,322),(986,216,330)],[(848,500,610),(870,508,602),(900,514,598),(950,508,610),(986,503,622)],inset=.10)
    boots2(s,0x5f4c3c,0x2f261f,0x9a8468)
    head_maggie(s)
    return s
# ============ 奈勒爾 ============
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True);M=os.path.join(ROOT,'assets/models/')
    atlas(os.path.join(HERE,'ref.webp'),M+'maggie-cloth.webp');face_maggie().out(M+'maggie-face.webp');bake(maggie(),M+'mh-maggie.json',.011)
