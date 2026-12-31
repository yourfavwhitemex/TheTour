/** World Tour's course painter, ported from game.js (buildCourse, envColor, makeTree, makeSaguaro) to work straight from the real map. Ground is painted in the hole's own frame so the art stays square to the screen. */
import { light as lamp, SUN_AT } from './engine'
import { centroid, turfAt, type CourseMap, type P } from './geo'
export interface Frame { o: P; F: P; R: P }
export const frame = (o: P, deg: number): Frame => { const a = deg * Math.PI / 180; return { o, F: [Math.sin(a), Math.cos(a)], R: [Math.cos(a), -Math.sin(a)] } }
export const into = (f: Frame, p: P): P => { const x = p[0] - f.o[0], y = p[1] - f.o[1]; return [x * f.R[0] + y * f.R[1], x * f.F[0] + y * f.F[1]] }
export const out = (f: Frame, q: P): P => [f.o[0] + f.R[0] * q[0] + f.F[0] * q[1], f.o[1] + f.R[1] * q[0] + f.F[1] * q[1]]
export interface Tile { c: HTMLCanvasElement; f: Frame; box: [number, number, number, number]; res: number }      // box in frame yards: left, bottom, right, top
const D = 0, ROUGH = 1, FAIR = 2, GREEN = 3, FRINGE = 4, SAND = 5, PATH = 7, TEE = 8, WATER = 12, ROAD = 13, ROOF = 14, SHADE = 15
const hash2 = (i: number, j: number) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const vnoise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1); return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy }
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const C = { desert: hex('#c8874f'), desert2: hex('#d69c60'), desert3: hex('#b5743f'), pebble: hex('#8e5a36'), shrub: hex('#7d8a34'), shrubL: hex('#a3ad48'), shrubD: hex('#4f5a24'), rough: hex('#3a8428'), fair: hex('#72b030'), green: hex('#86c036'), greenL: hex('#9bd548'), fringe: hex('#62a62e'), sand: hex('#f6e6b8'), sandE: hex('#b89a62'), path: hex('#d9d4c8'), pathE: hex('#7c766c'), w1: hex('#7fd0e8'), w2: hex('#2f86b8'), w3: hex('#256f9f'), wE: hex('#c9e8e4'), road: hex('#55505a'), roof: hex('#c46a45'), roofL: hex('#dd8a60'), lawn: hex('#33601d'), greenE: hex('#4f8f2c') }
/** Paint a box of ground. `res` is art pixels per yard. */
export function paint(m: CourseMap, f: Frame, box: Tile['box'], res: number, night: boolean): Tile {
  // World Tour's surface maps: grass, sand, dirt and paving each have their own bumps, shine and hollows, lit by one sun
  const LT = lamp(), turnBy = Math.atan2(f.F[0], f.F[1]); if (LT) { LT.sun(SUN_AT * Math.PI / 180 - turnBy, night ? .9 : .52, night ? .8 : .1); LT.gloss(0, 1.05, 0) }
  const mats = LT ? [...LT.OF.map(k => LT.MAT[k]), LT.MAT.path, LT.MAT.path, LT.MAT.dirt] : null
  const w = Math.max(2, Math.ceil((box[2] - box[0]) * res)), h = Math.max(2, Math.ceil((box[3] - box[1]) * res)), T = new Uint8Array(w * h), px = (p: P): P => { const q = into(f, p); return [(q[0] - box[0]) * res, (box[3] - q[1]) * res] }
  const fill = (r: P[], t: number, dx = 0, dy = 0) => { const q = r.map(px), ys = q.map(p => p[1] + dy), j0 = Math.max(0, Math.floor(Math.min(...ys))), j1 = Math.min(h - 1, Math.ceil(Math.max(...ys)))
    for (let j = j0; j <= j1; j++) { const y = j + .5 - dy, xs: number[] = []; for (let i = 0, k = q.length - 1; i < q.length; k = i++) { const a = q[i], b = q[k]; if ((a[1] > y) !== (b[1] > y)) xs.push((b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] + dx) } xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) { const a = Math.max(0, Math.round(xs[k])), b = Math.min(w, Math.round(xs[k + 1])); if (b > a) T.fill(t, j * w + a, j * w + b) } } }
  const stroke = (l: P[], wd: number, t: number, skip?: number[]) => { const q = l.map(px), r = wd * res / 2; for (let s = 1; s < q.length; s++) { const a = q[s - 1], b = q[s], i0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r)), i1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0]) + r)), j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r)), j1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1]) + r)), dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = Math.max(0, Math.min(1, ((i + .5 - a[0]) * dx + (j + .5 - a[1]) * dy) / L)), x = a[0] + dx * u - i - .5, y = a[1] + dy * u - j - .5; if (x * x + y * y < r * r) { const k = j * w + i; if (!skip?.includes(T[k])) T[k] = t } } } }
  const mown = m.fair.length ? ROUGH : FAIR
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = out(f, [box[0] + (i + .5) / res, box[3] - (j + .5) / res]); if (turfAt(m, p)) T[j * w + i] = mown }
  m.road.forEach(([wd, l]) => stroke(l, wd * 1.09, ROAD)); m.fair.forEach(r => fill(r, FAIR)); m.water.forEach(s => fill(s.r, WATER)); m.path.forEach(l => stroke(l, 2.7, PATH, [WATER])); m.tee.forEach(t => fill(t.r, TEE)); m.sand.forEach(s => fill(s.r, SAND))
  m.green.forEach(g => { stroke([...g.r, g.r[0]], 5, FRINGE, [WATER, SAND]); fill(g.r, GREEN) }); m.bld.forEach(r => { fill(r, SHADE, 2.5 * res, 2 * res); fill(r, ROOF) })
  // floodlights: brightest over each hole and its green, falling off into the desert
  const lg = 10, lw = Math.ceil((box[2] - box[0]) / lg) + 2, lh = Math.ceil((box[3] - box[1]) / lg) + 2, light = night ? new Float32Array(lw * lh) : null
  if (light) { const L = m.holes.map(q => q.line.map(p => into(f, p))), gs = m.green.map(g => into(f, centroid(g.r))); for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { const x = box[0] + i * lg, y = box[3] - j * lg; let d = 1e9; for (const l of L) for (let s = 1; s < l.length; s++) { const a = l[s - 1], b = l[s], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)) } for (const g of gs) d = Math.min(d, Math.hypot(g[0] - x, g[1] - y) * .8); light[j * lw + i] = Math.max(0, 1 - d / 62) } }
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x2 = c.getContext('2d')!, im = x2.createImageData(w, h), O = im.data, at = (i: number, j: number) => i < 0 || j < 0 || i >= w || j >= h ? D : T[j * w + i], E = m.elev, ex = (E.nx - 1) / (m.box[2] - m.box[0]), ey = (E.ny - 1) / (m.box[3] - m.box[1])
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const qx = box[0] + (i + .5) / res, qy = box[3] - (j + .5) / res, p = out(f, [qx, qy]), X = p[0], Y = p[1], t = T[j * w + i], hh = hash2(Math.floor(X * 2), Math.floor(Y * 2)); let k = 1, col: number[]
    const n = at(i - 1, j), e = at(i + 1, j), u = at(i, j - 1), d = at(i, j + 1)
    switch (t) {
      case FAIR: case TEE: col = C.fair; k = (Math.floor((qy + 4000) / 5) % 2 ? 1.07 : .95) * (.97 + hh * .05); if (t === TEE) k *= 1.06; break
      case GREEN: col = night ? C.greenL : C.green; k = (Math.floor((qx + qy + 8000) / 2.5) % 2 ? 1.05 : .98) * (.98 + hh * .04); if (n !== GREEN || e !== GREEN || u !== GREEN || d !== GREEN) { col = night ? C.wE : C.greenE; k = 1 } break
      case FRINGE: col = C.fringe; k = .96 + hh * .07; break
      case ROUGH: col = C.rough; k = .85 + vnoise(X / 2, Y / 2) * .22 + hh * .06; break
      case SAND: col = n !== SAND || u !== SAND || e !== SAND ? C.sandE : C.sand; k = col === C.sandE ? 1 : (Math.floor((qx * 1.5 + qy * .5) * 2) % 3 === 0 ? .93 : 1) * (.98 + hh * .04); break
      case PATH: col = n !== PATH || e !== PATH || u !== PATH || d !== PATH ? C.pathE : C.path; k = .97 + hh * .05; break
      case WATER: { const v = vnoise(X / 5, Y / 2.2), sh = Math.abs(v - .5) < .03 + hh * .03; col = n !== WATER || e !== WATER || u !== WATER || d !== WATER ? C.wE : sh ? C.w1 : v > .6 ? C.w2 : C.w3; k = .96 + hh * .06; break }
      case ROAD: col = C.road; k = .92 + hh * .1; break
      case ROOF: col = u !== ROOF || n !== ROOF ? C.roofL : C.roof; k = (Math.floor(qy * 1.5) % 2 ? .94 : 1) * (.97 + hh * .04); break
      default: { // desert floor: soil, brush and pebbles
        const v = vnoise(X / 6, Y / 6), cx = Math.floor(X / 3), cy = Math.floor(Y / 3), hc = hash2(cx + 99, cy); col = v > .62 ? C.desert2 : v < .32 ? C.desert3 : C.desert; k = .94 + hh * .1
        if (hc < .14) { const ox = cx * 3 + 1.5 + (hash2(cx, cy + 7) - .5) * 1.4, oy = cy * 3 + 1.5 + (hash2(cx + 3, cy) - .5) * 1.4, r = Math.hypot(X - ox, Y - oy), R = .6 + hc * 4; if (r < R) { const g = into(f, p)[0] - into(f, [ox, oy])[0] - (into(f, p)[1] - into(f, [ox, oy])[1]) * .6; col = g < -.2 ? C.shrubL : g > .3 ? C.shrubD : C.shrub; k = 1 } else if (r < R + .7) { col = C.desert3; k = .82 } } else if (hh < .035) { col = C.pebble; k = 1 }
        if (t === SHADE) k *= .62 }
    }
    if ((t === FAIR || t === ROUGH || t === FRINGE || t === TEE) && (n === D || e === D || u === D || d === D)) { col = C.lawn; k = 1 } else if (t === FAIR && (n === ROUGH || e === ROUGH || u === ROUGH || d === ROUGH)) k *= .86
    { const a = Math.max(1, Math.min(E.nx - 2, Math.round((X - m.box[0]) * ex))), b = Math.max(1, Math.min(E.ny - 2, Math.round((Y - m.box[1]) * ey))), q = b * E.nx + a, gx = (E.z[q + 1] - E.z[q - 1]) * ex / 2, gy = (E.z[q + E.nx] - E.z[q - E.nx]) * ey / 2, s = gx * -.93 + gy * -.36; if (t !== WATER && t !== ROOF) k *= Math.max(.66, Math.min(1.3, 1 + -s * 1.7)) }
    let sh = 0; if (mats && t !== WATER) { const mt = mats[t] ?? mats[0], a = ((Math.floor(qy * res) & 127) << 7) | (Math.floor(qx * res) & 127), z = ((Math.floor(qy * res * .37 + 41) & 127) << 7) | (Math.floor(qx * res * .37 + 17) & 127), bump = 1 + (mt.lit[a] - 1) * .72 + (mt.lit[z] - 1) * .55; k *= Math.max(.6, Math.min(1.42, bump)); sh = night ? mt.sp[a] * 26 : mt.sp[a] * 70 }
    let r = col[0] * k + sh, g = col[1] * k + sh * .92, b = col[2] * (k * .8 + .2) + sh * .7
    if (light) { const lx = (qx - box[0]) / lg, ly = (box[3] - qy) / lg, a = Math.floor(lx), z = Math.floor(ly), fx = lx - a, fy = ly - z, L = (light[z * lw + a] * (1 - fx) + light[z * lw + a + 1] * fx) * (1 - fy) + (light[(z + 1) * lw + a] * (1 - fx) + light[(z + 1) * lw + a + 1] * fx) * fy, q = .17 + .83 * L * L * (3 - 2 * L); r *= q * .96; g *= q; b = b * q + 15 * (1 - q) + (t === D || t === ROUGH ? 6 : 0); if (t === GREEN) { r = r * .7 + 60; g = Math.min(255, g * .8 + 74); b += 26 } }
    const o = (j * w + i) * 4; O[o] = r; O[o + 1] = g; O[o + 2] = b; O[o + 3] = 255
  }
  x2.putImageData(im, 0, 0); return { c, f, box, res }
}
const cv = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] }
let art: { tree: HTMLCanvasElement; cactus: HTMLCanvasElement[]; rock: HTMLCanvasElement } | null = null
export function props() {
  if (art) return art
  const tree = (() => { const [c, x] = cv(40, 34); x.fillStyle = '#5a3d26'; x.fillRect(18, 16, 4, 18); x.fillRect(14, 20, 4, 2); x.fillRect(22, 18, 5, 2); const blob = (cx: number, cy: number, r: number, col: string) => { x.fillStyle = col; for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j) * 1.5); x.fillRect(cx - w, cy + j, w * 2, 1) } }
    blob(20, 11, 8, '#4f6b2a'); blob(12, 13, 6, '#4f6b2a'); blob(28, 13, 6, '#4f6b2a'); blob(17, 9, 5, '#7c9a3a'); blob(10, 11, 3, '#8fae46'); blob(27, 10, 3, '#6c8a34'); const d = x.getImageData(0, 0, 40, 34).data; for (let i = 0; i < 40; i++) { const a = 4 + Math.floor(hash2(i, 4) * 32), b = 3 + Math.floor(hash2(i, 5) * 18); if (d[(b * 40 + a) * 4 + 3]) { x.fillStyle = hash2(i, 6) < .5 ? '#a8c25a' : '#3d5522'; x.fillRect(a, b, 1, 1) } } return c })()
  const cactus = [0, 1, 2].map(v => { const [c, x] = cv(22, 50), col = (a: number, b: number, w: number, h: number) => { x.fillStyle = '#3b8444'; x.fillRect(a, b, w, h); x.fillStyle = '#86cc70'; x.fillRect(a, b + 1, 1, h - 1); x.fillStyle = '#2d6634'; x.fillRect(a + w - 2, b + 1, 2, h - 1); x.fillStyle = '#24532c'; x.fillRect(a + w - 1, b + 2, 1, h - 2); for (let r = a + 2; r < a + w - 2; r += 2) { x.fillStyle = 'rgba(20,60,25,.35)'; x.fillRect(r, b + 2, 1, h - 3) } x.fillStyle = '#3b8444'; x.fillRect(a + 1, b - 1, w - 2, 1) }
    col(8, 2, 7, 48); ([[[2, 14, 6, 16], [2, 26, 7, 4]], [[15, 18, 6, 14], [13, 28, 6, 4], [1, 10, 6, 12], [3, 20, 6, 4]], [[15, 8, 6, 20], [13, 24, 6, 4]]] as const)[v].forEach(a => col(a[0], a[1], a[2], a[3])); x.fillStyle = '#ffe2a8'; x.fillRect(10, 1, 2, 1); return c })
  const rock = (() => { const [c, x] = cv(26, 16); ([[1, 7, 24, 9], [4, 4, 12, 4], [14, 5, 9, 3]] as const).forEach(s => { x.fillStyle = '#a94a28'; x.fillRect(s[0], s[1], s[2], s[3]); x.fillStyle = '#e08a4a'; x.fillRect(s[0], s[1], s[2] * .5, 2); x.fillStyle = '#6e2a1a'; x.fillRect(s[0] + s[2] * .6, s[1] + 2, s[2] * .4, s[3] - 2) }); return c })()
  return art = { tree, cactus, rock }
}
/** Cacti and rocks are scenery, scattered by a fixed pattern over open desert only. Trees come from the real map. */
export function scenery(m: CourseMap): { k: 'tree' | 'cactus' | 'rock'; p: P; h: number; v: number }[] {
  const o: ReturnType<typeof scenery> = m.trees.map(([x, y, r], i) => ({ k: 'tree', p: [x, y], h: 2.6 + r * 1.25, v: i })), step = 21
  for (let y = m.box[1] + 10; y < m.box[3]; y += step) for (let x = m.box[0] + 10; x < m.box[2]; x += step) { const a = Math.floor(x), b = Math.floor(y), q = hash2(a, b); if (q > .42) continue; const p: P = [x + (hash2(a, b + 3) - .5) * 16, y + (hash2(a + 5, b) - .5) * 16]; if ([[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]].some(([i, j]) => turfAt(m, [p[0] + i, p[1] + j]))) continue
    let bad = false; for (const [w, l] of m.road) { for (let i = 1; i < l.length && !bad; i++) { const dx = l[i][0] - l[i - 1][0], dy = l[i][1] - l[i - 1][1], t = Math.max(0, Math.min(1, ((p[0] - l[i - 1][0]) * dx + (p[1] - l[i - 1][1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(l[i - 1][0] + dx * t - p[0], l[i - 1][1] + dy * t - p[1]) < w / 2 + 3) bad = true } if (bad) break }
    if (bad || [...m.sand, ...m.water, ...m.green].some(s => Math.abs(s.r[0][0] - p[0]) < 150 && Math.abs(s.r[0][1] - p[1]) < 150 && Math.hypot(centroid(s.r)[0] - p[0], centroid(s.r)[1] - p[1]) < 24) || m.path.some(l => l.some(z => Math.hypot(z[0] - p[0], z[1] - p[1]) < 5))) continue
    o.push(q < .3 ? { k: 'cactus', p, h: 3 + hash2(a, b + 9) ** 1.7 * 7, v: Math.floor(hash2(a + 1, b) * 3) } : { k: 'rock', p, h: 1.6, v: 0 }) }
  return o
}
