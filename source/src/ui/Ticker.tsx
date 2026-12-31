import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { setPrefs, toast, useStore, isLocal, type TripView } from '../store/store'
import { makeRunner, tickerItems, type Item, type Tone } from '../engine/ticker'
import { toPar } from '../engine/competitions'
import { fmtMoney } from '../engine/money'
import { currentRound } from '../screens/Home'
import { FeedRow } from '../screens/Club'
import { Avatar, Empty, Icon, Sheet, Toggle, cx } from './kit'
import { go } from './nav'

const HUE: Record<Tone, string> = { white: '#FFFFFF', gold: '#FFD84A', up: '#6BF08A', down: '#FF8B7B', dim: '#B9CCEA' }, SPEED = 46
/** The belt outlives the screen it is on, so moving from Home to the map doesn't restart it. */
const belt = { trip: '', off: 0, n: 0, items: [] as { k: number; i: Item }[], next: makeRunner() }
const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function Ticker({ v }: { v: TripView }) {
  const s = useStore(), [, redraw] = useReducer((x: number) => x + 1, 0), [open, setOpen] = useState(false), [who, setWho] = useState<string | null>(null), box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), held = useRef(false), r = currentRound(v)
  const pool = useRef<Item[]>([]); pool.current = useMemo(() => tickerItems(v, r, day()), [v, r?.id])
  if (belt.trip !== v.trip.id) Object.assign(belt, { trip: v.trip.id, off: 0, items: [], next: makeRunner() })
  // keep the belt longer than the window, so there is never a gap
  useLayoutEffect(() => { const el = row.current, w = box.current?.clientWidth ?? 0; if (!el) return; el.style.transform = `translate3d(${-belt.off}px,0,0)`; if (el.offsetWidth - belt.off < w + 500 && belt.items.length < 80) { const i = belt.next(pool.current); if (i) { belt.items = [...belt.items, { k: belt.n++, i }]; redraw() } } })
  useEffect(() => {
    let f = 0, was = 0; const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let wait = 0
    const run = (t: number) => { f = requestAnimationFrame(run); const dt = Math.min(.05, (t - was) / 1000); was = t; const el = row.current, one = el?.firstElementChild as HTMLElement | null; if (!el || !one || held.current) return
      if (still) { wait += dt; if (wait < 5) return; wait = 0; belt.off = one.offsetWidth } else belt.off += SPEED * dt
      if (belt.off >= one.offsetWidth) flushSync(() => { belt.off -= one.offsetWidth; belt.items = belt.items.slice(1); redraw() }); else el.style.transform = `translate3d(${-belt.off}px,0,0)` }
    f = requestAnimationFrame(run); const free = () => { held.current = false }; addEventListener('pointerup', free); addEventListener('pointercancel', free)
    return () => { cancelAnimationFrame(f); removeEventListener('pointerup', free); removeEventListener('pointercancel', free) }
  }, [])
  const off = !s.online && !isLocal(v.trip.id), p = who ? v.player(who) : undefined
  return <><div role="region" aria-label="Live ticker" data-ticker className="relative flex h-8 select-none overflow-hidden border-y-2 border-gold bg-[#0A1F45] text-white">
    <button aria-label="Live. See recent activity" onClick={() => setOpen(true)} className={cx('sport relative z-10 flex flex-none items-center gap-1.5 pl-2.5 pr-3 text-[14px] leading-none shadow-[6px_0_8px_-2px_#0A1A3A] [clip-path:polygon(0_0,100%_0,calc(100%-7px)_100%,0_100%)]', off ? 'bg-[#5E6B82]' : 'bg-[#C9241B]')}>{!off && <span className="onair h-2 w-2 rounded-full bg-white" />}{off ? 'NO SIGNAL' : 'LIVE'}</button>
    <div ref={box} className="relative -ml-2 flex-1 overflow-hidden" onPointerDown={() => { held.current = true }}><div ref={row} className="flex h-full w-max items-center will-change-transform">{belt.items.map(({ k, i }) => <button key={k} tabIndex={-1} onClick={() => i.who[0] ? setWho(i.who[0]) : setOpen(true)} className="sport flex h-full flex-none items-center gap-1.5 whitespace-pre pl-3 text-[14px] uppercase leading-none">
      {i.who.length > 0 && i.who.length < 3 && i.who.map(id => <Avatar key={id} p={v.player(id)} size={22} className="!ring-1" />)}<span>{i.parts.map(([t, c], n) => <span key={n} style={{ color: HUE[c] }}>{t}</span>)}</span><span aria-hidden className="ml-1.5 h-1.5 w-1.5 rounded-full bg-gold" /></button>)}</div></div>
  </div>
    {open && <Sheet title="Recent activity" onClose={() => setOpen(false)}>
      {v.events.length ? <div className="rows -mx-1">{[...v.events].reverse().slice(0, 25).map(e => <button key={e.id} className="block w-full text-left [&>.row]:!px-1" onClick={() => { setOpen(false); setWho(e.who[0]) }}><FeedRow v={v} e={e} plain /></button>)}</div> : <Empty>Quiet for now. It fills in with the first scores.</Empty>}
      <button className="btn my-3 w-full" onClick={() => { setOpen(false); go('feed') }}>See the whole feed</button>
      <div className="plate mb-2 !shadow-none"><Toggle on={s.prefs.ticker !== false} label="Show the live ticker" hint="Turn it back on any time in More, This phone" onChange={() => { setOpen(false); setPrefs({ ticker: false }); toast('Ticker hidden', 'info', () => setPrefs({ ticker: true })) }} /></div></Sheet>}
    {p && <PlayerCard v={v} id={p.id} onClose={() => setWho(null)} />}</>
}
function PlayerCard({ v, id, onClose }: { v: TripView; id: string; onClose: () => void }) {
  const p = v.player(id)!, r = currentRound(v), c = r && v.cards.get(`${r.id}:${id}`), L = v.ledger.positions.get(id), mine = [...v.events].reverse().filter(e => e.who.includes(id)).slice(0, 5)
  const rows: [string, string][] = [['Gross', c?.thru ? `${c.gross} (${toPar(c.grossToPar)})` : '–'], ['Net to par', c?.thru && c.netToPar != null ? toPar(c.netToPar) : '–'], [c?.complete ? 'Round' : 'Through', c?.complete ? 'Finished' : c?.thru ? String(c.thru) : 'Not started'], ['Winning so far', L ? fmtMoney(L.projected + L.confirmed) : '–']]
  return <Sheet title={p.name} onClose={onClose}><div className="flex items-end gap-4"><Avatar p={p} full size={150} /><div className="rows mb-1 flex-1">{r && <p className="pb-1 text-smoke">{r.name}</p>}{rows.map(([a, b]) => <div key={a} className="flex items-baseline justify-between py-1.5"><span className="text-smoke">{a}</span><b className="num text-[20px]">{b}</b></div>)}</div></div>
    {mine.length > 0 && <div className="rows mt-3">{mine.map(e => <FeedRow key={e.id} v={v} e={e} plain />)}</div>}<button className="btn my-3 w-full" onClick={() => { onClose(); go('leaderboard') }}><Icon n="board" s={20} />Leaderboard</button></Sheet>
}
