# First open asks who you are; Home, More and the caddie follow. Needs vite preview on 4173.
from playwright.sync_api import sync_playwright, expect
def ok(s): print('  ok ',s,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block'); g=c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:300])); bt=lambda n:g.get_by_role('button',name=n,exact=True)
    g.goto('http://127.0.0.1:4173/'); d=g.get_by_role('dialog'); expect(d.get_by_role('heading',name='Who are you?')).to_be_visible(); g.wait_for_timeout(400); g.screenshot(path='/tmp/w-ask.png'); d.get_by_role('button',name='Pablo',exact=True).click(); expect(bt('You are Pablo. Change')).to_be_visible(); g.wait_for_timeout(500); g.screenshot(path='/tmp/w-home.png'); ok('asks once, picks Pablo')
    g.reload(); g.wait_for_selector('nav'); g.wait_for_timeout(500); assert d.count()==0; expect(bt('You are Pablo. Change')).to_be_visible(); ok('remembers, and does not ask again')
    g.evaluate("location.hash='scorecard'"); expect(g.get_by_role('tab',name='5:50 PM (you)')).to_be_visible(); g.get_by_role('button',name='Pablo, one more').click(); expect(g.locator('main .mark').first).to_be_visible(); ok('scorecard opens on his group and he can score')
    g.evaluate("location.hash='more'"); g.get_by_role('button',name='You’re Pablo').click(); d.get_by_role('button',name='Zach',exact=True).click(); expect(g.get_by_text('You’re Zach').first).to_be_visible(); g.wait_for_timeout(300); g.screenshot(path='/tmp/w-more.png'); ok('switch from More'); print('errors:',errs)
