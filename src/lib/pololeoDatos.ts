import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase.ts'
import { DEMO } from './demo.ts'
import { borrarEvento, guardarEvento, type Conexion } from './calendario.ts'
import { AJUSTES_INICIALES, elegirSugerencia, planDeSugerencia, type AjustesPololeo, type FechaClave, type Gusto, type Panorama, type Plan } from './pololeo.ts'

interface Estado { panoramas: Panorama[]; planes: Plan[]; fechas: FechaClave[]; gustos: Gusto[]; ajustes: AjustesPololeo }
const VACIO: Estado = { panoramas: [], planes: [], fechas: [], gustos: [], ajustes: AJUSTES_INICIALES }
const TABLAS = ['pololeo_panoramas', 'pololeo_planes', 'pololeo_fechas', 'pololeo_gustos', 'pololeo_ajustes'] as const

function demoPololeo(): Estado {
  const ahora = Date.now()
  const hace = (d: number) => new Date(ahora - d * 86400000).toISOString()
  const pan = (id: number, titulo: string, categoria: Panorama['categoria'], costo: number | null): Panorama =>
    ({ id, titulo, categoria, costo_estimado: costo, notas: null, archivado: false, creado_en: hace(60) })
  const panoramas = [
    pan(1, 'Cena en un restaurante nuevo', 'comida', 60000), pan(2, 'Picnic en un parque', 'comida', 15000),
    pan(3, 'Ir al teatro', 'salida', 40000), pan(4, 'Concierto o show en vivo', 'salida', 60000),
    pan(5, 'Tour de viñas', 'panorama', 60000), pan(6, 'Escapada de fin de semana', 'viaje', 200000),
    pan(7, 'Flores sin motivo', 'regalo', 20000), pan(8, 'Carta escrita a mano', 'detalle', 0),
  ]
  const base = { gusto_id: null, automatica: false, duracion_min: null, lugar: null, notas: null, evento_id: null, gasto: null, nota: null, comentario: null, repetir: null, realizado_en: null, inicio: null }
  const planes: Plan[] = [
    { ...base, id: 1, panorama_id: 5, titulo: 'Tour de viñas', categoria: 'panorama', estado: 'sugerido', automatica: true, creado_en: hace(0.2) },
    { ...base, id: 2, panorama_id: 3, titulo: 'Ir al teatro', categoria: 'salida', estado: 'confirmado', inicio: new Date(ahora + 4 * 86400000).toISOString(), lugar: 'Teatro Municipal', evento_id: 'demo', creado_en: hace(3) },
    { ...base, id: 3, panorama_id: 1, titulo: 'Cena en un restaurante nuevo', categoria: 'comida', estado: 'planificado', inicio: new Date(ahora + 11 * 86400000).toISOString(), creado_en: hace(1) },
    { ...base, id: 4, panorama_id: 7, titulo: 'Flores sin motivo', categoria: 'regalo', estado: 'realizado', realizado_en: hace(6), gasto: 18000, nota: 5, comentario: 'Le encantaron los girasoles', repetir: true, creado_en: hace(7) },
    { ...base, id: 5, panorama_id: 2, titulo: 'Picnic en un parque', categoria: 'comida', estado: 'realizado', realizado_en: hace(20), gasto: 12000, nota: 4, repetir: true, creado_en: hace(22) },
  ]
  const en = (d: number) => new Date(ahora + d * 86400000).toISOString().slice(5, 10)
  const fechas: FechaClave[] = [
    { id: 1, nombre: 'Aniversario', fecha: `2019-${en(14)}`, anual: true, avisos: [14, 3, 0], creada_en: hace(30) },
    { id: 2, nombre: 'Su cumpleaños', fecha: `1990-${en(90)}`, anual: true, avisos: [14, 3, 0], creada_en: hace(30) },
  ]
  const gustos: Gusto[] = [
    { id: 1, texto: 'Ir al restaurante peruano de Providencia', tipo: 'quiere', categoria: 'comida', listo_en: null, creado_en: hace(24) },
    { id: 2, texto: 'Unos aros de plata como los que vio en la feria', tipo: 'quiere', categoria: 'regalo', listo_en: null, creado_en: hace(3) },
    { id: 3, texto: 'Girasoles y peonías', tipo: 'le_gusta', categoria: 'regalo', listo_en: null, creado_en: hace(40) },
    { id: 4, texto: 'Chocolate amargo, no con leche', tipo: 'le_gusta', categoria: 'regalo', listo_en: null, creado_en: hace(35) },
    { id: 5, texto: 'Las sorpresas con mucha gente', tipo: 'no_le_gusta', categoria: 'regalo', listo_en: null, creado_en: hace(50) },
    { id: 6, texto: 'Talla de anillo 6 · zapatos 37', tipo: 'dato', categoria: 'regalo', listo_en: null, creado_en: hace(60) },
    { id: 7, texto: 'Ver la exposición del Bellas Artes', tipo: 'quiere', categoria: 'panorama', listo_en: hace(10), creado_en: hace(45) },
  ]
  return { panoramas, planes, fechas, gustos, ajustes: { ...AJUSTES_INICIALES, perfil_id: 1 } }
}

type Res = PromiseLike<{ error: { message: string } | null }>

/** Datos de la pestaña Pololeo, sincronizados en tiempo real. */
export function usePololeo(perfilId: number) {
  const [estado, setEstado] = useState<Estado>(VACIO)
  /** false si la base aún no tiene las tablas (migración 011 pendiente). */
  const [disponible, setDisponible] = useState(true)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const demo = useRef<Estado>(DEMO ? demoPololeo() : VACIO)

  const recargar = useCallback(async () => {
    if (DEMO) { setEstado({ ...demo.current }); setCargando(false); return }
    const [a, b, c, d, g] = await Promise.all([
      supabase.from('pololeo_panoramas').select('*').order('id'),
      supabase.from('pololeo_planes').select('*').order('id'),
      supabase.from('pololeo_fechas').select('*').order('id'),
      supabase.from('pololeo_ajustes').select('*').eq('id', 1).maybeSingle(),
      supabase.from('pololeo_gustos').select('*').order('id'),
    ])
    setCargando(false)
    const e = a.error ?? b.error ?? c.error ?? d.error
    if (e) { if (e.code === 'PGRST205') setDisponible(false); else setError(e.message); return }
    setDisponible(true); setError(null)
    // "Lo que le gusta" llegó después (migración 012): si aún no existe, la pestaña sigue funcionando sin eso.
    if (g.error && g.error.code !== 'PGRST205') setError(g.error.message)
    setEstado({
      panoramas: a.data as Panorama[], planes: b.data as Plan[], fechas: c.data as FechaClave[],
      gustos: g.error ? [] : g.data as Gusto[], ajustes: (d.data as AjustesPololeo | null) ?? AJUSTES_INICIALES,
    })
  }, [])

  useEffect(() => {
    void recargar()
    if (DEMO) return
    let canal = supabase.channel('pololeo')
    for (const t of TABLAS) canal = canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => void recargar())
    canal.subscribe()
    const alVolver = () => { if (document.visibilityState === 'visible') void recargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { void supabase.removeChannel(canal); document.removeEventListener('visibilitychange', alVolver) }
  }, [recargar])

  // Los avisos (sugerencias y fechas) van a los teléfonos de este perfil.
  const ajustesCargados = !cargando && disponible
  useEffect(() => {
    if (DEMO || !ajustesCargados || estado.ajustes.perfil_id === perfilId) return
    void supabase.from('pololeo_ajustes').upsert({ id: 1, perfil_id: perfilId }).then(() => recargar())
  }, [ajustesCargados, estado.ajustes.perfil_id, perfilId, recargar])

  /** Aplica el cambio local al instante y lo guarda; si falla, recarga desde la base. */
  const cambiar = useCallback(async (local: (e: Estado) => Estado, remoto: () => Res): Promise<string | null> => {
    if (DEMO) { demo.current = local(demo.current); setEstado({ ...demo.current }); return null }
    setEstado(local)
    const { error } = await remoto()
    if (error) { setError(error.message); void recargar(); return error.message }
    setError(null); void recargar()
    return null
  }, [recargar])
  const nuevoId = () => Date.now() + Math.floor(Math.random() * 1000)

  const guardarPanorama = useCallback((p: Partial<Panorama> & Pick<Panorama, 'titulo' | 'categoria'>) => {
    const fila = { titulo: p.titulo.trim(), categoria: p.categoria, notas: p.notas?.trim() || null, archivado: p.archivado ?? false }
    if (p.id) {
      const id = p.id
      return cambiar(e => ({ ...e, panoramas: e.panoramas.map(x => x.id === id ? { ...x, ...fila } : x) }),
        () => supabase.from('pololeo_panoramas').update(fila).eq('id', id))
    }
    return cambiar(e => ({ ...e, panoramas: [...e.panoramas, { ...fila, costo_estimado: null, id: nuevoId(), creado_en: new Date().toISOString() }] }),
      () => supabase.from('pololeo_panoramas').insert(fila))
  }, [cambiar])

  /** Crea un plan y lo devuelve con su id (hace falta para agendarlo enseguida). */
  const insertarPlan = useCallback(async (fila: Omit<Partial<Plan>, 'id' | 'creado_en'> & Pick<Plan, 'titulo' | 'categoria' | 'estado'>): Promise<{ error: string | null; plan?: Plan }> => {
    if (DEMO) {
      const plan: Plan = {
        panorama_id: null, gusto_id: null, automatica: false, inicio: null, duracion_min: null, lugar: null, notas: null, evento_id: null, gasto: null,
        nota: null, comentario: null, repetir: null, realizado_en: null, ...fila, id: nuevoId(), creado_en: new Date().toISOString(),
      }
      demo.current = { ...demo.current, planes: [...demo.current.planes, plan] }
      setEstado({ ...demo.current })
      return { error: null, plan }
    }
    const r = await supabase.from('pololeo_planes').insert(fila).select().single()
    if (r.error) { setError(r.error.message); return { error: r.error.message } }
    const plan = r.data as Plan
    setEstado(e => ({ ...e, planes: e.planes.some(x => x.id === plan.id) ? e.planes : [...e.planes, plan] }))
    return { error: null, plan }
  }, [])

  const actualizarPlan = useCallback((id: number, cambios: Partial<Plan>) =>
    cambiar(e => ({ ...e, planes: e.planes.map(p => p.id === id ? { ...p, ...cambios } : p) }),
      () => supabase.from('pololeo_planes').update(cambios).eq('id', id)), [cambiar])

  /** Sugiere un panorama o algo que ella quiere (descarta la sugerencia pendiente anterior). */
  const sugerir = useCallback(async (): Promise<string | null> => {
    const { panoramas, planes, gustos } = DEMO ? demo.current : estado
    for (const p of planes.filter(x => x.estado === 'sugerido')) {
      const e = await actualizarPlan(p.id, { estado: 'descartado' })
      if (e) return e
    }
    const actuales = planes.map(p => p.estado === 'sugerido' ? { ...p, estado: 'descartado' as const, creado_en: new Date().toISOString() } : p)
    const elegida = elegirSugerencia(panoramas, gustos, actuales, new Date())
    if (!elegida) return 'No hay panoramas disponibles para sugerir. Agrega ideas al banco.'
    return (await insertarPlan({ ...planDeSugerencia(elegida), estado: 'sugerido' })).error
  }, [estado, actualizarPlan, insertarPlan])

  const conexion = (): Conexion | null => {
    const a = (DEMO ? demo.current : estado).ajustes
    return a.calendario_url && a.calendario_clave ? { url: a.calendario_url, clave: a.calendario_clave } : null
  }

  /** Confirma el plan y lo agenda (o actualiza) en Google Calendar si el script está configurado. */
  const confirmar = async (p: Plan): Promise<{ error: string | null; sinCalendario: boolean }> => {
    const c = conexion()
    if (!c || DEMO) return { error: await actualizarPlan(p.id, { estado: 'confirmado' }), sinCalendario: !c }
    const r = await guardarEvento(c, p)
    if (r.error) return { error: `No se pudo agendar en Google Calendar: ${r.error}`, sinCalendario: false }
    return { error: await actualizarPlan(p.id, { estado: 'confirmado', evento_id: r.id ?? p.evento_id }), sinCalendario: false }
  }

  /** Guarda cambios de fecha/lugar; si ya estaba en el calendario, mueve el evento. */
  const editarPlan = async (p: Plan, cambios: Partial<Plan>): Promise<string | null> => {
    const e = await actualizarPlan(p.id, cambios)
    if (e) return e
    const c = conexion()
    // Si ya estaba confirmado, el evento se mueve; si se confirmó antes de conectar el calendario, se crea ahora.
    const nuevo = { ...p, ...cambios }
    if (c && !DEMO && nuevo.estado === 'confirmado' && nuevo.inicio) {
      const r = await guardarEvento(c, nuevo)
      if (r.error) return `Se guardó, pero no se pudo agendar en Google Calendar: ${r.error}`
      if (r.id && r.id !== p.evento_id) return actualizarPlan(p.id, { evento_id: r.id })
    }
    return null
  }

  /**
   * Crea un evento desde el chat y la invita: queda en el calendario de él al tiro y a ella le llega la
   * invitación de Google para aceptar. También queda como plan confirmado en la agenda de Pololeo.
   */
  const invitar = async (datos: Pick<Plan, 'titulo' | 'categoria' | 'inicio' | 'duracion_min' | 'lugar' | 'notas'>, correo: string): Promise<{ error: string | null; plan?: Plan }> => {
    const c = conexion()
    if (!c && !DEMO) return { error: 'Primero conecta Google Calendar en Pololeo → Sugerencias y Google Calendar.' }
    const r = await insertarPlan({ ...datos, estado: 'planificado', invitada: true })
    if (r.error || !r.plan) return { error: r.error }
    let evento_id: string | null = null
    if (c && !DEMO) {
      const ev = await guardarEvento(c, r.plan, [correo])
      if (ev.error) { await actualizarPlan(r.plan.id, { estado: 'cancelado' }); return { error: `No se pudo crear el evento en Google Calendar: ${ev.error}` } }
      evento_id = ev.id ?? null
    }
    const e = await actualizarPlan(r.plan.id, { estado: 'confirmado', evento_id })
    if (e) return { error: e }
    if (correo !== (DEMO ? demo.current : estado).ajustes.invitado_correo) await guardarAjustes({ invitado_correo: correo })
    return { error: null, plan: { ...r.plan, estado: 'confirmado', evento_id } }
  }

  /** Cancela el plan y borra su evento del calendario. */
  const cancelar = async (p: Plan): Promise<string | null> => {
    const c = conexion()
    if (c && !DEMO && p.evento_id) {
      const e = await borrarEvento(c, p.evento_id)
      if (e) return `No se pudo borrar el evento de Google Calendar: ${e}`
    }
    return actualizarPlan(p.id, { estado: 'cancelado' })
  }

  const guardarFecha = useCallback((f: Omit<FechaClave, 'id' | 'creada_en'> & { id?: number }) => {
    const fila = { nombre: f.nombre.trim(), fecha: f.fecha, anual: f.anual, avisos: f.avisos }
    if (f.id) {
      const id = f.id
      return cambiar(e => ({ ...e, fechas: e.fechas.map(x => x.id === id ? { ...x, ...fila } : x) }), () => supabase.from('pololeo_fechas').update(fila).eq('id', id))
    }
    return cambiar(e => ({ ...e, fechas: [...e.fechas, { ...fila, id: nuevoId(), creada_en: new Date().toISOString() }] }), () => supabase.from('pololeo_fechas').insert(fila))
  }, [cambiar])
  const borrarFecha = useCallback((id: number) =>
    cambiar(e => ({ ...e, fechas: e.fechas.filter(x => x.id !== id) }), () => supabase.from('pololeo_fechas').delete().eq('id', id)), [cambiar])

  const guardarGusto = useCallback((g: Pick<Gusto, 'texto' | 'tipo' | 'categoria'> & { id?: number }) => {
    const fila = { texto: g.texto.trim(), tipo: g.tipo, categoria: g.categoria }
    if (g.id) {
      const id = g.id
      return cambiar(e => ({ ...e, gustos: e.gustos.map(x => x.id === id ? { ...x, ...fila } : x) }), () => supabase.from('pololeo_gustos').update(fila).eq('id', id))
    }
    return cambiar(e => ({ ...e, gustos: [...e.gustos, { ...fila, id: nuevoId(), listo_en: null, creado_en: new Date().toISOString() }] }), () => supabase.from('pololeo_gustos').insert(fila))
  }, [cambiar])
  const marcarGusto = useCallback((id: number, listo: boolean) => {
    const listo_en = listo ? new Date().toISOString() : null
    return cambiar(e => ({ ...e, gustos: e.gustos.map(x => x.id === id ? { ...x, listo_en } : x) }), () => supabase.from('pololeo_gustos').update({ listo_en }).eq('id', id))
  }, [cambiar])
  const borrarGusto = useCallback((id: number) =>
    cambiar(e => ({ ...e, gustos: e.gustos.filter(x => x.id !== id) }), () => supabase.from('pololeo_gustos').delete().eq('id', id)), [cambiar])

  /** Registra un plan como realizado; si nació de algo que ella quería, eso queda listo. */
  const realizar = async (p: Plan | null, datos: Partial<Plan> & Pick<Plan, 'titulo' | 'categoria'>): Promise<string | null> => {
    const e = p
      ? await actualizarPlan(p.id, { ...datos, estado: 'realizado' })
      : (await insertarPlan({ ...datos, estado: 'realizado' })).error
    if (e || !p?.gusto_id) return e
    const g = (DEMO ? demo.current : estado).gustos.find(x => x.id === p.gusto_id)
    return g && !g.listo_en ? marcarGusto(g.id, true) : null
  }

  const guardarAjustes = useCallback((cambios: Partial<AjustesPololeo>) =>
    cambiar(e => ({ ...e, ajustes: { ...e.ajustes, ...cambios } }), () => supabase.from('pololeo_ajustes').upsert({ id: 1, perfil_id: perfilId, ...cambios })), [cambiar, perfilId])

  return {
    ...estado, disponible, cargando, error, limpiarError: () => setError(null),
    guardarPanorama, insertarPlan, actualizarPlan, sugerir, confirmar, editarPlan, cancelar, guardarFecha, borrarFecha, guardarAjustes,
    guardarGusto, marcarGusto, borrarGusto, realizar, invitar,
  }
}

/**
 * Cambios en el plan (y su evento de Google) de una invitación enviada por el chat. Se usan desde la
 * tarjeta de la invitación, fuera de la pestaña Pololeo: leen el plan y la conexión directo de la base.
 */
async function planYConexion(planId: number): Promise<{ plan: Plan; c: Conexion | null; correo: string | null } | { error: string }> {
  const [p, a] = await Promise.all([
    supabase.from('pololeo_planes').select('*').eq('id', planId).maybeSingle(),
    supabase.from('pololeo_ajustes').select('*').eq('id', 1).maybeSingle(),
  ])
  if (p.error || !p.data) return { error: p.error?.message ?? 'No se encontró el plan de la invitación.' }
  const aj = a.data as AjustesPololeo | null
  return { plan: p.data as Plan, c: aj?.calendario_url && aj.calendario_clave ? { url: aj.calendario_url, clave: aj.calendario_clave } : null, correo: aj?.invitado_correo ?? null }
}

/** Mueve el plan de la invitación a la nueva fecha y actualiza el evento (Google avisa a la invitada). */
export async function moverPlanInvitacion(planId: number, inicio: string): Promise<string | null> {
  if (DEMO) return null
  const r = await planYConexion(planId)
  if ('error' in r) return r.error
  const plan = { ...r.plan, inicio }
  if (r.c && plan.evento_id) {
    const ev = await guardarEvento(r.c, plan, r.correo ? [r.correo] : [])
    if (ev.error) return `No se pudo mover el evento en Google Calendar: ${ev.error}`
  }
  const u = await supabase.from('pololeo_planes').update({ inicio }).eq('id', planId)
  return u.error?.message ?? null
}

/** Cancela el plan de la invitación y borra su evento de Google Calendar. */
export async function cancelarPlanInvitacion(planId: number): Promise<string | null> {
  if (DEMO) return null
  const r = await planYConexion(planId)
  if ('error' in r) return r.error
  if (r.c && r.plan.evento_id) {
    const e = await borrarEvento(r.c, r.plan.evento_id)
    if (e) return `No se pudo borrar el evento de Google Calendar: ${e}`
  }
  const u = await supabase.from('pololeo_planes').update({ estado: 'cancelado' }).eq('id', planId)
  return u.error?.message ?? null
}
