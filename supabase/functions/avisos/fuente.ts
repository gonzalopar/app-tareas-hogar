// Fuente de la función programada "avisos". `npm run funcion` la empaqueta en index.ts
// (un solo archivo, listo para pegar en el editor de Edge Functions de Supabase).
//
// Cada 15 minutos (pg_cron):
//  - Recordatorio a cada perfil por sus tareas que vencen pronto sin completar:
//      diaria → 20:00 · semanal y quincenal → domingo 18:00 · mensual → último día 10:00 (hora de Chile)
//      Las tareas "cuando sea necesario" no tienen recordatorio.
//  - Domingo 22:00: resumen de la semana cerrada a ambos perfiles (ganador y no cumplidas).
//  - Tienda: canje nuevo a quien lo entrega; entregado o rechazado a quien lo canjeó.
//  - Pololeo (solo al perfil dueño de la pestaña): sugerencia (alterna entre algo que ella quiere y un panorama) el día y la hora configurados,
//    y avisos de fechas clave (por defecto 14 días, 3 días y el mismo día, a las 10:00).
//
// Además, la base de datos la llama al guardarse cada mensaje del chat ({ mensaje: id }, disparador
// de la migración 008): envía la notificación al otro perfil, una sola vez por mensaje. No requiere
// clave: solo notifica mensajes recién creados, una vez cada uno, con el texto leído de la base.
import * as webpush from 'jsr:@negrel/webpush@0.5.0'
import { periodoDe, type Periodicidad } from '../../../src/lib/periodos.ts'
import { movimientos, totalesSemana, type Canje, type Completada, type Recompensa, type Seleccion, type Tarea } from '../../../src/lib/puntaje.ts'
import { entregaDe } from '../../../src/lib/tienda.ts'
import { semanaAnterior, semanaDe } from '../../../src/lib/semana.ts'
import { avisosDeFechas, elegirSugerencia, planDeSugerencia, textoAvisoFecha, textoSugerencia, tocaSugerencia, type AjustesPololeo, type FechaClave, type Gusto, type Panorama, type Plan } from '../../../src/lib/pololeo.ts'

interface Perfil { id: number; nombre: string }
interface Suscripcion { endpoint: string; perfil_id: number; p256dh: string; auth: string }

const URL_BASE = Deno.env.get('SUPABASE_URL')!
const CLAVE = (() => {
  const s = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (s) { const o = JSON.parse(s); return o.default ?? Object.values(o)[0] as string }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
})()
const H = { apikey: CLAVE, Authorization: `Bearer ${CLAVE}`, 'Content-Type': 'application/json' }

async function leer<T>(tabla: string, query = 'select=*'): Promise<T[]> {
  const r = await fetch(`${URL_BASE}/rest/v1/${tabla}?${query}`, { headers: H })
  if (!r.ok) throw new Error(`${tabla}: ${r.status} ${await r.text()}`)
  return await r.json()
}
async function marcar(clave: string): Promise<boolean> {
  // Inserta la clave; si ya existía, el aviso ya se envió.
  const r = await fetch(`${URL_BASE}/rest/v1/avisos_enviados`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ clave }) })
  if (r.status === 409) return false
  if (!r.ok) throw new Error(`avisos_enviados: ${r.status} ${await r.text()}`)
  return true
}
async function borrarSuscripcion(endpoint: string) {
  await fetch(`${URL_BASE}/rest/v1/suscripciones?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: 'DELETE', headers: H })
}

/** Momento del recordatorio dentro del período (horas antes del fin). */
const HORAS_ANTES: Record<Periodicidad, number> = { diario: 4, semanal: 4, quincenal: 4, mensual: 14, a_pedido: 0 }

const fmtHora = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit' })

// La app (GitHub Pages) llama a la función desde otro dominio.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const servidorPush = async () => webpush.ApplicationServer.new({
  contactInformation: 'mailto:avisos@example.invalid',
  vapidKeys: await webpush.importVapidKeys(JSON.parse(Deno.env.get('VAPID_KEYS')!)),
})

/** Envía un aviso push a los teléfonos de un perfil (o de ambos con null). Borra suscripciones vencidas. */
async function empujar(app: webpush.ApplicationServer, suscripciones: Suscripcion[], perfilId: number | null, datos: Record<string, unknown>, ttl: number) {
  const ok: number[] = []
  for (const s of suscripciones.filter(x => perfilId === null || x.perfil_id === perfilId)) {
    try {
      const sub = app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
      await sub.pushTextMessage(JSON.stringify(datos), { ttl, urgency: webpush.Urgency.High })
      ok.push(s.perfil_id)
    } catch (e) {
      if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 404)) await borrarSuscripcion(s.endpoint)
      else console.error('push', e)
    }
  }
  return ok
}

interface Mensaje { id: number; de_id: number; para_id: number; texto: string; creado_en: string; foto: string | null }

/** Enlace firmado (1 h, lo que dura la foto) a una foto del depósito privado, para mostrarla en la notificación. */
async function enlaceFoto(ruta: string): Promise<string | undefined> {
  const r = await fetch(`${URL_BASE}/storage/v1/object/sign/fotos/${ruta.split('/').map(encodeURIComponent).join('/')}`,
    { method: 'POST', headers: H, body: JSON.stringify({ expiresIn: 3600 }) })
  if (!r.ok) { console.error('foto', r.status, await r.text()); return undefined }
  const { signedURL } = await r.json()
  return signedURL ? `${URL_BASE}/storage/v1${signedURL}` : undefined
}

/** Notificación de un mensaje nuevo del chat. Solo para la sesión del hogar (usuario autenticado). */
async function avisarMensaje(req: Request): Promise<Response> {
  let id: number
  try { id = Number((await req.json()).mensaje) } catch { return responder({ error: 'cuerpo inválido' }, 400) }
  if (!Number.isInteger(id) || id <= 0) return responder({ error: 'mensaje inválido' }, 400)
  const [m] = await leer<Mensaje>('mensajes', `select=*&id=eq.${id}`)
  if (!m) return responder({ error: 'no existe' }, 404)
  // Solo mensajes recién enviados y una sola vez cada uno.
  if (Date.now() - new Date(m.creado_en).getTime() > 10 * 60000) return responder({ ok: true, antiguo: true })
  if (!await marcar(`m|${m.id}`)) return responder({ ok: true, repetido: true })
  const [perfiles, suscripciones] = await Promise.all([
    leer<Perfil>('perfiles'),
    leer<Suscripcion>('suscripciones', `select=*&perfil_id=eq.${m.para_id}`),
  ])
  const de = perfiles.find(p => p.id === m.de_id)?.nombre ?? 'Mensaje nuevo'
  const t = m.texto.trim()
  const texto = m.foto ? (t ? `📷 ${t}` : '📷 Foto') : t
  const imagen = m.foto ? await enlaceFoto(m.foto) : undefined
  const enviados = await empujar(await servidorPush(), suscripciones, m.para_id,
    { titulo: de, cuerpo: texto.length > 300 ? texto.slice(0, 299) + '…' : texto, imagen, etiqueta: `mensaje-${m.de_id}`, tipo: 'mensaje', abrir: 'mensajes' }, 24 * 3600)
  console.log(`mensaje ${m.id}: ${suscripciones.length} teléfono(s) de ${m.para_id}, ${enviados.length} enviado(s)`)
  return responder({ ok: true, telefonos: suscripciones.length, enviados: enviados.length })
}

/** Las fotos del chat duran 1 hora: se borran del depósito y el mensaje queda como "Foto expirada". */
async function borrarFotosVencidas() {
  const limite = new Date(Date.now() - 3600_000).toISOString()
  const viejas = await leer<{ id: number; foto: string }>('mensajes', `select=id,foto&foto=not.is.null&creado_en=lt.${limite}&limit=200`)
  if (viejas.length === 0) return
  const r = await fetch(`${URL_BASE}/storage/v1/object/fotos`, { method: 'DELETE', headers: H, body: JSON.stringify({ prefixes: viejas.map(v => v.foto) }) })
  if (!r.ok) { console.error('borrar fotos', r.status, await r.text()); return }
  const u = await fetch(`${URL_BASE}/rest/v1/mensajes?id=in.(${viejas.map(v => v.id).join(',')})`,
    { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ foto: null, foto_vencida: true }) })
  if (!u.ok) console.error('mensajes', u.status, await u.text())
  else console.log(`fotos borradas: ${viejas.length}`)
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) {
    if (req.method === 'POST') return await avisarMensaje(req)
    return new Response('no autorizado', { status: 401 })
  }

  await borrarFotosVencidas()
  const app = await servidorPush()
  // AHORA_PRUEBA solo para pruebas locales.
  const ahora = Deno.env.get('AHORA_PRUEBA') ? new Date(Deno.env.get('AHORA_PRUEBA')!) : new Date()
  const desde = new Date(ahora.getTime() - 45 * 86400000).toISOString()
  const [perfiles, tareas, selecciones, completadas, suscripciones] = await Promise.all([
    leer<Perfil>('perfiles'),
    leer<Tarea>('tareas'),
    leer<Seleccion>('selecciones'),
    leer<Completada>('completadas', `select=*&completada_en=gte.${desde}`),
    leer<Suscripcion>('suscripciones'),
  ])
  const nombre = (id: number) => perfiles.find(p => p.id === id)?.nombre ?? '?'
  const enviados: string[] = []

  async function enviar(perfilId: number | null, titulo: string, cuerpo: string, etiqueta: string, abrir?: string) {
    for (const id of await empujar(app, suscripciones, perfilId, { titulo, cuerpo, etiqueta, abrir }, 6 * 3600)) enviados.push(`${etiqueta} → ${nombre(id)}`)
  }

  // 1) Recordatorios por perfil.
  const hechas = new Set(completadas.map(c => `${c.tarea_id}|${c.periodo}`))
  for (const p of perfiles) {
    const porVencer: { t: Tarea; fin: Date; clave: string }[] = []
    for (const s of selecciones.filter(x => x.perfil_id === p.id && x.hasta === null)) {
      const t = tareas.find(x => x.id === s.tarea_id && x.activa)
      if (!t || t.periodicidad === 'a_pedido') continue // sin vencimiento
      const per = periodoDe(t.periodicidad, ahora)
      const aviso = per.fin.getTime() - HORAS_ANTES[t.periodicidad] * 3600000
      if (ahora.getTime() < aviso || hechas.has(`${t.id}|${per.clave}`)) continue
      porVencer.push({ t, fin: per.fin, clave: `r|${p.id}|${t.id}|${per.clave}` })
    }
    const nuevas = []
    for (const x of porVencer) if (await marcar(x.clave)) nuevas.push(x)
    if (nuevas.length === 0) continue
    const titulo = nuevas.length === 1 ? `⏰ ${nuevas[0].t.nombre} vence pronto` : `⏰ ${nuevas.length} tareas vencen pronto`
    const cuerpo = nuevas.map(x => `${x.t.nombre} (+${x.t.puntos}) hasta las ${fmtHora.format(new Date(x.fin.getTime() - 60000))}`).join('\n')
    await enviar(p.id, titulo, cuerpo, `recordatorio-${p.id}`)
  }

  // 2) Resumen del cierre semanal (domingo 22:00), dentro de las 6 h siguientes.
  const cerrada = semanaAnterior(semanaDe(ahora))
  if (ahora.getTime() - cerrada.fin.getTime() < 6 * 3600000 && await marcar(`s|${cerrada.inicio.toISOString()}`)) {
    const movs = movimientos(tareas, selecciones, completadas, ahora)
    const tot = totalesSemana(movs, cerrada)
    const [a, b] = perfiles
    const va = tot.get(a.id) ?? 0, vb = tot.get(b.id) ?? 0
    const titulo = va === vb ? `🤝 Empate ${va}–${vb}` : `🏆 Ganó ${va > vb ? a.nombre : b.nombre}: ${Math.max(va, vb)}–${Math.min(va, vb)}`
    const pendientes = perfiles.map(p => {
      const nc = movs.filter(m => m.tipo === 'no_cumplida' && m.perfil_id === p.id && m.instante >= cerrada.inicio && m.instante < cerrada.fin)
      const cuenta = new Map<string, number>()
      for (const m of nc) { const n = tareas.find(t => t.id === m.tarea_id)?.nombre ?? '?'; cuenta.set(n, (cuenta.get(n) ?? 0) + 1) }
      const lista = [...cuenta].map(([n, c]) => c > 1 ? `${n} ×${c}` : n).join(', ')
      return `${p.nombre}: ${lista || 'nada pendiente'}`
    })
    await enviar(null, titulo, 'Quedó pendiente →\n' + pendientes.join('\n'), 'resumen')
  }

  // 3) Tienda: canje nuevo → a quien lo entrega; entregado o rechazado → a quien lo canjeó.
  try { await avisosCanjes(ahora, perfiles, enviar) } catch (e) { console.error('canjes', e) }

  // 4) Pololeo.
  try { await pololeo(ahora, enviar) } catch (e) { console.error('pololeo', e) }

  return new Response(JSON.stringify({ ok: true, enviados }), { headers: { 'Content-Type': 'application/json' } })
})

type Enviar = (perfilId: number | null, titulo: string, cuerpo: string, etiqueta: string, abrir?: string) => Promise<void>

/** Avisos de la tienda (migración 019), una vez por canje y estado. Solo lo de los últimos 2 días. */
async function avisosCanjes(ahora: Date, perfiles: Perfil[], enviar: Enviar) {
  const desde = new Date(ahora.getTime() - 2 * 86400000).toISOString()
  let canjes: Canje[], recompensas: Recompensa[]
  try {
    [canjes, recompensas] = await Promise.all([
      leer<Canje>('canjes', `select=*&or=(creado_en.gte.${desde},resuelto_en.gte.${desde})`),
      leer<Recompensa>('recompensas', 'select=*'),
    ])
  } catch { return } // migración 019 pendiente
  const ids = perfiles.map(p => p.id)
  const nombre = (id: number | undefined) => perfiles.find(p => p.id === id)?.nombre ?? '?'
  for (const c of canjes) {
    const r = recompensas.find(x => x.id === c.recompensa_id)
    const premio = `${r?.emoji ? r.emoji + ' ' : ''}${r?.nombre ?? 'Premio'}`
    if (c.estado === 'pendiente' && await marcar(`c|${c.id}|pendiente`)) {
      await enviar(entregaDe(c, recompensas, ids) ?? null, `🎁 ${nombre(c.perfil_id)} canjeó un premio`, `${premio} (${c.puntos} pts). Márcalo entregado cuando lo cumplas.`, `canje-${c.id}`, 'premios')
    }
    if ((c.estado === 'entregado' || c.estado === 'rechazado') && c.resuelto_en && await marcar(`c|${c.id}|${c.estado}`)) {
      const quien = nombre(entregaDe(c, recompensas, ids))
      const titulo = c.estado === 'entregado' ? `✅ ${quien} entregó tu premio` : `↩️ ${quien} rechazó tu canje`
      const cuerpo = c.estado === 'entregado' ? premio : `${premio}. Te devolvimos ${c.puntos} pts.${c.motivo ? `\n“${c.motivo}”` : ''}`
      await enviar(c.perfil_id, titulo, cuerpo, `canje-${c.id}`, 'premios')
    }
  }
}

/** Sugerencias periódicas de panoramas y avisos de fechas clave, solo al perfil dueño de la pestaña. */
async function pololeo(ahora: Date, enviar: Enviar) {
  let ajustes: AjustesPololeo[]
  try { ajustes = await leer<AjustesPololeo>('pololeo_ajustes', 'select=*&id=eq.1') } catch { return } // migración 011 pendiente
  const a = ajustes[0]
  if (!a?.perfil_id) return
  const [panoramas, planes, fechas, gustos] = await Promise.all([
    leer<Panorama>('pololeo_panoramas'),
    leer<Plan>('pololeo_planes'),
    leer<FechaClave>('pololeo_fechas'),
    leer<Gusto>('pololeo_gustos').catch(() => [] as Gusto[]), // migración 012 pendiente
  ])

  for (const x of avisosDeFechas(fechas, ahora, a.hora_fechas)) {
    if (!await marcar(x.clave)) continue
    const { titulo, cuerpo } = textoAvisoFecha(x)
    await enviar(a.perfil_id, titulo, cuerpo, `pololeo-fecha-${x.fecha.id}`, 'pololeo')
  }

  if (!tocaSugerencia(a, planes, ahora)) return
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(ahora)
  if (!await marcar(`ps|${dia}`)) return
  // La sugerencia anterior que nadie respondió se descarta.
  const pendientes = planes.filter(p => p.estado === 'sugerido')
  if (pendientes.length) {
    const r = await fetch(`${URL_BASE}/rest/v1/pololeo_planes?id=in.(${pendientes.map(p => p.id).join(',')})`,
      { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ estado: 'descartado' }) })
    if (!r.ok) console.error('pololeo_planes', r.status, await r.text())
  }
  const elegida = elegirSugerencia(panoramas, gustos, planes.map(p => p.estado === 'sugerido' ? { ...p, estado: 'descartado' as const } : p), ahora)
  if (!elegida) return
  const fila = planDeSugerencia(elegida)
  // Sin la migración 012 la columna gusto_id no existe: solo se envía cuando hace falta.
  const r = await fetch(`${URL_BASE}/rest/v1/pololeo_planes`, {
    method: 'POST', headers: { ...H, Prefer: 'return=minimal' },
    body: JSON.stringify({ ...fila, gusto_id: fila.gusto_id ?? undefined, estado: 'sugerido', automatica: true }),
  })
  if (!r.ok) throw new Error(`pololeo_planes: ${r.status} ${await r.text()}`)
  const { titulo, cuerpo } = textoSugerencia(elegida, ahora)
  await enviar(a.perfil_id, titulo, cuerpo, 'pololeo-sugerencia', 'pololeo')
}
