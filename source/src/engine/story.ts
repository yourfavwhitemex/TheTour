/**
 * Reads the scores back in the order they were entered and works out what happened.
 * Nothing here is random or remembered: the same card always gives the same feed, badges and recap,
 * on every phone, and correcting a score corrects the story.
 */
import type { Round, Score, TripData } from './types'
import { toPar, totalPayouts, type ScopeResult } from './competitions'
import type { Card, CardHole } from './handicap'
import { fmtFeet, fmtMoney, rankLow } from './money'

export type Mood = 'idle' | 'pump' | 'cheer' | 'shock' | 'sad'
export type Kind = 'ace' | 'eagle' | 'birdie' | 'first_blood' | 'bounce' | 'giveback' | 'blowup' | 'check_on' | 'cold' | 'hot' | 'three_putt' | 'four_putt' | 'water' | 'path' | 'pickup'
  | 'lead' | 'climb' | 'tumble' | 'experience' | 'signs' | 'round_in' | 'hardest' | 'pin_first' | 'pin_steal' | 'pin_tie' | 'paid' | 'donate'
export interface StoryEvent { id: string; at: string | null; kind: Kind; who: string[]; other?: string; round: Round; hole?: number; f: Record<string, string>; loud: 0 | 1 | 2; fun: number; mood: Mood; big?: boolean }
type Names = (id: string) => string

// ---------- words ----------
/** {n} the player, {o} the other player, {h} the hole. Scores and money only: nobody's looks, life or luck off the course. */
const TALK: Record<Kind, string[]> = {
  ace: ['{n} made a hole in one on {h}. Drinks are on {n}.', 'ONE. {n} aced {h}. Nobody will hear about anything else for ten years.'],
  eagle: ['{n} eagled {h}. Somebody check the handicap.', '{n} with an eagle on {h}. Act like you’ve been there. {n} will not.', 'Eagle for {n} on {h}. The group chat is ruined.', '{n} just eagled {h} and is already telling the story wrong.'],
  birdie: ['{n} birdied {h}. Everyone pretend to be happy.', 'Birdie for {n} on {h}. The walk to the next tee just got longer.', '{n} birdies {h}. That one’s getting mentioned at dinner.', '{n} made birdie on {h} and suddenly has advice for everyone.', 'Circle on the card for {n} on {h}. Frame it.', '{n} birdied {h}. Even a broken clock.', '{h} belongs to {n}. Birdie.'],
  first_blood: ['First blood. {n} has the first birdie of the trip, on {h}.', '{n} draws first blood with a birdie on {h}.'],
  bounce: ['{n} goes from disaster to birdie on {h}. Make it make sense.', 'Birdie on {h} right after that mess. {n} has no memory.', '{n} answers with a birdie on {h}. Annoying, honestly.'],
  giveback: ['{n} gave the birdie right back on {h}. Easy come.', 'One birdie was enough for {n}. {h} took it back.', '{n} followed a birdie with a {s} on {h}. Balance.'],
  blowup: ['{n} has officially entered damage control.', '{n} made a {s} on {h}. We’re not going to talk about it. Yes we are.', 'A {s} for {n} on {h}. The pencil has feelings too.', '{h} got {n} for a {s}.', '{n} took the scenic route on {h}. {s}.', '{n} wrote down a {s} on {h}. Counted twice to be sure.', '{h} was a long conversation for {n}. {s}.', 'That’s a {s} for {n}. Next hole starts at zero, technically.'],
  check_on: ['Someone check on {n}.', '{n} again. {s} on {h}. Give the man some space.', 'Another one for {n}. {s} on {h}.', '{n} is being tested today. {s} on {h}.', 'Nobody say anything to {n} until the turn.'],
  cold: ['{n} has made three rough ones in a row. Thoughts and prayers.', 'Three straight for {n}, and not the good kind.', '{n} is lost. The cart is fine. The golf is not.'],
  hot: ['{n} is on a heater. Three straight under net par.', 'Three in a row for {n}. Somebody talk to him in his backswing.', '{n} is cooking. Do not make eye contact.'],
  three_putt: ['{n} three-putted {h}. The hole did not move.', 'Three putts for {n} on {h}. Two too many.', '{n} on {h}: putt, putt, putt.', '{n} reached the green on {h} and then set up camp.'],
  four_putt: ['{n} needed {p} putts on {h}. {p}.', '{p} putts for {n} on {h}. Try the driver.', '{n} with {p} putts on {h}. The flag got tired of standing.'],
  water: ['{n} fed the lake on {h}.', 'Splash. {n} on {h}.', '{n} donated a ball to the fish on {h}.', '{n} found water on {h}. In a desert.'],
  path: ['{n} took the cart path on {h}. Cart path only, they said.', 'Cart path bounce for {n} on {h}. Counts the same.', '{n} hit concrete on {h}. Drew it up that way.'],
  pickup: ['{n} picked up on {h}. Some holes aren’t for everybody.', '{n} put {h} in his pocket.', '{n} and {h} agreed to see other people.'],
  lead: ['{n} just took the lead. Unfortunately.', '{n} is in first. Check the math.', 'New leader: {n}. We’re all adjusting.', '{n} leads at {s}. Enjoy it, there’s golf left.', '{n} moves into first. {o} would like a word.', 'Somehow {n} is winning this.'],
  climb: ['{n} jumped {c} spots to {r}. Where was this earlier?', '{n} is up {c} places to {r}. Somebody woke up.', 'Here comes {n}. Up {c} to {r}.'],
  tumble: ['{n} dropped {c} spots on one hole. Now {r}.', '{n} is falling. {c} places, now {r}.', 'Down {c} goes {n}, to {r}. Watch your heads.'],
  experience: ['{n} is now playing for the experience.', '{n} is {c} back. The scenery is beautiful.', '{n} has a great view of everyone ahead of him.', 'At {c} back, {n} is here for the fellowship.'],
  signs: ['{n} signs for {g}. {s} net.', '{n} is in the house with {g}.', '{n} posts {g}. Pencil down.'],
  round_in: ['{n} wins {d}. We’ll be hearing about it all night.', '{d} goes to {n} at {s}. Congratulations, reluctantly.', 'That’s a wrap on {d}. {n} was the best of us.'],
  hardest: ['{n} beat the hardest hole with {s} and takes {m}.', 'Hardest hole on the course, and {n} made it look easy. {m}.'],
  pin_first: ['{n} is on the board on {h}: {s}.', '{n} set the mark on {h} at {s}. Come get it.'],
  pin_steal: ['{n} just stole closest to the pin from {o} on {h}. {s}.', '{s} for {n} on {h}. Sorry, {o}.', '{o} was already spending that. {n} is inside on {h} at {s}.', '{n} knocked {o} off {h}. {s}.'],
  pin_tie: ['{n} and {o} are tied on {h} at {s}. Get the tape measure.'],
  paid: ['{n} just got paid. {m} from {g}.', '{m} to {n} for {g}. Remember his face at dinner.', '{n} takes {m} from {g}. The boys send their regards.'],
  donate: ['{n} just donated another {m} to the boys.', '{n} contributed {m} to a good cause: everyone else.', 'A generous {m} from {n}. The boys say thanks.'],
}
const PLAIN: Record<Kind, string> = {
  ace: '{n} made a hole in one on {h}.', eagle: '{n} made eagle on {h}.', birdie: '{n} made birdie on {h}.', first_blood: '{n} made the first birdie of the trip, on {h}.', bounce: '{n} bounced back with a birdie on {h}.', giveback: '{n} made {s} on {h} after a birdie.',
  blowup: '{n} made {s} on {h}.', check_on: '{n} made {s} on {h}.', cold: '{n} has had three tough holes in a row.', hot: '{n} is under net par three holes running.', three_putt: '{n} took three putts on {h}.', four_putt: '{n} took {p} putts on {h}.', water: '{n} found water on {h}.', path: '{n} hit the cart path on {h}.', pickup: '{n} picked up on {h}.',
  lead: '{n} takes the lead at {s}.', climb: '{n} is up {c} places to {r}.', tumble: '{n} is down {c} places to {r}.', experience: '{n} is {c} shots back.', signs: '{n} finished with {g}.', round_in: '{n} wins {d} at {s}.', hardest: '{n} wins the hardest hole with {s}, {m}.',
  pin_first: '{n} is closest on {h} at {s}.', pin_steal: '{n} takes closest to the pin on {h} at {s}.', pin_tie: '{n} and {o} are tied on {h} at {s}.', paid: '{n} won {m} from {g}.', donate: '{n} lost {m} in {g}.',
}
export const QUIET_KINDS = new Set<Kind>(['cold', 'check_on', 'experience', 'donate', 'three_putt', 'four_putt', 'water', 'path', 'pickup', 'giveback', 'blowup', 'tumble'])
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; return Math.imul(h, 0x5bd1e995) >>> 0 }
export const list = (n: string[]) => n.length < 2 ? n[0] ?? '' : n.length > 4 ? `${n.length} players` : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`
/** Same event, same line, on every phone. With trash talk off you get the plain fact. */
export function say(e: StoryEvent, name: Names, trash: boolean): string {
  const pool = trash ? TALK[e.kind] : [PLAIN[e.kind]], ok = pool.filter(t => (!t.includes('{o}') || e.other) && (e.who.length < 2 || !/\b(his|him|himself)\b/.test(t))), t = ok.length ? ok[(hash(e.kind + e.who[0]) + (e.hole ?? hash(e.id))) % ok.length] : PLAIN[e.kind]
  const v: Record<string, string> = { ...e.f, n: list(e.who.map(name)), o: e.other ? name(e.other) : '', h: e.hole ? `hole ${e.hole}` : '' }
  const many = e.who.length > 1, t2 = many ? t.replace(/(\{n\}(?: just)?|and) (takes|wins|leads|moves)\b/g, (_, a, w) => `${a} ${w.slice(0, -1)}`).replace(/\{n\} (is|was)\b/g, (_, w) => `{n} ${w === 'is' ? 'are' : 'were'}`) : t
  const out = t2.replace(/\{(\w)\}/g, (_, k) => v[k] ?? ''); return out[0].toUpperCase() + out.slice(1)
}
const place = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
export { place }

// ---------- what happened ----------
export interface Story { events: StoryEvent[]; badges: Badge[]; name: Names }
interface Seat { val: number; thru: number }
export function buildEvents(d: TripData, cards: Map<string, Card>, results: ScopeResult[]): StoryEvent[] {
  const ev: StoryEvent[] = [], order = new Map(d.players.map(p => [p.id, p.sort])), rounds = new Map(d.rounds.map(r => [r.id, r]))
  const played = d.scores.filter(s => s.gross != null && rounds.has(s.round_id) && order.has(s.player_id) && cards.has(`${s.round_id}:${s.player_id}`)).sort((a, b) => key(a).localeCompare(key(b)))
  function key(s: Score) { return `${s.scored_at ? new Date(s.scored_at).toISOString() : rounds.get(s.round_id)!.date + 'T00'}|${String(rounds.get(s.round_id)!.seq).padStart(3, '0')}|${String(s.hole).padStart(2, '0')}|${String(order.get(s.player_id)).padStart(3, '0')}` }
  const run = new Map<string, { nets: number[]; gross: number[]; bad: number; cold: boolean; hot: boolean; exp: boolean; total: number }>(), seats = new Map<string, Map<string, Seat>>(), lead = new Map<string, string>(), blood = { done: false }
  /** The race that matters: the round's own tournament, or the trip-long one if that is how it is set up. */
  const raceOf = new Map<string, { id: string; in: Set<string> }>()
  for (const r of d.rounds) { const t = results.find(x => x.comp.type === 'net_tournament' && x.scope === r.id) ?? results.find(x => x.comp.type === 'net_tournament' && x.rounds.some(y => y.id === r.id)); raceOf.set(r.id, { id: t ? `${t.comp.id}:${t.scope}` : r.id, in: new Set(t ? t.entrants : d.players.map(p => p.id)) }) }
  const left = new Map(d.rounds.map(r => [r.id, d.round_players.filter(x => x.round_id === r.id && order.has(x.player_id)).length * 18])), hard = new Map<string, number>()
  const anyHcp = (r: string) => [...cards.values()].some(c => c.round.id === r && c.playingHcp != null)
  for (const s of played) {
    const c = cards.get(`${s.round_id}:${s.player_id}`)!, h = c.holes[s.hole - 1], round = c.round, id = s.player_id, dg = h.gross! - h.par, dn = (h.net ?? h.gross!) - h.par, k = `${round.id}:${id}`, st = run.get(k) ?? { nets: [], gross: [], bad: 0, cold: false, hot: false, exp: false, total: 0 }
    run.set(k, st); const at = s.scored_at ?? null, prev = st.gross[st.gross.length - 1]
    const push = (kind: Kind, o: Partial<StoryEvent> = {}) => ev.push({ id: `${kind}:${s.id}`, at, kind, who: [id], round, hole: h.hole, f: { s: String(h.gross), ...o.f }, loud: 1, fun: 0, mood: 'idle', ...(({ f: _f, ...x }) => x)(o) })
    if (h.pickedUp) push('pickup', { mood: 'sad', loud: 0, fun: 2 })
    else if (h.gross === 1) push('ace', { mood: 'cheer', loud: 2, big: true, fun: 3 })
    else if (dg <= -2) push('eagle', { mood: 'cheer', loud: 2, big: true })
    else if (dg === -1) push(!blood.done ? 'first_blood' : prev >= 2 ? 'bounce' : 'birdie', { mood: 'pump', loud: 2, fun: prev >= 3 ? 5 + prev : 0 })
    else if (dn >= 3 || (h.net == null && dg >= 4)) { st.bad++; push(prev === -1 ? 'giveback' : st.bad > 1 ? 'check_on' : 'blowup', { mood: 'shock', loud: st.bad > 1 ? 2 : 1, fun: dg + (prev === -1 ? 4 : 0) }) }
    if (!h.pickedUp && dg < 0) blood.done = true
    if (s.putts != null && s.putts >= 4) push('four_putt', { f: { p: String(s.putts) }, mood: 'shock', loud: 2, fun: s.putts * 2 }); else if (s.putts === 3) push('three_putt', { mood: 'sad', loud: 0, fun: 2 })
    if (s.water) push('water', { mood: 'sad', loud: s.water > 1 ? 2 : 1, fun: 2 + s.water * 3 })
    if (s.path) push('path', { mood: 'shock', loud: 1, fun: 3 + s.path * 2 })
    st.nets.push(dn); st.gross.push(dg); st.total += dn
    const last3 = st.nets.slice(-3)
    if (last3.length === 3 && last3.every(n => n >= 2)) { if (!st.cold) push('cold', { mood: 'sad', loud: 1, fun: 6 }); st.cold = true } else st.cold = false
    if (last3.length === 3 && last3.every(n => n < 0)) { if (!st.hot) push('hot', { mood: 'pump', loud: 2 }); st.hot = true } else st.hot = false
    // the race
    const race = raceOf.get(round.id)!
    if (race.in.has(id) && (h.net != null || !anyHcp(round.id))) {
      const seat = seats.get(race.id) ?? new Map<string, Seat>(); seats.set(race.id, seat)
      const table = () => rankLow([...seat].filter(x => x[1].thru >= 3), x => x[1].val), was = table().find(x => x.item[0] === id)
      const me = seat.get(id) ?? { val: 0, thru: 0 }; seat.set(id, { val: me.val + dn, thru: me.thru + 1 })
      const now = table(), mine = now.find(x => x.item[0] === id), first = now.filter(x => x.rank === 1)
      if (now.length >= 4 && first.length === 1) { const L = first[0].item[0], old = lead.get(race.id); if (old !== L) { lead.set(race.id, L); ev.push({ id: `lead:${s.id}`, at, kind: 'lead', who: [L], other: old, round, f: { s: toPar(first[0].item[1].val) }, loud: 2, fun: 0, mood: 'cheer', big: true }) } }
      if (was && mine && now.length >= 6 && mine.rank !== 1) { const c2 = was.rank - mine.rank; if (c2 >= 3 || (c2 <= -3 && dn >= 2)) push(c2 > 0 ? 'climb' : 'tumble', { hole: undefined, f: { c: String(Math.abs(c2)), r: (mine.tied ? 'tied for ' : '') + place(mine.rank) }, mood: c2 > 0 ? 'pump' : 'sad', loud: 1, fun: c2 < 0 ? Math.min(6, dn) + Math.min(3, -c2 / 3) : 0 }) }
      if (mine && !st.exp && now.length >= 6 && st.nets.length >= 9 && mine.rank === now.length && !mine.tied) { const back = mine.item[1].val - now[0].item[1].val; if (back >= 10) { st.exp = true; push('experience', { hole: undefined, f: { c: String(back) }, mood: 'sad', fun: 4 }) } }
    }
    if (st.nets.length === 18) push('signs', { hole: undefined, f: { g: String(c.gross), s: c.net != null ? String(c.net) : String(c.gross) }, loud: 0, mood: c.netToPar != null && c.netToPar <= 0 ? 'pump' : 'idle' })
    if (h.si === 1) { const n = (hard.get(round.id) ?? 0) + 1; hard.set(round.id, n); for (const r of results.filter(r => r.comp.type === 'hardest_hole')) { const p = r.prizes.find(p => p.round.id === round.id); if (p?.winners.length && p.state === 'won' && n === played.filter(x => x.round_id === round.id && x.hole === s.hole).length) ev.push({ id: `hardest:${r.comp.id}:${round.id}`, at, kind: 'hardest', who: p.winners, round, hole: p.hole, f: { s: p.label, m: p.winners.length > 1 ? `${fmtMoney(Math.floor(p.cents / p.winners.length))} each` : fmtMoney(p.cents) }, loud: 2, fun: 0, mood: 'cheer' }) } }
    const n = left.get(round.id)! - 1; left.set(round.id, n)
    if (n === 0) { const w = roundWinners(cards, d, round); if (w) ev.push({ id: `round_in:${round.id}`, at, kind: 'round_in', who: w.ids, round, f: { d: round.name, s: w.text }, loud: 2, fun: 0, mood: 'cheer', big: true }) }
  }
  for (const c of d.competitions.filter(c => c.type === 'closest_pin')) for (const r of d.rounds) {
    const best = new Map<number, { p: string; i: number }>(), holes = new Set(results.filter(x => x.comp.id === c.id).flatMap(x => x.prizes.filter(p => p.round.id === r.id).map(p => p.hole))), into = new Map(results.filter(x => x.comp.id === c.id && x.rounds.some(y => y.id === r.id)).map(x => [x.scope, new Set(x.entrants)]))
    for (const m of d.ctp_marks.filter(m => m.comp_id === c.id && m.round_id === r.id && holes.has(m.hole) && m.on_green && m.inches != null && [...into.values()].some(s => s.has(m.player_id))).sort((a, b) => a.marked_at.localeCompare(b.marked_at))) {
      const b = best.get(m.hole); if (b && b.i < m.inches!) continue
      const kind: Kind = !b ? 'pin_first' : b.i === m.inches ? 'pin_tie' : 'pin_steal'; if (!b || b.i > m.inches!) best.set(m.hole, { p: m.player_id, i: m.inches! })
      ev.push({ id: `${kind}:${m.id}`, at: m.marked_at, kind, who: [m.player_id], other: b?.p, round: r, hole: m.hole, f: { s: fmtFeet(m.inches!) }, loud: 2, fun: 0, mood: kind === 'pin_steal' ? 'cheer' : 'pump' })
    }
  }
  for (const r of results.filter(r => r.final)) {
    const saved = d.results.find(x => x.comp_id === r.comp.id && x.scope === r.scope), pay = totalPayouts(r), at = saved?.updated_at ?? null, top = Object.entries(pay).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), round = r.rounds[r.rounds.length - 1]
    if (!round || !top.length || top[0][1] <= r.comp.buyin_cents) continue
    const who = top.filter(t => t[1] === top[0][1]).map(t => t[0]), g = `${r.comp.name}${r.scope === 'trip' ? '' : `, ${r.label}`}`
    ev.push({ id: `paid:${saved?.id}`, at, kind: 'paid', who, round, f: { m: `${fmtMoney(top[0][1])}${who.length > 1 ? ' each' : ''}`, g }, loud: 2, fun: 0, mood: 'cheer', big: true })
    const zero = r.lines.filter(l => !pay[l.playerId]), poor = zero.filter(l => l.rank != null).pop() ?? zero[hash(`${r.comp.id}${r.scope}`) % Math.max(1, zero.length)]
    if (poor && r.comp.buyin_cents) ev.push({ id: `donate:${saved?.id}`, at, kind: 'donate', who: [poor.playerId], round, f: { m: fmtMoney(r.comp.buyin_cents), g }, loud: 0, fun: 0, mood: 'sad' })
  }
  return ev.map((e, i) => ({ e, i })).sort((a, b) => (a.e.at ? Date.parse(a.e.at) : 0) - (b.e.at ? Date.parse(b.e.at) : 0) || a.i - b.i).map(x => x.e)
}

// ---------- rounds and people ----------
const cardsOf = (cards: Map<string, Card>, d: TripData, round?: Round) => d.players.flatMap(p => (round ? [round] : d.rounds).map(r => cards.get(`${r.id}:${p.id}`)).filter((c): c is Card => !!c && c.thru > 0))
const useNet = (cs: Card[]) => cs.some(c => c.netToPar != null)
export function roundWinners(cards: Map<string, Card>, d: TripData, round: Round): { ids: string[]; text: string; net: boolean } | null {
  const all = cardsOf(cards, d, round).filter(c => c.complete), net = useNet(all), v = (c: Card) => net ? c.netToPar : c.grossToPar, ok = all.filter(c => v(c) != null); if (!ok.length) return null
  const lo = Math.min(...ok.map(c => v(c)!)); return { ids: ok.filter(c => v(c) === lo).map(c => c.playerId), text: `${toPar(lo)}${net ? ' net' : ''}`, net }
}
export interface HoleNote { ids: string[]; hole: number; round: Round; gross: number; par: number }
export interface ReportCard { playerId: string; rank: number | null; tied: boolean; rounds: number; gross: number; net: number | null; toPar: number | null; eagles: number; birdies: number; pars: number; bogeys: number; worse: number; best: HoleNote | null; worst: HoleNote | null; won: number; lost: number; profit: number; moneyFinal: boolean }
const holeNote = (cs: Card[], dir: 1 | -1): HoleNote | null => {
  let b: { c: Card; h: CardHole } | null = null
  for (const c of cs) for (const h of c.holes) if (h.gross != null && !(dir === -1 && h.pickedUp)) { const d = (h.gross - h.par) * dir, x = b && (b.h.gross! - b.h.par) * dir; if (x == null || d < x || (d === x && (dir === 1 ? h.si < b!.h.si : h.gross > b!.h.gross!))) b = { c, h } }
  return b && { ids: [b.c.playerId], hole: b.h.hole, round: b.c.round, gross: b.h.gross!, par: b.h.par }
}
export function reportCards(d: TripData, cards: Map<string, Card>, results: ScopeResult[]): ReportCard[] {
  const final = results.length > 0 && results.every(r => r.final), anyFinal = results.some(r => r.final), used = anyFinal ? results.filter(r => r.final) : results
  const net = useNet([...cards.values()].filter(c => c.thru)), rows = d.players.map((p): ReportCard => {
    const cs = d.rounds.map(r => cards.get(`${r.id}:${p.id}`)).filter((c): c is Card => !!c && c.thru > 0), n = { eagles: 0, birdies: 0, pars: 0, bogeys: 0, worse: 0 }; let won = 0, lost = 0
    cs.forEach(c => c.holes.forEach(h => { if (h.gross == null) return; const x = h.gross - h.par; if (h.pickedUp || x >= 2) n.worse++; else if (x <= -2) n.eagles++; else if (x === -1) n.birdies++; else if (x === 0) n.pars++; else n.bogeys++ }))
    for (const r of used) if (r.entrants.includes(p.id)) { const w = (totalPayouts(r)[p.id] ?? 0) - r.comp.buyin_cents; if (w > 0) won += w; else lost -= w }
    const ok = cs.length > 0 && (!net || cs.every(c => c.netToPar != null))
    return { playerId: p.id, rank: null, tied: false, rounds: cs.filter(c => c.complete).length, gross: cs.reduce((a, c) => a + c.gross, 0), net: ok && net ? cs.reduce((a, c) => a + c.net!, 0) : null, toPar: ok ? cs.reduce((a, c) => a + (net ? c.netToPar! : c.grossToPar), 0) : null, ...n, best: holeNote(cs, 1), worst: holeNote(cs, -1), won, lost, profit: won - lost, moneyFinal: final || anyFinal }
  })
  const done = tripDone(d), full = (r: ReportCard) => !done || d.rounds.every(x => cards.get(`${x.id}:${r.playerId}`)?.complete)
  for (const { item, rank, tied } of rankLow(rows.filter(r => r.toPar != null && full(r)), r => r.toPar!)) { item.rank = rank; item.tied = tied }
  return rows.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))
}
export const tripDone = (d: TripData) => d.rounds.length > 0 && d.rounds.every(r => r.status === 'locked')

export interface Comeback { playerId: string; from: number; to: number; gain: number }
/** Places gained from the halfway point of a round to the finish, among finished cards. */
export function comebacks(cards: Map<string, Card>, d: TripData, round: Round): Comeback[] {
  const cs = cardsOf(cards, d, round).filter(c => c.complete), net = useNet(cs), ok = cs.filter(c => !net || c.netToPar != null); if (ok.length < 4) return []
  const upto = (c: Card, n: number) => c.holes.slice(0, n).reduce((a, h) => a + (net ? h.net! : h.gross!) - h.par, 0), at = (n: number) => new Map(rankLow(ok, c => upto(c, n)).map(x => [x.item.playerId, x.rank])), a = at(9), b = at(18)
  return ok.map(c => ({ playerId: c.playerId, from: a.get(c.playerId)!, to: b.get(c.playerId)!, gain: a.get(c.playerId)! - b.get(c.playerId)! })).sort((x, y) => y.gain - x.gain || x.to - y.to)
}
/** Held the outright lead with three holes to play and did not win. */
export function chokes(cards: Map<string, Card>, d: TripData, round: Round): { playerId: string; finish: number }[] {
  const cs = cardsOf(cards, d, round).filter(c => c.complete), net = useNet(cs), ok = cs.filter(c => !net || c.netToPar != null); if (ok.length < 4) return []
  const upto = (c: Card, n: number) => c.holes.slice(0, n).reduce((a, h) => a + (net ? h.net! : h.gross!) - h.par, 0), at15 = rankLow(ok, c => upto(c, 15)).filter(x => x.rank === 1), end = rankLow(ok, c => upto(c, 18))
  if (at15.length !== 1) return []; const id = at15[0].item.playerId, f = end.find(x => x.item.playerId === id)!; return f.rank > 1 ? [{ playerId: id, finish: f.rank }] : []
}
export const roundSettled = (d: TripData, cards: Map<string, Card>, r: Round) => { const cs = d.round_players.filter(x => x.round_id === r.id && d.players.some(p => p.id === x.player_id)).map(x => cards.get(`${r.id}:${x.player_id}`)); return cs.some(c => c?.complete) && (r.status === 'locked' || cs.every(c => c?.complete)) }

export interface Recap { round: Round | null; title: string; ready: boolean; done: number; total: number; final: boolean; winner: { ids: string[]; text: string } | null; earner: { ids: string[]; cents: number } | null; loser: { ids: string[]; cents: number } | null; moneyFinal: boolean
  best: HoleNote | null; worst: HoleNote | null; birdies: { ids: string[]; n: number } | null; comeback: Comeback | null; moment: StoryEvent | null }
export function buildRecap(d: TripData, cards: Map<string, Card>, results: ScopeResult[], events: StoryEvent[], round: Round | null): Recap {
  const seats = d.round_players.filter(x => (!round || x.round_id === round.id) && d.players.some(p => p.id === x.player_id)).map(x => cards.get(`${x.round_id}:${x.player_id}`)), cs = cardsOf(cards, d, round ?? undefined), done = seats.filter(c => c?.complete).length
  const pots = results.filter(r => round ? r.scope === round.id : true), profit = new Map<string, number>()
  for (const r of pots) { const pay = totalPayouts(r); r.entrants.forEach(id => profit.set(id, (profit.get(id) ?? 0) + (pay[id] ?? 0) - r.comp.buyin_cents)) }
  const vals = [...profit.values()], hi = Math.max(...vals), lo = Math.min(...vals), at = (v: number) => [...profit].filter(x => x[1] === v).map(x => x[0])
  const birds = d.players.map(p => ({ id: p.id, n: cs.filter(c => c.playerId === p.id).reduce((a, c) => a + c.holes.filter(h => h.gross != null && h.gross < h.par && !h.pickedUp).length, 0) })), top = Math.max(0, ...birds.map(b => b.n))
  let winner: Recap['winner'] = null, comeback: Comeback | null = null
  if (round) { winner = roundWinners(cards, d, round); comeback = comebacks(cards, d, round)[0] ?? null }
  else {
    const rc = reportCards(d, cards, results), w = rc.filter(r => r.rank === 1); if (w.length) winner = { ids: w.map(r => r.playerId), text: `${toPar(w[0].toPar)}${w[0].net != null ? ' net' : ''}` }
    const one = d.rounds[0], net = useNet(cs), v = (c: Card | undefined) => c && (net ? c.netToPar : c.grossToPar), start = one ? rankLow(d.players.filter(p => cards.get(`${one.id}:${p.id}`)?.complete && v(cards.get(`${one.id}:${p.id}`)) != null), p => v(cards.get(`${one.id}:${p.id}`))!) : []
    comeback = start.map(s => { const e = rc.find(r => r.playerId === s.item.id)?.rank; return e ? { playerId: s.item.id, from: s.rank, to: e, gain: s.rank - e } : null }).filter((x): x is Comeback => !!x).sort((a, b) => b.gain - a.gain || a.to - b.to)[0] ?? null
  }
  const moment = events.filter(e => e.fun > 0 && (!round || e.round.id === round.id)).sort((a, b) => b.fun - a.fun)[0] ?? null
  return { round, title: round ? round.name : 'The whole trip', done, total: seats.length, ready: round ? roundSettled(d, cards, round) : tripDone(d) && cs.some(c => c.complete), final: round ? round.status === 'locked' : tripDone(d), winner,
    earner: vals.length && hi > 0 ? { ids: at(hi), cents: hi } : null, loser: vals.length && lo < 0 ? { ids: at(lo), cents: lo } : null, moneyFinal: pots.length > 0 && pots.every(r => r.final),
    best: holeNote(cs, 1), worst: holeNote(cs, -1), birdies: top ? { ids: birds.filter(b => b.n === top).map(b => b.id), n: top } : null, comeback: comeback && comeback.gain > 0 ? comeback : null, moment }
}

// ---------- badges ----------
export type BadgeKey = 'first_blood' | 'birdie_machine' | 'sandbagger' | 'three_putt' | 'water_magnet' | 'money_maker' | 'biggest_loser' | 'cart_path' | 'comeback_kid' | 'choke_artist' | 'trip_champion'
/** won = settled for good. holding = leads it right now. open = nothing recorded supports it yet. */
export interface Badge { key: BadgeKey; name: string; icon: string; rule: string; roast: boolean; state: 'won' | 'holding' | 'open'; holders: { id: string; proof: string }[]; need?: string }
export const BADGES: Record<BadgeKey, Pick<Badge, 'name' | 'icon' | 'rule' | 'roast'>> = {
  first_blood: { name: 'First Blood', icon: 'blood', rule: 'First birdie or better of the trip.', roast: false },
  birdie_machine: { name: 'Birdie Machine', icon: 'bird', rule: 'Most birdies or better on the trip, at least 3.', roast: false },
  sandbagger: { name: 'Sandbagger', icon: 'bag', rule: 'Best net round of the trip, at least 5 under.', roast: true },
  three_putt: { name: 'Three-Putt King', icon: 'putt', rule: 'Most three-putts or worse, at least 3.', roast: true },
  water_magnet: { name: 'Water Magnet', icon: 'water', rule: 'Most balls in the water, at least 3.', roast: true },
  money_maker: { name: 'Money Maker', icon: 'money', rule: 'Most profit from finalized games.', roast: false },
  biggest_loser: { name: 'Biggest Loser', icon: 'loser', rule: 'Furthest down from finalized games.', roast: true },
  cart_path: { name: 'Cart Path Legend', icon: 'cart', rule: 'Most cart path bounces, at least 2.', roast: false },
  comeback_kid: { name: 'Comeback Kid', icon: 'comeback', rule: 'Climbed 4 or more places from the turn to the finish.', roast: false },
  choke_artist: { name: 'Choke Artist', icon: 'choke', rule: 'Led outright with three to play and didn’t win.', roast: true },
  trip_champion: { name: 'Trip Champion', icon: 'champ', rule: 'Lowest net score for the whole trip, every round locked.', roast: false },
}
export function buildBadges(d: TripData, cards: Map<string, Card>, results: ScopeResult[], events: StoryEvent[]): Badge[] {
  const over = tripDone(d), won: 'won' | 'holding' = over ? 'won' : 'holding', settled = d.rounds.filter(r => roundSettled(d, cards, r)), out: Badge[] = []
  const put = (key: BadgeKey, state: Badge['state'], holders: Badge['holders'], need?: string) => out.push({ key, ...BADGES[key], state: holders.length ? state : 'open', holders, need: holders.length ? undefined : need })
  const most = (key: BadgeKey, n: (id: string) => number, min: number, unit: string, need: string) => { const v = d.players.map(p => ({ id: p.id, n: n(p.id) })), hi = Math.max(0, ...v.map(x => x.n)); put(key, won, hi >= min ? v.filter(x => x.n === hi).map(x => ({ id: x.id, proof: `${x.n} ${unit}` })) : [], hi ? `Most so far: ${hi}. Takes ${min}.` : need) }
  const extra = (f: (s: Score) => boolean | number | null | undefined) => (id: string) => d.scores.filter(s => s.player_id === id && cards.has(`${s.round_id}:${id}`)).reduce((a, s) => a + Number(f(s) || 0), 0)
  const f = events.find(e => (e.kind === 'first_blood') || ((e.kind === 'eagle' || e.kind === 'ace') && !events.some(x => x.kind === 'first_blood')))
  put('first_blood', 'won', f ? [{ id: f.who[0], proof: `${f.kind === 'first_blood' ? 'Birdie' : f.kind === 'ace' ? 'Hole in one' : 'Eagle'} on hole ${f.hole}, ${f.round.name}` }] : [], 'Waiting for the first birdie.')
  const birds = (id: string) => d.rounds.reduce((a, r) => a + (cards.get(`${r.id}:${id}`)?.holes.filter(h => h.gross != null && h.gross < h.par && !h.pickedUp).length ?? 0), 0)
  most('birdie_machine', birds, 3, 'birdies or better', 'No birdies yet.')
  const bags = settled.flatMap(r => d.players.map(p => cards.get(`${r.id}:${p.id}`)).filter(c => c?.complete && c.netToPar != null && c.netToPar <= -5).map(c => ({ id: c!.playerId, n: c!.netToPar!, name: r.name }))), low = Math.min(0, ...bags.map(b => b.n))
  put('sandbagger', won, bags.filter(b => b.n === low).map(b => ({ id: b.id, proof: `${toPar(b.n)} net, ${b.name}` })), 'Nobody has beaten their handicap by that much.')
  most('three_putt', extra(s => s.putts != null && s.putts >= 3), 3, 'three-putts', 'Tap putts on the scorecard to put this in play.')
  most('water_magnet', extra(s => s.water), 3, 'balls in the water', 'Tap water on the scorecard to put this in play.')
  const fin = results.filter(r => r.final), money = new Map<string, number>(); fin.forEach(r => { const pay = totalPayouts(r); r.entrants.forEach(id => money.set(id, (money.get(id) ?? 0) + (pay[id] ?? 0) - r.comp.buyin_cents)) })
  const vals = [...money.values()], hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), allFin = results.length > 0 && results.every(r => r.final), ms = allFin ? 'won' as const : 'holding' as const
  put('money_maker', ms, hi > 0 ? [...money].filter(x => x[1] === hi).map(x => ({ id: x[0], proof: `${fmtMoney(hi, true)} from final games` })) : [], 'Waiting for the first final payout.')
  put('biggest_loser', ms, lo < 0 ? [...money].filter(x => x[1] === lo).map(x => ({ id: x[0], proof: `${fmtMoney(lo)} from final games` })) : [], 'Waiting for the first final payout.')
  most('cart_path', extra(s => s.path), 2, 'cart path bounces', 'Tap cart path on the scorecard to put this in play.')
  const cb = settled.flatMap(r => comebacks(cards, d, r).filter(c => c.gain >= 4).map(c => ({ c, r }))), g = Math.max(0, ...cb.map(x => x.c.gain))
  put('comeback_kid', won, cb.filter(x => x.c.gain === g).map(x => ({ id: x.c.playerId, proof: `${place(x.c.from)} to ${place(x.c.to)}, ${x.r.name}` })), settled.length ? 'Nobody has climbed 4 places yet.' : 'Decided when a round finishes.')
  put('choke_artist', 'won', settled.flatMap(r => chokes(cards, d, r).map(c => ({ id: c.playerId, proof: `Led after 15, finished ${place(c.finish)}, ${r.name}` }))), settled.length ? 'Every leader has held on so far.' : 'Decided when a round finishes.')
  const rc = over ? reportCards(d, cards, results).filter(r => r.rank === 1 && r.net != null) : []
  put('trip_champion', 'won', rc.map(r => ({ id: r.playerId, proof: `${toPar(r.toPar)} net over ${d.rounds.length} round${d.rounds.length === 1 ? '' : 's'}` })), over ? 'Needs handicaps for a net champion.' : 'Decided when every round is locked.')
  return out
}
/** Everything worth keeping once a trip is over. Names and characters are copied in, so it reads the same years later. */
export function buildArchive(d: TripData, cards: Map<string, Card>, results: ScopeResult[], transfers: { from: string; to: string; cents: number }[]) {
  const events = buildEvents(d, cards, results), who = (id: string) => { const p = d.players.find(p => p.id === id); return { id, name: p ? p.nickname || p.name : 'Player', avatar: p?.avatar ?? 'mystery' } }
  const note = (n: HoleNote | null) => n && { hole: n.hole, round: n.round.name, gross: n.gross, par: n.par }, name = (id: string) => who(id).name, trash = d.trip.settings.trash_talk !== false
  const flat = (r: Recap) => ({ title: r.title, course: r.round ? d.courses.find(c => c.id === r.round!.course_id)?.name ?? '' : '', date: r.round?.date ?? '', winner: r.winner && { names: r.winner.ids.map(name), text: r.winner.text }, earner: r.earner && { names: r.earner.ids.map(name), cents: r.earner.cents }, loser: r.loser && { names: r.loser.ids.map(name), cents: r.loser.cents }, best: r.best && { name: name(r.best.ids[0]), ...note(r.best) }, worst: r.worst && { name: name(r.worst.ids[0]), ...note(r.worst) }, birdies: r.birdies && { names: r.birdies.ids.map(name), n: r.birdies.n }, moment: r.moment && say(r.moment, name, trash) })
  return { v: 1, name: d.trip.name, destination: d.trip.destination, start_date: d.trip.start_date, end_date: d.trip.end_date, cover: d.trip.cover, sample: !!d.trip.settings.sample,
    players: reportCards(d, cards, results).map(r => ({ ...r, ...who(r.playerId), best: note(r.best), worst: note(r.worst), scores: d.rounds.map(x => { const c = cards.get(`${x.id}:${r.playerId}`); return { round: x.name, gross: c?.thru ? c.gross : null, net: c?.thru ? c.net : null, complete: !!c?.complete } }) })),
    rounds: d.rounds.map(r => flat(buildRecap(d, cards, results, events, r))), trip: flat(buildRecap(d, cards, results, events, null)), badges: buildBadges(d, cards, results, events).filter(b => b.holders.length).map(b => ({ key: b.key, name: b.name, icon: b.icon, roast: b.roast, holders: b.holders.map(h => ({ ...who(h.id), proof: h.proof })) })),
    transfers: transfers.map(t => ({ from: name(t.from), to: name(t.to), cents: t.cents })), pot: results.reduce((a, r) => a + r.pool, 0) }
}
export type ArchiveSummary = ReturnType<typeof buildArchive>
