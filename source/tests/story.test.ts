import { describe, expect, it } from 'vitest'
import { arizonaTrip } from '../src/data/build'
import { buildCards, parOf } from '../src/engine/handicap'
import { computeAll, totalPayouts } from '../src/engine/competitions'
import { buildArchive, buildBadges, buildEvents, buildRecap, reportCards, say, type Kind } from '../src/engine/story'
import { buildLedger } from '../src/engine/settlement'
import { sum } from '../src/engine/money'
import type { TripData } from '../src/engine/types'

function trip(): TripData {
  const { changes } = arizonaTrip(false), d: any = { players: [], courses: [], rounds: [], groups: [], round_players: [], scores: [], competitions: [], entries: [], ctp_marks: [], results: [], payments: [], expenses: [], audit_log: [] }
  changes.forEach(c => c.table === 'trips' ? d.trip = c.row : d[c.table].push(c.row))
  d.players.forEach((p: any) => { p.handicap_index = 0 }); d.courses.forEach((c: any) => { const par = parOf(c.holes); c.tees.forEach((t: any) => { t.rating = par; t.slope = 113 }) }); return d
}
let clock = 0
const hit = (d: TripData, r: number, p: number, hole: number, over: number, x: object = {}) => { const c = d.courses.find(c => c.id === d.rounds[r].course_id)!; d.scores.push({ id: `${d.rounds[r].id}:${d.players[p].id}:${hole}`, trip_id: 't', round_id: d.rounds[r].id, player_id: d.players[p].id, hole, gross: c.holes[hole - 1].par + over, picked_up: false, scored_at: new Date(1.8e12 + clock++ * 60000).toISOString(), ...x }) }
/** Everyone plays hole by hole; `f` gives strokes over par. */
const round = (d: TripData, r: number, f: (p: number, h: number) => number, n = 12) => { for (let h = 1; h <= 18; h++) for (let p = 0; p < n; p++) hit(d, r, p, h, f(p, h)) }
const run = (d: TripData) => { const cards = buildCards(d), res = computeAll(d, cards), ev = buildEvents(d, cards, res); return { cards, res, ev, badges: Object.fromEntries(buildBadges(d, cards, res, ev).map(b => [b.key, b])), kinds: (k: Kind) => ev.filter(e => e.kind === k) } }
const N = (d: TripData) => (id: string) => d.players.find(p => p.id === id)!.name

describe('feed', () => {
  it('says nothing until something is recorded', () => { const x = run(trip()); expect(x.ev).toEqual([]); expect(Object.values(x.badges).every(b => b.state === 'open' && !b.holders.length)).toBe(true) })
  it('birdie, eagle, ace, then a blowup, each tied to a real score', () => {
    const d = trip(); hit(d, 1, 0, 1, -1); hit(d, 1, 0, 4, -2); hit(d, 1, 0, 2, -2); hit(d, 1, 1, 1, 3); hit(d, 1, 1, 3, 4); const x = run(d)
    expect(x.kinds('first_blood')[0].who).toEqual([d.players[0].id]); expect(x.kinds('eagle').length).toBe(1); expect(x.kinds('ace')[0].hole).toBe(2); expect(x.kinds('blowup')[0].hole).toBe(1); expect(x.kinds('check_on')[0].hole).toBe(3); expect(x.kinds('birdie').length).toBe(0)
  })
  it('announces a new leader only when someone is alone in front', () => {
    const d = trip(); for (let h = 1; h <= 4; h++) for (let p = 0; p < 4; p++) hit(d, 1, p, h, 0); expect(run(d).kinds('lead')).toEqual([])
    hit(d, 1, 2, 5, -1); let x = run(d); expect(x.kinds('lead').map(e => e.who[0])).toEqual([d.players[2].id]); hit(d, 1, 3, 5, -2); x = run(d); expect(x.kinds('lead')[1]).toMatchObject({ who: [d.players[3].id], other: d.players[2].id })
  })
  it('fixing a score fixes the story', () => { const d = trip(); hit(d, 1, 0, 1, -1); expect(run(d).ev.length).toBe(1); d.scores[0].gross!++; expect(run(d).ev).toEqual([]) })
  it('closest to the pin: first, steal, and never for a longer shot', () => {
    const d = trip(), c = d.competitions.find(c => c.type === 'closest_pin')!, m = (p: number, i: number, t: number) => d.ctp_marks.push({ id: 'm' + p, trip_id: 't', comp_id: c.id, round_id: d.rounds[1].id, hole: 2, player_id: d.players[p].id, inches: i, on_green: true, photo_id: null, marked_at: `2027-01-15T10:0${t}:00Z` })
    m(0, 100, 1); m(1, 140, 2); m(2, 60, 3); const x = run(d); expect(x.ev.map(e => e.kind)).toEqual(['pin_first', 'pin_steal']); expect(x.kinds('pin_steal')[0].other).toBe(d.players[0].id)
  })
  it('trash talk off means plain facts, and no line ever leaves a blank', () => {
    const { changes } = arizonaTrip(true), d: any = trip(); Object.keys(d).forEach(k => { if (Array.isArray(d[k])) d[k] = [] }); changes.forEach(c => c.table === 'trips' ? d.trip = c.row : d[c.table].push(c.row)); const x = run(d); expect(x.ev.length).toBeGreaterThan(60)
    for (const e of x.ev) for (const t of [true, false]) { const s = say(e, N(d), t); expect(s).not.toMatch(/[{}]|undefined|  |Someone/); expect(s.length).toBeLessThan(120) }
    const lead = x.kinds('lead')[0]; expect(say(lead, N(d), false)).toMatch(/takes the lead at/); expect(say(lead, N(d), true)).toBe(say(lead, N(d), true))
    expect(new Set(x.ev.map(e => e.id)).size).toBe(x.ev.length)
  })
})
it('several winners read as several winners', () => {
  const d = trip(), all = ['paid', 'round_in', 'hardest'] as Kind[]
  for (const kind of all) for (let i = 0; i < 12; i++) { const e: any = { id: 'x' + i, at: null, kind, who: d.players.slice(0, i % 2 ? 2 : 8).map((p: any) => p.id), round: d.rounds[0], hole: i + 1, f: { m: '$15 each', g: 'Hardest Hole', s: '5', d: 'Friday' }, loud: 2, fun: 0, mood: 'cheer' }
    for (const t of [true, false]) expect(say(e, N(d), t)).not.toMatch(/(players|just|and) (takes|wins|was|is)\b|\bhis\b/) }
})
describe('badges need proof', () => {
  it('three-putt, water and cart path stay open without those taps, however bad the scores', () => { const d = trip(); round(d, 1, () => 4); const b = run(d).badges; for (const k of ['three_putt', 'water_magnet', 'cart_path']) { expect(b[k].state).toBe('open'); expect(b[k].need).toMatch(/Tap/) } })
  it('counts the taps', () => { const d = trip(); [1, 2, 3].forEach(h => hit(d, 1, 4, h, 1, { putts: 3, water: 1, path: 1 })); [1, 2].forEach(h => hit(d, 1, 5, h, 1, { putts: 4 })); const b = run(d).badges; expect(b.three_putt.holders).toEqual([{ id: d.players[4].id, proof: '3 three-putts' }]); expect(b.water_magnet.state).toBe('holding'); expect(b.cart_path.holders[0].proof).toBe('3 cart path bounces') })
  it('birdie machine needs three', () => { const d = trip(); hit(d, 1, 0, 1, -1); hit(d, 1, 0, 3, -1); expect(run(d).badges.birdie_machine.state).toBe('open'); hit(d, 1, 0, 4, -1); expect(run(d).badges.birdie_machine.holders[0].proof).toBe('3 birdies or better') })
  it('comeback kid, choke artist and sandbagger wait for the round to finish', () => {
    const d = trip(), f = (p: number, h: number) => p === 0 ? (h <= 9 ? 1 : -1) : p === 1 ? (h <= 15 ? (h % 3 === 0 ? -1 : 0) : 4) : h <= 9 ? 0 : (h % 2 ? 1 : 0)
    round(d, 1, f, 12); let b = run(d).badges; expect(b.comeback_kid.holders).toMatchObject([{ id: d.players[0].id }]); expect(b.choke_artist.holders[0]).toMatchObject({ id: d.players[1].id }); expect(b.sandbagger.state).toBe('open')
    d.scores.pop(); b = run(d).badges; expect(b.comeback_kid.state).toBe('open'); expect(b.choke_artist.state).toBe('open')
  })
  it('sandbagger is five under net or better', () => { const d = trip(); round(d, 1, (p, h) => p === 3 && h <= 5 ? -1 : 1); expect(run(d).badges.sandbagger.state).toBe('open'); const e = trip(); round(e, 1, (p, h) => p === 3 && h <= 5 ? -1 : 0); expect(run(e).badges.sandbagger.holders).toEqual([{ id: e.players[3].id, proof: '−5 net, Friday' }]); round(e, 2, (p, h) => p === 4 && h <= 7 ? -1 : 0); expect(run(e).badges.sandbagger.holders.map((h: any) => h.id)).toEqual([e.players[4].id]) })
  it('money badges come from final payouts, trip champion from locked rounds', () => {
    const d = trip(); [0, 1, 2, 3].forEach(r => round(d, r, p => p === 6 ? 0 : 1)); let b = run(d).badges; expect(b.money_maker.state).toBe('open'); expect(b.trip_champion.state).toBe('open')
    d.rounds.forEach(r => { r.status = 'locked' }); computeAll(d).forEach(r => d.results.push({ id: `${r.comp.id}:${r.scope}`, trip_id: 't', comp_id: r.comp.id, scope: r.scope, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '', updated_at: '2027-01-17T22:00:00Z' }))
    const x = run(d); b = x.badges; expect(b.trip_champion.holders).toEqual([{ id: d.players[6].id, proof: 'E net over 4 rounds' }]); expect(b.money_maker.holders[0].id).toBe(d.players[6].id); expect(b.money_maker.state).toBe('won'); expect(x.kinds('paid').length).toBeGreaterThan(0)
  })
})
describe('recap and report cards', () => {
  it('opens when every card is in, and gets each line right', () => {
    const d = trip(); round(d, 1, (p, h) => p === 2 ? (h === 15 ? -1 : 0) : p === 5 && h === 7 ? 5 : 1); let x = run(d), r = buildRecap(d, x.cards, x.res, x.ev, d.rounds[1])
    expect(r.ready).toBe(true); expect(r.winner).toEqual({ ids: [d.players[2].id], text: '−1 net', net: true }); expect(r.best).toMatchObject({ ids: [d.players[2].id], hole: 15 }); expect(r.worst).toMatchObject({ ids: [d.players[5].id], hole: 7, gross: 9 }); expect(r.birdies).toEqual({ ids: [d.players[2].id], n: 1 }); expect(r.moment!.who).toEqual([d.players[5].id]); expect(r.earner!.ids).toEqual([d.players[2].id]); expect(r.moneyFinal).toBe(false)
    d.scores.pop(); x = run(d); r = buildRecap(d, x.cards, x.res, x.ev, d.rounds[1]); expect(r.ready).toBe(false); expect(r.done).toBe(11)
  })
  it('$600 a round when all 12 play all three', () => { const d = trip(), res = computeAll(d); d.rounds.forEach(r => expect(res.filter(x => x.scope === r.id).reduce((a, x) => a + x.pool, 0)).toBe(60000)); d.entries.find(e => e.comp_id === d.competitions[0].id)!.active = false; expect(sum(Object.fromEntries(computeAll(d).map((x, i) => [i, x.pool])))).toBe(238000) })
  it('report cards add up, and the archive stands on its own', () => {
    const d = trip(); [0, 1, 2, 3].forEach(r => round(d, r, (p, h) => (p + h) % 5 === 0 ? -1 : (p * h) % 3 === 0 ? 1 : p > 8 ? 2 : 0)); d.rounds.forEach(r => { r.status = 'locked' }); computeAll(d).forEach(r => d.results.push({ id: `${r.comp.id}:${r.scope}`, trip_id: 't', comp_id: r.comp.id, scope: r.scope, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '' }))
    const x = run(d), rc = reportCards(d, x.cards, x.res); expect(rc.reduce((a, r) => a + r.profit, 0)).toBe(0); rc.forEach(r => { expect(r.eagles + r.birdies + r.pars + r.bogeys + r.worse).toBe(72); expect(r.rank).not.toBeNull(); expect(r.won - r.lost).toBe(r.profit) })
    const a = JSON.parse(JSON.stringify(buildArchive(d, x.cards, x.res, buildLedger(d, x.res).transfers))); expect(a.players.length).toBe(12); expect(a.players[0].rank).toBe(1); expect(a.rounds.length).toBe(4); expect(a.badges.some((b: any) => b.key === 'trip_champion')).toBe(true); expect(a.pot).toBe(240000)
  })
})
