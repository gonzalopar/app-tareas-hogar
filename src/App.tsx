import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configurado, supabase } from './lib/supabase.ts'
import { avisarCambio, useDatos, type Datos, type Perfil } from './lib/datos.ts'
import { DEMO } from './lib/demo.ts'
import { leerExcel, type ResultadoExcel } from './lib/excel.ts'
import { PERIODICIDADES, claveAPedido, mesDe, periodoDe, type Periodicidad, type Periodo } from './lib/periodos.ts'
import { completadaEnPeriodoActual, ganadoTotal, movimientos, porVez, saldo, semanasCerradas, totalesEntre, totalesSemana, type Completada, type Ajuste, type Movimiento, type Recompensa, type Tarea, type Canje, type EstadoCanje } from './lib/puntaje.ts'
import { ZONA, semanaAnterior, semanaDe, type Semana } from './lib/semana.ts'
import { activarAvisos, desactivarAvisos, pushDisponible, reasignarAvisos, suscripcionActual } from './lib/push.ts'
import { comprimirFoto, fotoVencida, resumenMensaje, useEnlacesFotos, useMensajes, type Mensaje } from './lib/mensajes.ts'
import { Grafico } from './Grafico.tsx'
import { Icono } from './Icono.tsx'
import { Avatar } from './Avatar.tsx'
import { Peliculas } from './Peliculas.tsx'
import { usePeliculas } from './lib/peliculas.ts'
import { Campo, HojaInferior } from './Hoja.tsx'
import { HojaInvitar, HojaInvitarEnlace, Pololeo } from './Pololeo.tsx'
import { TarjetaInvitacion, VistaInvitacion } from './Invitacion.tsx'
import { responder as responderInvitacion, textoInvitacion, type Invitacion, type Respuesta } from './lib/invitacion.ts'
import { cancelarPlanInvitacion, moverPlanInvitacion } from './lib/pololeoDatos.ts'
import { esDueno } from './lib/pololeo.ts'
import { usePololeo } from './lib/pololeoDatos.ts'
import { Control, type VistaControl } from './Control.tsx'
import { Cosmeticos, ItemPixel, Moneda, Precio, Repisa } from './Tienda.tsx'
import { ProveedorTienda, plantillaDe, spriteLuchador } from './tiendaArte.ts'
import { canjesPendientes, entregaDe, luchadorDe, rarezaDe } from './lib/tienda.ts'
import './App.css'

const fmtHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, hour: '2-digit', minute: '2-digit' })
const fmtDiaHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', hour: '2-digit', minute: '2-digit' })
const fmtFecha = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, day: 'numeric', month: 'short' })
const fmtCorta = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })

const etiquetaPer: Record<Periodicidad, string> = { diario: 'Diaria', semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual', a_pedido: 'Cuando sea necesario' }
const cuando: Record<Periodicidad, string> = { diario: 'hoy', semanal: 'esta semana', quincenal: 'esta quincena', mensual: 'este mes', a_pedido: 'esta semana' }
const porPeriodo: Record<Periodicidad, string> = { diario: 'por día', semanal: 'por semana', quincenal: 'por quincena', mensual: 'por mes', a_pedido: 'cada vez' }
const tituloGrupo: Record<Periodicidad, string> = { diario: 'Hoy', semanal: 'Esta semana', quincenal: 'Esta quincena', mensual: 'Este mes', a_pedido: 'Cuando sea necesario' }
const chipPer: Record<Periodicidad, string> = { diario: '/día', semanal: '/semana', quincenal: '/quincena', mensual: '/mes', a_pedido: '/vez' }

/** Todos los movimientos de puntaje, incluidos los ajustes manuales. */
const movsDe = (datos: Datos, ahora: Date) => movimientos(datos.tareas, datos.selecciones, datos.completadas, ahora, datos.ajustes)

/** Cuántas veces completó un perfil una tarea "a pedido" en la semana en curso. */
function vecesSemana(datos: Datos, tareaId: number, perfilId: number, ahora: Date) {
  const s = semanaDe(ahora)
  return datos.completadas.filter(c => c.tarea_id === tareaId && c.perfil_id === perfilId && new Date(c.completada_en) >= s.inicio && new Date(c.completada_en) < s.fin)
}

/** "2 d 5 h", "5 h 12 min", "12 min". */
function restante(ms: number) {
  const min = Math.max(0, Math.floor(ms / 60000))
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${m} min`
  return `${m} min`
}

/** Texto de vencimiento de un período. */
function vence(p: Periodicidad, fin: Date) {
  const ultimo = new Date(fin.getTime() - 60_000)
  if (p === 'diario') return `hasta las ${fmtHora.format(ultimo)}`
  if (p === 'a_pedido') return 'sin vencimiento'
  if (p === 'semanal' || p === 'quincenal') return `hasta el ${fmtDiaHora.format(fin)}`
  return `hasta el ${fmtFecha.format(ultimo)}`
}

/** Reloj que avanza cada 30 s para refrescar cierres y vencimientos sin recargar. */
function useAhora() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setAhora(new Date()), 30_000); return () => clearInterval(i) }, [])
  return ahora
}

/** Tema guardado en el teléfono (oscuro por defecto); index.html lo aplica antes de cargar. */
function useTema() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema ?? 'oscuro')
  useEffect(() => {
    document.documentElement.dataset.tema = tema
    localStorage.setItem('tema', tema)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema === 'oscuro' ? '#000000' : '#f4fbfa')
  }, [tema])
  return [tema, setTema] as const
}

export default function App() {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [listo, setListo] = useState(DEMO || !configurado)

  useEffect(() => {
    if (DEMO || !configurado) return
    void supabase.auth.getSession().then(({ data }) => { setSesion(data.session); setListo(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configurado && !DEMO) return <Centro><p>Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.</p></Centro>
  if (!listo) return <Cargando />
  if (!sesion && !DEMO) return <Ingreso />
  return <Hogar />
}

function Centro({ children }: { children: ReactNode }) {
  return <main className="centro">{children}</main>
}
function Cargando() {
  return <Centro><div className="spinner" aria-label="Cargando" /></Centro>
}

function Marca() {
  return (
    <div className="marca">
      <img src="logo.webp" alt="Paredes & Rivadeneira · Mi casita" width={640} height={382} />
    </div>
  )
}

function Ingreso() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password: clave })
    setEnviando(false)
    setError(error ? 'Correo o contraseña incorrectos.' : null)
  }
  return (
    <Centro>
      <Marca />
      <form onSubmit={entrar} className="formulario">
        <Campo etiqueta="Correo"><input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></Campo>
        <Campo etiqueta="Contraseña"><input type="password" value={clave} onChange={e => setClave(e.target.value)} required autoComplete="current-password" /></Campo>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
      </form>
    </Centro>
  )
}

type Pestana = 'mias' | 'lista' | 'puntajes' | 'premios' | 'peliculas' | 'pololeo' | 'mensajes' | VistaControl
const PESTANAS: Pestana[] = ['mias', 'lista', 'puntajes', 'premios', 'peliculas', 'pololeo', 'mensajes', 'tv', 'pc', 'voz']
/** Dos pestañas principales: Hogar (todo lo de antes) y Control (dispositivos). Cada una tiene sus subpestañas abajo. */
type Seccion = 'hogar' | 'control'
const DE_CONTROL: Pestana[] = ['tv', 'pc', 'voz']
const seccionDe = (p: Pestana): Seccion => DE_CONTROL.includes(p) ? 'control' : 'hogar'
/** La subpestaña va en la dirección (#mensajes, #tv): así una notificación abre el chat y el service worker sabe si está a la vista. */
const pestanaInicial = (): Pestana => PESTANAS.find(p => '#' + p === location.hash) ?? 'mias'
/** Última subpestaña usada en cada sección, para volver a ella al cambiar de sección. */
const ultimaDe = (s: Seccion): Pestana => {
  const p = localStorage.getItem('ultima-' + s) as Pestana | null
  return p && PESTANAS.includes(p) && seccionDe(p) === s ? p : s === 'hogar' ? 'mias' : 'tv'
}
type Hoja = { tipo: 'editar'; tarea: Tarea | null } | { tipo: 'excel' } | { tipo: 'perfil' } | { tipo: 'recompensa'; r: Recompensa | null } | { tipo: 'ajuste'; clase: Ajuste['tipo'] } | { tipo: 'invitar' } | { tipo: 'invitarEnlace' } | null

function Hogar() {
  const { datos, error, cargando, recargar } = useDatos(true)
  const [perfilId, setPerfilId] = useState<number | null>(() => Number(localStorage.getItem('perfil')) || null)
  const [pestana, setPestanaEstado] = useState<Pestana>(pestanaInicial)
  const [hoja, setHoja] = useState<Hoja>(null)
  const [vistaTienda, setVistaTienda] = useState<VistaTienda>('todo')
  const ahora = useAhora()
  const [tema, setTema] = useTema()
  const chat = useMensajes()
  const pelis = usePeliculas()
  const [escribiendo, setEscribiendo] = useState(false)
  /** Mensaje que se está respondiendo (cita sobre el cuadro de texto). */
  const [respondiendo, setRespondiendo] = useState<Mensaje | null>(null)
  const pie = useRef<HTMLDivElement>(null)

  const setPestana = (p: Pestana) => {
    setPestanaEstado(p)
    localStorage.setItem('ultima-' + seccionDe(p), p)
    history.replaceState(history.state, '', location.pathname + location.search + (p === 'mias' ? '' : '#' + p))
    if (p !== 'mensajes') setEscribiendo(false)
  }
  // Tocar una notificación de mensaje con la app ya abierta.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const alRecibir = (e: MessageEvent) => { if (PESTANAS.includes(e.data?.abrir)) setPestana(e.data.abrir) }
    navigator.serviceWorker.addEventListener('message', alRecibir)
    return () => navigator.serviceWorker.removeEventListener('message', alRecibir)
  }, [])
  // Alto real de la barra inferior (cambia con el cuadro de texto del chat).
  useLayoutEffect(() => {
    const el = pie.current
    if (!el) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--pie', el.offsetHeight + 'px'))
    ro.observe(el)
    return () => ro.disconnect()
  })
  const noLeidos = chat.mensajes.filter(m => m.para_id === perfilId && !m.leido_en).length
  // Número sobre el ícono de la app, como WhatsApp.
  useEffect(() => {
    const n = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (noLeidos > 0) void n.setAppBadge?.(noLeidos).catch(() => {})
    else void n.clearAppBadge?.().catch(() => {})
  }, [noLeidos])

  const elegir = (id: number | null) => {
    setPerfilId(id)
    if (id) void reasignarAvisos(id)
    if (id) localStorage.setItem('perfil', String(id)); else localStorage.removeItem('perfil')
  }

  if (cargando) return <Cargando />
  if (error) return <Centro><p className="error">{error}</p><button className="boton lleno" onClick={() => void recargar()}>Reintentar</button></Centro>
  if (datos.perfiles.length < 2) return <CrearPerfiles />
  const perfil = datos.perfiles.find(p => p.id === perfilId)
  if (!perfil) return <ElegirPerfil perfiles={datos.perfiles} elegir={elegir} />

  const avisos = datos.solicitudes.filter(x => x.estado === 'pendiente' && x.destinatario_id === perfil.id).length
    + datos.ajustes.filter(a => a.estado === 'pendiente' && a.perfil_id !== perfil.id).length
  const otro = datos.perfiles.find(p => p.id !== perfil.id)!
  // Un diseño de la tienda viaja copiado dentro de la invitación, así se ve igual aunque después se edite.
  const enviarInvitacion = (i: Invitacion) => {
    const a = datos.articulos.find(x => x.id === i.formato && x.estilo)
    const inv = a ? { ...i, plantilla: plantillaDe(a) } : i
    return chat.enviar(perfil.id, otro.id, textoInvitacion(inv), undefined, inv)
  }
  const titulos: Record<Pestana, string> = { mias: 'Mis tareas', lista: 'Todas las tareas', puntajes: 'Puntajes', premios: 'Tienda', peliculas: 'Películas', pololeo: 'Pololeo', mensajes: otro.nombre, tv: 'Televisor', pc: 'Computador', voz: 'Por voz' }
  // Pololeo es solo del perfil de Gonzalo.
  const conPololeo = esDueno(perfil.nombre)
  const pestanaVisible: Pestana = pestana === 'pololeo' && !conPololeo ? 'mias' : pestana
  const seccion = seccionDe(pestanaVisible)
  const navegacion = (seccion === 'control'
    ? [['tv', 'tv', 'TV'], ['pc', 'pc', 'PC'], ['voz', 'microfono', 'Voz']] as const
    : ([['mias', 'tareas', 'Mis tareas'], ['lista', 'lista', 'Tareas'], ['puntajes', 'trofeo', 'Puntajes'], ['premios', 'regalo', 'Tienda'], ['peliculas', 'pelicula', 'Películas'], ['pololeo', 'corazon', 'Pololeo'], ['mensajes', 'chat', 'Mensajes']] as const)
      .filter(([id]) => id !== 'pololeo' || conPololeo))
  const pendientesHogar = avisos + noLeidos

  return (
    <ProveedorTienda value={{ perfilId: perfil.id, articulos: datos.articulos, compras: datos.compras, disponible: datos.tienda }}>
    <div className="app">
      <header className="barra">
        {pestanaVisible === 'mensajes'
          ? <span className="avatar-barra"><Avatar perfil={otro} /></span>
          : <img className="logo-barra" src="logo.webp" alt="" width={60} height={36} />}
        <h1>{titulos[pestanaVisible]}</h1>
        <div className="secciones" role="tablist" aria-label="Sección">
          <button role="tab" aria-label="Hogar" title="Hogar" aria-selected={seccion === 'hogar'} className={seccion === 'hogar' ? 'sel' : ''} onClick={() => seccion !== 'hogar' && setPestana(ultimaDe('hogar'))}>
            <Icono n="casa" />{seccion !== 'hogar' && pendientesHogar > 0 && <span className="insignia">{pendientesHogar}</span>}
          </button>
          <button role="tab" aria-label="Control" title="Control" aria-selected={seccion === 'control'} className={seccion === 'control' ? 'sel' : ''} onClick={() => seccion !== 'control' && setPestana(ultimaDe('control'))}>
            <Icono n="tv" />
          </button>
        </div>
        {pestanaVisible === 'lista' && (
          <button className="icono-boton" aria-label="Cargar Excel" onClick={() => setHoja({ tipo: 'excel' })}><Icono n="subir" /></button>
        )}
        <button className="icono-boton" aria-label="Perfil" onClick={() => setHoja({ tipo: 'perfil' })}><Avatar perfil={perfil} /></button>
      </header>

      <main className={`contenido${pestanaVisible === 'mensajes' ? ' chat' : ''}`}>
        {pestanaVisible === 'mias' && <MisTareas datos={datos} perfil={perfil} ahora={ahora} irALista={() => setPestana('lista')} />}
        {pestanaVisible === 'lista' && <Lista datos={datos} perfil={perfil} ahora={ahora} editar={t => setHoja({ tipo: 'editar', tarea: t })} />}
        {pestanaVisible === 'puntajes' && <Puntajes datos={datos} perfil={perfil} ahora={ahora} ajustar={clase => setHoja({ tipo: 'ajuste', clase })} />}
        {pestanaVisible === 'premios' && <Premios datos={datos} perfil={perfil} ahora={ahora} vista={vistaTienda} setVista={setVistaTienda} editar={r => setHoja({ tipo: 'recompensa', r })} />}
        {pestanaVisible === 'peliculas' && <Peliculas pelis={pelis} perfil={perfil} perfiles={datos.perfiles} />}
        {pestanaVisible === 'pololeo' && <PestanaPololeo perfilId={perfil.id} ahora={ahora} />}
        {pestanaVisible === 'mensajes' && <Chat chat={chat} perfil={perfil} otro={otro} citar={setRespondiendo} />}
        {seccion === 'control' && <Control vista={pestanaVisible as VistaControl} perfil={perfil} />}
      </main>

      {pestanaVisible === 'lista' && (
        <button className="fab" onClick={() => setHoja({ tipo: 'editar', tarea: null })}><Icono n="mas" /> Nueva</button>
      )}

      <div className={`pie${escribiendo ? ' escribiendo' : ''}`} ref={pie}>
        {pestanaVisible === 'mensajes' && chat.disponible && (
          <Redactar
            enviar={async (t, f) => {
              const e = await chat.enviar(perfil.id, otro.id, t, f, undefined, respondiendo?.id)
              if (!e) setRespondiendo(null)
              return e
            }}
            cita={respondiendo && { id: respondiendo.id, autor: respondiendo.de_id === perfil.id ? 'Tú' : otro.nombre, mio: respondiendo.de_id === perfil.id, resumen: resumenMensaje(respondiendo) }}
            quitarCita={() => setRespondiendo(null)}
            enfocado={setEscribiendo} invitar={() => setHoja({ tipo: conPololeo ? 'invitar' : 'invitarEnlace' })} />
        )}
        <nav className={`navegacion${navegacion.length > 6 ? ' apretada' : ''}`}>
          {navegacion.map(([id, ic, txt]) => {
            const n = id === 'mias' ? avisos : id === 'mensajes' ? noLeidos : 0
            return (
              <button key={id} className={pestanaVisible === id ? 'activa' : ''} onClick={() => setPestana(id)}>
                <span className="pildora"><Icono n={ic} />{n > 0 && <span className="insignia">{n}</span>}</span>
                <span>{txt}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {hoja?.tipo === 'editar' && <EditarTarea tarea={hoja.tarea} datos={datos} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'excel' && <ImportarExcel datos={datos} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'recompensa' && <EditarRecompensa r={hoja.r} perfil={perfil} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'ajuste' && <NuevoAjuste clase={hoja.clase} perfil={perfil} otro={datos.perfiles.find(p => p.id !== perfil.id)!} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'invitar' && <HojaInvitar perfilId={perfil.id} nombre={otro.nombre} cerrar={() => setHoja(null)} enviarInvitacion={enviarInvitacion} />}
      {hoja?.tipo === 'invitarEnlace' && <HojaInvitarEnlace otro={otro} cerrar={() => setHoja(null)} enviarInvitacion={enviarInvitacion}
        guardarCorreo={async c => { const { error } = await supabase.from('perfiles').update({ correo: c }).eq('id', otro.id); avisarCambio(); return error?.message ?? null }} />}
      {hoja?.tipo === 'perfil' && (
        <HojaInferior titulo="Perfil" cerrar={() => setHoja(null)}>
          <div className="lista-opciones">
            {datos.perfiles.map(p => (
              <button key={p.id} className={`opcion${p.id === perfil.id ? ' marcada' : ''}`} onClick={() => { elegir(p.id); setHoja(null) }}>
                <Avatar perfil={p} /> <span>{p.nombre}</span> {p.id === perfil.id && <Icono n="check" />}
              </button>
            ))}
            <Avisos perfil={perfil} />
            <button className="opcion" onClick={() => setTema(tema === 'oscuro' ? 'claro' : 'oscuro')}>
              <Icono n={tema === 'oscuro' ? 'sol' : 'luna'} /> <span>{tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro'}</span>
            </button>
            <button className="opcion" onClick={() => void supabase.auth.signOut()}><Icono n="salir" /> <span>Cerrar sesión</span></button>
            <p className="version">Versión {__VERSION__}</p>
          </div>
        </HojaInferior>
      )}
    </div>
    </ProveedorTienda>
  )
}

/** Carga los datos de Pololeo solo mientras la pestaña está abierta. */
function PestanaPololeo({ perfilId, ahora }: { perfilId: number; ahora: Date }) {
  const polo = usePololeo(perfilId)
  return <Pololeo polo={polo} ahora={ahora} />
}

function CrearPerfiles() {
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [error, setError] = useState<string | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.from('perfiles').upsert([{ id: 1, nombre: a.trim() }, { id: 2, nombre: b.trim() }])
    setError(error?.message ?? null)
    avisarCambio()
  }
  return (
    <Centro>
      <Marca />
      <p className="secundario">¿Quiénes comparten las tareas?</p>
      <form onSubmit={guardar} className="formulario">
        <Campo etiqueta="Perfil 1"><input value={a} onChange={e => setA(e.target.value)} required /></Campo>
        <Campo etiqueta="Perfil 2"><input value={b} onChange={e => setB(e.target.value)} required /></Campo>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
      </form>
    </Centro>
  )
}

function ElegirPerfil({ perfiles, elegir }: { perfiles: Perfil[]; elegir: (id: number) => void }) {
  return (
    <Centro>
      <Marca />
      <p className="secundario">¿Quién usa este teléfono?</p>
      <div className="elegir-perfil">
        {perfiles.map(p => (
          <button key={p.id} onClick={() => elegir(p.id)}><Avatar perfil={p} grande /><span>{p.nombre}</span></button>
        ))}
      </div>
    </Centro>
  )
}

/* ---------- Mensajes ---------- */

const fmtClaveDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })

function etiquetaDia(clave: string, ahora: Date) {
  if (clave === fmtClaveDia.format(ahora)) return 'Hoy'
  if (clave === fmtClaveDia.format(new Date(ahora.getTime() - 86400000))) return 'Ayer'
  return fmtCorta.format(new Date(clave + 'T12:00:00'))
}

function Chat({ chat, perfil, otro, citar }: { chat: ReturnType<typeof useMensajes>; perfil: Perfil; otro: Perfil; citar: (m: Mensaje) => void }) {
  const { mensajes, disponible, error, marcarLeidos } = chat
  const cerca = useRef(true)
  const primera = useRef(true)
  const pendientes = mensajes.some(m => m.para_id === perfil.id && !m.leido_en)
  const enlace = useEnlacesFotos(mensajes.flatMap(m => m.foto && !fotoVencida(m) ? [m.foto] : []))
  const [viendo, setViendo] = useState<string | null>(null)
  const [invitacionAbierta, setInvitacionAbierta] = useState<number | null>(null)
  /** Mensaje con el menú abierto (mantener presionado o clic derecho). */
  const [menu, setMenu] = useState<Mensaje | null>(null)
  // Al cargar una foto la conversación crece: si estaba al final, sigue al final.
  const alCargarFoto = () => { if (cerca.current) window.scrollTo({ top: document.documentElement.scrollHeight }) }

  // Con el chat a la vista, lo recibido queda leído (✓✓ en el otro teléfono).
  useEffect(() => {
    const leer = () => { if (pendientes && document.visibilityState === 'visible') void marcarLeidos(perfil.id) }
    leer()
    document.addEventListener('visibilitychange', leer)
    return () => document.removeEventListener('visibilitychange', leer)
  }, [pendientes, perfil.id, marcarLeidos])

  // Recuerda si el usuario está al final de la conversación.
  useEffect(() => {
    const alMover = () => { cerca.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160 }
    window.addEventListener('scroll', alMover, { passive: true })
    return () => window.removeEventListener('scroll', alMover)
  }, [])

  // Al abrir, al final. Con un mensaje nuevo, baja si estaba al final o si lo envió este perfil.
  const ultimo = mensajes.at(-1)
  useLayoutEffect(() => {
    if (!ultimo) return
    if (primera.current || cerca.current || ultimo.de_id === perfil.id) {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: primera.current ? 'instant' : 'smooth' })
      primera.current = false
    }
  }, [ultimo?.id, perfil.id])

  if (!disponible) return <div className="vacio"><Icono n="chat" /><p>Los mensajes estarán disponibles cuando se actualice la base de datos.</p></div>
  const avisos = <EstadoAvisos perfil={perfil} otro={otro} />
  if (mensajes.length === 0) return (
    <>{avisos}<div className="vacio"><Icono n="chat" /><p>Aún no hay mensajes con {otro.nombre}.<br />Escribe el primero abajo.</p>{error && <p className="error">{error}</p>}</div></>
  )

  const ahora = new Date()
  const porId = new Map(mensajes.map(m => [m.id, m]))
  /** Lleva al mensaje original y lo destaca un momento. */
  const saltar = (id: number) => {
    const el = document.getElementById('msg-' + id)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.classList.remove('destacada'); void el.offsetWidth; el.classList.add('destacada')
    setTimeout(() => el.classList.remove('destacada'), 1600)
  }
  /** Cita sobre la respuesta; si el original ya no está cargado o se borró, no lleva a ninguna parte. */
  const cita = (m: Mensaje) => {
    if (!m.responde_a) return null
    const o = porId.get(m.responde_a)
    if (!o) return <span className="cita perdida">Mensaje no disponible</span>
    const miniatura = o.foto && !fotoVencida(o) ? enlace(o.foto) : undefined
    return (
      <button className={`cita ${o.de_id === perfil.id ? 'de-mi' : 'de-otro'}`} onClick={() => saltar(o.id)}>
        <span className="cita-cuerpo">
          <span className="cita-autor">{o.de_id === perfil.id ? 'Tú' : otro.nombre}</span>
          <span className="cita-texto">{resumenMensaje(o)}</span>
        </span>
        {miniatura && <img src={miniatura} alt="" />}
      </button>
    )
  }
  const filas: ReactNode[] = []
  let dia = ''
  mensajes.forEach((m: Mensaje, i) => {
    const fecha = new Date(m.creado_en)
    const clave = fmtClaveDia.format(fecha)
    if (clave !== dia) { dia = clave; filas.push(<li key={'d' + clave} className="dia-chat"><span>{etiquetaDia(clave, ahora)}</span></li>) }
    const mio = m.de_id === perfil.id
    const sigue = mensajes[i - 1]?.de_id === m.de_id && fmtClaveDia.format(new Date(mensajes[i - 1].creado_en)) === clave
    const vencida = fotoVencida(m)
    if (m.invitacion) {
      filas.push(
        <Burbuja key={m.id} m={m} className={`burbuja ${mio ? 'mia' : 'suya'}${sigue ? ' sigue' : ''} con-invitacion`} citar={citar} abrirMenu={setMenu}>
          {cita(m)}
          <TarjetaInvitacion inv={m.invitacion} mio={mio} ahora={ahora} abrir={() => setInvitacionAbierta(m.id)} />
          <span className="burbuja-hora">
            {fmtHora.format(fecha)}
            {mio && <span className={`visto${m.leido_en ? ' leido' : ''}`} aria-label={m.leido_en ? 'Leído' : 'Enviado'}><Icono n={m.leido_en ? 'leido' : 'check'} /></span>}
          </span>
        </Burbuja>,
      )
      return
    }
    filas.push(
      <Burbuja key={m.id} m={m} className={`burbuja ${mio ? 'mia' : 'suya'}${sigue ? ' sigue' : ''}${m.foto && !vencida ? ' con-foto' : ''}`} citar={citar} abrirMenu={setMenu}>
        {cita(m)}
        {vencida && <span className="foto-vencida"><Icono n="camara" /> Foto expirada</span>}
        {m.foto && !vencida && (() => {
          const url = enlace(m.foto)
          return url
            ? <button className="foto-chat" onClick={() => setViendo(url)}><img src={url} alt="Foto" onLoad={alCargarFoto} /></button>
            : <span className="foto-chat cargando" aria-label="Cargando foto" />
        })()}
        {m.texto && <span className="burbuja-texto">{m.texto}</span>}
        <span className="burbuja-hora">
          {fmtHora.format(fecha)}
          {mio && <span className={`visto${m.leido_en ? ' leido' : ''}`} aria-label={m.leido_en ? 'Leído' : 'Enviado'}><Icono n={m.leido_en ? 'leido' : 'check'} /></span>}
        </span>
      </Burbuja>,
    )
  })
  const abierta = mensajes.find(m => m.id === invitacionAbierta && m.invitacion)
  /** Guarda la respuesta en la tarjeta, ajusta el plan y el evento de Google si corresponde, y lo avisa con un mensaje. */
  const responder = async (m: Mensaje, r: Respuesta): Promise<string | null> => {
    const inv = m.invitacion!
    const { invitacion, texto } = responderInvitacion(inv, r)
    if (inv.plan_id && m.de_id === perfil.id) {
      const e = r.tipo === 'aceptar_cambio' ? await moverPlanInvitacion(inv.plan_id, invitacion.inicio)
        : r.tipo === 'cancelar' ? await cancelarPlanInvitacion(inv.plan_id) : null
      if (e) return e
    }
    return await chat.actualizarInvitacion(m.id, invitacion) ?? await chat.enviar(perfil.id, otro.id, texto)
  }
  return (
    <>
      {avisos}
      <ul className="conversacion">{filas}</ul>
      {abierta && (
        <VistaInvitacion inv={abierta.invitacion!} mio={abierta.de_id === perfil.id} de={abierta.de_id === perfil.id ? perfil.nombre : otro.nombre}
          otro={otro.nombre} ahora={ahora} cerrar={() => setInvitacionAbierta(null)} responder={r => responder(abierta, r)} />
      )}
      {error && <p className="error">{error}</p>}
      {menu && (
        <HojaInferior titulo="Mensaje" cerrar={() => setMenu(null)}>
          <div className="menu-mensaje">
            <p className="menu-mensaje-texto">{resumenMensaje(menu)}</p>
            <button className="boton tonal" onClick={() => { citar(menu); setMenu(null) }}><Icono n="responder" /> Responder</button>
            {menu.texto.trim() && (
              <button className="boton contorno" onClick={() => { void navigator.clipboard?.writeText(menu.texto).catch(() => {}); setMenu(null) }}><Icono n="copiar" /> Copiar</button>
            )}
          </div>
        </HojaInferior>
      )}
      {viendo && (
        <div className="visor" onClick={() => setViendo(null)}>
          <button className="icono-boton visor-cerrar" aria-label="Cerrar"><Icono n="cerrar" /></button>
          <img src={viendo} alt="Foto" />
        </div>
      )}
    </>
  )
}

/** Distancia (px) que hay que deslizar una burbuja hacia la derecha para responderla. */
const DESLIZAR = 60

/**
 * Burbuja del chat. Deslizarla a la derecha la responde; mantenerla presionada (o clic derecho)
 * abre el menú con Responder y Copiar, como en WhatsApp.
 */
function Burbuja({ m, className, citar, abrirMenu, children }: { m: Mensaje; className: string; citar: (m: Mensaje) => void; abrirMenu: (m: Mensaje) => void; children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null)
  const gesto = useRef<{ id: number; x: number; y: number; dx: number; eje: 'x' | 'y' | null; reloj: number } | null>(null)
  /** Tras deslizar o mantener presionado, el clic que sigue no abre la foto ni la invitación. */
  const anularClic = useRef(false)
  const mover = (dx: number, animar: boolean) => {
    const el = ref.current
    if (!el) return
    el.style.transition = animar ? 'transform .2s ease' : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
    el.style.setProperty('--deslizado', String(Math.min(1, dx / DESLIZAR)))
  }
  const terminar = () => {
    const g = gesto.current
    if (!g) return
    clearTimeout(g.reloj)
    if (g.eje === 'x') {
      anularClic.current = true
      if (g.dx >= DESLIZAR) citar(m)
      mover(0, true)
    }
    gesto.current = null
  }
  return (
    <li ref={ref} id={'msg-' + m.id} className={className}
      onPointerDown={e => {
        if (e.button !== 0) return
        anularClic.current = false
        const reloj = window.setTimeout(() => {
          anularClic.current = true
          navigator.vibrate?.(15)
          abrirMenu(m)
          gesto.current = null
          // Al soltar, el clic cae sobre el velo del menú recién abierto: se descarta para que no lo cierre.
          const tragar = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }
          window.addEventListener('click', tragar, { capture: true, once: true })
          window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', tragar, { capture: true }), 400), { once: true })
        }, 450)
        gesto.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, eje: null, reloj }
      }}
      onPointerMove={e => {
        const g = gesto.current
        if (!g || g.id !== e.pointerId) return
        const dx = e.clientX - g.x, dy = e.clientY - g.y
        if (!g.eje && Math.hypot(dx, dy) > 8) {
          clearTimeout(g.reloj)
          g.eje = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.5 ? 'x' : 'y'
          if (g.eje === 'x') e.currentTarget.setPointerCapture(e.pointerId)
        }
        if (g.eje !== 'x') return
        const nuevo = Math.max(0, Math.min(dx, DESLIZAR * 1.4))
        if (g.dx < DESLIZAR && nuevo >= DESLIZAR) navigator.vibrate?.(10)
        g.dx = nuevo
        mover(nuevo, false)
      }}
      onPointerUp={terminar}
      onPointerCancel={terminar}
      onContextMenu={e => {
        e.preventDefault()
        if (gesto.current) clearTimeout(gesto.current.reloj)
        gesto.current = null
        anularClic.current = true
        abrirMenu(m)
      }}
      onClickCapture={e => { if (anularClic.current) { e.stopPropagation(); e.preventDefault(); anularClic.current = false } }}>
      <span className="deslizar-icono" aria-hidden="true"><Icono n="responder" /></span>
      {children}
    </li>
  )
}

/** Avisa si este teléfono o el del otro perfil no van a recibir la notificación de los mensajes. */
function EstadoAvisos({ perfil, otro }: { perfil: Perfil; otro: Perfil }) {
  const [propio, setPropio] = useState<boolean | null>(null)
  const [ajeno, setAjeno] = useState<boolean | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const revisar = async () => {
    const sub = pushDisponible() && Notification.permission === 'granted' ? await suscripcionActual() : null
    if (!sub) setPropio(false)
    else {
      const r = await supabase.from('suscripciones').select('perfil_id').eq('endpoint', sub.endpoint).maybeSingle()
      setPropio(r.data?.perfil_id === perfil.id)
    }
    const o = await supabase.from('suscripciones').select('endpoint', { count: 'exact', head: true }).eq('perfil_id', otro.id)
    setAjeno(!o.error && (o.count ?? 0) > 0)
  }
  useEffect(() => { if (!DEMO) void revisar() }, [perfil.id, otro.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const activar = async () => {
    setOcupado(true)
    const e = await activarAvisos(perfil.id)
    setOcupado(false); setMsg(e)
    if (!e) void revisar()
  }
  if (propio !== false && ajeno !== false) return null
  return (
    <div className="aviso-chat">
      {propio === false && (
        <>
          <p><Icono n="campana" /> Este teléfono no recibe notificaciones de mensajes.</p>
          <button className="boton tonal chico" disabled={ocupado} onClick={() => void activar()}>Activar notificaciones</button>
          {msg && <p className="error">{msg}</p>}
        </>
      )}
      {ajeno === false && <p><Icono n="campana" /> {otro.nombre} no tiene las notificaciones activadas en su teléfono: no le llegará aviso de tus mensajes. Debe abrir la app → Perfil → Activar notificaciones.</p>}
    </div>
  )
}

type CitaRedactar = { id: number; autor: string; mio: boolean; resumen: string }

function Redactar({ enviar, enfocado, invitar, cita, quitarCita }: {
  enviar: (texto: string, foto?: Blob) => Promise<string | null>; enfocado: (si: boolean) => void; invitar?: () => void
  cita?: CitaRedactar | null; quitarCita?: () => void
}) {
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const campo = useRef<HTMLTextAreaElement>(null)
  const selector = useRef<HTMLInputElement>(null)

  // Al elegir un mensaje para responder, el cursor queda listo para escribir.
  useEffect(() => { if (cita) campo.current?.focus() }, [cita?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Crece con el texto hasta ~5 líneas.
  useLayoutEffect(() => {
    const el = campo.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 132) + 'px'
  }, [texto])

  const quitarFoto = () => { if (foto) URL.revokeObjectURL(foto.url); setFoto(null) }
  const elegir = async (archivo: File | undefined) => {
    if (!archivo) return
    setError(null)
    try {
      const blob = await comprimirFoto(archivo)
      quitarFoto()
      setFoto({ blob, url: URL.createObjectURL(blob) })
      campo.current?.focus()
    } catch { setError('No se pudo abrir esa imagen.') }
  }
  const mandar = async () => {
    if ((!texto.trim() && !foto) || enviando) return
    setEnviando(true)
    const e = await enviar(texto, foto?.blob)
    setEnviando(false)
    setError(e)
    if (!e) { setTexto(''); setFoto(null) }
    campo.current?.focus()
  }
  return (
    <div className="redactar">
      {error && <p className="error">{error}</p>}
      {cita && (
        <div className="cita-previa">
          <span className={`cita ${cita.mio ? 'de-mi' : 'de-otro'}`}>
            <span className="cita-cuerpo">
              <span className="cita-autor">{cita.autor}</span>
              <span className="cita-texto">{cita.resumen}</span>
            </span>
          </span>
          <button className="icono-boton chico" aria-label="No responder" disabled={enviando}
            onPointerDown={e => e.preventDefault()} onClick={quitarCita}><Icono n="cerrar" /></button>
        </div>
      )}
      {foto && (
        <div className="foto-previa">
          <img src={foto.url} alt="Foto por enviar" />
          <button className="icono-boton chico" aria-label="Quitar foto" disabled={enviando} onClick={quitarFoto}><Icono n="cerrar" /></button>
          {enviando && <span className="foto-subiendo">Enviando…</span>}
          <span className="foto-aviso">Se borrará 1 hora después de enviarla</span>
        </div>
      )}
      <div className="redactar-fila">
        <input ref={selector} type="file" accept="image/*" hidden onChange={e => { void elegir(e.target.files?.[0]); e.target.value = '' }} />
        <button className="adjuntar" aria-label="Adjuntar foto" disabled={enviando}
          onPointerDown={e => e.preventDefault()} onClick={() => selector.current?.click()}><Icono n="camara" /></button>
        {invitar && <button className="adjuntar" aria-label="Invitar a un evento" disabled={enviando} onClick={invitar}><Icono n="calendario" /></button>}
        <textarea ref={campo} rows={1} value={texto} placeholder={foto ? 'Agrega un comentario' : 'Mensaje'} aria-label="Mensaje" maxLength={4000}
          onChange={e => setTexto(e.target.value)} onFocus={() => enfocado(true)} onBlur={() => enfocado(false)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); void mandar() } }} />
        {/* pointerdown sin foco: el teclado no se cierra al enviar */}
        <button className="enviar" aria-label="Enviar" disabled={(!texto.trim() && !foto) || enviando}
          onPointerDown={e => e.preventDefault()} onClick={() => void mandar()}><Icono n="enviar" /></button>
      </div>
    </div>
  )
}

/* ---------- Mis tareas ---------- */

function MisTareas({ datos, perfil, ahora, irALista }: { datos: Datos; perfil: Perfil; ahora: Date; irALista: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const semana = semanaDe(ahora)
  const movsMios = movsDe(datos, ahora)
  const tot = totalesSemana(movsMios, semana)
  const otro = datos.perfiles.find(p => p.id !== perfil.id)!
  const disponibles = (pid: number) => saldo(movsMios, datos.canjes, pid, datos.compras)
  const tareasDe = (pid: number) => datos.selecciones
    .filter(s => s.perfil_id === pid && s.hasta === null)
    .map(s => datos.tareas.find(t => t.id === s.tarea_id))
    .filter((t): t is Tarea => Boolean(t) && !t!.compartida)
  const mias = tareasDe(perfil.id)
  const compartidas = datos.tareas.filter(t => t.activa && t.compartida).sort((a, b) => a.nombre.localeCompare(b.nombre))
  const deOtro = tareasDe(otro.id)
  const nombre = (pid: number) => datos.perfiles.find(p => p.id === pid)?.nombre ?? '?'
  const tarea = (id: number) => datos.tareas.find(t => t.id === id)
  /** Última solicitud para la ocurrencia actual de la tarea. */
  const solicitudActual = (t: Tarea) => {
    const clave = periodoDe(t.periodicidad, ahora).clave
    return datos.solicitudes.filter(x => x.tarea_id === t.id && x.periodo === clave).at(-1)
  }
  const paraMi = datos.solicitudes.filter(x => x.estado === 'pendiente' && x.destinatario_id === perfil.id)
  const sumasParaMi = datos.ajustes.filter(a => a.estado === 'pendiente' && a.perfil_id !== perfil.id)
  const resolverSuma = (id: number, estado: 'aprobada' | 'rechazada') => ejecutar(
    supabase.from('ajustes').update({ estado, resuelto_por: perfil.id, resuelto_en: new Date().toISOString() }).eq('id', id).eq('estado', 'pendiente'))

  const ejecutar = async (op: PromiseLike<{ error: { code?: string; message: string } | null }>, duplicado = 'Esa tarea ya fue completada en este período.') => {
    const { error } = await op
    setError(error ? (error.code === '23505' ? duplicado : error.message) : null)
    avisarCambio()
  }
  const alternar = (t: Tarea, hecha: boolean) => {
    const periodo = porVez(t) ? claveAPedido() : periodoDe(t.periodicidad, new Date()).clave
    return ejecutar(hecha
      ? supabase.from('completadas').delete().match({ tarea_id: t.id, perfil_id: perfil.id, periodo })
      : supabase.from('completadas').insert({ tarea_id: t.id, perfil_id: perfil.id, puntos: t.puntos, periodo }))
  }
  const deshacerUltima = (t: Tarea) => {
    const ultima = vecesSemana(datos, t.id, perfil.id, new Date()).sort((a, b) => b.completada_en.localeCompare(a.completada_en))[0]
    return ultima && ejecutar(supabase.from('completadas').delete().eq('id', ultima.id))
  }
  const solicitar = (t: Tarea) => ejecutar(
    supabase.from('solicitudes').insert({ tarea_id: t.id, periodo: periodoDe(t.periodicidad, new Date()).clave, solicitante_id: perfil.id, destinatario_id: otro.id }),
    'Ya hay una solicitud pendiente para esa tarea.')
  const cancelar = (id: number) => ejecutar(supabase.from('solicitudes').delete().eq('id', id).eq('estado', 'pendiente'))
  const aprobar = (id: number) => ejecutar(supabase.rpc('aprobar_solicitud', { p_id: id }))
  const rechazar = (id: number) => ejecutar(supabase.from('solicitudes').update({ estado: 'rechazada', resuelta_en: new Date().toISOString() }).eq('id', id))

  const pendientes = mias.filter(t => t.periodicidad !== 'a_pedido' && !completadaEnPeriodoActual(t, datos.completadas, ahora)).length

  return (
    <>
      <section className="hero">
        <div className="hero-fila">
          <div>
            <div className="hero-etiqueta">Puntos semanales</div>
            <div className="hero-numero">{tot.get(perfil.id) ?? 0}</div>
            <div className="hero-total">Disponibles: <strong>{disponibles(perfil.id)}</strong></div>
            <div className="hero-total">Históricos: <strong>{ganadoTotal(movsMios, perfil.id)}</strong></div>
          </div>
          <div className="hero-rival">
            <Avatar perfil={otro} />
            <div><div className="hero-etiqueta">{otro.nombre}</div><strong>{tot.get(otro.id) ?? 0}</strong><div className="hero-etiqueta">Disp. {disponibles(otro.id)}</div><div className="hero-etiqueta">Hist. {ganadoTotal(movsMios, otro.id)}</div></div>
          </div>
        </div>
        <div className="hero-pie"><Icono n="reloj" /> Cierre en {restante(semana.fin.getTime() - ahora.getTime())} · {fmtDiaHora.format(semana.fin)}</div>
      </section>

      <ResumenSemanal datos={datos} ahora={ahora} />

      {sumasParaMi.length > 0 && (
        <section className="grupo">
          <h2>Solicitudes de puntos</h2>
          <div className="tarjetas">
            {sumasParaMi.map(a => (
              <div key={a.id} className="solicitud">
                <div className="solicitud-texto">
                  <Avatar perfil={datos.perfiles.find(p => p.id === a.perfil_id)!} />
                  <span className="tarea-texto">
                    <span className="tarea-nombre">{nombre(a.perfil_id)} quiere sumarse {a.puntos} punto{a.puntos === 1 ? '' : 's'}</span>
                    <span className="motivo">“{a.motivo}”</span>
                    <span className="tarea-meta">{fmtCorta.format(new Date(a.creado_en))} · {fmtHora.format(new Date(a.creado_en))}</span>
                  </span>
                </div>
                <div className="solicitud-acciones">
                  <button className="boton texto" onClick={() => void resolverSuma(a.id, 'rechazada')}>Rechazar</button>
                  <button className="boton lleno chico" onClick={() => void resolverSuma(a.id, 'aprobada')}>Aceptar</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {paraMi.length > 0 && (
        <section className="grupo">
          <h2>Solicitudes de transferencia</h2>
          <div className="tarjetas">
            {paraMi.map(x => {
              const t = tarea(x.tarea_id)
              return (
                <div key={x.id} className="solicitud">
                  <div className="solicitud-texto">
                    <Avatar perfil={datos.perfiles.find(p => p.id === x.solicitante_id)!} />
                    <span className="tarea-texto">
                      <span className="tarea-nombre">{nombre(x.solicitante_id)} hizo “{t?.nombre}”</span>
                      <span className="tarea-meta">Pide que se le transfiera · +{t?.puntos ?? 0} pts para {nombre(x.solicitante_id)} · {fmtCorta.format(new Date(x.creada_en))}</span>
                    </span>
                  </div>
                  <div className="solicitud-acciones">
                    <button className="boton texto" onClick={() => void rechazar(x.id)}>Rechazar</button>
                    <button className="boton lleno chico" onClick={() => void aprobar(x.id)}>Aprobar</button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {compartidas.length > 0 && (
        <section className="grupo">
          <h2>Compartidas <span>suma quien la hace, cada vez</span></h2>
          <div className="tarjetas">
            {compartidas.map(t => {
              const yo = vecesSemana(datos, t.id, perfil.id, ahora).length
              const el = vecesSemana(datos, t.id, otro.id, ahora).length
              return (
                <TarjetaMia key={t.id} t={t} hecha={false} bloqueada={false} alternar={() => void alternar(t, false)}
                  meta={`Esta semana: tú ${yo} · ${otro.nombre} ${el} · toca el check cada vez`}
                  aviso={false} extra={null} porVez
                  deshacer={yo > 0 ? () => void deshacerUltima(t) : undefined} />
              )
            })}
          </div>
        </section>
      )}

      {mias.length === 0 ? (
        <div className="vacio">
          <Icono n="lista" />
          <p>Aún no tienes tareas.</p>
          <button className="boton tonal" onClick={irALista}>Elegir tareas</button>
        </div>
      ) : (
        <>
          <p className="resumen-pend">{pendientes === 0 ? '¡Todo al día!' : `${pendientes} pendiente${pendientes === 1 ? '' : 's'}`}</p>
          {PERIODICIDADES.map(per => {
            const hecha = (t: Tarea) => Boolean(completadaEnPeriodoActual(t, datos.completadas, ahora))
            const ts = mias.filter(t => t.periodicidad === per).sort((a, b) => Number(hecha(a)) - Number(hecha(b)) || a.nombre.localeCompare(b.nombre))
            if (ts.length === 0) return null
            const p = periodoDe(per, ahora)
            return (
              <section key={per} className="grupo">
                <h2>{tituloGrupo[per]} <span>{vence(per, p.fin)}</span></h2>
                <div className="tarjetas">
                  {ts.map(t => {
                    const c = completadaEnPeriodoActual(t, datos.completadas, ahora)
                    const mia = c?.perfil_id === perfil.id
                    const sol = solicitudActual(t)
                    const meta = c
                      ? (mia ? 'Completada · toca para deshacer' : `Hecha por ${nombre(c.perfil_id)} (transferida)`)
                      : sol?.estado === 'pendiente' ? `${nombre(sol.solicitante_id)} pidió transferirla` : 'Toca para completar'
                    return (
                      <TarjetaMia key={t.id} t={t} hecha={Boolean(c)} bloqueada={Boolean(c) && !mia} alternar={() => void alternar(t, Boolean(c))}
                        meta={t.periodicidad === 'a_pedido' ? `${vecesSemana(datos, t.id, perfil.id, ahora).length} veces esta semana · toca el check cada vez que la hagas` : meta}
                        aviso={!c && sol?.estado === 'pendiente'}
                        deshacer={t.periodicidad === 'a_pedido' && vecesSemana(datos, t.id, perfil.id, ahora).length > 0 ? () => void deshacerUltima(t) : undefined}
                        extra={t.periodicidad === 'diario' && <DiasSemana t={t} datos={datos} ahora={ahora} perfilId={mia || !c ? perfil.id : undefined} />} />
                    )
                  })}
                </div>
              </section>
            )
          })}
          <p className="nota">Las diarias suman por cada día marcado (puedes marcar días anteriores de esta semana). Las demás suman si se hacen dentro de su período; si vencen sin hacerse no suman, pero tampoco restan.</p>
        </>
      )}

      {datos.transferencias && deOtro.length > 0 && (
        <section className="grupo">
          <h2>Tareas de {otro.nombre} <span>¿Hiciste alguna?</span></h2>
          <div className="tarjetas">
            {[...deOtro].sort((a, b) => PERIODICIDADES.indexOf(a.periodicidad) - PERIODICIDADES.indexOf(b.periodicidad) || a.nombre.localeCompare(b.nombre)).map(t => {
              const c = completadaEnPeriodoActual(t, datos.completadas, ahora)
              const sol = solicitudActual(t)
              let meta: string
              let accion: ReactNode = null
              if (t.periodicidad === 'a_pedido') meta = `${otro.nombre} la hizo ${vecesSemana(datos, t.id, otro.id, ahora).length} veces esta semana`
              else if (c) meta = c.perfil_id === perfil.id ? 'Transferida a ti' : `Hecha por ${otro.nombre}`
              else if (sol?.estado === 'pendiente') {
                meta = `Esperando que ${otro.nombre} apruebe`
                accion = <button className="boton contorno chico" onClick={() => void cancelar(sol.id)}>Cancelar</button>
              } else {
                meta = `Pendiente · ${tituloGrupo[t.periodicidad].toLowerCase()}${sol?.estado === 'rechazada' ? ' · tu solicitud fue rechazada' : ''}`
                accion = <button className="boton tonal chico" onClick={() => void solicitar(t)}>Lo hice yo</button>
              }
              return (
                <div key={t.id} className={`tarea ajena${c ? ' hecha' : ''}`}>
                  <span className="check"><Icono n="check" /></span>
                  <span className="tarea-texto">
                    <span className="tarea-nombre">{t.nombre}</span>
                    <span className="tarea-meta">{meta}</span>
                  </span>
                  {accion ?? <span className="chip-puntos">+{t.puntos}</span>}
                </div>
              )
            })}
          </div>
        </section>
      )}
      {error && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
    </>
  )
}

/* ---------- Lista de tareas ---------- */

type Filtro = 'todas' | 'libres' | 'mias'

function Lista({ datos, perfil, ahora, editar }: { datos: Datos; perfil: Perfil; ahora: Date; editar: (t: Tarea) => void }) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [error, setError] = useState<string | null>(null)
  const vigente = (tareaId: number) => datos.selecciones.find(s => s.tarea_id === tareaId && s.hasta === null)

  const tomar = async (t: Tarea) => {
    const { error } = await supabase.from('selecciones').insert({ perfil_id: perfil.id, tarea_id: t.id })
    setError(error ? (error.code === '23505' ? 'Otro perfil ya tomó esa tarea.' : error.message) : null)
    avisarCambio()
  }
  const alternar = async (t: Tarea, hecha: boolean) => {
    const periodo = porVez(t) ? claveAPedido() : periodoDe(t.periodicidad, new Date()).clave
    const { error } = hecha
      ? await supabase.from('completadas').delete().match({ tarea_id: t.id, perfil_id: perfil.id, periodo })
      : await supabase.from('completadas').insert({ tarea_id: t.id, perfil_id: perfil.id, puntos: t.puntos, periodo })
    setError(error ? (error.code === '23505' ? 'Esa tarea ya fue completada en este período.' : error.message) : null)
    avisarCambio()
  }
  const soltar = async (selId: number) => {
    const { error } = await supabase.from('selecciones').update({ hasta: new Date().toISOString() }).eq('id', selId)
    setError(error?.message ?? null)
    avisarCambio()
  }

  const activas = datos.tareas.filter(t => t.activa)
  const visibles = activas.filter(t => {
    const s = vigente(t.id)
    if (t.compartida) return filtro !== 'libres' // es de ambos
    return filtro === 'todas' || (filtro === 'libres' ? !s : s?.perfil_id === perfil.id)
  })

  return (
    <>
      <div className="carga">
        {datos.perfiles.map(p => {
          const ts = activas.filter(t => vigente(t.id)?.perfil_id === p.id)
          return (
            <div key={p.id} className="carga-item">
              <Avatar perfil={p} />
              <div><strong>{ts.filter(t => t.periodicidad !== 'a_pedido' && completadaEnPeriodoActual(t, datos.completadas, ahora)).length}/{ts.filter(t => t.periodicidad !== 'a_pedido').length}</strong> al día<div className="tarea-meta">{ts.length} tarea{ts.length === 1 ? '' : 's'}</div></div>
            </div>
          )
        })}
      </div>

      <div className="chips">
        {([['todas', 'Todas'], ['libres', 'Libres'], ['mias', 'Mías']] as const).map(([id, txt]) => (
          <button key={id} className={`chip${filtro === id ? ' sel' : ''}`} onClick={() => setFiltro(id)}>
            {filtro === id && <Icono n="check" />}{txt}
          </button>
        ))}
      </div>

      {activas.length === 0 && (
        <div className="vacio"><Icono n="subir" /><p>No hay tareas. Carga tu Excel con el botón de arriba o crea una con “Nueva”.</p></div>
      )}

      {PERIODICIDADES.map(per => {
        const ts = visibles.filter(t => t.periodicidad === per).sort((a, b) => a.nombre.localeCompare(b.nombre))
        if (ts.length === 0) return null
        return (
          <section key={per} className="grupo">
            <h2>{etiquetaPer[per]}</h2>
            <div className="tarjetas">
              {ts.map(t => {
                const s = t.compartida ? undefined : vigente(t.id)
                const dueno = s && datos.perfiles.find(p => p.id === s.perfil_id)
                const c = completadaEnPeriodoActual(t, datos.completadas, ahora)
                const mia = t.compartida || s?.perfil_id === perfil.id
                const estado = t.compartida
                  ? `Compartida · ${datos.perfiles.map(p => `${p.nombre} ${vecesSemana(datos, t.id, p.id, ahora).length}`).join(' · ')} esta semana`
                  : !s ? 'Libre' : t.periodicidad === 'a_pedido' ? `${dueno?.nombre} · ${vecesSemana(datos, t.id, s.perfil_id, ahora).length} veces esta semana` : c ? `${dueno?.nombre} · ✓ hecha ${cuando[t.periodicidad]}` : `${dueno?.nombre} · pendiente ${cuando[t.periodicidad]}`
                return (
                  <div key={t.id} className={`tarea${c ? ' hecha' : ''}${s || t.compartida ? '' : ' libre'}`}>
                    {mia && (
                      <button className="check" aria-label={c ? 'Desmarcar' : 'Marcar como hecha'} disabled={Boolean(c) && c?.perfil_id !== perfil.id} onClick={() => void alternar(t, Boolean(c))}><Icono n="check" /></button>
                    )}
                    <button className="tarea-texto" onClick={() => editar(t)}>
                      <span className="tarea-nombre">{t.nombre}</span>
                      <span className="tarea-meta">{t.puntos} {t.puntos === 1 ? 'pt' : 'pts'} {t.compartida ? porPeriodo.a_pedido : porPeriodo[t.periodicidad]} · {estado}</span>
                    </button>
                    {!s && !t.compartida && <button className="boton tonal chico" onClick={() => void tomar(t)}>Tomar</button>}
                    {s && dueno && s.perfil_id === perfil.id && <button className="boton contorno chico" onClick={() => void soltar(s.id)}>Soltar</button>}
                    {s && dueno && s.perfil_id !== perfil.id && <Avatar perfil={dueno} />}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
      {error && <p className="error flotante">{error}</p>}
    </>
  )
}


function EditarTarea({ tarea, datos, cerrar }: { tarea: Tarea | null; datos: Datos; cerrar: () => void }) {
  const [nombre, setNombre] = useState(tarea?.nombre ?? '')
  const [periodicidad, setPeriodicidad] = useState<Periodicidad>(tarea?.periodicidad ?? 'semanal')
  const [puntos, setPuntos] = useState(String(tarea?.puntos ?? ''))
  const [descripcion, setDescripcion] = useState(tarea?.descripcion ?? '')
  const [compartida, setCompartida] = useState(Boolean(tarea?.compartida))
  const [error, setError] = useState<string | null>(null)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const fila = {
      // Una compartida se marca cada vez que se hace, así que se guarda como "cuando sea necesario".
      nombre: nombre.trim(), periodicidad: compartida ? 'a_pedido' : periodicidad, puntos: Number(puntos), editada_en: new Date().toISOString(),
      ...(datos.descripciones ? { descripcion: descripcion.trim() || null } : {}),
      ...(datos.compartidas ? { compartida } : {}),
    }
    const { error } = tarea
      ? await supabase.from('tareas').update(fila).eq('id', tarea.id)
      : await supabase.from('tareas').insert(fila)
    if (error) return setError(error.code === '23505' ? 'Ya existe una tarea con ese nombre.' : error.message)
    // Al volverla compartida deja de tener dueño.
    const s = tarea && compartida && datos.selecciones.find(x => x.tarea_id === tarea.id && x.hasta === null)
    if (s) await supabase.from('selecciones').update({ hasta: new Date().toISOString() }).eq('id', s.id)
    avisarCambio()
    cerrar()
  }
  const eliminar = async () => {
    if (!tarea) return
    const s = datos.selecciones.find(x => x.tarea_id === tarea.id && x.hasta === null)
    if (s) await supabase.from('selecciones').update({ hasta: new Date().toISOString() }).eq('id', s.id)
    const { error } = await supabase.from('tareas').update({ activa: false }).eq('id', tarea.id)
    if (error) return setError(error.message)
    avisarCambio()
    cerrar()
  }

  return (
    <HojaInferior titulo={tarea ? 'Editar tarea' : 'Nueva tarea'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Tarea"><input value={nombre} onChange={e => setNombre(e.target.value)} required /></Campo>
        {datos.compartidas && (
          <div className="campo">
            <span>¿Quién la hace?</span>
            <div className="chips envolver">
              <button type="button" className={`chip${!compartida ? ' sel' : ''}`} onClick={() => setCompartida(false)}>{!compartida && <Icono n="check" />}Uno la toma</button>
              <button type="button" className={`chip${compartida ? ' sel' : ''}`} onClick={() => setCompartida(true)}>{compartida && <Icono n="check" />}Compartida</button>
            </div>
            {compartida && <p className="secundario">Ambos la ven y la marcan cada vez que la hacen. Cada vez suma a quien la hizo.</p>}
          </div>
        )}
        {!compartida && <div className="campo">
          <span>Periodicidad</span>
          <div className="chips envolver">
            {PERIODICIDADES.filter(p => datos.descripciones || ['diario', 'semanal', 'mensual'].includes(p)).map(p => (
              <button type="button" key={p} className={`chip${periodicidad === p ? ' sel' : ''}`} onClick={() => setPeriodicidad(p)}>{periodicidad === p && <Icono n="check" />}{etiquetaPer[p]}</button>
            ))}
          </div>
        </div>}
        <Campo etiqueta="Puntos"><input type="number" min={1} step={1} inputMode="numeric" value={puntos} onChange={e => setPuntos(e.target.value)} required /></Campo>
        {datos.descripciones && <Campo etiqueta="Descripción (opcional)"><textarea rows={3} value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Qué incluye la tarea" /></Campo>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
        {tarea && <button type="button" className="boton texto peligro ancho" onClick={() => void eliminar()}>Eliminar tarea</button>}
      </form>
    </HojaInferior>
  )
}

function ImportarExcel({ datos, cerrar }: { datos: Datos; cerrar: () => void }) {
  const [res, setRes] = useState<ResultadoExcel | null>(null)
  const [estado, setEstado] = useState<string | null>(null)

  const leer = async (f: File | undefined) => {
    if (!f) return
    try { setRes(await leerExcel(f)); setEstado(null) } catch (e) { setEstado('No se pudo leer el archivo: ' + String(e)) }
  }
  const aplicar = async () => {
    if (!res) return
    const ahora = new Date().toISOString()
    // Sin la migración 004 la base no acepta descripción, quincenal ni "cuando sea necesario".
    const filas = datos.descripciones ? res.filas : res.filas.filter(f => ['diario', 'semanal', 'mensual'].includes(f.periodicidad))
    const { error } = await supabase.from('tareas').upsert(
      filas.map(({ descripcion, ...f }) => ({ ...f, ...(datos.descripciones ? { descripcion } : {}), activa: true, editada_en: ahora })),
      { onConflict: 'nombre' },
    )
    if (error) return setEstado(error.message)
    avisarCambio()
    cerrar()
  }

  return (
    <HojaInferior titulo="Cargar Excel" cerrar={cerrar}>
      <p className="secundario">Columnas <b>Tarea</b>, <b>Periodicidad</b> (diario, semanal, quincenal, mensual o cuando sea necesario), <b>Puntos</b> o <b>Dificultad</b> y, si quieres, <b>Descripción</b>. Las tareas con el mismo nombre se actualizan y las nuevas se agregan. No se borra nada.</p>
      <label className="boton tonal ancho archivo">
        <Icono n="subir" /> Elegir archivo .xlsx
        <input type="file" accept=".xlsx" onChange={e => void leer(e.target.files?.[0])} />
      </label>
      {res && <p><strong>{res.filas.length}</strong> tareas listas para importar.</p>}
      {res && res.errores.length > 0 && <ul className="error">{res.errores.map(e => <li key={e}>{e}</li>)}</ul>}
      {estado && <p className="error">{estado}</p>}
      <button className="boton lleno ancho" disabled={!res || res.filas.length === 0} onClick={() => void aplicar()}>Importar</button>
    </HojaInferior>
  )
}

/* ---------- Puntajes ---------- */

function Puntajes({ datos, perfil, ahora, ajustar }: { datos: Datos; perfil: Perfil; ahora: Date; ajustar: (clase: Ajuste['tipo']) => void }) {
  const movs = useMemo(() => movsDe(datos, ahora), [datos, ahora])
  const actual = semanaDe(ahora)
  const cerradas = semanasCerradas(movs, ahora)
  const [abierta, setAbierta] = useState<string | null>(null)
  const tot = totalesSemana(movs, actual)
  const victorias = new Map<number, number>()
  for (const s of cerradas) {
    const g = ganador(datos.perfiles, totalesSemana(movs, s))
    if (g) victorias.set(g.id, (victorias.get(g.id) ?? 0) + 1)
  }

  return (
    <>
      <section className="marcador-grande">
        <div className="hero-etiqueta">Puntos semanales · cierre en {restante(actual.fin.getTime() - ahora.getTime())}</div>
        <Arena perfiles={datos.perfiles} tot={tot} totales={new Map(datos.perfiles.map(p => [p.id, { disponibles: saldo(movs, datos.canjes, p.id, datos.compras), historicos: ganadoTotal(movs, p.id) }]))} victorias={victorias} sprite={p => spriteLuchador(luchadorDe(p.id, datos.equipados, datos.articulos, datos.compras), datos.articulos)} />
        <Barra perfiles={datos.perfiles} tot={tot} />
      </section>

      <AjustesPuntos datos={datos} perfil={perfil} ajustar={ajustar} />

      <Historial datos={datos} movs={movs} ahora={ahora} />

      <section className="grupo">
        <h2>Semanas cerradas</h2>
        {cerradas.length === 0 && <p className="secundario">Aún no hay semanas cerradas. La primera cierra el {fmtDiaHora.format(actual.fin)}.</p>}
        <div className="tarjetas">
          {cerradas.map(s => (
            <SemanaCerrada key={s.inicio.toISOString()} s={s} movs={movs} datos={datos}
              abierta={abierta === s.inicio.toISOString()}
              alternar={() => setAbierta(abierta === s.inicio.toISOString() ? null : s.inicio.toISOString())} />
          ))}
        </div>
      </section>
    </>
  )
}

/** Duelo en pixel art: perfil 1 a la izquierda, perfil 2 a la derecha, cada uno con su luchador equipado en la Tienda. */
function Arena({ perfiles, tot, totales, victorias, sprite }: { perfiles: Perfil[]; tot: Map<number, number>; totales: Map<number, { disponibles: number; historicos: number }>; victorias: Map<number, number>; sprite: (p: Perfil) => string }) {
  const [a, b] = perfiles
  const va = tot.get(a.id) ?? 0, vb = tot.get(b.id) ?? 0
  const estado = (p: Perfil) => va === vb ? 'empate' : (p.id === a.id) === (va > vb) ? 'gana' : 'pierde'
  return (
    <div className="arena">
      <div className="arena-escena">
        {[a, b].map((p, i) => (
          <div key={p.id} className={`luchador l${i} ${estado(p)}`}>
            {estado(p) === 'gana' && <span className="corona" aria-hidden="true">👑</span>}
            <img src={sprite(p)} alt={p.nombre} className="sprite" />
          </div>
        ))}
        <span className="arena-vs">VS</span>
        <div className="arena-suelo" />
      </div>
      <div className="arena-marcador">
        {[a, b].map(p => (
          <div key={p.id} className={`arena-lado ${estado(p)}`}>
            <div className="versus-nombre">{p.nombre}</div>
            <div className="versus-puntos">{tot.get(p.id) ?? 0}</div>
            <div className="arena-total">Disponibles {totales.get(p.id)?.disponibles ?? 0}</div>
            <div className="arena-total">Históricos {totales.get(p.id)?.historicos ?? 0}</div>
            <div className="tarea-meta">{victorias.get(p.id) ?? 0} semanas ganadas</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ganador(perfiles: Perfil[], tot: Map<number, number>) {
  const [a, b] = perfiles.map(p => ({ p, v: tot.get(p.id) ?? 0 }))
  if (!a || !b || a.v === b.v) return null
  return a.v > b.v ? a.p : b.p
}

function Barra({ perfiles, tot }: { perfiles: Perfil[]; tot: Map<number, number> }) {
  const vals = perfiles.map(p => Math.max(0, tot.get(p.id) ?? 0))
  const suma = vals.reduce((a, b) => a + b, 0)
  const pct = suma === 0 ? 50 : (vals[0] / suma) * 100
  return <div className="barra-reparto"><span className="p1" style={{ width: `${pct}%` }} /><span className="p2" /></div>
}

function SemanaCerrada({ s, movs, datos, abierta, alternar }: { s: Semana; movs: Movimiento[]; datos: Datos; abierta: boolean; alternar: () => void }) {
  const tot = totalesSemana(movs, s)
  const g = ganador(datos.perfiles, tot)
  const nNo = movs.filter(m => m.tipo === 'no_cumplida' && m.instante >= s.inicio && m.instante < s.fin).length
  const detalle = movs.filter(m => m.instante >= s.inicio && m.instante < s.fin).sort((a, b) => a.instante.getTime() - b.instante.getTime())
  return (
    <div className="semana">
      <button className="semana-cabeza" onClick={alternar}>
        <span className="tarea-texto">
          <span className="tarea-nombre">{fmtFecha.format(s.inicio)} – {fmtFecha.format(new Date(s.fin.getTime() - 1))}</span>
          <span className="tarea-meta">{g ? `Ganó ${g.nombre}` : 'Empate'}{nNo > 0 ? ` · ${nNo} no cumplida${nNo === 1 ? '' : 's'}` : ''}</span>
        </span>
        {datos.perfiles.map(p => (
          <span key={p.id} className={`semana-pts${g?.id === p.id ? ' gana' : ''}`}><Avatar perfil={p} /> {tot.get(p.id) ?? 0}</span>
        ))}
        <span className={`flecha${abierta ? ' abierta' : ''}`}><Icono n="abajo" /></span>
      </button>
      {abierta && (
        <ul className="detalle">
          {detalle.length === 0 && <li>Sin movimientos.</li>}
          {detalle.map((m, i) => (
            <li key={i}>
              <Avatar perfil={datos.perfiles.find(p => p.id === m.perfil_id)!} />
              <span className="tarea-texto">
                <span>{m.tipo === 'ajuste' ? (m.motivo || (m.puntos < 0 ? 'Se quitó puntos' : 'Puntos sumados')) : datos.tareas.find(t => t.id === m.tarea_id)?.nombre}</span>
                <span className="tarea-meta">{m.tipo === 'no_cumplida' ? 'No cumplida' : m.tipo === 'ajuste' ? `Ajuste manual · ${fmtCorta.format(m.instante)}` : fmtCorta.format(m.instante)}</span>
              </span>
              <span className={m.puntos < 0 ? 'neg' : 'pos'}>{m.puntos > 0 ? '+' : ''}{m.puntos}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---------- Avisos push ---------- */

function Avisos({ perfil }: { perfil: Perfil }) {
  const [activo, setActivo] = useState<boolean | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { void suscripcionActual().then(s => setActivo(Boolean(s))) }, [])
  if (!pushDisponible() || DEMO) return null
  const alternar = async () => {
    setOcupado(true)
    const e = activo ? await desactivarAvisos() : await activarAvisos(perfil.id)
    setOcupado(false)
    setMsg(e)
    if (!e) setActivo(!activo)
  }
  return (
    <>
      <button className="opcion" disabled={ocupado || activo === null} onClick={() => void alternar()}>
        <Icono n="campana" />
        <span>{activo ? 'Notificaciones activadas en este teléfono (recordatorios y mensajes)' : 'Activar notificaciones en este teléfono (recordatorios y mensajes)'}</span>
        {activo && <Icono n="check" />}
      </button>
      {msg && <p className="error">{msg}</p>}
    </>
  )
}

/* ---------- Resumen semanal ---------- */

function noCumplidas(movs: Movimiento[], datos: Datos, perfilId: number, inicio: Date, fin: Date) {
  const cuenta = new Map<string, number>()
  for (const m of movs) {
    if (m.tipo !== 'no_cumplida' || m.perfil_id !== perfilId || m.instante < inicio || m.instante >= fin) continue
    const n = datos.tareas.find(t => t.id === m.tarea_id)?.nombre ?? '?'
    cuenta.set(n, (cuenta.get(n) ?? 0) + 1)
  }
  return [...cuenta].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n))
}

function ResumenSemanal({ datos, ahora }: { datos: Datos; ahora: Date }) {
  const s = semanaAnterior(semanaDe(ahora))
  const clave = s.inicio.toISOString()
  const [visto, setVisto] = useState(() => localStorage.getItem('resumen-visto') === clave)
  const movs = useMemo(() => movsDe(datos, ahora), [datos, ahora])
  const enSemana = movs.some(m => m.instante >= s.inicio && m.instante < s.fin)
  if (visto || !enSemana || ahora.getTime() - s.fin.getTime() > 3 * 86400000) return null
  const tot = totalesSemana(movs, s)
  const g = ganador(datos.perfiles, tot)
  const cerrar = () => { localStorage.setItem('resumen-visto', clave); setVisto(true) }
  return (
    <section className="resumen-semana">
      <div className="resumen-cabeza">
        <span className="resumen-titulo">{g ? `🏆 Ganó ${g.nombre}` : '🤝 Empate'} la semana del {fmtFecha.format(s.inicio)}</span>
        <button className="icono-boton chico" aria-label="Cerrar resumen" onClick={cerrar}><Icono n="cerrar" /></button>
      </div>
      <div className="resumen-filas">
        {datos.perfiles.map(p => {
          const nc = noCumplidas(movs, datos, p.id, s.inicio, s.fin)
          return (
            <div key={p.id} className="resumen-fila">
              <Avatar perfil={p} />
              <span className="tarea-texto">
                <span><strong>{tot.get(p.id) ?? 0} pts</strong> · {p.nombre}</span>
                <span className="tarea-meta">{nc.length ? `Pendiente: ${nc.join(', ')}` : 'Sin pendientes'}</span>
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- Premios ---------- */

export type VistaTienda = 'todo' | 'premios' | 'skins'

/** Tienda con estética de videojuego: local con toldo y letrero, vendedor, pestañas y estantes con marcos por rareza. */
function Premios({ datos, perfil, ahora, vista, setVista, editar }: { datos: Datos; perfil: Perfil; ahora: Date; vista: VistaTienda; setVista: (v: VistaTienda) => void; editar: (r: Recompensa | null) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<Recompensa | null>(null)
  const [rechazar, setRechazar] = useState<Canje | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const movs = useMemo(() => movsDe(datos, ahora), [datos, ahora])
  if (!datos.premios) return <div className="vacio"><Icono n="regalo" /><p>Falta activar los premios en la base de datos (migración 003).</p></div>
  const mio = saldo(movs, datos.canjes, perfil.id, datos.compras)
  const otro = datos.perfiles.find(p => p.id !== perfil.id)!
  const ids = datos.perfiles.map(p => p.id)
  const activas = datos.recompensas.filter(r => r.activa)
  const grupos = [
    { titulo: `Te ofrece ${otro.nombre}`, items: activas.filter(r => r.ofrece_id === otro.id) },
    { titulo: 'De la casa', items: activas.filter(r => !r.ofrece_id) },
    { titulo: `Ofreces tú`, items: activas.filter(r => r.ofrece_id === perfil.id) },
  ]
  const { porEntregar, porRecibir } = canjesPendientes(datos.canjes, datos.recompensas, ids, perfil.id)
  const historial = datos.canjes.filter(c => c.estado !== 'pendiente').slice(0, 30)
  const recompensa = (c: Canje) => datos.recompensas.find(r => r.id === c.recompensa_id)
  const nombreDe = (c: Canje) => { const r = recompensa(c); return `${r?.emoji ? r.emoji + ' ' : ''}${r?.nombre ?? 'Premio'}` }
  const nombrePerfil = (id: number | undefined) => datos.perfiles.find(p => p.id === id)?.nombre ?? '?'
  // El vendedor es el luchador del otro perfil.
  const vendedor = spriteLuchador(luchadorDe(otro.id, datos.equipados, datos.articulos, datos.compras), datos.articulos)
  const globo = porEntregar.length > 0
    ? `¡Hola, ${perfil.nombre}! Tienes ${porEntregar.length} premio${porEntregar.length === 1 ? '' : 's'} por entregar.`
    : porRecibir.length > 0
      ? `Tu pedido ${nombreDe(porRecibir[0])} está en camino.`
      : `¡Bienvenido, ${perfil.nombre}! ${otro.nombre} tiene ${saldo(movs, datos.canjes, otro.id, datos.compras)} pts.`

  const canjear = async (r: Recompensa) => {
    setOcupado(true)
    const { error } = await supabase.rpc('canjear', { p_perfil: perfil.id, p_recompensa: r.id })
    setOcupado(false); setConfirmar(null)
    setError(error?.message ?? null)
    avisarCambio()
  }
  const resolver = async (c: Canje, estado: 'entregado' | 'cancelado' | 'rechazado', motivo: string | null = null) => {
    const { error } = await supabase.from('canjes').update({ estado, motivo, resuelto_en: new Date().toISOString() }).eq('id', c.id).eq('estado', 'pendiente')
    setError(error?.message ?? null)
    setRechazar(null)
    avisarCambio()
  }

  return (
    <>
      <div className="tienda-pixel">
        <div className="tp-toldo" />
        <div className="tp-letrero"><h2>TIENDA</h2><p>Premios y skins del hogar</p></div>
        <div className="tp-monedero"><span>Disponibles</span><b><Moneda />{mio}</b></div>
        <div className="tp-vendedor">
          <img src={vendedor} alt={otro.nombre} />
          <div className="tp-globo">{globo}</div>
        </div>
        <div className="tp-pestanas" role="tablist">
          {(['todo', 'premios', 'skins'] as const).map(v => (
            <button key={v} role="tab" aria-selected={vista === v} className={vista === v ? 'sel' : ''} onClick={() => setVista(v)}>
              {v === 'todo' ? 'Todo' : v === 'premios' ? `Premios${porEntregar.length ? ` (${porEntregar.length})` : ''}` : 'Skins'}
            </button>
          ))}
        </div>

        <div className="tp-estante">
          {vista !== 'skins' && <>
            {porEntregar.length > 0 && (
              <section className="tp-repisa">
                <h3 className="tp-titulo">▸ Te toca entregar</h3>
                {porEntregar.map(c => (
                  <div key={c.id} className="tp-pedido aviso">
                    <span className="tp-pedido-texto">
                      <b>{nombrePerfil(c.perfil_id)} canjeó {nombreDe(c)}</b>
                      {recompensa(c)?.descripcion && <span>{recompensa(c)!.descripcion}</span>}
                      <span>{fmtCorta.format(new Date(c.creado_en))} · <Precio puntos={c.puntos} /></span>
                    </span>
                    <span className="tp-pedido-acciones">
                      <button className="tp-boton chico gris" onClick={() => setRechazar(c)}>Rechazar</button>
                      <button className="tp-boton chico" onClick={() => void resolver(c, 'entregado')}>Entregado</button>
                    </span>
                  </div>
                ))}
                <div className="tp-tabla" />
              </section>
            )}
            {porRecibir.length > 0 && (
              <section className="tp-repisa">
                <h3 className="tp-titulo">▸ Tus pedidos</h3>
                {porRecibir.map(c => (
                  <div key={c.id} className="tp-pedido">
                    <span className="tp-pedido-texto">
                      <b>{nombreDe(c)}</b>
                      <span>Lo entrega {nombrePerfil(entregaDe(c, datos.recompensas, ids))} · {fmtCorta.format(new Date(c.creado_en))} · −{c.puntos}</span>
                    </span>
                    <button className="tp-boton chico gris" onClick={() => void resolver(c, 'cancelado')}>Cancelar</button>
                  </div>
                ))}
                <div className="tp-tabla" />
              </section>
            )}
            {grupos.filter(g => g.items.length > 0).map(g => (
              <Repisa key={g.titulo} titulo={g.titulo}>
                {g.items.map(r => {
                  const propio = r.ofrece_id === perfil.id
                  return (
                    <ItemPixel key={r.id} rareza={rarezaDe(r.puntos)} arte={<span className="tp-emoji">{r.emoji || '🎁'}</span>} nombre={r.nombre}
                      pie={propio ? <span className="tp-ok">Lo ofreces</span> : <Precio puntos={r.puntos} />}
                      abrir={() => propio ? editar(r) : setConfirmar(r)} />
                  )
                })}
              </Repisa>
            ))}
            {activas.length === 0 && <p className="tp-vacio">Aún no hay premios. Ofrece el primero.</p>}
            <div className="tp-acciones"><button className="tp-boton" onClick={() => editar(null)}>＋ Nuevo premio</button></div>
          </>}

          {vista !== 'premios' && <Cosmeticos datos={datos} perfil={perfil} saldo={mio} />}

          {vista !== 'skins' && historial.length > 0 && (
            <section className="tp-repisa">
              <h3 className="tp-titulo">▸ Historial</h3>
              {historial.map(c => {
                const estado = c.estado ?? 'entregado'
                return (
                  <div key={c.id} className={`tp-pedido historial${estado === 'entregado' ? '' : ' anulado'}`}>
                    <span className="tp-pedido-texto">
                      <b>{nombreDe(c)}</b>
                      <span>{nombrePerfil(c.perfil_id)} · {fmtCorta.format(new Date(c.creado_en))} · {ETIQUETA_CANJE[estado]}{estado === 'entregado' ? ` · −${c.puntos}` : ''}</span>
                      {c.motivo && <span>“{c.motivo}”</span>}
                    </span>
                  </div>
                )
              })}
            </section>
          )}
        </div>
      </div>

      {confirmar && (
        <HojaInferior titulo={`${confirmar.emoji ? confirmar.emoji + ' ' : ''}${confirmar.nombre}`} cerrar={() => setConfirmar(null)}>
          {confirmar.descripcion && <p className="secundario">{confirmar.descripcion}</p>}
          <p className="secundario">
            {confirmar.ofrece_id ? `Lo ofrece ${nombrePerfil(confirmar.ofrece_id)}` : `De la casa: lo entrega ${otro.nombre}`}. Cuesta <b>{confirmar.puntos} pts</b>
            {mio >= confirmar.puntos ? `; te quedarán ${mio - confirmar.puntos}. Queda pendiente hasta que lo marquen entregado; mientras tanto puedes cancelarlo y recuperar los puntos.` : `: te faltan ${confirmar.puntos - Math.max(0, mio)}.`}
          </p>
          <button className="boton lleno ancho" disabled={ocupado || mio < confirmar.puntos} onClick={() => void canjear(confirmar)}>Canjear por {confirmar.puntos} pts</button>
          <button className="boton texto ancho" onClick={() => { editar(confirmar); setConfirmar(null) }}>Ver o editar</button>
        </HojaInferior>
      )}
      {rechazar && <RechazarCanje nombre={nombreDe(rechazar)} quien={nombrePerfil(rechazar.perfil_id)} cerrar={() => setRechazar(null)} hacer={m => void resolver(rechazar, 'rechazado', m)} />}
      {error && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
    </>
  )
}

const ETIQUETA_CANJE: Record<EstadoCanje, string> = { pendiente: 'Pendiente', entregado: 'Entregado', cancelado: 'Cancelado', rechazado: 'Rechazado' }

function RechazarCanje({ nombre, quien, cerrar, hacer }: { nombre: string; quien: string; cerrar: () => void; hacer: (motivo: string | null) => void }) {
  const [motivo, setMotivo] = useState('')
  return (
    <HojaInferior titulo="Rechazar canje" cerrar={cerrar}>
      <p className="secundario">{quien} recupera los puntos de <b>{nombre}</b>.</p>
      <Campo etiqueta="Motivo (opcional)"><textarea rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: esta semana no puedo, canjéalo la próxima" /></Campo>
      <button className="boton lleno ancho" onClick={() => hacer(motivo.trim() || null)}>Rechazar</button>
      <button className="boton texto ancho" onClick={cerrar}>Volver</button>
    </HojaInferior>
  )
}

function EditarRecompensa({ r, perfil, cerrar }: { r: Recompensa | null; perfil: Perfil; cerrar: () => void }) {
  const [nombre, setNombre] = useState(r?.nombre ?? '')
  const [puntos, setPuntos] = useState(String(r?.puntos ?? ''))
  const [descripcion, setDescripcion] = useState(r?.descripcion ?? '')
  const [emoji, setEmoji] = useState(r?.emoji ?? '')
  const [deLaCasa, setDeLaCasa] = useState(r ? !r.ofrece_id : false)
  const [error, setError] = useState<string | null>(null)
  // Un premio que ofrece el otro perfil solo lo edita quien lo ofrece.
  const ajeno = Boolean(r?.ofrece_id && r.ofrece_id !== perfil.id)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const fila = { nombre: nombre.trim(), puntos: Number(puntos), descripcion: descripcion.trim() || null, emoji: emoji.trim() || null, ofrece_id: deLaCasa ? null : perfil.id }
    const { error } = r ? await supabase.from('recompensas').update(fila).eq('id', r.id) : await supabase.from('recompensas').insert(fila)
    if (error) return setError(error.code === '23505' ? 'Ya existe un premio con ese nombre.' : error.message)
    avisarCambio(); cerrar()
  }
  const eliminar = async () => {
    if (!r) return
    const { error } = await supabase.from('recompensas').update({ activa: false }).eq('id', r.id)
    if (error) return setError(error.message)
    avisarCambio(); cerrar()
  }
  if (ajeno) return (
    <HojaInferior titulo={r!.nombre} cerrar={cerrar}>
      {r!.descripcion && <p className="secundario">{r!.descripcion}</p>}
      <p className="secundario">{r!.puntos} pts. Este premio lo ofrece el otro perfil: solo él o ella puede cambiarlo.</p>
      <button className="boton texto ancho" onClick={cerrar}>Cerrar</button>
    </HojaInferior>
  )
  return (
    <HojaInferior titulo={r ? 'Editar premio' : 'Nuevo premio'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        <div className="segmentado">
          <button type="button" className={deLaCasa ? '' : 'sel'} onClick={() => setDeLaCasa(false)}>Lo ofrezco yo</button>
          <button type="button" className={deLaCasa ? 'sel' : ''} onClick={() => setDeLaCasa(true)}>De la casa</button>
        </div>
        <p className="nota izquierda">{deLaCasa ? 'Lo puede canjear cualquiera; lo entrega el otro.' : 'Solo lo canjea el otro perfil y tú lo entregas.'}</p>
        <div className="fila-campos con-emoji">
          <Campo etiqueta="Emoji"><input value={emoji} onChange={e => setEmoji(e.target.value)} placeholder="💆" maxLength={4} /></Campo>
          <Campo etiqueta="Premio"><input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej.: Masaje de 30 minutos" required /></Campo>
        </div>
        <Campo etiqueta="Detalle (opcional)"><textarea rows={2} value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Condiciones, cuándo se puede canjear…" /></Campo>
        <Campo etiqueta="Puntos necesarios"><input type="number" min={1} step={1} inputMode="numeric" value={puntos} onChange={e => setPuntos(e.target.value)} required /></Campo>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
        {r && <button type="button" className="boton texto peligro ancho" onClick={() => void eliminar()}>Eliminar premio</button>}
      </form>
    </HojaInferior>
  )
}

/* ---------- Ajustes manuales de puntos ---------- */

const estadoAjuste: Record<Ajuste['estado'], string> = { aplicada: 'Aplicada', pendiente: 'Pendiente', aprobada: 'Aceptada', rechazada: 'Rechazada', cancelada: 'Cancelada' }

function AjustesPuntos({ datos, perfil, ajustar }: { datos: Datos; perfil: Perfil; ajustar: (clase: Ajuste['tipo']) => void }) {
  const [error, setError] = useState<string | null>(null)
  const [todos, setTodos] = useState(false)
  if (!datos.conAjustes) return <p className="nota">Para sumarse o quitarse puntos falta un paso en la base de datos (migración 005).</p>
  const nombre = (pid: number | null) => datos.perfiles.find(p => p.id === pid)?.nombre ?? '?'
  const cancelar = async (id: number) => {
    const { error } = await supabase.from('ajustes').update({ estado: 'cancelada', resuelto_por: perfil.id, resuelto_en: new Date().toISOString() }).eq('id', id).eq('estado', 'pendiente')
    setError(error?.message ?? null)
    avisarCambio()
  }
  const lista = todos ? datos.ajustes : datos.ajustes.slice(0, 5)
  return (
    <section className="grupo">
      <h2>Ajustar mis puntos</h2>
      <div className="acciones-ajuste">
        <button className="boton tonal" onClick={() => ajustar('resta')}><Icono n="menos" /> Quitarme</button>
        <button className="boton lleno" onClick={() => ajustar('suma')}><Icono n="mas" /> Pedir sumarme</button>
      </div>
      {datos.ajustes.length > 0 && (
        <div className="tarjetas">
          {lista.map(a => {
            const resta = a.tipo === 'resta'
            const quien = datos.perfiles.find(p => p.id === a.perfil_id)!
            const meta = resta
              ? `Se quitó puntos · ${fmtCorta.format(new Date(a.creado_en))}`
              : `${estadoAjuste[a.estado]}${a.resuelto_por && a.estado !== 'cancelada' ? ` por ${nombre(a.resuelto_por)}` : ''} · pedida ${fmtCorta.format(new Date(a.creado_en))}`
            return (
              <div key={a.id} className={`tarea compacta ajuste ${a.estado}`}>
                <Avatar perfil={quien} />
                <span className="tarea-texto">
                  <span className="tarea-nombre">{a.motivo || (resta ? 'Sin motivo' : '')}</span>
                  <span className="tarea-meta">{meta}</span>
                </span>
                {a.estado === 'pendiente' && a.perfil_id === perfil.id
                  ? <button className="boton contorno chico" onClick={() => void cancelar(a.id)}>Cancelar</button>
                  : <span className={`delta ${resta ? 'neg' : a.estado === 'aprobada' ? 'pos' : 'nulo'}`}>{resta ? '−' : '+'}{a.puntos}</span>}
              </div>
            )
          })}
          {datos.ajustes.length > 5 && <button className="boton texto" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver historial completo (${datos.ajustes.length})`}</button>}
        </div>
      )}
      {error && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
    </section>
  )
}

function NuevoAjuste({ clase, perfil, otro, cerrar }: { clase: Ajuste['tipo']; perfil: Perfil; otro: Perfil; cerrar: () => void }) {
  const [puntos, setPuntos] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const resta = clase === 'resta'
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(puntos)
    if (!Number.isInteger(n) || n < 1) return setError('Indica un número entero de puntos.')
    if (!resta && !motivo.trim()) return setError('Escribe el motivo.')
    setEnviando(true)
    const { error } = await supabase.from('ajustes').insert({ perfil_id: perfil.id, tipo: clase, puntos: n, motivo: motivo.trim() || null, estado: resta ? 'aplicada' : 'pendiente' })
    setEnviando(false)
    if (error) return setError(error.message)
    avisarCambio(); cerrar()
  }
  return (
    <HojaInferior titulo={resta ? 'Quitarme puntos' : 'Pedir sumarme puntos'} cerrar={cerrar}>
      <p className="secundario">{resta ? 'Se descuentan al instante de tu puntaje de esta semana.' : `${otro.nombre} verá “${perfil.nombre} quiere sumarse ${Number(puntos) > 0 ? Number(puntos) : 'X'} puntos” y podrá aceptar o rechazar.`}</p>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Puntos"><input type="number" min={1} step={1} inputMode="numeric" value={puntos} onChange={e => setPuntos(e.target.value)} required autoFocus /></Campo>
        <Campo etiqueta={resta ? 'Motivo (opcional)' : 'Motivo'}><textarea rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} required={!resta} placeholder={resta ? 'Ej.: me equivoqué al marcar' : 'Ej.: arreglé la llave del baño'} /></Campo>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho" disabled={enviando}>{resta ? `Quitarme ${Number(puntos) > 0 ? Number(puntos) + ' ' : ''}puntos` : 'Enviar solicitud'}</button>
      </form>
    </HojaInferior>
  )
}

/* ---------- Gráficos de puntajes ---------- */

const fmtMes = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, month: 'short' })

function Historial({ datos, movs, ahora }: { datos: Datos; movs: Movimiento[]; ahora: Date }) {
  const [vista, setVista] = useState<'semanas' | 'meses'>('semanas')
  const grupos = useMemo(() => {
    if (vista === 'semanas') {
      const out = []
      let s = semanaDe(ahora)
      for (let i = 0; i < 8; i++) {
        out.unshift({ etiqueta: fmtFecha.format(s.inicio), detalle: `Semana del ${fmtFecha.format(s.inicio)}`, valores: totalesSemana(movs, s), parcial: i === 0 })
        s = semanaAnterior(s)
      }
      return out
    }
    return Array.from({ length: 6 }, (_, k) => {
      const m = mesDe(ahora, k - 5)
      const nombreMes = fmtMes.format(new Date(m.inicio.getTime() + 86400000))
      return { etiqueta: nombreMes, detalle: nombreMes, valores: totalesEntre(movs, m.inicio, m.fin), parcial: k === 5 }
    })
  }, [vista, movs, ahora])
  return (
    <section className="grupo">
      <h2>Historial</h2>
      <div className="tarjeta-grafico">
        <div className="segmentado chico">
          <button className={vista === 'semanas' ? 'sel' : ''} onClick={() => setVista('semanas')}>Por semana</button>
          <button className={vista === 'meses' ? 'sel' : ''} onClick={() => setVista('meses')}>Por mes</button>
        </div>
        <Grafico perfiles={datos.perfiles} grupos={grupos} />
      </div>
    </section>
  )
}

/* ---------- Casillas de lunes a domingo para tareas diarias ---------- */

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const fmtDiaLargo = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'long', day: 'numeric' })

/**
 * Los 7 días (lunes a domingo) de la semana de puntaje en curso. Si la tarea es tuya, puedes
 * marcar o desmarcar hoy y cualquier día anterior de la semana (no los futuros).
 */
function DiasSemana({ t, datos, ahora, perfilId }: { t: Tarea; datos: Datos; ahora: Date; perfilId?: number }) {
  const [error, setError] = useState<string | null>(null)
  const semana = semanaDe(ahora)
  // La semana parte el domingo 22:00; el lunes empieza 2 h después.
  const lunes = periodoDe('diario', new Date(semana.inicio.getTime() + 3 * 3600000))
  const dias: Periodo[] = []
  let d = lunes
  for (let i = 0; i < 7; i++) { dias.push(d); d = periodoDe('diario', d.fin) }
  const hoy = periodoDe('diario', ahora).clave

  const alternar = async (p: Periodo, hecha: Completada | undefined) => {
    if (!perfilId) return
    const { error } = hecha
      ? await supabase.from('completadas').delete().eq('id', hecha.id)
      : await supabase.from('completadas').insert({
        tarea_id: t.id, perfil_id: perfilId, puntos: t.puntos, periodo: p.clave,
        // Marcado a posteriori: se registra en ese día (mediodía), para que sume en su semana.
        completada_en: new Date(Math.min(ahora.getTime(), p.inicio.getTime() + 12 * 3600000)).toISOString(),
      })
    setError(error ? (error.code === '23505' ? 'Ese día ya estaba marcado.' : error.message) : null)
    avisarCambio()
  }

  return (
    <span className="dias" aria-label="Días de esta semana" onClick={e => e.stopPropagation()}>
      {dias.map((p, i) => {
        const hecha = datos.completadas.find(c => c.tarea_id === t.id && c.periodo === p.clave)
        const futuro = p.inicio > ahora
        const estado = hecha ? 'si' : p.clave === hoy ? 'hoy' : futuro ? 'futuro' : 'vacio'
        const puede = Boolean(perfilId) && !futuro && (!hecha || hecha.perfil_id === perfilId)
        const etiqueta = `${fmtDiaLargo.format(p.inicio)}: ${hecha ? `hecha (+${hecha.puntos})` : futuro ? 'por venir' : 'sin marcar'}`
        return puede
          ? <button key={p.clave} type="button" className={`dia ${estado}`} aria-label={etiqueta} aria-pressed={Boolean(hecha)} onClick={() => void alternar(p, hecha)}>{LETRAS[i]}</button>
          : <span key={p.clave} className={`dia ${estado}`} title={etiqueta}>{LETRAS[i]}</span>
      })}
      {error && <span className="error">{error}</span>}
    </span>
  )
}

/* ---------- Tarjeta de una tarea propia, con su descripción ---------- */

function TarjetaMia({ t, hecha, bloqueada, alternar, meta, aviso, extra, deshacer, porVez = false }: {
  t: Tarea; hecha: boolean; bloqueada: boolean; alternar: () => void; meta: string; aviso: boolean; extra: ReactNode; deshacer?: () => void; porVez?: boolean
}) {
  const [abierta, setAbierta] = useState(false)
  const desc = t.descripcion?.trim()
  return (
    <div className={`tarea mia${hecha ? ' hecha' : ''}`}>
      <button className="check" aria-label={hecha ? 'Desmarcar' : 'Marcar como hecha'} disabled={bloqueada} onClick={alternar}><Icono n="check" /></button>
      <div className="tarea-texto">
        <button className="tarea-texto" onClick={() => (desc ? setAbierta(!abierta) : alternar())} aria-expanded={desc ? abierta : undefined}>
          <span className="tarea-nombre">{t.nombre}</span>
          {desc && abierta && <span className="descripcion">{desc}</span>}
          <span className={`tarea-meta${aviso ? ' aviso' : ''}`}>{meta}</span>
        </button>
        {extra}
      </div>
      <span className="lado">
        <span className="chip-puntos">+{t.puntos}<small>{porVez ? chipPer.a_pedido : chipPer[t.periodicidad]}</small></span>
        {deshacer && <button className="boton texto chico" onClick={deshacer}>−1</button>}
        {desc && <button className={`flecha${abierta ? ' abierta' : ''}`} aria-label={abierta ? 'Ocultar descripción' : 'Ver descripción'} onClick={() => setAbierta(!abierta)}><Icono n="abajo" /></button>}
      </span>
    </div>
  )
}
