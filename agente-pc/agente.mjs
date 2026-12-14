// Agente del PC: recibe las órdenes de la pestaña Control (tabla `comandos` en Supabase)
// y las ejecuta en este PC Windows o en la TV LG de la misma red.
// No abre puertos: solo hace conexiones salientes a Supabase y, en la red local, a la TV.
import { spawn } from 'node:child_process'
import { hostname } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import LGTV from 'lgtv2'
import { buscarApp, comandoPc, motivoRechazo } from './acciones.mjs'

const VERSION = '1.0.0'
const AQUI = path.dirname(fileURLToPath(import.meta.url))
const env = (k, obligatorio = true) => {
  const v = process.env[k]?.trim()
  if (!v && obligatorio) { console.error(`Falta ${k} en el archivo .env (ver .env.example).`); process.exit(1) }
  return v || undefined
}
const SUPABASE_URL = env('SUPABASE_URL')
const SUPABASE_KEY = env('SUPABASE_PUBLISHABLE_KEY')
const CORREO = env('CORREO')
const CLAVE = env('CLAVE')
const TV_IP = env('TV_IP', false)
const TV_MAC = env('TV_MAC', false)
/** Algunas veces YouTube abre el video sin reproducir: con esto se manda OK tras N ms (0 = no). */
const YOUTUBE_ENTER_MS = Number(env('YOUTUBE_ENTER_MS', false) ?? 0)
/** Una orden que esperó más que esto (PC apagado, sin red) no se ejecuta. */
const VENCE_MS = 2 * 60_000

const log = (...a) => console.log(new Date().toLocaleTimeString('es-CL'), ...a)

// ---------- Supabase ----------
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: true } })
{
  const { error } = await sb.auth.signInWithPassword({ email: CORREO, password: CLAVE })
  if (error) { console.error('No pude iniciar sesión en Supabase:', error.message); process.exit(1) }
}

// ---------- TV ----------
const tv = { conectada: false, encendida: undefined, apps: [], volumen: undefined, silenciada: undefined, error: undefined }
let lgtv = null
if (TV_IP) {
  lgtv = new LGTV({ host: TV_IP, mac: TV_MAC, keyFile: path.join(AQUI, 'clave-tv'), reconnect: 10_000, timeout: 10_000 })
  let ultimoError = ''
  lgtv.on('prompt', () => log('TV: acepta la solicitud de conexión que apareció en la pantalla de la TV.'))
  lgtv.on('error', e => {
    tv.error = e.message
    if (e.message !== ultimoError) log('TV:', e.message) // sin repetir el mismo error en cada reintento
    ultimoError = e.message
  })
  lgtv.on('close', () => { if (tv.conectada) log('TV: desconectada.'); tv.conectada = false; void latir() })
  lgtv.on('connect', async () => {
    log('TV: conectada.')
    ultimoError = ''
    Object.assign(tv, { conectada: true, error: undefined })
    try {
      const r = await lgtv.request('ssap://com.webos.applicationManager/listLaunchPoints')
      tv.apps = (r.launchPoints ?? []).map(a => ({ id: a.id, titulo: a.title })).sort((a, b) => a.titulo.localeCompare(b.titulo))
    } catch (e) { log('TV: no pude leer las apps:', e.message) }
    lgtv.subscribe('ssap://audio/getVolume', (err, r) => {
      if (err) return
      tv.volumen = r.volume; tv.silenciada = r.muted
      void latir()
    })
    lgtv.subscribePowerState((err, r) => {
      if (err) return
      tv.encendida = r.state === 'on'
      void latir()
    })
    void latir()
  })
}

let socketBotones = null
async function boton(nombre) {
  if (!socketBotones) {
    socketBotones = await lgtv.getSocket('ssap://com.webos.service.networkinput/getPointerInputSocket')
    lgtv.once('close', () => { socketBotones = null })
  }
  socketBotones.send('button', { name: nombre })
}

const espera = ms => new Promise(r => setTimeout(r, ms))

async function ejecutarTv(accion, p) {
  if (!lgtv) throw new Error('Falta TV_IP en el .env del agente.')
  if (accion === 'encender') {
    // En espera (pantalla apagada) basta encender la pantalla; apagada, Wake-on-LAN.
    if (tv.conectada && tv.encendida === false) {
      try { await lgtv.request('ssap://com.webos.service.tvpower/power/turnOnScreen'); return 'pantalla encendida' } catch { /* sigue con WoL */ }
    }
    await lgtv.wake()
    return 'señal de encendido enviada'
  }
  if (!tv.conectada) throw new Error('La TV está apagada o no responde. Usa Encender primero.')
  switch (accion) {
    case 'apagar': await lgtv.request('ssap://system/turnOff'); return 'apagada'
    case 'volumen_subir': await lgtv.request('ssap://audio/volumeUp'); return null
    case 'volumen_bajar': await lgtv.request('ssap://audio/volumeDown'); return null
    case 'volumen': await lgtv.request('ssap://audio/setVolume', { volume: p.nivel }); return null
    case 'silenciar': await lgtv.request('ssap://audio/setMute', { mute: p.activo !== false }); return null
    case 'tecla': await boton(p.boton); return null
    case 'mensaje': await lgtv.request('ssap://system.notifications/createToast', { message: p.texto }); return null
    case 'abrir_app': {
      const app = buscarApp(tv.apps, p.app)
      if (!app) throw new Error(`No encontré la app "${p.app}" en la TV.`)
      await lgtv.request('ssap://system.launcher/launch', { id: app.id })
      return app.titulo
    }
    case 'youtube': {
      await lgtv.request('ssap://system.launcher/launch', { id: 'youtube.leanback.v4', contentId: `v=${p.video_id}` })
      if (YOUTUBE_ENTER_MS > 0) { await espera(YOUTUBE_ENTER_MS); await boton('ENTER') }
      return null
    }
  }
  throw new Error(`acción de TV sin implementar: ${accion}`)
}

// ---------- PC ----------
function ejecutarPc(accion, p) {
  if (process.platform !== 'win32') throw new Error('Las acciones del PC solo funcionan en Windows.')
  const [programa, args] = comandoPc(accion, p)
  return new Promise((ok, mal) => {
    const h = spawn(programa, args, { windowsHide: true, stdio: 'ignore' })
    h.on('error', mal)
    h.on('exit', c => (c === 0 || accion === 'abrir_url' || accion === 'youtube' ? ok(null) : mal(new Error(`${programa} terminó con código ${c}`))))
  })
}

// ---------- Órdenes ----------
const enCurso = new Set()
async function procesar(c) {
  if (c.estado !== 'pendiente' || enCurso.has(c.id)) return
  enCurso.add(c.id)
  let estado = 'hecho', resultado = null
  try {
    if (Date.now() - new Date(c.creado_en).getTime() > VENCE_MS) { estado = 'vencido'; resultado = 'llegó tarde' }
    else {
      const rechazo = motivoRechazo(c)
      if (rechazo) throw new Error(rechazo)
      resultado = c.dispositivo === 'tv' ? await ejecutarTv(c.accion, c.params ?? {}) : await ejecutarPc(c.accion, c.params ?? {})
    }
  } catch (e) {
    estado = 'error'; resultado = String(e?.message ?? e).slice(0, 300)
  }
  log(`#${c.id} ${c.dispositivo}/${c.accion} → ${estado}${resultado ? ` (${resultado})` : ''}`)
  const { error } = await sb.from('comandos').update({ estado, resultado, ejecutado_en: new Date().toISOString() }).eq('id', c.id)
  if (error) log('No pude guardar el resultado:', error.message)
  enCurso.delete(c.id)
}

async function revisarPendientes() {
  const { data, error } = await sb.from('comandos').select('*').eq('estado', 'pendiente').order('creado_en').limit(20)
  if (error) { log('Supabase:', error.message); return }
  for (const c of data) await procesar(c)
}

// ---------- Latido ----------
let ultimoLatido = 0
async function latir() {
  if (Date.now() - ultimoLatido < 2000) return // los cambios de volumen llegan en ráfaga
  ultimoLatido = Date.now()
  const info = { version: VERSION, pc: { nombre: hostname() }, tv: TV_IP ? { ...tv } : undefined }
  const { error } = await sb.from('agente_estado').upsert({ id: 'pc', visto_en: new Date().toISOString(), info })
  if (error) log('Latido:', error.message)
}

sb.channel('agente')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comandos' }, ({ new: c }) => void procesar(c))
  .subscribe(s => {
    if (s === 'SUBSCRIBED') { log('Escuchando órdenes.'); void revisarPendientes() }
    else if (s !== 'CLOSED') log('Realtime:', s)
  })

// Respaldo por si Realtime se corta (p. ej. al volver de suspensión).
setInterval(() => { ultimoLatido = 0; void latir(); void revisarPendientes() }, 30_000)
void latir()
log(`Agente ${VERSION} en ${hostname()}${TV_IP ? `, TV en ${TV_IP}` : ', sin TV configurada'}.`)
