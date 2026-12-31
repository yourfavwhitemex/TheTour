/** Three looks, one camera. Every view uses the same yards, so switching never moves anything. */
import { character, isCharacter, sheet } from '../data/characters'
import { photo } from '../store/store'
import { centroid, dist, greenOf, greenYards, hasTee, holeOf, mid, alongWay, type CourseMap, type P } from './geo'
import { frame, into, out, paint, props, scenery, type Frame, type Tile } from './paint'
import type { Motion, Track } from './track'
import type { ViewKind } from './live'
import { SUN_AT, dim, env, light, mip } from './engine'
import atlas from './sprites.json'

export interface Cam { c: P; z: number; rot: number }
export interface Body { id: string; name: string; avatar: string; track: Track; p: P; me: boolean; stale: string | null; mine: boolean }
export interface Scene { map: CourseMap; hole: number; view: ViewKind; night: boolean; cam: Cam; bodies: Body[]; target: P | null; plan: { at: P; r: number; label: string } | null; shots: { a: P; b: P; label: string }[]; spots: { p: P; name: string }[]; ball: P | null; tracking: P | null; draft: P[]; pickGreens: boolean; labels: boolean; t: number }
export const TILT = .88
const tiltOf = (v: ViewKind) => v === 'tour' ? TILT : 1
export interface Lens { w: number; h: number; f: Frame; z: number; tilt: number }
export const lens = (cam: Cam, w: number, h: number, v: ViewKind): Lens => ({ w, h, f: frame(cam.c, cam.rot), z: cam.z, tilt: tiltOf(v) })
export const toScreen = (l: Lens, p: P): P => { const q = into(l.f, p); return [l.w / 2 + q[0] * l.z, l.h / 2 - q[1] * l.z * l.tilt] }
export const toWorld = (l: Lens, s: P): P => out(l.f, [(s[0] - l.w / 2) / l.z, (l.h / 2 - s[1]) / l.z / l.tilt])

const imgs = new Map<string, HTMLImageElement | null>(); let poke = () => {}
export const onArt = (f: () => void) => { poke = f }
function img(u: string): HTMLImageElement | null { if (!imgs.has(u)) { imgs.set(u, null); const i = new Image(); i.onload = () => { imgs.set(u, i); poke() }; i.onerror = () => setTimeout(() => { imgs.delete(u); poke() }, 6000); i.src = u } return imgs.get(u) ?? null }
const tiles = new Map<string, Tile>(), sets = new Map<string, ReturnType<typeof scenery>>(); let making = ''
function tile(key: string, make: () => Tile): Tile | null { const t = tiles.get(key); if (t) { tiles.delete(key); tiles.set(key, t); return t } if (!making) { making = key; setTimeout(() => { try { tiles.set(key, make()) } finally { making = ''; while (tiles.size > 6) tiles.delete(tiles.keys().next().value!); poke() } }, 0) } return null }
function ground(x: CanvasRenderingContext2D, l: Lens, t: Tile) {
  // screen = lens(tile frame): the tile's pixel (i, j) sits at box-left + i / res, box-top - j / res in its own frame
  const o = toScreen(l, out(t.f, [t.box[0], t.box[3]])), a = toScreen(l, out(t.f, [t.box[0] + 1, t.box[3]])), b = toScreen(l, out(t.f, [t.box[0], t.box[3] - 1]))
  x.save(); x.transform((a[0] - o[0]) / t.res, (a[1] - o[1]) / t.res, (b[0] - o[0]) / t.res, (b[1] - o[1]) / t.res, o[0], o[1]); const k = Math.hypot(a[0] - o[0], a[1] - o[1]) * (devicePixelRatio || 1); x.imageSmoothingEnabled = k < t.res * 1.05; x.drawImage(t.c, 0, 0); x.restore()
}
const path = (x: CanvasRenderingContext2D, l: Lens, r: P[], close = true) => { x.beginPath(); r.forEach((p, i) => { const s = toScreen(l, p); i ? x.lineTo(s[0], s[1]) : x.moveTo(s[0], s[1]) }); if (close) x.closePath() }
const near = (l: Lens, p: P, pad = 60) => { const s = toScreen(l, p); return s[0] > -pad && s[1] > -pad && s[0] < l.w + pad && s[1] < l.h + pad }

const relit = (s: HTMLImageElement, sx: number, sy: number, w: number, h: number): [CanvasImageSource, number, number] => { const L = light(), c = L && L.figure(s, sx, sy, w, h); return c ? [c, 0, 0] : [s, sx, sy] }
export function pill(x: CanvasRenderingContext2D, s: string, cx: number, cy: number, o: { size?: number; bg?: string; fg?: string; ring?: string; font?: string } = {}) {
  const z = o.size ?? 17; x.font = `700 ${z}px ${o.font ?? '"Barlow Condensed"'}, sans-serif`; const w = x.measureText(s).width + z * .8, h = z * 1.4; x.fillStyle = o.ring ?? '#0A1A3A'; x.beginPath(); x.roundRect(cx - w / 2 - 2, cy - h / 2 - 2, w + 4, h + 4, h * .45); x.fill(); x.fillStyle = o.bg ?? '#0B2A5A'; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h * .4); x.fill(); x.fillStyle = o.fg ?? '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, cx, cy + z * .06); return w
}
function golfer(x: CanvasRenderingContext2D, l: Lens, b: Body, S: Scene) {
  const [sx, sy] = toScreen(l, b.p), big = Math.max(46, Math.min(74, l.z * 9)) * (b.me ? 1.08 : .92), ok = isCharacter(b.avatar) && character(b.avatar), rel = ((b.track.heading - S.cam.rot) % 360 + 360) % 360, m: Motion = b.stale ? 'still' : b.track.motion
  x.save(); if (b.stale) x.globalAlpha = .5; x.fillStyle = S.night ? 'rgba(0,0,10,.6)' : 'rgba(6,20,24,.38)'; x.beginPath(); x.ellipse(sx + (S.night ? big * .12 : 0), sy, big * (m === 'cart' ? .5 : .27), big * .09, 0, 0, 7); x.fill()
  if (b.me) { x.strokeStyle = '#FFD84A'; x.lineWidth = 2.5; x.beginPath(); x.ellipse(sx, sy, big * .36, big * .15, 0, 0, 7); x.stroke() }
  let top = sy - big; x.imageSmoothingEnabled = false
  if (ok && m === 'cart') {
    const c = img('gps/sprites/cart.png'), seat = img(`gps/sprites/${b.avatar}.png`), th = (360 - rel) % 360; let f = 0, fd = 999; atlas.cart.frames.forEach((q, i) => { const d = Math.abs(((q[0] - th + 540) % 360) - 180); if (d < fd) { fd = d; f = i } }); const q = atlas.cart.frames[f], k = big / 150, bounce = Math.floor(S.t / 140) % 2
    const sit = () => { const cw = (atlas.seat as Record<string, number>)[b.avatar]; if (seat && cw) { const row = rel < 45 || rel > 315 ? 2 : rel < 135 ? 1 : rel < 225 ? 0 : 3; x.drawImage(seat, row * cw, 0, cw, 80, sx - cw * k * .55, sy - 118 * k - bounce, cw * k * 1.1, 80 * k * 1.1) } }
    if (rel > 90 && rel < 270) { if (c) x.drawImage(c, f * atlas.cart.step, 0, q[1], q[2], sx - q[3] * k, sy - q[4] * k - bounce, q[1] * k, q[2] * k); sit() } else { sit(); if (c) x.drawImage(c, f * atlas.cart.step, 0, q[1], q[2], sx - q[3] * k, sy - q[4] * k - bounce, q[1] * k, q[2] * k) } top = sy - 128 * k
  } else if (ok) {
    const s = img(sheet(b.avatar, 'walk')); if (s) { const row = rel < 45 || rel > 315 ? 2 : rel < 135 || rel > 225 ? 1 : 0, flip = rel > 225 && rel <= 315, fr = m === 'walk' ? Math.floor(S.t / 135) % 4 : 0, r = m === 'still' ? 0 : row, k = big / 46, dy = m === 'still' && !b.stale && Math.floor(S.t / 620) % 2 ? 1 : 0; x.save(); x.translate(Math.round(sx), Math.round(sy + 4 * k)); if (flip && m === 'walk') x.scale(-1, 1); const [q, qx, qy] = relit(s, fr * 47, r * 53, 47, 53); x.drawImage(q, qx, qy, 47, 53, Math.round(-23.5 * k), Math.round(-53 * k) + dy, Math.round(47 * k), Math.round(53 * k) - dy); x.restore() } else { x.fillStyle = '#FFCF4A'; x.beginPath(); x.arc(sx, sy - 10, 9, 0, 7); x.fill() }
  } else { const pic = b.avatar.startsWith('photo:') ? photo(b.avatar.slice(6)) : null, s = img(pic ?? 'art/item/ball.webp'); x.save(); x.beginPath(); x.arc(sx, sy - big * .5, big * .4, 0, 7); x.fillStyle = '#8CC8FF'; x.fill(); x.clip(); x.imageSmoothingEnabled = true; if (s) x.drawImage(s, sx - big * .4, sy - big * .9, big * .8, big * .8); x.restore() }
  x.restore(); if (S.labels || b.me) { x.save(); if (b.stale) x.globalAlpha = .75; pill(x, b.stale ? `${b.name}, ${b.stale}` : b.name, sx, top - 9, { size: 14, bg: b.stale ? '#5E6B82' : b.me ? '#D9640F' : b.mine ? '#1F6FC8' : '#0B2A5A', font: 'Barlow' }); x.restore() }
}
function flag(x: CanvasRenderingContext2D, l: Lens, p: P, S: Scene, main: boolean) {
  const [sx, sy] = toScreen(l, p), h = main ? Math.max(34, Math.min(58, l.z * 7)) : 18; x.fillStyle = '#17121F'; x.beginPath(); x.ellipse(sx, sy, main ? 4 : 2, main ? 2 : 1, 0, 0, 7); x.fill(); x.fillRect(sx - 2, sy - h, 4, h); x.fillStyle = '#FBF6EA'; x.fillRect(sx - 1, sy - h, 2, h); const w = h * .52, wave = main && S.view === 'tour' ? Math.sin(S.t / 260) * 2 : 0
  if (S.night && main) { x.shadowColor = '#FF6A4A'; x.shadowBlur = 14 } x.fillStyle = '#17121F'; x.beginPath(); x.moveTo(sx, sy - h - 1.5); x.lineTo(sx + w + 3, sy - h * .8 + wave); x.lineTo(sx, sy - h * .56); x.fill(); x.fillStyle = '#E5352B'; x.beginPath(); x.moveTo(sx + 1, sy - h + 1); x.lineTo(sx + w, sy - h * .8 + wave); x.lineTo(sx + 1, sy - h * .6); x.fill(); x.shadowBlur = 0
}
const DOTS: [number, string, string][] = [[100, '#E5352B', '#fff'], [150, '#fff', '#0A1F45'], [200, '#2F74CC', '#fff'], [250, '#FFCF4A', '#0A1F45']]

export function draw(x: CanvasRenderingContext2D, S: Scene, w: number, h: number) {
  const l = lens(S.cam, w, h, S.view), m = S.map, H = holeOf(m, S.hole), g = greenOf(m, S.hole), key = `${m.id}/${m.rev}/${S.night ? 'n' : 'd'}${light() ? 'L' : ''}`
  if (S.view === 'tour') {
    x.fillStyle = S.night ? '#1d1a2c' : '#c8874f'; x.fillRect(0, 0, w, h); const B = m.box, area = (B[2] - B[0]) * (B[3] - B[1])
    const rot = Math.round(S.cam.rot * 10) / 10, line = H?.line, base = tile(key + '/all', () => paint(m, frame([0, 0], 0), B, Math.min(.8, Math.sqrt(1.7e6 / area)), S.night)); if (base) ground(x, l, base)
    if (line && hasTee(H) && Math.abs(rot - holeRot(m, S.hole)) < .2) { const near_ = tile(`${key}/${S.hole}`, () => { const f = frame(line[0], rot), q = [...line, ...(g?.r ?? [])].map(p => into(f, p)), xs = q.map(p => p[0]), ys = q.map(p => p[1]); return paint(m, f, [Math.min(...xs) - 95, Math.min(...ys) - 75, Math.max(...xs) + 95, Math.max(...ys) + 90], 2.4, S.night) }); if (near_) ground(x, l, near_) }
  } else if (S.view === 'photo') {
    x.fillStyle = '#6b6148'; x.fillRect(0, 0, w, h); const p = img(`gps/${m.id}.webp`), B = m.box
    if (p) { const o = toScreen(l, [B[0], B[3]]), a = toScreen(l, [B[2], B[3]]), b = toScreen(l, [B[0], B[1]]); x.save(); x.transform((a[0] - o[0]) / p.width, (a[1] - o[1]) / p.width, (b[0] - o[0]) / p.height, (b[1] - o[1]) / p.height, o[0], o[1]); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(p, 0, 0); x.restore() } else { pill(x, 'Loading the photo', w / 2, h / 2, { size: 18, font: 'Barlow' }) }
    if (S.night) { x.fillStyle = 'rgba(6,8,32,.5)'; x.fillRect(0, 0, w, h) }
    if (g) { path(x, l, g.r); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke() }
  } else {
    const K = S.night ? { bg: '#0D1420', turf: '#1C4A30', fair: '#2A7044', green: '#62E08A', sand: '#E9DDAE', water: '#2E8AD0', path: '#4A5568', road: '#2A3342', bld: '#222B3A' } : { bg: '#EFE6D2', turf: '#A9CF85', fair: '#7DB856', green: '#3E9B3C', sand: '#FFF6CF', water: '#4FA8E0', path: '#C9BDA3', road: '#D8CDB6', bld: '#DCCFB4' }
    x.fillStyle = K.bg; x.fillRect(0, 0, w, h); const vis = (r: P[]) => { const c = r[0]; return Math.abs(c[0] - S.cam.c[0]) < h / l.z + 260 && Math.abs(c[1] - S.cam.c[1]) < h / l.z + 260 }, f = (r: P[], c: string, s?: string) => { if (!vis(r)) return; path(x, l, r); x.fillStyle = c; x.fill(); if (s) { x.strokeStyle = s; x.lineWidth = 1.5; x.stroke() } }
    const t = tile(`${m.id}/${m.rev}/turf${K.turf}`, () => { const c = document.createElement('canvas'); c.width = m.turf.w; c.height = m.turf.h; const y = c.getContext('2d')!, d = y.createImageData(c.width, c.height), v = parseInt((m.fair.length ? K.turf : K.fair).slice(1), 16); m.turf.bits.forEach((b, i) => { if (b) { d.data[i * 4] = v >> 16; d.data[i * 4 + 1] = (v >> 8) & 255; d.data[i * 4 + 2] = v & 255; d.data[i * 4 + 3] = 255 } }); y.putImageData(d, 0, 0); return { c, f: frame([0, 0], 0), box: [m.box[0], m.box[3] - m.turf.h, m.box[0] + m.turf.w, m.box[3]], res: 1 } })
    x.lineCap = 'round'; x.lineJoin = 'round'; for (const [wd, r] of m.road) if (vis(r)) { path(x, l, r, false); x.strokeStyle = K.road; x.lineWidth = Math.max(1.5, wd * l.z); x.stroke() } m.bld.forEach(r => f(r, K.bld)); if (t) ground(x, l, t); m.fair.forEach(r => f(r, K.fair)); for (const r of m.path) if (vis(r)) { path(x, l, r, false); x.strokeStyle = K.path; x.lineWidth = Math.max(1.2, 2 * l.z); x.stroke() }
    m.water.forEach(s => f(s.r, K.water, '#1F6FA8')); m.sand.forEach(s => f(s.r, K.sand, S.night ? '#8A7C4A' : '#B99C55')); m.tee.forEach(t => f(t.r, K.fair)); m.green.forEach(q => f(q.r, K.green, q === g ? '#fff' : undefined)); if (H && hasTee(H)) { path(x, l, H.line, false); x.strokeStyle = S.night ? 'rgba(255,255,255,.35)' : 'rgba(10,31,69,.28)'; x.lineWidth = 2; x.setLineDash([2, 7]); x.stroke(); x.setLineDash([]) }
  }
  const T = S.view === 'tour', A = props(); let sc = sets.get(m.id + m.rev); if (T && !sc) { sc = scenery(m); sets.set(m.id + m.rev, sc) }
  if (T && light()) { const L = light()!, a = (SUN_AT - S.cam.rot) * Math.PI / 180; L.figLight({ right: Math.sin(a), near: -Math.cos(a), day: S.night ? .25 : 1, warm: .3, gnd: [1.1, 1, .8] }); water(x, l, S, w, h) }
  // the numbers every view shares
  if (H && g && hasTee(H)) { const c = centroid(g.r), back = [...H.line].reverse(), L = dist(H.line[0], c); for (const [d, bg, fg] of DOTS) if (d < L - 25) { const p = alongWay([c, ...back.slice(1)], d); if (dist(p, c) > d - 2) { const s = toScreen(l, p); pill(x, String(d), s[0], s[1], { size: 13, bg, fg }) } } }
  for (const s of S.spots) { const q = toScreen(l, s.p); x.strokeStyle = '#17121F'; x.lineWidth = 5; x.beginPath(); x.arc(q[0], q[1], 9, 0, 7); x.stroke(); x.strokeStyle = '#7DF08F'; x.lineWidth = 2.5; x.stroke(); pill(x, s.name, q[0], q[1] + 20, { size: 12, font: 'Barlow', bg: '#1F8A3C' }) }
  if (S.plan) { const s = toScreen(l, S.plan.at), r = Math.max(14, S.plan.r * l.z); x.fillStyle = 'rgba(255,216,74,.24)'; x.strokeStyle = '#FFD84A'; x.lineWidth = 2.5; x.setLineDash([7, 5]); x.beginPath(); x.ellipse(s[0], s[1], r, r * l.tilt, 0, 0, 7); x.fill(); x.stroke(); x.setLineDash([]); pill(x, S.plan.label, s[0], s[1] + r * l.tilt + 13, { size: 14, bg: '#D9640F' }) }
  for (const q of S.shots) { const a = toScreen(l, q.a), b = toScreen(l, q.b), c: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (T ? Math.min(46, dist(a, b) * .2) : 0)]; x.lineWidth = 6; x.strokeStyle = 'rgba(10,26,58,.75)'; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(c[0], c[1], b[0], b[1]); x.stroke(); x.lineWidth = 3; x.strokeStyle = '#7DF08F'; x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.arc(b[0], b[1], 4.5, 0, 7); x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#17121F'; x.stroke(); pill(x, q.label, (a[0] + b[0]) / 2 / 2 + c[0] / 2, (a[1] + b[1]) / 2 / 2 + c[1] / 2, { size: 13, bg: '#1F8A3C' }) }
  const me = S.bodies.find(b => b.me), pin = H ? H.line[H.line.length - 1] : null
  if (me && g && pin) { const c = centroid(g.r), pts = S.target ? [me.track.at, S.target, c] : [me.track.at, c]; for (const [lw, st] of [[5, 'rgba(10,26,58,.8)'], [2.5, S.target ? '#FFD84A' : 'rgba(255,255,255,.85)']] as const) { path(x, l, pts, false); x.lineWidth = lw; x.strokeStyle = st; x.setLineDash([9, 8]); x.stroke() } x.setLineDash([])
    if (S.target) { const a = toScreen(l, mid(me.track.at, S.target)), b = toScreen(l, mid(S.target, c)); pill(x, `${Math.round(dist(me.track.at, S.target))}`, a[0], a[1], { size: 19 }); pill(x, `${Math.round(dist(S.target, c))}`, b[0], b[1], { size: 19 }) } }
  if (S.tracking) { const s = toScreen(l, S.tracking); x.fillStyle = '#7DF08F'; x.strokeStyle = '#17121F'; x.lineWidth = 2; x.beginPath(); x.arc(s[0], s[1], 6, 0, 7); x.fill(); x.stroke(); pill(x, 'Shot from here', s[0], s[1] + 17, { size: 12, bg: '#1F8A3C', font: 'Barlow' }) }
  // everything that stands up, back to front
  const up: [number, () => void][] = []
  const Lg = T ? light() : null, En = T ? env() : null, sunA = (SUN_AT - S.cam.rot) * Math.PI / 180, fall: P = [-Math.sin(sunA), -Math.cos(sunA) * l.tilt]
  if (T && l.z > .45) for (const o of sc!) if (near(l, o.p, 70)) {
    const s = toScreen(l, o.p); up.push([s[1], () => {
      let a: HTMLCanvasElement = o.k === 'tree' ? A.tree : o.k === 'cactus' ? A.cactus[o.v] : A.rock, hh = o.h * l.z * (o.k === 'rock' ? 1 : 1.25), ww = hh * a.width / a.height
      if (En && o.k === 'tree') { a = En.tree(o.v % 11 === 0 ? 'palm' : 'mesquite'); ww = Math.max(8, (o.h - 2.6) / 1.25 * 2.5 * l.z); hh = ww * a.height / a.width; if (o.v % 11 === 0) { hh = o.h * l.z * 1.9; ww = hh * a.width / a.height } } else if (En && o.k === 'rock') { a = En.SCENE[o.v % 2 ? 'rock1' : 'rock2'] ?? a; ww = hh * 1.6; hh = ww * a.height / a.width }
      if (Lg && hh > 7) { Lg.contact(x, { x: s[0], y: s[1], s: 1 }, ww * .42, S.night ? .4 : .55); if (o.k !== 'rock') { const n = hh * (S.night ? .5 : 1.05), hw = o.k === 'tree' ? ww * .42 : ww * .28; Lg.shadow(x, { x: s[0], y: s[1] }, { x: s[0] + fall[0] * n, y: s[1] + fall[1] * n }, { x: s[0] - fall[1] * hw, y: s[1] + fall[0] * hw }, o.k === 'tree' ? 'tree' : 'box', S.night ? .3 : .55) } } else { x.fillStyle = 'rgba(8,16,24,.3)'; x.beginPath(); x.ellipse(s[0] + ww * .15, s[1], ww * .42, ww * .14, 0, 0, 7); x.fill() }
      const q0 = mip(a, hh * (devicePixelRatio || 1)), q = S.night ? dim(q0) : q0; x.imageSmoothingEnabled = hh * (devicePixelRatio || 1) < q.height; x.drawImage(q, s[0] - ww / 2, s[1] - hh, ww, hh)
      if (!S.night && Lg && o.k === 'tree' && hh > 14) { const th = Lg.thin(a); if (th) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = .16; x.drawImage(th, s[0] - ww / 2, s[1] - hh, ww, hh); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over' } }
    }]) }
  m.holes.forEach(q => { const p = q.line[q.line.length - 1]; if (near(l, p)) up.push([toScreen(l, p)[1], () => flag(x, l, p, S, q.n === S.hole)]) }); S.bodies.forEach(b => { if (near(l, b.p, 90)) up.push([toScreen(l, b.p)[1] + (b.me ? 900 : 0), () => golfer(x, l, b, S)]) }); up.sort((a, b) => a[0] - b[0]).forEach(u => u[1]())
  finish(x, S, w, h, false)
  if (S.target) { const s = toScreen(l, S.target); x.strokeStyle = '#17121F'; x.lineWidth = 7; x.beginPath(); x.arc(s[0], s[1], 17, 0, 7); x.stroke(); x.strokeStyle = '#FFD84A'; x.lineWidth = 3.5; x.stroke(); x.beginPath(); x.moveTo(s[0] - 25, s[1]); x.lineTo(s[0] - 9, s[1]); x.moveTo(s[0] + 9, s[1]); x.lineTo(s[0] + 25, s[1]); x.moveTo(s[0], s[1] - 25); x.lineTo(s[0], s[1] - 9); x.moveTo(s[0], s[1] + 9); x.lineTo(s[0], s[1] + 25); x.stroke() }
  if (S.ball) { const s = toScreen(l, S.ball); x.fillStyle = '#fff'; x.strokeStyle = '#17121F'; x.lineWidth = 2; x.beginPath(); x.arc(s[0], s[1], 6, 0, 7); x.fill(); x.stroke() }
  if (S.draft.length) { path(x, l, S.draft, S.draft.length > 2); x.fillStyle = 'rgba(255,216,74,.35)'; if (S.draft.length > 2) x.fill(); x.strokeStyle = '#FFD84A'; x.lineWidth = 3; x.stroke(); S.draft.forEach(p => { const s = toScreen(l, p); x.fillStyle = '#fff'; x.beginPath(); x.arc(s[0], s[1], 5, 0, 7); x.fill() }) }
  if (S.pickGreens) m.green.forEach((q, i) => { const c = centroid(q.r), used = m.holes.filter(h => h.green === i).map(h => h.n); if (near(l, c)) { path(x, l, q.r); x.strokeStyle = used.length ? '#8FD0FF' : '#FFD84A'; x.lineWidth = 3; x.stroke(); const s = toScreen(l, c); pill(x, used.length ? String(used.join(', ')) : '?', s[0], s[1], { size: 16, bg: used.length ? '#0B2A5A' : '#D9640F' }) } })
}
/** Moving water that mirrors the desert sky, using the game's wave and reflection code on just the water pixels in view. */
const WG: { key: string; c: HTMLCanvasElement | null; im: ImageData | null; g32: Uint32Array | null; G: any; t: number; n: number } = { key: '', c: null, im: null, g32: null, G: null, t: 0, n: 0 }
let skyC: HTMLCanvasElement[] | null = null
function water(x: CanvasRenderingContext2D, l: Lens, S: Scene, w: number, h: number) {
  const L = light()!, seen = S.map.water.filter(q => { const s = q.r.map(p => toScreen(l, p)); return Math.max(...s.map(p => p[0])) > 0 && Math.min(...s.map(p => p[0])) < w && Math.max(...s.map(p => p[1])) > 0 && Math.min(...s.map(p => p[1])) < h }); if (!seen.length) return
  const cw = Math.ceil(w / 2), ch = Math.ceil(h / 2), key = [cw, ch, l.z.toFixed(3), l.f.o.map(v => v.toFixed(1)), S.cam.rot, S.map.id, S.map.rev, S.night].join()
  if (WG.key !== key) { WG.key = key; WG.t = -1e9; if (!WG.c || WG.c.width !== cw || WG.c.height !== ch) { WG.c = document.createElement('canvas'); WG.c.width = cw; WG.c.height = ch } const y = WG.c.getContext('2d', { willReadFrequently: true })!; y.clearRect(0, 0, cw, ch); y.save(); y.scale(.5, .5); y.fillStyle = '#000'; for (const q of seen) { path(y, l, q.r); y.fill() } y.restore(); const im = y.getImageData(0, 0, cw, ch), D = im.data; WG.im = im; WG.g32 = new Uint32Array(D.buffer); WG.G ??= L.buf(); const G = WG.G; L.grow(G, cw * ch); G.n = 0; const at = (i: number, j: number) => i < 0 || j < 0 || i >= cw || j >= ch || D[(j * cw + i) * 4 + 3] > 120, K = S.night ? .34 : 1
    const on = new Uint8Array(cw * ch); for (let q = 0; q < cw * ch; q++) on[q] = D[q * 4 + 3] > 120 ? 1 : 0
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const q = j * cw + i; if (!on[q]) { WG.g32[q] = 0; continue } const p = toWorld(l, [i * 2 + 1, j * 2 + 1]), down = .62 + (j / ch) * .22, n = G.n++, edge = !at(i - 1, j) || !at(i + 1, j) || !at(i, j - 1) || !at(i, j + 1); G.i[n] = q; G.x[n] = p[0] * .9144; G.y[n] = p[1] * .9144; G.dx[n] = (i / cw - .5) * .4; G.dy[n] = Math.sqrt(1 - down * down); G.dz[n] = -down; G.f[n] = .3 / Math.max(.4, l.z); const c = edge ? [201, 232, 228] : [30, 104, 158]; G.c[n] = ((255 << 24) | ((c[2] * K) << 16) | ((c[1] * K) << 8) | (c[0] * K)) >>> 0 } }
  if (S.t - WG.t > 95) { WG.t = S.t; if (!skyC) { const mk = (a: string, b: string, d: string) => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const y = c.getContext('2d')!, g = y.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, a); g.addColorStop(.7, b); g.addColorStop(1, d); y.fillStyle = g; y.fillRect(0, 0, 256, 64); return c }; skyC = [mk('#1a70e6', '#9fd4f6', '#f4dcb4'), mk('#0c0a24', '#241c4a', '#5a3a5a')] }
    L.sky([[skyC[S.night ? 1 : 0], 1, S.night ? '#0c0a24' : '#0f5fdc']], S.night ? 'gpsN' : 'gpsD', { sunU: SUN_AT / 360, sunEl: .38, sun: S.night ? 0 : 1, cloud: 0, warm: .95 }); L.water(WG.g32!, WG.G, S.t / 1000, { chop: .25, wa: .8, bearing: S.cam.rot * Math.PI / 180, fast: false }); WG.c!.getContext('2d')!.putImageData(WG.im!, 0, 0) }
  x.imageSmoothingEnabled = false; x.drawImage(WG.c!, 0, 0, cw * 2, ch * 2)
}
/** Colour grade and drifting desert dust, last of all, under the buttons. */
let dustT = 0
export function finish(x: CanvasRenderingContext2D, S: Scene, w: number, h: number, still: boolean) { const L = light(); if (S.view !== 'tour' || !L) return; L.grade(x, w, h, 'desert', S.night ? 1 : 0); if (!still) { const dt = Math.min(.2, (S.t - dustT) / 1000); dustT = S.t; L.dust(x, w, h, dt, { sx: w * .2, sy: h * .3, a: S.night ? .25 : .32, wind: .3, col: S.night ? '190,200,255' : '255,214,150' }) } }
/** The green sits at the top: turn the map to the bearing from tee to green. */
export function holeRot(m: CourseMap, n: number) { const h = holeOf(m, n); if (!h || !hasTee(h)) return 0; const a = h.line[0], b = h.line[h.line.length - 1]; return Math.round(((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360) * 10) / 10 }
/** Frame the rest of the hole between the yardage panel and the bottom bar. */
export function fit(m: CourseMap, n: number, w: number, h: number, from: P | null, v: ViewKind, top = 150, bottom = 190): Cam {
  const H = holeOf(m, n), g = greenOf(m, n); if (!H || !g) { const b = m.box; return { c: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], z: Math.min(w / (b[2] - b[0]), (h - top - bottom) / (b[3] - b[1])) * 1.05, rot: 0 } }
  const rot = holeRot(m, n), c = centroid(g.r), mine = from && dist(from, c) < 720 ? [from] : [H.line[0]], f = frame(c, rot), line = from && mine[0] === from ? H.line.filter(p => dist(p, c) < dist(from, c)) : H.line, q = [...g.r, ...mine, ...line].map(p => into(f, p)), x0 = Math.min(...q.map(p => p[0])), x1 = Math.max(...q.map(p => p[0])), y0 = Math.min(...q.map(p => p[1])), y1 = Math.max(...q.map(p => p[1])), t = tiltOf(v), room = h - top - bottom
  const z = Math.max(.3, Math.min(6, Math.min((w - 90) / Math.max(26, x1 - x0), room / Math.max(30, y1 - y0) / t))), cy = (y0 + y1) / 2 + ((top - bottom) / 2) / z / t; return { c: out(f, [(x0 + x1) / 2, cy]), z, rot }
}
export { greenYards }
