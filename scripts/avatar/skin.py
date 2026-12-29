v=P(b.v,b.W);W=b.W@C;Wd=np.asarray(W.todense())
eye=(P(np.array([b.joint('eye.L')]),csr_matrix(np.eye(1,len(b.bones),b.bones.index('head'))))[0]+P(np.array([b.joint('eye.R')]),csr_matrix(np.eye(1,len(b.bones),b.bones.index('head'))))[0])/2
arm=sum(Wd[:,NI[n]] for n in('foreL','foreR','handL','handR'));hd=Wd[:,NI['head']]+Wd[:,NI['neck']]
def along(p,a,c):d=c-a;return (p-a)@d/(d@d)
side=np.where(v[:,0]>0,1,0)
tf=np.where(side,along(v,JP['foreL'],JP['handL']),along(v,JP['foreR'],JP['handR']))
show=((hd>.15)|(v[:,1]>eye[1]-.25)&(abs(v[:,0])<.12))|((arm>.6)&(tf>.32))
f=b.f[b.g=='body'];f=f[show[f[:,:,0]].all(1)]
# paint
T=2048;tex=np.asarray(Image.open(glob.glob('a/young_caucasian_male/*diffuse.png')[0]).convert('RGB')).astype(float)
tex=tex@np.eye(3);m=tex[1300:1500,900:1000].mean((0,1))
pos=np.full((T,T,3),np.nan);nr=np.zeros((T,T,3));NN=normals(v,b.f[b.g=='body'][:,:,0])
hf=f[(hd[f[:,:,0]]>.15).all(1)|(v[f[:,:,0]][:,:,1]>eye[1]-.25).all(1)]
for t in hf:
    q=b.t[t[:,1]]*[T,-T]+[0,T];lo=np.floor(q.min(0)).astype(int);hi=np.ceil(q.max(0)).astype(int)+1;lo=np.maximum(lo,0);hi=np.minimum(hi,T)
    if (hi<=lo).any():continue
    y,x=np.mgrid[lo[1]:hi[1],lo[0]:hi[0]]+.5;d=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(q[1,1]-q[0,1])
    if abs(d)<1e-9:continue
    w1=((x-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(y-q[0,1]))/d;w2=((q[1,0]-q[0,0])*(y-q[0,1])-(x-q[0,0])*(q[1,1]-q[0,1]))/d;w0=1-w1-w2
    k=(w0>-.08)&(w1>-.08)&(w2>-.08);p=v[t[:,0]];n=NN[t[:,0]];yy,xx=np.where(k)
    pos[yy+lo[1],xx+lo[0]]=w0[k][:,None]*p[0]+w1[k][:,None]*p[1]+w2[k][:,None]*p[2];nr[yy+lo[1],xx+lo[0]]=w0[k][:,None]*n[0]+w1[k][:,None]*n[1]+w2[k][:,None]*n[2]
have=~np.isnan(pos[...,0]);X=np.nan_to_num(pos[...,0]-eye[0],nan=9);Y=np.nan_to_num(pos[...,1]-eye[1],nan=9);Z=np.nan_to_num(pos[...,2]-eye[2],nan=-9)
tone=np.array(TONE)/255.;g=np.maximum(tex,2)/255.;lum=g.mean(2,keepdims=True);red=g/lum
skin=tone*(lum/ .74)**1.05*(red/red[1300:1500,900:1000].mean((0,1)))**.8
nz=rng.normal(size=(T,T));fine=nz-gaussian_filter(nz,1.2);fine/=fine.std();mid=gaussian_filter(rng.normal(size=(T,T)),3);mid/=mid.std();blot=gaussian_filter(rng.normal(size=(T,T)),26);blot/=blot.std()
skin*=1+.018*blot[...,None]
def put(mask,color,k=1):
    global skin;a=np.clip(mask*k,0,1)[...,None];skin=skin*(1-a)+np.array(color)/255.*a
L=LMK;BROW=(.0100,.0500,.0118,.0062);aX=abs(X);front=Z>-.03
# beard: jaw line, chin, moustache
jaw=ss(L['mouth']+.012,L['mouth']-.022,Y+.25*np.clip(.05-aX,0,.05))*ss(-.105,-.06,Z)
cheek=ss(.040,.056,aX)*ss(L['nose']+.004,L['mouth'],Y)*ss(-.1,-.075,Z)*ss(-.02,-.05,Z+0*X)
under=ss(L['chin']-.022,L['chin']-.002,Y+.22*np.clip(-Z-.01,0,.08))
mo=ss(L['nose']+.0005,L['nose']-.0035,Y+.12*aX)*ss(L['lip']-.0045,L['lip']+.0005,Y+.42*np.clip(aX-.004,0,.03))*ss(.0285,.0225,aX)*(Z>-.02)
soul=ss(.013,.006,aX)*ss(L['low']+.001,L['low']-.004,Y)*(Z>-.02)
be=np.clip(np.maximum.reduce([jaw*under*.72,cheek*.55*under,mo*1.12,soul*.8]),0,1)*(1-ss(L['mouth']+.012,L['mouth']+.003,Y)*ss(L['low']-.003,L['low']+.002,Y)*ss(.027,.022,aX))
be=np.clip(be*(.62+.13*mid+.40*fine),0,.9);put(be*have,(52,38,33),.80)
# lips a little rosier
lips=ss(.0265,.021,aX)*ss(L['low']-.001,L['low']+.003,Y)*ss(L['lip']+.001,L['lip']-.002,Y+.12*aX)*(Z>-.01);put(lips*have,(186,112,104),.5)
# eyebrows
for s in(1,-1):
    u=(X*s-BROW[0])/(BROW[1]-BROW[0]);mu=BROW[2]+BROW[3]*np.sin(np.clip(u,0,1)*np.pi*.72)-.004*np.clip(u-.75,0,1);th=.0056*np.clip(1.15-.75*u,0,1)*ss(-.06,.1,u)
    m=np.exp(-((Y-mu)/np.maximum(th,1e-4))**4)*(u>-.08)*(u<1.03)*(Z>-.03);put(m*have*(.84+.16*np.clip(fine,-1,1)),(32,24,22),.93)
# soft shade round the eyes
e=np.exp(-(((aX-.0315)/.019)**2+((Y+.001)/.0125)**2)**2)*(Z>-.03);put(e*have,(120,78,62),.28)
# scalp under the hair
hair=HAIRMASK(X,Y,Z);put(hair*have,(26,20,18),.96)
skin=np.where(have[...,None]|True,skin,tone);im=Image.fromarray((np.clip(skin,0,1)*255).astype('u1')).resize((1024,1024),1)
emit('skin',v,b.t,f,W,pbr(.62,tex=im))
# eyes and lashes
e=Cloth(b,'b/eyes/low-poly');ei=np.asarray(Image.open('b/eyes/materials/brown_eye.png').convert('RGB')).astype(float);sat=(ei.max(2)-ei.min(2))/np.maximum(ei.max(2),1);dark=(sat>.45)|(ei.max(2)<70)
dk=gaussian_filter(dark.astype(float),2)[...,None];ei=ei*(1-dk)*.93+dk*(ei*[.42,.62,.75]+4);emit('eyes',P(e.v,e.W),e.t,e.f,e.W@C,pbr(.12,tex=Image.fromarray(np.clip(ei,0,255).astype('u1')).resize((256,256),1)))
