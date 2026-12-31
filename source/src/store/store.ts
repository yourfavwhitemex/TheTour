import { fxOn, hear, show, sound } from '../ui/fx'
import { EXPENSES } from '../data/features'
import { useSyncExternalStore } from 'react'
import type { Audit, Base, TableName, Tables, TripData } from '../engine/types'
import { buildCards, type Card } from '../engine/handicap'
import { computeAll, type ScopeResult } from '../engine/competitions'
import { buildLedger, type Ledger } from '../engine/settlement'
import { arizonaTrip, buildEntries, uid, type Change } from '../data/build'
import { buildBadges, buildEvents, say, type Badge, type Mood, type StoryEvent } from '../engine/story'
import { characters, isCharacter } from '../data/characters'
import { loadAll, write } from './db'
import * as remote from './remote'

const TABLES: TableName[] = ['trips', 'players', 'courses', 'rounds', 'groups', 'round_players', 'competitions', 'entries', 'photos', 'scores', 'ctp_marks', 'results', 'payments', 'expenses', 'archives', 'shots', 'bags', 'maps', 'audit_log']
const AUDITED = new Set<TableName>(['trips', 'players', 'rounds', 'round_players', 'scores', 'competitions', 'entries', 'ctp_marks', 'results', 'payments', 'expenses'])
const QUIET_INSERT = new Set<TableName>(['entries', 'round_players', 'rounds', 'players', 'competitions'])
/** These ask you which value is right. Everything else merges field by field. */
const ASK = new Set<TableName>(['scores', 'ctp_marks'])
const SYS = ['version', 'updated_at', 'updated_by']

interface Pending { base: number; baseRow: any | null; at: number }
export interface Conflict { key: string; table: TableName; id: string; mine: any; theirs: any }
export interface Notice { id: string; text: string; tone: 'good' | 'info' | 'bad'; at: number; read?: boolean; undo?: () => void; who?: string; mood?: Mood }
interface State {
  ready: boolean; tripId: string | null; me: Record<string, string>; online: boolean; live: boolean; syncing: boolean; lastSync: number | null
  conflicts: Conflict[]; toasts: Notice[]; seenAt: Record<string, number>; react: { id: string; player: string; mood: Mood; big: boolean; text: string; kind: StoryEvent['kind'] } | null; prefs: { sound: boolean; alerts: boolean; ticker?: boolean; effects?: boolean }; error: string | null; tick: number; local: string[]
}
const rows = Object.fromEntries(TABLES.map(t => [t, new Map<string, any>()])) as { [K in TableName]: Map<string, Tables[K]> }
const pending = new Map<string, Pending>()
let state: State = { ready: false, tripId: null, me: {}, online: typeof navigator === 'undefined' || navigator.onLine, live: false, syncing: false, lastSync: null, conflicts: [], toasts: [], seenAt: {}, react: null, prefs: { sound: true, alerts: false }, error: null, tick: 0, local: [] }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()) }
export const get = () => state
export const useStore = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)
export const row = <T extends TableName>(t: T, id: string): Tables[T] | undefined => rows[t].get(id)
export const allRows = <T extends TableName>(t: T): Tables[T][] => [...rows[t].values()].filter(r => !r.deleted)
export const pendingCount = () => pending.size
export const isPending = (t: TableName, id: string) => pending.has(`${t}/${id}`)
const bump = () => set({ tick: state.tick + 1 })
/** Trips that live on this phone only: everything without Supabase, plus sample trips. */
export const isLocal = (t: string | null) => !remote.liveMode || !t || state.local.includes(t)
const meta = (k: string, v: unknown) => write([['meta', k, v]]).catch(storageFailed)
function storageFailed() { if (!state.error) set({ error: 'This phone is not letting the app save. Check free space, or turn off private browsing.' }) }

// ---------- derived data, recalculated once per change ----------
export interface TripView extends TripData { cards: Map<string, Card>; results_live: ScopeResult[]; ledger: Ledger; projected: Ledger; meId: string | null; isAdmin: boolean; events: StoryEvent[]; badges: Badge[]; archives: Tables['archives'][]; shots: Tables['shots'][]; bags: Tables['bags'][]; maps: Tables['maps'][]; trash: boolean; line: (e: StoryEvent) => string; player: (id: string) => Tables['players'] | undefined }
let memo: { key: string; view: TripView | null } = { key: '', view: null }
export function view(): TripView | null {
  const key = `${state.tripId}/${state.tick}/${state.me[state.tripId ?? '']}`
  if (memo.key === key) return memo.view
  const trip = state.tripId ? rows.trips.get(state.tripId) : undefined
  if (!trip || trip.deleted) { memo = { key, view: null }; return null }
  const of = <T extends TableName>(t: T): Tables[T][] => [...rows[t].values()].filter(r => r.trip_id === trip.id && !r.deleted)
  const d: TripData = {
    trip, players: of('players').filter(p => p.active).sort((a, b) => a.sort - b.sort), courses: of('courses'), rounds: of('rounds').sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq),
    groups: of('groups').sort((a, b) => a.no - b.no), round_players: of('round_players'), scores: of('scores'), competitions: of('competitions').sort((a, b) => a.sort - b.sort), entries: of('entries'), ctp_marks: of('ctp_marks'),
    results: of('results'), payments: of('payments'), expenses: EXPENSES ? of('expenses') : [], audit_log: of('audit_log').filter(a => EXPENSES || a.entity !== 'expenses').sort((a, b) => b.at.localeCompare(a.at)),
  }
  const names = new Map([...rows.players.values()].map(p => [p.id, p])), cards = buildCards(d), res = computeAll(d, cards), me = state.me[trip.id] ?? null
  const events = buildEvents(d, cards, res), trash = trip.settings.trash_talk !== false, short = (id: string) => { const p = names.get(id); return p ? p.nickname || p.name : 'Someone' }
  const v: TripView = { ...d, events, badges: buildBadges(d, cards, res, events), archives: of('archives').sort((a, b) => b.saved_at.localeCompare(a.saved_at)), shots: of('shots'), bags: of('bags'), maps: of('maps'), trash, line: e => say(e, short, trash), cards, results_live: res, ledger: buildLedger(d, res), projected: buildLedger(d, res, 'projected'), meId: me, isAdmin: !!me && (isLocal(trip.id) || names.get(me)?.role === 'admin'), player: id => names.get(id) }
  memo = { key, view: v }; return v
}
export const useTrip = () => { useStore(); return view() }

// ---------- writing ----------
const strip = (r: any) => { if (!r) return r; const o = { ...r }; SYS.forEach(k => delete o[k]); return o }
const pick = (r: any, k: string[]) => Object.fromEntries(k.filter(x => r[x] != null).map(x => [x, r[x]]))
const same = (a: any, b: any) => stable(strip(a)) === stable(strip(b))
const stable = (v: any): string => JSON.stringify(v, (_k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => a.localeCompare(b))) : typeof x === 'string' && /^\d{4}-\d\d-\d\dT/.test(x) ? new Date(x).toISOString() : x)
/** Save here first (works with no signal), then send. Every caller goes through this. */
export function commit(changes: Change[], action?: string): void {
  const disk: Parameters<typeof write>[0] = [], now = new Date().toISOString()
  for (const { table, row: patch } of changes) {
    const old = rows[table].get(patch.id) as any, next = { deleted: false, ...old, ...patch, updated_at: now } as Base
    if (old && same(old, next)) continue
    rows[table].set(next.id, next as any); const k = `${table}/${next.id}`; disk.push(['rows', k, next])
    if (!isLocal(next.trip_id)) { if (!pending.has(k)) { const p = { base: old?.version ?? 0, baseRow: old ?? null, at: Date.now() }; pending.set(k, p); disk.push(['pending', k, p]) } }
    else if (AUDITED.has(table) && (old || !QUIET_INSERT.has(table)) && !(table === 'trips' && !old)) {
      const a: Audit = { id: uid(), trip_id: next.trip_id, at: now, by_name: rows.players.get(state.me[next.trip_id] ?? '')?.name ?? '', entity: table, entity_id: next.id, action: action ?? (old ? 'update' : 'insert'), before: old ? strip(old) : null, after: strip(next) }
      rows.audit_log.set(a.id, a); disk.push(['rows', `audit_log/${a.id}`, a])
    }
  }
  if (!disk.length) return
  write(disk).catch(storageFailed); bump(); void flush()
}

// ---------- syncing ----------
let flushing = false, again = false, unsub: (() => void) | null = null, timer: ReturnType<typeof setInterval> | undefined, retry: ReturnType<typeof setTimeout> | undefined
function applyServer(table: TableName, r: any, quiet = false): boolean {
  const k = `${table}/${r.id}`, old = rows[table].get(r.id) as any
  if (pending.has(k)) return false                          // our unsent edit wins on screen until it is compared at send time
  if (old?.version && old.version >= r.version) return false
  rows[table].set(r.id, r); void write([['rows', k, r]]).catch(storageFailed)
  if (!quiet) announce(table, old, r)
  return true
}
/** Field-by-field merge. Returns null when both sides changed the same field to different values. */
export function merge(base: any, mine: any, theirs: any): any | null {
  const out = { ...theirs }
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (SYS.includes(k)) continue
    const m = stable(mine[k]), t = stable(theirs[k]), b = stable(base?.[k])
    if (m === t || m === b) continue
    if (t !== b) return null
    out[k] = mine[k]
  }
  return out
}
export async function flush(): Promise<void> {
  if (isLocal(state.tripId) || !state.me[state.tripId!]) return
  if (flushing) { again = true; return }
  flushing = true; set({ syncing: true }); let offline = false
  try {
    do {
      again = false
      const order = [...pending].filter(([k]) => !state.conflicts.some(c => c.key === k)).sort((a, b) => TABLES.indexOf(a[0].split('/')[0] as TableName) - TABLES.indexOf(b[0].split('/')[0] as TableName) || a[1].at - b[1].at)
      const fresh = new Map<TableName, string[]>()
      for (const [k, p] of order) if (!p.base) { const t = k.split('/')[0] as TableName; fresh.set(t, [...(fresh.get(t) ?? []), k]) }
      for (const [table, keys] of fresh) for (let i = 0; keys.length > 4 && i < keys.length; i += 100) {
        const part = keys.slice(i, i + 100), sent = part.map(k => rows[table].get(k.slice(table.length + 1)) as any).filter(Boolean), done = await remote.pushMany(table, sent)
        for (const x of done ?? []) { const k = `${table}/${x.id}`; if (same(rows[table].get(x.id), sent.find(s => s.id === x.id))) { pending.delete(k); rows[table].set(x.id, x); await write([['rows', k, x], ['pending', k, undefined]]) } else { const np = { base: x.version, baseRow: x, at: Date.now() }; pending.set(k, np); await write([['pending', k, np]]) } }
      }
      for (const [k] of order) {
        const p = pending.get(k); if (!p) continue
        const i = k.indexOf('/'), table = k.slice(0, i) as TableName, id = k.slice(i + 1), sent = rows[table].get(id) as any
        if (!sent) { pending.delete(k); continue }
        const r = await remote.push(table, sent, p.base)
        const cur = rows[table].get(id) as any, changed = !same(cur, sent)
        if (r.ok) {
          if (changed) { const np = { base: r.row.version, baseRow: r.row, at: Date.now() }; pending.set(k, np); await write([['pending', k, np]]); again = true }
          else { pending.delete(k); rows[table].set(id, r.row); await write([['rows', k, r.row], ['pending', k, undefined]]) }
        } else if (r.kind === 'offline') { offline = true; break }
        else if (r.kind === 'conflict') {
          const m = same(cur, r.row) ? r.row : ASK.has(table) ? merge(p.baseRow, cur, table === 'scores' ? { ...r.row, ...pick(cur, ['putts', 'water', 'path', 'scored_at']) } : r.row) : merge(p.baseRow, cur, r.row) ?? { ...r.row, ...strip(cur) }
          if (!m) { set({ conflicts: [...state.conflicts.filter(c => c.key !== k), { key: k, table, id, mine: cur, theirs: r.row }] }); continue }
          if (same(m, r.row)) { pending.delete(k); rows[table].set(id, r.row); await write([['rows', k, r.row], ['pending', k, undefined]]) }
          else { const np = { base: r.row.version, baseRow: r.row, at: p.at }, nr = { ...m, version: r.row.version }; pending.set(k, np); rows[table].set(id, nr); await write([['rows', k, nr], ['pending', k, np]]); again = true }
        } else { // refused: put back what the server has
          pending.delete(k); if (r.row) rows[table].set(id, r.row); else rows[table].delete(id)
          await write([['rows', k, r.row ?? undefined], ['pending', k, undefined]]); toast(r.message, 'bad')
        }
      }
    } while (again && !offline)
  } catch (e) { offline = true; console.warn('sync', e) }
  flushing = false; set({ syncing: false, online: offline ? false : state.online, tick: state.tick + 1 })
  clearTimeout(retry); if (offline) retry = setTimeout(() => { void sync() }, 8000)
}
export async function sync(): Promise<void> {
  const t = state.tripId; if (isLocal(t) || !t || !state.me[t]) return
  let n = 0
  try {
    const ck = 'cursor:' + t, first = !cursors[t], since = cursors[t] ? new Date(Date.parse(cursors[t]) - 15000).toISOString() : null; let max = cursors[t] ?? ''
    for (const table of TABLES) {
      if (table === 'photos') continue
      const was = n; for (const r of await remote.pull(table, t, since)) { if (applyServer(table, r, first)) n++; if (!max || Date.parse(r.updated_at) > Date.parse(max)) max = r.updated_at }
      if (n > was && !first) bump()   // show each piece as it lands: the next one may hang in a dead zone
    }
    if (first && !rows.trips.get(t)) { toast('You no longer have access to this trip. Ask the admin, then join again.', 'bad'); return }
    cursors[t] = max; void meta(ck, max); set({ online: true, lastSync: Date.now(), tick: n ? state.tick + 1 : state.tick })
  } catch (e) { set({ online: false, tick: n ? state.tick + 1 : state.tick }); console.warn('pull', e);   // signal died part way: still show what did arrive
    clearTimeout(retry); retry = setTimeout(() => { void sync() }, 8000); return }
  await flush()
}
const cursors: Record<string, string> = {}
function connect() {
  unsub?.(); unsub = null; clearInterval(timer); const t = state.tripId
  if (isLocal(t) || !t || !state.me[t]) return
  unsub = remote.subscribe(t, (table, r) => { if (rows[table] && applyServer(table, r)) bump() }, live => { if (live !== state.live) set({ live }); if (live) void sync() })
  timer = setInterval(() => { if (document.visibilityState === 'visible' && (!state.live || pending.size || Date.now() - (state.lastSync ?? 0) > 60000)) void sync() }, 6000)
  void sync()
}
export function resolveConflict(c: Conflict, keep: 'mine' | 'theirs') {
  const { key: k, table, id } = c; set({ conflicts: state.conflicts.filter(x => x.key !== k) })
  if (keep === 'theirs') { pending.delete(k); rows[table].set(id, c.theirs); void write([['rows', k, c.theirs], ['pending', k, undefined]]) }
  else { const p = { base: c.theirs.version, baseRow: c.theirs, at: Date.now() }; pending.set(k, p); void write([['pending', k, p]]) }
  bump(); void flush()
}
const photoAsked = new Set<string>()
export function photo(id: string | null | undefined): string | null {
  if (!id) return null
  const p = rows.photos.get(id); if (p) return p.data
  if (remote.liveMode && !photoAsked.has(id)) { photoAsked.add(id); remote.getRow('photos', id).then(r => { if (r) { applyServer('photos', r, true); bump() } else setTimeout(() => { photoAsked.delete(id); bump() }, 15000) }).catch(() => photoAsked.delete(id)) }
  return null
}

// ---------- alerts ----------
export function toast(text: string, tone: Notice['tone'] = 'info', undo?: () => void, who?: string, mood?: Mood) {
  const n: Notice = { id: uid(), text, tone, at: Date.now(), undo, who, mood }; set({ toasts: [n] }); if (tone !== 'info') sound(tone === 'bad' ? 'bad' : 'good'); setTimeout(() => dismiss(n.id), undo ? 6000 : who ? 4600 : 3800)
}
export const dismiss = (id: string) => set({ toasts: state.toasts.filter(t => t.id !== id) })
export const readFeed = (trip: string) => { const seenAt = { ...state.seenAt, [trip]: Date.now() }; set({ seenAt }); void meta('seenAt', seenAt) }
export const clearReact = () => { if (state.react) set({ react: null }) }
const told = new Map<string, Set<string>>()
/** New things worth hearing about, from any phone. Called after every change; old news stays in the feed without a pop-up. */
export function announceNews(v: TripView, mine: string | null) {
  const first = !told.has(v.trip.id), seen = told.get(v.trip.id) ?? new Set<string>(); told.set(v.trip.id, seen)
  const fresh = v.events.filter(e => !seen.has(e.id)); fresh.forEach(e => seen.add(e.id)); if (first) return
  const now = fresh.filter(e => e.at && Math.abs(Date.now() - Date.parse(e.at)) < 6 * 60000), big = now.filter(e => e.loud === 2).sort((a, b) => Number(!!b.big) - Number(!!a.big))[0]
  // the person holding the phone sees the golfer react right where they are scoring; everyone gets the headline
  const here = now.find(e => mine && e.id.endsWith(mine) && e.mood !== 'idle' && !['lead', 'signs', 'round_in', 'hardest'].includes(e.kind)), victory = now.find(e => e.kind === 'lead')
  const act = victory && here?.who[0] === victory.who[0] ? victory : here
  if (act) set({ react: { id: act.id, player: act.who[0], mood: act.mood, big: !!act.big, text: v.line(act), kind: act.kind } })
  const head = big && big !== act ? big : null
  if (head) { toast(v.line(head), 'info', undefined, head.who[0], head.mood); show(head.kind); alertPhone(v.line(head)) }
  const loud = act ?? big; if (loud) hear(loud.kind)
}
const alertPhone = (body: string) => { if (state.prefs.alerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') navigator.serviceWorker?.ready.then(r => r.showNotification('GOLFFELLAS', { body, icon: 'icon-192.png', tag: 'gf' })).catch(() => {}) }
/** Round locks and payments that arrive from other phones. Scores speak through the feed. */
function announce(table: TableName, old: any, r: any) {
  if (r.trip_id !== state.tripId) return
  if (table === 'rounds' && old && old.status !== r.status) { const t = r.status === 'locked' ? `${r.name} is locked` : `${r.name} was reopened: ${r.status_reason}`; toast(t); alertPhone(t) }
  if (table === 'payments' && !old && r.kind === 'settle' && !r.is_void && r.to_id === state.me[r.trip_id]) toast(`${rows.players.get(r.from_id)?.name ?? 'Someone'} marked a payment to you`, 'good', undefined, r.to_id, 'pump')
}
/** Trips made before Zach and Curtis had art, or before a new golfer joined the game: match by name. Only on trips that live on this phone. */
export function adoptCharacters() {
  for (const t of allRows('trips')) {
    if (!isLocal(t.id)) continue; const ps = allRows('players').filter(p => p.trip_id === t.id && p.active), used = new Set(ps.map(p => p.avatar))
    const ch = ps.filter(p => p.avatar === 'mystery').flatMap(p => { const c = characters().find(c => c.name.toLowerCase() === p.name.trim().toLowerCase() && !used.has(c.id)); if (!c || !isCharacter(c.id)) return []; used.add(c.id); return [{ table: 'players', row: { ...p, avatar: c.id } } as Change] })
    for (const p of ps) if (p.name === 'Big Jesse' && p.avatar === 'big-jesse') ch.push({ table: 'players', row: { ...p, name: 'Chop' } })   // he goes by Chop now
    // The money board plays the tournament every day now. Move untouched trips over; leave any with scores or paid buy-ins alone.
    const c = allRows('competitions').find(c => c.trip_id === t.id && c.type === 'net_tournament' && c.scope === 'trip' && !c.locked && c.buyin_cents === 2000 && c.description === 'Lowest total net score wins.'), en = c ? allRows('entries').filter(e => e.comp_id === c.id) : []
    if (c && c.round_ids.length && !en.some(e => e.paid_cents) && !allRows('scores').some(s => s.trip_id === t.id && s.gross != null)) ch.push({ table: 'competitions', row: { ...c, scope: 'round', description: 'Lowest net score wins.' } }, ...en.map((e): Change => ({ table: 'entries', row: { ...e, deleted: true } })), ...buildEntries(c, en.filter(e => e.active).map(e => e.player_id), 'round').map((e): Change => ({ table: 'entries', row: e })))
    if (ch.length) addLocalTrip(ch)
  }
}

// ---------- session ----------
const tune = () => { fxOn.sound = state.prefs.sound; fxOn.effects = state.prefs.effects !== false }
export const setPrefs = (p: Partial<State['prefs']>) => { const prefs = { ...state.prefs, ...p }; set({ prefs }); tune(); void meta('prefs', prefs) }
export const setMe = (trip: string, player: string) => { const me = { ...state.me, [trip]: player }; set({ me }); void meta('me', me); bump() }
export const openTrip = (id: string | null) => { set({ tripId: id }); void meta('trip', id); connect() }
export const tripChanges = (id: string): Change[] => TABLES.flatMap(t => [...rows[t].values()].filter(r => r.trip_id === id && !r.deleted).map(row => ({ table: t, row } as Change)))
/** Put a new trip on this phone only (no sending). */
export function addLocalTrip(changes: Change[], tripId?: string) {
  const disk: Parameters<typeof write>[0] = []
  if (tripId) { const local = [...state.local.filter(x => x !== tripId), tripId]; set({ local }); disk.push(['meta', 'local', local]) }
  for (const { table, row: r } of changes) { const x = { deleted: false, ...r } as any; rows[table].set(r.id, x); disk.push(['rows', `${table}/${r.id}`, x]) }
  write(disk).catch(storageFailed); bump()
}
export function forgetTrip(id: string) {
  const disk: Parameters<typeof write>[0] = [['meta', 'cursor:' + id, undefined]]; delete cursors[id]
  for (const t of TABLES) for (const [k, r] of rows[t]) if (r.trip_id === id) { rows[t].delete(k); pending.delete(`${t}/${k}`); disk.push(['rows', `${t}/${k}`, undefined], ['pending', `${t}/${k}`, undefined]) }
  const me = { ...state.me }; delete me[id]; disk.push(['meta', 'me', me]); void write(disk); set({ me }); if (state.tripId === id) openTrip(allRows('trips')[0]?.id ?? null); bump()
}
/** Create the trip online with this player as admin, then send everything already set up. */
export async function goLive(changes: Change[], adminId: string, pin: string): Promise<void> {
  if (changes.some(c => c.table === 'rounds' && (c.row as any).status === 'locked')) throw new Error('Reopen the locked rounds first, then put the trip online.')
  await remote.signIn()
  changes = changes.map(c => c.table === 'players' ? { ...c, row: { ...c.row, role: c.row.id === adminId ? 'admin' : 'player' } } as Change : c)
  const trip = changes.find(c => c.table === 'trips')!.row as any, admin = changes.find(c => c.table === 'players' && c.row.id === adminId)!.row as any
  const r = await remote.rpc('create_trip', { p_trip: trip, p_admin: admin, p_pin: pin })
  addLocalTrip(changes.filter(c => c.table !== 'audit_log')); const t = rows.trips.get(trip.id)!; rows.trips.set(trip.id, { ...t, join_code: r.join_code, invite_token: r.invite_token })
  const disk: Parameters<typeof write>[0] = []
  for (const { table, row: x } of changes) { if (table === 'trips' || x.id === adminId) continue; const p = { base: 0, baseRow: null, at: Date.now() }; pending.set(`${table}/${x.id}`, p); disk.push(['pending', `${table}/${x.id}`, p]) }
  const local = state.local.filter(x => x !== trip.id); set({ local }); disk.push(['meta', 'local', local])
  await write(disk).catch(storageFailed); setMe(trip.id, adminId); openTrip(trip.id)
}
export const peek = async (code: string) => { await remote.signIn(); return remote.rpc('peek_trip', { p_code: code }) }
export async function join(code: string, player: string | null, name: string | null, pin: string, avatar = 'mystery') {
  await remote.signIn(); const r = await remote.rpc('join_trip', { p_code: code, p_player_id: player, p_name: name, p_pin: pin, p_avatar: avatar }); setMe(r.trip_id, r.player_id); openTrip(r.trip_id)
}
export async function boot() {
  const [r, p, m] = await Promise.all([loadAll<any>('rows'), loadAll<Pending>('pending'), loadAll<any>('meta'), remote.ready()])
  for (const [k, v] of r) { const i = k.indexOf('/'); rows[k.slice(0, i) as TableName]?.set(k.slice(i + 1), v) }
  p.forEach(([k, v]) => pending.set(k, v)); const mm = new Map(m); mm.forEach((v, k) => { if (k.startsWith('cursor:')) cursors[k.slice(7)] = v })
  set({ local: mm.get('local') ?? [], me: mm.get('me') ?? {}, prefs: { ...state.prefs, ...mm.get('prefs') }, seenAt: mm.get('seenAt') ?? {} })
  adoptCharacters()
  let id = mm.get('trip') ?? null
  if (!remote.liveMode && !rows.trips.size) { const a = arizonaTrip(); addLocalTrip(a.changes, a.tripId); setMe(a.tripId, a.changes.find(c => c.table === 'players')!.row.id); id = a.tripId; void meta('trip', id) }
  set({ tripId: id && rows.trips.get(id) ? id : remote.liveMode ? id : allRows('trips')[0]?.id ?? null, ready: true, tick: 1 }); connect()
  tune(); addEventListener('online', () => { set({ online: true }); void sync() }); addEventListener('offline', () => set({ online: false }))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void sync() })
  navigator.storage?.persist?.().catch(() => {})
}
