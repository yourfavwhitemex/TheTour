import { describe, expect, it } from 'vitest'
import { makeRunner, tickerItems, type Item } from '../src/engine/ticker'
import { arizonaTrip } from '../src/data/build'
import { buildCards } from '../src/engine/handicap'
import { computeAll, toPar } from '../src/engine/competitions'
import { buildEvents, say } from '../src/engine/story'
const view = (sample: boolean) => {
  const ch = arizonaTrip(sample).changes, of = (t: string) => ch.filter(c => c.table === t).map(c => structuredClone(c.row)) as any[], d: any = { trip: of('trips')[0], audit_log: [] }
  for (const t of ['players', 'courses', 'rounds', 'groups', 'round_players', 'scores', 'competitions', 'entries', 'ctp_marks', 'results', 'payments', 'expenses']) d[t] = of(t)
  const again = () => { const cards = buildCards(d), results_live = computeAll(d, cards), events = buildEvents(d, cards, results_live); return { ...d, cards, results_live, events, trash: true, player: (id: string) => d.players.find((p: any) => p.id === id), line: (e: any) => say(e, id => d.players.find((p: any) => p.id === id).name, true) } as any }
  return { d, again }
}
const text = (i: Item) => i.parts.map(p => p[0]).join('')
describe('the live ticker', () => {
  it('says no scores before there are any', () => { const v = view(false).again(), l = tickerItems(v, v.rounds[0], '2026-12-30'); expect(l.map(text)).toContain('15 days to the first tee'); expect(l.some(i => i.id.startsWith('seat') || i.id.startsWith('good') || i.sort === 'talk')).toBe(false) })
  it('matches the cards, and calls sample scores what they are', () => {
    const v = view(true).again(), r = v.rounds[2], l = tickerItems(v, r, '2027-01-16'); expect(l[0].id).toBe('sample')
    const seats = l.filter(i => i.id.startsWith('seat:')); expect(seats.length).toBe(v.players.filter((p: any) => v.cards.get(`${r.id}:${p.id}`)?.thru).length)
    for (const s of seats) { const c = v.cards.get(`${r.id}:${s.who[0]}`), n = c.netToPar ?? c.grossToPar; expect(text(s)).toContain(toPar(n)); expect(s.parts[2][1]).toBe(n < 0 ? 'up' : n > 0 ? 'down' : 'white') }
    for (const g of l.filter(i => i.id.startsWith('good:') || i.id.startsWith('bad:'))) { const h = +text(g).split('#')[1], x = v.cards.get(`${r.id}:${g.who[0]}`).holes[h - 1]; expect(g.id.startsWith('good') ? x.gross < x.par : x.gross - x.par >= 2).toBe(true) }
    for (const t of l.filter(i => i.sort === 'talk')) expect(v.events.some((e: any) => 'talk:' + e.id === t.id)).toBe(true)
  })
  it('drops a line the moment a score is corrected', () => {
    const { d, again } = view(true), v = again(), r = v.rounds[2], l = tickerItems(v, r, '2027-01-16'), g = l.find(i => i.id.startsWith('good:'))!, run = makeRunner(); run(l); const s = d.scores.find((x: any) => g.id.startsWith('good:' + x.id)); s.gross += 4
    const now = tickerItems(again(), r, '2027-01-16'); expect(now.some(i => i.id === g.id)).toBe(false); for (let i = 0; i < 150; i++) expect(text(run(now)!)).not.toBe(text(g))
  })
  it('never says the same thing twice running, rests jokes, and lets big news jump in', () => {
    const v = view(true).again(), l = tickerItems(v, v.rounds[2], '2027-01-16'), run = makeRunner(), said: Item[] = []; for (let i = 0; i < 400; i++) said.push(run(l)!)
    said.forEach((x, i) => { if (i) expect(x.id).not.toBe(said[i - 1].id) }); const jokes = new Map<string, number>(); said.forEach((x, i) => { if (x.sort === 'talk') { const p = jokes.get(text(x)); if (p != null) expect(i - p).toBeGreaterThan(60); jokes.set(text(x), i) } }); expect(jokes.size).toBeGreaterThan(0)
    for (const i of l.filter(i => i.sort !== 'talk')) expect(said.some(x => x.id === i.id), text(i)).toBe(true)
    expect(run([...l, { id: 'pin:new', sort: 'break', who: [], parts: [['x', 'white']], rank: 70 }])!.id).toBe('pin:new')
  })
})
