// Función `control`: convierte una orden en texto ("pon karaoke de Mon Laferte en la tele")
// en órdenes para el agente del PC, y busca videos de YouTube.
// Se publica con verificación JWT: solo la responde la sesión del hogar.
// Secretos: ANTHROPIC_API_KEY (obligatorio para voz) y YOUTUBE_API_KEY (para buscar videos).
import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0'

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

const ACCIONES_TV = ['encender', 'apagar', 'volumen_subir', 'volumen_bajar', 'volumen', 'silenciar', 'tecla', 'abrir_app', 'youtube', 'mensaje']
const ACCIONES_PC = ['abrir_url', 'youtube', 'volumen_subir', 'volumen_bajar', 'silenciar', 'multimedia', 'bloquear', 'suspender', 'apagar', 'cancelar_apagado']

const SISTEMA = `Eres el control remoto de una casa en Chile. Conviertes lo que dice la persona en órdenes para dos dispositivos:
- "tv": televisor LG webOS. Acciones: ${ACCIONES_TV.join(', ')}.
- "pc": computador Windows. Acciones: ${ACCIONES_PC.join(', ')}.

Parámetros (usa null en los que no apliquen):
- youtube: "consulta" con lo que hay que buscar en YouTube (por ejemplo "Mon Laferte karaoke"). El sistema busca y elige el primer video.
- abrir_app (tv): "app" con el nombre de la app tal como aparece en la lista de apps instaladas.
- abrir_url (pc): "url" completa con https://.
- tecla (tv): "boton" uno de UP, DOWN, LEFT, RIGHT, ENTER, BACK, HOME, PLAY, PAUSE, EXIT.
- multimedia (pc): "tecla" uno de play_pausa, siguiente, anterior.
- volumen (tv): "nivel" de 0 a 100. Para "sube/baja el volumen" usa volumen_subir/volumen_bajar; puedes repetir la orden hasta 5 veces si piden "harto".
- silenciar: "activo" true para silenciar, false para quitar el silencio.
- mensaje (tv): "texto" corto que aparece en pantalla.

Reglas:
- "tele", "televisor", "la TV" o no decir dispositivo para videos y apps → tv. "compu", "computador", "PC", "notebook" → pc.
- Si piden algo que no está en la lista, no inventes acciones: deja "ordenes" vacío y explica en "respuesta" qué sí puedes hacer.
- "respuesta": una frase corta en español de Chile que diga lo que vas a hacer.`

const nul = (t: string) => ({ type: [t, 'null'] })
const ESQUEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['respuesta', 'ordenes'],
  properties: {
    respuesta: { type: 'string' },
    ordenes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['dispositivo', 'accion', 'params'],
        properties: {
          dispositivo: { type: 'string', enum: ['tv', 'pc'] },
          accion: { type: 'string', enum: [...new Set([...ACCIONES_TV, ...ACCIONES_PC])] },
          params: {
            type: 'object',
            additionalProperties: false,
            required: ['consulta', 'app', 'url', 'boton', 'tecla', 'nivel', 'activo', 'texto'],
            properties: { consulta: nul('string'), app: nul('string'), url: nul('string'), boton: nul('string'), tecla: nul('string'), nivel: nul('integer'), activo: nul('boolean'), texto: nul('string') },
          },
        },
      },
    },
  },
}

type Params = Record<string, string | number | boolean | null>
interface Orden { dispositivo: 'tv' | 'pc'; accion: string; params: Params }

async function interpretar(pedido: string, apps: string[]) {
  const claude = new Anthropic() // lee ANTHROPIC_API_KEY
  const r = await claude.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA } },
    system: SISTEMA,
    messages: [{ role: 'user', content: `Apps instaladas en la TV: ${apps.length ? apps.join(', ') : '(desconocidas)'}\n\nPedido: ${pedido}` }],
  })
  if (r.stop_reason === 'refusal') return { respuesta: 'No puedo hacer eso.', ordenes: [] }
  const bloque = r.content.find(b => b.type === 'text')
  if (!bloque || bloque.type !== 'text') throw new Error('Claude no devolvió una respuesta.')
  const salida = JSON.parse(bloque.text) as { respuesta: string; ordenes: Orden[] }

  // Limpia nulos y resuelve las búsquedas de YouTube a un video concreto.
  const ordenes = []
  for (const o of salida.ordenes.slice(0, 6)) {
    const p: Params = Object.fromEntries(Object.entries(o.params).filter(([, v]) => v !== null))
    if (o.accion === 'youtube') {
      const [v] = await buscarYoutube(String(p.consulta ?? ''), 1)
      if (!v) return { respuesta: `No encontré "${p.consulta}" en YouTube.`, ordenes: [] }
      ordenes.push({ dispositivo: o.dispositivo, accion: 'youtube', params: { video_id: v.video_id, titulo: v.titulo } })
    } else ordenes.push({ dispositivo: o.dispositivo, accion: o.accion, params: p })
  }
  return { respuesta: salida.respuesta, ordenes }
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405)
  try {
    const cuerpo = await req.json() as { texto?: string; youtube?: string; apps?: string[] }
    if (typeof cuerpo.youtube === 'string' && cuerpo.youtube.trim()) {
      return responder({ videos: await buscarYoutube(cuerpo.youtube.trim().slice(0, 200)) })
    }
    if (typeof cuerpo.texto === 'string' && cuerpo.texto.trim()) {
      if (!Deno.env.get('ANTHROPIC_API_KEY')) return responder({ error: 'Falta el secreto ANTHROPIC_API_KEY en Supabase.' }, 500)
      const apps = (Array.isArray(cuerpo.apps) ? cuerpo.apps : []).filter(a => typeof a === 'string').slice(0, 80).map(a => a.slice(0, 60))
      return responder(await interpretar(cuerpo.texto.trim().slice(0, 500), apps))
    }
    return responder({ error: 'Falta "texto" o "youtube".' }, 400)
  } catch (e) {
    console.error(e)
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
