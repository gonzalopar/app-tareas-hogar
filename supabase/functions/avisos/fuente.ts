// Fuente de la función programada "avisos". `npm run funcion` la empaqueta en index.ts
// (un solo archivo, listo para pegar en el editor de Edge Functions de Supabase).
//
// Cada 15 minutos (pg_cron):
//  - Recordatorio a cada perfil por sus tareas que vencen pronto sin completar:
//      diaria → 20:00 · semanal y quincenal → domingo 18:00 · mensual → último día 10:00 (hora de Chile)
//      Las tareas "cuando sea necesario" no tienen recordatorio.
//  - Domingo 22:00: resumen de la semana cerrada a ambos perfiles (ganador y no cumplidas).
import * as webpush from 'jsr:@negrel/webpush@0.5.0'
import { periodoDe, type Periodicidad } from '../../../src/lib/periodos.ts'
import { movimientos, totalesSemana, type Completada, type Seleccion, type Tarea } from '../../../src/lib/puntaje.ts'
import { semanaAnterior, semanaDe } from '../../../src/lib/semana.ts'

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

Deno.serve(async req => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('no autorizado', { status: 401 })

  const app = await webpush.ApplicationServer.new({
    contactInformation: 'mailto:avisos@example.invalid',
    vapidKeys: await webpush.importVapidKeys(JSON.parse(Deno.env.get('VAPID_KEYS')!)),
  })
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

  async function enviar(perfilId: number | null, titulo: string, cuerpo: string, etiqueta: string) {
    for (const s of suscripciones.filter(x => perfilId === null || x.perfil_id === perfilId)) {
      try {
        const sub = app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
        await sub.pushTextMessage(JSON.stringify({ titulo, cuerpo, etiqueta }), { ttl: 6 * 3600, urgency: webpush.Urgency.High })
        enviados.push(`${etiqueta} → ${nombre(s.perfil_id)}`)
      } catch (e) {
        if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 404)) await borrarSuscripcion(s.endpoint)
        else console.error('push', e)
      }
    }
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
    const restan = nuevas.some(x => x.t.periodicidad !== 'diario')
    await enviar(p.id, titulo, cuerpo + (restan ? '\nSi no la completas, resta sus puntos.' : ''), `recordatorio-${p.id}`)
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

  return new Response(JSON.stringify({ ok: true, enviados }), { headers: { 'Content-Type': 'application/json' } })
})
