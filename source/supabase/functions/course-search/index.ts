// Optional course search. Keeps your golfcourseapi.com key on the server.
// supabase secrets set GOLF_COURSE_API_KEY=...   then   supabase functions deploy course-search
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  try {
    const { q } = await req.json()
    if (typeof q !== 'string' || q.trim().length < 3 || q.length > 80) return reply({ courses: [] })
    const r = await fetch('https://api.golfcourseapi.com/v1/search?search_query=' + encodeURIComponent(q.trim()), { headers: { Authorization: `Key ${Deno.env.get('GOLF_COURSE_API_KEY')}` } })
    return r.ok ? reply({ courses: (await r.json()).courses ?? [] }) : reply({ error: 'search failed' }, 502)
  } catch { return reply({ error: 'bad request' }, 400) }
})
