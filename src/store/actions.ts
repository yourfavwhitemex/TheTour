import { EXPENSES } from '../data/features'
import type { CtpMark, Competition, CompType, Course, Player, Round, RoundPlayer, Entry } from '../engine/types'
import { entryId, scopesOf, totalPayouts, type ScopeResult } from '../engine/competitions'
import { netDoubleBogey } from '../engine/handicap'
import { buildCompetition, buildEntries, uid, type Change } from '../data/build'
import { allRows, clearReact, commit, isLocal, row, sync, toast, type TripView } from './store'
export { clearReact }
import { buildArchive, tripDone } from '../engine/story'

const now = () => new Date().toISOString()
/** The last score typed on this phone, so its golfer reacts here and not on everyone's screen. */
export const last = { score: null as string | null }
/** Same rule the database enforces, so the screen never offers a button that would be refused. */
export function canScore(v: TripView, round: Round, player: string): boolean {
  if (round.status === 'locked' || !v.meId) return false
  if (v.isAdmin || player === v.meId) return true
  const g = (p: string) => v.round_players.find(r => r.round_id === round.id && r.player_id === p)?.group_no, mine = g(v.meId), mode = v.trip.settings.scoring ?? 'keeper'
  if (mine == null || g(player) !== mine || mode === 'own') return false
  const keeper = v.groups.find(x => x.round_id === round.id && x.no === mine)?.scorekeeper_id
  return mode === 'group' || !keeper || keeper === v.meId
}
export function setScore(v: TripView, round: Round, player: string, hole: number, gross: number | null, picked_up = false) {
  if (!canScore(v, round, player)) return toast(round.status === 'locked' ? 'This round is locked' : 'Your group’s scorekeeper has this one', 'bad')
  const id = `${round.id}:${player}:${hole}`
  if (gross == null && !row('scores', id)) return
  const old = row('scores', id); last.score = id
  commit([{ table: 'scores', row: { id, trip_id: v.trip.id, round_id: round.id, player_id: player, hole, gross: gross == null ? null : Math.min(20, Math.max(1, gross)), picked_up: gross != null && picked_up, scored_at: gross == null ? null : old?.gross != null && old.scored_at ? old.scored_at : now() } }])
}
/** Optional taps: putts, balls in the water, cart path bounces. One more each tap, then back to blank. */
export function tapExtra(v: TripView, round: Round, player: string, hole: number, k: 'putts' | 'water' | 'path', max: number) {
  if (!canScore(v, round, player)) return
  const id = `${round.id}:${player}:${hole}`, old = row('scores', id), n = (old?.[k] ?? 0) + 1
  commit([{ table: 'scores', row: { id, trip_id: v.trip.id, round_id: round.id, player_id: player, hole, ...(old ? {} : { gross: null, picked_up: false }), [k]: n > max ? null : n } }])
}
export function pickUp(v: TripView, round: Round, player: string, hole: number) {
  const h = v.cards.get(`${round.id}:${player}`)?.holes[hole - 1]; if (h) setScore(v, round, player, hole, netDoubleBogey(h.par, h.strokes ?? 0), true)
}
export function setMark(v: TripView, comp: string, round: Round, hole: number, player: string, inches: number | null, on_green: boolean, photo_id: string | null, more: { club?: string | null; yards?: number | null; note?: string; how?: CtpMark['how'] } = {}) {
  if (!canScore(v, round, player)) return toast('You can mark shots for your own foursome', 'bad')
  const id = `${comp}:${round.id}:${hole}:${player}`, m = { id, trip_id: v.trip.id, comp_id: comp, round_id: round.id, hole, player_id: player, inches, on_green, photo_id, club: more.club || null, yards: more.yards || null, note: more.note?.trim() ?? '', how: more.how ?? null, marked_at: now() }
  commit([{ table: 'ctp_marks', row: m }])
}
export function savePhoto(v: TripView, data: string): string { const id = uid(); commit([{ table: 'photos', row: { id, trip_id: v.trip.id, data } }]); return id }

export function lockRound(v: TripView, r: Round) {
  const ch: Change[] = v.round_players.filter(x => x.round_id === r.id).map(x => ({ table: 'round_players', row: { id: x.id, locked_index: x.locked_index ?? v.player(x.player_id)?.handicap_index ?? null } }))
  commit([...ch, { table: 'rounds', row: { id: r.id, status: 'locked', status_reason: '' } }]); toast(`${r.name} is locked`, 'good')
}
export function reopenRound(v: TripView, r: Round, reason: string): boolean {
  if (v.trip.settings.finished_at) { toast('This trip is finished. Reopen the trip first', 'bad'); return false }
  if (v.results_live.some(x => x.final && x.rounds.some(y => y.id === r.id))) { toast('Payouts for this round are final. Reopen them in Money first', 'bad'); return false }
  commit([{ table: 'rounds', row: { id: r.id, status: 'open', status_reason: reason } }]); commit(v.round_players.filter(x => x.round_id === r.id).map(x => ({ table: 'round_players', row: { id: x.id, locked_index: null } }))); return true
}
const addToRound = (v: TripView, r: Round, pid: string, n: number): Change => ({ table: 'round_players', row: { id: `${r.id}:${pid}`, trip_id: v.trip.id, round_id: r.id, player_id: pid, group_no: Math.floor(n / 4) + 1, tee_id: v.courses.find(c => c.id === r.course_id)?.tees[0]?.id ?? '', locked_index: null, approved_by: null, dispute: '', deleted: false } as RoundPlayer })
/** Make sure every pot has an entry row for these players. Locked games are left alone. */
function fillEntries(v: TripView, comps: Competition[], pids: string[]): Change[] {
  return comps.filter(c => !c.locked).flatMap(c => buildEntries(c, pids)).filter(e => !row('entries', e.id) || row('entries', e.id)!.deleted).map(e => ({ table: 'entries', row: { ...e, deleted: false } }))
}
export function addPlayer(v: TripView, p: Partial<Player> & { name: string }) {
  const id = uid(), pl: Player = { trip_id: v.trip.id, nickname: '', avatar: 'mystery', handicap_index: null, hcp_locked: false, role: 'player', active: true, sort: Math.max(-1, ...v.players.map(x => x.sort)) + 1, ...p, id }
  commit([{ table: 'players', row: pl }, ...enroll(v, id)]); toast(`${p.name} is on the trip`, 'good')
}
/** Tee groups and pots for a player who isn't in them yet (also people who joined by link). */
export function enroll(v: TripView, id: string): Change[] {
  return [...v.rounds.filter(r => r.status === 'open' && !v.round_players.some(x => x.round_id === r.id && x.player_id === id)).map(r => {
    const counts = new Map<number, number>(); v.round_players.filter(x => x.round_id === r.id).forEach(x => counts.set(x.group_no, (counts.get(x.group_no) ?? 0) + 1))
    let g = 1; while ((counts.get(g) ?? 0) >= 4) g++
    return addToRound(v, r, id, (g - 1) * 4)
  }), ...fillEntries(v, v.competitions, [id])]
}
/** Give a player a character. Whoever had it goes back to none, so nobody is ever doubled up. */
export function assignCharacter(v: TripView, pid: string, avatar: string) {
  const had = avatar === 'mystery' || avatar.startsWith('photo:') ? undefined : v.players.find(p => p.avatar === avatar && p.id !== pid)
  if (had && !v.isAdmin) return toast(`${had.name} already has that character`, 'bad')
  commit([...(had ? [{ table: 'players', row: { id: had.id, avatar: 'mystery' } } as Change] : []), { table: 'players', row: { id: pid, avatar } }])
  if (had) toast(`${had.name} needs a new character now`, 'info')
}
/** Set the whole roster at once from the character screen: adds who is new, takes off who was unpicked. */
export function setRoster(v: TripView, picks: { name: string; avatar: string }[]) {
  const has = new Set(v.players.map(p => p.avatar)), want = new Set(picks.map(p => p.avatar))
  v.players.filter(p => p.avatar !== 'mystery' && !p.avatar.startsWith('photo:') && !want.has(p.avatar) && p.id !== v.meId).forEach(p => removePlayer(v, p.id)); return picks.filter(p => !has.has(p.avatar))
}
export function setGroups(v: TripView, r: Round, groups: string[][]) {
  commit(groups.flatMap((g, i) => g.map((pid): Change => { const id = `${r.id}:${pid}`; return v.round_players.some(x => x.id === id) ? { table: 'round_players', row: { id, group_no: i + 1 } } : { table: 'round_players', row: { id, trip_id: v.trip.id, round_id: r.id, player_id: pid, group_no: i + 1, tee_id: v.courses.find(c => c.id === r.course_id)!.tees[0].id, locked_index: null, approved_by: null, dispute: '', deleted: false } } })))
  // a scorekeeper only makes sense inside the group they ride with
  commit(v.groups.filter(g => g.round_id === r.id && g.scorekeeper_id && !groups[g.no - 1]?.includes(g.scorekeeper_id)).map((g): Change => ({ table: 'groups', row: { id: g.id, scorekeeper_id: null } })))
}
/** Every finished trip on this phone, newest first. One entry per trip: the latest save. */
export const allArchives = () => { const seen = new Set<string>(); return allRows('archives').sort((a, b) => b.saved_at.localeCompare(a.saved_at)).filter(a => !seen.has(a.trip_id) && !!seen.add(a.trip_id)) }
/** Wrap up: freeze a copy of everything in Trip History. */
export function finishTrip(v: TripView) {
  if (!tripDone(v)) return toast('Lock every round first', 'bad')
  const at = now(), summary = buildArchive(v, v.cards, v.results_live, v.ledger.transfers)
  commit([{ table: 'archives', row: { id: uid(), trip_id: v.trip.id, saved_at: at, summary } }, { table: 'trips', row: { id: v.trip.id, settings: { ...v.trip.settings, finished_at: at } } }]); toast('Saved to Trip History', 'good'); if (!isLocal(v.trip.id)) void sync()
}
export const reopenTrip = (v: TripView) => { commit([{ table: 'trips', row: { id: v.trip.id, settings: { ...v.trip.settings, finished_at: null } } }]); toast('Trip reopened. The saved copy stays in Trip History', 'info') }
export function removePlayer(v: TripView, id: string) {
  if (v.results_live.some(r => r.final && r.entrants.includes(id))) return toast('They are in a final payout. Reopen that first', 'bad')
  if (v.competitions.some(c => c.locked && v.entries.some(e => e.comp_id === c.id && e.player_id === id && e.active))) return toast('Unlock the games they are in first', 'bad')
  if (v.entries.some(e => e.player_id === id && e.paid_cents > 0)) return toast('They have paid buy-ins. Refund those first (set them to unpaid)', 'bad')
  const p = v.player(id)!
  commit([...v.entries.filter(e => e.player_id === id && e.active).map((e): Change => ({ table: 'entries', row: { id: e.id, active: false } })), ...v.round_players.filter(r => r.player_id === id && v.rounds.find(x => x.id === r.round_id)?.status === 'open').map((r): Change => ({ table: 'round_players', row: { id: r.id, deleted: true } })), { table: 'players', row: { id, active: false } }])
  toast(`${p.name} is off the trip`, 'info')
}
export function addRound(v: TripView, course: Course, date: string, name: string, times: string[], groups: string[][]) {
  const id = uid(), r: Round = { id, trip_id: v.trip.id, course_id: course.id, name, date, seq: v.rounds.length, allowance: v.trip.settings.allowance, status: 'open', status_reason: '' }
  const comps = v.competitions.filter(c => !c.locked).map(c => ({ ...c, round_ids: [...c.round_ids, id] }))
  commit([{ table: 'rounds', row: r }, ...times.map((tee_time, i): Change => ({ table: 'groups', row: { id: `${id}:g${i + 1}`, trip_id: v.trip.id, round_id: id, no: i + 1, tee_time } })),
    ...groups.flatMap((g, gi) => g.map((p): Change => ({ ...addToRound(v, r, p, gi * 4) }))), ...comps.map((c): Change => ({ table: 'competitions', row: { id: c.id, round_ids: c.round_ids } })), ...fillEntries(v, comps, v.players.map(p => p.id))]); return id
}
export function removeRound(v: TripView, r: Round) {
  if (v.scores.some(s => s.round_id === r.id && s.gross != null)) return toast('That round has scores, so it stays', 'bad')
  if (v.competitions.some(c => c.locked && c.round_ids.includes(r.id))) return toast('Unlock the games that use this round first', 'bad')
  commit([...v.competitions.filter(c => c.round_ids.includes(r.id)).map((c): Change => ({ table: 'competitions', row: { id: c.id, round_ids: c.round_ids.filter(x => x !== r.id) } })), { table: 'rounds', row: { id: r.id, deleted: true } }]); toast('Round removed', 'info')
}
export function addComp(v: TripView, type: CompType) {
  const c = buildCompetition(v.trip.id, type, v.rounds.map(r => r.id), Math.max(-1, ...v.competitions.map(x => x.sort)) + 1)
  commit([{ table: 'competitions', row: c }, ...buildEntries(c, v.players.map(p => p.id)).map((e): Change => ({ table: 'entries', row: e }))]); return c.id
}
/** One round's closest to the pin holes and prizes. Allowed on a locked game while that round is not paid out, and it lands in the history. */
export function savePins(v: TripView, c: Competition, r: Round, holes: number[], prizes: Record<number, number>) {
  if (v.results_live.some(x => x.comp.id === c.id && x.final && x.rounds.some(y => y.id === r.id))) return toast('Payouts are final. Reopen them in Money first', 'bad')
  const config = { ...c.config, pin_holes: { ...c.config.pin_holes, [r.id]: holes }, hole_prizes: { ...Object.fromEntries(Object.entries(c.config.hole_prizes).filter(([k]) => !k.startsWith(r.id + ':'))), ...Object.fromEntries(Object.entries(prizes).map(([h, x]) => [`${r.id}:${h}`, x])) } }
  commit([{ table: 'competitions', row: { id: c.id, config } }])
  toast('Holes saved', 'good')
}
export function saveComp(v: TripView, c: Competition) {
  const live = new Set(scopesOf(c)), inNow = new Set(v.entries.filter(e => e.comp_id === c.id && e.active).map(e => e.player_id))
  const gone = v.entries.filter(e => e.comp_id === c.id && !live.has(e.scope))
  if (gone.some(e => e.paid_cents)) return toast('Buy-ins are already paid for a round you removed. Set those to unpaid first', 'bad')
  commit([{ table: 'competitions', row: c }, ...gone.map((e): Change => ({ table: 'entries', row: { id: e.id, deleted: true } })),
    ...[...live].flatMap(s => v.players.map(p => ({ s, p }))).filter(({ s, p }) => { const e = row('entries', entryId(c.id, s, p.id)); return !e || e.deleted }).map(({ s, p }): Change => ({ table: 'entries', row: { id: entryId(c.id, s, p.id), trip_id: v.trip.id, comp_id: c.id, scope: s, player_id: p.id, active: inNow.has(p.id), paid_cents: 0, deleted: false } as Entry }))])
  toast('Game saved', 'good')
}
export function removeComp(v: TripView, c: Competition) {
  if (v.results.some(r => r.comp_id === c.id && r.is_final)) return toast('Its payouts are final, so it stays', 'bad')
  if (v.entries.some(e => e.comp_id === c.id && e.paid_cents)) return toast('It has paid buy-ins. Set those to unpaid first', 'bad')
  commit([{ table: 'competitions', row: { id: c.id, deleted: true } }]); toast('Game removed', 'info')
}
export function finalize(v: TripView, r: ScopeResult) {
  if (!r.ready) return
  commit([{ table: 'results', row: { id: `${r.comp.id}:${r.scope}`, trip_id: v.trip.id, comp_id: r.comp.id, scope: r.scope, payouts: totalPayouts(r), pool_cents: r.pool, is_final: true, note: '' } }, ...(r.comp.locked ? [] : [{ table: 'competitions', row: { id: r.comp.id, locked: true } } as Change])])
  toast(`${r.comp.name}, ${r.label}: payouts are final`, 'good')
}
export function reopenResult(v: TripView, r: ScopeResult, note: string) {
  if (v.payments.some(p => p.kind === 'payout' && !p.is_void && p.comp_id === r.comp.id && p.scope === r.scope)) return toast('Money was already handed out for this. Undo that payout first', 'bad')
  commit([{ table: 'results', row: { id: `${r.comp.id}:${r.scope}`, is_final: false, note } }]); toast('Payouts reopened', 'info')
}
export function setPaid(e: Entry, cents: number) { commit([{ table: 'entries', row: { id: e.id, paid_cents: cents } }]) }
export function recordPayout(v: TripView, r: ScopeResult, to: string, cents: number) { commit([{ table: 'payments', row: { id: uid(), trip_id: v.trip.id, kind: 'payout', comp_id: r.comp.id, scope: r.scope, from_id: v.ledger.bankerId, to_id: to, amount_cents: cents, note: '', is_void: false, at: now() } }]) }
export function recordSettle(v: TripView, from: string, to: string, cents: number) {
  const id = uid(); commit([{ table: 'payments', row: { id, trip_id: v.trip.id, kind: 'settle', comp_id: null, scope: null, from_id: from, to_id: to, amount_cents: cents, note: '', is_void: false, at: now() } }])
  toast('Marked as paid', 'good', () => commit([{ table: 'payments', row: { id, is_void: true } }]))
}
export const voidPayment = (id: string) => commit([{ table: 'payments', row: { id, is_void: true } }])

// ---------- exports ----------
const csv = (r: (string | number | null)[][]) => r.map(l => l.map(c => { const s = String(c ?? ''), t = /^[=+@\t\r]|^-(?!\d)/.test(s) ? "'" + s : s; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }).join(',')).join('\r\n')
export function scoresCsv(v: TripView) {
  const H = Array.from({ length: 18 }, (_, i) => i + 1), out: (string | number | null)[][] = [['Round', 'Date', 'Course', 'Player', 'Index', 'Tee', 'Course hcp', 'Playing hcp', ...H.map(h => 'H' + h), 'Putts', 'Water', 'Cart path', 'Gross', 'Net', 'Holes played', 'Status']]
  v.rounds.forEach(r => v.players.forEach(p => { const c = v.cards.get(`${r.id}:${p.id}`); if (c) out.push([r.name, r.date, c.course.name, p.name, c.index, c.tee?.name ?? '', c.courseHcp, c.playingHcp, ...c.holes.map(h => h.gross), ...(['putts', 'water', 'path'] as const).map(k => v.scores.filter(s => s.round_id === r.id && s.player_id === p.id).reduce((a, s) => a + (s[k] ?? 0), 0) || ''), c.thru ? c.gross : '', c.thru ? c.net : '', c.thru, r.status]) })); return csv(out)
}
export function moneyCsv(v: TripView) {
  const d = (c: number) => (c / 100).toFixed(2)
  return csv([['Player', 'Buy-ins owed', 'Buy-ins paid', 'Projected winnings', 'Confirmed winnings', 'Net profit (final games)', ...(EXPENSES ? ['Shared expenses'] : []), 'Balance'], ...v.players.map(p => { const x = v.ledger.positions.get(p.id)!; return [p.name, d(x.owed), d(x.paid), d(x.projected), d(x.confirmed), d(x.profit), ...(EXPENSES ? [d(x.expenses)] : []), d(x.balance)] }), [], ['From', 'To', 'Amount to settle'], ...v.ledger.transfers.map(t => [v.player(t.from)?.name ?? '', v.player(t.to)?.name ?? '', d(t.cents)])])
}
/** Browser download, or the host's own save prompt when running inside Claude. Returns false if neither worked. */
export async function saveFile(filename: string, data: string | Blob): Promise<boolean> {
  const c = (window as any).claude
  if (c?.use) { try { const d = await Promise.race([c.use('downloads'), new Promise(r => setTimeout(() => r(null), 3000))]); if (!d) return false; await d.save({ filename, data }); return true } catch { return false } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'text/plain' }) : data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true
}
/** Shrink a phone photo to something small enough to sync on a golf course. */
export async function shrink(file: File, max: number, square = false): Promise<string> {
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / (square ? Math.min(b.width, b.height) : Math.max(b.width, b.height))), c = document.createElement('canvas'), side = Math.min(b.width, b.height)
  c.width = square ? Math.round(side * k) : Math.round(b.width * k); c.height = square ? c.width : Math.round(b.height * k)
  c.getContext('2d')!.drawImage(b, square ? (b.width - side) / 2 : 0, square ? (b.height - side) / 2 : 0, square ? side : b.width, square ? side : b.height, 0, 0, c.width, c.height)
  let q = .78, s = c.toDataURL('image/jpeg', q); while (s.length > 380000 && q > .3) s = c.toDataURL('image/jpeg', q -= .12); return s
}
