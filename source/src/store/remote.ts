import type { SupabaseClient } from '@supabase/supabase-js'
import type { TableName } from '../engine/types'
declare global { interface Window { GOLFFELLAS_CONFIG?: { supabaseUrl?: string; supabaseKey?: string; siteUrl?: string } } }

export type PushOutcome = { ok: true; row: any } | { ok: false; kind: 'conflict'; row: any } | { ok: false; kind: 'refused'; message: string; row: any | null } | { ok: false; kind: 'offline' }
export const cfg = typeof window === 'undefined' ? {} : window.GOLFFELLAS_CONFIG ?? {}
export const liveMode = !!(cfg.supabaseUrl && cfg.supabaseKey)
export let sb: SupabaseClient | null = null
/** The database code is a third of the download, so a phone only fetches it once the trip is online. */
export const ready = async () => { if (liveMode && !sb) { const { createClient } = await import('@supabase/supabase-js'); sb = createClient(cfg.supabaseUrl!, cfg.supabaseKey!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, storageKey: 'golffellas-auth' } }) } }

const network = (e: any, status: number) => status === 0 || status >= 500 || status === 429 || /fetch|network|load failed|timeout/i.test(e?.message ?? '')
export async function signIn(): Promise<string | null> {
  if (!sb) return null
  const { data } = await sb.auth.getSession(); if (data.session) return data.session.user.id
  const { data: a, error } = await sb.auth.signInAnonymously()
  if (error) throw new Error(/anonymous/i.test(error.message) ? 'Turn on "Allow anonymous sign-ins" in Supabase first.' : error.message)
  return a.user?.id ?? null
}
export async function pull(table: TableName, trip: string, since: string | null): Promise<any[]> {
  const out: any[] = []
  for (let from = 0; ; from += 1000) {
    let q = sb!.from(table).select('*').eq('trip_id', trip)
    if (since) q = q.gt('updated_at', since)
    const { data, error } = await q.order('updated_at').order('id').range(from, from + 999)
    if (error) throw error
    out.push(...data); if (data.length < 1000) return out
  }
}
export async function getRow(table: TableName, id: string): Promise<any | null> { const { data, error } = await sb!.from(table).select('*').eq('id', id).maybeSingle(); if (error) throw error; return data }
/** Insert, or update only if the server still has the version this edit started from. */
export async function push(table: TableName, row: any, base: number): Promise<PushOutcome> {
  const { version: _v, updated_at: _u, updated_by: _b, ...body } = row
  const q = base ? sb!.from(table).update(body).eq('id', row.id).eq('version', base).select() : sb!.from(table).insert(body).select()
  const { data, error, status } = await q
  if (!error && data?.length) return { ok: true, row: data[0] }
  if (error && network(error, status)) return { ok: false, kind: 'offline' }
  let server: any = null
  try { server = await getRow(table, row.id) } catch { return { ok: false, kind: 'offline' } }
  if (!error || error.code === '23505') if (server && server.version !== base) return { ok: false, kind: 'conflict', row: server }
  const m = error?.message ?? ''
  if (/one_of_each_character/.test(m)) return { ok: false, kind: 'refused', row: server, message: 'Someone already has that character' }
  return { ok: false, kind: 'refused', row: server, message: /row-level|permission/.test(m) || !error ? 'Only a trip admin, or someone in that foursome, can change that' : error!.code === 'P0001' ? m : `Could not save: ${m}` }
}
/** Many new rows in one request. null means it did not go through and rows should be sent one at a time. */
export async function pushMany(table: TableName, list: any[]): Promise<any[] | null> {
  const { data, error } = await sb!.from(table).insert(list.map(({ version, updated_at, updated_by, ...b }) => b)).select()
  return error ? null : data
}
export async function rpc(fn: string, args: Record<string, unknown>): Promise<any> {
  const { data, error } = await sb!.rpc(fn, args)
  if (error) throw new Error(/fetch|network|load failed/i.test(error.message) ? 'No connection. Try again when you have signal.' : error.message)
  if (data?.error) throw new Error(data.error)
  return data
}
export function subscribe(trip: string, onRow: (t: TableName, row: any) => void, onStatus: (live: boolean) => void): () => void {
  const ch = sb!.channel('trip:' + trip).on('postgres_changes', { event: '*', schema: 'public', filter: `trip_id=eq.${trip}` } as any, (p: any) => p.new?.id && onRow(p.table, p.new)).subscribe(s => onStatus(s === 'SUBSCRIBED'))
  return () => { sb!.removeChannel(ch) }
}
