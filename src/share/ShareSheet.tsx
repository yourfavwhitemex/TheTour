import { useEffect, useRef, useState } from 'react'
import { render, type Format, type Spec } from './draw'
import { saveFile } from '../store/actions'
import { toast } from '../store/store'
import { Seg, Sheet, Toggle } from '../ui/kit'
/** Preview, pick a shape, then share or save. The preview is the real file, so what you see is what gets sent. */
export function ShareSheet({ spec, name, onClose }: { spec: Spec; name: string; onClose: () => void }) {
  const [f, setF] = useState<Format>('9:16'), [money, setMoney] = useState(true), [pic, setPic] = useState<{ url: string; blob: Blob } | null>(null), [err, setErr] = useState(false), n = useRef(0)
  const hasMoney = (spec.kind === 'recap' || spec.kind === 'report') ? spec.tiles.some(t => t.money) : spec.kind === 'podium' ? spec.places.some(p => p.cents) : spec.kind === 'board' && spec.rows.some(r => r.cents)
  const key = JSON.stringify(spec)
  useEffect(() => { const k = ++n.current; let url = ''; setErr(false); render(spec, f, money).then(blob => { if (k !== n.current) return; url = URL.createObjectURL(blob); setPic({ url, blob }) }).catch(e => { console.error(e); setErr(true) }); return () => { if (url) setTimeout(() => URL.revokeObjectURL(url), 1000) } }, [f, money, key])
  const file = `golffellas-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${f === '9:16' ? 'story' : 'square'}.png`, asFile = pic && new File([pic.blob], file, { type: 'image/png' }), can = !!asFile && !(window as any).claude && !!navigator.canShare?.({ files: [asFile] })
  const save = async () => { if (pic && !await saveFile(file, pic.blob)) toast('Press and hold the picture to save it') }
  return <Sheet title="Share it" onClose={onClose} foot={<>{can && <button className="btn gold" onClick={() => { navigator.share({ files: [asFile!] }).catch(() => {}) }}>Share</button>}<button className={can ? 'btn' : 'btn gold'} disabled={!pic} onClick={save}>Save picture</button></>}>
    <Seg label="Shape" value={f} onChange={v => { if (v !== f) { setPic(null); setF(v) } }} options={[['9:16', 'Story, 9:16'], ['1:1', 'Square, 1:1']]} />
    <div className="my-3 grid min-h-[300px] place-items-center">{err ? <p>The picture didn’t load. Close this and try again.</p> : pic ? <img alt="Preview of the share picture" src={pic.url} className="max-h-[52dvh] rounded-xl border-[3px] border-[#8FD0FF]" /> : <p className="text-smoke">Drawing it</p>}</div>
    {hasMoney && <div className="plate !shadow-none"><Toggle on={money} onChange={setMoney} label="Show dollar amounts" hint="Turn off before posting it publicly" /></div>}</Sheet>
}
