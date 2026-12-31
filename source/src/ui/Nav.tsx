import { useLayoutEffect } from 'react'
import { useStore, type TripView } from '../store/store'
import { Icon, cx } from './kit'
import { Ticker } from './Ticker'
import { go } from './nav'
const TABS: [string, string, string][] = [['home', 'Home', 'home'], ['scorecard', 'Scorecard', 'card'], ['gps', 'GPS', 'pin'], ['leaderboard', 'Leaderboard', 'board'], ['money', 'Money', 'cash'], ['more', 'More', 'more']]
/** The one bottom bar, the same on every screen including the map. */
export function Nav({ v, tab, className }: { v: TripView; tab: string; className?: string }) {
  const show = useStore().prefs.ticker !== false && tab !== 'more'
  // --tick is the ticker's height. Anything that sits on the bottom bar adds it
  useLayoutEffect(() => { document.documentElement.style.setProperty('--tick', show ? '32px' : '0px') }, [show])
  return <div className={className}>{show && <Ticker v={v} />}<nav aria-label="Main" className={cx(show ? '' : 'border-t-[3px] border-[#8FD0FF] shadow-[0_-3px_0_#0A1A3A]', 'bg-gradient-to-b from-[#1B52A2] to-[#0A2A5E] pb-[env(safe-area-inset-bottom)] text-cream')}><div className="mx-auto grid max-w-[620px] grid-cols-6">{TABS.map(([to, l, i]) => <button key={to} aria-current={tab === to ? 'page' : undefined} onClick={() => go(to)} className={cx('relative flex h-[68px] flex-col items-center justify-center gap-1 whitespace-nowrap text-[11.5px] font-semibold tracking-[-.01em] min-[480px]:text-[13px]', tab === to ? 'text-[#FFD84A]' : 'text-cream/80')}>{tab === to && <span className="absolute inset-x-2 top-0 h-1.5 rounded-b-md bg-gold" />}<Icon n={i} s={26} />{l}</button>)}</div></nav></div>
}
