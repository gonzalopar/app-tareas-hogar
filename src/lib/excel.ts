import { readSheet } from 'read-excel-file/browser'
import { normalizarPeriodicidad, type Periodicidad } from './periodos.ts'

export interface FilaExcel { nombre: string; periodicidad: Periodicidad; puntos: number }
export interface ResultadoExcel { filas: FilaExcel[]; errores: string[] }

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Lee la primera hoja. Encabezados esperados (en cualquier orden): Tarea | Periodicidad | Puntos. */
export async function leerExcel(archivo: File): Promise<ResultadoExcel> {
  const filas = (await readSheet(archivo)) as unknown[][]
  const errores: string[] = []
  if (filas.length === 0) return { filas: [], errores: ['El archivo está vacío.'] }
  const enc = filas[0].map(norm)
  const iT = enc.indexOf('tarea'), iP = enc.indexOf('periodicidad'), iPt = enc.indexOf('puntos')
  if (iT < 0 || iP < 0 || iPt < 0) {
    return { filas: [], errores: ['La primera fila debe tener las columnas: Tarea, Periodicidad, Puntos.'] }
  }
  const out: FilaExcel[] = []
  const vistos = new Set<string>()
  filas.slice(1).forEach((f, i) => {
    const n = i + 2
    const nombre = String(f[iT] ?? '').trim()
    if (!nombre && (f[iP] == null || f[iP] === '') && (f[iPt] == null || f[iPt] === '')) return // fila vacía
    const per = normalizarPeriodicidad(f[iP])
    const pts = Number(f[iPt])
    if (!nombre) return void errores.push(`Fila ${n}: falta el nombre de la tarea.`)
    if (!per) return void errores.push(`Fila ${n}: periodicidad "${f[iP] ?? ''}" no válida (diario, semanal o mensual).`)
    if (!Number.isInteger(pts) || pts <= 0) return void errores.push(`Fila ${n}: puntos "${f[iPt] ?? ''}" debe ser un entero mayor que 0.`)
    if (vistos.has(nombre.toLowerCase())) return void errores.push(`Fila ${n}: "${nombre}" está repetida.`)
    vistos.add(nombre.toLowerCase())
    out.push({ nombre, periodicidad: per, puntos: pts })
  })
  return { filas: out, errores }
}
