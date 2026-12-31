import type { Base } from '../engine/types'
import type { Lie, LL } from './geo'
export const CLUBS: [string, string][] = [['dr', 'Driver'], ['3w', '3 wood'], ['5w', '5 wood'], ['7w', '7 wood'], ['3h', '3 hybrid'], ['4h', '4 hybrid'], ['5h', '5 hybrid'], ['3i', '3 iron'], ['4i', '4 iron'], ['5i', '5 iron'], ['6i', '6 iron'], ['7i', '7 iron'], ['8i', '8 iron'], ['9i', '9 iron'], ['pw', 'Pitching wedge'], ['gw', 'Gap wedge'], ['sw', 'Sand wedge'], ['lw', 'Lob wedge'], ['pt', 'Putter']]
export const clubName = (c: string) => CLUBS.find(x => x[0] === c)?.[1] ?? c
export interface Shot extends Base { round_id: string; player_id: string; hole: number; club: string; from_at: LL; to_at: LL; yards: number; lie: Lie; target: LL | null; hit_at: string }
export interface Bag extends Base { player_id: string; clubs: Record<string, number>; spots: { id: string; course: string; hole: number; at: LL; name: string }[] }
export interface CourseFix extends Base { course: string; edits: any }
export interface Club { id: string; name: string; yards: number; spread: number; side: number; shots: number; source: 'recorded' | 'typed' | 'both' | 'estimate' }
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
/** What each club really does: recorded shots, steadied by the number you typed, with topped and chunked ones left out. */
export function bagStats(bag: Bag | undefined, shots: Shot[]): Club[] {
  const out: Club[] = []
  for (const [id, name] of CLUBS) {
    if (id === 'pt') continue; const typed = bag?.clubs[id] || 0, all = shots.filter(s => s.club === id && s.yards > 5).sort((a, b) => a.hit_at.localeCompare(b.hit_at)).slice(-30).map(s => s.yards)
    if (!all.length && !typed) continue; const sorted = [...all].sort((a, b) => a - b), m = sorted.length ? sorted[Math.floor(sorted.length / 2)] : typed, good = all.filter(y => y > m * .72 && y < m * 1.3), n = good.length, w = typed ? 3 : 0
    const yards = n ? (mean(good) * n + typed * w) / (n + w) : typed || m, sd = n > 2 ? Math.sqrt(mean(good.map(y => (y - mean(good)) ** 2))) : 0
    const side = shots.filter(s => s.club === id && s.target).map(sideMiss).filter((x): x is number => x != null).slice(-20)
    out.push({ id, name, yards: Math.round(yards), spread: Math.round(Math.max(yards * .05, sd || yards * .08)), side: side.length >= 3 ? mean(side) : 0, shots: all.length, source: n && typed ? 'both' : n ? 'recorded' : 'typed' })
  }
  return out.sort((a, b) => b.yards - a.yards)
}
/** Yards right (+) or left (-) of where the shot was aimed. */
export function sideMiss(s: Pick<Shot, 'from_at' | 'to_at' | 'target'>): number | null {
  if (!s.target) return null; const k = Math.cos(s.from_at[0] * Math.PI / 180), X = (p: LL) => [(p[1] - s.from_at[1]) * k * 121740, (p[0] - s.from_at[0]) * 121330], t = X(s.target), b = X(s.to_at), L = Math.hypot(t[0], t[1]); return L < 15 ? null : (b[0] * t[1] - b[1] * t[0]) / L
}
/** Everyday distances, used until a golfer types his own or tracks some shots. */
export const USUAL: Record<string, number> = { dr: 230, '3w': 215, '5w': 200, '4i': 180, '5i': 170, '6i': 160, '7i': 150, '8i': 140, '9i': 130, pw: 115, gw: 100, sw: 85, lw: 65 }
/** The one thing the caddie does: this far away, use this club. Driver only off the tee. */
export function clubFor(yards: number, bag: Club[], o: { green: boolean; tee: boolean }): { id: string; name: string } {
  if (o.green) return { id: 'pt', name: 'Putter' }
  const l: { id: string; yards: number }[] = (bag.length ? bag : Object.entries(USUAL).map(([id, y]) => ({ id, yards: y }))).filter((c, _, a) => c.id !== 'dr' || o.tee || a.length === 1), c = l.reduce((a, b) => Math.abs(b.yards - yards) < Math.abs(a.yards - yards) ? b : a); return { id: c.id, name: clubName(c.id) }
}
