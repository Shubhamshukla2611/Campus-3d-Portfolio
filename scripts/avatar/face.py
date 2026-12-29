from scipy.interpolate import PchipInterpolator as PI
for r,k in(('caucasian',.62),('asian',.12),('african',.26)): b.target(f'macrodetails/{r}-male-young',k)
b.target('macrodetails/universal-male-young-averagemuscle-averageweight')
def shape():  # gentle warp of the face towards the proportions measured on the photo (mm from the point between the eyes)
    e=(b.joint('eye.L')+b.joint('eye.R'))/2;q=(b.v-e)*102;x,y,z=q.T
    hy=[-400,-260,-150,-119,-100,-81,-68,-57,-52,-41,-20,0,30,60,100,140];to=[-400,-260,-141,-109,-92,-73,-61.5,-51.5,-46,-36.5,-18.5,0,29,57,97,137]
    Y=PI(hy,to)(y);sx=PI([-200,-150,-119,-105,-92,-80,-60,-40,-20,0,40,120],[1,1,.85,.85,.865,.90,.94,.945,.95,.96,.98,1])(y)
    near=ss(-120,-45,z)*ss(-175,-135,y)
    b.v[:,1]+=(Y-y)*np.maximum(near,ss(-60,-20,y))/102;b.v[:,0]+=x*(sx-1)*np.where(abs(y)<12,ss(38,52,abs(x)),1)*near/102
LMK=dict(nose=-.0395,lip=-.0540,mouth=-.0600,low=-.0700,chin=-.104)
b.both('cheek/cheek-volume-decr',.25);b.target('chin/chin-prominent-incr',.2);b.target('mouth/mouth-scale-horiz-decr',.3);b.target('mouth/mouth-lowerlip-height-incr',.3);b.target('mouth/mouth-angles-up',.25);b.target('nose/nose-point-width-incr',.25);b.target('neck/neck-scale-horiz-decr',.35);b.target('eyebrows/eyebrows-trans-down',.2)
b.both('eyes/eye-height2-incr',.35);b.target('nose/nose-width3-decr',.2)
shape()
TONE=(212,150,121);HOOD=1.43
def HAIRMASK(X,Y,Z):  # 1 where hair grows: above the forehead, down past the temples, round the ears, to the nape
    a=abs(X);line=np.interp(Z,[-.17,-.115,-.085,-.062,-.045,-.02,.0],[-.072,-.052,-.006,-.002,.018,.042,.0545]);return ss(-.004,.004,Y-line)
