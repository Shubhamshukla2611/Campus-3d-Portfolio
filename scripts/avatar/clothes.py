torsoN=['hips','spine','chest','neck','head']
# T-shirt and jeans
k=Cloth(b,'a/male_casualsuit06');tv=P(k.v,k.W);tW=np.asarray((k.W@C).todense());up=k.t[k.f[:,:,1]][:,:,1].mean(1)>.585
jv=np.zeros(len(tv),bool);jv[k.f[~up][:,:,0].ravel()]=True;p=tv.copy()
for s,x in(('L',1),('R',-1)):
    a,m,c=JP['thigh'+s],JP['shin'+s],JP['foot'+s];sel=jv&(p[:,0]*x>0)&(p[:,1]<a[1]-.13)
    y=p[:,1];t=np.clip((a[1]-y)/(a[1]-m[1]),0,1);u=np.clip((m[1]-y)/(m[1]-c[1]),0,1.2);ax=np.where((y>m[1])[:,None],a+(m-a)*t[:,None],m+(c-m)*u[:,None]);ax[:,2]+=np.where(y>m[1],0,-.012*np.sin(np.clip(u,0,1)*np.pi))
    d=p-ax;d[:,1]=0;r=np.linalg.norm(d,axis=1);want=np.interp(-y,[-.8,-.62,-.5,-.3,-.1,-.04],[.088,.082,.076,.072,.074,.077]);th=np.arctan2(d[:,0],d[:,2])
    fold=.0035*np.sin(y*75+2.2*np.sin(th+x))*ss(.42,.12,y)+.0022*np.sin(y*46+th*2)*ss(.75,.5,y)
    new=np.maximum(r,want)*.8+want*.2+fold;w=ss(a[1]-.13,a[1]-.3,y)*sel
    p+=(d/np.maximum(r,1e-6)[:,None])*((new-r)*w)[:,None]
    lo=p[sel,1].min();p[:,1]-=sel*ss(.35,lo,y)*(lo-.028)
p=smooth(p,k.f[:,:,0],jv*.6,2)
di=np.asarray(Image.open('a/male_casualsuit06/male_casualsuit06_diffuse.png').convert('RGB')).astype(float)
di[:760]=[236,235,232];jn=di[760:];l=jn.mean(2,keepdims=True);blue=np.array([104,128,158.])*(l/108)**.62;isj=(jn.max(2)-jn.min(2)>14)[...,None];di[760:]=np.where(isj|True,blue*.72+jn*.28*1.15,jn)
no=Image.open('a/male_casualsuit06/male_casualsuit06_normal.png').convert('RGB').resize((1024,1024),1)
half_=lambda y:np.interp(y,[.9,1.05,1.2,1.35,1.42,1.5],[.074,.066,.054,.048,.056,.07])
seen=(p[:,2]>0)&(abs(p[:,0])<half_(p[:,1])+.060)|(p[:,1]>1.44)&(abs(p[:,0])<.108);tn=len(k.t);t2=k.t.copy();t2[:,1]=np.maximum(t2[:,1],1-742/di.shape[0]);k.t=np.concatenate([k.t,t2]);k.f=k.f.copy();k.f[up,:,1]+=tn;wr=(~up)|(seen[k.f[:,:,0]].all(1)&~jv[k.f[:,:,0]].any(1))
p[~jv]-=normals(p,k.f[:,:,0])[~jv]*.004
# towards the zip the shirt goes back under the hoodie, and its hem ends with it
tee0=p[~jv].copy();teeN0=normals(p,k.f[:,:,0])[~jv];bk_=np.where(p[:,1]<1.45,.034*ss(half_(p[:,1])-.020,half_(p[:,1])+.008,abs(p[:,0])),.010*ss(.05,.09,abs(p[:,0])))*(~jv)*(p[:,2]>.02);p-=normals(p,k.f[:,:,0])*bk_[:,None]
hem=(~jv)&(p[:,1]<.99);p[hem,1]=np.maximum(p[hem,1],.945)
DEN=(p.copy(),k.t,k.f[wr]);tee=p[~jv];teeN=normals(p,k.f[:,:,0])[~jv];DENM=pbr(.86,tex=Image.fromarray(np.clip(di,0,255).astype('u1')).resize((1024,1024),1),nrm=no,doubleSided=True)
# shoes
st=np.asarray(Image.open('a/punkduck_tennis_shoes/tennisshoes.png').convert('RGB')).astype(float);bl=gaussian_filter(((st[...,2]-st[...,0])>18).astype(float),3)[...,None]>.05;st=np.where(bl,[226,224,220],st)
emit('shoes',P(shoe.v,shoe.W),shoe.t,shoe.f,shoe.W@C,pbr(.6,tex=Image.fromarray(np.clip(st,0,255).astype('u1')).resize((512,512),1)))
# hoodie
h=Cloth(b,'a/elvs_hooded_sweat_jacket1');hv=P(h.v,h.W);hW=np.asarray((h.W@C).todense());tr=h.f[:,:,0]
sl=sum(hW[:,NI[n]] for n in('armL','armR','foreL','foreR','handL','handR'));y=hv[:,1].copy();hood=ss(HOOD-.05,HOOD,y)*(1-ss(.3,.6,sl));body=(1-ss(.25,.7,sl))*(1-hood)
hv=smooth(hv,tr,body,45,.6)
zc=np.interp(y,[.9,1.05,1.2,1.35,1.45],[-.012,-.004,-.010,-.022,-.03]);A=np.interp(y,[.9,.94,1.0,1.1,1.25,1.36],[.166,.170,.181,.180,.176,.172]);B=np.interp(y,[.9,.94,1.0,1.1,1.25,1.36],[.124,.128,.140,.136,.130,.124])
th=np.arctan2(hv[:,0]/A,(hv[:,2]-zc)/B);E=np.stack([A*np.sign(np.sin(th))*abs(np.sin(th))**.86,hv[:,1],zc+B*np.sign(np.cos(th))*abs(np.cos(th))**.9],1)
k1=body*ss(1.40,1.30,y)*.86;hv+=(E-hv)*k1[:,None]
n0=normals(hv,tr);fold=.0045*np.sin(y*48+3*np.sin(th*1.5))*ss(1.25,1.02,y)*ss(.93,.99,y)+.004*np.sin(th*9+4*np.sin(y*14))*ss(1.3,1.1,y);hv+=n0*(fold*body)[:,None]
for s,x in(('L',1),('R',-1)):
    a,m,c=JP['arm'+s],JP['fore'+s],JP['hand'+s];sel=(hv[:,0]*x>0)&(sl>.3)
    lo=along(hv,m,c);t1=np.clip(along(hv,a,m),0,1);inlow=lo>0;q=np.clip(lo,0,1.15);q2=q*.56
    ax=np.where(inlow[:,None],m+(c-m)*q[:,None],a+(m-a)*t1[:,None]);d=hv-ax;dirn=np.where(inlow[:,None],c-m,m-a);dirn=dirn/np.linalg.norm(dirn,axis=1)[:,None];d-=dirn*(d*dirn).sum(1)[:,None];r=np.linalg.norm(d,axis=1)
    T_=np.where(inlow,1+q,t1);want=np.interp(T_,[0,.3,.7,1,1.6,1.8,1.9,2.2],[.070,.064,.061,.060,.060,.056,.047,.045]);ang=np.arctan2(d[:,0],d[:,2])
    ring=np.interp(T_,[.5,.8,1.4,1.82,1.86],[0,.0035,.007,.006,0])*np.sin(T_*27+1.6*np.sin(ang+x)+.8*np.sin(2*ang));wrk=ss(.18,.45,T_)
    ax2=np.where(inlow[:,None],m+(c-m)*q2[:,None],ax);tgt=ax2+d/np.maximum(r,1e-6)[:,None]*(want+ring)[:,None]
    hv+=(tgt-hv)*(sel*ss(.3,.75,sl)*wrk)[:,None]
    nw=np.zeros_like(hW);u=ss(-.12,.14,lo);nw[:,NI['arm'+s]]=1-u;nw[:,NI['fore'+s]]=u;kk=(sel*ss(.5,.9,sl)*wrk)[:,None];hW=hW*(1-kk)+nw*kk
# keep it clear of the shirt
sg=cKDTree(tee0);dist,ix=sg.query(hv);o=((hv-tee0[ix])*teeN0[ix]).sum(1);hv+=teeN0[ix]*(np.clip(.011-o,0,.03)*(body>.2)*(dist<.05))[:,None]
hv=smooth(hv,tr,body*.7,3,.5)
# open front
fr=(hv[:,2]>.0)&(hood<.98)|(hv[:,2]>.035);half=np.interp(hv[:,1],[.9,1.05,1.2,1.35,1.42,1.5],[.074,.066,.054,.048,.056,.07]);ins=fr&(abs(hv[:,0])<half)&(sl<.3)
sx=np.where(hv[:,0]>=0,1,-1);cut=ins[tr];cross=(sx[tr].min(1)!=sx[tr].max(1))&(hv[tr][:,:,2]>0).all(1)&fr[tr].any(1);keep=~(cut.all(1)|cross)
ed=ins.copy();hv[ed,0]=(sx*half)[ed];h.f=h.f[keep];tr=h.f[:,:,0]
rib=(ss(.962,.956,hv[:,1])*body);col=np.tile(np.array([.92,.92,1.0]),(len(hv),1))*(1-.16*rib[:,None]*(.5+.5*np.sign(np.sin(th*95))[:,None]))
ht=cKDTree(hv[np.unique(tr)]);wi=np.unique(tr);dd,ix=ht.query(DEN[0],k=6);ww=1/(dd+.004)**2;ww/=ww.sum(1)[:,None];near=(hW[wi][ix]*ww[...,None]).sum(1);k2=ss(.93,.99,DEN[0][:,1])*(~jv);tW=tW*(1-k2[:,None])+near*k2[:,None]
emit('denim',DEN[0],DEN[1],DEN[2],tW,DENM)
hN=normals(hv,tr);HC=dict(color=(.0125,.0118,.0135));emit('hoodie',hv,h.t,h.f,hW,pbr(.93,**HC,doubleSided=True),col=col,N=hN)
# extras: logo, zip, cords, watch
ev=[];ef=[];ec=[];ew=[]
def add(v_,f_,c,w):
    o=sum(len(q) for q in ev);ev.append(np.array(v_,float));ef.append(np.array(f_)+o);ec.append(np.tile(np.array(c,float),(len(v_),1)));ew.append(w if w.ndim==2 else np.tile(w,(len(v_),1)))
inuse=np.zeros(len(hv),bool);inuse[tr.ravel()]=True
def cast(xy,z0):  # point on the cloth in front (z0>0) or behind
    cand=np.where(inuse&(np.sign(hv[:,2]-zc)==np.sign(z0))&(sl<.4)&(hood<.6))[0];d2=((hv[cand][:,None,:2]-xy[None])**2).sum(2);o=np.argsort(d2,0)[:4];w=1/(np.take_along_axis(d2,o,0)+1e-7);w/=w.sum(0);q=hv[cand][o];nn=hN[cand][o];W4=hW[cand][o]
    n=(nn*w[...,None]).sum(0);n/=np.linalg.norm(n,axis=1)[:,None];n*=np.sign(n[:,2]*z0)[:,None];return np.c_[xy,(q[...,2]*w).sum(0)]+n*.0035,(W4*w[...,None]).sum(0)
def stroke(pts,cx,cy,sc,th_,z0,c):
    for a,e in zip(pts[:-1],pts[1:]):
        a=np.array(a,float);e=np.array(e,float);d=(e-a)/np.linalg.norm(e-a);n=np.array([-d[1],d[0]])*th_/2;a=a-d*th_*.35;e=e+d*th_*.35;N_=10;L_=[]
        for i in range(N_+1):
            m_=a+(e-a)*i/N_;L_+=[m_-n,m_+n]
        L_=np.array(L_)*sc;L_[:,0]*=(1 if z0>0 else -1);v3,w3=cast(L_+[cx,cy],z0);F=[]
        for i in range(N_):
            q=2*i;F+=[[q,q+2,q+1],[q+1,q+2,q+3]]
        add(v3,F if z0<0 or 1 else F,c,w3)
def code(cx,cy,sc,z0,c,t=.17):
    stroke([(-.75,.5),(-1.45,0),(-.75,-.5)],cx,cy,sc,t,z0,c);stroke([(.28,.72),(-.28,-.72)],cx,cy,sc,t,z0,c);stroke([(.75,.5),(1.45,0),(.75,-.5)],cx,cy,sc,t,z0,c)
code(.112,1.305,.0205,1,(.86,.86,.86));code(0,1.235,.072,-1,(.80,.80,.80),.15)
def tube(P_,r,c,w,n=6,cap=True):
    P_=np.array(P_,float);V=[];F=[]
    for i,q in enumerate(P_):
        d=P_[min(i+1,len(P_)-1)]-P_[max(i-1,0)];d/=np.linalg.norm(d);a=np.cross(d,[0,0,1.]);a=a/np.linalg.norm(a) if np.linalg.norm(a)>1e-3 else np.array([1.,0,0]);e=np.cross(d,a);rr=r if np.isscalar(r) else r[i]
        for j in range(n):t=2*np.pi*j/n;V.append(q+(a*np.cos(t)+e*np.sin(t))*rr)
    for i in range(len(P_)-1):
        for j in range(n):a=i*n+j;e=i*n+(j+1)%n;F+=[[a,a+n,e],[e,a+n,e+n]]
    add(V,F,c,np.repeat(w,n,0) if w.ndim==2 else w)
for s in(1,-1):   # zip along both edges, and the cords
    ys=np.linspace(.925,1.40,34);xs=np.interp(ys,[.9,1.05,1.2,1.35,1.42,1.5],[.074,.066,.054,.048,.056,.07])
    q,w=cast(np.c_[xs*s,ys],1);tube(q-[s*.001,0,.0015],.0032,(.030,.030,.032),w,5)
    q2=np.repeat(q,3,0)[1:-1];q2,w2=cast(np.c_[np.interp(np.linspace(.93,1.395,95),ys,xs)*s,np.linspace(.93,1.395,95)],1)
    for i in range(0,95,1):
        c_=q2[i]-[s*.0035,0,.001];d=np.array([.0022,.0014,.0016]);V=[c_+d*[a,e,g_] for a in(-1,1) for e in(-1,1) for g_ in(-1,1)];add(V,[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[1,5,7],[1,7,3]],(.42,.38,.31),w2[i])
    x0=.071*s;ys=np.linspace(1.405,1.262 if s<0 else 1.245,9);q,w=cast(np.c_[np.interp(ys,[1.245,1.405],[.068,.080])*s,ys],1);q[:,2]+=.0035;w_=w.mean(0);tube(q,.0032,(.022,.022,.024),w,6);tube(np.array([q[-1],q[-1]-[0,.019,0]]),.0040,(.33,.32,.32),w[-2:],7)
# watch on the left wrist
a,c=JP['foreL'],JP['handL'];d=(c-a)/np.linalg.norm(c-a);wc=a+(c-a)*.90;near=v[(abs((v-wc)@d)<.012)&(np.linalg.norm(v-wc,axis=1)<.06)];wc=wc+((near-wc).mean(0)-d*((near-wc).mean(0)@d))
out=np.array([.93,0,.36]);out-=d*(out@d);out/=np.linalg.norm(out);bk=np.cross(d,out);ro=np.ptp((near-wc)@out)/2+.0035;rb=np.ptp((near-wc)@bk)/2+.0035;V=[];F=[];n=28
for i in range(n):
    t=2*np.pi*i/n;e=out*np.cos(t)*ro+bk*np.sin(t)*rb;V+=[wc+e-d*.0105,wc+e*1.05-d*.0100,wc+e*1.05+d*.0100,wc+e+d*.0105];j=(i+1)%n
    for g_ in range(3):F+=[[4*i+g_,4*j+g_,4*i+g_+1],[4*i+g_+1,4*j+g_,4*j+g_+1]]
fw=one('foreL',1)[0]*.35+one('handL',1)[0]*.65;add(V,F,(.018,.018,.02),fw)
def slab(c0,hx,hy,hz,c,r=.35):
    n=20;V=[];F=[]
    for lv,(z,s_) in enumerate(((-hz,1),(hz*.55,1),(hz,.86))):
        for i in range(n):
            t=2*np.pi*(i+.5)/n;cx,sy=np.cos(t),np.sin(t);k_=1/((abs(cx)**5+abs(sy)**5)**.2);V.append(c0+bk*cx*k_*hx*s_+d*sy*k_*hy*s_+out*z)
    V.append(c0+out*hz)
    for lv in range(2):
        for i in range(n):a_=lv*n+i;e=lv*n+(i+1)%n;F+=[[a_,e,a_+n],[a_+n,e,e+n]]
    F+=[[2*n+i,2*n+(i+1)%n,3*n] for i in range(n)];add(V,F,c,fw)
slab(wc+out*(ro+.003),.0185,.021,.0055,(.10,.10,.11));slab(wc+out*(ro+.0085),.0165,.019,.0012,(.006,.007,.010))
EV=np.concatenate(ev);EF=np.concatenate(ef);EF3=np.stack([EF,np.zeros_like(EF)],2);emit('trim',EV,np.zeros((1,2)),EF3,np.concatenate(ew),pbr(.42,doubleSided=True),col=np.concatenate(ec)**(1/1.0))
