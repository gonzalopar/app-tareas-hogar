import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avisosDeFechas, elegirPanorama, esDueno, proximaOcurrencia, resumen, tocaSugerencia, AJUSTES_INICIALES, type FechaClave, type Panorama, type Plan } from './pololeo.ts'

const pan = (id: number, categoria: Panorama['categoria'], archivado = false): Panorama =>
  ({ id, titulo: `P${id}`, categoria, costo_estimado: null, notas: null, archivado, creado_en: '2026-01-01T00:00:00Z' })
const plan = (id: number, panorama_id: number, estado: Plan['estado'], creado_en: string, extra: Partial<Plan> = {}): Plan => ({
  id, panorama_id, gusto_id: null, titulo: `P${panorama_id}`, categoria: 'comida', estado, automatica: false, inicio: null, duracion_min: null,
  lugar: null, notas: null, evento_id: null, gasto: null, nota: null, comentario: null, repetir: null, creado_en, realizado_en: null, ...extra,
})

test('esDueno ignora mayúsculas y espacios', () => {
  assert.equal(esDueno(' gonzalo '), true)
  assert.equal(esDueno('Pacita'), false)
})

test('próxima ocurrencia anual, cuenta años y pasa al año siguiente', () => {
  assert.deepEqual(proximaOcurrencia({ fecha: '2018-12-20', anual: true }, '2026-12-14'), { dia: '2026-12-20', dias: 6, anos: 8 })
  assert.deepEqual(proximaOcurrencia({ fecha: '2018-03-01', anual: true }, '2026-12-14'), { dia: '2027-03-01', dias: 77, anos: 9 })
  assert.equal(proximaOcurrencia({ fecha: '2026-12-01', anual: false }, '2026-12-14'), null)
  assert.equal(proximaOcurrencia({ fecha: '2024-02-29', anual: true }, '2027-01-10')?.dia, '2027-02-28')
})

test('avisos de fechas: solo los días configurados y desde la hora del aviso', () => {
  const f: FechaClave = { id: 7, nombre: 'Aniversario', fecha: '2019-12-28', anual: true, avisos: [14, 3, 0], creada_en: '' }
  // 14-dic-2026 11:00 en Chile (UTC−3 en verano).
  assert.deepEqual(avisosDeFechas([f], new Date('2026-12-14T14:00:00Z'), 10).map(a => a.clave), ['pf|7|2026-12-28|14'])
  assert.deepEqual(avisosDeFechas([f], new Date('2026-12-14T12:00:00Z'), 10), []) // 09:00, aún no
  assert.deepEqual(avisosDeFechas([f], new Date('2026-12-15T14:00:00Z'), 10), [])
})

test('elegir panorama: no repite los que están en curso ni archivados', () => {
  const ps = [pan(1, 'comida'), pan(2, 'salida'), pan(3, 'viaje', true)]
  const planes = [plan(1, 1, 'planificado', '2026-12-10T00:00:00Z')]
  for (const x of [0, 0.5, 0.99]) assert.equal(elegirPanorama(ps, planes, new Date('2026-12-14T00:00:00Z'), () => x)?.id, 2)
  assert.equal(elegirPanorama([pan(3, 'viaje', true)], [], new Date()), null)
})

test('elegir panorama: prefiere otra categoría y castiga "no repetir"', () => {
  const ahora = new Date('2026-12-14T00:00:00Z')
  const ps = [pan(1, 'comida'), pan(2, 'salida')]
  const planes = [plan(1, 1, 'realizado', '2026-12-01T00:00:00Z', { realizado_en: '2026-12-02T00:00:00Z', repetir: false })]
  let veces2 = 0
  for (let i = 0; i < 100; i++) if (elegirPanorama(ps, planes, ahora, () => i / 100)?.id === 2) veces2++
  assert.ok(veces2 > 90, `salida debería ganar casi siempre (${veces2})`)
})

test('sugerencia automática: día, hora y frecuencia', () => {
  const a = { ...AJUSTES_INICIALES, dia_semana: 3, hora: 12, cada_semanas: 2 }
  const mie = new Date('2026-12-16T15:30:00Z') // miércoles 12:30 en Chile
  assert.equal(tocaSugerencia(a, [], mie), true)
  assert.equal(tocaSugerencia(a, [], new Date('2026-12-16T14:30:00Z')), false) // 11:30
  assert.equal(tocaSugerencia(a, [], new Date('2026-12-17T15:30:00Z')), false) // jueves
  const hace1 = [plan(1, 1, 'descartado', '2026-12-09T15:00:00Z', { automatica: true })]
  assert.equal(tocaSugerencia(a, hace1, mie), false)
  const hace2 = [plan(1, 1, 'descartado', '2026-12-02T15:00:00Z', { automatica: true })]
  assert.equal(tocaSugerencia(a, hace2, mie), true)
  assert.equal(tocaSugerencia({ ...a, sugerencias: false }, [], mie), false)
})

test('resumen del registro', () => {
  const ahora = new Date('2026-12-14T15:00:00Z')
  const planes = [
    plan(1, 1, 'realizado', '2026-12-01T00:00:00Z', { realizado_en: '2026-12-10T23:00:00Z', gasto: 50000, nota: 5 }),
    plan(2, 2, 'realizado', '2026-11-01T00:00:00Z', { realizado_en: '2026-11-20T23:00:00Z', gasto: 20000, nota: 4 }),
    plan(3, 2, 'cancelado', '2026-12-01T00:00:00Z'),
  ]
  assert.deepEqual(resumen(planes, ahora), { diasDesdeUltimo: 4, esteMes: 1, notaPromedio: 4.5, total: 2 })
  assert.equal(resumen([], ahora).diasDesdeUltimo, null)
})

test('instante y partes en hora de Chile', async () => {
  const { instanteDe, partesDe } = await import('./pololeo.ts')
  assert.equal(instanteDe('2026-12-20', '20:30').toISOString(), '2026-12-20T23:30:00.000Z')
  assert.deepEqual(partesDe('2026-12-20T23:30:00.000Z'), { dia: '2026-12-20', hora: '20:30' })
})

test('sugerencias: alterna entre lo que ella quiere y el banco', async () => {
  const { elegirSugerencia, elegirGusto } = await import('./pololeo.ts')
  const ahora = new Date('2026-12-14T15:00:00Z')
  const g = (id: number, creado_en: string, extra = {}) => ({ id, texto: `G${id}`, tipo: 'quiere' as const, categoria: 'regalo' as const, listo_en: null, creado_en, ...extra })
  const gustos = [g(1, '2026-12-01T00:00:00Z'), g(2, '2026-11-01T00:00:00Z'), g(3, '2026-12-12T00:00:00Z'), g(4, '2026-10-01T00:00:00Z', { listo_en: '2026-10-05T00:00:00Z' })]
  // El más antiguo pendiente, anotado hace al menos una semana.
  assert.equal(elegirGusto(gustos, [], ahora)?.id, 2)
  assert.equal(elegirSugerencia([pan(1, 'comida')], gustos, [], ahora)?.tipo, 'gusto')
  // Si la anterior fue de un gusto, ahora va un panorama.
  const previa = [{ ...plan(9, 0, 'descartado', '2026-12-10T00:00:00Z'), panorama_id: null, gusto_id: 2 }]
  assert.equal(elegirSugerencia([pan(1, 'comida')], gustos, previa, ahora)?.tipo, 'panorama')
  // El gusto rechazado hace poco no se repite: va el siguiente.
  assert.equal(elegirGusto(gustos, previa, ahora)?.id, 1)
  // Sin panoramas disponibles, igual sugiere el gusto.
  assert.equal(elegirSugerencia([], gustos, previa, ahora)?.tipo, 'gusto')
})

test('enlace de Google Calendar con invitado', async () => {
  const { enlaceGoogleCalendar } = await import('./pololeo.ts')
  const u = new URL(enlaceGoogleCalendar({ titulo: 'Cena', inicio: '2026-12-20T23:00:00.000Z', duracion_min: 120, lugar: 'Barrio Italia', notas: null }, ['el@example.com']))
  assert.equal(u.searchParams.get('action'), 'TEMPLATE')
  assert.equal(u.searchParams.get('dates'), '20261220T230000Z/20261221T010000Z')
  assert.equal(u.searchParams.get('add'), 'el@example.com')
  assert.equal(u.searchParams.get('location'), 'Barrio Italia')
})
