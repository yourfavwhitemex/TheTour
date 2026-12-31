/** The GPS screen's own live state: this phone's position, other golfers' positions, and the simulator. Nothing here touches scores or trip records. */
import { useSyncExternalStore } from 'react'
import { step, onHole, type Fix, type Track } from './track'
import { alongWay, dist, heightAt, holeOf, length, mid, toLL, toLine, toXY, type CourseMap, type LL, type P } from './geo'
import { cfg, sb } from '../store/remote'
import { write, loadAll } from '../store/db'
import { isLocal } from '../store/store'

export type Mode = 'off' | 'live' | 'sim' | 'preview'
export type ViewKind = 'tour' | 'photo' | 'map'
export type Who = 'me' | 'group' | 'all'
export interface Other { id: string; track: Track; at: number; hole: number }
export interface SimOpts { how: 'walk' | 'cart' | 'stand'; rate: number; drift: boolean; everyone: boolean; lost: boolean; paused: boolean }
interface S { mode: Mode; problem: '' | 'denied' | 'none' | 'timeout' | 'far'; me: Track | null; others: Record<string, Other>; hole: number; auto: boolean; view: ViewKind; who: Who; night: boolean | null; follow: boolean; target: P | null; sharing: string | null; sim: SimOpts; tick: number }
const start: S = { mode: 'off', problem: '', me: null, others: {}, hole: 1, auto: true, view: 'tour', who: 'group', night: null, follow: true, target: null, sharing: null, tick: 0,
  sim: { how: 'walk', rate: 6, drift: false, everyone: false, lost: false, paused: false } }
let s: S = start
const subs = new Set<() => void>()
export const live = () => s
export function put(p: Partial<S>) { s = { ...s, ...p }; subs.forEach(f => f()) }
export const useLive = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => s)
/** Remembered on this phone. */
const KEEP = ['view', 'who'] as const
export async function recall() { try { const m = new Map(await loadAll<any>('meta')), k = m.get('gps'); if (k) put({ ...Object.fromEntries(KEEP.filter(x => k[x] != null).map(x => [x, k[x]])) }) } catch { /* defaults are fine */ } }
export function setPref(p: Partial<Pick<S, 'view' | 'who'>>) { put(p); void write([['meta', 'gps', Object.fromEntries(KEEP.map(k => [k, s[k]]))]]).catch(() => {}) }

let map: CourseMap | null = null, watch: number | null = null, clock: ReturnType<typeof setInterval> | undefined
export function useMapFor(m: CourseMap | null) { const was = map; map = m; if (m && was && was.id !== m.id) { put({ me: null, others: {}, target: null }); if (s.mode === 'sim') placeSim() } }
export const holes = (m: CourseMap) => m.holes.map(h => ({ n: h.n, line: h.line }))
export function setHole(n: number, auto = false) { if (n === s.hole) return; put({ hole: n, target: null, auto: auto ? s.auto : s.auto }); if (s.mode === 'sim' && !auto) placeSim() }
function take(f: Fix) { const me = step(s.me, f), h = map && s.auto && me.odd === 0 ? onHole(holes(map), me.at, s.hole, toLine) : s.hole; put({ me, problem: '', ...(h !== s.hole ? { hole: h, target: null } : {}) }) }

// ---------- this phone ----------
export function startLive() {
  stop(); if (typeof navigator === 'undefined' || !navigator.geolocation) { put({ mode: 'off', problem: 'none' }); return }
  put({ mode: 'live', problem: '', me: null })
  watch = navigator.geolocation.watchPosition(p => {
    if (!map || s.mode !== 'live') return; const c = p.coords, xy = toXY(map, [c.latitude, c.longitude]), b = map.box
    if (xy[0] < b[0] - 900 || xy[0] > b[2] + 900 || xy[1] < b[1] - 900 || xy[1] > b[3] + 900) { put({ problem: 'far', me: null }); return }
    take({ xy, acc: c.accuracy * 1.0936, at: p.timestamp || Date.now(), speed: c.speed == null ? null : c.speed * 1.0936, heading: c.heading }); void share()
  }, e => put(e.code === 1 ? { problem: 'denied', mode: 'off' } : { problem: s.me ? '' : 'timeout' }), { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 })
}
export function stop() { if (watch != null) navigator.geolocation?.clearWatch(watch); watch = null; clearInterval(clock); clock = undefined; put({ mode: 'off', me: null, others: s.mode === 'sim' ? {} : s.others, target: null }) }
/** Put yourself somewhere by hand to look around. Always labelled as a preview. */
export function preview(p: P) { if (s.mode === 'live') stop(); if (s.mode === 'sim') { sims.set('me', { ...sims.get('me')!, p }); take({ xy: p, acc: 4, at: simNow += 1000 }); return } clearInterval(clock); put({ mode: 'preview', me: { at: p, acc: 0, time: Date.now(), shown: p, heading: 0, motion: 'still', speed: 0, odd: 0, trail: [] }, target: null }) }

// ---------- everyone else ----------
let sent = 0, busy = false
export const canShare = (trip: string) => !!sb && !isLocal(trip)
let who: { trip: string; round: string; player: string } | null = null
export function setSharing(on: { trip: string; round: string; player: string } | null) { const old = who; who = on; sent = 0; put({ sharing: on?.round ?? null }); if (on) void share(); else if (old && sb) void sb.from('locations').delete().eq('player_id', old.player).then(() => {}) }
async function share() {
  if (!who || !sb || s.mode !== 'live' || !s.me || !map || busy) return; const gap = s.me.motion === 'still' ? 30000 : 8000; if (Date.now() - sent < gap) return
  sent = Date.now(); busy = true; const [lat, lon] = toLL(map, s.me.at)
  try { const { error } = await sb.from('locations').upsert({ player_id: who.player, trip_id: who.trip, round_id: who.round, lat, lon, acc: s.me.acc, heading: s.me.heading, motion: s.me.motion, hole: s.hole }); if (error && /round is over|row-level/.test(error.message)) { who = null; put({ sharing: null }) } } catch { sent = 0 } finally { busy = false }
}
const seen = (r: any) => { if (!map || !r?.player_id || s.mode === 'sim') return; const o = s.others[r.player_id], xy = toXY(map, [r.lat, r.lon]), at = Date.parse(r.at), t = step(o?.track ?? null, { xy, acc: r.acc ?? 10, at, heading: r.heading }); put({ others: { ...s.others, [r.player_id]: { id: r.player_id, at, hole: r.hole, track: { ...t, heading: r.heading ?? t.heading, motion: r.motion ?? t.motion } } } }) }
/** Follow the golfers who chose to share. */
export function listen(trip: string, round: string, me: string | null): () => void {
  if (!canShare(trip)) return () => {}; let on = true
  const all = async () => { const { data } = await sb!.from('locations').select('*').eq('round_id', round); if (on) { const ids = new Set((data ?? []).map((r: any) => r.player_id)); if (s.mode !== 'sim') put({ others: Object.fromEntries(Object.entries(s.others).filter(([k]) => ids.has(k))) }); (data ?? []).filter((r: any) => r.player_id !== me).forEach(seen) } }
  void all(); const t = setInterval(() => { if (document.visibilityState === 'visible') void all() }, 12000)
  const ch = sb!.channel('loc:' + round).on('postgres_changes', { event: '*', schema: 'public', table: 'locations', filter: `round_id=eq.${round}` } as any, (p: any) => { if (p.new?.player_id && p.new.player_id !== me) seen(p.new) }).subscribe()
  return () => { on = false; clearInterval(t); void sb!.removeChannel(ch) }
}
export const STALE = 90000
void cfg

// ---------- simulator ----------
interface Sim { hole: number; d: number; p: P; side: number; pace: number; wait: number }
const sims = new Map<string, Sim>(); let cast: string[] = [], simNow = 0, seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
/** `ids` is me first, then the other golfers in playing order (foursomes one after another). */
export function startSim(ids: string[]) { if (watch != null) navigator.geolocation?.clearWatch(watch); watch = null; cast = ids; simNow = Date.now(); put({ mode: 'sim', problem: '', me: null, others: {} }); placeSim(); clearInterval(clock); clock = setInterval(tickSim, 500) }
function placeSim() {
  if (!map) return; const list = map.holes.map(h => h.n), at = Math.max(0, list.indexOf(s.hole)); sims.clear(); simNow += 60000
  const put1 = (id: string, k: number, i: number) => { const h = holeOf(map!, list[(k + list.length) % list.length])!; sims.set(id, { hole: h.n, d: 0, p: [h.line[0][0] + (i % 2 ? 3 : -3) * (i % 4 > 1 ? 2 : .6), h.line[0][1] + (i % 4)], side: ((i * 37) % 23) - 11, pace: .86 + (i * 13 % 9) / 30, wait: i * 1.5 }) }
  put1('me', at, 0); put({ me: null, others: {} }); if (s.sim.everyone) cast.slice(1).forEach((id, i) => put1(id, at + Math.floor((i + 1) / 4) * (at + 2 < list.length ? 1 : -1), i + 1)); emit(true)
}
export function setSim(p: Partial<SimOpts>) { const was = s.sim; put({ sim: { ...was, ...p } }); if (p.everyone != null && p.everyone !== was.everyone) placeSim() }
function tickSim() {
  if (!map || s.sim.paused || document.visibilityState !== 'visible') return; const dt = .5 * s.sim.rate; simNow += dt * 1000
  for (const [id, q] of sims) {
    const h = holeOf(map, q.hole); if (!h) continue; if (q.wait > 0) { q.wait -= dt; continue }
    const how = id === 'me' ? s.sim.how : q.side % 2 ? 'cart' : 'walk'; if (how === 'stand') continue
    const L = length(h.line), v = (how === 'cart' ? 6.2 : 1.55) * q.pace; q.d += v * dt
    if (q.d >= L) { q.wait = 45; const next = map.holes[map.holes.findIndex(x => x.n === h.n) + 1]; if (next) { q.hole = next.n; q.d = 0 } else q.d = L; continue }
    const w = Math.sin(Math.min(1, q.d / L) * Math.PI) * q.side; let k = 1, left = q.d; while (k < h.line.length - 1 && left > dist(h.line[k - 1], h.line[k])) left -= dist(h.line[k - 1], h.line[k++])
    const a = h.line[k - 1], b = h.line[k], l = dist(a, b) || 1, c = mid(a, b, left / l); q.p = [c[0] + (b[1] - a[1]) / l * w, c[1] - (b[0] - a[0]) / l * w]
  }
  emit(false)
}
function emit(first: boolean) {
  const noise = (): P => s.sim.drift ? [(rnd() + rnd() - 1) * 9, (rnd() + rnd() - 1) * 9] : [0, 0], wild = s.sim.drift && rnd() < .06 ? 140 : 0, acc = s.sim.drift ? 9 + rnd() * 12 : 4, others: Record<string, Other> = {}
  for (const [id, q] of sims) { const n = noise(), xy: P = [q.p[0] + n[0] + (id === 'me' ? wild : 0), q.p[1] + n[1]]; if (id === 'me') take({ xy, acc, at: first ? simNow : simNow }); else { const o = s.others[id]; others[id] = s.sim.lost && o ? o : { id, at: Date.now(), hole: q.hole, track: step(o?.track ?? null, { xy, acc, at: simNow }) } } }
  put({ others })
}
export const simHeight = (m: CourseMap, p: P) => heightAt(m, p)
export { alongWay }
export type { LL }
