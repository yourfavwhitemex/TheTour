import json,math,re
YD=1.0936133
CARD={'grass-clippings':('135 168 108 118 138 135 158 125 172 128 166 160 146 200 138 157 175 185','3 '*18,'6 10 2 14 16 12 4 18 8 5 3 9 17 11 7 15 13 1'),
'desert-canyon':('365 184 376 485 371 356 349 155 381 319 398 490 174 501 411 149 374 378','4 3 4 5 4 4 4 3 4 4 4 5 3 5 4 3 4 4','8 6 4 18 14 12 16 10 2 15 5 13 9 3 1 17 11 7'),
'sunridge-canyon':('295 394 510 363 436 179 341 168 516 301 392 156 517 160 439 515 180 385','4 4 5 4 4 3 4 3 5 4 4 3 5 3 4 5 3 4','17 5 11 3 1 7 13 15 9 16 8 18 6 14 2 12 10 4'),
'southern-dunes':('382 310 467 145 370 200 530 429 415 366 160 408 507 283 430 515 170 406','4 4 5 3 4 3 5 4 4 4 3 4 5 4 4 5 3 4','9 15 1 17 7 13 3 5 11 14 18 8 2 12 6 4 16 10')}
for c,(y,p,s) in CARD.items():
    D=json.load(open(f'golffellas-worldtour/trip-courses/{c}.json')); la0=(D['bbox'][0]+D['bbox'][2])/2; lo0=(D['bbox'][1]+D['bbox'][3])/2
    kx=111320*math.cos(math.radians(la0))*YD; ky=110950*YD; XY=lambda a:((a['lon']-lo0)*kx,(a['lat']-la0)*ky)
    E=D['elements']; T=lambda e:e.get('tags',{})
    G=[[XY(q) for q in e['geometry']] for e in E if T(e).get('golf')=='green' and 'geometry' in e]; P=[(T(e),XY(e)) for e in E if T(e).get('golf')=='pin']
    cen=lambda r:(sum(q[0] for q in r)/len(r),sum(q[1] for q in r)/len(r)); H=lambda a,b:math.hypot(a[0]-b[0],a[1]-b[1])
    tees=[(T(e),[XY(q) for q in e['geometry']]) for e in E if T(e).get('golf')=='tee' and 'geometry' in e]
    print('\n==',c,'fetched',D['fetched'], 'elements',len(E),'teeTags',sorted({k for t,_ in tees for k in t}), 'bunkers',sum(T(e).get('golf')=='bunker' for e in E))
    y=y.split();p=p.split();s=s.split(); seen=set()
    for e in sorted([e for e in E if T(e).get('golf')=='hole'],key=lambda e:(int(re.sub(r'\D','',T(e).get('ref','99')) or 99))):
        t=T(e); l=[XY(q) for q in e['geometry']]; L=sum(H(a,b) for a,b in zip(l,l[1:])); n=int(re.sub(r'\D','',t.get('ref','0')) or 0); seen.add(n)
        g=min([(H(cen(r),l[-1]),i) for i,r in enumerate(G)] or [(999,-1)]); pin=min([(H(q,l[-1]),tt.get('ref','')) for tt,q in P] or [(999,'')])
        near=sorted(round(H(cen(r),l[-1])) for tt,r in tees if H(cen(r),l[0])<90)
        ok=0<n<=18
        print(f"{n:>3} osmPar {t.get('par','?')} card {p[n-1] if ok else '-'} | si {t.get('handicap','-')} card {s[n-1] if ok else '-'} | line {L:.0f} card {y[n-1] if ok else '-'} | green {g[0]:.0f}yd pin {pin[0]:.0f} {pin[1]} pts {len(l)} | tees→green {near} | {t.get('name','')} {t.get('dist','')} {t.get('distance','')}")
    print('missing holes',[k for k in range(1,19) if k not in seen],'greens',len(G),'sizes',[round(max(q[0] for q in r)-min(q[0] for q in r)) for r in G])
