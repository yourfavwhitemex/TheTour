"""One phone, whole admin flow, on the sample trip. Needs `npx vite preview --port 4173 --host 127.0.0.1`."""
import sys
from playwright.sync_api import sync_playwright, expect
B='http://127.0.0.1:4173/'; O='/tmp/'
def ok(m): print('  ok ',m)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True); c.add_init_script("try{localStorage.setItem('gf-who','1')}catch(e){}"); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.set_default_timeout(8000)
    go=lambda h:(g.evaluate(f"location.hash='{h}'"),g.wait_for_timeout(350)); bt=lambda n,**k:g.get_by_role('button',name=n,**k); dg=lambda:g.get_by_role('dialog').last; shot=lambda n,**k:g.screenshot(path=O+n+'.png',**k)
    g.goto(B); g.wait_for_selector('nav')
    # the real trip first: money board, games, foursomes, characters
    go('money'); g.get_by_role('tab',name='Pots').click(); assert g.locator('table').inner_text().count('$600')==4 and '$2,400' in g.locator('table').inner_text(); ok('money board: $600 a round, $2,400 in all')
    go('more-games'); bt('Handicap Tournament').click(); dg().get_by_role('button',name='Winner takes all').click(); shot('q-game'); dg().get_by_role('button',name='60 / 30 / 10').click(); dg().get_by_label('Buy-in per player').fill('25'); dg().get_by_role('button',name='Save game').click(); expect(g.get_by_text('$25 a round, 4 rounds, $1,200 in all')).to_be_visible(); ok('change a buy-in')
    g.get_by_role('switch').first.click(); bt('Handicap Tournament').click(); expect(dg().get_by_label('Buy-in per player')).to_be_disabled(); dg().get_by_role('button',name='Close').click(); ok('locked game cannot be edited'); g.get_by_role('switch').first.click()
    go('more-rounds'); bt('Arrange foursomes').first.click(); g.wait_for_timeout(300); a=dg().locator('[data-spot="0,0"]'); z=dg().locator('[data-spot="2,3"]'); na,nz=a.get_attribute('aria-label').split(',')[0],z.get_attribute('aria-label').split(',')[0]
    ba,bz=a.bounding_box(),z.bounding_box(); g.mouse.move(ba['x']+30,ba['y']+30); g.mouse.down(); g.mouse.move(ba['x']+60,ba['y']+90,steps=4); g.mouse.move(bz['x']+30,bz['y']+30,steps=6); shot('q-drag'); g.mouse.up(); g.wait_for_timeout(100)
    assert dg().locator('[data-spot="2,3"]').get_attribute('aria-label').startswith(na) and dg().locator('[data-spot="0,0"]').get_attribute('aria-label').startswith(nz); ok(f'drag {na} onto {nz} and they swap')
    dg().locator('[data-spot="0,0"]').click(); dg().locator('[data-spot="1,0"]').click(); assert dg().locator('[data-spot="1,0"]').get_attribute('aria-label').startswith(nz); dg().get_by_role('button',name='Random').click(); dg().get_by_role('button',name='Even handicaps').click(); dg().get_by_role('button',name='Save foursomes').click(); ok('tap to swap, random, even handicaps')
    go('more-players'); bt('Pick the players').click(); g.wait_for_timeout(200); shot('q-pick'); dg().get_by_role('button',name='Joel').click(); dg().get_by_role('button',name='Matt').click(); dg().get_by_role('button',name='Save: 1 in, 1 out').click(); expect(g.get_by_text('Joel',exact=True).first).to_be_visible(); assert g.get_by_text('Matt',exact=True).count()==0; ok('swap a golfer in from the game roster')
    go('more-player-1'); bt('Edit').click(); dg().get_by_role('button',name='Pablo, taken by Pablo').click(); shot('q-char'); dg().get_by_role('button',name='Save player').click(); g.wait_for_timeout(200); go('more-players'); expect(g.get_by_text('Pablo needs a new character now')).to_be_visible(); ok('no character is ever doubled up')
    go('more-trips'); bt('Try it with sample scores').click(); g.wait_for_timeout(500)
    # hardest hole banner, full card
    go('scorecard'); bt('Hole 5, 4 of 4 scored').click(); g.wait_for_timeout(400); shot('q-hard'); bt('Full card').click(); g.wait_for_timeout(300); shot('q-card',full_page=True); ok('hardest hole banner and full card')
    bt('By hole').click(); bt('Hole 12, 0 of 4 scored').click()
    names=[x.get_attribute('aria-label').split(',')[0] for x in g.get_by_role('button',name='one more').all()]
    # finish Saturday and Sunday through the scorecard
    for rnd in ('Saturday','Sunday'):
        g.get_by_role('tab',name=rnd).click(); g.wait_for_timeout(200)
        for grp in range(3):
            g.get_by_role('tablist',name='Group').get_by_role('tab').nth(grp).click(); g.wait_for_timeout(250)
            for h in range(1,19):
                g.get_by_role('button',name=f'Hole {h}, ').first.click()
                for i,x in enumerate(g.get_by_role('button',name='one more').all()):
                    if g.locator('main .pm').nth(i*2).locator('xpath=following-sibling::span').inner_text().startswith('–'):
                        x.click()
                        if (h*7+i*3+grp)%3==0: x.click()
    ok('scored 27 more holes for 12 players by tapping')
    bt('one more').first.click(); bt('one less').first.click()
    go('money'); g.get_by_role('tab',name='Pots').click(); g.locator('main button:has-text("Sunday")').first.click(); expect(dg().get_by_role('button',name='Finalize payouts')).to_be_disabled(); dg().get_by_role('button',name='Close').click(); ok('no final payout while rounds are open')
    go('more-review')
    bt('Dispute',exact=True).first.click(); dg().get_by_label('What’s wrong?').fill('Hole 7 should be a 5'); dg().get_by_role('button',name='Send to the admin').click(); expect(g.get_by_text('Disputed: Hole 7 should be a 5')).to_be_visible(); bt('Mark resolved').click(); bt('Approve',exact=True).first.click(); ok('dispute, resolve, approve')
    for r in ('Saturday','Sunday'): bt('Lock '+r).click(); dg().get_by_role('button',name='Lock round').click(); g.wait_for_timeout(200)
    ok('rounds lock'); go('money'); g.get_by_role('tab',name='Pots').click(); shot('q-pots',full_page=True)
    n=g.locator('main button:has-text(" in, ready to finalize")').count(); assert n==6,n
    for i in range(6):
        g.locator('main button:has-text("ready to finalize")').first.click()
        dg().get_by_role('button',name='Finalize payouts').click(); dg().get_by_role('button',name='Make final').click(); g.wait_for_timeout(150)
        if i==0: g.wait_for_timeout(300); shot('q-pot')
        dg().get_by_role('button',name='Close').click()
    ok('the last 6 pots finalize')
    g.get_by_role('tab',name='Settle up').click(); g.wait_for_timeout(200); shot('q-settle',full_page=True); k=0
    while bt('Mark as paid').count(): bt('Mark as paid').first.click(); k+=1; assert k<12
    expect(g.get_by_text('Everyone is square.')).to_be_visible(); ok(f'{k} payments settle everyone')
    # story screens and share pictures
    go('home'); shot('q-home',full_page=True); go('feed'); shot('q-feed'); go('badges'); shot('q-badges',full_page=True); go('recap-1'); shot('q-recap',full_page=True); go('awards'); shot('q-awards',full_page=True); go('report-3'); shot('q-report',full_page=True)
    import base64
    def pics(tag):
        g.wait_for_selector('img[alt="Preview of the share picture"]',timeout=15000)
        for f in ('Story, 9:16','Square, 1:1'):
            dg().get_by_role('tab',name=f).click(); g.wait_for_selector('img[alt="Preview of the share picture"]',timeout=15000); g.wait_for_timeout(300)
            with g.expect_download() as d: dg().get_by_role('button',name='Save picture').click()
            d.value.save_as(O+f"share-{tag}-{'t' if '9' in f else 's'}.png")
        dg().get_by_role('button',name='Close').click()
    go('recap-1'); bt('Share').click(); pics('recap'); go('awards'); bt('Share').click(); pics('podium'); go('report-3'); bt('Share').click(); pics('report'); go('badges'); g.get_by_role('button',name='Share Trip Champion').click(); pics('badge'); go('feed'); bt('Share this').first.click(); pics('line'); go('leaderboard'); bt('Share').click(); pics('board'); ok('12 share pictures in both shapes')
    from PIL import Image
    for t in ('recap','podium','report','badge','line','board'): assert Image.open(O+f'share-{t}-t.png').size==(1080,1920) and Image.open(O+f'share-{t}-s.png').size==(1080,1080)
    go('awards'); bt('Finish the trip and save it').click(); dg().get_by_role('button',name='Finish trip').click(); bt('Open Trip History').click(); g.wait_for_timeout(500); shot('q-hist'); g.locator('main button.plate').first.click(); g.wait_for_timeout(200); shot('q-histone',full_page=True); expect(g.get_by_role('heading',name='Final standings')).to_be_visible(); ok('finished trip is in Trip History')
    go('more-review'); bt('Reopen Sunday').click(); dg().get_by_label('Why?').fill('x'); dg().get_by_role('button',name='Reopen').click(); expect(g.get_by_text('This trip is finished').first).to_be_visible(); go('awards'); bt('Reopen the trip').click(); dg().get_by_role('button',name='Reopen trip').click(); ok('finished trip stays shut until reopened')
    go('more-trip'); g.get_by_role('switch',name='Trash talk').click(); go('badges'); assert g.get_by_text('Choke Artist').count()==0 and g.get_by_text('First Blood').count()==1; go('feed'); shot('q-plain'); go('more-trip'); g.get_by_role('switch',name='Trash talk').click(); ok('trash talk switch hides jokes and roast badges')
    go('money'); g.get_by_role('tab',name='Buy-ins').click(); shot('q-buyins')
    expect(g.get_by_role('tab',name='Settle up')).to_be_visible(); expect(g.get_by_text('xpense')).to_have_count(0); ok('expenses are hidden')
    go('more-review'); bt('Reopen Sunday').click(); dg().get_by_label('Why?').fill('Wrong score'); dg().get_by_role('button',name='Reopen').click(); expect(g.get_by_text('Payouts for this round are final').first).to_be_visible(); ok('final round will not reopen until payouts do')
    go('money'); g.get_by_role('tab',name='Pots').click(); g.locator('main button:has-text("Sunday")').first.click(); dg().get_by_role('button',name='Reopen payouts').click(); dg().get_by_label('Why?').fill('Score fix'); dg().get_by_role('button',name='Reopen',exact=True).click(); g.wait_for_timeout(200); expect(dg().get_by_role('button',name='Finalize payouts')).to_be_enabled(); dg().get_by_role('button',name='Close').click(); ok('payouts reopen with a reason')
    go('more-history'); expect(g.get_by_text('Score fix').first).to_be_visible(); shot('q-history'); ok('history shows it')
    go('leaderboard'); g.wait_for_timeout(200); shot('q-lead')
    for t in ('By round','Gross','Net','Closest to the pin','Hardest hole','Money'): g.get_by_role('tab',name=t,exact=True).click(); g.wait_for_timeout(200); shot('q-l-'+t.split()[0].lower())
    go('more-courses'); bt('Desert Canyon').click(); f=g.get_by_label('Course name'); expect(f).to_be_disabled(); g.get_by_role('button',name='Back').click(); bt('Enter a course by hand').click(); g.get_by_label('Course name').fill('Rancho Vista'); g.get_by_label('Hole 3 stroke index').fill('1'); expect(g.get_by_text('Stroke index 3 missing')).to_be_visible(); g.get_by_label('Hole 3 stroke index').fill('3'); g.get_by_label('Hole 4 par').select_option('3'); bt('Save course').click(); expect(bt('Rancho Vista')).to_be_visible(); ok('add a course by hand, bad index caught')
    go('more-rounds'); bt('Round',exact=True).click(); dg().get_by_label('Course').select_option(label='Rancho Vista'); dg().get_by_label('Name').fill('Bonus round'); dg().get_by_role('button',name='Add round').click(); expect(g.get_by_role('heading',name='Bonus round')).to_be_visible(); ok('add a round with foursomes')
    go('more-players'); bt('Add a player').click(); dg().get_by_label('Name',exact=True).fill('Tony'); dg().get_by_role('button',name='Add player').click(); expect(g.get_by_text('Tony',exact=True).first).to_be_visible(); ok('add a player')
    go('more-export'); 
    with g.expect_download() as d: bt('Scores spreadsheet').click()
    t=open(d.value.path()).read(); assert t.count('\n')>=48 and 'Putts' in t and 'Big Jesse' in t; ok('scores export')
    go('more-trips'); bt('Plan a new trip').click(); dg().get_by_label('Trip name').fill('Vegas'); dg().get_by_role('button',name='Make the trip').click(); g.wait_for_timeout(300); go('home'); expect(g.get_by_role('heading',name='Vegas')).to_be_visible(); g.reload(); g.wait_for_selector('nav'); expect(g.get_by_role('heading',name='Vegas')).to_be_visible(); ok('new trip, still there after reload')
    # sizes
    for w,h,tag in ((360,740,'s'),(1280,860,'d')):
        c2=b.new_context(viewport={'width':w,'height':h}); q=c2.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); q.goto(B); q.wait_for_selector('nav'); q.evaluate("location.hash='more-trips'"); q.get_by_role('button',name='Try it with sample scores').click(); q.wait_for_timeout(500)
        for r in ('home','scorecard','leaderboard','money','more-players','more-rounds','more-games','more-courses','more-review','more-trip','more-invite','more-phone','feed','badges','recap','awards','report-2','history'):
            q.evaluate(f"location.hash='{r}'"); q.wait_for_timeout(300); o=q.evaluate("document.documentElement.scrollWidth-innerWidth"); assert o<=0,(w,r,o)
            if r in('home','scorecard','leaderboard'): q.screenshot(path=O+f'{tag}-{r}.png')
        ok(f'{w}px wide: nothing runs off the screen')
    print('errors:',errs); b.close(); sys.exit(1 if errs else 0)
