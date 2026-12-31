import { useState } from 'react'
import { Who, askedWho } from './Who'
import type { TripView } from '../store/store'
import type { Round } from '../engine/types'
import { useStore, isLocal } from '../store/store'
import { liveMode } from '../store/remote'
import { totalPayouts, type ScopeResult } from '../engine/competitions'
import { fmtMoney } from '../engine/money'
import { LOGO, LogoIntro, Avatar, Icon, Money, Plate, cx, day, first, src, time, today } from '../ui/kit'
import { go } from '../ui/nav'
import { mapFor } from '../gps/geo'
import { openGps } from '../gps/open'
import { FeedRow, Medal, names, shown } from './Club'
import { buildRecap, tripDone } from '../engine/story'

export const currentRound = (v: TripView): Round | undefined => { const t = today(); return v.rounds.find(r => r.date === t && r.status === 'open') ?? v.rounds.find(r => r.status === 'open' && v.scores.some(s => s.round_id === r.id && s.gross != null)) ?? v.rounds.find(r => r.status === 'open' && r.date >= t) ?? v.rounds.find(r => r.status === 'open') ?? v.rounds[v.rounds.length - 1] }
const ART: Record<string, string> = { net_tournament: 'tour', closest_pin: 'pin', hardest_hole: 'hard' }
const TONE: Record<string, string> = { net_tournament: '#4B1F86', closest_pin: '#1B4F95', hardest_hole: '#8A3215' }
const EDGE: Record<string, string> = { net_tournament: '#C79BFF', closest_pin: '#7FD0FF', hardest_hole: '#FFAE7A' }
/** Banners with the name painted on. A renamed game shows its own name next to the money. */
const SIGN: Record<string, string> = { closest_pin: 'Closest to the Pin', hardest_hole: 'Hardest Hole Challenge' }
/** Mode Select banner, straight from the game: title panel on the left, scene on the right. */
export function GameBanner({ list, onClick }: { list: ScopeResult[]; onClick: () => void }) {
  const c = list[0].comp, pool = list.reduce((a, r) => a + r.pool, 0), fin = list.filter(r => r.final).length
  const cash = <><span className="num text-[30px] text-[#FFD84A]">{fmtMoney(pool)}</span><span className="ml-2 text-[14px]">{c.scope === 'round' ? `${fmtMoney(c.buyin_cents)} a round` : `${fmtMoney(c.buyin_cents)} each`}{fin ? `, ${fin} final` : ''}</span></>
  if (c.type in SIGN) return <button onClick={onClick} className="relative block w-full overflow-hidden rounded-[20px] text-left text-cream shadow-[0_0_0_3px_#0A1A3A] transition-transform active:translate-y-[2px]"><img alt={c.name} loading="lazy" src={`art/game/${ART[c.type]}.webp`} className="block w-full" /><span className="absolute bottom-[9%] right-[3%] flex max-w-[66%] items-baseline rounded-xl bg-[#081530]/90 px-3 py-0.5">{c.name !== SIGN[c.type] && <span className="mr-2 truncate text-[14px] font-semibold">{c.name}</span>}{cash}</span></button>
  return <button onClick={onClick} className="plate relative block h-[112px] w-full text-left transition-transform active:translate-y-[2px]" style={{ borderColor: EDGE[c.type] }}>
    <img alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-[54%] object-cover object-left" src={`art/game/${ART[c.type]}.webp`} />
    <span className="slab absolute inset-y-0 left-0 flex w-[60%] flex-col justify-between py-3 pl-3.5 pr-9 text-cream" style={{ background: TONE[c.type] }}>
      <span className="sport text-[23px] italic leading-[.98]">{c.name}</span>
    </span><span className="absolute bottom-[9%] right-[3%] flex items-baseline rounded-xl bg-[#081530]/90 px-3 py-0.5 text-cream">{cash}</span></button>
}
export function Home({ v }: { v: TripView }) {
  const s = useStore(), t = v.trip, r = currentRound(v), days = Math.round((+new Date(t.start_date + 'T12:00') - +new Date(today() + 'T12:00')) / 864e5)
  const me = v.meId ? v.player(v.meId) : undefined, pos = v.meId ? v.ledger.positions.get(v.meId) : undefined, unread = v.events.filter(e => e.at && Date.parse(e.at) > (s.seenAt[t.id] ?? 0)).length, over = tripDone(v), news = [...v.events].reverse().filter(e => e.loud > 0).slice(0, 4), owned = shown(v).filter(b => b.holders.length), recap = [...v.rounds].reverse().map(x => buildRecap(v, v.cards, v.results_live, v.events, x)).find(x => x.ready && x.winner)
  const started = r && v.scores.some(x => x.round_id === r.id && x.gross != null), course = r && v.courses.find(c => c.id === r.course_id), groups = r ? v.groups.filter(g => g.round_id === r.id) : []
  const byComp = v.competitions.map(c => v.results_live.filter(x => x.comp.id === c.id)).filter(l => l.length)
  const noHcp = v.players.filter(p => p.handicap_index == null).length, unlocked = v.players.some(p => !p.hcp_locked)
  const todo: [string, string, string][] = v.isAdmin ? [
    ...(noHcp ? [[`Add ${noHcp} handicap${noHcp > 1 ? 's' : ''}`, 'Net scores need them', 'more-players']] as any : []), ...(!noHcp && unlocked ? [['Lock handicaps', 'Freeze them for the money games', 'more-players']] as any : []),
    ...(isLocal(t.id) && !t.settings.sample ? [[liveMode ? 'Put this trip online' : 'Connect everyone’s phones', liveMode ? 'It is only on this phone right now' : 'Right now scores stay on this phone', 'more-invite']] as any : [])] : []
  const [who, setWho] = useState(() => isLocal(t.id) && !t.settings.sample && !askedWho())
  const hero = t.cover === LOGO || t.cover?.includes('key.webp') ? null : src(t.cover)
  return <>
    <header className="relative overflow-hidden text-cream">
      <div className="relative">
        {hero ? <><img alt="" className="h-[clamp(340px,54vh,500px)] w-full object-cover object-[50%_2%] md:h-[520px]" src={hero} /><div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-pine/80 to-transparent md:hidden" /></> : <div className="grid place-items-center px-5 pb-12 pt-[calc(26px+env(safe-area-inset-top))]"><LogoIntro /></div>}
        {me && <button aria-label={`You are ${me.name}. Change`} onClick={() => setWho(true)} className="absolute left-4 top-[calc(12px+env(safe-area-inset-top))] z-10 grid justify-items-center"><Avatar p={me} size={48} className="!ring-[3px] !ring-[#FFD84A]" /><span className="sport -mt-2 rounded-md bg-pine px-1.5 py-0.5 text-[11px] leading-none text-white">YOU</span></button>}
        <button aria-label={`Updates${unread ? `, ${unread} new` : ''}`} onClick={() => go('feed')} className="absolute right-4 top-[calc(12px+env(safe-area-inset-top))] grid h-12 w-12 place-items-center rounded-full bg-pine/85"><Icon n="bell" />{unread > 0 && <span className="num absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-flag px-1 text-[15px]">{unread > 99 ? '99+' : unread}</span>}</button>
      </div>
      <div className="mow relative -mt-5 border-y-[3px] border-gold"><div className="mx-auto flex max-w-[1180px] items-end justify-between gap-4 px-4 py-4">
        <div><h1 className="text-[33px]">{t.name}</h1><p className="mt-1 text-[16px] text-cream/90">{t.destination}<br />{day(t.start_date, { month: 'short', day: 'numeric' })} to {day(t.end_date, { month: 'short', day: 'numeric' })}</p>{t.settings.sample && <p className="mt-1 text-[15px] text-[#FFD84A]">Sample scores and handicaps, made up to show the app working.</p>}</div>
        {days > 0 && <div className="flex-none text-center"><div className="num text-[50px] italic text-[#FFD84A]">{days}</div><div className="text-[15px] leading-tight">{days === 1 ? 'day to go' : 'days to go'}</div></div>}
      </div></div>
    </header>
    {who && <Who v={v} onClose={() => setWho(false)} />}
    <main className="mx-auto grid max-w-[1180px] gap-6 px-4 pt-5 md:grid-cols-2 md:gap-8">
      {over && <button className="plate !border-gold flex items-end justify-between gap-2 px-4 text-left md:col-span-2" onClick={() => go('awards')}><span className="py-4"><span className="block font-club text-[25px]">The awards are ready</span><span className="block text-smoke">Podium, badges and everyone’s report card</span></span><img alt="" src="art/ui/laurel-right.webp" className="my-3 h-20" /></button>}
      <div className="grid content-start gap-6">
        {r && course && <section><h2 className="mb-2 text-[23px]">{started ? 'On the course' : r.date === today() ? 'Today' : 'Next round'}</h2>
          <div className="plate"><div className="relative h-[178px] bg-forest">{src(course.photo) && <img alt="" loading="lazy" className="h-full w-full object-cover" src={src(course.photo)!} />}<div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-pine/95 to-transparent px-4 pb-3 pt-14 text-cream"><h3 className="text-[25px]">{course.name}</h3><p>{day(r.date, { weekday: 'long', month: 'short', day: 'numeric' })}, par {course.holes.reduce((a, h) => a + h.par, 0)}</p></div></div>
            <div className="rows">{groups.map(g => { const ps = v.round_players.filter(x => x.round_id === r.id && x.group_no === g.no), mine = ps.some(x => x.player_id === v.meId)
              return <div key={g.id} className={cx('row justify-between !py-2.5', mine && 'bg-moss')}><div><div className="num text-[23px]">{time(g.tee_time)}</div><div className="text-[15px] text-smoke">{mine ? 'Your group' : `Group ${g.no}`}</div></div><div className="flex -space-x-1.5">{ps.map(x => <Avatar key={x.id} p={v.player(x.player_id)} size={44} />)}</div></div> })}</div>
            <div className="flex gap-3 p-3.5">{mapFor(course.name) && <button className="btn flex-1" onClick={() => openGps(r.id)}>GPS map</button>}<button className="btn gold flex-1" onClick={() => go('scorecard')}>{started ? 'Keep scoring' : 'Open the scorecard'}</button></div></div></section>}
        {v.events.length > 0 && <Plate title="Live feed" right={<button className="link" onClick={() => go('feed')}>See it all</button>}><div className="rows">{news.map(e => <FeedRow key={e.id} v={v} e={e} />)}</div></Plate>}
        {todo.length > 0 && <Plate title="Before you tee off"><div className="rows">{todo.map(([a, b, to]) => <button key={a} className="row w-full text-left" onClick={() => go(to)}><span className="flex-1"><span className="block font-semibold">{a}</span><span className="text-[15px] text-smoke">{b}</span></span><Icon n="right" s={20} /></button>)}</div></Plate>}
        <section><h2 className="mb-2 text-[23px]">The rounds</h2><div className="grid gap-2.5">{v.rounds.map(x => { const c = v.courses.find(c => c.id === x.course_id), g = v.groups.filter(g => g.round_id === x.id)
          return <button key={x.id} onClick={() => go('more-rounds')} className="plate flex items-stretch text-left"><img alt="" loading="lazy" className="w-[104px] flex-none object-cover" src={src(c?.photo) ?? 'art/ui/grass.webp'} /><span className="flex-1 px-3.5 py-2.5"><span className="flex items-center justify-between gap-2"><span className="sport text-[17px] text-brass">{day(x.date)}</span>{x.status === 'locked' && <Icon n="lock" s={17} />}</span><span className="block font-club text-[18px] leading-tight">{c?.name}</span><span className="text-[15px] text-smoke">{g.length ? `${time(g[0].tee_time)} first off` : 'No tee times yet'}</span></span></button> })}</div></section>
      </div>
      <div className="grid content-start gap-6">
        <section><h2 className="mb-2 text-[23px]">Money games</h2><div className="grid gap-3">{byComp.map(l => <GameBanner key={l[0].comp.id} list={l} onClick={() => go('money')} />)}{!byComp.length && <div className="plate p-4 text-smoke">No games yet. {v.isAdmin && <button className="link" onClick={() => go('more-games')}>Set one up</button>}</div>}</div></section>
        {pos && me && <button onClick={() => go('money')} className="plate mow flex items-end justify-between gap-3 px-4 text-left text-cream"><span className="py-4"><span className="block font-club text-[21px]">{first(me)}</span><span className="mt-1 block text-[15px] text-cream/85">Winning now {fmtMoney(pos.projected + pos.confirmed)}, buy-ins {fmtMoney(pos.owed)}</span><span className="mt-2 block"><span className={cx('num text-[34px]', pos.projected + pos.confirmed - pos.owed >= 0 ? 'text-up-lit' : 'text-[#FF9A8C]')}>{fmtMoney(pos.projected + pos.confirmed - pos.owed, true)}</span> <span className="text-[15px]">if it ended now</span></span></span><Avatar p={me} full pose={pos.projected + pos.confirmed > pos.owed ? 'pump' : 'idle'} size={150} className="self-end" /></button>}
        {recap && <button onClick={() => go('recap-' + recap.round!.seq)} className="plate !border-gold flex items-end justify-between gap-2 px-4 text-left"><span className="py-4"><span className="block font-club text-[23px]">{recap.title} recap</span><span className="mt-1 block text-[16px]">{names(v, recap.winner!.ids)} won at {recap.winner!.text}</span></span><Avatar p={v.player(recap.winner!.ids[0])} full pose="pump" size={96} /></button>}
        {v.events.length > 0 && <button onClick={() => go('badges')} className="plate p-4 text-left"><span className="flex items-center justify-between"><span className="font-club text-[23px]">Badges</span><span className="text-[15px] text-smoke">{owned.length} of {shown(v).length} claimed</span></span><span className="mt-3 flex flex-wrap gap-2.5">{shown(v).map(b => <Medal key={b.key} icon={b.icon} on={!!b.holders.length} size={46} />)}</span></button>}
        <section><h2 className="mb-2 text-[23px]">The fellas</h2><div className="plate"><div className="relative bg-[linear-gradient(#8FC7EC,#D8EDF5_78%)]"><div className="rail relative z-10 !gap-1 px-3 pt-4">{v.players.map(p => <button key={p.id} onClick={() => go('more-player-' + p.sort)} className="flex flex-col items-center justify-end" aria-label={p.name}><Avatar p={p} full size={174} /></button>)}</div><div className="grass absolute inset-x-0 bottom-0 h-7" /></div>
          <div className="flex items-center justify-between px-4 py-1.5"><span className="text-[15px] text-smoke">{v.players.length} players</span><button className="link" onClick={() => go('more-players')}>Profiles and handicaps</button></div></div></section>
        {byComp.some(l => l.some(r => r.final)) && <Plate title="Paid out"><div className="rows">{v.results_live.filter(r => r.final).map(r => { const w = Object.entries(totalPayouts(r)).sort((a, b) => b[1] - a[1])[0]; return <div key={r.comp.id + r.scope} className="row justify-between"><span><b className="font-semibold">{r.comp.name}</b><br /><span className="text-[15px] text-smoke">{r.label}, {w ? first(v.player(w[0])) : ''}</span></span>{w && <Money c={w[1]} className="text-[24px]" />}</div> })}</div></Plate>}
      </div>
    </main></>
}
