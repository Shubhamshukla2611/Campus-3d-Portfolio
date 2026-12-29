hv_=v[(hd>.6)&(np.arange(len(v))<13380)];Cn=np.array([0,eye[1]+.040,eye[2]-.075]);U=hv_-Cn;Rr=np.linalg.norm(U,axis=1);Ud=U/Rr[:,None];tree=cKDTree(Ud)
def R(d):
    dd,ix=tree.query(d,k=8);w=1/(dd+.02)**2;return (Rr[ix]*w).sum(1)/w.sum(1)
def unit(a):return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
def lift(d):  # how far the hair stands off the head
    x,y_,z=d.T;return np.clip(.0115+.0115*ss(-.1,.75,y_)+.004*np.exp(-((x-.42)/.22)**2)*ss(.3,.8,y_)+.008*ss(.1,.8,z)*ss(.1,.6,y_)+.002*ss(.35,.8,abs(x))*ss(-.35,.1,y_)-.007*ss(-.1,-.6,y_),.005,.040)
def flow(d):
    x,y_,z=d.T;part=.42-.35*ss(.1,-.6,z);s=np.tanh((x-part)*9);top=ss(.15,.7,y_)
    f=np.stack([s*(1.0*top+.15),-.10-1.15*(1-top)+.80*ss(.35,.75,z)*ss(.75,.35,y_),np.where(z>.25,.30*top,-.35)-.25*(1-top)],1);f[:,2]+=np.where((x<=part)&(z>.2),.10*top,0);f[:,0]+=s*.9*ss(.3,.7,z)*ss(.0,.3,y_);return f
def outline(d):  # inside the hair line
    p=Cn+d*R(d)[:,None];return HAIRMASK(p[:,0]-eye[0],p[:,1]-eye[1],p[:,2]-eye[2])
HV=[];HF=[];HC_=[];HT=[];cnt=0
def lock(d0,length,wd,seed,up=1.,k=7):
    global cnt;r=np.random.default_rng(seed);d=d0.copy();pts=[];dirs=[];jit=r.normal(size=3)*.24;ph=r.uniform(0,6.3)
    for i in range(k):
        t=i/(k-1);rad=R(d[None])[0];hgt=lift(d[None])[0]*up*(.30+.85*np.sin(min(t*1.25+.12,1)*np.pi*.62))*(1-.35*max(t-.7,0)/.3);pts.append(Cn+d*(rad+hgt))
        f=flow(d[None])[0]+jit+.22*np.sin(ph+t*4)*np.cross(d,[0,1,0]);f-=d*(f@d);f/=np.linalg.norm(f);nd=unit(d+f*length/(k-1)/rad)
        if d[2]>.05 and outline(nd[None])[0]<.6:   # never over the face: along the hair line, up and to the side
            f=np.array([(-1. if d[0]<.42 else 1.)*1.1,.16 if abs(d[0])<.45 else -.35,-.15]);f-=d*(f@d);f/=np.linalg.norm(f);nd=unit(d+f*length/(k-1)/rad)
        elif outline(nd[None])[0]<.5:nd=unit(d+f*length/(k-1)/rad*(.30 if d[2]<-.2 else .22))
        d=nd
    pts=np.array(pts);n=unit(pts-Cn);tg=unit(np.gradient(pts,axis=0));sd=unit(np.cross(tg,n));n=unit(np.cross(sd,tg));sh=r.choice([.45,.8,1.2,1.9,2.6],p=[.2,.3,.25,.17,.08])*r.uniform(.85,1.15);V=[]
    for i in range(k):
        t=i/(k-1);w=wd*(.55+.6*np.sin(np.pi*min(t*1.1+.18,1)))*(1-ss(.55,1.02,t))+.0006;h_=w*.42
        for a,e in((-1,-.25),(-.55,.55),(0,.95),(.55,.55),(1,-.25)):V.append(pts[i]+sd[i]*a*w+n[i]*e*h_);HT.append([(a+1)/2*.25+ (seed%4)*.25,t]);HC_.append(np.array([.050,.038,.033])*sh*(.55+.65*t)*(1+.35*(e>.5)))
    HV.append(np.array(V))
    for i in range(k-1):
        for j in range(4):a=cnt+i*5+j;HF.extend([[a,a+1,a+5],[a+1,a+6,a+5]])
    cnt+=5*k
# starting points spread over the scalp
nq=1080;i=np.arange(nq)+.5;ph=np.arccos(1-2*i/nq);tt=np.pi*(1+5**.5)*i;D=np.stack([np.cos(tt)*np.sin(ph),np.cos(ph),np.sin(tt)*np.sin(ph)],1);D=D[outline(D)>.55];print('hair roots',len(D))
o=rng.permutation(len(D))
for n_,q in enumerate(o):
    d=D[q];topp=ss(.1,.7,np.array([d[1]]))[0];lock(d,(.045+.055*topp)*rng.uniform(.75,1.25)*(1.05 if d[1]<.05 else 1),(.0072+.0062*topp)*rng.uniform(.7,1.2),int(q),rng.uniform(.55,1.18)*(1+.16*topp*(rng.uniform()<.35)))
# a dark layer under the locks closes the gaps
cf=b.f[b.g=='body'];pv=v.copy();dq=unit(pv-Cn);m=HAIRMASK(v[:,0]-eye[0],v[:,1]-eye[1],v[:,2]-eye[2])*(hd>.5);pv=pv+dq*(m*lift(dq)*.62)[:,None];cf=cf[(m[cf[:,:,0]]>.35).all(1)][:,:,0]
HV.append(pv);HF=np.concatenate([np.array(HF),cf+cnt]);HC_=np.concatenate([np.array(HC_),np.tile([.030,.023,.020],(len(pv),1))]);HT=np.concatenate([np.array(HT),np.full((len(pv),2),.1)])
st_=rng.normal(size=(256,256));st_=gaussian_filter(st_,(26,.7),mode='wrap');st_=st_/st_.std();sm=np.clip(.70+.24*st_,0.15,1);SI=Image.fromarray((np.stack([sm]*3,2)*255).astype('u1'))
hvv=np.concatenate(HV);used=np.zeros(len(hvv),bool);used[HF.ravel()]=True;re=np.cumsum(used)-1;hvv=hvv[used];HF=re[HF];HC_=HC_[used];HT=HT[used]
emit('hair',hvv,HT,np.stack([HF,HF],2),one('head',len(hvv)),pbr(.44,tex=SI,doubleSided=True),col=HC_)
