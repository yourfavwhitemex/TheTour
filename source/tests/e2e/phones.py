"""Two phones, one trip. Needs: npm run build, then `node tests/e2e/server.ts` running."""
import json, urllib.request, sys
from playwright.sync_api import sync_playwright, expect
B='http://localhost:4180/'
def sql(q): return json.load(urllib.request.urlopen(urllib.request.Request(B+'__sql',json.dumps({'q':q}).encode(),{'Content-Type':'application/json'})))
def ok(m): print('  ok ',m)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
    def phone():
        c=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); g.set_default_timeout(12000); return c,g
    ca,A=phone(); cb,L=phone()
    A.goto(B); A.get_by_role('button',name='Start the Arizona trip').click(); d=A.get_by_role('dialog'); expect(d.get_by_text('3 full foursomes')).to_be_visible(); assert d.locator('button[aria-pressed]').count()==15; d.get_by_role('button',name='Next').click(); d.get_by_role('button',name='Chop').click(); d.get_by_label('PIN').fill('1234'); d.get_by_role('button',name='Start the trip').click()
    A.wait_for_selector('nav'); expect(A.get_by_role('heading',name='Arizona 2027')).to_be_visible(); A.wait_for_timeout(2500)
    n=sql("select (select count(*)::int from players) p,(select count(*)::int from entries) e,(select count(*)::int from round_players) r,(select count(*)::int from trip_members) m")[0]; assert n=={'p':12,'e':144,'r':48,'m':1},n; assert sql('select count(distinct avatar)::int c from players')[0]['c']==12; ok('trip goes online with 12 different Golffellas, 48 seats, 144 entries')
    tok=sql('select invite_token t, join_code c from trips')[0]
    A.goto(B+'#more-invite'); expect(A.get_by_text(tok['c'],exact=True)).to_be_visible(); ok('admin sees the join code')
    L.goto(B+'?join='+tok['t']); L.get_by_role('button',name='Load').click(); L.get_by_label('PIN').fill('5678'); L.get_by_role('button',name='Join the trip').click(); L.wait_for_selector('nav'); expect(L.get_by_role('heading',name='Arizona 2027')).to_be_visible(); assert 'join' not in L.url; ok('friend joins by link with a name and PIN')
    A.goto(B+'?join='+tok['t']); expect(A.get_by_role('heading',name='Who are you?')).to_be_visible(); A.goto(B+'#join'); A.get_by_role('button',name='Back to my trip').click(); expect(A.get_by_role('heading',name='Arizona 2027')).to_be_visible(); ok('an invite link opens the join screen even on a phone that already has a trip')
    L.goto(B+'#home'); L.get_by_role('button',name='You are Load. Change').click(); d=L.get_by_role('dialog'); d.get_by_role('button',name='Weezy',exact=True).click(); d.get_by_label('PIN').fill('4321'); d.get_by_role('button',name='Switch to Weezy').click(); expect(L.get_by_role('button',name='You are Weezy. Change')).to_be_visible(timeout=15000)
    L.get_by_role('button',name='You are Weezy. Change').click(); d=L.get_by_role('dialog'); d.get_by_role('button',name='Load',exact=True).click(); d.get_by_label('PIN').fill('9999'); d.get_by_role('button',name='Switch to Load').click(); expect(d.get_by_text('Wrong PIN')).to_be_visible(); d.get_by_label('PIN').fill('5678'); d.get_by_role('button',name='Switch to Load').click(); expect(L.get_by_role('button',name='You are Load. Change')).to_be_visible(timeout=15000); ok('switching golfers online takes his PIN')
    A.goto(B+'#more-players')
    for nm,ix in [('Chop','12.4'),('Load','18.7'),('Brandon','+1.5')]: f=A.get_by_label(nm+' Handicap Index'); f.fill(ix); f.press('Enter')
    A.wait_for_timeout(800); assert sql("select handicap_index::float x from players where name='Brandon'")[0]['x']==-1.5; ok('handicaps save, plus handicap included')
    for g in (A,L): g.goto(B+'#scorecard'); g.get_by_role('tab',name='Thursday').click()
    A.get_by_role('button',name='Load, one more').click(); A.get_by_role('button',name='Load, one more').click()
    expect(L.locator('main .mark').first).to_have_text('4',timeout=15000); ok('a score on one phone shows on the other')
    A.get_by_role('button',name='Mark it').click(); d=A.get_by_role('dialog'); d.get_by_role('switch').click(); d.get_by_role('tab',name='Type it').click(); d.get_by_label('Feet').fill('9'); d.get_by_label('Inches').fill('4'); d.locator('input[type=file]').set_input_files('public/art/course/desert-canyon.jpg'); d.get_by_role('button',name='Change photo').or_(d.get_by_text('Change photo')).first.wait_for(); d.get_by_role('button',name='Save distance').click()
    expect(L.locator('[aria-live] span',has_text='9′ 4″').first).to_be_visible(timeout=15000); ok('closest to the pin is announced on the other phone, with the golfer')
    L.goto(B+'#leaderboard'); L.get_by_role('tab',name='Closest to the pin').click(); L.get_by_role('tab',name='Thursday').click(); expect(L.locator('main button[aria-label="See the photo"] img').first).to_be_visible(timeout=20000); L.get_by_role('button',name='See the photo').first.click(); expect(L.get_by_alt_text('Ball and hole, with the distance')).to_be_visible(); L.screenshot(path='/tmp/p-L.png'); ok('the photo shows up on the other phone')
    L.get_by_role('button',name='Close').last.click(); expect(L.locator('[data-ticker]').get_by_text('9′ 4″').first).to_be_attached(timeout=40000); ok('and in the ticker')
    for g in (A,L): g.goto(B+'#feed'); g.wait_for_timeout(500)
    fa=A.locator('main .rows').inner_text().split('\n')[0]; fl=L.locator('main .rows').inner_text().split('\n')[0]; assert fa==fl and '9′ 4″' in fa,(fa,fl); ok('both phones show the same feed line: '+fa)
    for g in (A,L): g.goto(B+'#scorecard'); g.get_by_role('tab',name='Thursday').click()
    # no signal: L keeps scoring, and A changes the same score
    cb.set_offline(True); L.wait_for_timeout(300); L.get_by_role('button',name='Load, one more').click(); L.get_by_role('button',name='Eric, one more').click(); expect(L.get_by_text('No signal, 2 saved here')).to_be_visible(); ok('scoring keeps working with no signal')
    L.reload(); L.wait_for_selector('nav'); expect(L.get_by_text('No signal, 2 saved here')).to_be_visible(); assert L.locator('main .mark').count()>=1; ok('app reopens with no signal and nothing is lost')
    A.get_by_role('button',name='Load, one less').click(); A.wait_for_timeout(1200); assert sql("select gross g from scores s join players p on p.id=s.player_id where p.name='Load' and hole=1")[0]['g']==3
    cb.set_offline(False); d=L.get_by_role('dialog'); expect(d.get_by_text('Two different scores')).to_be_visible(timeout=20000); L.screenshot(path='/tmp/clash.png')
    expect(d.get_by_role('button',name='Your entry')).to_contain_text('5'); expect(d.get_by_role('button',name='Other phone')).to_contain_text('3'); d.get_by_role('button',name='Your entry').click(); L.wait_for_timeout(1500)
    r=sql("select p.name n, gross g from scores s join players p on p.id=s.player_id where hole=1 order by 1"); assert r==[{'n':'Eric','g':3},{'n':'Load','g':5}],r; ok('conflict asks which score is right; the rest syncs on its own')
    a=sql("select count(*)::int c from audit_log where entity='scores' and action='update'")[0]['c']; assert a>=3,a; ok('every correction is in the history')
    # other group is read only for a player; admin tools hidden
    L.goto(B+'#scorecard'); L.get_by_role('tab',name='Thursday').click(); L.get_by_role('tab',name='5:40').click(); expect(L.get_by_role('button',name='Weezy, one more')).to_be_disabled(); ok('players score only their own foursome')
    L.goto(B+'#more-games'); assert L.get_by_role('button',name='Add a game').count()==0; ok('admin tools stay with admins')
    # signal dies in the middle of an update: the score arrived, a later table didn't
    L.goto(B+'#scorecard'); L.get_by_role('tab',name='Thursday').click(); L.get_by_role('tab',name='All 12').click(); L.get_by_role('button',name='Next hole').click(); L.wait_for_timeout(300); HANG=[]; cb.route('**/rest/v1/results*',lambda r:HANG.append(r))
    A.goto(B+'#scorecard'); A.get_by_role('tab',name='Thursday').click(); A.get_by_role('button',name='Next hole').click(); A.get_by_role('button',name='Chop, one more').click(); expect(L.locator('main button.row',has_text='Chop').locator('.mark')).to_be_visible(timeout=20000); assert HANG; cb.unroute('**/rest/v1/results*'); [h.abort() for h in HANG]; ok('a half-finished update still shows on screen')
    L.get_by_role('tab',name='5:30').click()
    A.goto(B+'#more-rounds'); A.get_by_label('Scorekeeper, Thursday group 1').select_option(label='Brandon'); A.wait_for_timeout(1500); L.goto(B+'#scorecard'); L.get_by_role('tab',name='Thursday').click(); L.wait_for_timeout(7000); expect(L.get_by_role('button',name='Eric, one more')).to_be_disabled(); expect(L.get_by_role('button',name='Load, one more')).to_be_enabled(); expect(L.get_by_text('Brandon keeps score for this group.')).to_be_visible(); ok('naming a scorekeeper takes effect on every phone')
    # second phone for the same player, wrong PIN first
    cc,C=phone(); C.goto(B); C.get_by_label('Join code').fill(tok['c'].lower()); C.get_by_role('button',name='Find the trip').click(); C.get_by_role('button',name='Load').click(); C.get_by_label('PIN').fill('0000'); C.get_by_role('button',name='Join the trip').click(); expect(C.get_by_text('Wrong PIN')).to_be_visible(); C.get_by_label('PIN').fill('5678'); C.get_by_role('button',name='Join the trip').click(); C.wait_for_selector('nav'); ok('same player gets back in on a new phone with the PIN')
    A.goto(B+'#more-player-2'); A.get_by_role('button',name='Take off the trip').click(); A.get_by_role('dialog').get_by_role('button',name='Take off trip').click(); A.wait_for_timeout(1500)
    assert sql("select active a from players where name='Load'")[0]['a']==False; ok('admin can take a player off')
    print('errors:',errs); b.close(); sys.exit(1 if errs else 0)
