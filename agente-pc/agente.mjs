// Agente del PC: recibe las órdenes de la pestaña Control (tabla `comandos` en Supabase)
// y las ejecuta en este PC Windows o en las TVs LG de la misma red.
// No abre puertos: solo hace conexiones salientes a Supabase y, en la red local, a las TVs.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { hostname } from 'node:os'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import LGTV from 'lgtv2'
import { argumentosClaude, buscarApp, comandoPc, leerSalidaClaude, motivoRechazo } from './acciones.mjs'

const VERSION = '1.1.0'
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
const TV2_IP = env('TV2_IP', false)
/** Algunas veces YouTube abre el video sin reproducir: con esto se manda OK tras N ms (0 = no). */
const YOUTUBE_ENTER_MS = Number(env('YOUTUBE_ENTER_MS', false) ?? 0)
/** Voz: Claude Code instalado en este PC con la sesión de la suscripción iniciada (`claude` y luego /login). */
const CLAUDE_BIN = env('CLAUDE_BIN', false) ?? 'claude'
const CLAUDE_MODELO = env('CLAUDE_MODELO', false)
/** Carpeta vacía donde corre Claude Code, para que no lea ni toque otros archivos. */
const DIR_CLAUDE = path.join(AQUI, 'claude-vacio')
mkdirSync(DIR_CLAUDE, { recursive: true })
/** Una orden que esperó más que esto (PC apagado, sin red) no se ejecuta. */
const VENCE_MS = 2 * 60_000

const log = (...a) => console.log(new Date().toLocaleTimeString('es-CL'), ...a)

// ---------- Supabase ----------
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: true } })
{
  const { error } = await sb.auth.signInWithPassword({ email: CORREO, password: CLAVE })
  if (error) { console.error('No pude iniciar sesión en Supabase:', error.message); process.exit(1) }
}

// ---------- TVs ----------
/** Una conexión por televisor LG webOS. Cada uno guarda su autorización en su propio archivo. */
function crearTv(id, ip, mac, nombre) {
  const estado = { nombre, conectada: false, encendida: undefined, apps: [], volumen: undefined, silenciada: undefined, error: undefined }
  const etiqueta = id === 'tv' ? 'TV' : 'TV 2'
  const lgtv = new LGTV({ host: ip, mac, keyFile: path.join(AQUI, id === 'tv' ? 'clave-tv' : `clave-${id}`), reconnect: 10_000, timeout: 10_000 })
  let ultimoError = ''
  let socketBotones = null
  lgtv.on('prompt', () => log(`${etiqueta}: acepta la solicitud de conexión que apareció en la pantalla.`))
  lgtv.on('error', e => {
    estado.error = e.message
    if (e.message !== ultimoError) log(`${etiqueta}:`, e.message) // sin repetir el mismo error en cada reintento
    ultimoError = e.message
  })
  lgtv.on('close', () => { if (estado.conectada) log(`${etiqueta}: desconectada.`); estado.conectada = false; socketBotones = null; void latir() })
  lgtv.on('connect', async () => {
    log(`${etiqueta}: conectada.`)
    ultimoError = ''
    Object.assign(estado, { conectada: true, error: undefined })
    try {
      const r = await lgtv.request('ssap://com.webos.applicationManager/listLaunchPoints')
      estado.apps = (r.launchPoints ?? []).map(a => ({ id: a.id, titulo: a.title })).sort((a, b) => a.titulo.localeCompare(b.titulo))
    } catch (e) { log(`${etiqueta}: no pude leer las apps:`, e.message) }
    lgtv.subscribe('ssap://audio/getVolume', (err, r) => {
      if (err) return
      estado.volumen = r.volume; estado.silenciada = r.muted
      void latir()
    })
    lgtv.subscribePowerState((err, r) => {
      if (err) return
      estado.encendida = r.state === 'on'
      void latir()
    })
    void latir()
  })

  async function boton(nombreBoton) {
    if (!socketBotones) socketBotones = await lgtv.getSocket('ssap://com.webos.service.networkinput/getPointerInputSocket')
    socketBotones.send('button', { name: nombreBoton })
  }

  async function ejecutar(accion, p) {
    if (accion === 'encender') {
      // En espera (pantalla apagada) basta encender la pantalla; apagada, Wake-on-LAN.
      if (estado.conectada && estado.encendida === false) {
        try { await lgtv.request('ssap://com.webos.service.tvpower/power/turnOnScreen'); return 'pantalla encendida' } catch { /* sigue con WoL */ }
      }
      await lgtv.wake()
      return 'señal de encendido enviada'
    }
    if (!estado.conectada) throw new Error(`La ${etiqueta} está apagada o no responde. Usa Encender primero.`)
    switch (accion) {
      case 'apagar': await lgtv.request('ssap://system/turnOff'); return 'apagada'
      case 'volumen_subir': await lgtv.request('ssap://audio/volumeUp'); return null
      case 'volumen_bajar': await lgtv.request('ssap://audio/volumeDown'); return null
      case 'volumen': await lgtv.request('ssap://audio/setVolume', { volume: p.nivel }); return null
      case 'silenciar': await lgtv.request('ssap://audio/setMute', { mute: p.activo !== false }); return null
      case 'tecla': await boton(p.boton); return null
      case 'mensaje': await lgtv.request('ssap://system.notifications/createToast', { message: p.texto }); return null
      case 'abrir_app': {
        const app = buscarApp(estado.apps, p.app)
        if (!app) throw new Error(`No encontré la app "${p.app}" en la ${etiqueta}.`)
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

  return { estado, ejecutar }
}

const espera = ms => new Promise(r => setTimeout(r, ms))

/** Televisores configurados en el .env: TV_IP (y TV_MAC, TV_NOMBRE) y TV2_IP (TV2_MAC, TV2_NOMBRE). */
const tvs = {}
if (TV_IP) tvs.tv = crearTv('tv', TV_IP, TV_MAC, env('TV_NOMBRE', false))
if (TV2_IP) tvs.tv2 = crearTv('tv2', TV2_IP, env('TV2_MAC', false), env('TV2_NOMBRE', false))

function ejecutarTv(dispositivo, accion, p) {
  const t = tvs[dispositivo]
  if (!t) throw new Error(`Falta ${dispositivo === 'tv' ? 'TV_IP' : 'TV2_IP'} en el .env del agente.`)
  return t.ejecutar(accion, p)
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

// ---------- Voz (Claude Code) ----------
function correrClaude(texto) {
  return new Promise((ok, mal) => {
    const teles = Object.entries(tvs).map(([id, t]) => ({ id, nombre: t.estado.nombre, apps: t.estado.apps.map(a => a.titulo) }))
    const h = spawn(CLAUDE_BIN, argumentosClaude(teles, CLAUDE_MODELO), { cwd: DIR_CLAUDE, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = '', err = ''
    const corte = setTimeout(() => h.kill(), 90_000)
    h.stdout.on('data', d => { out += d })
    h.stderr.on('data', d => { err += d })
    h.on('error', e => { clearTimeout(corte); mal(new Error(e.code === 'ENOENT' ? 'No encontré Claude Code en el PC (CLAUDE_BIN).' : e.message)) })
    h.on('close', () => { clearTimeout(corte); if (out.trim()) ok(out); else mal(new Error(err.trim().slice(0, 200) || 'Claude Code no respondió.')) })
    h.stdin.end(`Orden: ${texto}`)
  })
}

const NOMBRE = { tv: 'TV', tv2: 'TV 2', pc: 'PC' }
const describir = o => o.accion === 'youtube' ? `${NOMBRE[o.dispositivo]} · YouTube: ${o.params.titulo}` : null

/** Texto → órdenes con Claude Code; envía las normales y devuelve las que piden confirmación. */
async function interpretar(c) {
  const r = leerSalidaClaude(await correrClaude(c.params.texto))
  const listas = []
  for (const o of r.ordenes) {
    if (o.accion !== 'youtube') { listas.push(o); continue }
    // La búsqueda la hace la función `control` de Supabase (tiene la clave de YouTube).
    const { data, error } = await sb.functions.invoke('control', { body: { youtube: o.params.consulta } })
    const v = data?.videos?.[0]
    if (error || !v) { r.respuesta += ` (No pude buscar "${o.params.consulta}" en YouTube.)`; continue }
    listas.push({ dispositivo: o.dispositivo, accion: 'youtube', params: { video_id: v.video_id, titulo: v.titulo } })
  }
  if (listas.length) {
    const filas = listas.map(o => ({ ...o, descripcion: describir(o), perfil_id: c.perfil_id }))
    const { error } = await sb.from('comandos').insert(filas)
    if (error) throw new Error(`No pude guardar las órdenes: ${error.message}`)
  }
  return JSON.stringify({ respuesta: r.respuesta, ordenes: listas, por_confirmar: r.por_confirmar })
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
      resultado = c.accion === 'interpretar' ? await interpretar(c)
        : c.dispositivo !== 'pc' ? await ejecutarTv(c.dispositivo, c.accion, c.params ?? {}) : await ejecutarPc(c.accion, c.params ?? {})
    }
  } catch (e) {
    estado = 'error'; resultado = String(e?.message ?? e).slice(0, 300)
  }
  log(`#${c.id} ${c.dispositivo}/${c.accion} → ${estado}${resultado ? ` (${resultado.slice(0, 200)})` : ''}`)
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
  const info = { version: VERSION, pc: { nombre: hostname() }, tv: tvs.tv ? { ...tvs.tv.estado } : undefined, tv2: tvs.tv2 ? { ...tvs.tv2.estado } : undefined }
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
log(`Agente ${VERSION} en ${hostname()}${TV_IP ? `, TV en ${TV_IP}` : ', sin TV configurada'}${TV2_IP ? `, TV 2 en ${TV2_IP}` : ''}.`)
