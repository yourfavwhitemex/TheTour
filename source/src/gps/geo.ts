/** Real geography. One flat grid per course, in yards east and north of the course's middle, using WGS84 lengths of a degree at that latitude.
 *  Over one golf course the flat grid and the true earth distance agree to a few inches, so every yardage in the app comes from here. */
export type P = [number, number]
export type Src = 'osm' | 'aerial' | 'edit'
export interface Shape { r: P[]; src: Src }
export interface HoleLine { n: number; line: P[]; green: number; src: Src }
export interface CourseMap {
  id: string; name: string; lat: number; lon: number; box: [number, number, number, number]; kx: number; ky: number
  holes: HoleLine[]; green: Shape[]; tee: { r: P[]; t: string }[]; fair: P[][]; sand: Shape[]; water: Shape[]; path: P[][]; road: [number, P[]][]; bld: P[][]; trees: [number, number, number][]
  turf: { w: number; h: number; bits: Uint8Array }; elev: { nx: number; ny: number; z: number[] }; fetched: string; rev: number
}
export type LL = [number, number]                       // latitude, longitude
/** What an organizer fixed by hand on the map editor. Kept as real coordinates. */
export interface MapEdits { green?: Record<string, LL[]>; use?: Record<string, number>; tee?: Record<string, LL>; pin?: Record<string, LL>; bend?: Record<string, LL[]>; sand?: LL[][]; water?: LL[][]; gone?: string[] }

const YD = 1.0936132983, RAD = Math.PI / 180, A = 6378137, E2 = 0.00669437999014
/** Yards per degree of longitude and latitude at a latitude (WGS84 ellipsoid). */
export function scale(lat: number): [number, number] { const s = Math.sin(lat * RAD), w = Math.sqrt(1 - E2 * s * s); return [RAD * A * Math.cos(lat * RAD) / w * YD, RAD * A * (1 - E2) / w ** 3 * YD] }
export const toXY = (m: Pick<CourseMap, 'lat' | 'lon' | 'kx' | 'ky'>, p: LL): P => [(p[1] - m.lon) * m.kx, (p[0] - m.lat) * m.ky]
export const toLL = (m: Pick<CourseMap, 'lat' | 'lon' | 'kx' | 'ky'>, p: P): LL => [m.lat + p[1] / m.ky, m.lon + p[0] / m.kx]
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const mid = (a: P, b: P, t = .5): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
/** Compass bearing in degrees, 0 = north, clockwise. */
export const bearing = (a: P, b: P) => (Math.atan2(b[0] - a[0], b[1] - a[1]) / RAD + 360) % 360
export const turn = (a: number, b: number) => ((b - a + 540) % 360) - 180
export const inside = (r: P[], p: P) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c } return c }
export function nearest(p: P, a: P, b: P): P { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return [a[0] + dx * t, a[1] + dy * t] }
export const toLine = (p: P, l: P[]) => { let d = Infinity; for (let i = 1; i < l.length; i++) d = Math.min(d, dist(p, nearest(p, l[i - 1], l[i]))); return d }
export const length = (l: P[]) => l.slice(1).reduce((s, p, i) => s + dist(p, l[i]), 0)
export function centroid(r: P[]): P { let a = 0, x = 0, y = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const f = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += f; x += (r[j][0] + r[i][0]) * f; y += (r[j][1] + r[i][1]) * f } return Math.abs(a) < 1e-6 ? r[0] : [x / (3 * a), y / (3 * a)] }
/** Where a straight line from `a` through `b` crosses a shape, as distances from `a` (may be behind: negative ones are dropped). */
export function crossings(a: P, b: P, r: P[]): number[] {
  const L = dist(a, b) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, out: number[] = []
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = r[j], q = r[i], ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / den, u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / den; if (u >= 0 && u < 1 && t >= 0) out.push(t) }
  return out.sort((x, y) => x - y)
}
/** Nearest and farthest a shape gets from a point. */
export function reach(p: P, r: P[]): [number, number] { let lo = Infinity, hi = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { lo = Math.min(lo, dist(p, nearest(p, r[j], r[i]))); hi = Math.max(hi, dist(p, r[i])) } return [inside(r, p) ? 0 : lo, hi] }

export const holeOf = (m: CourseMap, n: number) => m.holes.find(h => h.n === n)
export const greenOf = (m: CourseMap, n: number): Shape | null => { const h = holeOf(m, n); return h ? m.green[h.green] ?? null : null }
export interface Yards { front: number; center: number; back: number }
/** Front and back are the two edges of the green on the line from the golfer through its middle. On the green, front is 0. */
export function greenYards(g: P[], from: P): Yards { const c = centroid(g), x = crossings(from, c, g), center = dist(from, c); if (inside(g, from)) return { front: 0, center, back: x[x.length - 1] ?? center }; return { front: x[0] ?? center, center, back: x[x.length - 1] ?? center } }

export interface Hazard { id: string; kind: 'bunker' | 'water'; start: number; carry: number; side: 'left' | 'right' | 'across'; at: P; r: P[]; off: number }
/** The rest of the hole from where you stand: joins the hole's line at the nearest point, then follows it. */
export function wayAhead(line: P[], from: P): P[] { let best = 1, bd = Infinity, bp: P = line[0]; for (let i = 1; i < line.length; i++) { const q = nearest(from, line[i - 1], line[i]), d = dist(from, q); if (d < bd - .01) { bd = d; best = i; bp = q } } const rest = line.slice(best); return [from, ...(dist(bp, rest[0]) < 4 && rest.length > 1 ? rest.slice(1) : rest)] }
/** Bunkers and water in play between you and the green. `start` is the near edge, `carry` is what clears the far edge. */
export function hazards(m: CourseMap, n: number, from: P, width = 30): Hazard[] {
  const h = holeOf(m, n), g = greenOf(m, n); if (!h || !g) return []
  const way = wayAhead(h.line, from), end = greenYards(g.r, from).back + 14, out: Hazard[] = []
  const look = (l: Shape[], kind: Hazard['kind']) => l.forEach((s, i) => {
    let off = Infinity, side = 0, at: P = s.r[0], cross = false
    for (let k = 1; k < way.length; k++) { const x = crossings(way[k - 1], way[k], s.r).filter(t => t <= dist(way[k - 1], way[k])); if (x.length) cross = true
      for (const p of s.r) { const q = nearest(p, way[k - 1], way[k]), d = dist(p, q); if (d < off) { off = d; at = p; side = (way[k][0] - way[k - 1][0]) * (p[1] - way[k - 1][1]) - (way[k][1] - way[k - 1][1]) * (p[0] - way[k - 1][0]) } } }
    if (!cross && off > width) return; const [a, b] = reach(from, s.r); if (a > end || a < 4) return
    if (dist(from, at) < 1) return; const toward = way[1], ahead = (at[0] - from[0]) * (toward[0] - from[0]) + (at[1] - from[1]) * (toward[1] - from[1]); if (ahead < 0) return
    // a long lake beside the hole: measure only the part that is really beside the way ahead
    const near = s.r.filter(p => toLine(p, way) < width + 6), far = kind === 'water' && near.length > 2 ? Math.max(...near.map(p => dist(from, p))) : b
    out.push({ id: `${kind}${i}`, kind, start: a, carry: Math.min(far, b), side: cross ? 'across' : side > 0 ? 'left' : 'right', at, r: s.r, off: cross ? 0 : off })
  })
  look(m.sand, 'bunker'); look(m.water, 'water'); return out.sort((a, b) => a.start - b.start)
}
/** Bends in the hole still ahead of you. */
export const doglegs = (m: CourseMap, n: number, from: P) => { const h = holeOf(m, n); if (!h) return []; const w = wayAhead(h.line, from); return h.line.slice(1, -1).map((p, i) => ({ p, deg: turn(bearing(h.line[i], p), bearing(p, h.line[i + 2])) })).filter(x => Math.abs(x.deg) > 9 && w.some(q => dist(q, x.p) < .1)).map(x => ({ at: x.p, yards: dist(from, x.p), way: x.deg < 0 ? 'left' as const : 'right' as const, deg: Math.abs(x.deg) })) }
/** The spot `d` yards from you along the way to the green. */
export function alongWay(way: P[], d: number): P { const o = way[0]; for (let i = 1; i < way.length; i++) if (dist(o, way[i]) >= d) { let a = 0, b = 1; for (let k = 0; k < 24; k++) { const t = (a + b) / 2; if (dist(o, mid(way[i - 1], way[i], t)) < d) a = t; else b = t } return mid(way[i - 1], way[i], b) } return way[way.length - 1] }

export type Lie = 'green' | 'fairway' | 'grass' | 'bunker' | 'water' | 'tee' | 'desert' | 'off the map'
export const turfAt = (m: CourseMap, p: P) => { const i = Math.floor(p[0] - m.box[0]), j = Math.floor(m.box[3] - p[1]); return i >= 0 && j >= 0 && i < m.turf.w && j < m.turf.h ? m.turf.bits[j * m.turf.w + i] === 1 : false }
export function lieAt(m: CourseMap, p: P): Lie {
  if (p[0] < m.box[0] || p[0] > m.box[2] || p[1] < m.box[1] || p[1] > m.box[3]) return 'off the map'
  if (m.green.some(g => inside(g.r, p))) return 'green'; if (m.sand.some(g => inside(g.r, p))) return 'bunker'; if (m.water.some(g => inside(g.r, p))) return 'water'; if (m.tee.some(g => inside(g.r, p))) return 'tee'
  if (m.fair.some(r => inside(r, p))) return 'fairway'; return turfAt(m, p) ? (m.fair.length ? 'grass' : 'fairway') : 'desert'
}
/** Ground height in yards, from the USGS grid. */
export function heightAt(m: CourseMap, p: P): number { const { nx, ny, z } = m.elev, u = Math.max(0, Math.min(nx - 1.001, (p[0] - m.box[0]) / (m.box[2] - m.box[0]) * (nx - 1))), v = Math.max(0, Math.min(ny - 1.001, (p[1] - m.box[1]) / (m.box[3] - m.box[1]) * (ny - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * nx + i; return (z[k] * (1 - a) + z[k + 1] * a) * (1 - b) + (z[k + nx] * (1 - a) + z[k + nx + 1] * a) * b }

// ---------- loading ----------
export function unpack(j: any): CourseMap {
  const s = atob(j.turf.d), bits = new Uint8Array(j.turf.w * j.turf.h); let k = 0, on = 0, n = 0, sh = 0
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n |= (c & 127) << sh; if (c & 128) { sh += 7; continue } if (on) bits.fill(1, k, k + n); k += n; on ^= 1; n = 0; sh = 0 }
  const [kx, ky] = scale(j.lat); return { ...j, kx, ky, holes: j.holes.map((h: any) => ({ ...h, src: 'osm' })), turf: { w: j.turf.w, h: j.turf.h, bits }, rev: 0 }
}
let revs = 0
/** The saved map with the organizer's fixes laid over it. */
export function withEdits(m: CourseMap, e: MapEdits | null | undefined): CourseMap {
  if (!e || !Object.keys(e).length) return m
  const gone = new Set(e.gone ?? []), X = (l: LL[]) => l.map(p => toXY(m, p)), o: CourseMap = { ...m, rev: ++revs, green: m.green.slice(), sand: m.sand.filter((_, i) => !gone.has('sand' + i)).concat((e.sand ?? []).map(r => ({ r: X(r), src: 'edit' as const }))), water: m.water.filter((_, i) => !gone.has('water' + i)).concat((e.water ?? []).map(r => ({ r: X(r), src: 'edit' as const }))) }
  const H = new Map(m.holes.map(h => [h.n, { ...h }])), nums = new Set([...Object.keys(e.green ?? {}), ...Object.keys(e.use ?? {}), ...Object.keys(e.tee ?? {}), ...Object.keys(e.bend ?? {})].map(Number))
  for (const n of nums) {
    const old = H.get(n); let gi = old?.green ?? -1; if (e.use?.[n] != null && m.green[e.use[n]]) gi = e.use[n]; if (e.green?.[n]) { o.green.push({ r: X(e.green[n]), src: 'edit' }); gi = o.green.length - 1 }
    if (gi < 0) continue; const c = centroid(o.green[gi].r), moved = !old || old.green !== gi, tee = e.tee?.[n] ? toXY(m, e.tee[n]) : old?.line[0], bend = e.bend?.[n] ? X(e.bend[n]) : moved || e.tee?.[n] ? [] : old!.line.slice(1, -1)
    H.set(n, { n, green: gi, src: 'edit', line: tee ? [tee, ...bend, moved ? c : old!.line[old!.line.length - 1]] : [c, c] })
  }
  for (const [n, p] of Object.entries(e.pin ?? {})) { const h = H.get(+n); if (h) H.set(+n, { ...h, line: [...h.line.slice(0, -1), toXY(m, p)] }) }
  o.holes = [...H.values()].sort((a, b) => a.n - b.n); return o
}
export const hasTee = (h?: HoleLine) => !!h && dist(h.line[0], h.line[h.line.length - 1]) > 5
export const MAPS: Record<string, RegExp> = { 'grass-clippings': /rolling hills|grass clippings/i, 'desert-canyon': /desert canyon/i, 'sunridge-canyon': /sun ?ridge/i, 'southern-dunes': /southern dunes/i }
export const mapFor = (course: string) => Object.keys(MAPS).find(k => MAPS[k].test(course)) ?? null
const got = new Map<string, Promise<CourseMap>>()
export const loadMap = (id: string) => { let p = got.get(id); if (!p) { p = fetch(`gps/${id}.json`).then(r => { if (!r.ok) throw new Error('map ' + r.status); return r.json() }).then(unpack); p.catch(() => got.delete(id)); got.set(id, p) } return p }
/** What is known about a hole, said plainly. */
export function audit(m: CourseMap, n: number): { ok: boolean; notes: string[] } {
  const h = holeOf(m, n), g = greenOf(m, n), o: string[] = []; if (!h || !g) return { ok: false, notes: ['Not numbered on the map yet'] }
  if (g.src === 'aerial') o.push('Green traced from an aerial photo'); if (g.src === 'edit') o.push('Green set on your phone'); if (!hasTee(h)) o.push('No tee yet'); return { ok: true, notes: o }
}
