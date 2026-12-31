import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
/** A real Postgres (WASM) with the parts of Supabase the schema relies on. */
export async function makeDb() {
  const db = await PGlite.create({ extensions: { pgcrypto } })
  await db.exec(`create schema auth; create schema extensions; create role anon; create role authenticated;
    grant usage on schema public, auth, extensions to anon, authenticated; create publication supabase_realtime;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true),'')::uuid $$; grant execute on function auth.uid() to anon, authenticated;`)
  const sql = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'); await db.exec(sql); await db.exec(sql) // running twice must be safe
  /** Run as a signed-in phone. Errors roll back, like one API request. */
  const as = <T = any>(uid: string | null, q: string, args: any[] = []): Promise<T[]> => db.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? '']); await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(q, args)).rows
  })
  return { db, as }
}
