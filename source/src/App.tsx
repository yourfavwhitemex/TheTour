import { liveMode } from './store/remote'
import { Suspense, lazy, useEffect } from 'react'
import { announceNews } from './store/store'
import { last } from './store/actions'
import { CLUB, Club, Reaction } from './screens/Club'
import { dismiss, isLocal, pendingCount, resolveConflict, useStore, useTrip, type Conflict, type TripView } from './store/store'
import { fmtFeet } from './engine/money'
import { Avatar, Icon, Sheet, cx, first } from './ui/kit'
import { Nav } from './ui/Nav'
import { go, useRoute } from './ui/nav'
import { Home } from './screens/Home'
import { Scorecard } from './screens/Scorecard'
import { Leaderboard } from './screens/Leaderboard'
import { Money } from './screens/Money'
import { More } from './screens/More'
import { Start } from './screens/Start'

const Gps = lazy(() => import('./screens/Gps'))
/** Same picture index.html draws before any code arrives, so nothing jumps. */
const Splash = () => <div className="page grid !min-h-dvh place-items-center !pb-0"><img alt="Loading GOLFFELLAS: The Invitational" src="art/ui/logo.webp" width={960} height={551} className="h-auto w-[min(86vw,420px)]" /></div>
export function App() {
  const s = useStore(), v = useTrip(), route = useRoute(), at = route.startsWith('more') ? 'more' : CLUB.test(route) ? 'club' : route, tab = at === 'club' ? (route.startsWith('history') ? 'more' : 'home') : at
  useEffect(() => { if (v) announceNews(v, last.score) }, [v])
  useEffect(() => { scrollTo(0, 0) }, [route, s.tripId])
  if (!s.ready) return <Splash />
  if (!v) return <>{s.tripId && s.me[s.tripId] ? <div className="mow grid min-h-dvh place-content-center gap-4 px-6 text-center text-cream"><img alt="GOLFFELLAS" src="art/ui/logo.webp" className="mx-auto w-64" /><p>{s.online ? 'Getting your trip' : 'You need signal the first time. Trying again.'}</p></div> : <Start />}<Toasts /></>
  // an invite link, or More > Join with a code, wins over whatever trip this phone already has
  if (liveMode && (route === 'join' || new URLSearchParams(location.search).has('join'))) return <><Start back={() => { history.replaceState(null, '', location.pathname); go('home'); location.reload() }} /><Toasts v={v} /></>
  if (route === 'gps') return <Suspense fallback={<Splash />}><Gps v={v} />{s.conflicts[0] && <Clash v={v} c={s.conflicts[0]} left={s.conflicts.length} />}<Toasts v={v} /></Suspense>
  const wait = pendingCount(), shared = !isLocal(v.trip.id)
  return <div className="page">
    {s.error && <p role="alert" className="bg-flag px-4 py-2 text-center text-white">{s.error}</p>}
    {shared && (!s.online || wait > 0) && <button onClick={() => go('more-phone')} className="fixed left-1/2 top-[calc(8px+env(safe-area-inset-top))] z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-pine px-3.5 py-1.5 text-[15px] font-semibold text-white shadow-lg"><span className="flex items-center gap-2"><Icon n={s.online ? 'cloud' : 'off'} s={18} />{s.online ? 'Sending' : wait ? `No signal, ${wait} saved here` : 'No signal'}</span></button>}
    <div key={v.trip.id}>{at === 'club' ? <Club v={v} route={route} /> : at === 'scorecard' ? <Scorecard v={v} /> : at === 'leaderboard' ? <Leaderboard v={v} /> : at === 'money' ? <Money v={v} /> : at === 'more' ? <More v={v} route={route} /> : <Home v={v} />}</div>
    <Nav v={v} tab={tab} className="fixed inset-x-0 bottom-0 z-30" />
    {s.conflicts[0] && <Clash v={v} c={s.conflicts[0]} left={s.conflicts.length} />}<Reaction v={v} /><Toasts v={v} /></div>
}
function Clash({ v, c, left }: { v: TripView; c: Conflict; left: number }) {
  const m = c.mine, r = v.rounds.find(r => r.id === m.round_id), show = (x: any) => c.table === 'scores' ? (x.gross ?? '–') : x.on_green && x.inches != null ? fmtFeet(x.inches) : 'None'
  return <Sheet title="Two different scores" onClose={() => {}}><p className="mb-4 text-[17px]">{first(v.player(m.player_id))}, {r?.name} hole {m.hole}{c.table === 'ctp_marks' ? ', closest to the pin' : ''}. Another phone saved something else while you were out of touch. Which one is right?{left > 1 ? ` ${left - 1} more after this.` : ''}</p><div className="grid grid-cols-2 gap-3 pb-3">{([['mine', 'Your entry', c.mine], ['theirs', 'Other phone', c.theirs]] as const).map(([k, l, x]) => <button key={k} className="btn pale !flex-col !gap-1 !py-4" onClick={() => resolveConflict(c, k)}><span className="num text-[52px]">{show(x)}</span><span className="text-[17px]">{l}</span></button>)}</div></Sheet>
}
function Toasts({ v }: { v?: TripView }) { const s = useStore(); return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(10px+env(safe-area-inset-top))] z-[60] grid justify-items-center gap-2 px-4">{s.toasts.map(t => <div key={t.id} className={cx('rise flex max-w-[480px] items-center gap-3 rounded-xl px-4 py-3 font-semibold text-white shadow-lg', t.tone === 'bad' ? 'bg-flag' : t.tone === 'good' ? 'bg-win' : 'bg-pine border-[3px] border-[#8FD0FF]')}>{t.who && v && <Avatar p={v.player(t.who)} full pose={t.mood ?? 'idle'} size={88} className="-my-3 -ml-2 flex-none" />}<span>{t.text}</span>{t.undo && <button className="pointer-events-auto min-h-8 underline" onClick={() => { t.undo!(); dismiss(t.id) }}>Undo</button>}</div>)}</div> }
