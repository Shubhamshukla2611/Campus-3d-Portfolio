import numpy as np,json
from scipy.ndimage import maximum_filter,minimum_filter,gaussian_filter1d
from PIL import Image,ImageDraw
c=np.array(json.load(open('cams.json')));h=np.fromfile('heights.bin','u1').reshape(len(c),256,256,2).astype(float);H=(h[...,0]*256+h[...,1])/400-20
N=256;Z=22;S=c[:,0];cam=c[:,[1,3]];vw=c[:,[4,6]]-cam;L=np.linalg.norm(vw,axis=1);vw/=L[:,None];ctr=cam+vw*5;rg=np.stack([-vw[:,1],vw[:,0]],1)  # to the right of the view (x,z)
bl=[];edge=[]
for i in range(len(c)):   # a drop or rise of more than a step, and the room his body needs beside it
    q=H[i];e=(maximum_filter(q,3)-minimum_filter(q,3))>.32;e|=(30<c[i,0]<32)&(q>.3);edge.append(e);bl.append(maximum_filter(e.astype('u1'),9)>0)
bl=np.array(bl)
def look(i,p):
    col=((p[...,0]-ctr[i,0]+Z/2)/Z*N).astype(int);row=((ctr[i,1]+Z/2-p[...,1])/Z*N).astype(int);ok=(col>=0)&(col<N)&(row>=0)&(row<N);col=np.clip(col,0,N-1);row=np.clip(row,0,N-1)
    return np.where(ok,H[i][row,col],np.nan),np.where(ok,bl[i][row,col],True)
D=np.array([3.2,3.7,4.2,4.8,5.4,6,6.8,7.6,8.4,9.6,11,12.4]);A=np.arange(-9,10)*.3;SD,SA=[x.ravel() for x in np.meshgrid(D,A,indexing='ij')];M=len(SD)
boards=[(3.8,5.2,1),(7,8.8,1),(15.6,16.9,1),(16.85,18,-1),(18,19.1,1),(21.3,23,1),(25.6,27.3,1),(30.1,32,1)]
def want(s):
    w=-1.05
    if s<.45:w=.95
    for a,b,x in boards:
        if a-.15<=s<=b+.15:w=-1.35*x
    return w
END=393;P=np.array([cam[i]+vw[i]*SD[:,None]+rg[i]*SA[:,None] for i in range(END+1)]);cost=None;back=[]
gy=[];bad=[]
for i in range(END+1):
    y,b=look(i,P[i]);gy.append(y);bad.append(b|np.isnan(y))
def best(i):  # far enough for his feet to be in the picture where the view goes up
    up=np.arctan2(c[i,5]-c[i,2],L[i]);feet=(c[i,2]-(c[i,2]-1.75 if c[i,2]>2.5 else 0))/np.tan(max(np.radians(25)-up,.16))+.55
    return float(np.clip(max(4.9,feet),4.9,8.6)) if c[i,0]<4 else 4.9+7*float(np.clip(min(c[i,0]-29.6,32.6-c[i,0])/.7,0,1))
def unary(i):
    w=want(S[i]);u=.55*(SA-w*SD/4.5)**2+.25*(SD-best(i))**2;u+=np.where(abs(SA)<.45,.8,0)+np.where((SD>8.5)&~(29.6<S[i]<32.6),9,0);u+=np.where(bad[i],400,0);return u
cost=unary(0)+np.where((abs(SA-1.8)<.2)&(SD==8.4),0,5)
for i in range(1,END+1):
    a=P[i-1][:,None];b=P[i][None];d=np.linalg.norm(a-b,axis=2);cd=np.linalg.norm(cam[i]-cam[i-1]);t=.35*(d-cd)**2+.10*d**2+3*np.maximum(d-2.7,0)**2;dy=abs(gy[i-1][:,None]-gy[i][None]);t+=np.where(dy>.6*d+.2,300,0)+3*np.maximum(dy-.03,0)
    for k in(.25,.5,.75):
        q=a+(b-a)*k;yy,bb=look(i,q);t+=np.where(bb|np.isnan(yy),120,0);t+=np.where(abs(yy-(gy[i-1][:,None]*(1-k)+gy[i][None]*k))>.4,60,0)
    tot=cost[:,None]+np.nan_to_num(t,nan=500);back.append(tot.argmin(0));cost=tot.min(0)+unary(i)
k=int(cost.argmin());print('cost',cost.min());K=[k]
for b in back[::-1]:k=int(b[k]);K.append(k)
K=K[::-1];p=np.array([P[i][k] for i,k in enumerate(K)]);hit=[S[i] for i,k in enumerate(K) if bad[i][k]];print('blocked at',hit)
sm=gaussian_filter1d(p,1.6,axis=0,mode='nearest')
def chk(q):
    r=[]
    for i in range(1,len(q)):
        for t in np.linspace(0,1,9)[1:]:
            x=q[i-1]+(q[i]-q[i-1])*t;y,b=look(i,x)
            if b or np.isnan(y):r.append(round(S[i-1]+.1*t,2))
    return r
for it in range(25):  # smooth where there is room, stay on the found way where there is not
    r=sorted({int(x*10+.5) for x in chk(sm)});
    if not r:break
    w=np.zeros(len(p));w[[min(max(j+o,0),len(p)-1) for j in r for o in(-1,0,1)]]=1;w=np.maximum(gaussian_filter1d(w,1.2)*1.3,0).clip(0,1)[:,None]*.5;sm=sm*(1-w)+p*w
# down the library steps: through the widest gap between the potted palms, then round the bed
hand={23.4: (-22.2, -228.2), 23.5: (-20.1, -228.6), 23.6: (-18.0, -229.0), 23.7: (-15.9, -229.4), 23.8: (-13.7, -229.55), 23.9: (-11.5, -229.4), 24.0: (-9.36, -228.68), 24.1: (-8.28, -228.37), 24.2: (-7.41, -228.72), 24.3: (-6.83, -229.64), 24.4: (-6.22, -230.74), 24.5: (-5.4, -231.76), 24.6: (-4.36, -232.66), 24.7: (-3.26, -233.6), 24.8: (-2.28, -234.68), 24.9: (-1.7, -235.88), 25.0: (-1.55, -237.08), 25.1: (-1.59, -238.24), 25.2: (-1.69, -239.3), 25.3: (-1.79, -240.26), 25.4: (-1.85, -240.85), 25.5: (-1.89, -241.38), 25.6: (-1.91, -241.87), 25.7: (-1.92, -242.32), 25.8: (-1.91, -242.72), 25.9: (-1.89, -243.12), 26.0: (-1.88, -243.51), 26.1: (-1.84, -243.84), 26.2: (-1.78, -244.17), 26.3: (-1.7, -244.5), 26.4: (-1.5, -245.1)}
print('joins at',sm[258:266].round(1).tolist())
for k_,v_ in hand.items():sm[round(k_*10)]=v_
sm[233:240]=[sm[232]+(sm[240]-sm[232])*(q_/8) for q_ in range(1,8)] if False else sm[233:240]
print('to the steps',[(round(23+.1*q_,1),*sm[230+q_].round(1)) for q_ in range(12)])
# at the end he goes on over the grass, so that the drone keeps him in the picture
last=sm[387];sm=np.concatenate([sm[:388],[last+(np.array([-34.,-479.5])-last)*(q_/(len(sm)+9-388)) for q_ in range(1,len(sm)+10-388)]]);H=np.concatenate([H,np.repeat(H[-1:],9,0)]);bl=np.concatenate([bl,np.repeat(bl[-1:],9,0)]);edge=list(edge)+[edge[-1]]*9;ctr=np.concatenate([ctr,np.repeat(ctr[-1:],9,0)]);cam=np.concatenate([cam,np.repeat(cam[-1:],9,0)]);vw=np.concatenate([vw,np.repeat(vw[-1:],9,0)]);rg=np.concatenate([rg,np.repeat(rg[-1:],9,0)]);S=np.arange(len(S)+9)/10
print('after smoothing',chk(sm));np.save('way.npy',sm)
rel=sm-cam[:len(sm)];dd=(rel*vw[:len(sm)]).sum(1);la=(rel*rg[:len(sm)]).sum(1);sp=np.linalg.norm(np.diff(sm,axis=0),axis=1)
for i in range(0,len(sm),8):print(f'{S[i]:.1f}:d{dd[i]:.1f} l{la[i]:+.1f}',end='  ')
print('\nstep max',sp.max().round(2),'at',S[sp.argmax()],'total',sp.sum().round(0))
# fine check and ground profile, on the same curve the site draws (Catmull-Rom through the points)
def cr(p,t):
    i=np.clip(np.floor(t).astype(int),0,len(p)-2);u=(t-i)[:,None];g=lambda j:p[np.clip(j,0,len(p)-1)];a,b,c_,d=g(i-1),g(i),g(i+1),g(i+2)
    return .5*((2*b)+(c_-a)*u+(2*a-5*b+4*c_-d)*u*u+(3*b-a-3*c_+d)*u**3)
q=np.round(sm,2);t=np.arange(0,len(q)-1+1e-6,.05);f=cr(q,t);b3=edge
Y=[];hard=[]
for x,tt in zip(f,t):
    i=min(int(round(tt)),len(q)-1);y,_=look(i,x);col=int((x[0]-ctr[i,0]+Z/2)/Z*N);row=int((ctr[i,1]+Z/2-x[1])/Z*N);w=H[i][max(row-1,0):row+2,max(col-1,0):col+2];Y.append(np.median(w))
    if b3[i][min(row,255),min(col,255)]:hard.append((round(tt/10,2),round(float(w.max()-w.min()),2)))
Y=np.array(Y);print('touching',hard)
from scipy.ndimage import median_filter
Y=median_filter(Y,3)
def rdp(a,b):
    if b<=a+1:return []
    l=Y[a]+(Y[b]-Y[a])*(np.arange(a,b+1)-a)/(b-a);d=abs(Y[a:b+1]-l);k=int(d.argmax())
    return [] if d[k]<.022 else rdp(a,a+k)+[a+k]+rdp(a+k,b)
import sys;sys.setrecursionlimit(9999)
ks=[0]+rdp(0,len(Y)-1)+[len(Y)-1];print('profile points',len(ks),'y range',Y.min(),Y.max());print([(round(k*.005,2),round(float(Y[k]),2)) for k in ks][:60])
json.dump(dict(step=.1,way=[int(round(v*100)) for v in q.ravel()],ground=[[round(k*.005,3),round(float(Y[k]),2)] for k in ks]),open('way.json','w'),separators=(',',':'));import os;print(os.path.getsize('way.json'))
