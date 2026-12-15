import { useMemo, useState, type FormEvent } from 'react'
import { Campo, HojaInferior } from './Hoja.tsx'
import { Icono } from './Icono.tsx'
import { ZONA } from './lib/semana.ts'
import { usePololeo } from './lib/pololeoDatos.ts'
import { DEMO } from './lib/demo.ts'
import { nuevaClave, probar, scriptConClave } from './lib/calendario.ts'
import { ElegirFormato, ElegirPersonaje } from './Invitacion.tsx'
import type { Formato, Invitacion } from './lib/invitacion.ts'
import {
  CATEGORIAS, DURACION_POR_DEFECTO, EMOJI_CATEGORIA, NOMBRE_CATEGORIA, diaLocal, enlaceGoogleCalendar, instanteDe, partesDe,
  EMOJI_TIPO_GUSTO, NOMBRE_TIPO_GUSTO, TIPOS_GUSTO, proximaOcurrencia, resumen,
  type AjustesPololeo, type Categoria, type FechaClave, type Gusto, type Panorama, type Plan, type TipoGusto,
} from './lib/pololeo.ts'

type Datos = ReturnType<typeof usePololeo>

const fmtCuando = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtDia = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })
const fmtDiaUTC = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DURACIONES: [number, string][] = [[60, '1 h'], [120, '2 h'], [180, '3 h'], [300, '5 h'], [1440, '1 día'], [2880, '2 días'], [4320, '3 días']]
const AVISOS_POSIBLES = [30, 14, 7, 3, 1, 0]
const etiquetaAviso = (d: number) => d === 0 ? 'El día' : d === 1 ? '1 día antes' : `${d} días antes`
const enDias = (d: number) => d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `En ${d} días`

type Hoja =
  | { tipo: 'plan'; plan: Plan }
  | { tipo: 'registro'; plan: Plan | null }
  | { tipo: 'panorama'; p: Panorama | null }
  | { tipo: 'fecha'; f: FechaClave | null }
  | { tipo: 'ajustes' }
  | { tipo: 'gusto'; g: Gusto }
  | null

export function Pololeo({ polo, ahora }: { polo: Datos; ahora: Date }) {
  const [hoja, setHoja] = useState<Hoja>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [historial, setHistorial] = useState(false)
  const [banco, setBanco] = useState(false)
  const hacer = async (f: () => Promise<string | null>) => {
    setOcupado(true)
    const e = await f()
    setOcupado(false); setError(e)
    return e
  }

  const hoy = diaLocal(ahora)
  const res = useMemo(() => resumen(polo.planes, ahora), [polo.planes, ahora])
  const sugerencia = [...polo.planes].filter(p => p.estado === 'sugerido').sort((a, b) => b.creado_en.localeCompare(a.creado_en))[0]
  const agenda = polo.planes.filter(p => p.estado === 'planificado' || p.estado === 'confirmado')
    .sort((a, b) => (a.inicio ?? '9').localeCompare(b.inicio ?? '9'))
  const hechos = polo.planes.filter(p => p.estado === 'realizado')
    .sort((a, b) => (b.realizado_en ?? '').localeCompare(a.realizado_en ?? ''))
  const fechas = polo.fechas.map(f => ({ f, o: proximaOcurrencia(f, hoy) }))
    .filter(x => x.o).sort((a, b) => a.o!.dias - b.o!.dias)
  const activos = polo.panoramas.filter(p => !p.archivado)
  const calendario = Boolean(polo.ajustes.calendario_url && polo.ajustes.calendario_clave)

  if (polo.cargando) return <div className="centro-chico"><div className="spinner" aria-label="Cargando" /></div>
  if (!polo.disponible) return <div className="vacio"><Icono n="corazon" /><p>Pololeo estará disponible cuando se actualice la base de datos.</p></div>

  /** Abre la hoja para planificar algo nuevo (un panorama del banco o algo que ella quiere). */
  const planificarDesde = (o: Pick<Plan, 'panorama_id' | 'gusto_id' | 'titulo' | 'categoria' | 'notas'>) => setHoja({ tipo: 'plan', plan: {
    ...o, id: 0, estado: 'planificado', automatica: false, inicio: null, duracion_min: null, lugar: null, evento_id: null,
    gasto: null, nota: null, comentario: null, repetir: null, creado_en: new Date().toISOString(), realizado_en: null,
  } })
  const planificar = (p: Panorama) => planificarDesde({ panorama_id: p.id, gusto_id: null, titulo: p.titulo, categoria: p.categoria, notas: p.notas })
  const planificarGusto = (g: Gusto) => planificarDesde({ panorama_id: null, gusto_id: g.id, titulo: g.texto, categoria: g.categoria, notas: null })

  return (
    <>
      <section className="hero pololeo-hero">
        <div className="hero-fila">
          <div>
            <div className="hero-etiqueta">Último panorama</div>
            <div className="hero-numero">{res.diasDesdeUltimo === null ? '—' : res.diasDesdeUltimo === 0 ? 'Hoy' : res.diasDesdeUltimo}</div>
            {res.diasDesdeUltimo !== null && res.diasDesdeUltimo > 0 && <div className="hero-etiqueta">{res.diasDesdeUltimo === 1 ? 'día atrás' : 'días atrás'}</div>}
          </div>
          <div className="pololeo-cifras">
            <span><strong>{res.esteMes}</strong> este mes</span>
            {res.notaPromedio !== null && <span><strong>{res.notaPromedio}</strong> ★ promedio</span>}
          </div>
        </div>
      </section>

      {sugerencia
        ? (
          <section className="sugerencia">
            <span className="sugerencia-etiqueta"><Icono n="corazon" /> {sugerencia.gusto_id ? 'Ella lo mencionó' : 'Te sugiero'}</span>
            <strong className="sugerencia-titulo">{EMOJI_CATEGORIA[sugerencia.categoria]} {sugerencia.titulo}</strong>
            <span className="tarea-meta">{sugerencia.gusto_id
              ? `${NOMBRE_CATEGORIA[sugerencia.categoria]} · lo anotaste ${haceCuanto(polo.gustos.find(g => g.id === sugerencia.gusto_id)?.creado_en, ahora)}`
              : metaPanorama(polo.panoramas.find(p => p.id === sugerencia.panorama_id), sugerencia.categoria)}</span>
            <div className="sugerencia-acciones">
              <button className="boton texto chico" disabled={ocupado} onClick={() => void hacer(() => polo.actualizarPlan(sugerencia.id, { estado: 'descartado' }))}>Ahora no</button>
              <button className="boton tonal chico" disabled={ocupado} onClick={() => void hacer(polo.sugerir)}><Icono n="azar" /> Otra</button>
              <button className="boton lleno chico" disabled={ocupado} onClick={() => setHoja({ tipo: 'plan', plan: sugerencia })}>Planificar</button>
            </div>
          </section>
        )
        : <button className="boton tonal ancho" disabled={ocupado || activos.length === 0} onClick={() => void hacer(polo.sugerir)}><Icono n="azar" /> Sugiéreme un panorama</button>}

      <section className="grupo">
        <h2>Agenda</h2>
        {agenda.length === 0
          ? <p className="nota">Nada planificado. Elige una sugerencia o un panorama del banco.</p>
          : <div className="tarjetas">{agenda.map(p => {
            const pasado = p.inicio !== null && Date.parse(p.inicio) < ahora.getTime()
            return (
              <div key={p.id} className="tarea plan">
                <span className="plan-emoji" aria-hidden="true">{EMOJI_CATEGORIA[p.categoria]}</span>
                <button className="tarea-texto" onClick={() => setHoja({ tipo: 'plan', plan: p })}>
                  <span className="tarea-nombre">{p.titulo}</span>
                  <span className="tarea-meta">{p.inicio ? fmtCuando.format(new Date(p.inicio)) : 'Sin fecha'}{p.lugar ? ` · ${p.lugar}` : ''}</span>
                  <span className={`estado-plan ${p.estado}`}>
                    {p.estado === 'confirmado' ? (p.evento_id ? <><Icono n="calendario" /> {p.invitada ? 'En tu calendario · invitación enviada' : 'En tu calendario'}</> : <><Icono n="check" /> Confirmado</>) : 'Por confirmar'}
                  </span>
                  {p.estado === 'confirmado' && !p.evento_id && p.inicio && calendario && (
                    <span className="enlace-calendario" role="button" onClick={e => { e.stopPropagation(); void hacer(() => polo.editarPlan(p, {})) }}>Agendar en Google Calendar</span>
                  )}
                  {p.estado === 'confirmado' && !p.evento_id && p.inicio && !calendario && (
                    <a className="enlace-calendario" href={enlaceGoogleCalendar(p)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>Agregar a Google Calendar</a>
                  )}
                </button>
                {p.estado === 'planificado' && !pasado
                  ? <button className="boton lleno chico" disabled={ocupado || !p.inicio} onClick={() => void hacer(async () => (await polo.confirmar(p)).error)}>Confirmar</button>
                  : <button className="boton contorno chico" disabled={ocupado} onClick={() => setHoja({ tipo: 'registro', plan: p })}>Lo hicimos</button>}
              </div>
            )
          })}</div>}
      </section>

      <section className="grupo">
        <h2>Fechas clave <button className="boton texto chico" onClick={() => setHoja({ tipo: 'fecha', f: null })}><Icono n="mas" /> Fecha</button></h2>
        {fechas.length === 0
          ? <p className="nota">Agrega aniversario, cumpleaños y otras fechas para recibir avisos con tiempo.</p>
          : <div className="tarjetas">{fechas.map(({ f, o }) => (
            <button key={f.id} className={`tarea compacta fecha-clave${o!.dias <= 3 ? ' cerca' : ''}`} onClick={() => setHoja({ tipo: 'fecha', f })}>
              <span className="fecha-dias"><strong>{o!.dias}</strong><small>{o!.dias === 1 ? 'día' : 'días'}</small></span>
              <span className="tarea-texto">
                <span className="tarea-nombre">{f.nombre}{o!.anos ? ` · ${o!.anos} ${o!.anos === 1 ? 'año' : 'años'}` : ''}</span>
                <span className="tarea-meta">{enDias(o!.dias)} · {fmtDiaUTC.format(new Date(o!.dia + 'T12:00:00Z'))}</span>
              </span>
            </button>
          ))}</div>}
      </section>

      <SeccionGustos polo={polo} ahora={ahora} editar={g => setHoja({ tipo: 'gusto', g })} planificar={planificarGusto} />

      <section className="semana">
        <button className="semana-cabeza" onClick={() => setHistorial(!historial)}>
          <span className="tarea-texto"><span className="tarea-nombre">Registro</span><span className="tarea-meta">{hechos.length} {hechos.length === 1 ? 'panorama realizado' : 'panoramas realizados'}</span></span>
          <span className={`flecha${historial ? ' abierta' : ''}`}><Icono n="abajo" /></span>
        </button>
        {historial && (
          <ul className="detalle registro">
            {hechos.map(p => (
              <li key={p.id} onClick={() => setHoja({ tipo: 'registro', plan: p })}>
                <span className="plan-emoji" aria-hidden="true">{EMOJI_CATEGORIA[p.categoria]}</span>
                <span className="registro-texto">
                  <span>{p.titulo}</span>
                  <small>{p.realizado_en ? fmtDia.format(new Date(p.realizado_en)) : ''}{p.repetir === false ? ' · no repetir' : ''}</small>
                  {p.comentario && <small className="registro-comentario">{p.comentario}</small>}
                </span>
                {p.nota !== null && <span className="registro-nota">{p.nota}<Icono n="estrella" /></span>}
              </li>
            ))}
            <li><button className="boton texto chico" onClick={() => setHoja({ tipo: 'registro', plan: null })}><Icono n="mas" /> Registrar algo que ya hicimos</button></li>
          </ul>
        )}
      </section>

      <section className="semana">
        <button className="semana-cabeza" onClick={() => setBanco(!banco)}>
          <span className="tarea-texto"><span className="tarea-nombre">Banco de panoramas</span><span className="tarea-meta">{activos.length} {activos.length === 1 ? 'idea' : 'ideas'} para sugerir</span></span>
          <span className={`flecha${banco ? ' abierta' : ''}`}><Icono n="abajo" /></span>
        </button>
        {banco && (
          <div className="detalle banco">
            {CATEGORIAS.map(c => {
              const ps = activos.filter(p => p.categoria === c)
              if (ps.length === 0) return null
              return (
                <div key={c} className="banco-grupo">
                  <h3>{EMOJI_CATEGORIA[c]} {NOMBRE_CATEGORIA[c]}</h3>
                  {ps.map(p => (
                    <div key={p.id} className="banco-fila">
                      <button className="tarea-texto" onClick={() => setHoja({ tipo: 'panorama', p })}>
                        <span>{p.titulo}</span>
                        {p.notas && <small>{p.notas}</small>}
                      </button>
                      <button className="boton texto chico" onClick={() => planificar(p)}>Planificar</button>
                    </div>
                  ))}
                </div>
              )
            })}
            <button className="boton texto chico" onClick={() => setHoja({ tipo: 'panorama', p: null })}><Icono n="mas" /> Nuevo panorama</button>
          </div>
        )}
      </section>

      <button className="opcion ajustes-pololeo" onClick={() => setHoja({ tipo: 'ajustes' })}>
        <Icono n="ajustes" /> <span>Sugerencias y Google Calendar</span>
        <small>{polo.ajustes.sugerencias ? `Cada ${polo.ajustes.cada_semanas === 1 ? 'semana' : `${polo.ajustes.cada_semanas} semanas`}` : 'Sin sugerencias'} · {calendario ? 'Calendario conectado' : 'Calendario sin conectar'}</small>
      </button>

      {(error || polo.error) && <p className="error flotante" onClick={() => { setError(null); polo.limpiarError() }}>{error ?? polo.error}</p>}

      {hoja?.tipo === 'plan' && <HojaPlan plan={hoja.plan} polo={polo} calendario={calendario} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'registro' && <HojaRegistro plan={hoja.plan} polo={polo} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'panorama' && <HojaPanorama p={hoja.p} polo={polo} cerrar={() => setHoja(null)} planificar={p => planificar(p)} />}
      {hoja?.tipo === 'fecha' && <HojaFecha f={hoja.f} polo={polo} cerrar={() => setHoja(null)} />}
      {hoja?.tipo === 'gusto' && <HojaGusto g={hoja.g} polo={polo} cerrar={() => setHoja(null)} planificar={g => planificarGusto(g)} />}
      {hoja?.tipo === 'ajustes' && <HojaAjustes ajustes={polo.ajustes} polo={polo} cerrar={() => setHoja(null)} />}
    </>
  )
}

function metaPanorama(p: Panorama | undefined, c: Categoria) {
  return [NOMBRE_CATEGORIA[c], p?.notas ?? ''].filter(Boolean).join(' · ')
}

function ChipsCategoria({ valor, cambiar }: { valor: Categoria; cambiar: (c: Categoria) => void }) {
  return (
    <div className="campo">
      <span>Categoría</span>
      <div className="chips envolver">
        {CATEGORIAS.map(c => (
          <button type="button" key={c} className={`chip${valor === c ? ' sel' : ''}`} onClick={() => cambiar(c)}>{EMOJI_CATEGORIA[c]} {NOMBRE_CATEGORIA[c]}</button>
        ))}
      </div>
    </div>
  )
}

/* ---------- Planificar / editar un plan ---------- */

function HojaPlan({ plan, polo, calendario, cerrar }: { plan: Plan; polo: Datos; calendario: boolean; cerrar: () => void }) {
  const partes = plan.inicio ? partesDe(plan.inicio) : null
  const [titulo, setTitulo] = useState(plan.titulo)
  const [dia, setDia] = useState(partes?.dia ?? '')
  const [hora, setHora] = useState(partes?.hora ?? '20:00')
  const [duracion, setDuracion] = useState(plan.duracion_min ?? (plan.categoria === 'viaje' ? 2880 : DURACION_POR_DEFECTO))
  const [lugar, setLugar] = useState(plan.lugar ?? '')
  const [notas, setNotas] = useState(plan.notas ?? '')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const nuevo = plan.id === 0

  const guardar = async (confirmar: boolean) => {
    if (!titulo.trim()) return setError('Falta el título.')
    if (confirmar && !dia) return setError('Para confirmar, elige el día.')
    setOcupado(true)
    const cambios: Partial<Plan> = {
      titulo: titulo.trim(), inicio: dia ? instanteDe(dia, hora || '20:00').toISOString() : null, duracion_min: duracion,
      lugar: lugar.trim() || null, notas: notas.trim() || null,
      estado: plan.estado === 'sugerido' || nuevo ? 'planificado' : plan.estado,
    }
    let e: string | null
    let p: Plan = { ...plan, ...cambios }
    if (nuevo) {
      const r = await polo.insertarPlan({ panorama_id: plan.panorama_id, gusto_id: plan.gusto_id, titulo: p.titulo, categoria: p.categoria, estado: 'planificado',
        inicio: p.inicio, duracion_min: p.duracion_min, lugar: p.lugar, notas: p.notas })
      e = r.error
      if (r.plan) p = r.plan
    } else e = await polo.editarPlan(plan, cambios)
    if (!e && confirmar) e = (await polo.confirmar(p)).error
    setOcupado(false)
    if (e) return setError(e)
    cerrar()
  }
  const cancelar = async () => {
    setOcupado(true)
    const e = await polo.cancelar(plan)
    setOcupado(false)
    if (e) return setError(e)
    cerrar()
  }

  return (
    <HojaInferior titulo={plan.estado === 'confirmado' ? 'Plan confirmado' : 'Planificar'} cerrar={cerrar}>
      <form className="formulario" onSubmit={(e: FormEvent) => { e.preventDefault(); void guardar(false) }}>
        <Campo etiqueta="Panorama"><input value={titulo} onChange={e => setTitulo(e.target.value)} maxLength={200} required /></Campo>
        <div className="fila-campos">
          <Campo etiqueta="Día"><input type="date" value={dia} onChange={e => setDia(e.target.value)} /></Campo>
          <Campo etiqueta="Hora"><input type="time" value={hora} onChange={e => setHora(e.target.value)} /></Campo>
        </div>
        <div className="campo">
          <span>Duración</span>
          <div className="chips envolver">
            {DURACIONES.map(([m, t]) => <button type="button" key={m} className={`chip${duracion === m ? ' sel' : ''}`} onClick={() => setDuracion(m)}>{t}</button>)}
          </div>
        </div>
        <Campo etiqueta="Lugar (opcional)"><input value={lugar} onChange={e => setLugar(e.target.value)} placeholder="Restaurante, dirección…" /></Campo>
        <Campo etiqueta="Notas (opcional)"><textarea rows={2} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Reserva, qué llevar…" /></Campo>
        {error && <p className="error">{error}</p>}
        {plan.estado !== 'confirmado' && (
          <button type="button" className="boton lleno ancho" disabled={ocupado} onClick={() => void guardar(true)}>
            <Icono n="calendario" /> {calendario ? 'Confirmar y agendar' : 'Confirmar'}
          </button>
        )}
        <button type="submit" className={`boton ancho ${plan.estado === 'confirmado' ? 'lleno' : 'tonal'}`} disabled={ocupado}>
          {plan.estado === 'confirmado' ? (calendario ? (plan.evento_id ? 'Guardar y mover en el calendario' : 'Guardar y agendar en el calendario') : 'Guardar') : 'Guardar sin confirmar'}
        </button>
        {!calendario && plan.estado !== 'confirmado' && <p className="nota">Conecta Google Calendar en “Sugerencias y Google Calendar” para que se agende solo.</p>}
        {!nuevo && plan.estado !== 'sugerido' && <button type="button" className="boton texto peligro ancho" disabled={ocupado} onClick={() => void cancelar()}>Cancelar plan</button>}
      </form>
    </HojaInferior>
  )
}

/* ---------- Registro de lo realizado ---------- */

function HojaRegistro({ plan, polo, cerrar }: { plan: Plan | null; polo: Datos; cerrar: () => void }) {
  const [titulo, setTitulo] = useState(plan?.titulo ?? '')
  const [categoria, setCategoria] = useState<Categoria>(plan?.categoria ?? 'comida')
  const [dia, setDia] = useState(() => diaLocal(new Date(plan?.realizado_en ?? (plan?.inicio && Date.parse(plan.inicio) < Date.now() ? plan.inicio : Date.now()))))
  const [nota, setNota] = useState<number | null>(plan?.nota ?? null)
  const [comentario, setComentario] = useState(plan?.comentario ?? '')
  const [repetir, setRepetir] = useState<boolean | null>(plan?.repetir ?? null)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return setError('Falta el título.')
    const hora = plan?.inicio ? partesDe(plan.inicio).hora : '20:00'
    const err = await polo.realizar(plan, {
      titulo: titulo.trim(), categoria, realizado_en: instanteDe(dia, hora).toISOString(),
      nota, comentario: comentario.trim() || null, repetir,
    })
    if (err) return setError(err)
    cerrar()
  }

  return (
    <HojaInferior titulo={plan?.estado === 'realizado' ? 'Registro' : '¿Cómo les fue?'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        {plan ? <p className="secundario"><b>{EMOJI_CATEGORIA[plan.categoria]} {plan.titulo}</b></p> : (
          <>
            <Campo etiqueta="¿Qué hicieron?"><input value={titulo} onChange={e => setTitulo(e.target.value)} maxLength={200} required /></Campo>
            <ChipsCategoria valor={categoria} cambiar={setCategoria} />
          </>
        )}
        <Campo etiqueta="Día"><input type="date" value={dia} onChange={e => setDia(e.target.value)} required /></Campo>
        <div className="campo">
          <span>¿Qué tal estuvo?</span>
          <div className="estrellas">
            {[1, 2, 3, 4, 5].map(n => (
              <button type="button" key={n} className={nota !== null && n <= nota ? 'llena' : ''} aria-label={`${n} de 5`} onClick={() => setNota(nota === n ? null : n)}><Icono n="estrella" /></button>
            ))}
          </div>
        </div>
        <Campo etiqueta="Comentario (opcional)"><textarea rows={2} value={comentario} onChange={e => setComentario(e.target.value)} placeholder="Qué le gustó, qué mejorar…" /></Campo>
        <div className="campo">
          <span>¿Repetirlo?</span>
          <div className="chips">
            <button type="button" className={`chip${repetir === true ? ' sel' : ''}`} onClick={() => setRepetir(repetir === true ? null : true)}>Sí</button>
            <button type="button" className={`chip${repetir === false ? ' sel' : ''}`} onClick={() => setRepetir(repetir === false ? null : false)}>No</button>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
      </form>
    </HojaInferior>
  )
}

/* ---------- Banco de panoramas ---------- */

function HojaPanorama({ p, polo, cerrar, planificar }: { p: Panorama | null; polo: Datos; cerrar: () => void; planificar: (p: Panorama) => void }) {
  const [titulo, setTitulo] = useState(p?.titulo ?? '')
  const [categoria, setCategoria] = useState<Categoria>(p?.categoria ?? 'comida')
  const [notas, setNotas] = useState(p?.notas ?? '')
  const [error, setError] = useState<string | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const err = await polo.guardarPanorama({ id: p?.id, titulo, categoria, notas })
    if (err) return setError(err)
    cerrar()
  }
  const archivar = async () => {
    if (!p) return
    const err = await polo.guardarPanorama({ ...p, archivado: true })
    if (err) return setError(err)
    cerrar()
  }
  return (
    <HojaInferior titulo={p ? 'Panorama' : 'Nuevo panorama'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Panorama"><input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej.: Cena en el restaurante peruano" maxLength={200} required /></Campo>
        <ChipsCategoria valor={categoria} cambiar={setCategoria} />
        <Campo etiqueta="Notas (opcional)"><textarea rows={2} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Dónde, qué le gusta, link…" /></Campo>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
        {p && <button type="button" className="boton tonal ancho" onClick={() => planificar(p)}>Planificar ahora</button>}
        {p && <button type="button" className="boton texto peligro ancho" onClick={() => void archivar()}>Quitar del banco</button>}
      </form>
    </HojaInferior>
  )
}

/* ---------- Fechas clave ---------- */

function HojaFecha({ f, polo, cerrar }: { f: FechaClave | null; polo: Datos; cerrar: () => void }) {
  const [nombre, setNombre] = useState(f?.nombre ?? '')
  const [fecha, setFecha] = useState(f?.fecha ?? '')
  const [anual, setAnual] = useState(f?.anual ?? true)
  const [avisos, setAvisos] = useState<number[]>(f?.avisos ?? [14, 3, 0])
  const [error, setError] = useState<string | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const err = await polo.guardarFecha({ id: f?.id, nombre, fecha, anual, avisos: [...avisos].sort((a, b) => b - a) })
    if (err) return setError(err)
    cerrar()
  }
  const borrar = async () => {
    if (!f) return
    const err = await polo.borrarFecha(f.id)
    if (err) return setError(err)
    cerrar()
  }
  return (
    <HojaInferior titulo={f ? 'Fecha clave' : 'Nueva fecha clave'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Nombre"><input value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej.: Aniversario" maxLength={120} required /></Campo>
        <Campo etiqueta={anual ? 'Fecha (el año original cuenta los años)' : 'Fecha'}><input type="date" value={fecha} onChange={e => setFecha(e.target.value)} required /></Campo>
        <div className="chips">
          <button type="button" className={`chip${anual ? ' sel' : ''}`} onClick={() => setAnual(true)}>Cada año</button>
          <button type="button" className={`chip${!anual ? ' sel' : ''}`} onClick={() => setAnual(false)}>Una vez</button>
        </div>
        <div className="campo">
          <span>Avisarme</span>
          <div className="chips envolver">
            {AVISOS_POSIBLES.map(d => (
              <button type="button" key={d} className={`chip${avisos.includes(d) ? ' sel' : ''}`}
                onClick={() => setAvisos(avisos.includes(d) ? avisos.filter(x => x !== d) : [...avisos, d])}>{etiquetaAviso(d)}</button>
            ))}
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
        {f && <button type="button" className="boton texto peligro ancho" onClick={() => void borrar()}>Eliminar fecha</button>}
      </form>
    </HojaInferior>
  )
}

/* ---------- Ajustes: sugerencias y Google Calendar ---------- */

function HojaAjustes({ ajustes, polo, cerrar }: { ajustes: AjustesPololeo; polo: Datos; cerrar: () => void }) {
  const [url, setUrl] = useState(ajustes.calendario_url ?? '')
  const [estado, setEstado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [probando, setProbando] = useState(false)
  const guardar = async (c: Partial<AjustesPololeo>) => setError(await polo.guardarAjustes(c))

  const copiarScript = async () => {
    const clave = ajustes.calendario_clave ?? nuevaClave()
    if (!ajustes.calendario_clave) { const e = await polo.guardarAjustes({ calendario_clave: clave }); if (e) return setError(e) }
    try {
      await navigator.clipboard.writeText(scriptConClave(clave))
      setEstado('Script copiado. Pégalo en script.google.com.')
    } catch { setError('No se pudo copiar. Intenta de nuevo.') }
  }
  const conectar = async () => {
    const u = url.trim()
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) return setError('La URL debe ser la de la aplicación web: https://script.google.com/…/exec')
    if (!ajustes.calendario_clave) return setError('Primero copia el script (paso 1).')
    setProbando(true); setError(null); setEstado(null)
    const e = await probar({ url: u, clave: ajustes.calendario_clave })
    setProbando(false)
    if (e) return setError(e)
    const e2 = await polo.guardarAjustes({ calendario_url: u })
    if (e2) return setError(e2)
    setEstado('¡Conectado! Los panoramas que confirmes se agendarán solos.')
  }

  return (
    <HojaInferior titulo="Sugerencias y calendario" cerrar={cerrar}>
      <div className="formulario">
        <div className="campo">
          <span>Sugerencias automáticas</span>
          <div className="chips">
            <button type="button" className={`chip${ajustes.sugerencias ? ' sel' : ''}`} onClick={() => void guardar({ sugerencias: true })}>Activadas</button>
            <button type="button" className={`chip${!ajustes.sugerencias ? ' sel' : ''}`} onClick={() => void guardar({ sugerencias: false })}>Desactivadas</button>
          </div>
        </div>
        {ajustes.sugerencias && (
          <>
            <div className="campo">
              <span>Cada</span>
              <div className="chips envolver">
                {[1, 2, 3, 4].map(n => <button type="button" key={n} className={`chip${ajustes.cada_semanas === n ? ' sel' : ''}`} onClick={() => void guardar({ cada_semanas: n })}>{n === 1 ? '1 semana' : `${n} semanas`}</button>)}
              </div>
            </div>
            <div className="fila-campos">
              <Campo etiqueta="Día">
                <select value={ajustes.dia_semana} onChange={e => void guardar({ dia_semana: Number(e.target.value) })}>
                  {DIAS_SEMANA.map((d, i) => <option key={i} value={i}>{d}</option>)}
                </select>
              </Campo>
              <Campo etiqueta="Hora">
                <select value={ajustes.hora} onChange={e => void guardar({ hora: Number(e.target.value) })}>
                  {Array.from({ length: 16 }, (_, i) => i + 7).map(h => <option key={h} value={h}>{h}:00</option>)}
                </select>
              </Campo>
            </div>
          </>
        )}
        <Campo etiqueta="Hora de los avisos de fechas clave">
          <select value={ajustes.hora_fechas} onChange={e => void guardar({ hora_fechas: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, i) => i + 7).map(h => <option key={h} value={h}>{h}:00</option>)}
          </select>
        </Campo>
        <p className="nota">Los avisos llegan a este teléfono si tiene activados los recordatorios (menú Perfil).</p>

        <h3 className="subtitulo-hoja"><Icono n="calendario" /> Google Calendar</h3>
        <ol className="pasos">
          <li>
            <button type="button" className="boton tonal chico" onClick={() => void copiarScript()}><Icono n="copiar" /> Copiar script</button>
          </li>
          <li>En <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">script.google.com</a> (con tu cuenta de Google), crea un proyecto, borra lo que trae y pega el script.</li>
          <li><b>Implementar → Nueva implementación → Aplicación web</b>. Ejecutar como: <b>Yo</b>. Acceso: <b>Cualquier usuario</b>. Autoriza el acceso a tu calendario.</li>
          <li>Copia la URL de la aplicación web y pégala aquí:</li>
        </ol>
        <Campo etiqueta="URL de la aplicación web"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" inputMode="url" /></Campo>
        <button type="button" className="boton lleno ancho" disabled={probando || !url.trim()} onClick={() => void conectar()}>{probando ? 'Probando…' : ajustes.calendario_url ? 'Probar y guardar de nuevo' : 'Probar y conectar'}</button>
        {ajustes.calendario_url && <button type="button" className="boton texto peligro ancho" onClick={() => { setUrl(''); void guardar({ calendario_url: null }) }}>Desconectar calendario</button>}
        {estado && <p className="secundario">{estado}</p>}
        {error && <p className="error">{error}</p>}
      </div>
    </HojaInferior>
  )
}

/* ---------- Lo que le gusta ---------- */

const DIA_MS = 86400000
function haceCuanto(iso: string | undefined, ahora: Date) {
  if (!iso) return ''
  const d = Math.floor((ahora.getTime() - Date.parse(iso)) / DIA_MS)
  if (d <= 0) return 'hoy'
  if (d === 1) return 'ayer'
  if (d < 14) return `hace ${d} días`
  if (d < 60) return `hace ${Math.floor(d / 7)} semanas`
  return `hace ${Math.floor(d / 30)} meses`
}
const AYUDA_TIPO: Record<TipoGusto, string> = {
  quiere: 'Algo que mencionó que quiere hacer, probar o tener',
  le_gusta: 'Flores, comida, música, colores…',
  no_le_gusta: 'Lo que conviene evitar',
  dato: 'Tallas, alergias, datos útiles',
}

function SeccionGustos({ polo, ahora, editar, planificar }: { polo: Datos; ahora: Date; editar: (g: Gusto) => void; planificar: (g: Gusto) => void }) {
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<TipoGusto>('quiere')
  const [verListos, setVerListos] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const agregar = async (e: FormEvent) => {
    e.preventDefault()
    if (!texto.trim()) return
    const err = await polo.guardarGusto({ texto, tipo, categoria: 'regalo' })
    setError(err)
    if (!err) setTexto('')
  }
  const enCurso = new Set(polo.planes.filter(p => p.estado === 'planificado' || p.estado === 'confirmado').map(p => p.gusto_id))
  const pendientes = polo.gustos.filter(g => g.tipo === 'quiere' && !g.listo_en).sort((a, b) => a.creado_en.localeCompare(b.creado_en))
  const listos = polo.gustos.filter(g => g.tipo === 'quiere' && g.listo_en).sort((a, b) => b.listo_en!.localeCompare(a.listo_en!))

  return (
    <section className="grupo gustos">
      <h2>Lo que le gusta</h2>
      <form className="gusto-nuevo" onSubmit={agregar}>
        <div className="chips envolver">
          {TIPOS_GUSTO.map(t => (
            <button type="button" key={t} className={`chip chico${tipo === t ? ' sel' : ''}`} onClick={() => setTipo(t)}>{EMOJI_TIPO_GUSTO[t]} {NOMBRE_TIPO_GUSTO[t]}</button>
          ))}
        </div>
        <div className="agregar-peli">
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder={AYUDA_TIPO[tipo]} aria-label="Anotar algo sobre ella" maxLength={300} enterKeyHint="done" />
          <button type="submit" className="enviar" aria-label="Anotar" disabled={!texto.trim()}><Icono n="mas" /></button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>

      {polo.gustos.length === 0 && <p className="nota">Anota aquí lo que ella menciona: un lugar que quiere conocer, algo que vio, sus flores favoritas. Lo que quiere te lo sugiero más adelante.</p>}

      {pendientes.length > 0 && (
        <div className="gustos-grupo">
          <h3>{EMOJI_TIPO_GUSTO.quiere} Quiere</h3>
          {pendientes.map(g => (
            <div key={g.id} className="banco-fila">
              <button className="check-gusto" aria-label={`Marcar listo: ${g.texto}`} onClick={() => void polo.marcarGusto(g.id, true)}><Icono n="check" /></button>
              <button className="tarea-texto" onClick={() => editar(g)}>
                <span>{g.texto}</span>
                <small>{EMOJI_CATEGORIA[g.categoria]} {haceCuanto(g.creado_en, ahora)}{enCurso.has(g.id) ? ' · planificado' : ''}</small>
              </button>
              {!enCurso.has(g.id) && <button className="boton texto chico" onClick={() => planificar(g)}>Planificar</button>}
            </div>
          ))}
        </div>
      )}

      {(['le_gusta', 'no_le_gusta', 'dato'] as const).map(t => {
        const gs = polo.gustos.filter(g => g.tipo === t)
        if (gs.length === 0) return null
        return (
          <div key={t} className="gustos-grupo">
            <h3>{EMOJI_TIPO_GUSTO[t]} {NOMBRE_TIPO_GUSTO[t]}</h3>
            <div className="gustos-chips">
              {gs.map(g => <button key={g.id} className={`gusto-chip ${t}`} onClick={() => editar(g)}>{g.texto}</button>)}
            </div>
          </div>
        )
      })}

      {listos.length > 0 && (
        <div className="gustos-grupo">
          <button className="boton texto chico" onClick={() => setVerListos(!verListos)}>{verListos ? 'Ocultar' : 'Ver'} lo ya cumplido ({listos.length})</button>
          {verListos && listos.map(g => (
            <div key={g.id} className="banco-fila cumplido">
              <button className="check-gusto marcado" aria-label={`Volver a pendiente: ${g.texto}`} onClick={() => void polo.marcarGusto(g.id, false)}><Icono n="check" /></button>
              <button className="tarea-texto" onClick={() => editar(g)}><span>{g.texto}</span><small>Cumplido {haceCuanto(g.listo_en!, ahora)}</small></button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function HojaGusto({ g, polo, cerrar, planificar }: { g: Gusto; polo: Datos; cerrar: () => void; planificar: (g: Gusto) => void }) {
  const [texto, setTexto] = useState(g.texto)
  const [tipo, setTipo] = useState<TipoGusto>(g.tipo)
  const [categoria, setCategoria] = useState<Categoria>(g.categoria)
  const [error, setError] = useState<string | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const err = await polo.guardarGusto({ id: g.id, texto, tipo, categoria })
    if (err) return setError(err)
    cerrar()
  }
  const borrar = async () => {
    const err = await polo.borrarGusto(g.id)
    if (err) return setError(err)
    cerrar()
  }
  return (
    <HojaInferior titulo="Lo que le gusta" cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        <Campo etiqueta="Nota"><textarea rows={2} value={texto} onChange={e => setTexto(e.target.value)} maxLength={300} required /></Campo>
        <div className="campo">
          <span>Tipo</span>
          <div className="chips envolver">
            {TIPOS_GUSTO.map(t => <button type="button" key={t} className={`chip${tipo === t ? ' sel' : ''}`} onClick={() => setTipo(t)}>{EMOJI_TIPO_GUSTO[t]} {NOMBRE_TIPO_GUSTO[t]}</button>)}
          </div>
        </div>
        {tipo === 'quiere' && <ChipsCategoria valor={categoria} cambiar={setCategoria} />}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho">Guardar</button>
        {tipo === 'quiere' && !g.listo_en && <button type="button" className="boton tonal ancho" onClick={() => planificar({ ...g, texto, categoria })}>Planificar ahora</button>}
        <button type="button" className="boton texto peligro ancho" onClick={() => void borrar()}>Eliminar</button>
      </form>
    </HojaInferior>
  )
}

/* ---------- Invitarla a un evento (desde el chat) ---------- */

/** Hoja del chat para crear un evento e invitarla. Carga Pololeo solo mientras está abierta. */
export function HojaInvitar({ perfilId, nombre, cerrar, enviarInvitacion }: {
  perfilId: number; nombre: string; cerrar: () => void; enviarInvitacion: (i: Invitacion) => Promise<string | null>
}) {
  const polo = usePololeo(perfilId)
  if (polo.cargando) return <HojaInferior titulo={`Invitar a ${nombre}`} cerrar={cerrar}><div className="centro-chico"><div className="spinner" aria-label="Cargando" /></div></HojaInferior>
  return <FormInvitar polo={polo} nombre={nombre} cerrar={cerrar} enviarInvitacion={enviarInvitacion} />
}

const correoValido = (c: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c)

function FormInvitar({ polo, nombre, cerrar, enviarInvitacion }: { polo: Datos; nombre: string; cerrar: () => void; enviarInvitacion: (i: Invitacion) => Promise<string | null> }) {
  const conectado = DEMO || Boolean(polo.ajustes.calendario_url)
  const [formato, setFormato] = useState<Formato>('romantica')
  const [personaje, setPersonaje] = useState<string | null | undefined>(undefined)
  const [titulo, setTitulo] = useState('')
  const [categoria, setCategoria] = useState<Categoria>('salida')
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState('20:00')
  const [duracion, setDuracion] = useState(DURACION_POR_DEFECTO)
  const [lugar, setLugar] = useState('')
  const [notas, setNotas] = useState('')
  const [correo, setCorreo] = useState(polo.ajustes.invitado_correo ?? '')
  const [google, setGoogle] = useState(conectado)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const invitar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || !dia) return setError('Falta qué y cuándo.')
    const c = correo.trim().toLowerCase()
    if (google && !correoValido(c)) return setError(`Revisa el correo de ${nombre}.`)
    setEnviando(true); setError(null)
    const inicio = instanteDe(dia, hora || '20:00').toISOString()
    const datos = { titulo: titulo.trim(), inicio, duracion_min: duracion, lugar: lugar.trim() || null, notas: notas.trim() || null }
    let plan_id: number | null = null
    if (google) {
      const r = await polo.invitar({ ...datos, categoria }, c)
      if (r.error) { setEnviando(false); return setError(r.error) }
      plan_id = r.plan?.id ?? null
    }
    const err = await enviarInvitacion({ formato, ...(personaje === undefined ? {} : { personaje }), titulo: datos.titulo, inicio, duracion_min: duracion, lugar: datos.lugar, mensaje: datos.notas, estado: 'pendiente', plan_id, google })
    setEnviando(false)
    if (err) return setError(google ? `El evento quedó en Google Calendar, pero no se pudo enviar la invitación al chat: ${err}` : err)
    cerrar()
  }

  return (
    <HojaInferior titulo={`Invitar a ${nombre}`} cerrar={cerrar}>
      <form className="formulario" onSubmit={invitar}>
        <ElegirFormato valor={formato} cambiar={setFormato} />
        <ElegirPersonaje formato={formato} valor={personaje} cambiar={setPersonaje} />
        <Campo etiqueta="¿A qué?"><input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej.: Cena para dos" maxLength={120} required /></Campo>
        <div className="fila-campos">
          <Campo etiqueta="Día"><input type="date" value={dia} onChange={e => setDia(e.target.value)} required /></Campo>
          <Campo etiqueta="Hora"><input type="time" value={hora} onChange={e => setHora(e.target.value)} /></Campo>
        </div>
        <div className="campo">
          <span>Duración</span>
          <div className="chips envolver">
            {DURACIONES.map(([m, t]) => <button type="button" key={m} className={`chip${duracion === m ? ' sel' : ''}`} onClick={() => setDuracion(m)}>{t}</button>)}
          </div>
        </div>
        <Campo etiqueta="Lugar (opcional)"><input value={lugar} onChange={e => setLugar(e.target.value)} placeholder="Restaurante, dirección…" /></Campo>
        <Campo etiqueta="Tu mensaje (opcional)"><textarea rows={3} value={notas} onChange={e => setNotas(e.target.value)} maxLength={500} placeholder="Lo que quieras decirle en la invitación" /></Campo>
        <div className="chips">
          <button type="button" className={`chip${google ? ' sel' : ''}`} disabled={!conectado} onClick={() => setGoogle(!google)}>{google && <Icono n="check" />}Enviar también invitación de Google Calendar</button>
        </div>
        {!conectado && <p className="nota">Para enviar también la invitación de Google, conecta tu calendario en <b>Pololeo → Sugerencias y Google Calendar</b>.</p>}
        {google && <>
          <ChipsCategoria valor={categoria} cambiar={setCategoria} />
          <Campo etiqueta={`Correo de ${nombre} (Google Calendar)`}><input type="email" inputMode="email" autoComplete="off" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="correo@gmail.com" required /></Campo>
        </>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho" disabled={enviando}><Icono n="corazon" /> {enviando ? 'Enviando…' : 'Enviar invitación'}</button>
        <p className="nota">Le llega al chat como tarjeta para abrir y responder.{google ? ' El evento queda en tu calendario y a ella le llega además la invitación de Google.' : ''}</p>
      </form>
    </HojaInferior>
  )
}

/**
 * Invitar desde el perfil que no tiene el script (ella): la tarjeta va al chat y, si se elige, se abre
 * Google Calendar con el evento listo y el correo del otro como invitado (al Guardar le llega la invitación).
 */
export function HojaInvitarEnlace({ otro, cerrar, guardarCorreo, enviarInvitacion }: {
  otro: { nombre: string; correo?: string | null }; cerrar: () => void
  guardarCorreo: (correo: string) => Promise<string | null>; enviarInvitacion: (i: Invitacion) => Promise<string | null>
}) {
  const [formato, setFormato] = useState<Formato>('romantica')
  const [personaje, setPersonaje] = useState<string | null | undefined>(undefined)
  const [titulo, setTitulo] = useState('')
  const [dia, setDia] = useState('')
  const [hora, setHora] = useState('20:00')
  const [duracion, setDuracion] = useState(DURACION_POR_DEFECTO)
  const [lugar, setLugar] = useState('')
  const [notas, setNotas] = useState('')
  const [correo, setCorreo] = useState(otro.correo ?? '')
  const [google, setGoogle] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const invitar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || !dia) return setError('Falta qué y cuándo.')
    const c = correo.trim().toLowerCase()
    if (google && !correoValido(c)) return setError(`Revisa el correo de ${otro.nombre}.`)
    const inicio = instanteDe(dia, hora || '20:00').toISOString()
    const evento = { titulo: titulo.trim(), inicio, duracion_min: duracion, lugar: lugar.trim() || null, notas: notas.trim() || null }
    // Se abre de inmediato (dentro del toque) para que el navegador no lo bloquee.
    if (google) window.open(enlaceGoogleCalendar(evento, [c]), '_blank', 'noopener')
    setEnviando(true); setError(null)
    if (google && c !== (otro.correo ?? '')) await guardarCorreo(c)
    const err = await enviarInvitacion({ formato, ...(personaje === undefined ? {} : { personaje }), titulo: evento.titulo, inicio, duracion_min: duracion, lugar: evento.lugar, mensaje: evento.notas, estado: 'pendiente', google })
    setEnviando(false)
    if (err) return setError(`No se pudo enviar la invitación al chat: ${err}`)
    cerrar()
  }

  return (
    <HojaInferior titulo={`Invitar a ${otro.nombre}`} cerrar={cerrar}>
      <form className="formulario" onSubmit={invitar}>
        <ElegirFormato valor={formato} cambiar={setFormato} />
        <ElegirPersonaje formato={formato} valor={personaje} cambiar={setPersonaje} />
        <Campo etiqueta="¿A qué?"><input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ej.: Almuerzo con mi familia" maxLength={120} required /></Campo>
        <div className="fila-campos">
          <Campo etiqueta="Día"><input type="date" value={dia} onChange={e => setDia(e.target.value)} required /></Campo>
          <Campo etiqueta="Hora"><input type="time" value={hora} onChange={e => setHora(e.target.value)} /></Campo>
        </div>
        <div className="campo">
          <span>Duración</span>
          <div className="chips envolver">
            {DURACIONES.map(([m, t]) => <button type="button" key={m} className={`chip${duracion === m ? ' sel' : ''}`} onClick={() => setDuracion(m)}>{t}</button>)}
          </div>
        </div>
        <Campo etiqueta="Lugar (opcional)"><input value={lugar} onChange={e => setLugar(e.target.value)} placeholder="Dirección, lugar…" /></Campo>
        <Campo etiqueta="Tu mensaje (opcional)"><textarea rows={3} value={notas} onChange={e => setNotas(e.target.value)} maxLength={500} placeholder="Lo que quieras decirle en la invitación" /></Campo>
        <div className="chips">
          <button type="button" className={`chip${google ? ' sel' : ''}`} onClick={() => setGoogle(!google)}>{google && <Icono n="check" />}Enviar también invitación de Google Calendar</button>
        </div>
        {google && <Campo etiqueta={`Correo de ${otro.nombre} (Google Calendar)`}><input type="email" inputMode="email" autoComplete="off" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="correo@gmail.com" required /></Campo>}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho" disabled={enviando}><Icono n="corazon" /> {enviando ? 'Enviando…' : 'Enviar invitación'}</button>
        <p className="nota">Le llega al chat como tarjeta para abrir y responder.{google ? <> Además se abre Google Calendar con el evento listo: toca <b>Guardar</b> y le llegará la invitación.</> : null}</p>
      </form>
    </HojaInferior>
  )
}
