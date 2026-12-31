import { describe, expect, it } from 'vitest'
import { buildCards, courseHandicap, courseProblems, playingHandicap, strokesOnHole, whsRound, parOf } from '../src/engine/handicap'
import { fmtMoney, parseMoney, payPlaces, splitEven, splitWeighted, sum } from '../src/engine/money'
import { computeAll, computeScope, totalPayouts } from '../src/engine/competitions'
import { buildLedger, simplify } from '../src/engine/settlement'
import { arizonaTrip, balanceGroups, buildEntries, mixGroups } from '../src/data/build'
import { COURSES } from '../src/data/courses'
import type { TripData, Competition } from '../src/engine/types'

export function load(sample = false): TripData {
  const { changes } = arizonaTrip(sample), d: any = { players: [], courses: [], rounds: [], groups: [], round_players: [], scores: [], competitions: [], entries: [], ctp_marks: [], results: [], payments: [], expenses: [], audit_log: [] }
  changes.forEach(c => c.table === 'trips' ? d.trip = c.row : d[c.table].push(c.row)); if (sample) d.results = []
  // these tests cover the trip-long version; per-round is the default and is covered in story.test.ts
  const t = d.competitions.find((c: any) => c.type === 'net_tournament'); t.scope = 'trip'; d.entries = [...d.entries.filter((e: any) => e.comp_id !== t.id), ...buildEntries(t, d.players.map((p: any) => p.id))]
  return d
}
const comp = (d: TripData, t: string) => d.competitions.find(c => c.type === t)!
const only = (d: TripData, c: Competition, n: number, scope?: string) => { const keep = new Set(d.players.slice(0, n).map(p => p.id)); d.entries.forEach(e => { if (e.comp_id === c.id && (!scope || e.scope === scope)) e.active = keep.has(e.player_id) }) }
const score = (d: TripData, r: number, p: number, hole: number, gross: number | null) => d.scores.push({ id: `${d.rounds[r].id}:${d.players[p].id}:${hole}`, trip_id: 't', round_id: d.rounds[r].id, player_id: d.players[p].id, hole, gross, picked_up: false })
const play = (d: TripData, r: number, p: number, over = 0, holes = 18) => { const c = d.courses.find(c => c.id === d.rounds[r].course_id)!; for (let h = 1; h <= holes; h++) score(d, r, p, h, c.holes[h - 1].par + (h <= over ? 1 : 0)) }
const mark = (d: TripData, r: number, p: number, hole: number, inches: number, on_green = true, at = '2027-01-15T10:00:00Z') => { const c = comp(d, 'closest_pin'); d.ctp_marks.push({ id: `${c.id}:${r}:${hole}:${p}`, trip_id: 't', comp_id: c.id, round_id: d.rounds[r].id, hole, player_id: d.players[p].id, inches, on_green, photo_id: null, marked_at: at }) }
const scratch = (d: TripData) => { d.players.forEach(p => { p.handicap_index = 0 }); d.courses.forEach(c => { const par = parOf(c.holes); c.tees.forEach(t => { t.rating = par; t.slope = 113 }) }) }

describe('handicaps', () => {
  it('uses index x slope/113 + (rating - par)', () => {
    expect(courseHandicap(12.4, 123, 69.0, 71)).toBe(11)   // 13.497 - 2 = 11.497
    expect(courseHandicap(18, 87, 57.3, 54)).toBe(17)      // 13.858 + 3.3 = 17.158
  })
  it('applies the allowance before rounding, not after', () => {
    // exact course handicap 11.5: rounded first gives 12 x .95 = 11.4 -> 11; exact gives 10.925 -> 11
    expect(playingHandicap(11.5, 113, 72, 72, 95)).toBe(11)
    // exact 10.5: rounded first 11 x .95 = 10.45 -> 10; and 13.6: rounded first 14 x .9 = 12.6 -> 13, exact 12.24 -> 12
    expect(playingHandicap(13.6, 113, 72, 72, 90)).toBe(12)
  })
  it('rounds .5 upward, including for plus players', () => { expect(whsRound(1.5)).toBe(2); expect(whsRound(-1.5)).toBe(-1); expect(whsRound(-0.4)).toBe(0) })
  it('gives strokes by index, above 18 and above 36', () => {
    const all = (ph: number) => Array.from({ length: 18 }, (_, i) => strokesOnHole(ph, i + 1))
    expect(all(5)).toEqual([1, 1, 1, 1, 1, ...Array(13).fill(0)])
    expect(all(20).slice(0, 3)).toEqual([2, 2, 1]); expect(all(36)).toEqual(Array(18).fill(2)); expect(all(38)[0]).toBe(3)
    for (let ph = -40; ph <= 60; ph++) expect(all(ph).reduce((a, b) => a + b, 0)).toBe(ph)
  })
  it('plus handicaps give strokes back from index 18 down', () => { expect(strokesOnHole(-2, 18)).toBe(-1); expect(strokesOnHole(-2, 17)).toBe(-1); expect(strokesOnHole(-2, 16)).toBe(0); expect(strokesOnHole(-2, 1)).toBe(0) })
})
describe('course cards', () => {
  const totals: Record<string, Record<string, number>> = { 'grass-clippings': { night: 2712 }, 'desert-canyon': { canyon: 6410, sky: 6216, cactus: 5885, sun: 5026 }, 'sunridge-canyon': { black: 7002, gold: 6426, goldwhite: 6247, white: 6010, green: 5010 }, 'southern-dunes': { black: 7330, gold: 6902, blue: 6493, white: 5981, red: 5055 } }
  it.each(COURSES.map(c => [c.key, c] as const))('%s adds up to its published yardage and par', (k, c) => {
    expect(courseProblems(c)).toEqual([]); expect(parOf(c.holes)).toBe({ 'grass-clippings': 54, 'desert-canyon': 71, 'sunridge-canyon': 71, 'southern-dunes': 72 }[k])
    c.tees.forEach(t => { expect(t.yards.length).toBe(18); expect(t.yards.reduce((a, b) => a + b, 0)).toBe(totals[k][t.id]) })
  })
  it('finds a repeated stroke index', () => { const h = COURSES[1].holes.map(h => ({ ...h })); h[0].si = 6; expect(courseProblems({ holes: h, tees: COURSES[1].tees })[0]).toContain('8') })
})
describe('money', () => {
  it('never loses a cent', () => {
    expect(splitEven(1000, 3)).toEqual([334, 333, 333]); expect(splitWeighted(1001, [60, 30, 10])).toEqual([601, 300, 100])
    for (let c = 0; c < 3000; c += 37) for (let n = 1; n < 14; n++) { expect(splitEven(c, n).reduce((a, b) => a + b, 0)).toBe(c); expect(splitWeighted(c, Array.from({ length: n }, (_, i) => i + 1)).reduce((a, b) => a + b, 0)).toBe(c) }
    expect(() => splitEven(10.5, 2)).toThrow()
  })
  it('pays 60/30/10 and winner takes all', () => {
    const r = [1, 2, 3, 4].map(n => ({ id: 'p' + n, rank: n }))
    expect(payPlaces(24000, [60, 30, 10], r)).toEqual({ p1: 14400, p2: 7200, p3: 2400 }); expect(payPlaces(24000, [100], r)).toEqual({ p1: 24000 })
  })
  it('combines places for ties', () => {
    expect(payPlaces(24000, [60, 30, 10], [{ id: 'a', rank: 1 }, { id: 'b', rank: 1 }, { id: 'c', rank: 3 }])).toEqual({ a: 10800, b: 10800, c: 2400 })
    const t = payPlaces(24000, [60, 30, 10], [{ id: 'a', rank: 1 }, { id: 'b', rank: 2 }, ...['c', 'd', 'e', 'f', 'g', 'h', 'i'].map(id => ({ id, rank: 3 }))])
    expect(sum(t)).toBe(24000); expect(t.c).toBe(343); expect(t.i).toBe(342)
  })
  it('pays the whole pot when fewer finish than there are places', () => expect(sum(payPlaces(24000, [60, 30, 10], [{ id: 'a', rank: 1 }, { id: 'b', rank: 2 }]))).toBe(24000))
  it('reads typed amounts exactly', () => { expect(parseMoney('$1,234.5')).toBe(123450); expect(parseMoney('19.99')).toBe(1999); expect(parseMoney('abc')).toBeNull(); expect(parseMoney('1.999')).toBeNull(); expect(fmtMoney(-1050)).toBe('-$10.50') })
})
describe('incomplete rounds', () => {
  it('never counts an unplayed hole', () => {
    const d = load(); scratch(d); play(d, 1, 0, 0, 5); score(d, 1, 0, 7, null)
    const c = buildCards(d).get(`${d.rounds[1].id}:${d.players[0].id}`)!
    expect(c.thru).toBe(5); expect(c.complete).toBe(false); expect(c.holes[6].gross).toBeNull(); expect(c.grossToPar).toBe(0); expect(c.gross).toBe(20)
  })
  it('ranks live by net to par, but only finishers are paid at the end', () => {
    const d = load(); scratch(d); const c = comp(d, 'net_tournament'); c.scope = 'round'; const s = d.rounds[1].id
    d.players.slice(0, 3).forEach(p => d.entries.push({ id: 'x' + p.id, trip_id: 't', comp_id: c.id, scope: s, player_id: p.id, active: true, paid_cents: 0 }))
    play(d, 1, 0, 0, 9); play(d, 1, 1, 2); play(d, 1, 2, 4)
    let r = computeScope(d, c, s); expect(r.lines[0].playerId).toBe(d.players[0].id); expect(r.ready).toBe(false)
    d.rounds[1].status = 'locked'; r = computeScope(d, c, s)
    expect(r.ready).toBe(true); expect(r.lines[0].playerId).toBe(d.players[1].id); expect(r.payouts[d.players[0].id]).toBeUndefined(); expect(sum(r.payouts)).toBe(6000)
  })
  it('refunds when nobody finishes', () => { const d = load(); scratch(d); d.rounds.forEach(r => { r.status = 'locked' }); const r = computeScope(d, comp(d, 'net_tournament'), 'trip'); expect(sum(r.refunds)).toBe(24000); expect(r.refunds[d.players[0].id]).toBe(2000) })
  it('leaves out players with no handicap in a net game', () => { const d = load(); play(d, 1, 0); const r = computeScope(d, comp(d, 'net_tournament'), 'trip'); expect(r.lines.find(l => l.playerId === d.players[0].id)!.detail).toBe('Needs a handicap') })
})
describe('foursomes', () => {
  it('can be shuffled mid-round without moving a score, a handicap or a cent', () => {
    const { changes } = arizonaTrip(true), d: any = { audit_log: [] }; for (const t of ['players', 'courses', 'rounds', 'groups', 'round_players', 'scores', 'competitions', 'entries', 'ctp_marks', 'results', 'payments', 'expenses']) d[t] = changes.filter(c => c.table === t).map(c => structuredClone(c.row)); d.trip = changes.find(c => c.table === 'trips')!.row
    const all = () => { const cards = buildCards(d); return JSON.stringify([[...cards.values()].map(c => [c.playerId, c.round.id, c.gross, c.net, c.playingHcp, c.netToPar]).sort(), computeAll(d, cards).map(r => [r.comp.id, r.scope, r.payouts, r.refunds, r.pool, r.prizes.map(p => [p.key, p.winners, p.cents])])]) }
    const was = all(); expect(d.scores.length).toBeGreaterThan(300); d.round_players.forEach((x: any, i: number) => { x.group_no = (i * 7) % 3 + 1 }); expect(all()).toBe(was)
  })
})
describe('closest to the pin', () => {
  const setup = () => { const d = load(); scratch(d); return { d, c: comp(d, 'closest_pin'), s: d.rounds[1].id } } // Desert Canyon par 3s: 2, 8, 13, 16
  it('finds every par 3 and splits the pot', () => {
    const { d, c, s } = setup(), r = computeScope(d, c, s); expect(r.prizes.map(p => p.hole)).toEqual([2, 8, 13, 16]); expect(r.prizes.map(p => p.cents)).toEqual([6000, 6000, 6000, 6000])
    const night = computeScope(d, c, d.rounds[0].id); expect(night.prizes.length).toBe(18); expect(night.prizes.reduce((a, p) => a + p.base, 0)).toBe(24000)
  })
  it('uses the holes picked for a round, any par, and leaves the other rounds alone', () => {
    const { d, c, s } = setup(); c.config.pin_holes = { [s]: [16, 1, 8] }; mark(d, 1, 0, 1, 50); mark(d, 1, 1, 2, 10)
    const r = computeScope(d, c, s); expect(r.prizes.map(p => [p.hole, p.cents])).toEqual([[1, 8000], [8, 8000], [16, 8000]]); expect(r.payouts).toEqual({ [d.players[0].id]: 8000 })
    expect(computeScope(d, c, d.rounds[0].id).prizes.length).toBe(18)
  })
  it('ignores shots off the green, splits ties, or keeps the first', () => {
    const { d, c, s } = setup(); mark(d, 1, 0, 2, 30, false); mark(d, 1, 1, 2, 60, true, '2027-01-15T10:05:00Z'); mark(d, 1, 2, 2, 60, true, '2027-01-15T10:01:00Z')
    expect(computeScope(d, c, s).payouts).toEqual({ [d.players[1].id]: 3000, [d.players[2].id]: 3000 })
    c.config.tie = 'first'; expect(computeScope(d, c, s).payouts).toEqual({ [d.players[2].id]: 6000 })
  })
  it('rolls over, refunds or splits unclaimed holes', () => {
    const { d, c, s } = setup(); mark(d, 1, 0, 8, 100); d.rounds[1].status = 'locked'
    let r = computeScope(d, c, s); expect(r.payouts[d.players[0].id]).toBe(12000); expect(sum(r.refunds)).toBe(12000); expect(sum(totalPayouts(r))).toBe(r.pool)
    c.config.unclaimed = 'refund'; r = computeScope(d, c, s); expect(r.payouts[d.players[0].id]).toBe(6000); expect(sum(r.refunds)).toBe(18000)
    c.config.unclaimed = 'split'; r = computeScope(d, c, s); expect(r.payouts[d.players[0].id]).toBe(24000); expect(sum(r.refunds)).toBe(0)
  })
  it('honours custom hole prizes and refuses ones that exceed the pot', () => {
    const { d, c, s } = setup(); c.config.hole_prizes[`${s}:13`] = 12000; expect(computeScope(d, c, s).prizes.map(p => p.cents)).toEqual([4000, 4000, 12000, 4000])
    c.config.hole_prizes[`${s}:13`] = 99999; expect(computeScope(d, c, s).errors.length).toBe(1)
  })
})
describe('hardest hole', () => {
  it('uses stroke index 1, gross by default, net on request', () => {
    const d = load(); scratch(d); const c = comp(d, 'hardest_hole'), s = d.rounds[1].id; d.players[1].handicap_index = 9
    score(d, 1, 0, 15, 4); score(d, 1, 1, 15, 5); score(d, 1, 2, 15, 6)
    let r = computeScope(d, c, s); expect(r.prizes[0].hole).toBe(15); expect(r.payouts).toEqual({ [d.players[0].id]: 12000 })
    c.config.basis = 'net'; r = computeScope(d, c, s); expect(r.payouts).toEqual({ [d.players[0].id]: 6000, [d.players[1].id]: 6000 })
  })
})
describe('settlement', () => {
  it('simplifies to the fewest obvious payments', () => {
    expect(simplify({ a: -5000, b: 5000, c: -2000, d: 2000 })).toEqual([{ from: 'a', to: 'b', cents: 5000 }, { from: 'c', to: 'd', cents: 2000 }])
    expect(() => simplify({ a: 1, b: 0 })).toThrow()
  })
  it('every pot reconciles, and following the plan leaves everyone square', () => {
    const d = load(true); d.rounds.forEach((r, i) => { if (i === 3) [...d.players.keys()].forEach(p => play(d, 3, p, p)); r.status = 'locked' })
    const res = computeAll(d); expect(res.length).toBe(9)
    res.forEach(r => { expect(r.errors).toEqual([]); expect(sum(totalPayouts(r))).toBe(r.pool); d.results.push({ id: `${r.comp.id}:${r.scope}`, trip_id: 't', comp_id: r.comp.id, scope: r.scope, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '' }) })
    let l = buildLedger(d, computeAll(d)); expect([...l.positions.values()].reduce((a, p) => a + p.profit, 0)).toBe(0); expect(l.transfers.length).toBeLessThan(12)
    l.transfers.forEach((t, i) => d.payments.push({ id: 's' + i, trip_id: 't', kind: 'settle', comp_id: null, scope: null, from_id: t.from, to_id: t.to, amount_cents: t.cents, note: '', is_void: false, at: '' }))
    l = buildLedger(d, computeAll(d)); expect(l.transfers).toEqual([])
  })
  it('does not ask for a buy-in twice, and has the banker pay out what is held', () => {
    const d = load(); scratch(d); const c = comp(d, 'hardest_hole'), s = d.rounds[1].id; d.competitions = [c]; c.round_ids = [s]; only(d, c, 4)
    d.trip.settings.banker_id = d.players[3].id; d.entries.forEach(e => { if (e.comp_id === c.id && e.scope === s && e.active && e.player_id !== d.players[2].id) e.paid_cents = 1000 })
    score(d, 1, 0, 15, 4); score(d, 1, 1, 15, 5); score(d, 1, 2, 15, 5); score(d, 1, 3, 15, 5); d.rounds[1].status = 'locked'
    const r = computeAll(d)[0]; d.results.push({ id: 'r', trip_id: 't', comp_id: c.id, scope: s, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '' })
    const l = buildLedger(d, computeAll(d)); expect(l.cashHeld).toBe(3000)
    expect(l.transfers).toEqual([{ from: d.players[3].id, to: d.players[0].id, cents: 3000 }, { from: d.players[2].id, to: d.players[0].id, cents: 1000 }])
  })
  it('shares expenses to the cent', () => {
    const d = load(); d.expenses.push({ id: 'e', trip_id: 't', title: 'Beers', category: 'beers', paid_by: d.players[0].id, amount_cents: 10000, split: d.players.slice(0, 3).map(p => p.id), at: '', is_void: false })
    const l = buildLedger(d, []); expect(l.positions.get(d.players[0].id)!.balance).toBe(6666); expect(l.positions.get(d.players[1].id)!.balance).toBe(-3333)
  })
})
it('balances foursomes by handicap', () => { const h = [12.4, 15.1, 18.7, 9.8, 16.2, 21.5, 7.3, 14.9, 11.6, 13.2, 24.8, 28.1], ps = h.map((x, i) => ({ id: 'p' + i, hcp: x as number | null })), g = balanceGroups(ps), m = g.map(x => x.reduce((a, id) => a + h[+id.slice(1)], 0) / 4); expect(g.map(x => x.length)).toEqual([4, 4, 4]); expect(new Set(g.flat()).size).toBe(12); expect(Math.max(...m) - Math.min(...m)).toBeLessThan(.6); ps[0].hcp = null; expect(balanceGroups(ps).flat().length).toBe(12); expect(balanceGroups(ps.slice(0, 10)).map(x => x.length).sort()).toEqual([3, 3, 4]) })
it('mixes foursomes so few pairs repeat', () => { const g = mixGroups(Array.from({ length: 12 }, (_, i) => 'p' + i), 4); g.forEach(r => expect(new Set(r.flat()).size).toBe(12)); const m = new Map<string, number>(); g.flat().forEach(x => x.forEach((a, i) => x.slice(i + 1).forEach(b => { const k = [a, b].sort().join(); m.set(k, (m.get(k) ?? 0) + 1) }))); expect(Math.max(...m.values())).toBeLessThanOrEqual(2) })
