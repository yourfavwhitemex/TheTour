import type { Course, Hole, Player, Round, RoundPlayer, Score, Tee, TripData } from './types'

/** WHS rounding: nearest whole number, with .5 rounded up (so -1.5 becomes -1). */
export const whsRound = (n: number) => { const r = Math.floor(n + 0.5 + 1e-9); return r === 0 ? 0 : r }
export const parOf = (holes: Hole[]) => holes.reduce((a, h) => a + h.par, 0)

/** Handicap Index x (Slope / 113) + (Course Rating - Par), left unrounded. */
export const courseHandicapExact = (index: number, slope: number, rating: number, par: number) =>
  index * (slope / 113) + (rating - par)
export const courseHandicap = (index: number, slope: number, rating: number, par: number) =>
  whsRound(courseHandicapExact(index, slope, rating, par))
/** Allowance applies to the UNROUNDED Course Handicap; round once, at the end. */
export const playingHandicap = (index: number, slope: number, rating: number, par: number, allowance: number) =>
  whsRound(courseHandicapExact(index, slope, rating, par) * (allowance / 100))

/**
 * Strokes on a hole. Positive = received. Negative = given back (plus handicaps give
 * strokes starting at stroke index 18 and working down).
 */
export function strokesOnHole(ph: number, si: number, holes = 18): number {
  if (ph >= 0) return Math.floor(ph / holes) + (si <= ph % holes ? 1 : 0)
  const give = -ph
  const n = Math.floor(give / holes) + (si > holes - (give % holes) ? 1 : 0)
  return n === 0 ? 0 : -n
}
/** Net double bogey: what a picked-up ball is recorded as. */
export const netDoubleBogey = (par: number, strokes: number) => Math.max(1, par + 2 + strokes)

/** A course must have 18 holes and each stroke index exactly once. */
export function courseProblems(c: Pick<Course, 'holes' | 'tees'>): string[] {
  const out: string[] = []
  if (c.holes.length !== 18) out.push('Needs 18 holes')
  const seen = new Set(c.holes.map(h => h.si))
  const missing = c.holes.map((_, i) => i + 1).filter(n => !seen.has(n))
  if (missing.length) out.push(`Stroke index ${missing.slice(0, 4).join(', ')}${missing.length > 4 ? '…' : ''} missing, so another number is used twice`)
  if (c.holes.some(h => !(h.par >= 3 && h.par <= 6))) out.push('Par must be 3 to 6 on every hole')
  if (!c.tees.length) out.push('Add at least one tee box')
  if (c.tees.some(t => !(t.slope >= 55 && t.slope <= 155))) out.push('Slope must be 55 to 155')
  if (c.tees.some(t => !(t.rating > 40 && t.rating < 90))) out.push('Course rating looks wrong')
  return out
}

export interface CardHole { hole: number; par: number; si: number; yards: number | null; strokes: number | null; gross: number | null; net: number | null; pickedUp: boolean }
export interface Card {
  round: Round; course: Course; tee: Tee | undefined; rp: RoundPlayer; playerId: string
  index: number | null; courseHcp: number | null; playingHcp: number | null
  holes: CardHole[]; thru: number; complete: boolean
  gross: number; net: number | null; grossToPar: number; netToPar: number | null
}
/** Build one player's card for one round. Unplayed holes stay null and are never counted. */
export function buildCard(round: Round, course: Course, rp: RoundPlayer, player: Player | undefined, scores: Map<string, Score>): Card {
  const tee = course.tees.find(t => t.id === rp.tee_id) ?? course.tees[0]
  const index = rp.locked_index ?? player?.handicap_index ?? null
  const par = parOf(course.holes)
  const ch = index == null || !tee ? null : courseHandicap(index, tee.slope, tee.rating, par)
  const ph = index == null || !tee ? null : playingHandicap(index, tee.slope, tee.rating, par, round.allowance)
  let thru = 0, gross = 0, net = 0, p = 0
  const holes = course.holes.map((h, i): CardHole => {
    const s = scores.get(`${round.id}:${rp.player_id}:${i + 1}`)
    const g = s && !s.deleted ? s.gross : null
    const st = ph == null ? null : strokesOnHole(ph, h.si, course.holes.length)
    if (g != null) { thru++; gross += g; p += h.par; net += g - (st ?? 0) }
    return { hole: i + 1, par: h.par, si: h.si, yards: tee?.yards[i] ?? null, strokes: st, gross: g, net: g == null || st == null ? null : g - st, pickedUp: !!s?.picked_up && g != null }
  })
  return { round, course, tee, rp, playerId: rp.player_id, index, courseHcp: ch, playingHcp: ph, holes, thru, complete: thru === holes.length,
    gross, net: ph == null ? null : net, grossToPar: gross - p, netToPar: ph == null ? null : net - p }
}
export function buildCards(d: TripData): Map<string, Card> {
  const scores = new Map(d.scores.map(s => [s.id, s])), players = new Map(d.players.map(p => [p.id, p]))
  const courses = new Map(d.courses.map(c => [c.id, c])), rounds = new Map(d.rounds.map(r => [r.id, r]))
  const out = new Map<string, Card>()
  for (const rp of d.round_players) {
    const r = rounds.get(rp.round_id), c = r && courses.get(r.course_id)
    if (r && c) out.set(`${r.id}:${rp.player_id}`, buildCard(r, c, rp, players.get(rp.player_id), scores))
  }
  return out
}
