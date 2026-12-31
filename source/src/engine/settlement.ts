import type { TripData } from './types'
import { totalPayouts, type ScopeResult } from './competitions'
import { add, splitEven } from './money'

export interface Transfer { from: string; to: string; cents: number }
/** Largest debtor pays largest creditor until square. At most n-1 payments. Balances must total zero. */
export function simplify(balances: Record<string, number>): Transfer[] {
  const total = Object.values(balances).reduce((a, b) => a + b, 0)
  if (total !== 0) throw new Error(`Balances are off by ${total} cents`)
  const by = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0])
  const owe = Object.entries(balances).filter(b => b[1] < 0).map(b => [b[0], -b[1]] as [string, number])
  const due = Object.entries(balances).filter(b => b[1] > 0).map(b => [...b] as [string, number])
  const out: Transfer[] = []
  while (owe.length && due.length) {
    owe.sort(by); due.sort(by)
    // an exact match clears two people with one payment
    const m = owe.findIndex(o => due.some(c => c[1] === o[1])), o = owe[m < 0 ? 0 : m], c = m < 0 ? due[0] : due.find(k => k[1] === o[1])!
    const cents = Math.min(o[1], c[1])
    out.push({ from: o[0], to: c[0], cents }); o[1] -= cents; c[1] -= cents
    if (!o[1]) owe.splice(owe.indexOf(o), 1)
    if (!c[1]) due.splice(due.indexOf(c), 1)
  }
  return out
}
export interface Position {
  playerId: string; owed: number; paid: number; projected: number; confirmed: number
  /** Winnings minus buy-ins, finalized games only */ profit: number
  won: number; lost: number; expenses: number; received: number; balance: number
}
export interface Ledger { positions: Map<string, Position>; transfers: Transfer[]; potTotal: number; collected: number; paidOut: number; bankerId: string | null; cashHeld: number }

/**
 * mode 'final' settles finalized games and shared expenses. mode 'projected' settles as if every game ended now.
 * Cash already collected sits with the banker, so the plan has the banker pay it out instead of asking twice.
 */
export function buildLedger(d: TripData, results: ScopeResult[], mode: 'final' | 'projected' = 'final'): Ledger {
  const pos = new Map<string, Position>()
  const P = (id: string) => pos.get(id) ?? (pos.set(id, { playerId: id, owed: 0, paid: 0, projected: 0, confirmed: 0, profit: 0, won: 0, lost: 0, expenses: 0, received: 0, balance: 0 }), pos.get(id)!)
  d.players.forEach(p => P(p.id))
  const bal: Record<string, number> = {}; d.players.forEach(p => { bal[p.id] = 0 })
  const banker = d.players.find(p => p.id === d.trip.settings.banker_id)?.id ?? d.players.find(p => p.role === 'admin')?.id ?? d.players[0]?.id ?? null
  let potTotal = 0, collected = 0, paidOut = 0, cashHeld = 0
  for (const r of results) {
    potTotal += r.pool
    const pay = totalPayouts(r), scopeEntries = d.entries.filter(e => e.comp_id === r.comp.id && e.scope === r.scope)
    const payouts = d.payments.filter(p => !p.is_void && p.kind === 'payout' && p.comp_id === r.comp.id && p.scope === r.scope)
    for (const id of r.entrants) {
      const p = P(id), w = pay[id] ?? 0
      p.owed += r.comp.buyin_cents
      if (r.final) { p.confirmed += w; const n = w - r.comp.buyin_cents; p.profit += n; if (n > 0) p.won += n; else p.lost -= n } else p.projected += w
    }
    for (const e of scopeEntries) { P(e.player_id).paid += e.paid_cents; collected += e.paid_cents }
    for (const p of payouts) if (p.to_id) { P(p.to_id).received += p.amount_cents; paidOut += p.amount_cents }
    // Unfinished pots only settle in 'projected', and only when they would pay out in full.
    const include = r.final || (mode === 'projected' && Object.values(pay).reduce((a, b) => a + b, 0) === r.pool)
    if (!include) continue
    for (const id of r.entrants) add(bal, id, (pay[id] ?? 0) - r.comp.buyin_cents)
    let cash = 0
    for (const e of scopeEntries) { add(bal, e.player_id, e.paid_cents); cash += e.paid_cents }
    for (const p of payouts) if (p.to_id) { add(bal, p.to_id, -p.amount_cents); cash -= p.amount_cents }
    if (banker) add(bal, banker, -cash)
    cashHeld += cash
  }
  for (const e of d.expenses) {
    if (e.is_void || !e.split.length) continue
    add(bal, e.paid_by, e.amount_cents); P(e.paid_by).expenses += e.amount_cents
    splitEven(e.amount_cents, e.split.length).forEach((c, i) => { add(bal, e.split[i], -c); P(e.split[i]).expenses -= c })
  }
  for (const p of d.payments) if (!p.is_void && p.kind === 'settle' && p.from_id && p.to_id) { add(bal, p.from_id, p.amount_cents); add(bal, p.to_id, -p.amount_cents) }
  for (const [id, b] of Object.entries(bal)) P(id).balance = b
  return { positions: pos, transfers: simplify(bal), potTotal, collected, paidOut, bankerId: banker, cashHeld }
}
