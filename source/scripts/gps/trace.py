import sys; sys.path.insert(0,'geo'); from lib import *
from PIL import ImageOps,ImageEnhance
G={1:(165,158,70,55,-30),2:(192,164,93,67,8),3:(152,178,92,62,35),4:(173,170,82,64,5),5:(154,160,77,80,0),6:(165,178,100,55,-75),7:(146,171,76,66,-40),8:(157,177,78,58,-5),9:(195,157,108,58,-40),10:(163,148,105,78,45),11:(168,162,92,57,-8),12:(155,170,102,78,-20),13:(130,160,90,70,10),14:(160,150,82,75,0),15:(165,165,82,62,10),16:(175,165,75,60,30),17:(158,157,82,58,0),18:(172,165,78,52,-40)}
try: exec(open('geo/dcfix.py').read())
except FileNotFoundError: pass
def poly(g,n=28):
    if isinstance(g,list): return g
    cx,cy,a,b,r=g; r=math.radians(r); return [(cx+a*math.cos(t)*math.cos(r)-b*math.sin(t)*math.sin(r),cy+a*math.cos(t)*math.sin(r)+b*math.sin(t)*math.cos(r)) for t in [i/n*math.tau for i in range(n)]]
def yards(C,n,l): p=l[-1]; k=325/60; return [(p[0]-30+x/k,p[1]+30-y/k) for x,y in poly(G[n])]
if __name__=='__main__':
    C=Co('desert-canyon'); lo,hi=int(sys.argv[1]),int(sys.argv[2]); S=Image.new('RGB',(5*400,2*800)); d=ImageDraw.Draw(S)
    for i,(n,l) in enumerate([h for h in C.holes() if lo<=h[0]<=hi]):
        p=l[-1]; r=30; a=C.px((p[0]-r,p[1]+r)); b=C.px((p[0]+r,p[1]-r)); im=C.im.crop(tuple(map(int,(*a,*b)))).resize((395,395),Image.BICUBIC); im=ImageOps.autocontrast(im,cutoff=3); im=ImageEnhance.Contrast(im).enhance(1.35)
        x,y=(i%5)*400,(i//5)*800; S.paste(im,(x,y)); S.paste(im,(x,y+398)); q=[(x+u*395/325,y+398+v*395/325) for u,v in poly(G[n])]; d.line(q+[q[0]],fill='yellow',width=2); d.text((x+5,y+5),str(n),fill='white')
    S.save('look/tr.png')
