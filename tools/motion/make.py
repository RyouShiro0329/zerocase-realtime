# 產生麥琪和隊友的動作 godot/tools/pack/maggie/motion.json（作法與下載位置見 README.md）
# 用法：python3 tools/motion/make.py 放 BVH 的資料夾      需要 numpy
import sys,os; HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=HERE+'/../..'; PACK=ROOT+'/godot/tools/pack/maggie/'; sys.path.insert(0,HERE)
from motion import *; from ual import U
D=sys.argv[1]+'/'; A=D+'Female1_'; out={}; raw={}
LAND={'Walk_Loop':[.45,.95],'Aim_Walk_Loop':[.45,.95],'Crouch_Fwd_Loop':[.47,.97],'Jog_Fwd_Loop':[.625,.125]}   # 右、左腳踩到地的時刻（下面印出來的數字）
def put(name,c,loop=True): raw[name]=c; out[name]=pack(c,loop)
def hang(c,out,fwd=0,bend=0):   # 手垂著的時候：上臂往外、往前幾度，手肘多彎幾度。麥琪腰上綁著外套，照原本的動作手會埋進外套裡
    for s,b in((1,7),(-1,11)):
        R=rot('Z',np.radians(out)*s)@rot('X',-np.radians(fwd)); E=rot('X',-np.radians(bend)); c['G'][:,b]=R@c['G'][:,b]
        for j in(b+1,b+2): c['G'][:,j]=R@E@c['G'][:,j]
    return c
def fit(c,step,**k): s=step/(c['step']*LEG); print('   跨步拉長',round(s,2),'倍'); return dress(c,stride=s,**k)
put('Idle_Loop',hang(dress(still(D+'Neutral_ID.bvh',STYLE,2,300,120),head=-.25,flat=True),6,6,14))
put('Walk_Loop',hang(fit(even(gait(A+'B03_Walk1.bvh',ACC,1,32)),.83),11))
put('Jog_Fwd_Loop',hang(fit(even(gait(A+'C05_WalkToRun.bvh',ACC,1,24,lo=14,hi=30,straight=.25)),1.35),4))
w0=even(gait(A+'B03_Walk1.bvh',ACC,1,32)); put('Aim_Walk_Loop',hang(fit(w0,.58,low=.04),11))
sw=still(D+'Swat_ID.bvh',STYLE,2,250,120); sw['G'][:,1:14]=still(D+'Neutral_ID.bvh',STYLE,2,300,120)['G'][:,1:14]   # 腳是持槍站姿，上半身放鬆：手由程式去握武器
put('Aim_Idle_Loop',hang(dress(sw,flat=True,head=-.25),8,6,14))
put('Crouch_Idle_Loop',hang(dress(sw,flat=True,low=.24,arm=-.3,lean=.45,head=-.6),2,6,12))
put('Crouch_Fwd_Loop',hang(fit(w0,.55,low=.25,arm=-.25,lean=.4,head=-.35),10,5,12))
u=U(ROOT+'/assets/models/quaternius-ual-anims.glb')
for n in('Punch_Jab','Hit_Chest','Death01'):
    g,r=u.anim(n); G=np.stack([g[b][0] for b in BONES],1); lg=r['thigh_l'][1]-r['foot_l'][1]; P=lambda b:g[b][1]/lg
    c=dict(G=G,hip=(P('thigh_l')+P('thigh_r'))/2,foot=np.stack([P('foot_l'),P('foot_r')],1),drop=r['foot_l'][1]/lg); m=(P('foot_l')+P('foot_r'))[0]/2*[1,0,1]; c['hip']=c['hip']-m; c['foot']=c['foot']-m; put(n,dress(c,ground=n!='Death01'),False)
g={k:[*LAND[k],c['step']] for k,c in out.items() if c['step']}; json.dump(dict(gait=g,clips=out),open(PACK+'motion.json','w')); print('麥琪腿長',round(LEG,3),'檔案',os.path.getsize(PACK+'motion.json')//1024,'KB')
# 檢查：腳滑（踩在地上時該往後退的速度差多少）、腳踝最低高度、腳沉進地面
for k,c in raw.items():
    P=fk(c); an=P[:,[ix('foot_l'),ix('foot_r')]]; ba=P[:,[ix('ball_l'),ix('ball_r')]]; h=an[...,1].min(); s=''
    if k.endswith('_Loop') and c.get('step'):
        n=len(P); v=2*c['step']/(n-1); sl=[]; land=[]
        for f in(0,1):
            z=ba[:,f,2]; y=ba[:,f,1]; on=y<np.percentile(y,2)+.02; d=np.diff(z); q=on[1:]&on[:-1]; sl.append(np.abs(d[q]+v).mean()/v)
            a=an[:,f,1]; i=np.nonzero(on&~np.roll(on,1))[0]; land.append([round(x/(n-1),3) for x in i])
        s=f'腳滑 {np.mean(sl)*100:.0f}% 落地(左,右) {land} 一步 {c["step"]:.2f}'
    if k.endswith('_Loop') and c.get('step'):
        G=c['G']; hl=[]
        for f,(fo,bl) in enumerate((('foot_l','ball_l'),('foot_r','ball_r'))):
            heel=P[:,ix(fo),1]+(G[:,ix(fo)]@np.array([0,-J[ix(fo),1],-.05]))[:,1]; y=np.minimum(heel,P[:,ix(bl),1]+.013)[:-1]; on=y<y.min()+.015; i=[x for x in range(len(on)) if on[x] and not on[x-1]]; hl.append([round(x/len(on),3) for x in i])
        s+=f' 腳跟或腳掌碰地(左,右) {hl}'
    print(k.ljust(17),len(P),'格 腳踝最低',round(h,3),'腳掌最低',round(ba[...,1].min(),3),'骨盆',round(P[:,0,1].min(),2),round(P[:,0,1].max(),2),'頭頂最高',round(P[:,5,1].max(),2),s)
print('站直時腳踝',J[ix('foot_l'),1].round(3),'腳掌',J[ix('ball_l'),1].round(3),'骨盆',J[0].round(3),'頭',J[5].round(3))
