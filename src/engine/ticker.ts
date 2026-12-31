/** What the live ticker says. Every line is read off the real cards, marks and pots; nothing is written that isn't already true. */
import type { TripView } from '../store/store'
import type { Round } from './types'
import type { Kind, StoryEvent } from './story'
import { list } from './story'
import { toPar } from './competitions'
import { fmtFeet, fmtMoney } from './money'

export type Tone = 'white' | 'gold' | 'up' | 'down' | 'dim'
export interface Item { id: string; sort: 'break' | 'fact' | 'seat' | 'talk'; who: string[]; parts: [string, Tone][]; rank: number; mark?: string }
const tone = (n: number): Tone => n < 0 ? 'up' : n > 0 ? 'down' : 'white', clock = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')}` }
/** Lines that only hold until his next hole. */
const NOW = new Set<Kind>(['cold', 'hot', 'experience', 'climb', 'tumble']), TALKS = new Set<Kind>(['cold', 'hot', 'experience', 'climb', 'tumble', 'check_on', 'bounce', 'giveback', 'water', 'path', 'three_putt', 'four_putt'])

export function tickerItems(v: TripView, r: Round | undefined, today: string, now = Date.now()): Item[] {
  const out: Item[] = [], N = (id: string) => { const p = v.player(id); return p ? p.nickname || p.name : 'Someone' }, add = (sort: Item['sort'], id: string, who: string[], parts: Item['parts'], rank = 0, mark?: string) => { out.push({ id, sort, who, parts, rank, mark }) }
  if (v.trip.settings.sample) add('fact', 'sample', [], [['Sample trip, made-up scores', 'white']], 50)
  if (!r) return out.length ? out : [{ id: 'none', sort: 'fact', who: [], parts: [['No rounds set up yet', 'white']], rank: 0 }]
  const course = v.courses.find(c => c.id === r.course_id), groups = v.groups.filter(g => g.round_id === r.id), cards = v.players.flatMap(p => { const c = v.cards.get(`${r.id}:${p.id}`); return c ? [c] : [] }), on = cards.filter(c => c.thru > 0)
  const games = v.results_live.filter(x => x.scope === r.id || (x.scope === 'trip' && x.rounds.some(y => y.id === r.id)))
  if (!on.length) {
    const days = Math.round((Date.parse(r.date + 'T12:00') - Date.parse(today + 'T12:00')) / 864e5)
    if (course) add('fact', 'next', [], [[`${r.name} at ${course.name}`, 'white']], 40)
    if (days > 0) add('fact', 'days', [], [[`${days} ${days === 1 ? 'day' : 'days'} to the first tee`, 'gold']], 30)
    for (const g of groups) { const ps = v.round_players.filter(x => x.round_id === r.id && x.group_no === g.no).map(x => x.player_id); if (ps.length) add('seat', 'tee:' + g.id, [ps[0]], [[clock(g.tee_time) + ' ', 'gold'], [list(ps.map(N)), 'white']]) }
    for (const g of games) if (g.pool > 0) add('fact', 'pot:' + g.comp.id + g.scope, [], [[g.comp.name + ' pot ', 'white'], [fmtMoney(g.pool), 'gold']], 10)
    const over = v.events.filter(e => e.kind === 'round_in').slice(-1)[0]; if (over) add('fact', over.id, over.who, [[`${list(over.who.map(N))} won ${over.round.name} `, 'white'], [over.f.s ?? '', 'white']], 20)
    return out
  }
  // ---- where everyone stands, net when handicaps are in
  const net = on.every(c => c.netToPar != null), val = (c: typeof on[number]) => net ? c.netToPar! : c.grossToPar, seats = [...on].sort((a, b) => val(a) - val(b)), rank = (c: typeof on[number]) => seats.findIndex(x => val(x) === val(c)) + 1, tied = (c: typeof on[number]) => seats.filter(x => val(x) === val(c)).length > 1
  add('fact', 'head', [], [[`${r.name}, ${net ? 'net' : 'gross'} to par`, 'white']], 45)
  for (const c of seats) add('seat', 'seat:' + c.playerId, [c.playerId], [[`${tied(c) ? 'T' : ''}${rank(c)} `, 'dim'], [N(c.playerId) + ' ', 'white'], [toPar(val(c)), tone(val(c))], [c.complete ? ' final' : ` thru ${c.thru}`, 'dim']])
  // ---- foursomes
  const four = groups.map(g => { const ids = v.round_players.filter(x => x.round_id === r.id && x.group_no === g.no).map(x => x.player_id), cs = on.filter(c => ids.includes(c.playerId)); return { g, size: ids.filter(i => v.player(i)).length, cs, sum: cs.reduce((a, c) => a + val(c), 0), low: cs.length ? Math.min(...cs.map(c => c.thru)) : 0 } }).filter(x => x.size > 0)
  const full = four.filter(x => x.cs.length === x.size && x.size === Math.max(...four.map(y => y.size))).sort((a, b) => a.sum - b.sum)
  if (full.length > 1) { const by = full[1].sum - full[0].sum; add('fact', 'four', [], by ? [[`${clock(full[0].g.tee_time)} group leads the foursomes by `, 'white'], [String(by), 'gold'], [' at ', 'white'], [toPar(full[0].sum), tone(full[0].sum)]] : [['Top foursomes tied at ', 'white'], [toPar(full[0].sum), tone(full[0].sum)]], 28) }
  for (const x of four) add('fact', 'prog:' + x.g.id, [], [[`${clock(x.g.tee_time)} group `, 'white'], [!x.cs.length ? 'yet to tee off' : x.cs.length === x.size && x.cs.every(c => c.complete) ? 'finished' : `through ${x.cs.length < x.size ? 0 : x.low}`, 'dim'], ...(x.cs.length === x.size ? [[' ' + toPar(x.sum), tone(x.sum)] as [string, Tone]] : [])], 5)
  // ---- the latest good and bad holes
  const done = v.scores.filter(s => s.round_id === r.id && s.gross != null && v.player(s.player_id)).map(s => { const c = v.cards.get(`${r.id}:${s.player_id}`); return { s, h: c?.holes[s.hole - 1], at: s.scored_at ? Date.parse(s.scored_at) : 0 } }).filter(x => x.h).sort((a, b) => b.at - a.at || b.s.hole - a.s.hole)
  const last = new Map<string, number>(); for (const x of done) if (!last.has(x.s.player_id)) last.set(x.s.player_id, x.at)
  const good = done.filter(x => !x.h!.pickedUp && x.h!.gross! < x.h!.par).slice(0, 5), bad = done.filter(x => !x.h!.pickedUp && x.h!.gross! - x.h!.par >= 2).slice(0, 4)
  for (const x of good) { const d = x.h!.gross! - x.h!.par, just = now - x.at < 12e5 && x.at <= now + 6e4 ? 'just ' : '', ace = x.h!.gross === 1, big = ace || d <= -2; add(big ? 'break' : 'fact', 'good:' + x.s.id + x.h!.gross, [x.s.player_id], [[N(x.s.player_id) + ' ', 'white'], [`${just}${ace ? 'aced' : d <= -3 ? 'made albatross on' : d === -2 ? 'eagled' : 'birdied'} #${x.s.hole}`, 'up']], big ? 90 : 60) }
  for (const x of bad) { const d = x.h!.gross! - x.h!.par; add('fact', 'bad:' + x.s.id + x.h!.gross, [x.s.player_id], [[N(x.s.player_id) + ' ', 'white'], [`${d === 2 ? 'double bogey' : d === 3 ? 'triple bogey' : `made ${x.h!.gross}`} on #${x.s.hole}`, 'down']], d > 2 ? 38 : 25) }
  // ---- lead changes: only the latest one, and only while he still has it
  const lead = v.events.filter(e => e.kind === 'lead' && e.round.id === r.id).slice(-1)[0], race = games.find(g => g.comp.type === 'net_tournament'), first = race?.lines.filter(l => l.rank === 1).map(l => l.playerId)
  if (lead && (first ? first.includes(lead.who[0]) : rank(on.find(c => c.playerId === lead.who[0])!) === 1)) add('break', lead.id, lead.who, [[N(lead.who[0]) + ' ', 'white'], ['took the lead', 'gold'], ...(lead.other ? [[` from ${N(lead.other)}`, 'white'] as [string, Tone]] : [])], 85)
  // ---- games and money
  for (const g of games) for (const p of g.prizes) if (p.round.id === r.id && p.winners.length) {
    const who = list(p.winners.map(N)), many = p.winners.length > 1, won = p.state === 'won'
    if (g.comp.type === 'closest_pin') add('break', `pin:${p.key}:${p.winners.join()}:${p.marks[0].inches}`, p.winners, [[who + ' ', 'white'], [`${won ? many ? 'win' : 'wins' : many ? 'lead' : 'leads'} CTP #${p.hole} at `, 'white'], [fmtFeet(p.marks[0].inches!), 'white'], [' ' + fmtMoney(p.cents), 'gold']], 70, g.comp.id + p.key)
    else add(won ? 'break' : 'fact', `hard:${g.comp.id}${p.key}:${p.state}:${p.winners.join()}:${p.label}`, p.winners, [[`Hardest hole #${p.hole} `, 'white'], [`${who} ${won ? many ? 'split it' : 'wins it' : many ? 'lead' : 'leads'} with ${p.label.split(' ')[0]} `, 'white'], [fmtMoney(p.cents), 'gold']], 55)
  }
  const cash = new Map<string, number>(); for (const g of games) if (g.scope === r.id) for (const [id, c] of Object.entries(g.payouts)) cash.set(id, (cash.get(id) ?? 0) + c)
  const final = games.filter(g => g.scope === r.id).every(g => g.final)
  for (const [id, c] of [...cash].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4)) add('fact', 'cash:' + id, [id], [[N(id) + ' ', 'white'], [final ? 'won ' : 'projected ', 'white'], [fmtMoney(c), 'gold']], 35)
  // ---- commentary, from the same engine as the feed, and only while it is still true
  if (v.trash) { const seen = new Set<string>(); for (const e of [...v.events].reverse()) { if (seen.size >= 9) break; if (e.round.id !== r.id || !TALKS.has(e.kind)) continue; if (NOW.has(e.kind) && Date.parse(e.at ?? '') !== last.get(e.who[0])) continue; const k = e.kind + e.who[0]; if (seen.has(k)) continue; seen.add(k); add('talk', 'talk:' + e.id, e.who, [[v.line(e as StoryEvent), 'white']], e.loud) } }
  return out
}

/** Hands out one item at a time, forever. New big news jumps the line, standings come in threes, and a joke rests for four laps after it is told. */
export function makeRunner() {
  let q: string[] = [], lap = 0, prev = '', news: Set<string> | null = null; const told = new Map<string, number>()
  const build = (pool: Item[]) => {
    lap++; const facts = pool.filter(i => i.sort === 'fact' || i.sort === 'break').sort((a, b) => b.rank - a.rank), seats = pool.filter(i => i.sort === 'seat'), text = (i: Item) => i.parts.map(p => p[0]).join(''), used = new Set<string>()
    const talk = pool.filter(i => i.sort === 'talk' && lap - (told.get(text(i)) ?? -9) > 4 && !used.has(i.who[0]) && (used.add(i.who[0]), true)).slice(0, 3); talk.forEach(i => told.set(text(i), lap))
    const out: string[] = [], head = facts.filter(f => f.id === 'sample' || f.id === 'head'), rest = facts.filter(f => !head.includes(f)); out.push(...head.map(i => i.id)); const beats = Math.max(1, Math.ceil(seats.length / 3)), per = Math.ceil(rest.length / beats)
    for (let b = 0; b < beats; b++) { out.push(...seats.slice(b * 3, b * 3 + 3).map(i => i.id), ...rest.slice(b * per, b * per + per).map(i => i.id)); if (talk[b]) out.push(talk[b].id) }
    talk.slice(beats).forEach(i => out.push(i.id)); q = out
  }
  return (pool: Item[]): Item | null => {
    if (!pool.length) return null
    const at = new Map(pool.map(i => [i.id, i])), big = pool.filter(i => i.sort === 'break')
    if (!news) news = new Set(big.map(i => i.id))
    const fresh = big.filter(i => !news!.has(i.id)).sort((a, b) => b.rank - a.rank)[0]
    if (fresh) { news.add(fresh.id); q = q.filter(x => x !== fresh.id); prev = fresh.id; return fresh }
    for (let n = 0; n < 200; n++) { if (!q.length) build(pool); const id = q.shift()!, i = at.get(id); if (i && (id !== prev || pool.length === 1)) { prev = id; return i } }
    return pool[0]
  }
}
