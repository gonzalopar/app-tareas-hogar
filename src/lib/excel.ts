import { readSheet } from 'read-excel-file/browser'
import { normalizarPeriodicidad, type Periodicidad } from './periodos.ts'

export interface FilaExcel { nombre: string; periodicidad: Periodicidad; puntos: number; descripcion: string | null }
export interface ResultadoExcel { filas: FilaExcel[]; errores: string[] }

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Nombres de columna aceptados (sin tildes ni mayúsculas). */
const COLUMNAS = {
  tarea: ['tarea', 'tareas', 'nombre'],
  periodicidad: ['periodicidad', 'frecuencia'],
  puntos: ['puntos', 'dificultad', 'puntaje'],
  descripcion: ['descripcion', 'detalle'],
}

/** Convierte las filas de la primera hoja en tareas. Columnas: Tarea, Periodicidad, Puntos o Dificultad y, opcional, Descripción. */
export function interpretarFilas(filas: unknown[][]): ResultadoExcel {
  const errores: string[] = []
  if (filas.length === 0) return { filas: [], errores: ['El archivo está vacío.'] }
  const enc = filas[0].map(norm)
  const col = (k: keyof typeof COLUMNAS) => enc.findIndex(e => COLUMNAS[k].includes(e))
  const iT = col('tarea'), iP = col('periodicidad'), iPt = col('puntos'), iD = col('descripcion')
  if (iT < 0 || iP < 0 || iPt < 0) {
    return { filas: [], errores: ['La primera fila debe tener las columnas Tarea, Periodicidad y Puntos (o Dificultad).'] }
  }
  const out: FilaExcel[] = []
  const vistos = new Set<string>()
  filas.slice(1).forEach((f, i) => {
    const n = i + 2
    const nombre = String(f[iT] ?? '').trim()
    if (!nombre) return
    const per = normalizarPeriodicidad(f[iP])
    const pts = Number(f[iPt])
    if (!per) return void errores.push(`${nombre}: periodicidad "${String(f[iP] ?? '').trim()}" no reconocida (fila ${n}).`)
    if (f[iPt] == null || f[iPt] === '') return void errores.push(`${nombre}: no tiene puntos; no se importa (fila ${n}).`)
    if (!Number.isInteger(pts) || pts <= 0) return void errores.push(`${nombre}: puntos "${f[iPt]}" deben ser un entero mayor que 0 (fila ${n}).`)
    if (vistos.has(nombre.toLowerCase())) return void errores.push(`${nombre}: está repetida (fila ${n}).`)
    vistos.add(nombre.toLowerCase())
    const d = iD >= 0 ? String(f[iD] ?? '').trim() : ''
    out.push({ nombre, periodicidad: per, puntos: pts, descripcion: d || null })
  })
  return { filas: out, errores }
}

export async function leerExcel(archivo: File): Promise<ResultadoExcel> {
  return interpretarFilas((await readSheet(archivo)) as unknown[][])
}
