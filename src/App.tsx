import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configurado, supabase } from './lib/supabase.ts'
import { avisarCambio, useDatos, type Datos, type Perfil } from './lib/datos.ts'
import { leerExcel, type ResultadoExcel } from './lib/excel.ts'
import { PERIODICIDADES, periodoDe, type Periodicidad } from './lib/periodos.ts'
import { completadaEnPeriodoActual, movimientos, semanasCerradas, totalesSemana, type Tarea } from './lib/puntaje.ts'
import { ZONA, semanaDe, type Semana } from './lib/semana.ts'
import './App.css'

const fmt = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtDia = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, day: 'numeric', month: 'short' })
const etiquetaPer: Record<Periodicidad, string> = { diario: 'Diaria', semanal: 'Semanal', mensual: 'Mensual' }

/** Reloj que avanza cada 30 s para refrescar cierres y vencimientos sin recargar. */
function useAhora() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setAhora(new Date()), 30_000); return () => clearInterval(i) }, [])
  return ahora
}

export default function App() {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    if (!configurado) { setListo(true); return }
    void supabase.auth.getSession().then(({ data }) => { setSesion(data.session); setListo(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configurado) return <main className="centro"><p>Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.</p></main>
  if (!listo) return <main className="centro"><p>Cargando…</p></main>
  if (!sesion) return <Ingreso />
  return <Hogar />
}

function Ingreso() {
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: clave })
    setError(error ? 'No se pudo ingresar: ' + error.message : null)
  }
  return (
    <main className="centro">
      <h1>Tareas del hogar</h1>
      <form onSubmit={entrar} className="tarjeta">
        <label>Correo de la cuenta del hogar<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
        <label>Contraseña<input type="password" value={clave} onChange={e => setClave(e.target.value)} required autoComplete="current-password" /></label>
        <button type="submit">Ingresar</button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  )
}

type Pestana = 'mias' | 'lista' | 'semana'

function Hogar() {
  const { datos, error, cargando, recargar } = useDatos(true)
  const [perfilId, setPerfilId] = useState<number | null>(() => Number(localStorage.getItem('perfil')) || null)
  const [pestana, setPestana] = useState<Pestana>('mias')
  const ahora = useAhora()

  const elegir = (id: number | null) => {
    setPerfilId(id)
    if (id) localStorage.setItem('perfil', String(id)); else localStorage.removeItem('perfil')
  }

  if (cargando) return <main className="centro"><p>Cargando…</p></main>
  if (error) return <main className="centro"><p className="error">{error}</p><button onClick={() => void recargar()}>Reintentar</button></main>
  if (datos.perfiles.length < 2) return <CrearPerfiles />
  const perfil = datos.perfiles.find(p => p.id === perfilId)
  if (!perfil) return <ElegirPerfil perfiles={datos.perfiles} elegir={elegir} />

  return (
    <div className="app">
      <header>
        <strong>{perfil.nombre}</strong>
        <button className="sutil" onClick={() => elegir(null)}>Cambiar perfil</button>
      </header>
      <main>
        {pestana === 'mias' && <MisTareas datos={datos} perfil={perfil} ahora={ahora} />}
        {pestana === 'lista' && <Lista datos={datos} perfil={perfil} />}
        {pestana === 'semana' && <Puntajes datos={datos} ahora={ahora} />}
      </main>
      <nav>
        <button className={pestana === 'mias' ? 'activa' : ''} onClick={() => setPestana('mias')}>Mis tareas</button>
        <button className={pestana === 'lista' ? 'activa' : ''} onClick={() => setPestana('lista')}>Lista</button>
        <button className={pestana === 'semana' ? 'activa' : ''} onClick={() => setPestana('semana')}>Puntajes</button>
      </nav>
    </div>
  )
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
    <main className="centro">
      <h1>Perfiles</h1>
      <form onSubmit={guardar} className="tarjeta">
        <label>Nombre perfil 1<input value={a} onChange={e => setA(e.target.value)} required /></label>
        <label>Nombre perfil 2<input value={b} onChange={e => setB(e.target.value)} required /></label>
        <button type="submit">Guardar</button>
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  )
}

function ElegirPerfil({ perfiles, elegir }: { perfiles: Perfil[]; elegir: (id: number) => void }) {
  return (
    <main className="centro">
      <h1>¿Quién eres?</h1>
      {perfiles.map(p => <button key={p.id} className="grande" onClick={() => elegir(p.id)}>{p.nombre}</button>)}
      <button className="sutil" onClick={() => void supabase.auth.signOut()}>Cerrar sesión</button>
    </main>
  )
}

/* ---------- Mis tareas ---------- */

function MisTareas({ datos, perfil, ahora }: { datos: Datos; perfil: Perfil; ahora: Date }) {
  const [error, setError] = useState<string | null>(null)
  const mias = datos.selecciones
    .filter(s => s.perfil_id === perfil.id && s.hasta === null)
    .map(s => datos.tareas.find(t => t.id === s.tarea_id))
    .filter((t): t is Tarea => Boolean(t))
    .sort((a, b) => PERIODICIDADES.indexOf(a.periodicidad) - PERIODICIDADES.indexOf(b.periodicidad) || a.nombre.localeCompare(b.nombre))

  const completar = async (t: Tarea) => {
    const { error } = await supabase.from('completadas').insert({
      tarea_id: t.id, perfil_id: perfil.id, puntos: t.puntos, periodo: periodoDe(t.periodicidad, new Date()).clave,
    })
    setError(error ? (error.code === '23505' ? 'Ya estaba completada en este período.' : error.message) : null)
    avisarCambio()
  }
  const deshacer = async (t: Tarea) => {
    const { error } = await supabase.from('completadas').delete()
      .match({ tarea_id: t.id, perfil_id: perfil.id, periodo: periodoDe(t.periodicidad, new Date()).clave })
    setError(error?.message ?? null)
    avisarCambio()
  }

  const tot = totalesSemana(movimientos(datos.tareas, datos.selecciones, datos.completadas, ahora), semanaDe(ahora)).get(perfil.id) ?? 0

  return (
    <section>
      <p className="resumen">Esta semana: <strong>{tot} pts</strong> · cierra {fmt.format(semanaDe(ahora).fin)}</p>
      {mias.length === 0 && <p>No has tomado tareas. Tómalas en la pestaña Lista.</p>}
      <ul className="tareas">
        {mias.map(t => {
          const hecha = completadaEnPeriodoActual(t, perfil.id, datos.completadas, ahora)
          const per = periodoDe(t.periodicidad, ahora)
          return (
            <li key={t.id} className={hecha ? 'hecha' : ''}>
              <div>
                <div className="nombre">{t.nombre}</div>
                <div className="meta">{etiquetaPer[t.periodicidad]} · {t.puntos} pts · vence {fmt.format(new Date(per.fin.getTime() - 60_000))}</div>
              </div>
              {hecha
                ? <button className="sutil" onClick={() => void deshacer(t)}>Deshacer</button>
                : <button onClick={() => void completar(t)}>Completa</button>}
            </li>
          )
        })}
      </ul>
      {mias.length > 0 && <p className="nota">Una tarea no completada antes de su vencimiento resta sus puntos.</p>}
      {error && <p className="error">{error}</p>}
    </section>
  )
}

/* ---------- Lista de tareas ---------- */

function Lista({ datos, perfil }: { datos: Datos; perfil: Perfil }) {
  const [editando, setEditando] = useState<Tarea | 'nueva' | null>(null)
  const [importar, setImportar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nombrePerfil = (id: number) => datos.perfiles.find(p => p.id === id)?.nombre ?? '?'
  const vigente = (tareaId: number) => datos.selecciones.find(s => s.tarea_id === tareaId && s.hasta === null)

  const tomar = async (t: Tarea) => {
    const { error } = await supabase.from('selecciones').insert({ perfil_id: perfil.id, tarea_id: t.id })
    setError(error ? (error.code === '23505' ? 'Otro perfil ya tomó esa tarea.' : error.message) : null)
    avisarCambio()
  }
  const soltar = async (selId: number) => {
    const { error } = await supabase.from('selecciones').update({ hasta: new Date().toISOString() }).eq('id', selId)
    setError(error?.message ?? null)
    avisarCambio()
  }

  const activas = datos.tareas.filter(t => t.activa)
  const puntosTomados = (pid: number) => activas.filter(t => vigente(t.id)?.perfil_id === pid)
  return (
    <section>
      <div className="acciones">
        <button onClick={() => setEditando('nueva')}>Nueva tarea</button>
        <button onClick={() => setImportar(true)}>Cargar Excel</button>
      </div>
      <p className="resumen">
        {datos.perfiles.map(p => {
          const ts = puntosTomados(p.id)
          return <span key={p.id}>{p.nombre}: {ts.length} tareas · {cargaSemanal(ts)} pts/semana aprox.</span>
        })}
      </p>
      {PERIODICIDADES.map(per => {
        const ts = activas.filter(t => t.periodicidad === per)
        if (ts.length === 0) return null
        return (
          <div key={per}>
            <h2>{etiquetaPer[per]}</h2>
            <ul className="tareas">
              {ts.map(t => {
                const s = vigente(t.id)
                return (
                  <li key={t.id}>
                    <div onClick={() => setEditando(t)} className="clic">
                      <div className="nombre">{t.nombre}</div>
                      <div className="meta">{t.puntos} pts{s ? ` · ${nombrePerfil(s.perfil_id)}` : ' · libre'}</div>
                    </div>
                    {!s && <button onClick={() => void tomar(t)}>Tomar</button>}
                    {s && s.perfil_id === perfil.id && <button className="sutil" onClick={() => void soltar(s.id)}>Soltar</button>}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {activas.length === 0 && <p>No hay tareas. Carga tu Excel o crea una.</p>}
      {error && <p className="error">{error}</p>}
      {editando && <EditarTarea tarea={editando === 'nueva' ? null : editando} datos={datos} cerrar={() => setEditando(null)} />}
      {importar && <ImportarExcel cerrar={() => setImportar(false)} />}
    </section>
  )
}

/** Puntos semanales aproximados de un conjunto de tareas (diaria ×7, mensual ÷4,35). */
function cargaSemanal(ts: Tarea[]) {
  const f: Record<Periodicidad, number> = { diario: 7, semanal: 1, mensual: 7 / 30.44 }
  return Math.round(ts.reduce((s, t) => s + t.puntos * f[t.periodicidad], 0))
}

function EditarTarea({ tarea, datos, cerrar }: { tarea: Tarea | null; datos: Datos; cerrar: () => void }) {
  const [nombre, setNombre] = useState(tarea?.nombre ?? '')
  const [periodicidad, setPeriodicidad] = useState<Periodicidad>(tarea?.periodicidad ?? 'semanal')
  const [puntos, setPuntos] = useState(String(tarea?.puntos ?? ''))
  const [error, setError] = useState<string | null>(null)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const fila = { nombre: nombre.trim(), periodicidad, puntos: Number(puntos), editada_en: new Date().toISOString() }
    const { error } = tarea
      ? await supabase.from('tareas').update(fila).eq('id', tarea.id)
      : await supabase.from('tareas').insert(fila)
    if (error) return setError(error.code === '23505' ? 'Ya existe una tarea con ese nombre.' : error.message)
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
    <div className="modal" onClick={cerrar}>
      <form className="tarjeta" onSubmit={guardar} onClick={e => e.stopPropagation()}>
        <h2>{tarea ? 'Editar tarea' : 'Nueva tarea'}</h2>
        <label>Tarea<input value={nombre} onChange={e => setNombre(e.target.value)} required /></label>
        <label>Periodicidad
          <select value={periodicidad} onChange={e => setPeriodicidad(e.target.value as Periodicidad)}>
            {PERIODICIDADES.map(p => <option key={p} value={p}>{etiquetaPer[p]}</option>)}
          </select>
        </label>
        <label>Puntos<input type="number" min={1} step={1} inputMode="numeric" value={puntos} onChange={e => setPuntos(e.target.value)} required /></label>
        <div className="acciones">
          <button type="submit">Guardar</button>
          <button type="button" className="sutil" onClick={cerrar}>Cancelar</button>
          {tarea && <button type="button" className="peligro" onClick={() => void eliminar()}>Eliminar</button>}
        </div>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  )
}

function ImportarExcel({ cerrar }: { cerrar: () => void }) {
  const [res, setRes] = useState<ResultadoExcel | null>(null)
  const [estado, setEstado] = useState<string | null>(null)

  const leer = async (f: File | undefined) => {
    if (!f) return
    try { setRes(await leerExcel(f)); setEstado(null) } catch (e) { setEstado('No se pudo leer el archivo: ' + String(e)) }
  }
  const aplicar = async () => {
    if (!res) return
    const ahora = new Date().toISOString()
    const { error } = await supabase.from('tareas').upsert(
      res.filas.map(f => ({ ...f, activa: true, editada_en: ahora })),
      { onConflict: 'nombre' },
    )
    if (error) return setEstado(error.message)
    avisarCambio()
    cerrar()
  }

  return (
    <div className="modal" onClick={cerrar}>
      <div className="tarjeta" onClick={e => e.stopPropagation()}>
        <h2>Cargar Excel</h2>
        <p className="nota">Primera fila con columnas <b>Tarea</b>, <b>Periodicidad</b> (diario, semanal o mensual) y <b>Puntos</b>. Las tareas con el mismo nombre se actualizan; las nuevas se agregan; no se borra nada.</p>
        <input type="file" accept=".xlsx" onChange={e => void leer(e.target.files?.[0])} />
        {res && <>
          <p>{res.filas.length} tareas válidas.</p>
          {res.errores.length > 0 && <ul className="error">{res.errores.map(e => <li key={e}>{e}</li>)}</ul>}
        </>}
        <div className="acciones">
          <button disabled={!res || res.filas.length === 0} onClick={() => void aplicar()}>Importar</button>
          <button className="sutil" onClick={cerrar}>Cancelar</button>
        </div>
        {estado && <p className="error">{estado}</p>}
      </div>
    </div>
  )
}

/* ---------- Puntajes ---------- */

function Puntajes({ datos, ahora }: { datos: Datos; ahora: Date }) {
  const movs = useMemo(() => movimientos(datos.tareas, datos.selecciones, datos.completadas, ahora), [datos, ahora])
  const actual = semanaDe(ahora)
  const cerradas = semanasCerradas(movs, ahora)
  const [abierta, setAbierta] = useState<string | null>(null)

  const fila = (s: Semana, titulo: string, parcial: boolean) => {
    const tot = totalesSemana(movs, s)
    const vals = datos.perfiles.map(p => tot.get(p.id) ?? 0)
    const max = Math.max(...vals)
    const clave = s.inicio.toISOString()
    const detalle = movs.filter(m => m.instante >= s.inicio && m.instante < s.fin)
      .sort((a, b) => a.instante.getTime() - b.instante.getTime())
    return (
      <li key={clave} className="semana">
        <div className="clic" onClick={() => setAbierta(abierta === clave ? null : clave)}>
          <div className="nombre">{titulo}</div>
          <div className="marcador">
            {datos.perfiles.map((p, i) => (
              <span key={p.id} className={!parcial && vals[i] === max && vals.filter(v => v === max).length === 1 ? 'gana' : ''}>
                {p.nombre}: <strong>{vals[i]}</strong>
              </span>
            ))}
          </div>
        </div>
        {abierta === clave && (
          <ul className="detalle">
            {detalle.length === 0 && <li>Sin movimientos.</li>}
            {detalle.map((m, i) => (
              <li key={i} className={m.puntos < 0 ? 'neg' : ''}>
                {datos.perfiles.find(p => p.id === m.perfil_id)?.nombre} · {datos.tareas.find(t => t.id === m.tarea_id)?.nombre}
                {' · '}{m.tipo === 'completada' ? fmt.format(m.instante) : 'no cumplida'} · {m.puntos > 0 ? '+' : ''}{m.puntos}
              </li>
            ))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <section>
      <ul className="semanas">
        {fila(actual, `Semana en curso (cierra ${fmt.format(actual.fin)})`, true)}
      </ul>
      <h2>Semanas cerradas</h2>
      {cerradas.length === 0 && <p>Aún no hay semanas cerradas.</p>}
      <ul className="semanas">
        {cerradas.map(s => fila(s, `${fmtDia.format(s.inicio)} – ${fmtDia.format(new Date(s.fin.getTime() - 1))}`, false))}
      </ul>
      <p className="nota">Las tareas no cumplidas restan sus puntos en la semana en que vence su período.</p>
    </section>
  )
}
