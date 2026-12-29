from mhlib import *
def rot(a,b):  # rotation taking direction a to b
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b;K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axis(u,deg):
    u=np.array(u,float);u/=np.linalg.norm(u);t=np.radians(deg);K=np.array([[0,-u[2],u[1]],[u[2],0,-u[0]],[-u[1],u[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def blend(R,k):
    t=np.arccos(np.clip((np.trace(R)-1)/2,-1,1)); 
    if t<1e-6:return np.eye(3)
    u=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]]);return axis(u,np.degrees(t*k))
def relax(b):  # standing at ease: arms down, legs under the body, fingers a little curled
    S=b.sk['bones'];J={n:b.joint(n) for n in b.bones};D={}
    for s in 'LR':
        x=1 if s=='L' else -1
        up=J[f'lowerarm01.{s}']-J[f'upperarm01.{s}'];lo=J[f'wrist.{s}']-J[f'lowerarm01.{s}']
        U=rot(up,np.array([x*.25,-1,-.03])); D[f'shoulder01.{s}']=blend(U,.3);D[f'upperarm01.{s}']=blend(U,.92);D[f'upperarm02.{s}']=U
        L=rot(U@lo,np.array([x*.04,-1,.22]))@U; turn=axis([0,1,0],0)
        D[f'lowerarm01.{s}']=L;D[f'lowerarm02.{s}']=L;D[f'wrist.{s}']=L
        palm=L
        for f in range(1,6):
            a=J.get(f'finger{f}-1.{s}');e=J.get(f'finger{f}-3.{s}')
            if a is None: continue
            d=L@(e-a);side=np.array([0,0,1.]);ax=np.cross(d,np.array([-x,0,0.]));k=[0,14,16,20,24,28][f] if f>1 else 8
            for q in(1,2,3):D[f'finger{f}-{q}.{s}']=axis(ax,k*q)@L if q>0 else L
        th=J[f'lowerleg01.{s}']-J[f'upperleg01.{s}'];sh=J[f'foot.{s}']-J[f'lowerleg01.{s}']
        T=rot(th,np.array([x*.045,-1,.02]));D[f'upperleg01.{s}']=T;D[f'upperleg02.{s}']=T
        H=rot(sh,np.array([x*.03,-1,-.04]));D[f'lowerleg01.{s}']=H;D[f'lowerleg02.{s}']=H;D[f'foot.{s}']=axis([0,1,0],-x*3)
        for n in b.bones:
            if n.startswith('toe') and n.endswith(s):D[n]=D[f'foot.{s}']
    M={}
    def m(n):
        if n in M:return M[n]
        p=S[n]['parent'];P=m(p) if p else (np.eye(3),np.zeros(3))
        R=D.get(n,P[0]);h=P[0]@J[n]+P[1];M[n]=(R,h-R@J[n]);return M[n]
    for n in b.bones:m(n)
    R=np.array([M[n][0] for n in b.bones]);T=np.array([M[n][1] for n in b.bones])
    def apply(v,W):
        A=(W@R.reshape(len(R),9)).reshape(-1,3,3);return np.einsum('nij,nj->ni',A,v)+W@T
    return apply,{n:M[n][0]@J[n]+M[n][1] for n in b.bones}
KEEP={'hips':'root','spine':'spine04','chest':'spine02','neck':'neck01','head':'head'}
for s in 'LR':KEEP.update({f'shoulder{s}':f'clavicle.{s}',f'arm{s}':f'upperarm01.{s}',f'fore{s}':f'lowerarm01.{s}',f'hand{s}':f'wrist.{s}',f'thigh{s}':f'upperleg01.{s}',f'shin{s}':f'lowerleg01.{s}',f'foot{s}':f'foot.{s}',f'toes{s}':f'toe2-1.{s}'})
NAMES=list(KEEP);PARENT={'spine':'hips','chest':'spine','neck':'chest','head':'neck'}
for s in 'LR':PARENT.update({f'shoulder{s}':'chest',f'arm{s}':f'shoulder{s}',f'fore{s}':f'arm{s}',f'hand{s}':f'fore{s}',f'thigh{s}':'hips',f'shin{s}':f'thigh{s}',f'foot{s}':f'shin{s}',f'toes{s}':f'foot{s}'})
def merge(b):
    inv={v:k for k,v in KEEP.items()};S=b.sk['bones'];C=np.zeros((len(b.bones),len(NAMES)))
    for i,n in enumerate(b.bones):
        q=n
        for s in 'LR':
            if n.startswith('toe') and n.endswith('.'+s):q=f'toe2-1.{s}'
        while q not in inv:q=S[q]['parent'] or 'root'
        C[i,NAMES.index(inv[q])]=1
    return csr_matrix(C)
