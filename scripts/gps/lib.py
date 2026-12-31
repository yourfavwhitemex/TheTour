import json,math,re
from PIL import Image,ImageDraw
YD=1.0936133; TC='/home/claude/golffellas-worldtour/trip-courses/'
class Co:
    def __init__(s,c):
        D=json.load(open(TC+c+'.json')); s.c=c; s.D=D; b=s.b=D['bbox']; s.la=(b[0]+b[2])/2; s.lo=(b[1]+b[3])/2; s.kx=111320*math.cos(math.radians(s.la))*YD; s.ky=110950*YD
        s.im=Image.open(TC+c+'.jpg').convert('RGB'); s.E=D['elements']
        s.W=(b[3]-b[1])*s.kx; s.H=(b[3]-b[1])*s.im.height/s.im.width*s.ky  # the server keeps pixels square in degrees, so the photo is taller than asked
    def xy(s,a): return ((a['lon']-s.lo)*s.kx,(a['lat']-s.la)*s.ky)
    def px(s,p): return ((p[0]+s.W/2)/s.W*s.im.width,(s.H/2-p[1])/s.H*s.im.height)
    def un(s,q): return (q[0]/s.im.width*s.W-s.W/2, s.H/2-q[1]/s.im.height*s.H)
    def golf(s,k): return [(e.get('tags',{}),[s.xy(q) for q in e['geometry']]) for e in s.E if e.get('tags',{}).get('golf')==k and 'geometry' in e]
    def holes(s): return sorted([(int(t['ref']),l) for t,l in s.golf('hole')])
    def pins(s): return [s.xy(e) for e in s.E if e.get('tags',{}).get('golf')=='pin']
