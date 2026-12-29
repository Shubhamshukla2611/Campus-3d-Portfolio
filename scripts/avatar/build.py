import sys
from pose import *
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
rng=np.random.default_rng(7)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
b=Base()
exec(open('face.py').read())           # shape of face and body
ap,J=relax(b);C=merge(b);NI={n:i for i,n in enumerate(NAMES)}
shoe=Cloth(b,'a/punkduck_tennis_shoes');low=ap(shoe.v,shoe.W)[:,1].min();S=.1*1.02
P=lambda v,W:(ap(v,W)-[0,low,0])*S
JP={k:(J[v]-[0,low,0])*S for k,v in KEEP.items()}
G=GLB();G.j['nodes']=[{'name':n,'translation':(JP[n]-(JP[PARENT[n]] if n in PARENT else 0)).round(5).tolist(),'children':[]} for n in NAMES]
for n in NAMES:
    if n in PARENT:G.j['nodes'][NI[PARENT[n]]]['children'].append(NI[n])
for n in G.j['nodes']:
    if not n['children']:del n['children']
ib=np.tile(np.eye(4),(len(NAMES),1,1))
HALF=1.02;MID=np.array([0,.95,0.])  # shapes are stored as whole numbers within this cube
for n in NAMES:ib[NI[n]]=np.diag([HALF]*3+[1.]);ib[NI[n],3,:3]=MID-JP[n]
G.j['skins']=[{'joints':list(range(len(NAMES))),'inverseBindMatrices':G.acc(ib.astype('f4').reshape(-1,16),5126,'MAT4'),'skeleton':0}]
def emit(name,v,t,f,W,mat,col=None,N=None):
    if N is None:N=normals(v,f[:,:,0])
    i,uv,tri=split(v,t,f,W);a=tri;q=v[i][a];ok=np.linalg.norm(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=1)>1e-10;tri=tri[ok]
    w=np.asarray(W.todense() if hasattr(W,'todense') else W)[i];o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1)[:,None]
    if np.isnan(v[i]).any() or np.isnan(ww).any() or np.isnan(N[i]).any():print('NaN in',name,np.isnan(v[i]).sum(),np.isnan(ww).sum(),np.isnan(N[i]).sum())
    q=np.round(ww*255).astype(int);q[:,0]+=255-q.sum(1);o[q==0]=0
    A={'POSITION':G.acc(np.round((v[i]-MID)/HALF*32767).astype('i2'),5122,'VEC3',34962,norm=True,mm=True,pad=1),'NORMAL':G.acc(np.round(N[i]*127).astype('i1'),5120,'VEC3',34962,norm=True,pad=1),'JOINTS_0':G.acc(o.astype('u1'),5121,'VEC4',34962),'WEIGHTS_0':G.acc(q.astype('u1'),5121,'VEC4',34962,norm=True)}
    if 'pbrMetallicRoughness' in mat and ('baseColorTexture' in mat['pbrMetallicRoughness'] or 'normalTexture' in mat):q2=uv*[1,-1]+[0,1];A['TEXCOORD_0']=G.acc(np.round(np.clip(q2,0,1)*65535).astype('u2'),5123,'VEC2',34962,norm=True) if q2.min()>-.01 and q2.max()<1.01 else G.acc(q2.astype('f4'),5126,'VEC2',34962)
    if col is not None:
        c=np.concatenate([np.clip(col[i],0,1)*255,np.full((len(i),1),255)],1).round().astype('u1');A['COLOR_0']=G.acc(c,5121,'VEC4',34962,norm=True)
    mat['name']=name;G.j['materials'].append(mat);G.j['meshes'].append({'name':name,'primitives':[{'attributes':A,'indices':G.acc(tri.ravel().astype('u2' if len(i)<65536 else 'u4'),5123 if len(i)<65536 else 5125,'SCALAR',34963),'material':len(G.j['materials'])-1}]})
    G.j['nodes'].append({'mesh':len(G.j['meshes'])-1,'skin':0,'name':name});TOP.append(len(G.j['nodes'])-1);print(name,len(i),'verts',len(tri),'tris')
TOP=[0]
def pbr(rough,color=(1,1,1),tex=None,nrm=None,metal=0,**k):
    m={'pbrMetallicRoughness':{'baseColorFactor':[*color,1],'metallicFactor':metal,'roughnessFactor':rough},**k}
    if tex is not None:m['pbrMetallicRoughness']['baseColorTexture']={'index':G.image(tex)}
    if nrm is not None:m['normalTexture']={'index':G.image(nrm,q=85)}
    return m
def one(name,n):W=np.zeros((n,len(NAMES)));W[:,NI[name]]=1;return W
def noise(p,s,seed=0):  # smooth, repeatable bumps
    r=np.random.default_rng(seed);o=np.zeros(len(p))
    for _ in range(9):k=r.normal(size=3)*s;o+=np.sin(p@k+r.uniform(0,6.3))
    return o/4
exec(open('skin.py').read());exec(open('clothes.py').read());exec(open('hair.py').read())
G.j['scenes'][0]['nodes']=TOP;G.save(sys.argv[1] if len(sys.argv)>1 else 'avatar.glb')
import os;print('KB',os.path.getsize(sys.argv[1] if len(sys.argv)>1 else 'avatar.glb')>>10)
