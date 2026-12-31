"""Builds the four trip courses for GOLFFELLAS GPS. Shapes: OpenStreetMap (ODbL). Turf, trees and missing shapes: read off USGS NAIP aerials. Heights: USGS 3DEP."""
import sys,os,base64; sys.path.insert(0,'/home/claude/geo'); from lib import *; import numpy as np; from scipy import ndimage as nd
import trace
OUT='/home/claude/gf/public/gps/'; os.makedirs(OUT,exist_ok=True)
NAME={'grass-clippings':'Grass Clippings Rolling Hills','desert-canyon':'Desert Canyon','sunridge-canyon':'SunRidge Canyon','southern-dunes':'Ak-Chin Southern Dunes'}
def exact(la): # WGS84 yards per degree
    p=math.radians(la); a=6378137.0; e=0.00669437999014; w=math.sqrt(1-e*math.sin(p)**2); return math.radians(1)*a*math.cos(p)/w*YD, math.radians(1)*a*(1-e)/w**3*YD
def inside(r,p):
    c=False
    for i in range(len(r)):
        a,b=r[i],r[i-1]
        if (a[1]>p[1])!=(b[1]>p[1]) and p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]: c=not c
    return c
def segd(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1]; t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy or 1))); return math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)
def lined(p,l): return min(segd(p,a,b) for a,b in zip(l,l[1:]))
def hull(P):
    P=sorted(set(P)); 
    def half(Q):
        o=[]
        for p in Q:
            while len(o)>1 and (o[-1][0]-o[-2][0])*(p[1]-o[-2][1])-(o[-1][1]-o[-2][1])*(p[0]-o[-2][0])<=0: o.pop()
            o.append(p)
        return o[:-1]
    return half(P)+half(P[::-1])
def simp(l,e):
    if len(l)<3: return l
    k=max(range(1,len(l)-1),key=lambda i:segd(l[i],l[0],l[-1])); return simp(l[:k+1],e)[:-1]+simp(l[k:],e) if segd(l[k],l[0],l[-1])>e else [l[0],l[-1]]
R=lambda l:[[round(p[0],1),round(p[1],1)] for p in l]
def run(c,dbg=False):
    C=Co(c); C.kx,C.ky=exact(C.la); b=C.b; C.W=(b[3]-b[1])*C.kx; C.H=(b[3]-b[1])*C.im.height/C.im.width*C.ky
    cw,ch=int(C.W),int(C.H); A=np.asarray(C.im.resize((cw,ch),Image.BOX)).astype(float); A2=np.asarray(C.im.resize((cw*2,ch*2),Image.BOX)).astype(float)
    r,g,bl=A[...,0],A[...,1],A[...,2]; lum=A.mean(2); exg=(2*g-r-bl)/(lum+1)
    toA=lambda p:(p[0]+C.W/2,C.H/2-p[1])
    holes=C.holes(); lines=[l for _,l in holes]; greens=[(l[:-1] if l[0]==l[-1] else l,'osm') for _,l in C.golf('green')]
    if c=='desert-canyon': greens=[(trace.yards(C,n,l),'aerial') for n,l in holes]
    gc=[(sum(p[0] for p in q)/len(q),sum(p[1] for p in q)/len(q)) for q,_ in greens]
    near=np.full((ch,cw),1e9,np.float32); yy,xx=np.mgrid[0:ch,0:cw]; X=xx-C.W/2; Y=C.H/2-yy
    def dist(l,m):
        for a,q in zip(l,l[1:]):
            dx,dy=q[0]-a[0],q[1]-a[1]; t=np.clip(((X-a[0])*dx+(Y-a[1])*dy)/(dx*dx+dy*dy or 1),0,1); np.minimum(near,np.hypot(X-a[0]-dx*t,Y-a[1]-dy*t),out=near)
    for l in lines: dist(l,0)
    for q in gc: np.minimum(near,np.hypot(X-q[0],Y-q[1])+20,out=near)
    if c=='grass-clippings':
        bnd=[q for q in C.E if q['id']==136688460 and 'geometry' in q]; B=[C.xy(p) for p in bnd[0]['geometry']]; m=Image.new('L',(cw,ch)); ImageDraw.Draw(m).polygon([toA(p) for p in B],fill=1); near=np.where(np.asarray(m)>0,np.minimum(near,60),near)
    # grass: smooth green
    s=nd.gaussian_filter(exg,1.6); dark=lum<78; tx=nd.generic_filter if 0 else None; var=nd.gaussian_filter((lum-nd.gaussian_filter(lum,2))**2,2)
    TH={'grass-clippings':.16,'desert-canyon':.19,'sunridge-canyon':.17,'southern-dunes':.17}[c]
    turf=(s>TH)&(var<130)&(near<75); turf=nd.binary_opening(turf,iterations=2); turf=nd.binary_closing(turf,iterations=4); lab,n=nd.label(turf); sz=nd.sum(turf,lab,range(1,n+1)); turf=np.isin(lab,[i+1 for i,v in enumerate(sz) if v>260]); turf=nd.binary_fill_holes(turf)&(near<80)
    sand=[(l[:-1] if l[0]==l[-1] else l,'osm') for _,l in C.golf('bunker')]
    if c=='desert-canyon': # greenside bunkers traced by eye on the same crops as the greens
        BK={2:[(273,235,27,22,0)],4:[(55,134,32,22,5)],5:[(114,48,36,30,0)],6:[(70,218,27,30,0),(242,205,25,24,0)],7:[(105,99,25,28,0)],8:[(208,106,32,24,5),(173,258,20,20,0)],10:[(86,180,36,23,55)],11:[(66,134,21,27,0)],13:[(245,133,48,20,45)],14:[(176,245,28,22,0)],16:[(260,140,22,20,0),(187,236,29,16,30)],17:[(90,98,47,25,-18)],18:[(88,130,36,28,-40)]}
        for n,l in holes:
            for g_ in BK.get(n,[]): p=l[-1]; sand.append(([(p[0]-30+x/(325/60),p[1]+30-y/(325/60)) for x,y in trace.poly(g_,16)],'aerial'))
    if c in('desert-canyon','grass-clippings'): # bunkers: gray-white blobs inside grass
        R2,G2,B2=A2[...,0],A2[...,1],A2[...,2]; L2=A2.mean(2); E2=nd.gaussian_filter((2*G2-R2-B2)/(L2+1),.7); ng=np.kron(near,np.ones((2,2))); T2=np.kron(nd.binary_dilation(nd.binary_closing(np.pad(turf,12),iterations=9)[12:-12,12:-12],iterations=1),np.ones((2,2),bool)); gray=(E2<.2)&(E2<nd.median_filter(E2[::4,::4],15).repeat(4,0).repeat(4,1)[:ch*2,:cw*2]-.07)&(L2>100)&(L2>nd.median_filter(L2[::4,::4],15).repeat(4,0).repeat(4,1)[:ch*2,:cw*2]+6)&T2&(ng<46); gray=nd.binary_opening(gray); lab,n=nd.label(gray)
        for i,sl in enumerate(nd.find_objects(lab)):
            m=lab[sl]==i+1; a=m.sum()/4; h,w=m.shape
            if not 18<a<520 or a/(h*w/4)<.55 or max(h,w)>3.2*min(h,w): continue
            rim=nd.binary_dilation(np.pad(m,3),iterations=3)&~np.pad(m,3); y0,x0=sl[0].start-3,sl[1].start-3
            if y0<0 or x0<0 or y0+rim.shape[0]>ch*2 or x0+rim.shape[1]>cw*2: continue
            sub=np.kron(turf[y0//2:(y0+rim.shape[0])//2+2,x0//2:(x0+rim.shape[1])//2+2],np.ones((2,2),bool))[:rim.shape[0],:rim.shape[1]]
            if sub.shape==rim.shape and (sub&rim).sum()/rim.sum()<.62: continue
            ys,xs=np.nonzero(m); pts=hull([(int(u),int(v)) for u,v in zip(xs+sl[1].start,ys+sl[0].start)]); P=[((u+.5)/2-C.W/2,C.H/2-(v+.5)/2) for u,v in pts]; cc=(sum(p[0] for p in P)/len(P),sum(p[1] for p in P)/len(P))
            if c=='desert-canyon' or not any(math.hypot(cc[0]-q[0],cc[1]-q[1])<34 for q in gc) or any(inside(q,cc) for q,_ in greens) or any(math.hypot(cc[0]-sum(p[0] for p in q)/len(q),cc[1]-sum(p[1] for p in q)/len(q))<8 for q,_ in sand): continue
            sand.append((simp(P+[P[0]],.5)[:-1],'aerial'))
    tag=lambda e:e.get('tags',{}); ring=lambda e:[C.xy(p) for p in e['geometry'] if p] if 'geometry' in e else None
    closed=lambda e:'geometry' in e and len(e['geometry'])>3 and e['geometry'][0]==e['geometry'][-1]
    nr=lambda l,d:any(0<=int(toA(p)[1])<ch and 0<=int(toA(p)[0])<cw and near[int(toA(p)[1]),int(toA(p)[0])]<d for p in l)
    water=[]
    for e in C.E:
        t=tag(e)
        if t.get('natural')=='water' or 'water_hazard' in t.get('golf',''):
            if closed(e): water.append((ring(e)[:-1],'osm'))
            elif e['type']=='relation':
                parts=[[C.xy(p) for p in m['geometry']] for m in e['members'] if m.get('role')=='outer' and m.get('geometry')]
                for q in parts:
                    if len(q)>3 and math.hypot(q[0][0]-q[-1][0],q[0][1]-q[-1][1])<2: water.append((q[:-1],'osm'))
    water=[(l,s) for l,s in water if nr(l,170)]
    fair=[(l[:-1],'osm') for _,l in C.golf('fairway')]; tees=[(l[:-1] if l[0]==l[-1] else l,t.get('tee','')) for t,l in C.golf('tee')]
    ROAD={'primary':11,'secondary':9,'tertiary':7,'residential':5.5,'unclassified':5,'service':3.4,'primary_link':5,'secondary_link':5,'tertiary_link':5}
    road=[[ROAD[tag(e)['highway']],R(simp(ring(e),.8))] for e in C.E if tag(e).get('highway') in ROAD and 'geometry' in e and not tag(e).get('golf') and nr(ring(e),230)]
    path=[R(simp(ring(e),.5)) for e in C.E if 'geometry' in e and (tag(e).get('golf') in('cartpath','path') or tag(e).get('golf_cart') or (tag(e).get('highway') in('path','track','footway') and nr(ring(e),40))) and tag(e).get('highway') not in ROAD]
    bld=[R(simp(ring(e),.8)[:-1]) for e in C.E if tag(e).get('building') and closed(e) and nr(ring(e),200)]
    # trees: dark green clumps
    core=nd.binary_erosion(turf,iterations=2); tr=(lum<np.where(core,62,82))&(exg>.03)&(near<120); tr=nd.binary_opening(tr); wm=Image.new('L',(cw,ch)); [ImageDraw.Draw(wm).polygon([toA(p) for p in l],fill=1) for l,_ in water]; tr&=~nd.binary_dilation(np.asarray(wm)>0,iterations=5); D=nd.distance_transform_edt(tr); pk=(D==nd.maximum_filter(D,7))&(D>1.6); ys,xs=np.nonzero(pk); T=sorted([(float(D[y,x]),x-C.W/2,C.H/2-y) for y,x in zip(ys,xs)],reverse=True); trees=[]
    G8={}
    for d,x,y in T:
        k=(int(x//8),int(y//8))
        if any(math.hypot(x-q[0],y-q[1])<5 for i in(-1,0,1) for j in(-1,0,1) for q in G8.get((k[0]+i,k[1]+j),[])) or any(lined((x,y),l)<5 for l in lines) or any(math.hypot(x-q[0],y-q[1])<13 for q in gc): continue
        G8.setdefault(k,[]).append((x,y)); trees.append([round(x,1),round(y,1),round(min(7,d*1.5+1),1)])
    trees=trees[:1800]
    # crop box: everything near golf
    xs=[p[0] for l in lines+[q for q,_ in greens] for p in l]; ys=[p[1] for l in lines+[q for q,_ in greens] for p in l]; pad=110; x0,x1,y0,y1=[int(v) for v in(max(-C.W/2,min(xs)-pad),min(C.W/2,max(xs)+pad),max(-C.H/2,min(ys)-pad),min(C.H/2,max(ys)+pad))]
    tm=turf[int(C.H/2-y1):int(C.H/2-y0),int(x0+C.W/2):int(x1+C.W/2)]; f=tm.ravel().astype(np.uint8); ch_=np.flatnonzero(np.diff(f))+1; runs=np.diff(np.concatenate(([0],ch_,[f.size]))); 
    if f[0]: runs=np.concatenate(([0],runs))
    by=bytearray()
    for v in runs.tolist():
        while v>=128: by.append(v&127|128); v>>=7
        by.append(v)
    el=np.asarray(Image.open(TC+c+'.tif')).astype(float); EH=(b[3]-b[1])*el.shape[0]/el.shape[1]*C.ky; nx,ny=int((x1-x0)/15)+1,int((y1-y0)/15)+1; gx=np.linspace(x0,x1,nx); gy=np.linspace(y0,y1,ny); U=(gx+C.W/2)/C.W*el.shape[1]-.5; V=(EH/2-gy)/EH*el.shape[0]-.5; Z=nd.map_coordinates(el,np.meshgrid(V,U,indexing='ij'),order=1,mode='nearest')*YD
    H=[]
    for n,l in holes:
        i=min(range(len(gc)),key=lambda i:math.hypot(gc[i][0]-l[-1][0],gc[i][1]-l[-1][1])); H.append({'n':n,'line':R(l),'green':i})
    M={'v':1,'id':c,'name':NAME[c],'lat':round(C.la,7),'lon':round(C.lo,7),'box':[x0,y0,x1,y1],'holes':H,'green':[{'r':R(simp(q+[q[0]],.25)[:-1]),'src':s} for q,s in greens],'tee':[{'r':R(q),'t':t} for q,t in tees],'fair':[R(simp(q+[q[0]],.4)[:-1]) for q,_ in fair],'sand':[{'r':R(simp(q+[q[0]],.3)[:-1]),'src':s} for q,s in sand],'water':[{'r':R(simp(q+[q[0]],.5)[:-1]),'src':s} for q,s in water],'path':path,'road':road,'bld':bld,'trees':trees,'turf':{'w':tm.shape[1],'h':tm.shape[0],'d':base64.b64encode(bytes(by)).decode()},'elev':{'nx':nx,'ny':ny,'z':[round(v,1) for v in Z.ravel().tolist()]},'fetched':C.D['fetched'][:10]}
    json.dump(M,open(OUT+c+'.json','w'),separators=(',',':'))
    p0,p1=C.px((x0,y1)),C.px((x1,y0)); im=C.im.crop(tuple(int(round(v)) for v in(*p0,*p1))); k=min(1,2900/max(im.size)); im.resize((int(im.width*k),int(im.height*k)),Image.LANCZOS).save(OUT+c+'.webp',quality=66,method=6)
    print(c,'box',x1-x0,y1-y0,'sand',len(sand),sum(s=='aerial' for _,s in sand),'water',len(water),'trees',len(trees),'road',len(road),'bld',len(bld),'path',len(path),'kb',os.path.getsize(OUT+c+'.json')//1024,os.path.getsize(OUT+c+'.webp')//1024,'elev',round(Z.min()),round(Z.max()))
    # check sheet
    im=C.im.crop(tuple(int(round(v)) for v in(*p0,*p1))); K=1500/im.width; im=im.resize((1500,int(im.height*K))); m=Image.fromarray((tm*90).astype(np.uint8)).resize(im.size); im.paste((255,0,255),(0,0),m); d=ImageDraw.Draw(im); q=lambda p:((p[0]-x0)/(x1-x0)*im.width,(y1-p[1])/(y1-y0)*im.height)
    for l,_ in greens: d.polygon([q(p) for p in l],outline='yellow')
    for l,s in sand: d.polygon([q(p) for p in l],outline='cyan' if s=='osm' else 'white')
    for l,_ in water: d.polygon([q(p) for p in l],outline='blue')
    for x,y,r in trees: a=q((x,y)); d.ellipse((a[0]-2,a[1]-2,a[0]+2,a[1]+2),fill='black')
    for n,l in holes: d.line([q(p) for p in l],fill='red',width=2); d.text(q(l[0]),str(n),fill='white')
    for i,p in enumerate(gc): d.text(q(p),f'g{i}',fill='yellow')
    im.save(f'/home/claude/look/chk-{c}.jpg',quality=88)
if __name__=='__main__':
    for c in sys.argv[1:] or NAME: run(c)
