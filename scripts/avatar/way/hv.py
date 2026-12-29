import numpy as np,json,sys
from PIL import Image,ImageDraw
c=np.array(json.load(open('cams.json')));h=np.fromfile('heights.bin','u1').reshape(len(c),256,256,2).astype(float);H=(h[...,0]*256+h[...,1])/400-20
w=np.load('way.npy');cam=c[:,[1,3]];v=c[:,[4,6]]-cam;v/=np.linalg.norm(v,axis=1)[:,None];ctr=cam+v*5
ids=[int(float(s)*10+.5) for s in sys.argv[1].split(',')];W=Image.new('RGB',(400*len(ids),420))
for k,i in enumerate(ids):
    q=np.clip((H[i]-c[i,2]+1.9+.3)/2.2,0,1)*255;im=Image.fromarray(q.astype('u1')).convert('RGB').resize((400,400));d=ImageDraw.Draw(im)
    P=lambda p:((p[0]-ctr[i,0]+11)/22*400,(ctr[i,1]+11-p[1])/22*400)
    for j in range(max(0,i-30),min(len(w),i+30)):
        x,y=P(w[j]);r=4 if j==i else 1.5;d.ellipse((x-r,y-r,x+r,y+r),fill='red' if j==i else 'orange')
    x,y=P(cam[i]);d.ellipse((x-4,y-4,x+4,y+4),fill='cyan');W.paste(im,(400*k,20));ImageDraw.Draw(W).text((400*k+5,4),f's {i/10} way {w[i].round(1)} cam {cam[i].round(1)}',fill='white')
W.save('hv.png')
