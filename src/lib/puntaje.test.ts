import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ganadoTotal, movimientos, saldo, totalesSemana, semanasCerradas, porVez, completadaEnPeriodoActual, type Tarea, type Seleccion, type Completada, type Ajuste } from './puntaje.ts'
import { mesDe, periodoDe, periodosQueVencen, normalizarPeriodicidad } from './periodos.ts'
import { semanaDe } from './semana.ts'

const tareas: Tarea[] = [
  { id: 1, nombre: 'Lavar loza', periodicidad: 'diario', puntos: 2, activa: true },
  { id: 2, nombre: 'Aspirar', periodicidad: 'semanal', puntos: 5, activa: true },
]

test('normaliza periodicidad', () => {
  assert.equal(normalizarPeriodicidad(' Diario '), 'diario')
  assert.equal(normalizarPeriodicidad('Diaria'), 'diario')
  assert.equal(normalizarPeriodicidad('MENSUAL'), 'mensual')
  assert.equal(normalizarPeriodicidad('trimestral'), null)
})

test('día calendario Chile', () => {
  const p = periodoDe('diario', new Date('2026-12-07T02:30:00Z')) // 23:30 del domingo 6 en Chile
  assert.equal(p.clave, 'd:2026-12-06')
  assert.equal(p.fin.toISOString(), '2026-12-07T03:00:00.000Z')
})

test('mes calendario Chile', () => {
  const p = periodoDe('mensual', new Date('2026-12-31T23:00:00Z')) // 20:00 del 31-dic
  assert.equal(p.clave, 'm:2026-12')
  assert.equal(p.fin.toISOString(), '2027-01-01T03:00:00.000Z')
})

test('periodosQueVencen cuenta 3 días completos', () => {
  const ps = periodosQueVencen('diario', new Date('2026-12-01T15:00:00Z'), new Date('2026-12-04T12:00:00Z'))
  assert.deepEqual(ps.map(p => p.clave), ['d:2026-12-01', 'd:2026-12-02', 'd:2026-12-03'])
})

test('diarias: suman los días hechos y los no hechos no restan', () => {
  const sel: Seleccion[] = [{ id: 1, perfil_id: 1, tarea_id: 1, desde: '2026-12-01T15:00:00Z', hasta: null }]
  const comp: Completada[] = [
    { id: 1, perfil_id: 1, tarea_id: 1, puntos: 2, periodo: 'd:2026-12-01', completada_en: '2026-12-01T20:00:00Z' },
    { id: 2, perfil_id: 1, tarea_id: 1, puntos: 2, periodo: 'd:2026-12-03', completada_en: '2026-12-03T20:00:00Z' },
  ]
  const ahora = new Date('2026-12-04T12:00:00Z')
  const movs = movimientos(tareas, sel, comp, ahora)
  const tot = totalesSemana(movs, semanaDe(ahora))
  assert.equal(tot.get(1), 2 + 2) // el día 2 sin hacer no resta
})

test('selección liberada deja de generar no cumplidas', () => {
  const sel: Seleccion[] = [{ id: 1, perfil_id: 2, tarea_id: 2, desde: '2026-11-20T12:00:00Z', hasta: '2026-12-03T12:00:00Z' }]
  const ahora = new Date('2026-12-20T12:00:00Z')
  const movs = movimientos(tareas, sel, [], ahora)
  // Semanas que vencieron mientras estaba tomada: cierre 23-nov y 30-nov (lunes 01:00 UTC)
  assert.equal(movs.length, 2)
  assert.ok(movs.every(m => m.tipo === 'no_cumplida' && m.puntos === 0))
  assert.equal(semanasCerradas(movs, ahora).length >= 2, true)
})

test('tarea transferida: suma al que la hizo y no resta al dueño', () => {
  const sel: Seleccion[] = [{ id: 1, perfil_id: 2, tarea_id: 1, desde: '2026-12-01T15:00:00Z', hasta: null }]
  const comp: Completada[] = [
    // El perfil 1 hizo la tarea del perfil 2 el día 2 (transferencia aprobada)
    { id: 1, perfil_id: 1, tarea_id: 1, puntos: 2, periodo: 'd:2026-12-02', completada_en: '2026-12-02T20:00:00Z' },
  ]
  const ahora = new Date('2026-12-03T12:00:00Z')
  const tot = totalesSemana(movimientos(tareas, sel, comp, ahora), semanaDe(ahora))
  assert.equal(tot.get(1), 2)
  assert.equal(tot.get(2) ?? 0, 0) // diaria: el día 1 sin hacer no resta
})

test('saldo descuenta canjes', () => {
  const sel: Seleccion[] = [{ id: 1, perfil_id: 1, tarea_id: 2, desde: '2026-12-01T15:00:00Z', hasta: null }]
  const comp: Completada[] = [{ id: 1, perfil_id: 1, tarea_id: 2, puntos: 5, periodo: periodoDe('semanal', new Date('2026-12-02T12:00:00Z')).clave, completada_en: '2026-12-02T12:00:00Z' }]
  const movs = movimientos(tareas, sel, comp, new Date('2026-12-03T12:00:00Z'))
  assert.equal(saldo(movs, [{ id: 1, recompensa_id: 1, perfil_id: 1, puntos: 3, creado_en: '2026-12-03T00:00:00Z' }], 1), 2)
  // El total histórico no baja al gastar.
  assert.equal(ganadoTotal(movs, 1), 5)
  assert.equal(ganadoTotal(movs, 2), 0)
})

test('mesDe con desplazamiento cruza el año', () => {
  const m = mesDe(new Date('2026-01-15T12:00:00Z'), -1)
  assert.equal(m.clave, 'm:2025-12')
  assert.equal(m.fin.toISOString(), '2026-01-01T03:00:00.000Z')
})

test('quincena: dos semanas de puntaje, cierra domingo 22:00 por medio', () => {
  const a = periodoDe('quincenal', new Date('2026-12-08T12:00:00Z'))
  const b = periodoDe('quincenal', new Date('2026-12-15T12:00:00Z'))
  assert.equal(a.clave, b.clave)
  const horas = (a.fin.getTime() - a.inicio.getTime()) / 3.6e6
  assert.ok(horas >= 335 && horas <= 337)
  assert.equal(periodoDe('quincenal', a.fin).inicio.toISOString(), a.fin.toISOString())
})

test('a pedido: suma cada vez y nunca resta', () => {
  const t: Tarea[] = [{ id: 9, nombre: 'Comprar gas', periodicidad: 'a_pedido', puntos: 3, activa: true }]
  const sel: Seleccion[] = [{ id: 1, perfil_id: 1, tarea_id: 9, desde: '2026-11-01T12:00:00Z', hasta: null }]
  const comp: Completada[] = [
    { id: 1, perfil_id: 1, tarea_id: 9, puntos: 3, periodo: 'p:a', completada_en: '2026-12-08T12:00:00Z' },
    { id: 2, perfil_id: 1, tarea_id: 9, puntos: 3, periodo: 'p:b', completada_en: '2026-12-09T12:00:00Z' },
  ]
  const ahora = new Date('2026-12-10T12:00:00Z')
  const movs = movimientos(t, sel, comp, ahora)
  assert.equal(movs.length, 2)
  assert.equal(totalesSemana(movs, semanaDe(ahora)).get(1), 6)
})

test('normaliza periodicidades del Excel real', () => {
  assert.equal(normalizarPeriodicidad('Quincenal '), 'quincenal')
  assert.equal(normalizarPeriodicidad('cuando sea necesario'), 'a_pedido')
  assert.equal(normalizarPeriodicidad('Cuando  sea necesario'), 'a_pedido')
  assert.equal(normalizarPeriodicidad('Semanal'), 'semanal')
})

test('ajustes: la resta cuenta al crearse; la suma solo si fue aprobada, en la semana de aprobación', () => {
  const base = { motivo: 'x', resuelto_por: null, resuelto_en: null }
  const aj: Ajuste[] = [
    { ...base, id: 1, perfil_id: 1, tipo: 'resta', puntos: 3, estado: 'aplicada', creado_en: '2026-03-03T12:00:00Z' },
    { ...base, id: 2, perfil_id: 1, tipo: 'suma', puntos: 5, estado: 'pendiente', creado_en: '2026-03-03T12:00:00Z' },
    { ...base, id: 3, perfil_id: 1, tipo: 'suma', puntos: 4, estado: 'rechazada', creado_en: '2026-03-03T12:00:00Z', resuelto_en: '2026-03-04T12:00:00Z' },
    // Pedida el domingo antes del cierre, aprobada después: cuenta en la semana siguiente.
    { ...base, id: 4, perfil_id: 1, tipo: 'suma', puntos: 7, estado: 'aprobada', creado_en: '2026-03-08T20:00:00Z', resuelto_en: '2026-03-09T13:00:00Z', resuelto_por: 2 },
  ]
  const movs = movimientos([], [], [], new Date('2026-03-12T12:00:00Z'), aj)
  assert.equal(movs.length, 2)
  assert.equal(totalesSemana(movs, semanaDe(new Date('2026-03-03T12:00:00Z'))).get(1), -3)
  assert.equal(totalesSemana(movs, semanaDe(new Date('2026-03-10T12:00:00Z'))).get(1), 7)
  assert.equal(saldo(movs, [], 1), 4)
})

test('no cumplir una tarea no resta: queda en 0 y no baja el puntaje ni el saldo', () => {
  const sel: Seleccion[] = [{ id: 1, perfil_id: 1, tarea_id: 2, desde: '2026-11-30T12:00:00Z', hasta: null }]
  const ahora = new Date('2026-12-08T12:00:00Z') // la semana del 30-nov ya cerró sin completar "Aspirar"
  const movs = movimientos(tareas, sel, [], ahora)
  const nc = movs.filter(m => m.tipo === 'no_cumplida')
  assert.equal(nc.length, 1)
  assert.equal(nc[0].puntos, 0)
  assert.equal(totalesSemana(movs, semanaDe(new Date('2026-12-03T12:00:00Z'))).get(1), 0)
  assert.equal(saldo(movs, [], 1), 0)
  assert.ok(movs.every(m => m.puntos >= 0))
})

test('compartida: suma a quien la hace cada vez y nunca queda como no cumplida', () => {
  const t: Tarea[] = [{ id: 5, nombre: 'Guardar loza', periodicidad: 'diario', puntos: 1, activa: true, compartida: true }]
  // Aunque quedara una selección antigua, una compartida no genera no cumplidas.
  const sel: Seleccion[] = [{ id: 1, perfil_id: 2, tarea_id: 5, desde: '2026-11-30T12:00:00Z', hasta: null }]
  const comp: Completada[] = [
    { id: 1, perfil_id: 1, tarea_id: 5, puntos: 1, periodo: 'p:a', completada_en: '2026-12-01T15:00:00Z' },
    { id: 2, perfil_id: 2, tarea_id: 5, puntos: 1, periodo: 'p:b', completada_en: '2026-12-01T23:00:00Z' },
    { id: 3, perfil_id: 1, tarea_id: 5, puntos: 1, periodo: 'p:c', completada_en: '2026-12-02T15:00:00Z' },
  ]
  const ahora = new Date('2026-12-05T12:00:00Z')
  const movs = movimientos(t, sel, comp, ahora)
  assert.equal(movs.filter(m => m.tipo === 'no_cumplida').length, 0)
  const tot = totalesSemana(movs, semanaDe(ahora))
  assert.equal(tot.get(1), 2)
  assert.equal(tot.get(2), 1)
  assert.equal(porVez(t[0]), true)
  assert.equal(completadaEnPeriodoActual(t[0], comp, ahora), undefined) // siempre se puede volver a marcar
})
