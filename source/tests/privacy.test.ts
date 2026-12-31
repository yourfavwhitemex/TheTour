import { beforeAll, describe, expect, it } from 'vitest'
import { makeDb } from './pg'
const U = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
let as: Awaited<ReturnType<typeof makeDb>>['as'], db: any, code = ''
const rpc = async (u: string, fn: string, ...a: any[]) => (await as(u, `select ${fn}(${a.map((_, i) => '$' + (i + 1)).join(',')}) as r`, a))[0].r
const trip = (id: string) => ({ id, name: 'Trip ' + id, start_date: '2027-01-14', end_date: '2027-01-17', settings: { scoring: 'group', allow_self_join: true } })
beforeAll(async () => {
  ({ as, db } = await makeDb())
  const r = await rpc(U(1), 'create_trip', trip('A'), { id: 'a-admin', name: 'Admin' }, '1234'); code = r.join_code; expect(code).toHaveLength(6)
  await rpc(U(9), 'create_trip', trip('B'), { id: 'b-admin', name: 'Other' }, '1234')
  for (const [id, n] of [['p2', 2], ['p3', 3], ['p4', 4]] as const) await as(U(1), `insert into players (id,trip_id,name,sort) values ($1,'A',$1,$2)`, [id, n])
  await as(U(1), `insert into courses (id,trip_id,name,holes,tees) values ('c','A','Course','[]','[]')`)
  await as(U(1), `insert into rounds (id,trip_id,course_id,name,date) values ('r','A','c','Fri','2027-01-15')`)
  for (const [p, g] of [['a-admin', 1], ['p2', 1], ['p3', 1], ['p4', 2]]) await as(U(1), `insert into round_players (id,trip_id,round_id,player_id,group_no,tee_id) values ('r:'||$1,'A','r',$1,$2,'t')`, [p, g])
  await as(U(1), `insert into competitions (id,trip_id,type,name,buyin_cents,scope,round_ids) values ('k','A','net_tournament','Net',2000,'trip','{r}')`)
  await as(U(1), `insert into entries (id,trip_id,comp_id,scope,player_id) values ('k:trip:p2','A','k','trip','p2')`)
  expect((await rpc(U(2), 'join_trip', code.toLowerCase(), 'p2', null, '2222')).player_id).toBe('p2')
})
const score = (u: string, p: string, h: number, g: number) => as(u, `insert into scores (id,trip_id,round_id,player_id,hole,gross) values ('r:'||$1||':'||$2::int,'A','r',$1,$2,$3) returning version`, [p, h, g])
const sees = async (u: string | null, t: string) => { try { return (await as(u, `select 1 from ${t}`)).length } catch { return 'refused' } }

describe('privacy', () => {
  it('strangers and signed-out visitors see nothing', async () => {
    for (const t of ['trips', 'players', 'rounds', 'scores', 'entries', 'payments', 'audit_log']) { expect(await sees(U(5), t)).toBe(0); expect(await sees(null, t)).toBe('refused') }
    expect(await sees(U(1), 'player_pins')).toBe('refused'); expect(await sees(U(1), 'join_attempts')).toBe('refused')
  })
  it('another trip’s admin cannot read or write this one', async () => {
    expect((await as(U(9), 'select id from trips')).map(r => r.id)).toEqual(['B'])
    await expect(as(U(9), `insert into players (id,trip_id,name) values ('x','A','x')`)).rejects.toThrow(/row-level/)
    expect(await as(U(9), `update trips set name='hacked' where id='A' returning id`)).toEqual([])
    await expect(as(U(9), `insert into scores (id,trip_id,round_id,player_id,hole,gross) values ('z','B','r','p2',1,4)`)).rejects.toThrow()
  })
  it('no one can add themselves to a trip directly', async () => await expect(as(U(5), `insert into trip_members values ('A','${U(5)}','a-admin')`)).rejects.toThrow(/permission/))
  it('members see their trip', async () => { expect(await sees(U(2), 'trips')).toBe(1); expect(await sees(U(2), 'players')).toBe(4) })
})
describe('joining', () => {
  it('a taken name needs its PIN, and guessing gets locked out', async () => {
    expect((await rpc(U(6), 'join_trip', code, 'p2', null, '0000')).error).toMatch(/Wrong PIN/)
    for (let i = 0; i < 4; i++) await rpc(U(6), 'join_trip', code, 'p2', null, '0000')
    expect((await rpc(U(6), 'join_trip', code, 'p2', null, '2222')).error).toMatch(/Too many/)
    expect((await rpc(U(1), 'reset_player', 'A', 'p2')).ok).toBe(true); expect(await sees(U(2), 'trips')).toBe(0)
    expect((await rpc(U(2), 'join_trip', code, 'p2', null, '2222')).player_id).toBe('p2')
  })
  it('same player, second phone', async () => { expect((await rpc(U(7), 'join_trip', code, 'p2', null, '2222')).player_id).toBe('p2'); expect(await sees(U(7), 'trips')).toBe(1) })
  it('wrong codes are limited', async () => { for (let i = 0; i < 10; i++) expect((await rpc(U(8), 'peek_trip', 'NOPE00')).error).toBeTruthy(); expect((await rpc(U(8), 'peek_trip', code)).error).toBeTruthy() })
  it('a new face can add themselves as a player only', async () => { const r = await rpc(U(3), 'join_trip', code, null, 'Walk-on', '3333'); expect(await as(U(3), `select role from players where id=$1`, [r.player_id])).toEqual([{ role: 'player' }]) })
  it('non-admins cannot reset people', async () => expect((await rpc(U(2), 'reset_player', 'A', 'p3')).error).toBeTruthy())
})
describe('scores', () => {
  it('your foursome yes, another group no', async () => { expect(await score(U(2), 'p3', 1, 5)).toEqual([{ version: 1 }]); await expect(score(U(2), 'p4', 1, 5)).rejects.toThrow(/row-level/); await score(U(1), 'p4', 1, 4) })
  it('stale edits do not overwrite', async () => {
    expect(await as(U(2), `update scores set gross=6 where id='r:p3:1' and version=1 returning version`)).toEqual([{ version: 2 }])
    expect(await as(U(1), `update scores set gross=7 where id='r:p3:1' and version=1 returning version`)).toEqual([])
  })
  it('corrections are logged with who, before and after', async () => {
    const a = await as(U(2), `select by_name, before->>'gross' b, after->>'gross' a from audit_log where entity_id='r:p3:1' and action='update'`); expect(a).toEqual([{ by_name: 'p2', b: '5', a: '6' }])
    await expect(as(U(1), `delete from audit_log`)).rejects.toThrow(/permission/); await expect(as(U(1), `update audit_log set by_name='x'`)).rejects.toThrow(/permission/)
  })
  it('own-score mode stops scoring for others', async () => {
    await as(U(1), `update trips set settings = settings || '{"scoring":"own"}' where id='A'`); await expect(score(U(2), 'p3', 2, 5)).rejects.toThrow(/row-level/); await score(U(2), 'p2', 2, 5)
    await as(U(1), `update trips set settings = settings || '{"scoring":"group"}' where id='A'`)
  })
  it('a locked round refuses everyone, and reopening needs a reason', async () => {
    await as(U(1), `update rounds set status='locked' where id='r'`); await expect(score(U(2), 'p2', 3, 4)).rejects.toThrow(/locked/); await expect(score(U(1), 'p2', 3, 4)).rejects.toThrow(/locked/)
    expect(await as(U(2), `update rounds set status='open' where id='r' returning id`)).toEqual([])
    await expect(as(U(1), `update rounds set status='open' where id='r'`)).rejects.toThrow(/why/); await as(U(1), `update rounds set status='open', status_reason='Wrong score on 7' where id='r'`)
    expect((await as(U(2), `select after->>'status_reason' s from audit_log where entity='rounds' order by at desc limit 1`))[0].s).toBe('Wrong score on 7')
  })
})
describe('characters and scorekeepers', () => {
  it('no two people can be the same Golffella', async () => {
    await as(U(1), `update players set avatar='pablo' where id='p3'`); await expect(as(U(1), `update players set avatar='pablo' where id='p4'`)).rejects.toThrow(/one_of_each_character/)
    expect((await rpc(U(4), 'join_trip', code, null, 'Copycat', '4444', 'pablo')).error).toMatch(/already has that character/); await as(U(1), `update players set avatar='mystery' where id='p3'`); await as(U(1), `update players set avatar='pablo' where id='p4'`)
  })
  it('a player can claim an open character once; switching takes an admin', async () => { await as(U(2), `update players set avatar='load' where id='p2'`); await expect(as(U(2), `update players set avatar='max' where id='p2'`)).rejects.toThrow(/admin/); await as(U(1), `update players set avatar='max' where id='p2'`) })
  it('with a scorekeeper named, only they and the player can enter a card', async () => {
    await as(U(1), `update trips set settings = settings || '{"scoring":"keeper"}' where id='A'`); await as(U(1), `insert into groups (id,trip_id,round_id,no,scorekeeper_id) values ('g1','A','r',1,'p3')`)
    await expect(score(U(2), 'p3', 9, 5)).rejects.toThrow(/row-level/); await score(U(2), 'p2', 9, 5); await as(U(1), `update groups set scorekeeper_id='p2' where id='g1'`); await score(U(2), 'p3', 9, 5); await expect(score(U(2), 'p4', 9, 5)).rejects.toThrow(/row-level/)
    await as(U(1), `update groups set scorekeeper_id=null where id='g1'`); await score(U(2), 'p3', 10, 5)
  })
  it('finished trips are frozen and their history cannot be rewritten', async () => {
    await as(U(1), `insert into archives (id,trip_id,summary) values ('h','A','{}')`); expect(await sees(U(2), 'archives')).toBe(1); expect(await sees(U(9), 'archives')).toBe(0); await expect(as(U(1), `update archives set summary='{"x":1}'`)).rejects.toThrow(/permission/); await expect(as(U(2), `insert into archives (id,trip_id,summary) values ('h2','A','{}')`)).rejects.toThrow(/row-level/)
    await as(U(1), `update trips set settings = settings || '{"finished_at":"2027-01-17"}' where id='A'`); await expect(as(U(1), `update rounds set status='locked' where id='r'`)).rejects.toThrow(/finished/); await as(U(1), `update trips set settings = settings || '{"finished_at":null}' where id='A'`)
  })
})
describe('GPS sharing', () => {
  const loc = (u: string, p: string, t = 'A', r = 'g1') => as(u, `insert into locations (player_id,trip_id,round_id,lat,lon) values ($1,$2,$3,33.5,-111.7) on conflict (player_id) do update set lat = excluded.lat returning player_id`, [p, t, r])
  it('only the golfer can share or stop his own spot, only the trip sees it, and locking the round wipes it', async () => {
    await as(U(1), `insert into rounds (id,trip_id,course_id,name,date) values ('g1','A','c','GPS','2027-01-16')`)
    await expect(loc(U(2), 'p3')).rejects.toThrow(/row-level/); await expect(loc(U(9), 'b-admin', 'A')).rejects.toThrow()
    expect(await loc(U(2), 'p2')).toHaveLength(1); expect(await sees(U(1), 'locations')).toBe(1); expect(await sees(U(9), 'locations')).toBe(0); expect(await sees(null, 'locations')).toBe('refused')
    expect(await as(U(1), `delete from locations where player_id = 'p2' returning 1`)).toEqual([])
    await as(U(1), `update rounds set status = 'locked' where id = 'g1'`); expect(await sees(U(1), 'locations')).toBe(0); await expect(loc(U(2), 'p2')).rejects.toThrow(/round is over/)
  })
  it('shots and bags belong to their golfer, map fixes to the organizer', async () => {
    const shot = (u: string, p: string) => as(u, `insert into shots (id,trip_id,round_id,player_id,hole,club,from_at,to_at,yards) values ($1,'A','g1',$2,1,'7i','[33,-111]','[33,-111]',150) returning version`, [p + 'shot', p])
    expect(await shot(U(2), 'p2')).toEqual([{ version: 1 }]); await expect(shot(U(2), 'p3')).rejects.toThrow(/row-level/); await expect(as(U(2), `insert into maps (id,trip_id,course) values ('m','A','southern-dunes')`)).rejects.toThrow(/row-level/); expect(await as(U(1), `insert into maps (id,trip_id,course) values ('m','A','southern-dunes') returning id`)).toHaveLength(1); expect(await as(U(1), `update bags set clubs='{}' where player_id='p2' returning 1`)).toEqual([])
  })
})
describe('money and handicaps', () => {
  it('players cannot touch buy-ins, payments or roles', async () => {
    expect(await as(U(2), `update entries set paid_cents=2000 returning id`)).toEqual([]); expect(await as(U(2), `update competitions set buyin_cents=1 returning id`)).toEqual([])
    await expect(as(U(2), `update players set role='admin' where id='p2'`)).rejects.toThrow(/admin/); await expect(as(U(2), `insert into payments (id,trip_id,kind,to_id,amount_cents) values ('x','A','payout','p2',5000)`)).rejects.toThrow(/row-level/)
  })
  it('buy-ins freeze when the game locks', async () => {
    await as(U(1), `update competitions set buyin_cents=2500 where id='k'`); await as(U(1), `update competitions set locked=true where id='k'`)
    await expect(as(U(1), `update competitions set buyin_cents=100 where id='k'`)).rejects.toThrow(/Unlock/); await expect(as(U(1), `update entries set active=false where id='k:trip:p2'`)).rejects.toThrow(/Unlock/)
    await as(U(1), `update entries set paid_cents=2500 where id='k:trip:p2'`)
  })
  it('handicaps lock, for the player and for their tees', async () => {
    await as(U(2), `update players set handicap_index=12.4 where id='p2'`); await as(U(1), `update players set hcp_locked=true where trip_id='A'`)
    await expect(as(U(2), `update players set handicap_index=30 where id='p2'`)).rejects.toThrow(/locked/); await expect(as(U(2), `update round_players set tee_id='z' where id='r:p2'`)).rejects.toThrow(/locked/)
    await as(U(2), `update players set nickname='Deuce' where id='p2'`)
  })
  it('pin holes can change on a locked game, except in a round that is paid out', async () => {
    await as(U(1), `insert into competitions (id,trip_id,type,name,buyin_cents,scope,round_ids,config) values ('pin','A','closest_pin','Pin',2000,'round','{r,g1}','{"tie":"split"}')`); await as(U(1), `update competitions set locked=true where id='pin'`)
    const set = (u: string, c: object) => as(u, `update competitions set config=$1 where id='pin' returning id`, [JSON.stringify(c)])
    const one = { tie: 'split', pin_holes: { r: [1, 4] }, hole_prizes: { 'r:1': 500 } }; expect((await set(U(1), one)).length).toBe(1); expect(await set(U(2), { ...one, pin_holes: { r: [9] } })).toEqual([])
    await expect(set(U(1), { ...one, tie: 'first' })).rejects.toThrow(/Unlock/)
    await as(U(1), `insert into results (id,trip_id,comp_id,scope,payouts,pool_cents,is_final) values ('pin:r','A','pin','r','{"p2":2000}',2000,true)`)
    expect((await set(U(1), { ...one, pin_holes: { r: [1, 4], g1: [2] }, hole_prizes: { 'r:1': 500, 'g1:2': 900 } })).length).toBe(1)
    await expect(set(U(1), { ...one, pin_holes: { r: [2] } })).rejects.toThrow(/final/); await expect(set(U(1), { ...one, hole_prizes: { 'r:1': 700 } })).rejects.toThrow(/final/)
    await as(U(1), `update results set is_final=false where id='pin:r'`)
  })
  it('final payouts must equal the pot, and freeze the round', async () => {
    await expect(as(U(1), `insert into results (id,trip_id,comp_id,scope,payouts,pool_cents,is_final) values ('k:trip','A','k','trip','{"p2":2499}',2500,true)`)).rejects.toThrow(/match/)
    await as(U(1), `update rounds set status='locked' where id='r'`); await as(U(1), `insert into results (id,trip_id,comp_id,scope,payouts,pool_cents,is_final) values ('k:trip','A','k','trip','{"p2":2500}',2500,true)`)
    await expect(as(U(1), `update rounds set status='open', status_reason='x' where id='r'`)).rejects.toThrow(/final/)
  })
  it('a removed player loses access at once', async () => { await as(U(1), `update players set active=false where id='p2'`); expect(await sees(U(2), 'trips')).toBe(0) })
})
