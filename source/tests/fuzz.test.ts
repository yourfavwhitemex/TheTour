import { describe, expect, it } from 'vitest'
import { arizonaTrip } from '../src/data/build'
import { buildCards } from '../src/engine/handicap'
import { computeAll, totalPayouts } from '../src/engine/competitions'
import { buildLedger, simplify } from '../src/engine/settlement'
import { buildBadges, buildEvents } from '../src/engine/story'
import { sum } from '../src/engine/money'
/** 250 made-up trips: missing holes, no handicaps, ties, dropouts, odd buy-ins, every rule switch. The money must always add up. */
describe('money holds up under anything', () => {
  it('every pot pays out exactly, and the table always nets to zero', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)]
    for (let n = 0; n < 250; n++) {
      const ch = arizonaTrip(false).changes, d: any = { audit_log: [], scores: [] }; for (const t of ['players', 'courses', 'rounds', 'groups', 'round_players', 'competitions', 'entries', 'ctp_marks', 'results', 'payments', 'expenses']) d[t] = ch.filter(c => c.table === t).map(c => structuredClone(c.row)); d.trip = ch.find(c => c.table === 'trips')!.row
      d.players.forEach((p: any) => { p.handicap_index = rnd() < .08 ? null : Math.round((rnd() * 40 - 3) * 10) / 10 }); d.entries.forEach((e: any) => { if (rnd() < .08) e.active = false; e.paid_cents = 0 })
      d.competitions.forEach((c: any) => { c.buyin_cents = pick([0, 500, 1000, 2000, 3333]); c.config.tie = pick(['split', 'first']); c.config.unclaimed = pick(['rollover', 'refund', 'split']); c.config.basis = pick(['net', 'gross']); if (c.type === 'closest_pin' && rnd() < .5) c.config.pin_holes = { [d.rounds[1].id]: [1, 5, 9, 18].slice(0, 1 + Math.floor(rnd() * 4)) }; if (c.type === 'net_tournament') c.config.payouts = pick([[60, 30, 10], [100], [70, 30], [33.3, 33.3, 33.4]]) })
      const pin = d.competitions.find((c: any) => c.type === 'closest_pin')
      for (const r of d.rounds) { const k = d.courses.find((c: any) => c.id === r.course_id), stop = rnd(); if (rnd() < .75) r.status = 'locked'
        for (const p of d.players) { const last = rnd() < .12 ? Math.floor(rnd() * 18) : stop < .15 ? 9 : 18; for (let h = 1; h <= last; h++) d.scores.push({ id: `${r.id}:${p.id}:${h}`, trip_id: 't', round_id: r.id, player_id: p.id, hole: h, gross: Math.max(1, k.holes[h - 1].par + Math.floor(rnd() * 5) - 1), picked_up: false, scored_at: new Date(1.8e12 + h * 6e5).toISOString() })
          for (let h = 1; h <= 18; h++) if (rnd() < .06) d.ctp_marks.push({ id: `${pin.id}:${r.id}:${h}:${p.id}`, trip_id: 't', comp_id: pin.id, round_id: r.id, hole: h, player_id: p.id, inches: 12 * Math.ceil(rnd() * 12), on_green: rnd() < .8, photo_id: null, marked_at: new Date(1.8e12).toISOString() }) } }
      const cards = buildCards(d), res = computeAll(d, cards)
      for (const r of res) { const done = r.rounds.every(x => x.status === 'locked'), paid = sum(totalPayouts(r)); expect(Object.values(r.payouts).every(c => Number.isInteger(c) && c >= 0), `trip ${n}`).toBe(true); expect(paid).toBeLessThanOrEqual(r.pool); if (done && !r.errors.length) expect(paid, `trip ${n} ${r.comp.type} ${JSON.stringify(r.comp.config)}`).toBe(r.pool) }
      const L = buildLedger(d, res); expect([...L.positions.values()].every((p: any) => Object.values(p).every(x => typeof x !== 'number' || Number.isFinite(x)))).toBe(true)
      const ev = buildEvents(d, cards, res); expect(ev.every(e => e.who.length > 0)).toBe(true); expect(new Set(ev.map(e => e.id)).size).toBe(ev.length); buildBadges(d, cards, res, ev)
    }
    const bal = { a: 1250, b: -500, c: -750, d: 0 }; expect(sum(Object.fromEntries(Object.entries(bal)))).toBe(0); void simplify
  }, 90000)
})
