import { useState, type ReactNode } from 'react'
import type { TripView } from '../store/store'
import { toPar, type Prize } from '../engine/competitions'
import type { Competition } from '../engine/types'
import { canScore } from '../store/actions'
import { PickHoles } from './More'
import { MarkSheet, markInfo } from './Scorecard'
import { fmtMoney, rankLow } from '../engine/money'
import { Proof, Avatar, Empty, Icon, Money, Seg, Sheet, Status, cx, first } from '../ui/kit'
import { currentRound } from './Home'
import { tooClose } from '../engine/measure'
import { ShareSheet } from '../share/ShareSheet'

type Tab = 'overall' | 'today' | 'gross' | 'net' | 'pin' | 'hard' | 'money'
interface R { stats?: string; id: string; val: number | null; prev: number | null; thru: string; main: string; sub: string; cols?: ReactNode[]; cents?: number }
const red = (n: number | null) => n != null && n < 0 ? 'text-down' : ''

export function Leaderboard({ v }: { v: TripView }) {
  const [tab, setTab] = useState<Tab>('overall'), cur = currentRound(v), [rid, setRid] = useState(cur?.id ?? ''), round = v.rounds.find(r => r.id === rid) ?? cur, [share, setShare] = useState(false), [mark, setMark] = useState<{ p: Prize; comp: Competition } | null>(null), [edit, setEdit] = useState<{ comp: Competition; pool: number } | null>(null)
  const proj = (id: string) => { const p = v.ledger.positions.get(id)!; return p.projected + p.confirmed }
  const all = (id: string) => v.rounds.map(r => v.cards.get(`${r.id}:${id}`)), done = v.rounds.length > 0 && v.rounds.every(r => r.status === 'locked')
  const tot = (id: string, k: 'grossToPar' | 'netToPar', n = v.rounds.length) => { const c = all(id).slice(0, n).filter(c => c && c.thru > 0); return !c.length || c.some(x => x![k] == null) ? null : c.reduce((a, x) => a + x![k]!, 0) }
  /** Overall movement is against the standings before the current round; a single round compares with one hole ago. */
  const upto = cur ? v.rounds.findIndex(r => r.id === cur.id) : 0
  const lastHole = (id: string) => { const c = round && v.cards.get(`${round.id}:${id}`); if (!c || c.thru < 2) return null; const h = [...c.holes].reverse().find(h => h.gross != null)!; return c.netToPar != null ? c.netToPar - (h.net! - h.par) : c.grossToPar - (h.gross! - h.par) }
  const anyNet = v.players.some(p => p.handicap_index != null) || v.round_players.some(r => r.locked_index != null)
  let rows: R[] = [], final = done, note = ''
  const thruAll = (id: string) => { const c = round && cur && v.cards.get(`${cur.id}:${id}`); const n = all(id).reduce((a, x) => a + (x?.thru ?? 0), 0); return !n ? 'Not started' : c && c.thru > 0 && !c.complete ? `${cur!.name.slice(0, 3)} thru ${c.thru}` : `${n} holes` }
  const line = (id: string, cs: (ReturnType<typeof all>[number])[]) => { const on = cs.filter(c => c && c.thru > 0), hcp = v.player(id)?.handicap_index; return [hcp == null ? 'No hcp' : `Hcp ${hcp < 0 ? '+' + -hcp : hcp}`, ...(on.length ? [`${on.reduce((a, c) => a + c!.gross, 0)} gross`, ...(on.every(c => c!.net != null) ? [`${on.reduce((a, c) => a + c!.net!, 0)} net`] : [])] : [])].join(', ') }
  if (tab === 'overall') { const k = anyNet ? 'netToPar' as const : 'grossToPar' as const; note = anyNet ? 'Net to par, whole trip' : 'Gross to par until handicaps are in'
    rows = v.players.map(p => ({ id: p.id, val: tot(p.id, k), prev: upto > 0 ? tot(p.id, k, upto) : null, thru: thruAll(p.id), main: toPar(tot(p.id, k)), sub: '', stats: line(p.id, all(p.id)), cents: proj(p.id) })) }
  if (tab === 'today' && round) { final = round.status === 'locked'; note = `${v.courses.find(c => c.id === round.course_id)?.name}`
    rows = v.players.map(p => { const c = v.cards.get(`${round.id}:${p.id}`), on = c && c.thru > 0, val = on ? c.netToPar ?? c.grossToPar : null; return { id: p.id, val, prev: lastHole(p.id), thru: !on ? 'Not started' : c.complete ? 'Finished' : `Thru ${c.thru}`, main: toPar(val), sub: '', stats: line(p.id, [c]), cents: v.results_live.filter(r => r.scope === round.id).reduce((a, r) => a + (r.payouts[p.id] ?? 0) + (r.refunds[p.id] ?? 0), 0) } }) }
  if (tab === 'gross' || tab === 'net') { const net = tab === 'net', k = net ? 'netToPar' as const : 'grossToPar' as const; note = net ? 'Net strokes by round' : 'Gross strokes by round'
    rows = v.players.map(p => { const cs = all(p.id), played = cs.filter(c => c && c.thru > 0 && (!net || c.net != null)), val = tot(p.id, k); return { id: p.id, val, prev: upto > 0 ? tot(p.id, k, upto) : null, thru: '', main: played.length && val != null ? String(played.reduce((a, c) => a + (net ? c!.net! : c!.gross), 0)) : '–', sub: toPar(val), cols: cs.map((c, i) => <span key={i} className={cx('num text-[17px]', c && c.thru > 0 && !c.complete && 'italic text-smoke')}>{c && c.thru > 0 && (net ? c.net : c.gross) != null ? (net ? c.net : c.gross) : '–'}</span>) } }) }
  if (tab === 'money') { note = 'Winnings minus buy-ins'; final = v.results_live.length > 0 && v.results_live.every(r => r.final)
    rows = v.players.map(p => { const x = v.ledger.positions.get(p.id)!, n = x.projected + x.confirmed - x.owed; return { id: p.id, val: v.scores.length || v.ctp_marks.length ? -n : null, prev: null, thru: `${x.confirmed ? 'confirmed ' : ''}`, main: '', sub: '', cents: n } }) }
  const ranked = rankLow(rows.filter(r => r.val != null), r => r.val!), before = new Map(rankLow(rows.filter(r => r.prev != null), r => r.prev!).map(o => [o.item.id, o.rank])), rest = rows.filter(r => r.val == null)
  const games = v.results_live.filter(r => r.comp.type === (tab === 'pin' ? 'closest_pin' : 'hardest_hole')).filter(r => tab === 'hard' || r.scope === 'trip' || r.scope === round?.id)
  const canShare = ranked.length > 0 && ['overall', 'today', 'gross', 'net'].includes(tab), title = { overall: 'Leaderboard', today: round?.name ?? '', gross: 'Gross', net: 'Net' }[tab as string] ?? ''
  const picker = <Seg label="Round" value={round?.id ?? ''} onChange={setRid} options={v.rounds.map(r => [r.id, r.name])} />
  return <>
    <header className="mow text-cream"><div className="mx-auto max-w-[900px] px-4 pb-3 pt-4"><div className="mb-2 flex items-center justify-between"><h1 className="text-[32px]">Leaderboard</h1>{canShare && <button aria-label="Share" className="btn sm gold" onClick={() => setShare(true)}><Icon n="share" s={18} /></button>}</div>
      <Seg label="Leaderboard" value={tab} onChange={setTab} options={[['overall', 'Overall'], ['today', 'By round'], ['gross', 'Gross'], ['net', 'Net'], ['pin', 'Closest to the pin'], ['hard', 'Hardest hole'], ['money', 'Money']]} /></div></header>
    <main className="mx-auto max-w-[900px] px-4 pt-4">
      {(tab === 'today' || tab === 'pin') && <div className="mb-3">{picker}</div>}
      {tab !== 'pin' && tab !== 'hard' ? <>
        <div className="mb-3 flex items-center justify-between gap-3"><p className="note">{note}</p><Status final={final} /></div>
        {ranked.length > 0 && tab !== 'money' && ranked[0].rank === 1 && <Leader v={v} id={ranked[0].item.id} tied={ranked[0].tied} main={ranked[0].item.main} thru={ranked[0].item.thru} val={ranked[0].item.val} />}
        <div className="plate">{(tab === 'gross' || tab === 'net') && <div className="flex items-center gap-1.5 border-b-2 border-sand px-3 py-2 text-[13px] text-smoke"><span className="flex-1">Player</span>{v.rounds.map(r => <span key={r.id} className="w-[27px] flex-none text-center">{r.name.slice(0, 3)}</span>)}<span className="w-11 flex-none text-right">Total</span></div>}
          <div className="rows">{ranked.map(({ item: r, rank, tied }) => <Row key={r.id} v={v} r={r} rank={rank} tied={tied} up={before.has(r.id) ? before.get(r.id)! - rank : 0} tab={tab} />)}{rest.map(r => <Row key={r.id} v={v} r={r} rank={null} tied={false} up={0} tab={tab} />)}</div></div>
        {!ranked.length && <p className="mt-3 note">Positions fill in as soon as someone posts a score.</p>}
        {ranked.length > 0 && !final && tab === 'overall' && <p className="mt-3 note">Ranked by net score to par through the holes each player has finished, so early and late groups compare fairly. Dollars are what each player would win if everything ended now.</p>}
      </> : <div className="grid gap-5">{games.map(g => <section key={g.comp.id + g.scope}><div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-[22px]">{tab === 'hard' && g.scope !== 'trip' ? g.label : g.comp.name}</h2><span className="flex flex-none items-center gap-2">{tab === 'pin' && v.isAdmin && !g.final && <button className="btn sm whitespace-nowrap" onClick={() => setEdit({ comp: g.comp, pool: g.pool })}>Pick holes</button>}<Status final={g.final} /></span></div>
        <div className="plate rows">{g.prizes.filter(p => tab === 'hard' || p.round.id === round?.id).map(p => <div key={p.key} className="row flex-wrap !gap-y-1"><span className="num mow grid h-12 w-12 flex-none place-items-center rounded-xl text-[27px] italic ring-2 ring-[#8FD0FF] text-[#FFD84A]">{p.hole}</span>
          <span className="flex-1 leading-tight">{p.winners.length ? <><b className="font-semibold">{p.winners.map(w => first(v.player(w))).join(', ')}</b><span className="block text-[15px] text-smoke">{p.label}{p.state === 'leading' ? ', leading' : p.winners.length > 1 ? ', tied' : ''}</span></> : <span className="text-smoke">{p.state === 'unclaimed' ? (tab === 'pin' ? 'Nobody hit the green' : 'Nobody finished it') : tab === 'pin' ? `Par ${p.par}, no one on the green yet` : `Par ${p.par}, ${p.yards ?? '–'} yards`}</span>}</span>
          {tab === 'pin' && <Proof id={p.marks[0]?.photo_id} />}
          {tab === 'pin' && round?.status === 'open' && !g.final && v.round_players.some(x => x.round_id === round.id && canScore(v, round, x.player_id)) && <button className="btn sm" aria-label={`Mark hole ${p.hole}`} onClick={() => setMark({ p, comp: g.comp })}>Mark</button>}
          <span className="text-right"><Money c={p.cents} className="text-[22px]" />{p.carried > 0 && p.cents > 0 && <span className="block text-[13px] text-smoke">{`+${(p.carried / 100).toFixed(2)} rolled`}</span>}</span>{tab === 'pin' && p.marks[0] && (markInfo(p.marks[0]) || tooClose(p.marks).length > 0) && <span className="basis-full pl-[60px] text-[14px] leading-snug text-smoke">{markInfo(p.marks[0])}{tooClose(p.marks).length > 0 && <span className="block text-[#FFD84A]">Too close to call with {tooClose(p.marks).slice(1).map(m => first(v.player(m.player_id))).join(', ')}</span>}</span>}</div>)}
          {!g.prizes.length && <Empty>No holes on this round fit the game.</Empty>}</div></section>)}
        {!games.length && <div className="plate"><Empty>This game isn’t set up{tab === 'pin' ? ' for this round' : ''}.</Empty></div>}</div>}
    </main>
    {share && <ShareSheet name="leaderboard" onClose={() => setShare(false)} spec={{ kind: 'board', sample: !!v.trip.settings.sample, trip: v.trip.name, when: `${v.trip.name}, ${v.trip.destination}`, title, status: `${note}${final ? ', final' : ', so far'}`, rows: ranked.map(({ item: r, rank, tied }) => ({ rank: `${tied ? 'T' : ''}${rank}`, who: { name: first(v.player(r.id)), avatar: v.player(r.id)?.avatar ?? 'mystery' }, sub: r.stats ?? r.sub, score: r.main, cents: r.cents ? fmtMoney(r.cents) : '' })) }} />}
    {mark && round && <MarkSheet v={v} round={round} p={mark.p} comp={mark.comp} cards={v.players.map(p => v.cards.get(`${round.id}:${p.id}`)!).filter(Boolean)} onClose={() => setMark(null)} />}
    {edit && round && <PickHoles key={round.id} v={v} c={edit.comp} r={round} pool={edit.pool} onClose={() => setEdit(null)} />}
  </>
}
function Leader({ v, id, tied, main, thru, val }: { v: TripView; id: string; tied: boolean; main: string; thru: string; val: number | null }) {
  const p = v.player(id)
  return <div className="plate relative mb-4 h-[168px]"><img alt="" src="art/game/tour.webp" className="absolute inset-0 h-full w-full object-cover opacity-70" /><div className="absolute inset-0 bg-gradient-to-r from-pine via-pine/85 to-transparent" />
    <Avatar p={p} full pose="cheer" size={176} className="absolute bottom-0 right-3" />
    <div className="relative flex h-full flex-col justify-between p-4 text-cream"><div className="flex items-center gap-2"><img alt="" src="art/ui/laurel-left.webp" className="h-9" /><span className="sport text-[21px]">{tied ? 'Tied for the lead' : 'Leader'}</span><img alt="" src="art/ui/laurel-right.webp" className="h-9" /></div>
      <div><div className="font-club text-[30px] leading-none">{first(p)}</div><div className="mt-2 flex items-baseline gap-3"><span className={cx('num text-[46px]', (val ?? 0) < 0 ? 'text-[#FF9A8C]' : 'text-[#FFD84A]')}>{main}</span><span className="text-[15px]">{thru}</span></div></div></div></div>
}
function Row({ v, r, rank, tied, up, tab }: { v: TripView; r: R; rank: number | null; tied: boolean; up: number; tab: Tab }) {
  const p = v.player(r.id), wide = tab === 'gross' || tab === 'net', x = v.ledger.positions.get(r.id)!
  return <div className={cx('row !px-3', wide ? '!gap-1.5' : '!gap-2.5', r.id === v.meId && 'bg-moss')}>
    <span className={cx('flex-none text-center', wide ? 'w-7' : 'w-9')}><span className={cx('num block', wide ? 'text-[20px]' : 'text-[24px]')}>{rank == null ? '–' : `${tied ? 'T' : ''}${rank}`}</span>{up !== 0 && <span className={cx('num block text-[14px]', up > 0 ? 'text-up' : 'text-down')} aria-label={up > 0 ? `up ${up}` : `down ${-up}`}>{up > 0 ? '▲' : '▼'}{Math.abs(up)}</span>}</span>
    {rank != null && rank <= 3 && !wide ? <span className="relative flex-none"><Avatar p={p} size={46} /><img alt="" src={`art/ui/medal${[1, 3, 2][rank - 1]}.webp`} className="absolute -bottom-2 -right-1.5 h-7" /></span> : <Avatar p={p} size={wide ? 32 : 46} />}
    <span className="flex-1 leading-tight"><b className="block truncate font-semibold">{first(p)}</b><span className="text-[14px] text-smoke">{tab === 'money' ? `Won ${'$' + ((x.projected + x.confirmed) / 100).toFixed(0)} on $${x.owed / 100} in` : wide ? '' : [r.stats?.split(', ')[0], r.thru].filter(Boolean).join(', ')}</span>{r.stats?.includes(', ') && <span className="block text-[14px] text-smoke">{r.stats.split(', ').slice(1).join(', ')}</span>}</span>
    {r.cols?.map((c, i) => <span key={i} className="w-[27px] flex-none text-center">{c}</span>)}
    {wide ? <span className="w-11 flex-none text-right"><span className="num block text-[24px]">{r.main}</span><span className={cx('num text-[15px]', red(r.val))}>{r.sub}</span></span> : tab === 'money' ? <Money c={r.cents!} sign className="flex-none text-[25px]" /> :
      <span className="w-[62px] flex-none text-right"><span className={cx('num block text-[29px]', red(r.val))}>{r.main}</span>{!!r.cents && <Money c={r.cents} className="mt-0.5 block text-[17px] text-up" />}</span>}
  </div>
}
