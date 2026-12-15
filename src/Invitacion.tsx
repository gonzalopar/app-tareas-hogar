// Invitaciones con formato en el chat: tarjeta en la conversación, invitación abierta a pantalla
// completa con su diseño, respuestas (acepto, no puedo, otra fecha) y selector de formato.
import { useState, type ReactNode } from 'react'
import '@fontsource/great-vibes/latin-400.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/josefin-sans/latin-400.css'
import '@fontsource/josefin-sans/latin-700.css'
import '@fontsource/bebas-neue/latin-400.css'
import '@fontsource/oswald/latin-400.css'
import '@fontsource/oswald/latin-700.css'
import '@fontsource/space-mono/latin-400.css'
import '@fontsource/space-mono/latin-700.css'
import './Invitacion.css'
import { Icono } from './Icono.tsx'
import { MARCO, imagenDe, urlTienda, usePosee, useTienda, useVitrina, varsPlantilla } from './tiendaArte.ts'
import { FORMATOS_INCLUIDOS, personajeDeInvitacion } from './lib/tienda.ts'
import { ZONA } from './lib/semana.ts'
import { diaLocal, instanteDe, partesDe } from './lib/pololeo.ts'
import {
  ETIQUETA_ESTADO, FORMATOS, cuando, diasPara, formato, infoDe, textoCuenta,
  type Formato, type Invitacion, type Respuesta,
} from './lib/invitacion.ts'

const fmtDiaLargo = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' })
const fmtDiaCorto = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })
const fmtHora = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const mayus = (s: string) => s.charAt(0).toLocaleUpperCase('es') + s.slice(1)
const enlaceMapa = (lugar: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lugar)

/** Fecha y hora como se muestran en la invitación (un rango si dura uno o más días). */
function fechaInvitacion(i: Pick<Invitacion, 'inicio' | 'duracion_min'>) {
  const ini = new Date(i.inicio)
  const fin = new Date(ini.getTime() + i.duracion_min * 60000)
  const varios = i.duracion_min >= 1440 && diaLocal(fin) !== diaLocal(ini)
  return {
    dia: varios ? `${mayus(fmtDiaCorto.format(ini))} – ${fmtDiaCorto.format(new Date(fin.getTime() - 60000))}` : mayus(fmtDiaLargo.format(ini)),
    hora: varios ? `Salimos ${fmtHora.format(ini)}` : `${fmtHora.format(ini)} hrs`,
  }
}

/* ---------- Decoraciones de cada formato ---------- */

const RAYOS = Array.from({ length: 15 }, (_, k) => 165 + (k - 7) * 24)
function Rayos({ abajo }: { abajo?: boolean }) {
  return (
    <svg className={`iv-rayos${abajo ? ' abajo' : ''}`} viewBox="0 0 330 40" preserveAspectRatio="none" aria-hidden>
      {RAYOS.map(x => <line key={x} x1="165" y1="0" x2={x} y2="40" />)}
    </svg>
  )
}

function curvaNivel(cx: number, cy: number, n: number) {
  const out: string[] = []
  for (let k = 1; k <= n; k++) {
    const r = k * 22
    const pts: string[] = []
    for (let g = 0; g <= 360; g += 15) {
      const a = g * Math.PI / 180
      const rr = r * (1 + 0.18 * Math.sin(3 * a + k) + 0.1 * Math.cos(5 * a - k * 0.7))
      pts.push(`${(cx + rr * Math.cos(a) * 1.3).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`)
    }
    out.push(pts.join(' '))
  }
  return out
}
const CURVAS = [...curvaNivel(260, 90, 9), ...curvaNivel(40, 520, 8)]
function Topografia() {
  return (
    <svg className="iv-topo" viewBox="0 0 330 600" preserveAspectRatio="none" aria-hidden>
      {CURVAS.map((p, k) => <polyline key={k} points={p} />)}
    </svg>
  )
}

const ESTRELLAS = Array.from({ length: 36 }, (_, k) => ({ top: (k * 37) % 150 + 6, left: (k * 89) % 95 + 2, o: 0.3 + ((k * 7) % 10) / 14 }))
function Cordillera() {
  return (
    <>
      {ESTRELLAS.map((e, k) => <span key={k} className="iv-estrella" style={{ top: e.top, left: `${e.left}%`, opacity: e.o }} />)}
    </>
  )
}
function Montanas() {
  return (
    <svg className="iv-montanas" viewBox="0 0 330 120" preserveAspectRatio="none" aria-hidden>
      <path d="M0 120 L0 70 L40 40 L70 62 L115 12 L150 50 L180 30 L230 78 L265 44 L300 66 L330 50 L330 120Z" fill="#35506b" />
      <path d="M115 12 L102 27 L112 25 L120 30 L128 22Z M265 44 L256 54 L264 53 L272 56Z" fill="#f4efe6" />
      <path d="M0 120 L0 92 L50 70 L95 88 L140 66 L190 90 L240 72 L290 92 L330 80 L330 120Z" fill="#24402c" />
      <path d="M0 120 L0 106 L330 104 L330 120Z M30 106 l8 -24 l8 24z M44 106 l6 -18 l6 18z M280 106 l8 -26 l8 26z M296 106 l6 -16 l6 16z" fill="#16241a" />
    </svg>
  )
}


/** Personaje asomado sobre la invitación; si trae marco (MARCO), lleva dentro el encabezado y el título. */
export function PersonajeAsomado({ id, src, encabezado, titulo }: { id: string; src: string; encabezado?: string; titulo?: string }) {
  const m = MARCO[id]
  if (!m) return <img className="iv-personaje" src={src} alt="" />
  const largo = (titulo ?? '').length
  return (
    <div className="iv-personaje iv-con-marco">
      <img src={src} alt="" />
      <div className={`iv-en-marco iv-marco-${id}`} style={{ top: `${m.arriba}%`, bottom: `${m.abajo}%`, left: `${m.lados}%`, right: `${m.lados}%` }}>
        {encabezado && <div className="iv-encabezado">{encabezado}</div>}
        {titulo && <div className={`iv-titulo${largo > 30 ? ' muy-largo' : largo > 16 ? ' largo' : ''}`}>{titulo}</div>}
      </div>
    </div>
  )
}

const ADORNO: Partial<Record<Formato, ReactNode>> = { elegante: <div className="iv-adorno">❦</div>, ruta: <div className="iv-adorno">▲</div> }

/** La invitación con el diseño de su formato. */
export function DisenoInvitacion({ inv, de, cerrar }: { inv: Invitacion; de: string; cerrar?: () => void }) {
  const f = infoDe(inv)
  const { dia, hora } = fechaInvitacion(inv)
  const { articulos } = useTienda()
  // Personaje asomado: el elegido al invitar o, si no eligió, el del diseño.
  const pid = personajeDeInvitacion(inv.formato, inv.personaje, inv.plantilla?.estilo.personaje)
  const personaje = pid ? imagenDe(pid, articulos) : undefined
  // Con un personaje de marco, el encabezado y el título van dentro del marco (PersonajeAsomado).
  const enMarco = !!(personaje && pid && MARCO[pid])
  const p = inv.plantilla
  const cuerpo = (
    <>
      <div className="iv-dia">{dia}</div>
      <div className="iv-hora">{hora}</div>
      {inv.lugar && <div className="iv-lugar">📍 {inv.lugar} · <a href={enlaceMapa(inv.lugar)} target="_blank" rel="noopener">Ver mapa</a></div>}
      {inv.mensaje && <div className="iv-mensaje">{inv.mensaje}</div>}
      <div className="iv-firma">{inv.formato === 'romantica' || inv.formato === 'elegante' ? de : `— ${de}`}</div>
    </>
  )
  return (
    <div className={`iv iv-${f.id}${p ? ` tipo-${p.estilo.tipografia}` : ''}${personaje ? ' con-personaje' : ''}${enMarco ? ' en-marco' : ''}`} style={p ? varsPlantilla(p.estilo, p.imagen) : undefined}>
      {f.id === 'gala' && <><Rayos /><Rayos abajo /></>}
      {f.id === 'ruta' && <Topografia />}
      {f.id === 'cordillera' && <Cordillera />}
      {cerrar && <button className="iv-cerrar" aria-label="Cerrar" onClick={cerrar}><Icono n="cerrar" /></button>}
      <div className="iv-contenido">
        {!enMarco && <>
          {f.id !== 'plantilla' && ADORNO[f.id]}
          <div className="iv-encabezado">{f.encabezado}</div>
          <div className="iv-titulo">{inv.titulo}</div>
        </>}
        {f.id === 'cordillera'
          ? <><Montanas /><div className="iv-bajo">{cuerpo}</div></>
          : <>{!enMarco && <div className="iv-separador" />}{cuerpo}</>}
      </div>
    </div>
  )
}

/* ---------- Tarjeta en el chat ---------- */

export function TarjetaInvitacion({ inv, mio, ahora, abrir }: { inv: Invitacion; mio: boolean; ahora: Date; abrir: () => void }) {
  const f = infoDe(inv)
  const p = inv.plantilla
  const pasada = diasPara(inv.inicio, ahora) < 0
  return (
    <button className={`iv-tarjeta iv-t-${f.id}${p ? ` tipo-${p.estilo.tipografia}` : ''}`} style={p ? varsPlantilla(p.estilo, p.imagen) : undefined} onClick={abrir}>
      <span className="iv-sobre"><span className="iv-sello">{f.emoji}</span></span>
      <span className="iv-t-cuerpo">
        <span className="iv-t-etiqueta">{mio ? 'Invitación enviada' : 'Te invitaron'}</span>
        <span className="iv-t-titulo">{inv.titulo}</span>
        <span className={`iv-t-fecha${inv.estado === 'propuesta' ? ' tachada' : ''}`}>{cuando(inv.inicio)}{inv.lugar ? ` · ${inv.lugar}` : ''}</span>
        {inv.estado === 'propuesta' && inv.propuesta && <span className="iv-t-fecha">Propone: <b>{cuando(inv.propuesta.inicio)}</b></span>}
        <span className="iv-t-pie">
          {inv.estado !== 'cancelada' && <span className="iv-cuenta">{textoCuenta(inv.inicio, ahora)}</span>}
          <span className={`iv-estado e-${inv.estado}`}>
            {inv.estado === 'pendiente' && !mio && !pasada ? 'Toca para abrir' : (inv.estado === 'aceptada' ? '✓ ' : '') + ETIQUETA_ESTADO[inv.estado]}
          </span>
        </span>
      </span>
    </button>
  )
}

/* ---------- Invitación abierta ---------- */

export function VistaInvitacion({ inv, mio, de, otro, ahora, cerrar, responder }: {
  inv: Invitacion; mio: boolean; de: string; otro: string; ahora: Date; cerrar: () => void
  responder: (r: Respuesta) => Promise<string | null>
}) {
  const f = infoDe(inv)
  const { articulos } = useTienda()
  const pid = personajeDeInvitacion(inv.formato, inv.personaje, inv.plantilla?.estilo.personaje)
  const personaje = pid ? imagenDe(pid, articulos) : undefined
  const [noPuedo, setNoPuedo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pasada = diasPara(inv.inicio, ahora) < 0
  const hacer = async (r: Respuesta) => {
    setOcupado(true); setError(null)
    const e = await responder(r)
    setOcupado(false)
    if (e) setError(e); else { setNoPuedo(false); if (r.tipo !== 'aceptar' && r.tipo !== 'aceptar_cambio') cerrar() }
  }

  let acciones: ReactNode = null
  if (inv.estado === 'cancelada') acciones = <p className="iv-nota-estado">Invitación cancelada</p>
  else if (pasada) acciones = <p className="iv-nota-estado">{inv.estado === 'aceptada' ? '✓ Aceptada' : ETIQUETA_ESTADO[inv.estado]} · ya pasó</p>
  else if (!mio) {
    if (inv.estado === 'propuesta') acciones = <p className="iv-nota-estado">Propusiste {cuando(inv.propuesta?.inicio ?? inv.inicio)}. Esperando a {otro}.</p>
    else acciones = (
      <>
        {inv.estado === 'aceptada' && <p className="iv-nota-estado">✓ Aceptaste</p>}
        {inv.estado === 'rechazada' && <p className="iv-nota-estado">Le dijiste que no puedes</p>}
        <div className="iv-botones">
          {inv.estado !== 'rechazada' && <button className="iv-boton no" disabled={ocupado} onClick={() => setNoPuedo(true)}>{inv.estado === 'aceptada' ? 'Ya no puedo' : 'No puedo'}</button>}
          {inv.estado !== 'aceptada' && <button className="iv-boton si" disabled={ocupado} onClick={() => void hacer({ tipo: 'aceptar' })}>{inv.estado === 'rechazada' ? 'Sí puedo' : f.aceptar}</button>}
        </div>
      </>
    )
  } else {
    acciones = (
      <>
        {inv.estado === 'propuesta' && inv.propuesta ? (
          <>
            <p className="iv-nota-estado">{otro} propone <b>{cuando(inv.propuesta.inicio)}</b>{inv.propuesta.nota ? `: “${inv.propuesta.nota}”` : ''}</p>
            <div className="iv-botones">
              <button className="iv-boton no" disabled={ocupado} onClick={() => void hacer({ tipo: 'mantener' })}>Mantener</button>
              <button className="iv-boton si" disabled={ocupado} onClick={() => void hacer({ tipo: 'aceptar_cambio' })}>Aceptar cambio</button>
            </div>
          </>
        ) : (
          <p className="iv-nota-estado">
            {inv.estado === 'pendiente' && `Esperando la respuesta de ${otro}`}
            {inv.estado === 'aceptada' && `✓ ${otro} aceptó`}
            {inv.estado === 'rechazada' && `${otro} no puede${inv.nota ? `: “${inv.nota}”` : ''}`}
          </p>
        )}
        <button className="iv-enlace" disabled={ocupado} onClick={() => void hacer({ tipo: 'cancelar' })}>Cancelar invitación</button>
      </>
    )
  }

  return (
    <div className="iv-velo" onClick={cerrar} role="dialog" aria-label={inv.titulo}>
      <div className="iv-marco" onClick={e => e.stopPropagation()}>
        {personaje && pid && <PersonajeAsomado id={pid} src={personaje} encabezado={f.encabezado} titulo={inv.titulo} />}
        <DisenoInvitacion inv={inv} de={de} cerrar={cerrar} />
        <div className={`iv-acciones iv-a-${f.id}${inv.plantilla ? ` tipo-${inv.plantilla.estilo.tipografia}` : ''}`} style={inv.plantilla ? varsPlantilla(inv.plantilla.estilo, null) : undefined}>
          {noPuedo ? <FormNoPuedo inv={inv} ocupado={ocupado} volver={() => setNoPuedo(false)} hacer={r => void hacer(r)} /> : acciones}
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    </div>
  )
}

function FormNoPuedo({ inv, ocupado, volver, hacer }: { inv: Invitacion; ocupado: boolean; volver: () => void; hacer: (r: Respuesta) => void }) {
  const p = partesDe(inv.inicio)
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState(p.hora)
  const [nota, setNota] = useState('')
  const n = nota.trim() || null
  return (
    <div className="iv-no-puedo">
      <h3>No puedo ese día… ¿te propongo otro?</h3>
      <div className="iv-fila">
        <input type="date" aria-label="Otro día" value={dia} onChange={e => setDia(e.target.value)} />
        <input type="time" aria-label="Hora" value={hora} onChange={e => setHora(e.target.value)} />
      </div>
      <textarea rows={2} placeholder="Mensaje (opcional)" value={nota} onChange={e => setNota(e.target.value)} maxLength={300} />
      <div className="iv-botones">
        <button className="iv-boton no" disabled={ocupado} onClick={() => hacer({ tipo: 'rechazar', nota: n })}>Solo decir que no</button>
        <button className="iv-boton si" disabled={ocupado || !dia} onClick={() => hacer({ tipo: 'proponer', inicio: instanteDe(dia, hora || p.hora).toISOString(), nota: n })}>Proponer fecha</button>
      </div>
      <button className="iv-enlace" onClick={volver}>Volver</button>
    </div>
  )
}

/* ---------- Selector de formato (en las hojas de invitar) ---------- */

/** Diseño elegido al invitar: id de un formato incluido o de un diseño de la tienda. */
export function ElegirFormato({ valor, cambiar }: { valor: string; cambiar: (f: string) => void }) {
  const posee = usePosee()
  const tienda = useVitrina('formato').filter(a => !FORMATOS_INCLUIDOS.includes(a.id) && a.estilo)
  const elegido = tienda.find(a => a.id === valor)
  return (
    <div className="campo">
      <span>Formato</span>
      <div className="iv-formatos">
        {FORMATOS.map(f => {
          const libre = posee(f.id)
          return (
            <button type="button" key={f.id} className={`iv-mini iv-${f.id}${valor === f.id ? ' sel' : ''}${libre ? '' : ' bloqueado'}`}
              onClick={() => cambiar(f.id)} aria-pressed={valor === f.id} disabled={!libre} title={libre ? undefined : 'Se compra en la Tienda'}>
              <span className="iv-mini-nombre">{libre ? f.emoji : '🔒'} {f.nombre}</span>
            </button>
          )
        })}
        {tienda.map(a => {
          const libre = posee(a.id)
          const e = a.estilo!
          return (
            <button type="button" key={a.id} className={`iv-mini iv-plantilla tipo-${e.tipografia}${valor === a.id ? ' sel' : ''}${libre ? '' : ' bloqueado'}`}
              style={varsPlantilla(e, a.imagen ? urlTienda(a.imagen) : null)}
              onClick={() => cambiar(a.id)} aria-pressed={valor === a.id} disabled={!libre} title={libre ? undefined : `Se compra en la Tienda (${a.precio} pts)`}>
              <span className="iv-mini-nombre">{libre ? e.emoji : '🔒'} {a.nombre}</span>
            </button>
          )
        })}
      </div>
      <span className="iv-para">{elegido ? (elegido.detalle ?? '') : formato(valor).para}</span>
    </div>
  )
}

/** Personaje asomado: undefined = el que corresponde al diseño, null = ninguno, o uno de los que tiene. */
export function ElegirPersonaje({ formato: f, valor, cambiar }: { formato: string; valor: string | null | undefined; cambiar: (p: string | null | undefined) => void }) {
  const posee = usePosee()
  const personajes = useVitrina('personaje')
  const propios = personajes.filter(p => posee(p.id))
  const disenos = useVitrina('formato')
  const automatico = personajeDeInvitacion(f, undefined, disenos.find(d => d.id === f)?.estilo?.personaje)
  const nombre = (id: string) => personajes.find(p => p.id === id)?.nombre ?? id
  const opciones: { id: string | null | undefined; nombre: string }[] = [
    { id: undefined, nombre: `Según diseño (${automatico ? nombre(automatico) : 'ninguno'})` },
    { id: null, nombre: 'Ninguno' },
    ...propios.map(p => ({ id: p.id, nombre: p.nombre })),
  ]
  return (
    <div className="campo">
      <span>Personaje</span>
      <div className="chips envolver">
        {opciones.map(o => (
          <button type="button" key={String(o.id)} className={`chip${valor === o.id ? ' sel' : ''}`} onClick={() => cambiar(o.id)} aria-pressed={valor === o.id}>
            {valor === o.id && <Icono n="check" />}{o.nombre}
          </button>
        ))}
      </div>
    </div>
  )
}
