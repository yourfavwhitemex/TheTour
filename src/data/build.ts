import type { CompType, Competition, Course, Entry, Group, Player, Round, RoundPlayer, Score, CtpMark, Tables, TableName, Trip } from '../engine/types'
import { entryId, modules, scopesOf } from '../engine/competitions'
import { playingHandicap, parOf, strokesOnHole } from '../engine/handicap'
import { COURSES } from './courses'
import { computeAll, totalPayouts } from '../engine/competitions'

export const uid = () => { const a = crypto.getRandomValues(new Uint8Array(12)); return Array.from(a, b => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4) }
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L
export const makeCode = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ALPHABET[b % ALPHABET.length]).join('')
export interface Change<T extends TableName = TableName> { table: T; row: Partial<Tables[T]> & { id: string } }
export const CREW: [string, string][] = [['Big Jesse', 'big-jesse'], ['Brandon', 'brandon'], ['Load', 'load'], ['Eric', 'eric'], ['Weezy', 'weezy'], ['Lil Jesse', 'lil-jesse'], ['Max', 'max'], ['Matt', 'matt'], ['Pablo', 'pablo'], ['Jerald', 'jerald'], ['Zach', 'zach'], ['Curtis', 'curtis']]
export interface Pick { name: string; avatar: string }

/** Mix the groups day to day: search for the draw where the fewest pairs ride together twice. */
export function mixGroups(ids: string[], rounds: number, size = 4, seed = 27): string[][][] {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
  const met = new Map<string, number>(), key = (a: string, b: string) => a < b ? a + '|' + b : b + '|' + a, out: string[][][] = []
  const pairs = (g: string[]) => g.flatMap((a, i) => g.slice(i + 1).map(b => key(a, b)))
  for (let r = 0; r < rounds; r++) {
    let best: string[][] = [], cost = Infinity
    for (let t = 0; t < 1500; t++) {
      const p = [...ids]; if (r || t) for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[p[i], p[j]] = [p[j], p[i]] }
      const gs = Array.from({ length: Math.ceil(p.length / size) }, (_, i) => p.slice(i * size, i * size + size))
      const c = gs.flatMap(pairs).reduce((a, k) => a + (met.get(k) ?? 0) ** 2, 0)
      if (c < cost) { cost = c; best = gs; if (!c) break }
    }
    best.flatMap(pairs).forEach(k => met.set(k, (met.get(k) ?? 0) + 1)); out.push(best)
  }
  return out
}
/** Random groups. */
export const randomGroups = (ids: string[], size = 4): string[][] => mixGroups(ids, 1, size, Math.floor(Math.random() * 1e9) + 1)[0]
/** Even groups by handicap: every group's total as close as possible. No handicap yet counts as the average. */
export function balanceGroups(ps: { id: string; hcp: number | null }[], size = 4): string[][] {
  const known = ps.filter(p => p.hcp != null).map(p => p.hcp!), avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0, n = Math.ceil(ps.length / size) || 1
  const v = new Map(ps.map(p => [p.id, p.hcp ?? avg])), s = [...ps].sort((a, b) => v.get(b.id)! - v.get(a.id)! || a.id.localeCompare(b.id)), g: string[][] = Array.from({ length: n }, () => [])
  s.forEach((p, i) => { const r = Math.floor(i / n), c = i % n; g[r % 2 ? n - 1 - c : c].push(p.id) })
  const mean = (x: string[]) => x.reduce((a, id) => a + v.get(id)!, 0) / Math.max(1, x.length), spread = () => { const m = g.map(mean); return Math.max(...m) - Math.min(...m) }
  for (let better = true, guard = 0; better && guard < 60; guard++) { better = false; let best = spread() - 1e-9, mv: number[] | null = null
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let i = 0; i < g[a].length; i++) for (let j = 0; j < g[b].length; j++) { [g[a][i], g[b][j]] = [g[b][j], g[a][i]]; const x = spread(); if (x < best) { best = x; mv = [a, b, i, j] } [g[a][i], g[b][j]] = [g[b][j], g[a][i]] }
    if (mv) { const [a, b, i, j] = mv;[g[a][i], g[b][j]] = [g[b][j], g[a][i]]; better = true } }
  return g
}
export function buildCompetition(trip_id: string, type: CompType, round_ids: string[], sort: number, over: Partial<Competition> = {}): Competition {
  const d = modules[type].defaults
  return { id: uid(), trip_id, type, name: d.name, description: d.description, buyin_cents: d.buyin_cents, scope: d.scope, round_ids, config: structuredClone(d.config), locked: false, sort, ...over }
}
export const buildEntries = (c: Competition, playerIds: string[], scope = c.scope): Entry[] => scopesOf({ ...c, scope }).flatMap(s => playerIds.map(p => ({ id: entryId(c.id, s, p), trip_id: c.trip_id, comp_id: c.id, scope: s, player_id: p, active: true, paid_cents: 0 })))

const DAYS: { key: string; date: string; name: string; times: string[] }[] = [
  { key: 'grass-clippings', date: '2027-01-14', name: 'Thursday', times: ['17:30', '17:40', '17:50'] },
  { key: 'desert-canyon', date: '2027-01-15', name: 'Friday', times: ['08:40', '08:50', '09:00'] },
  { key: 'sunridge-canyon', date: '2027-01-16', name: 'Saturday', times: ['08:22', '08:32', '08:41'] },
  { key: 'southern-dunes', date: '2027-01-17', name: 'Sunday', times: ['08:32', '08:41', '08:50'] },
]
/** The January 2027 trip, ready to go. `sample` adds made-up handicaps and scores so every screen has something in it. */
export function arizonaTrip(sample = false, crew: Pick[] = CREW.map(([name, avatar]) => ({ name, avatar }))): { tripId: string; changes: Change[] } {
  const t = uid(), ch: Change[] = [], put = <T extends TableName>(table: T, row: Tables[T]) => { ch.push({ table, row } as Change) }
  const players: Player[] = crew.map(({ name, avatar }, i) => ({ id: uid(), trip_id: t, name, nickname: '', avatar, handicap_index: sample ? [12.4, 15.1, 18.7, 9.8, 16.2, 21.5, 7.3, 14.9, 11.6, 13.2, 24.8, 28.1][i] : null, hcp_locked: false, role: i === 0 ? 'admin' : 'player', active: true, sort: i }))
  const trip: Trip = { id: t, trip_id: t, name: sample ? 'Sample Trip' : 'Arizona 2027', destination: 'Phoenix & Scottsdale, AZ', start_date: '2027-01-14', end_date: '2027-01-17', cover: 'logo', join_code: makeCode(), invite_token: makeCode(20),
    settings: { allowance: 95, scoring: 'keeper', banker_id: null, allow_self_join: true, ...(sample ? { sample: true } : {}) } }
  put('trips', trip); players.forEach(p => put('players', p))
  const draw = mixGroups(players.map(p => p.id), 4), rounds: Round[] = [], courses: Course[] = [], rps: RoundPlayer[] = []
  DAYS.forEach((d, i) => {
    const c = COURSES.find(c => c.key === d.key)!, cid = uid(), rid = uid()
    const course: Course = { id: cid, trip_id: t, name: c.name, location: c.location, holes: c.holes, tees: c.tees, photo: `art/course/${c.photo}.jpg`, note: c.note }
    const round: Round = { id: rid, trip_id: t, course_id: cid, name: d.name, date: d.date, seq: i, allowance: 95, status: sample && i < 2 ? 'locked' : 'open', status_reason: '' }
    courses.push(course); rounds.push(round); put('courses', course); put('rounds', round)
    draw[i].forEach((_, g) => { const [h, m] = (d.times[g] ?? d.times[d.times.length - 1]).split(':').map(Number), x = h * 60 + m + Math.max(0, g - d.times.length + 1) * 10; put('groups', { id: `${rid}:g${g + 1}`, trip_id: t, round_id: rid, no: g + 1, tee_time: `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`, scorekeeper_id: null } as Group) })
    draw[i].forEach((g, gi) => g.forEach(pid => { const rp: RoundPlayer = { id: `${rid}:${pid}`, trip_id: t, round_id: rid, player_id: pid, group_no: gi + 1, tee_id: c.defaultTee, locked_index: null, approved_by: null, dispute: '' }; rps.push(rp); put('round_players', rp) }))
  })
  const rids = rounds.map(r => r.id)
  const comps = [buildCompetition(t, 'net_tournament', rids, 0), buildCompetition(t, 'closest_pin', rids, 1), buildCompetition(t, 'hardest_hole', rids, 2)]
  comps.forEach(c => { put('competitions', c); buildEntries(c, players.map(p => p.id)).forEach((e, i) => put('entries', sample && (i * 7) % 5 < 3 ? { ...e, paid_cents: c.buyin_cents } : e)) })
  if (sample) {
    const t0 = Date.now(), when = (ri: number, g: number, hi: number) => new Date(t0 - (2 - ri) * 864e5 - ((ri < 2 ? 18 : [11, 9, 8][g - 1] ?? 8) - 1 - hi) * 14 * 60000 - g * 95000).toISOString()
    let s = 9; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
    rounds.slice(0, 3).forEach((r, ri) => {
      const c = courses[ri]
      rps.filter(rp => rp.round_id === r.id).forEach(rp => {
        const p = players.find(p => p.id === rp.player_id)!, tee = c.tees.find(t => t.id === rp.tee_id)!, ph = playingHandicap(p.handicap_index!, tee.slope, tee.rating, parOf(c.holes), 95)
        const last = ri < 2 ? 18 : [11, 9, 8][rp.group_no - 1]
        c.holes.slice(0, last).forEach((h, hi) => { const x = rnd(), g = Math.max(2, h.par + strokesOnHole(ph, h.si) + (x < .22 ? -1 : x < .66 ? 0 : x < .94 ? 1 : 2)); put('scores', { id: `${r.id}:${p.id}:${hi + 1}`, trip_id: t, round_id: r.id, player_id: p.id, hole: hi + 1, gross: g, picked_up: false, putts: rnd() < .13 ? 3 : 2, water: rnd() < .06 ? 1 : null, path: rnd() < .03 ? 1 : null, scored_at: when(ri, rp.group_no, hi) } as Score) })
      })
      c.holes.forEach((h, hi) => {
        if (h.par !== 3 || (ri === 2 && hi > 8) || rnd() < .15) return
        const seen = new Set<string>(); for (let k = 0; k < 2; k++) { const p = players[Math.floor(rnd() * 12)]; if (seen.has(p.id)) continue; seen.add(p.id)
          put('ctp_marks', { id: `${comps[1].id}:${r.id}:${hi + 1}:${p.id}`, trip_id: t, comp_id: comps[1].id, round_id: r.id, hole: hi + 1, player_id: p.id, inches: 24 + Math.floor(rnd() * 260), on_green: true, photo_id: null, marked_at: new Date(Date.parse(when(ri, k + 1, hi)) + 20000).toISOString() } as CtpMark) }
      })
    })
    put('expenses', { id: uid(), trip_id: t, title: 'Airbnb groceries', category: 'food', paid_by: players[3].id, amount_cents: 21840, split: players.map(p => p.id), at: when(0, 1, 0), is_void: false })
    put('expenses', { id: uid(), trip_id: t, title: 'Cooler of beers', category: 'beers', paid_by: players[7].id, amount_cents: 9600, split: players.map(p => p.id), at: when(1, 1, 0), is_void: false })
  }
  if (sample) { // the two finished days are paid out, so the money badges have something real to stand on
    const of = (n: TableName) => ch.filter(c => c.table === n).map(c => c.row) as any[], d = { trip, players, courses, rounds, groups: of('groups'), round_players: rps, scores: of('scores'), competitions: comps, entries: of('entries'), ctp_marks: of('ctp_marks'), results: [], payments: [], expenses: [], audit_log: [] }
    computeAll(d).filter(r => r.ready).forEach(r => { const day = rounds.findIndex(x => x.id === r.scope); put('results', { id: `${r.comp.id}:${r.scope}`, trip_id: t, comp_id: r.comp.id, scope: r.scope, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '', updated_at: new Date(Date.now() - (2 - day) * 864e5 + 36e5).toISOString() } as Tables['results']) })
    comps.forEach(c => { c.locked = true })
  }
  return { tripId: t, changes: ch }
}
