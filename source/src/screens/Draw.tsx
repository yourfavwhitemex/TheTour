import { useRef, useState } from 'react'
import type { Round } from '../engine/types'
import type { TripView } from '../store/store'
import { setGroups } from '../store/actions'
import { toast } from '../store/store'
import { characters } from '../data/characters'
import { balanceGroups, randomGroups, type Pick } from '../data/build'
import { Avatar, Icon, Sheet, cx, first, time, useCharacters } from '../ui/kit'

const EMPTY = ''
/** All the foursomes on one screen. Drag a golfer onto another spot, or tap two spots to swap them. */
export function Arrange({ v, r, onClose }: { v: TripView; r: Round; onClose: () => void }) {
  const gs = v.groups.filter(g => g.round_id === r.id), pad = (x: string[][]) => gs.map((_, i) => Array.from({ length: Math.max(4, x[i]?.length ?? 0) }, (_, k) => x[i]?.[k] ?? EMPTY))
  const [g, setG] = useState(() => pad(gs.map(x => v.round_players.filter(p => p.round_id === r.id && p.group_no === x.no && v.players.some(q => q.id === p.player_id)).map(p => p.player_id)))), [pick, setPick] = useState<[number, number] | null>(null), [drag, setDrag] = useState<{ at: [number, number]; x: number; y: number; on: boolean } | null>(null), start = useRef({ x: 0, y: 0 }), moved = useRef(false)
  const ids = v.players.map(p => p.id), swap = (a: [number, number], b: [number, number]) => setG(o => { const n = o.map(x => [...x]);[n[a[0]][a[1]], n[b[0]][b[1]]] = [n[b[0]][b[1]], n[a[0]][a[1]]]; return n }), missing = ids.filter(id => !g.flat().includes(id))
  const spot = (x: number, y: number): [number, number] | null => { const e = document.elementsFromPoint(x, y).map(e => (e as HTMLElement).closest?.('[data-spot]') as HTMLElement | null).find(Boolean); return e ? e.dataset.spot!.split(',').map(Number) as [number, number] : null }, over = drag?.on ? spot(drag.x, drag.y) : null
  const hcp = (x: string[]) => { const l = x.map(id => v.player(id)?.handicap_index).filter((n): n is number => n != null); return l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) : null }, noHcp = v.players.filter(p => p.handicap_index == null).length
  const place = (x: string[][]) => { setG(pad(x)); setPick(null) }, dragging = drag?.on ? g[drag.at[0]][drag.at[1]] : null
  return <Sheet title={`${r.name} foursomes`} onClose={onClose} foot={<button className="btn gold" onClick={() => { setGroups(v, r, [...g.map(x => x.filter(Boolean))].map((x, i) => i === 0 ? [...x, ...missing] : x)); toast('Foursomes saved', 'good'); onClose() }}>Save foursomes</button>}>
    <div className="mb-3 grid grid-cols-2 gap-3"><button className="btn sm" onClick={() => place(randomGroups(ids))}>Random</button><button className="btn sm" onClick={() => { place(balanceGroups(v.players.map(p => ({ id: p.id, hcp: p.handicap_index })))); if (noHcp) toast(`${noHcp} without a handicap counted as average`) }}>Even handicaps</button></div>
    <div className="grid touch-none select-none gap-3">{g.map((x, i) => <div key={i} className="plate !shadow-none p-2.5"><div className="mb-1.5 flex justify-between px-1 text-[15px]"><span className="sport text-[18px]">Group {i + 1}</span><span className="text-smoke">{time(gs[i].tee_time)}{hcp(x) && `, avg ${hcp(x)}`}</span></div>
      <div className="grid grid-cols-4 gap-1.5">{x.map((id, k) => { const me: [number, number] = [i, k], hot = (over && over[0] === i && over[1] === k) || (pick && pick[0] === i && pick[1] === k); return <button key={k} data-spot={`${i},${k}`} aria-label={id ? `${first(v.player(id))}, group ${i + 1}` : `Open spot, group ${i + 1}`} aria-pressed={!!hot}
        onPointerDown={e => { moved.current = false; start.current = { x: e.clientX, y: e.clientY }; if (id) { setDrag({ at: me, x: e.clientX, y: e.clientY, on: false }); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } }} onPointerMove={e => { if (drag) setDrag({ ...drag, x: e.clientX, y: e.clientY, on: drag.on || Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 7 }) }} onPointerCancel={() => setDrag(null)}
        onPointerUp={e => { const d = drag; setDrag(null); if (d?.on) { moved.current = true; const t = spot(e.clientX, e.clientY); if (t) swap(d.at, t); setPick(null) } }} onClick={() => { if (moved.current) return; if (pick) { swap(pick, me); setPick(null) } else if (id) setPick(me) }}
        className={cx('flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-xl text-[14px] font-semibold leading-tight', hot ? 'pick' : 'bg-well/60', drag?.on && drag.at[0] === i && drag.at[1] === k && 'opacity-35')}>{id ? <><Avatar p={v.player(id)} size={46} />{first(v.player(id))}</> : <span className="text-smoke">Open</span>}</button> })}</div></div>)}</div>
    {missing.length > 0 && <p className="mt-3 text-[15px] text-[#FFD84A]">{missing.map(id => first(v.player(id))).join(', ')} will go in group 1.</p>}<p className="mt-3 text-[15px] text-smoke">Drag a golfer to a new spot, or tap two spots to swap. Scores, handicaps and money stay with each golfer.</p>
    {dragging && <div className="pointer-events-none fixed z-[70] -translate-x-1/2 -translate-y-[70%]" style={{ left: drag!.x, top: drag!.y }}><Avatar p={v.player(dragging)} size={66} className="shadow-xl" /></div>}</Sheet>
}
/** The game's own roster as a character select screen, plus anyone typed in by hand. */
export function RosterPick({ picks, onChange, fixed }: { picks: Pick[]; onChange: (p: Pick[]) => void; fixed?: string }) {
  useCharacters(); const [name, setName] = useState(''), extra = picks.filter(p => p.avatar === 'mystery' || p.avatar.startsWith('photo:'))
  return <><p className="mb-2.5"><b className="num text-[25px] text-[#FFD84A]">{picks.length}</b> picked{picks.length % 4 ? `, ${Math.ceil(picks.length / 4)} groups with ${4 - (picks.length % 4)} open spot${picks.length % 4 === 3 ? '' : 's'}` : picks.length ? `, ${picks.length / 4} full foursomes` : ''}</p>
    <div className="mb-3 grid grid-cols-4 gap-2">{characters().map(c => { const on = picks.some(p => p.avatar === c.id); return <button key={c.id} type="button" aria-pressed={on} disabled={c.id === fixed} onClick={() => onChange(on ? picks.filter(p => p.avatar !== c.id) : [...picks, { name: c.name, avatar: c.id }])} className={cx('flex flex-col items-center gap-1 rounded-xl py-2 text-[14px] font-semibold leading-tight', on ? 'pick' : 'off opacity-60')}><Avatar p={{ avatar: c.id, name: c.name }} size={52} />{c.name}</button> })}
      {extra.map((p, i) => <button key={p.name + i} type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(picks.filter(x => x !== p))} className="pick flex flex-col items-center gap-1 rounded-xl py-2 text-[14px] font-semibold leading-tight"><Avatar p={p} size={52} />{p.name}</button>)}</div>
    <form className="mb-3 flex gap-2" onSubmit={e => { e.preventDefault(); if (name.trim()) { onChange([...picks, { name: name.trim(), avatar: 'mystery' }]); setName('') } }}><input aria-label="Add someone else" placeholder="Someone not in the game" className="field" maxLength={40} value={name} onChange={e => setName(e.target.value)} /><button className="btn sm" disabled={!name.trim()} aria-label="Add golfer"><Icon n="plus" s={20} /></button></form></>
}
