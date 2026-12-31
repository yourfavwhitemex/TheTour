/** Turning raw phone fixes into a position you can trust. Yardages use `at`: the last fix that passed the checks, never the smoothed drawing position. */
import { bearing, dist, turn, type P } from './geo'
export interface Fix { xy: P; acc: number; at: number; speed?: number | null; heading?: number | null }        // accuracy in yards, speed in yards a second
export type Motion = 'still' | 'walk' | 'cart'
export interface Track { at: P; acc: number; time: number; shown: P; heading: number; motion: Motion; speed: number; odd: number; trail: { p: P; t: number }[] }
const WALK = .55, CART = 3.1, MAX = 16                       // yards a second: standing still under WALK, riding over CART, impossible over MAX
export function step(s: Track | null, f: Fix): Track {
  if (!s) return { at: f.xy, acc: f.acc, time: f.at, shown: f.xy, heading: f.heading ?? 0, motion: 'still', speed: 0, odd: 0, trail: [{ p: f.xy, t: f.at }] }
  if (f.at <= s.time) return s
  const dt = (f.at - s.time) / 1000, d = dist(s.at, f.xy)
  // a jump no cart could make: ignore it, unless three in a row agree that you really are there
  if ((d > MAX * dt + f.acc + s.acc && s.odd < 3) || (f.acc > 65 && f.acc > s.acc * 1.5 && dt < 25)) return { ...s, odd: s.odd + 1 }
  const trail = [...s.trail, { p: f.xy, t: f.at }].filter(x => f.at - x.t <= 9000), a = trail[0], span = (f.at - a.t) / 1000, moved = dist(a.p, f.xy), noise = Math.max(2.2, Math.min(9, f.acc * .55))
  const measured = f.speed != null && f.speed >= 0 ? f.speed : span > 2 ? Math.max(0, moved - noise * .6) / span : s.speed, speed = s.speed * .45 + measured * .55
  const still = moved < noise && speed < WALK * 1.6, motion: Motion = still || speed < WALK ? 'still' : speed > (s.motion === 'cart' ? CART * .75 : CART) ? 'cart' : 'walk'
  const course = f.heading != null && !Number.isNaN(f.heading) && speed > WALK ? f.heading : moved > noise ? bearing(a.p, f.xy) : s.heading
  return { at: f.xy, acc: f.acc, time: f.at, odd: 0, trail, speed, motion, heading: motion === 'still' ? s.heading : (s.heading + turn(s.heading, course) * .6 + 360) % 360, shown: motion === 'still' && dist(s.shown, f.xy) < noise * 1.4 ? s.shown : f.xy }
}
export const quality = (acc: number) => acc <= 6 ? 'good' as const : acc <= 14 ? 'fair' as const : 'weak' as const
/** Which hole you are on. Sticks with the current one until you are clearly on another. */
export function onHole(lines: { n: number; line: P[] }[], p: P, now: number, near: (p: P, l: P[]) => number): number {
  const mine = lines.find(l => l.n === now), here = mine ? near(p, mine.line) : Infinity, next = lines.find(l => l.n === now + 1)
  if (mine && next && dist(p, next.line[0]) < 28 && dist(p, mine.line[mine.line.length - 1]) > 24) return next.n
  if (here < 45) return now
  let best = now, bd = Math.min(here - 18, 70); for (const l of lines) { const d = near(p, l.line); if (d < bd) { bd = d; best = l.n } } return best
}
