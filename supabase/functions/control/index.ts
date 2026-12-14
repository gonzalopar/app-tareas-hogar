// Función `control`: busca videos de YouTube para la pestaña Control y para el agente del PC.
// Las órdenes de voz no pasan por aquí: las interpreta Claude Code en el PC (agente-pc).
// Se publica con verificación JWT: solo la responde la sesión del hogar.
// Secreto: YOUTUBE_API_KEY.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Video { video_id: string; titulo: string; canal: string }

/** Decodifica las entidades HTML que trae el título de YouTube (&amp;, &#39;, …). */
const texto = (s: string) => s.replace(/&(#39|quot|amp|lt|gt);/g, (_, e) => ({ '#39': "'", quot: '"', amp: '&', lt: '<', gt: '>' } as Record<string, string>)[e])

async function buscarYoutube(consulta: string, max = 5): Promise<Video[]> {
  const clave = Deno.env.get('YOUTUBE_API_KEY')
  if (!clave) throw new Error('Falta el secreto YOUTUBE_API_KEY en Supabase.')
  const u = new URL('https://www.googleapis.com/youtube/v3/search')
  u.search = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: String(max), q: consulta, regionCode: 'CL', relevanceLanguage: 'es', safeSearch: 'none', key: clave }).toString()
  const r = await fetch(u)
  if (!r.ok) throw new Error(`YouTube respondió ${r.status}${r.status === 403 ? ' (¿cuota diaria agotada?)' : ''}.`)
  const j = await r.json() as { items: { id: { videoId: string }; snippet: { title: string; channelTitle: string } }[] }
  return j.items.map(i => ({ video_id: i.id.videoId, titulo: texto(i.snippet.title), canal: texto(i.snippet.channelTitle) }))
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405)
  try {
    const cuerpo = await req.json() as { youtube?: string }
    if (typeof cuerpo.youtube === 'string' && cuerpo.youtube.trim()) {
      return responder({ videos: await buscarYoutube(cuerpo.youtube.trim().slice(0, 200)) })
    }
    return responder({ error: 'Falta "youtube".' }, 400)
  } catch (e) {
    console.error(e)
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
