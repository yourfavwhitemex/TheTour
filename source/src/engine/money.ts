/** All money is whole cents. Nothing here ever returns a fraction, and every split adds back to its input. */
const whole = (n: number) => { if (!Number.isSafeInteger(n)) throw new Error(`Not whole cents: ${n}`); return n }

/** Split evenly; leftover cents go one each to the first shares. */
export function splitEven(cents: number, n: number): number[] {
  whole(cents); if (n <= 0) return []
  const base = Math.trunc(cents / n), rem = cents - base * n
  return Array.from({ length: n }, (_, i) => base + (i < Math.abs(rem) ? Math.sign(rem) : 0))
}
/** Split by weights using largest remainder, so the parts always total `cents`. */
export function splitWeighted(cents: number, weights: number[]): number[] {
  whole(cents)
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return weights.map(() => 0)
  const raw = weights.map(w => (cents * w) / total), out = raw.map(Math.floor)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let left = cents - out.reduce((a, b) => a + b, 0), k = 0; left > 0; left--, k++) out[order[k % order.length][1]]++
  return out
}
export const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)
export const add = (r: Record<string, number>, k: string, v: number) => { r[k] = (r[k] ?? 0) + v }

/** Competition ranking (1, 2, 2, 4) on a lower-is-better value. */
export function rankLow<T>(items: T[], value: (t: T) => number): { item: T; rank: number; tied: boolean }[] {
  const s = [...items].sort((a, b) => value(a) - value(b)), out: { item: T; rank: number; tied: boolean }[] = []
  s.forEach((item, i) => out.push({ item, rank: i && value(s[i - 1]) === value(item) ? out[i - 1].rank : i + 1, tied: false }))
  out.forEach(o => { o.tied = out.filter(x => x.rank === o.rank).length > 1 })
  return out
}
/**
 * Pay ranked places. Tied players pool the prizes for the places they occupy and share them equally.
 * `normalise` pays the whole pot even when fewer players finish than there are paid places.
 */
export function payPlaces(pool: number, pct: number[], ranked: { id: string; rank: number }[], normalise = true): Record<string, number> {
  const places = Math.min(pct.length, ranked.length), out: Record<string, number> = {}
  if (!places || pool <= 0) return out
  const all = splitWeighted(pool, pct), prizes = normalise ? splitWeighted(pool, pct.slice(0, places)) : all.slice(0, places)
  for (let i = 0; i < ranked.length;) {
    let j = i; while (j < ranked.length && ranked[j].rank === ranked[i].rank) j++
    const pot = prizes.slice(i, j).reduce((a, b) => a + b, 0)
    if (pot > 0) splitEven(pot, j - i).forEach((c, k) => add(out, ranked[i + k].id, c))
    i = j
  }
  return out
}
export const fmtMoney = (c: number, sign = false) => {
  const a = Math.abs(c), s = '$' + (a % 100 ? (a / 100).toFixed(2) : String(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (c < 0 ? '-' : sign && c > 0 ? '+' : '') + s
}
/** "$1,234.5" -> 123450. Returns null for anything that is not a plain amount. */
export function parseMoney(s: string): number | null {
  const m = s.replace(/[$,\s]/g, '').match(/^(\d{1,6})(?:\.(\d{0,2}))?$/)
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null
}
export const fmtFeet = (inches: number) => `${Math.floor(inches / 12)}′ ${inches % 12}″`
