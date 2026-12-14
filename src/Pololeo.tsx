import { useMemo, useState, type FormEvent } from 'react'
import { Campo, HojaInferior } from './Hoja.tsx'
import { Icono } from './Icono.tsx'
import { ZONA } from './lib/semana.ts'
import type { usePololeo } from './lib/pololeoDatos.ts'
import { nuevaClave, probar, scriptConClave } from './lib/calendario.ts'
import {
  CATEGORIAS, DURACION_POR_DEFECTO, EMOJI_CATEGORIA, NOMBRE_CATEGORIA, diaLocal, enlaceGoogleCalendar, instanteDe, partesDe,
  proximaOcurrencia, resumen, type AjustesPololeo, type Categoria, type FechaClave, type Panorama, type Plan,
} from './lib/pololeo.ts'

type Datos = ReturnType<typeof usePololeo>

const fmtCuando = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtDia = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short' })
const fmtDiaUTC = new Intl.DateTimeFormat('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'short' })
const fmtPesos = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 })
const pesos = (n: number | null) => n === null ? '' : n === 0 ? 'Gratis' : fmtPesos.format(n)
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DURACIONES: [number, string][] = [[60, '1 h'], [120, '2 h'], [180, '3 h'], [300, '5 h'], [1440, '1 día'], [2880, '2 días'], [4320, '3 días']]
const AVISOS_POSIBLES = [30, 14, 7, 3, 1, 0]
const etiquetaAviso = (d: number) => d === 0 ? 'El día' : d === 1 ? '1 día antes' : `${d} días antes`
const enDias = (d: number) => d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `En ${d} días`
const numero = (v: string) => v.trim() === '' ? null : Math.max(0, Math.round(Number(v.replace(/\D/g, ''))))

type Hoja =
  | { tipo: 'plan'; plan: Plan }
  | { tipo: 'registro'; plan: Plan | null }
  | { tipo: 'panorama'; p: Panorama | null }
  | { tipo: 'fecha'; f: FechaClave | null }
  | { tipo: 'ajustes' }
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

  /** Planifica un panorama del banco (crea el plan y abre su hoja). */
  const planificar = (p: Panorama) => setHoja({ tipo: 'plan', plan: {
    id: 0, panorama_id: p.id, titulo: p.titulo, categoria: p.categoria, estado: 'planificado', automatica: false, inicio: null,
    duracion_min: null, lugar: null, notas: p.notas, evento_id: null, gasto: null, nota: null, comentario: null, repetir: null,
    creado_en: new Date().toISOString(), realizado_en: null,
  } })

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
            <span><strong>{fmtPesos.format(res.gastoMes)}</strong> gastado</span>
            {res.notaPromedio !== null && <span><strong>{res.notaPromedio}</strong> ★ promedio</span>}
          </div>
        </div>
      </section>

      {sugerencia
        ? (
          <section className="sugerencia">
            <span className="sugerencia-etiqueta"><Icono n="corazon" /> Te sugiero</span>
            <strong className="sugerencia-titulo">{EMOJI_CATEGORIA[sugerencia.categoria]} {sugerencia.titulo}</strong>
            <span className="tarea-meta">{metaPanorama(polo.panoramas.find(p => p.id === sugerencia.panorama_id), sugerencia.categoria)}</span>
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
                    {p.estado === 'confirmado' ? (p.evento_id ? <><Icono n="calendario" /> En tu calendario</> : <><Icono n="check" /> Confirmado</>) : 'Por confirmar'}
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
                  <small>{p.realizado_en ? fmtDia.format(new Date(p.realizado_en)) : ''}{p.gasto !== null ? ` · ${pesos(p.gasto)}` : ''}{p.repetir === false ? ' · no repetir' : ''}</small>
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
                        {(p.costo_estimado !== null || p.notas) && <small>{[pesos(p.costo_estimado), p.notas].filter(Boolean).join(' · ')}</small>}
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
      {hoja?.tipo === 'ajustes' && <HojaAjustes ajustes={polo.ajustes} polo={polo} cerrar={() => setHoja(null)} />}
    </>
  )
}

function metaPanorama(p: Panorama | undefined, c: Categoria) {
  return [NOMBRE_CATEGORIA[c], p ? pesos(p.costo_estimado) : '', p?.notas ?? ''].filter(Boolean).join(' · ')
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
      const r = await polo.insertarPlan({ panorama_id: plan.panorama_id, titulo: p.titulo, categoria: p.categoria, estado: 'planificado',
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
  const [gasto, setGasto] = useState(plan?.gasto != null ? String(plan.gasto) : '')
  const [nota, setNota] = useState<number | null>(plan?.nota ?? null)
  const [comentario, setComentario] = useState(plan?.comentario ?? '')
  const [repetir, setRepetir] = useState<boolean | null>(plan?.repetir ?? null)
  const [error, setError] = useState<string | null>(null)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return setError('Falta el título.')
    const hora = plan?.inicio ? partesDe(plan.inicio).hora : '20:00'
    const datos: Partial<Plan> = {
      titulo: titulo.trim(), categoria, estado: 'realizado', realizado_en: instanteDe(dia, hora).toISOString(),
      gasto: numero(gasto), nota, comentario: comentario.trim() || null, repetir,
    }
    const err = plan
      ? await polo.actualizarPlan(plan.id, datos)
      : (await polo.insertarPlan({ ...datos, titulo: datos.titulo!, categoria, estado: 'realizado' })).error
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
        <div className="fila-campos">
          <Campo etiqueta="Día"><input type="date" value={dia} onChange={e => setDia(e.target.value)} required /></Campo>
          <Campo etiqueta="Gasto ($)"><input inputMode="numeric" value={gasto} onChange={e => setGasto(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Campo>
        </div>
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
  const [costo, setCosto] = useState(p?.costo_estimado != null ? String(p.costo_estimado) : '')
  const [notas, setNotas] = useState(p?.notas ?? '')
  const [error, setError] = useState<string | null>(null)
  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const err = await polo.guardarPanorama({ id: p?.id, titulo, categoria, costo_estimado: numero(costo), notas })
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
        <Campo etiqueta="Costo estimado ($, opcional)"><input inputMode="numeric" value={costo} onChange={e => setCosto(e.target.value.replace(/\D/g, ''))} /></Campo>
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
