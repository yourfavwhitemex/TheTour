// Test stand-in for a Supabase project: real Postgres (WASM) with supabase/schema.sql behind the same HTTP calls supabase-js makes.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { makeDb } from '../pg.ts'
const PORT = 4180, { db, as } = await makeDb(), root = new URL('../../dist/', import.meta.url).pathname
const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(Date.now() / 1000) + 86400
const session = (id: string) => ({ access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', exp, is_anonymous: true })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: id, user: { id, aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } })
const mime: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/json', mp3: 'audio/mpeg' }
createServer(async (q, r) => {
  const u = new URL(q.url!, `http://localhost:${PORT}`), h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
  const send = (s: number, b: any) => { r.writeHead(s, { ...h, 'Content-Type': 'application/json' }); r.end(JSON.stringify(b)) }
  if (q.method === 'OPTIONS') { r.writeHead(200, h); return r.end() }
  let raw = ''; for await (const c of q) raw += c
  const body = raw ? JSON.parse(raw) : null, uid = (() => { try { return JSON.parse(Buffer.from((q.headers.authorization ?? '').split('.')[1], 'base64url').toString()).sub } catch { return null } })()
  try {
    if (u.pathname === '/__sql') return send(200, (await db.query(body.q)).rows)
    if (u.pathname === '/auth/v1/signup') return send(200, session(randomUUID()))
    if (u.pathname === '/auth/v1/token') return send(200, session(body.refresh_token))
    if (u.pathname.startsWith('/auth/')) return send(200, session(uid).user)
    if (u.pathname.startsWith('/rest/v1/rpc/')) { const f = u.pathname.slice(13), k = Object.keys(body); return send(200, (await as(uid, `select ${f}(${k.map((x, i) => `${x} => $${i + 1}`).join(',')}) r`, Object.values(body)))[0].r) }
    if (u.pathname.startsWith('/rest/v1/')) {
      const t = u.pathname.slice(9), w: string[] = [], a: any[] = []; let tail = ''
      u.searchParams.forEach((v, k) => { if (k === 'order') tail += ' order by ' + v.split(',').map(x => x.split('.')[0]).join(','); else if (k === 'limit' || k === 'offset') tail += ` ${k} ${+v}`; else if (!['select', 'columns'].includes(k)) { const i = v.indexOf('.'); a.push(v.slice(i + 1)); w.push(`${k} ${{ eq: '=', gt: '>' }[v.slice(0, i)]} $${a.length}`) } })
      const where = w.length ? ' where ' + w.join(' and ') : ''
      if (q.method === 'GET') return send(200, (await as(uid, `select row_to_json(x) j from (select * from ${t}${where}${tail}) x`, a)).map((x: any) => x.j))
      const list = Array.isArray(body) ? body : [body], cols = Object.keys(list[0])
      if (q.method === 'POST') return send(201, (await as(uid, `insert into ${t} (${cols}) select ${cols} from jsonb_populate_recordset(null::${t}, $1) returning row_to_json(${t}) j`, [JSON.stringify(list)])).map((x: any) => x.j))
      a.push(JSON.stringify(body)); return send(200, (await as(uid, `update ${t} set (${cols}) = (select ${cols} from jsonb_populate_record(null::${t}, $${a.length}))${where} returning row_to_json(${t}) j`, a)).map((x: any) => x.j))
    }
    if (u.pathname === '/config.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(`window.GOLFFELLAS_CONFIG={supabaseUrl:'http://localhost:${PORT}',supabaseKey:'test'}`) }
    const f = root + (u.pathname === '/' ? 'index.html' : u.pathname.slice(1)); if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'Content-Type': mime[f.split('.').pop()!] ?? 'application/octet-stream' }); r.end(readFileSync(f))
  } catch (e: any) { send(e.code === '42501' ? 403 : e.code === '23505' ? 409 : 400, { code: e.code, message: e.message }) }
}).listen(PORT, () => console.log('ready'))
