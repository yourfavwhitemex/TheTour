import type { CompConfig, Competition, CompType, Course, CtpMark, Round, TripData } from './types'
import { buildCards, type Card } from './handicap'
import { add, fmtFeet, payPlaces, rankLow, splitEven, sum } from './money'

export interface Line { playerId: string; rank: number | null; tied: boolean; score: string; detail: string; cents: number }
export interface Prize { key: string; round: Round; hole: number; par: number; yards: number | null; base: number; cents: number; carried: number
  winners: string[]; label: string; state: 'open' | 'leading' | 'won' | 'unclaimed'; marks: CtpMark[] }
export interface ScopeResult {
  comp: Competition; scope: string; label: string; rounds: Round[]; entrants: string[]; pool: number
  lines: Line[]; prizes: Prize[]; payouts: Record<string, number>; refunds: Record<string, number>
  ready: boolean; waiting: string[]; errors: string[]; final: boolean
}
interface Ctx { d: TripData; cards: Map<string, Card>; comp: Competition; scope: string; rounds: Round[]; entrants: string[]; pool: number; done: boolean; courseOf: (r: Round) => Course }
type Partial_ = Pick<ScopeResult, 'lines' | 'prizes' | 'payouts' | 'refunds' | 'errors'>
/** Add a game by adding one of these to `modules`. Everything else (pots, ledger, settlement) works from the result. */
export interface CompetitionModule {
  type: CompType; title: string; blurb: string
  defaults: { name: string; description: string; buyin_cents: number; scope: 'trip' | 'round'; config: CompConfig }
  rules: (c: Competition) => string[]
  compute: (x: Ctx) => Partial_
}
const baseConfig: CompConfig = { basis: 'net', payouts: [60, 30, 10], holes: null, unclaimed: 'rollover', tie: 'split', hole_prizes: {} }
export const toPar = (n: number | null) => n == null ? '–' : n === 0 ? 'E' : n > 0 ? `+${n}` : `−${-n}`
const refundAll = (x: Ctx, cents: number, into: Record<string, number>) => { if (x.entrants.length) splitEven(cents, x.entrants.length).forEach((c, i) => add(into, x.entrants[i], c)) }

const tournament: CompetitionModule = {
  type: 'net_tournament', title: 'Handicap Tournament', blurb: 'Lowest net total wins',
  defaults: { name: 'Handicap Tournament', description: 'Lowest net score wins.', buyin_cents: 2000, scope: 'round', config: baseConfig },
  rules: c => [
    `Lowest total ${c.config.basis} score ${c.scope === 'trip' ? 'across every round' : 'in each round'} wins.`,
    c.config.payouts.length === 1 ? 'Winner takes all.' : `Pays ${c.config.payouts.map((p, i) => `${['1st', '2nd', '3rd'][i] ?? `${i + 1}th`} ${p}%`).join(', ')}.`,
    'Tied players add up the prizes for the places they share and split them equally.',
    'You have to finish every hole to be ranked at the end.'],
  compute(x) {
    const { comp } = x, errors: string[] = []
    if (Math.abs(comp.config.payouts.reduce((a, b) => a + b, 0) - 100) > 1e-9) errors.push('Payout percentages must add up to 100%')
    const rows = x.entrants.map(id => {
      let thru = 0, need = 0, val = 0, strokes = 0, ok = true
      for (const r of x.rounds) {
        const card = x.cards.get(`${r.id}:${id}`), holes = comp.config.holes
        need += holes ? holes.length : x.courseOf(r).holes.length
        if (!card) continue
        for (const h of card.holes) {
          if (holes && !holes.includes(h.hole)) continue
          const s = comp.config.basis === 'net' ? h.net : h.gross
          if (h.gross != null && s == null) ok = false
          if (s != null) { thru++; val += s - h.par; strokes += s }
        }
      }
      return { id, thru, need, val, strokes, ok, complete: thru === need && need > 0 }
    })
    const ranked = rankLow(rows.filter(r => r.ok && (x.done ? r.complete : r.thru > 0)), r => r.val)
    const payouts = errors.length ? {} : payPlaces(x.pool, comp.config.payouts, ranked.map(r => ({ id: r.item.id, rank: r.rank })), x.done)
    const refunds: Record<string, number> = {}
    if (x.done && !ranked.length) refundAll(x, x.pool, refunds)
    const seen = new Set(ranked.map(r => r.item.id))
    const lines: Line[] = ranked.map(r => ({ playerId: r.item.id, rank: r.rank, tied: r.tied, score: toPar(r.item.val), cents: payouts[r.item.id] ?? 0,
      detail: r.item.complete ? `${r.item.strokes} ${comp.config.basis}` : `thru ${r.item.thru} of ${r.item.need}` }))
    rows.filter(r => !seen.has(r.id)).forEach(r => lines.push({ playerId: r.id, rank: null, tied: false, score: '–', cents: 0,
      detail: !r.ok ? 'Needs a handicap' : r.thru ? `Unfinished, ${r.thru} of ${r.need}` : 'Not started' }))
    return { lines, prizes: [], payouts, refunds, errors }
  },
}
/** Even split of the pot over holes, after any custom hole prizes are set aside. */
function holePots(x: Ctx, holes: { r: Round; hole: number }[]): { pots: number[]; errors: string[] } {
  const custom = holes.map(h => x.comp.config.hole_prizes[`${h.r.id}:${h.hole}`]), set = custom.reduce<number>((a, c) => a + (c ?? 0), 0)
  const openIdx = custom.map((c, i) => c == null ? i : -1).filter(i => i >= 0), left = x.pool - set, errors: string[] = []
  if (set && x.pool > 0 && (left < 0 || (!openIdx.length && left !== 0))) errors.push('Custom hole prizes do not add up to the pot')
  const pots = custom.map(c => c ?? 0)
  splitEven(Math.max(0, left), openIdx.length).forEach((c, k) => { pots[openIdx[k]] = c })
  return { pots, errors }
}
function linesFromPrizes(x: Ctx, prizes: Prize[], payouts: Record<string, number>): Line[] {
  const won = (id: string) => prizes.filter(p => p.winners.includes(id)).length
  const r = rankLow(x.entrants.filter(id => payouts[id] || won(id)), id => -(payouts[id] ?? 0))
  return [...r.map(o => ({ playerId: o.item, rank: o.rank, tied: o.tied, score: String(won(o.item)), detail: won(o.item) === 1 ? '1 hole' : `${won(o.item)} holes`, cents: payouts[o.item] ?? 0 })),
    ...x.entrants.filter(id => !payouts[id] && !won(id)).map(id => ({ playerId: id, rank: null, tied: false, score: '0', detail: 'No holes', cents: 0 }))]
}
/** The holes closest to the pin is played on: the ones picked for that round, or every par 3. */
export const pinHoles = (cfg: CompConfig, roundId: string, course: Pick<Course, 'holes'>): number[] => { const own = cfg.pin_holes?.[roundId]; return own ? [...own].sort((a, b) => a - b) : course.holes.map((h, i) => h.par === 3 && (!cfg.holes || cfg.holes.includes(i + 1)) ? i + 1 : 0).filter(Boolean) }
const closestPin: CompetitionModule = {
  type: 'closest_pin', title: 'Closest to the Pin', blurb: 'Every par 3, or the holes you pick',
  defaults: { name: 'Closest to the Pin', description: 'Closest shot on the green wins the hole.', buyin_cents: 2000, scope: 'round', config: { ...baseConfig, payouts: [100] } },
  rules: c => [
    `The pot is split equally over ${Object.keys(c.config.pin_holes ?? {}).length || c.config.holes ? 'the holes picked' : 'every par 3'}${Object.keys(c.config.hole_prizes).length ? ', after custom hole prizes' : ''}.`,
    'Only shots that finish on the green count.',
    c.config.tie === 'split' ? 'Same distance: split the hole.' : 'Same distance: first one marked keeps it.',
    { rollover: 'Nobody on the green: the prize rolls to the next hole in the game. If the last one is missed too, that money is refunded.', refund: 'Nobody on the green: the prize is refunded equally.', split: 'Nobody on the green: the prize is shared over the holes that were won.' }[c.config.unclaimed]],
  compute(x) {
    const cfg = x.comp.config
    const list = x.rounds.flatMap(r => { const k = x.courseOf(r); return pinHoles(cfg, r.id, k).map(hole => ({ r, hole, par: k.holes[hole - 1].par })) })
    const { pots, errors } = holePots(x, list), payouts: Record<string, number> = {}, refunds: Record<string, number> = {}
    let carry = 0, spare = 0
    const prizes = list.map(({ r, hole, par }, i): Prize => {
      const marks = x.d.ctp_marks.filter(m => m.comp_id === x.comp.id && m.round_id === r.id && m.hole === hole && m.on_green && m.inches != null && x.entrants.includes(m.player_id))
        .sort((a, b) => a.inches! - b.inches! || a.marked_at.localeCompare(b.marked_at) || a.id.localeCompare(b.id))
      const best = marks.length ? marks.filter(m => m.inches === marks[0].inches) : []
      const winners = (cfg.tie === 'first' ? best.slice(0, 1) : best).map(m => m.player_id)
      const played = x.entrants.length > 0 && x.entrants.every(id => x.cards.get(`${r.id}:${id}`)?.holes[hole - 1]?.gross != null)
      const closed = x.done || r.status === 'locked' || played
      const p: Prize = { key: `${r.id}:${hole}`, round: r, hole, par, yards: x.courseOf(r).tees[0]?.yards[hole - 1] ?? null, base: pots[i], cents: pots[i] + carry, carried: carry, winners, marks,
        label: marks.length ? fmtFeet(marks[0].inches!) : '', state: winners.length ? (closed ? 'won' : 'leading') : closed ? 'unclaimed' : 'open' }
      if (winners.length) carry = 0
      else if (closed) {
        if (cfg.unclaimed === 'rollover') { carry = p.cents } else { spare += p.cents; carry = 0 }
        p.cents = 0
      } else carry = 0
      return p
    })
    if (cfg.unclaimed === 'split' && x.done) {
      const w = prizes.filter(p => p.winners.length)
      if (w.length) { splitEven(spare, w.length).forEach((c, i) => { w[i].cents += c }); spare = 0 }
    }
    prizes.forEach(p => { if (p.winners.length) splitEven(p.cents, p.winners.length).forEach((c, i) => add(payouts, p.winners[i], c)) })
    if (x.done) refundAll(x, spare + carry, refunds)
    return { lines: linesFromPrizes(x, prizes, payouts), prizes, payouts, refunds, errors }
  },
}
const hardestHole: CompetitionModule = {
  type: 'hardest_hole', title: 'Hardest Hole Challenge', blurb: 'Stroke index 1, low score takes it',
  defaults: { name: 'Hardest Hole Challenge', description: 'Lowest gross score on the stroke index 1 hole.', buyin_cents: 1000, scope: 'round', config: { ...baseConfig, basis: 'gross', payouts: [100] } },
  rules: c => [`Lowest ${c.config.basis} score on the stroke index 1 hole wins ${c.scope === 'round' ? 'the entire pot for that round' : 'that round’s share of the pot'}.`, 'Ties split it equally.'],
  compute(x) {
    const cfg = x.comp.config
    const list = x.rounds.flatMap(r => { const i = x.courseOf(r).holes.findIndex(h => h.si === 1); return i < 0 ? [] : [{ r, hole: i + 1, par: x.courseOf(r).holes[i].par }] })
    const { pots, errors } = holePots(x, list), payouts: Record<string, number> = {}, refunds: Record<string, number> = {}
    const prizes = list.map(({ r, hole, par }, i): Prize => {
      const got = x.entrants.map(id => { const h = x.cards.get(`${r.id}:${id}`)?.holes[hole - 1]; return { id, v: h?.pickedUp ? null : (cfg.basis === 'net' ? h?.net : h?.gross) ?? null, played: h?.gross != null } })
      const vals = got.filter(g => g.v != null), low = Math.min(...vals.map(g => g.v!)), winners = vals.filter(g => g.v === low).map(g => g.id)
      const closed = x.done || r.status === 'locked' || (got.length > 0 && got.every(g => g.played))
      if (!winners.length && x.done) refundAll(x, pots[i], refunds)
      splitEven(winners.length ? pots[i] : 0, winners.length).forEach((c, k) => add(payouts, winners[k], c))
      return { key: `${r.id}:${hole}`, round: r, hole, par, yards: x.courseOf(r).tees[0]?.yards[hole - 1] ?? null, base: pots[i], cents: pots[i], carried: 0, winners, marks: [],
        label: winners.length ? `${low} ${cfg.basis}` : '', state: winners.length ? (closed ? 'won' : 'leading') : closed ? 'unclaimed' : 'open' }
    })
    return { lines: linesFromPrizes(x, prizes, payouts), prizes, payouts, refunds, errors }
  },
}
export const modules: Record<CompType, CompetitionModule> = { net_tournament: tournament, closest_pin: closestPin, hardest_hole: hardestHole }
export const TRIP_SCOPE = 'trip'
export const scopesOf = (c: Competition): string[] => c.scope === 'trip' ? [TRIP_SCOPE] : c.round_ids
export const entryId = (comp: string, scope: string, player: string) => `${comp}:${scope}:${player}`

export function computeScope(d: TripData, comp: Competition, scope: string, cards = buildCards(d)): ScopeResult {
  const rounds = d.rounds.filter(r => scope === TRIP_SCOPE ? comp.round_ids.includes(r.id) : r.id === scope).sort((a, b) => a.seq - b.seq)
  const order = new Map(d.players.map(p => [p.id, p.sort]))
  const entries = d.entries.filter(e => e.comp_id === comp.id && e.scope === scope && e.active && order.has(e.player_id)).sort((a, b) => order.get(a.player_id)! - order.get(b.player_id)! || a.player_id.localeCompare(b.player_id))
  const entrants = entries.map(e => e.player_id), pool = entrants.length * comp.buyin_cents
  const done = rounds.length > 0 && rounds.every(r => r.status === 'locked')
  const byId = new Map(d.courses.map(c => [c.id, c]))
  const out = modules[comp.type].compute({ d, cards, comp, scope, rounds: rounds.filter(r => byId.has(r.course_id)), entrants, pool, done, courseOf: r => byId.get(r.course_id)! })
  const saved = d.results.find(r => r.comp_id === comp.id && r.scope === scope && r.is_final)
  const errors = [...out.errors]
  if (done && !errors.length && sum(out.payouts) + sum(out.refunds) !== pool) errors.push('Payouts do not match the pot')
  const label = scope === TRIP_SCOPE ? 'Whole trip' : rounds[0]?.name ?? 'Round'
  const res: ScopeResult = { comp, scope, label, rounds, entrants, pool, ...out, errors, final: !!saved,
    waiting: rounds.filter(r => r.status !== 'locked').map(r => `${r.name} is still open`), ready: done && !errors.length && !saved }
  if (saved) { // finalized numbers are what was agreed, not a fresh calculation
    res.payouts = saved.payouts; res.refunds = {}
    res.lines = res.lines.map(l => ({ ...l, cents: saved.payouts[l.playerId] ?? 0 }))
  }
  return res
}
export const computeAll = (d: TripData, cards = buildCards(d)): ScopeResult[] =>
  [...d.competitions].sort((a, b) => a.sort - b.sort).flatMap(c => scopesOf(c).map(s => computeScope(d, c, s, cards)))
/** Refunds are winnings for ledger purposes: the money goes back out of the pot. */
export function totalPayouts(r: ScopeResult): Record<string, number> {
  const out = { ...r.payouts }; for (const [k, v] of Object.entries(r.refunds)) add(out, k, v); return out
}
