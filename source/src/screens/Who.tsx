import { useState } from 'react'
import { isLocal, join, pendingCount, setMe, toast, type TripView } from '../store/store'
import { sound } from '../ui/fx'
import { Avatar, Sheet, Text, cx, first } from '../ui/kit'

const KEY = 'gf-who'
export const askedWho = () => { try { return !!localStorage.getItem(KEY) } catch { return true } }
const done = () => { try { localStorage.setItem(KEY, '1') } catch { /* asks again next time */ } }
/** Pick your golfer. On this phone alone it is one tap; on the shared trip your PIN proves it is you. */
export function Who({ v, onClose }: { v: TripView; onClose: () => void }) {
  const local = isLocal(v.trip.id), [pid, setPid] = useState(v.meId), [pin, setPin] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), close = () => { done(); onClose() }, moving = !local && pid !== v.meId
  const pick = (id: string) => { setErr(''); if (!local) { setPid(id); return } setMe(v.trip.id, id); sound('good'); close(); toast(`You’re ${v.player(id)?.name}`, 'info', undefined, id, 'pump') }
  const swap = async () => { if (pendingCount()) { setErr('Some scores are still sending. Try again in a minute.'); return } setBusy(true); setErr(''); try { await join(v.trip.join_code, pid, null, pin); close(); toast(`You’re ${v.player(pid!)?.name}`, 'info', undefined, pid!, 'pump') } catch (e: any) { setErr(e.message) } setBusy(false) }
  return <Sheet title="Who are you?" onClose={close} foot={moving ? <button className="btn gold" disabled={busy || pin.length < 4} onClick={() => void swap()}>{busy ? 'Switching' : `Switch to ${first(v.player(pid!))}`}</button> : undefined}>
    <p className="mb-3 text-smoke">Your scores, money and yardages follow the golfer you pick.</p>
    <div className="mb-3 grid grid-cols-3 gap-2">{v.players.map(p => <button key={p.id} aria-pressed={pid === p.id} onClick={() => pick(p.id)} className={cx('flex flex-col items-center gap-1 rounded-xl py-2.5 text-[16px] font-semibold leading-tight', pid === p.id ? 'pick' : 'off')}><Avatar p={p} size={62} />{first(p)}</button>)}</div>
    {moving && <Text label={`${first(v.player(pid!))}’s PIN`} type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={x => setPin(x.replace(/\D/g, '').slice(0, 8))} hint="First time as this golfer? This sets the PIN." />}{err && <p className="mb-3 text-down">{err}</p>}</Sheet>
}
