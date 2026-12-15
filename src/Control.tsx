import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Perfil } from './lib/datos.ts'
import { enLinea, NOMBRE_DISPOSITIVO, useControl, type Comando, type Dispositivo, type InfoTv, type Interpretacion, type Orden, type Params, type Video } from './lib/control.ts'
import { Icono } from './Icono.tsx'

export type VistaControl = 'tv' | 'pc' | 'voz'
type Ctl = ReturnType<typeof useControl>

const fmtHora = new Intl.DateTimeFormat('es-CL', { hour: '2-digit', minute: '2-digit' })
/** Apps que se muestran primero si la TV las tiene instaladas. */
const FAVORITAS = ['youtube', 'netflix', 'disney', 'prime', 'max', 'spotify', 'paramount', 'apple tv', 'twitch', 'navegador', 'web browser']
/** Acciones del PC que no se ejecutan por voz sin confirmar. */
const DELICADAS = ['apagar', 'suspender', 'bloquear']
type IdTv = 'tv' | 'tv2'
/** "TV living" si el agente le puso nombre (TV_NOMBRE en su .env); si no, "TV" / "TV 2". */
const nombreTv = (id: IdTv, info?: InfoTv) => info?.nombre ? `TV ${info.nombre}` : NOMBRE_DISPOSITIVO[id]

/** Pestaña Control: el agente del PC ejecuta las órdenes en el PC y en la TV. */
export function Control({ vista, perfil }: { vista: VistaControl; perfil: Perfil }) {
  const ctl = useControl()
  const [aviso, setAviso] = useState<string | null>(null)
  const mandar = async (o: Orden | Orden[]) => setAviso(await ctl.enviar(Array.isArray(o) ? o : [o], perfil.id))
  const [tvElegida, setTvElegida] = useState<IdTv>(() => localStorage.getItem('tv-elegida') === 'tv2' ? 'tv2' : 'tv')
  const hayTv2 = !!ctl.agente?.info.tv2
  const tvActual: IdTv = hayTv2 ? tvElegida : 'tv'
  const elegirTv = (id: IdTv) => { setTvElegida(id); localStorage.setItem('tv-elegida', id) }

  if (!ctl.disponible) {
    return <div className="vacio"><Icono n="tv" /><p>Falta crear las tablas del control (migración 015). Se aplican solas al publicar en main.</p></div>
  }
  return (
    <>
      <EstadoAgente ctl={ctl} />
      {(aviso || ctl.error) && <p className="error">{aviso ?? ctl.error}</p>}
      {vista === 'tv' && hayTv2 && (
        <div className="chips selector-tv" role="tablist" aria-label="Televisor">
          {(['tv', 'tv2'] as const).map(id => (
            <button key={id} role="tab" aria-selected={tvActual === id} className={`chip${tvActual === id ? ' sel' : ''}`} onClick={() => elegirTv(id)}>
              {nombreTv(id, ctl.agente?.info[id])}
            </button>
          ))}
        </div>
      )}
      {vista === 'tv' && <ControlTv key={tvActual} id={tvActual} ctl={ctl} mandar={mandar} />}
      {vista === 'pc' && <ControlPc ctl={ctl} mandar={mandar} />}
      {vista === 'voz' && <ControlVoz ctl={ctl} mandar={mandar} perfilId={perfil.id} />}
      <Historial comandos={ctl.comandos} />
    </>
  )
}

function EstadoAgente({ ctl }: { ctl: Ctl }) {
  const [, refrescar] = useState(0)
  useEffect(() => { const i = setInterval(() => refrescar(n => n + 1), 15_000); return () => clearInterval(i) }, [])
  const a = ctl.agente
  if (!enLinea(a)) {
    return (
      <div className="estado-agente apagado">
        <span className="punto" />
        <div>
          <strong>PC desconectado</strong>
          <small>{a ? `Último contacto ${fmtHora.format(new Date(a.visto_en))}. ` : 'El agente aún no se ha conectado. '}Enciende el PC o revisa el agente. Las órdenes esperan 2 minutos.</small>
        </div>
      </div>
    )
  }
  const estadoTv = (id: IdTv) => {
    const t = a!.info[id]
    if (!t) return id === 'tv' ? 'TV sin configurar' : null
    const n = nombreTv(id, t)
    if (!t.conectada) return `${n} apagada o fuera de alcance`
    if (t.encendida === false) return `${n} en espera`
    return `${n} conectada${typeof t.volumen === 'number' ? ` · volumen ${t.volumen}${t.silenciada ? ' (silencio)' : ''}` : ''}`
  }
  const textoTv = [estadoTv('tv'), estadoTv('tv2')].filter(Boolean).join(' · ')
  return (
    <div className="estado-agente">
      <span className="punto" />
      <div>
        <strong>{a!.info.pc?.nombre ?? 'PC'} en línea</strong>
        <small>{textoTv}</small>
      </div>
    </div>
  )
}

function Tarjeta({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return <section className="tarjeta-control">{titulo && <h2>{titulo}</h2>}{children}</section>
}

function Boton({ ic, txt, onClick, clase = 'tonal' }: { ic: Parameters<typeof Icono>[0]['n']; txt: string; onClick: () => void; clase?: string }) {
  return <button className={`boton-control ${clase}`} onClick={onClick}><Icono n={ic} /><span>{txt}</span></button>
}

function ControlTv({ id, ctl, mandar }: { id: IdTv; ctl: Ctl; mandar: (o: Orden | Orden[]) => void }) {
  const tv = (accion: string, params?: Params) => mandar({ dispositivo: id, accion, params })
  const tecla = (boton: string) => tv('tecla', { boton })
  const info = ctl.agente?.info[id]
  const apps = info?.apps ?? []
  const orden = (t: string) => { const i = FAVORITAS.findIndex(f => t.toLowerCase().includes(f)); return i < 0 ? 99 : i }
  const visibles = [...apps].sort((a, b) => orden(a.titulo) - orden(b.titulo)).slice(0, 10)
  return (
    <>
      <Tarjeta>
        <div className="fila-control">
          <Boton ic="encendido" txt="Encender" onClick={() => tv('encender')} />
          <Boton ic="encendido" txt="Apagar" clase="contorno" onClick={() => tv('apagar')} />
        </div>
      </Tarjeta>
      <Tarjeta>
        <div className="cruceta">
          <button className="c-arriba" aria-label="Arriba" onClick={() => tecla('UP')}><Icono n="arriba" /></button>
          <button className="c-izq" aria-label="Izquierda" onClick={() => tecla('LEFT')}><Icono n="izquierda" /></button>
          <button className="c-ok" onClick={() => tecla('ENTER')}>OK</button>
          <button className="c-der" aria-label="Derecha" onClick={() => tecla('RIGHT')}><Icono n="derecha" /></button>
          <button className="c-abajo" aria-label="Abajo" onClick={() => tecla('DOWN')}><Icono n="abajo" /></button>
        </div>
        <div className="fila-control">
          <Boton ic="atras" txt="Atrás" onClick={() => tecla('BACK')} />
          <Boton ic="casa" txt="Inicio" onClick={() => tecla('HOME')} />
          <Boton ic="play" txt="Play" onClick={() => tecla('PLAY')} />
          <Boton ic="pausa" txt="Pausa" onClick={() => tecla('PAUSE')} />
        </div>
        <div className="fila-control">
          <Boton ic="menos" txt="Vol −" onClick={() => tv('volumen_bajar')} />
          <Boton ic="silencio" txt="Silencio" onClick={() => tv('silenciar', { activo: !info?.silenciada })} />
          <Boton ic="mas" txt="Vol +" onClick={() => tv('volumen_subir')} />
        </div>
      </Tarjeta>
      {visibles.length > 0 && (
        <Tarjeta titulo="Apps">
          <div className="chips envolver">
            {visibles.map(a => <button key={a.id} className="chip" onClick={() => tv('abrir_app', { app: a.id })}>{a.titulo}</button>)}
          </div>
        </Tarjeta>
      )}
      <BuscarYoutube ctl={ctl} dispositivo={id} mandar={mandar} />
    </>
  )
}

function ControlPc({ ctl, mandar }: { ctl: Ctl; mandar: (o: Orden | Orden[]) => void }) {
  const pc = (accion: string, params?: Params) => mandar({ dispositivo: 'pc', accion, params })
  const [url, setUrl] = useState('')
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const abrir = (e: FormEvent) => {
    e.preventDefault()
    const u = url.trim()
    if (!u) return
    pc('abrir_url', { url: /^https?:\/\//i.test(u) ? u : 'https://' + u })
    setUrl('')
  }
  const delicada = (accion: string) => {
    if (confirmar !== accion) { setConfirmar(accion); setTimeout(() => setConfirmar(c => c === accion ? null : c), 4000); return }
    setConfirmar(null)
    pc(accion)
  }
  return (
    <>
      <Tarjeta titulo="Abrir página">
        <form className="fila-buscar" onSubmit={abrir}>
          <input type="url" inputMode="url" placeholder="youtube.com" value={url} onChange={e => setUrl(e.target.value)} />
          <button className="icono-boton" aria-label="Abrir" disabled={!url.trim()}><Icono n="enviar" /></button>
        </form>
      </Tarjeta>
      <Tarjeta titulo="Música y video">
        <div className="fila-control">
          <Boton ic="anterior" txt="Anterior" onClick={() => pc('multimedia', { tecla: 'anterior' })} />
          <Boton ic="play" txt="Play/pausa" onClick={() => pc('multimedia', { tecla: 'play_pausa' })} />
          <Boton ic="siguiente" txt="Siguiente" onClick={() => pc('multimedia', { tecla: 'siguiente' })} />
        </div>
        <div className="fila-control">
          <Boton ic="menos" txt="Vol −" onClick={() => pc('volumen_bajar')} />
          <Boton ic="silencio" txt="Silencio" onClick={() => pc('silenciar')} />
          <Boton ic="mas" txt="Vol +" onClick={() => pc('volumen_subir')} />
        </div>
      </Tarjeta>
      <BuscarYoutube ctl={ctl} dispositivo="pc" mandar={mandar} />
      <Tarjeta titulo="Equipo">
        <div className="fila-control">
          <Boton ic="candado" txt={confirmar === 'bloquear' ? '¿Seguro?' : 'Bloquear'} clase="contorno" onClick={() => delicada('bloquear')} />
          <Boton ic="dormir" txt={confirmar === 'suspender' ? '¿Seguro?' : 'Suspender'} clase="contorno" onClick={() => delicada('suspender')} />
          <Boton ic="encendido" txt={confirmar === 'apagar' ? '¿Seguro?' : 'Apagar'} clase="contorno peligro" onClick={() => delicada('apagar')} />
        </div>
        <p className="nota">Apagar espera 60 s; <button className="enlace" onClick={() => pc('cancelar_apagado')}>cancelar apagado</button>. Suspendido, el PC deja de recibir órdenes.</p>
      </Tarjeta>
    </>
  )
}

function BuscarYoutube({ ctl, dispositivo, mandar }: { ctl: Ctl; dispositivo: Dispositivo; mandar: (o: Orden | Orden[]) => void }) {
  const [q, setQ] = useState('')
  const [videos, setVideos] = useState<Video[]>([])
  const [estado, setEstado] = useState<string | null>(null)
  const buscar = async (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    setEstado('Buscando…'); setVideos([])
    const r = await ctl.buscarYoutube(q.trim())
    if (typeof r === 'string') { setEstado(r); return }
    setVideos(r); setEstado(r.length ? null : 'Sin resultados.')
  }
  return (
    <Tarjeta titulo={`YouTube en ${dispositivo === 'pc' ? 'el PC' : `la ${nombreTv(dispositivo, ctl.agente?.info[dispositivo])}`}`}>
      <form className="fila-buscar" onSubmit={e => void buscar(e)}>
        <input type="search" placeholder="karaoke Mon Laferte" value={q} onChange={e => setQ(e.target.value)} />
        <button className="icono-boton" aria-label="Buscar" disabled={!q.trim()}><Icono n="buscar" /></button>
      </form>
      {estado && <p className="nota">{estado}</p>}
      {videos.length > 0 && (
        <div className="lista-videos">
          {videos.map(v => (
            <button key={v.video_id} onClick={() => { mandar({ dispositivo, accion: 'youtube', params: { video_id: v.video_id, titulo: v.titulo } }); setVideos([]); setQ('') }}>
              <img src={`https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`} alt="" width={96} height={54} loading="lazy" />
              <span><strong>{v.titulo}</strong><small>{v.canal}</small></span>
            </button>
          ))}
        </div>
      )}
    </Tarjeta>
  )
}

type Reconocedor = {
  lang: string; interimResults: boolean; continuous: boolean
  start(): void; stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
const Reconocimiento = (window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Reconocedor }).webkitSpeechRecognition

function ControlVoz({ ctl, mandar, perfilId }: { ctl: Ctl; mandar: (o: Orden | Orden[]) => void; perfilId: number }) {
  const [texto, setTexto] = useState('')
  const [escuchando, setEscuchando] = useState(false)
  const [pensando, setPensando] = useState(false)
  const [res, setRes] = useState<Interpretacion | string | null>(null)
  const [porConfirmar, setPorConfirmar] = useState<Orden[]>([])
  const rec = useRef<Reconocedor | null>(null)

  const procesar = async (t: string) => {
    t = t.trim()
    if (!t) return
    setPensando(true); setRes(null); setPorConfirmar([])
    const r = await ctl.interpretar(t, perfilId)
    setPensando(false); setRes(r)
    if (typeof r === 'string') return
    // El agente ya envió las órdenes normales; las delicadas del PC esperan confirmación aquí.
    setPorConfirmar((r.por_confirmar ?? []).filter(o => o.dispositivo === 'pc' && DELICADAS.includes(o.accion)))
  }

  const escuchar = () => {
    if (!Reconocimiento) return
    if (escuchando) { rec.current?.stop(); return }
    const r = new Reconocimiento()
    r.lang = 'es-CL'; r.interimResults = true; r.continuous = false
    let final = ''
    r.onresult = e => {
      const partes = Array.from(e.results)
      setTexto(partes.map(x => x[0].transcript).join(''))
      final = partes.filter(x => x.isFinal).map(x => x[0].transcript).join('')
    }
    r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') setRes(e.error === 'not-allowed' ? 'Sin permiso para usar el micrófono.' : `Error de voz: ${e.error}`) }
    r.onend = () => { setEscuchando(false); rec.current = null; if (final) void procesar(final) }
    rec.current = r
    setTexto(''); setRes(null); setEscuchando(true)
    r.start()
  }
  useEffect(() => () => rec.current?.stop(), [])

  return (
    <>
      <Tarjeta>
        {Reconocimiento
          ? (
            <button className={`microfono${escuchando ? ' activo' : ''}`} onClick={escuchar} disabled={pensando} aria-label={escuchando ? 'Detener' : 'Hablar'}>
              <Icono n="microfono" />
            </button>
          )
          : <p className="nota">Este navegador no reconoce voz; escribe la orden.</p>}
        <p className="nota centrada">{escuchando ? 'Escuchando…' : pensando ? 'Claude está pensando en tu PC…' : 'Ej.: “pon en la tele un karaoke de Mon Laferte”, “baja el volumen”, “abre Netflix”.'}</p>
        <form className="fila-buscar" onSubmit={e => { e.preventDefault(); void procesar(texto) }}>
          <input placeholder="Escribe o dicta una orden" value={texto} onChange={e => setTexto(e.target.value)} />
          <button className="icono-boton" aria-label="Enviar" disabled={!texto.trim() || pensando}><Icono n="enviar" /></button>
        </form>
        {typeof res === 'string' && <p className="error">{res}</p>}
        {res && typeof res !== 'string' && <p className="respuesta-voz">{res.respuesta}</p>}
        {porConfirmar.length > 0 && (
          <div className="fila-control">
            <button className="boton lleno" onClick={() => { mandar(porConfirmar); setPorConfirmar([]) }}>Confirmar: {porConfirmar.map(o => o.accion).join(', ')} el PC</button>
            <button className="boton texto" onClick={() => setPorConfirmar([])}>Cancelar</button>
          </div>
        )}
      </Tarjeta>
    </>
  )
}

function Historial({ comandos }: { comandos: Comando[] }) {
  if (comandos.length === 0) return null
  const icono = { pendiente: '…', hecho: '✓', error: '✕', vencido: '⌛' }
  return (
    <Tarjeta titulo="Últimas órdenes">
      <ul className="historial-control">
        {comandos.slice(0, 8).map(c => (
          <li key={c.id} className={c.estado}>
            <span className="estado" aria-label={c.estado}>{icono[c.estado]}</span>
            <span className="que">{c.descripcion ?? `${c.dispositivo} · ${c.accion}`}{c.estado === 'error' && c.resultado && <small>{c.resultado}</small>}</span>
            <span className="cuando">{fmtHora.format(new Date(c.creado_en))}</span>
          </li>
        ))}
      </ul>
    </Tarjeta>
  )
}
