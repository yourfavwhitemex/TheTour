# Sounds fire on real taps, effects draw, and both switches work. Needs vite preview on 4173.
from playwright.sync_api import sync_playwright, expect
def ok(s): print('  ok ',s,flush=True)
SPY="""window.__s=[];const o=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(){window.__s.push([+this.buffer.duration.toFixed(2),+this.playbackRate.value.toFixed(2)]);return o.apply(this,arguments)}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--autoplay-policy=user-gesture-required']); c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block'); c.add_init_script(SPY); c.add_init_script("try{localStorage.setItem('gf-who','1')}catch(e){}"); g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:300])); g.on('response',lambda r:errs.append(r.url) if r.status>=400 and '4173' in r.url else None)
    n=lambda:g.evaluate('__s.length'); bt=lambda x:g.get_by_role('button',name=x,exact=True); shot=lambda x:g.screenshot(path=f'/tmp/{x}.png'); vis=lambda:g.evaluate("()=>{const c=document.querySelector('canvas[data-fx]');return !!c&&c.style.display!=='none'}")
    def go(r): g.locator('nav').get_by_role('button',name=r,exact=True).click(); 
    g.goto('http://127.0.0.1:4173/'); g.wait_for_selector('nav'); go('Money'); g.wait_for_timeout(70); assert vis(); shot('f-wipe'); g.wait_for_timeout(700); assert not vis(); ok('page dissolve, then gone')
    a=n(); go('Scorecard'); g.wait_for_timeout(400); assert n()==a+1,(a,n()); ok('one sound per tap')
    g.get_by_role('tab',name='Friday').click(); g.wait_for_timeout(300); P=g.locator('button[aria-label$=", one more"]').first; P.click(); g.wait_for_timeout(300)
    par=int(g.locator('main .mark').first.inner_text()); M=g.locator('button[aria-label$=", one less"]').first; a=n(); M.click(); g.wait_for_timeout(420); shot('f-birdie'); g.wait_for_timeout(300); assert n()>=a+1 and vis(); ok(f'birdie: {par} to {par-1}, golfer and sparkles'); print('   sounds',g.evaluate('__s.slice(-2)'))
    g.wait_for_timeout(2500); M.click(); g.wait_for_timeout(900); shot('f-eagle'); g.wait_for_timeout(3000)
    [P.click() or g.wait_for_timeout(120) for _ in range(6)]; g.wait_for_timeout(700); shot('f-blow'); g.wait_for_timeout(3500); assert not vis()
    g.get_by_role('button',name='Water, none. Tap to add one').click(); g.wait_for_timeout(500); shot('f-water'); g.wait_for_timeout(2500)
    go('More'); g.get_by_role('button',name='This phone Sounds').click(); g.get_by_role('switch',name='Sounds').click(); g.get_by_role('switch',name='Effects').click(); g.wait_for_timeout(300); a=n(); go('Home'); g.wait_for_timeout(60); assert not vis(); g.wait_for_timeout(400); assert n()==a; ok('both can be switched off')
    print('errors:',errs)
