# First visit, repeat visit, no signal, and picking up a new version. Serves dist on localhost, where the offline copy is allowed to install.
import http.server,threading,shutil,tempfile,re,time,os
from playwright.sync_api import sync_playwright, expect
D=tempfile.mkdtemp(); shutil.copytree('dist',D,dirs_exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=D,**k)
    def end_headers(s): s.send_header('Cache-Control','max-age=600'); super().end_headers()   # what GitHub Pages sends
    def log_message(s,*a): pass
S=http.server.ThreadingHTTPServer(('localhost',4197),H); threading.Thread(target=S.serve_forever,daemon=True).start()
def ok(s): print('  ok ',s,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=b.new_context(viewport={'width':390,'height':844}); c.add_init_script("try{localStorage.setItem('gf-who','1')}catch(e){}"); g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:200])); U='http://localhost:4197/'
    g.goto(U); g.wait_for_selector('nav'); assert g.locator('.reveal').count()==0; g.wait_for_function("navigator.serviceWorker.controller",timeout=30000); ok('first visit, then the offline copy installs')
    g.goto(U); g.wait_for_selector('nav'); g.locator('.reveal').wait_for(timeout=4000); g.wait_for_timeout(700); g.screenshot(path='/tmp/o-reveal.png'); ok('second visit plays the logo')
    c.set_offline(True); t=time.time(); g.goto(U+'?join=x'); g.wait_for_selector('nav,h1'); g.goto(U); g.wait_for_selector('nav'); ok(f'opens with no signal'); c.set_offline(False)
    i=open(D+'/index.html').read(); open(D+'/index.html','w').write(i.replace('<title>GOLFFELLAS','<title>NEW GOLFFELLAS')); s=open(D+'/sw.js').read(); open(D+'/sw.js','w').write(re.sub(r"gf-(?!')[0-9a-f]+","gf-ffffffffff",s,count=1))
    # the new version has new file names and the old files are gone
    for a in os.listdir(D+'/assets'):
        if a.startswith('index-'):
            n=a.replace('index-','index-Z'); os.rename(D+'/assets/'+a,D+'/assets/'+n)
            for f in ('/index.html','/sw.js'): t=open(D+f).read(); open(D+f,'w').write(t.replace(a,n))
    g.goto(U); g.wait_for_selector('nav'); g.wait_for_timeout(200)
    expect(g).to_have_title('NEW GOLFFELLAS',timeout=30000); g.wait_for_timeout(1500); assert g.get_by_text('stopped working').count()==0; g.locator('nav').wait_for(); assert 'index-Z' in g.content(); assert g.evaluate("getComputedStyle(document.querySelector('nav button')).height")=='68px'; ok('a new version swaps in by itself, all of it'); print('errors:',errs)
