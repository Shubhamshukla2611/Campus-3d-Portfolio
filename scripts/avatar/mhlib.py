import numpy as np, json, glob, struct, io
from scipy.sparse import csr_matrix, diags
from PIL import Image
def obj(p):
    v=[];t=[];f=[];g=[];cur=''
    for l in open(p,encoding='utf-8',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': v.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': t.append([float(x) for x in s[1:3]])
        elif s[0]=='g': cur=' '.join(s[1:])
        elif s[0]=='f':
            c=[(int(q.split('/')[0])-1, int(q.split('/')[1])-1 if '/' in q and q.split('/')[1] else 0) for q in s[1:]]
            for i in range(1,len(c)-1): f.append((c[0],c[i],c[i+1])); g.append(cur)
    return np.array(v),np.array(t) if t else np.zeros((1,2)),np.array(f),np.array(g)   # f: n,3,(v,vt)
class Base:
    def __init__(s):
        s.v,s.t,s.f,s.g=obj('b/3dobjs/base.obj'); s.rest=s.v.copy()
        w=json.load(open('b/rigs/default_weights.mhw'))['weights']; s.sk=json.load(open('b/rigs/default.mhskel'))
        s.bones=list(s.sk['bones']); r=[];c=[];d=[]
        for b,l in w.items():
            j=s.bones.index(b)
            for i,x in l: r.append(i);c.append(j);d.append(x)
        W=csr_matrix((d,(r,c)),shape=(len(s.v),len(s.bones))); n=np.asarray(W.sum(1)).ravel(); n[n==0]=1; s.W=diags(1/n)@W
    def target(s,name,k=1.0):
        p='b/targets/'+name+'.target'
        a=np.array([[float(x) for x in l.split()] for l in open(p) if l.strip() and not l.startswith('#')]); 
        if len(a): s.v[a[:,0].astype(int)]+=a[:,1:]*k
    def both(s,name,k=1.0):  # left and right
        d,n=name.split('/'); s.target(f'{d}/l-{n}',k); s.target(f'{d}/r-{n}',k)
    def joint(s,b,e='head'): return s.v[s.sk['joints'][s.sk['bones'][b][e]]].mean(0)
class Cloth:
    def __init__(s,base,folder,W=None):
        p=glob.glob(folder+'/*.mhclo')[0]; o=glob.glob(folder+'/*.obj')[0]
        s.v0,s.t,s.f,s.g=obj(o); sc={};idx=[];ws=[];off=[];mode=None;s.dele=set()
        for l in open(p,encoding='utf-8',errors='ignore'):
            q=l.split()
            if not q or q[0].startswith('#'): continue
            if q[0] in('x_scale','y_scale','z_scale'): sc[q[0][0]]=(int(q[1]),int(q[2]),float(q[3])); continue
            if q[0]=='verts': mode='v'; continue
            if q[0]=='delete_verts': mode='d'; continue
            if mode=='v' and q[0].lstrip('-').isdigit():
                if len(q)>=9: idx.append([int(x) for x in q[:3]]);ws.append([float(x) for x in q[3:6]]);off.append([float(x) for x in q[6:9]])
                elif len(q)==1: idx.append([int(q[0])]*3);ws.append([1,0,0]);off.append([0,0,0])
            elif mode=='d':
                i=0
                while i<len(q):
                    if i+2<len(q) and q[i+1]=='-': s.dele|=set(range(int(q[i]),int(q[i+2])+1)); i+=3
                    else: s.dele.add(int(q[i])); i+=1
        s.idx=np.array(idx);s.ws=np.array(ws);off=np.array(off); assert len(idx)==len(s.v0),(len(idx),len(s.v0))
        k=[abs(base.v[sc[a][0],i]-base.v[sc[a][1],i])/sc[a][2] if a in sc else 1 for i,a in enumerate('xyz')]
        s.v=np.einsum('ij,ijk->ik',s.ws,base.v[s.idx])+off*k
        n=len(s.v); M=csr_matrix((s.ws.ravel(),(np.repeat(np.arange(n),3),s.idx.ravel())),shape=(n,len(base.v)))
        W=M@base.W; W.data=np.clip(W.data,0,None); q=np.asarray(W.sum(1)).ravel();q[q==0]=1; s.W=diags(1/q)@W
def normals(v,f):
    key=np.unique(np.round(v,4),axis=0,return_inverse=True)[1].ravel()
    a,b,c=v[f[:,0]],v[f[:,1]],v[f[:,2]]; n=np.cross(b-a,c-a); N=np.zeros((key.max()+1,3))
    for i in range(3): np.add.at(N,key[f[:,i]],n)
    N/=np.maximum(np.linalg.norm(N,axis=1),1e-12)[:,None]; return N[key]
def split(v,t,f,W):  # one vertex per (position, uv) pair
    p=f.reshape(-1,2); u,inv=np.unique(p,axis=0,return_inverse=True); 
    return u[:,0],t[u[:,1]] if len(t)>1 else np.zeros((len(u),2)),inv.reshape(-1,3)
def smooth(v,f,sel,n=1,k=.5):
    key=np.unique(np.round(v,5),axis=0,return_inverse=True)[1].ravel(); m=key.max()+1
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); e=key[e]; A=csr_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(m,m)); A=((A+A.T)>0).astype(float); D=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    p=np.zeros((m,3)); p[key]=v; s=np.zeros(m); s[key]=sel; 
    for _ in range(n): p+=(D@p-p)*(k*s)[:,None]
    return p[key]
class GLB:
    def __init__(s): s.b=bytearray(); s.j=dict(asset={'version':'2.0'},extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=[{'nodes':[]}],nodes=[],meshes=[],materials=[],textures=[],images=[],samplers=[{'magFilter':9729,'minFilter':9987}],accessors=[],bufferViews=[],skins=[])
    def view(s,d,target=None):
        while len(s.b)%4: s.b.append(0)
        o=len(s.b); s.b+=d; v={'buffer':0,'byteOffset':o,'byteLength':len(d)}; 
        if target: v['target']=target
        s.j['bufferViews'].append(v); return len(s.j['bufferViews'])-1
    def acc(s,a,ct,ty,target=None,norm=False,mm=False,pad=0):
        raw=np.concatenate([a,np.zeros((len(a),pad),a.dtype)],1) if pad else a
        d={'bufferView':s.view(raw.tobytes(),target),'componentType':ct,'count':len(a),'type':ty}
        if pad: s.j['bufferViews'][-1]['byteStride']=raw.shape[1]*raw.itemsize
        if norm: d['normalized']=True
        if mm: d['min']=[int(x) for x in a.min(0)];d['max']=[int(x) for x in a.max(0)]
        s.j['accessors'].append(d); return len(s.j['accessors'])-1
    def image(s,im,fmt='JPEG',q=88):
        o=io.BytesIO(); im.save(o,fmt,quality=q); s.j['images'].append({'bufferView':s.view(o.getvalue()),'mimeType':'image/'+fmt.lower()}); s.j['textures'].append({'source':len(s.j['images'])-1,'sampler':0}); return len(s.j['textures'])-1
    def save(s,p):
        while len(s.b)%4: s.b.append(0)
        s.j['buffers']=[{'byteLength':len(s.b)}]; j={k:v for k,v in s.j.items() if v!=[]}; j=json.dumps(j,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
        open(p,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.b))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.b),0x004E4942)+bytes(s.b))
