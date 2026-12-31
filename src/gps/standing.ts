import type { TripView } from '../store/store'
/** Today's net standings, for everyone who has started. */
export function netStanding(v: TripView, round: string) { const l = v.players.flatMap(p => { const c = v.cards.get(`${round}:${p.id}`), x = c && c.thru ? c.netToPar ?? c.grossToPar : null; return x == null ? [] : [{ id: p.id, val: x }] }).sort((a, b) => a.val - b.val); return l.map(x => ({ ...x, rank: l.findIndex(y => y.val === x.val) + 1, tied: l.filter(y => y.val === x.val).length > 1 })) }
