import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gastoTienda, luchadorDe, personajeDeInvitacion, tiene, vitrina, type Articulo, type Compra } from './tienda.ts'
import { saldo } from './puntaje.ts'

const articulos: Articulo[] = [
  { id: 'guerrero', ranura: 'luchador', precio: 0, activo: true, orden: 1 },
  { id: 'druida', ranura: 'luchador', precio: 0, activo: true, orden: 2 },
  { id: 'galan', ranura: 'personaje', precio: 0, activo: true, orden: 1 },
  { id: 'excursionista', ranura: 'personaje', precio: 40, activo: false, orden: 2 },
  { id: 'gala', ranura: 'formato', precio: 50, activo: true, orden: 3 },
]
const compras: Compra[] = [{ perfil_id: 2, articulo: 'gala', puntos: 50, comprado_en: '2026-12-01T00:00:00Z' }]

test('lo incluido (precio 0) lo tienen ambos; lo comprado solo quien lo compró', () => {
  assert.equal(tiene(1, 'guerrero', articulos, compras), true)
  assert.equal(tiene(2, 'gala', articulos, compras), true)
  assert.equal(tiene(1, 'gala', articulos, compras), false)
  assert.equal(tiene(1, 'no-existe', articulos, compras), false)
})

test('la vitrina oculta lo retirado de la venta salvo que ya lo tengas, en orden', () => {
  assert.deepEqual(vitrina('personaje', articulos, 1, compras).map(a => a.id), ['galan'])
  const conCompra: Compra[] = [...compras, { perfil_id: 1, articulo: 'excursionista', puntos: 40, comprado_en: '2026-12-02T00:00:00Z' }]
  assert.deepEqual(vitrina('personaje', articulos, 1, conCompra).map(a => a.id), ['galan', 'excursionista'])
  assert.deepEqual(vitrina('luchador', articulos, 1, compras).map(a => a.id), ['guerrero', 'druida'])
})

test('luchador: el equipado si lo tiene; si no, el inicial de cada perfil', () => {
  assert.equal(luchadorDe(1, [], articulos, compras), 'guerrero')
  assert.equal(luchadorDe(2, [], articulos, compras), 'druida')
  assert.equal(luchadorDe(1, [{ perfil_id: 1, ranura: 'luchador', articulo: 'druida' }], articulos, compras), 'druida')
  // Equipado algo que no tiene: vuelve al inicial.
  const caro: Articulo[] = [...articulos, { id: 'mago', ranura: 'luchador', precio: 99, activo: true, orden: 3 }]
  assert.equal(luchadorDe(1, [{ perfil_id: 1, ranura: 'luchador', articulo: 'mago' }], caro, compras), 'guerrero')
})

test('personaje de la invitación: sin elegir = el del diseño; null = ninguno', () => {
  assert.equal(personajeDeInvitacion('romantica', undefined), 'galan')
  assert.equal(personajeDeInvitacion('cordillera', undefined), 'excursionista')
  assert.equal(personajeDeInvitacion('fiesta', undefined), 'disco')
  assert.equal(personajeDeInvitacion('gala', undefined), null)
  assert.equal(personajeDeInvitacion('romantica', null), null)
  assert.equal(personajeDeInvitacion('gala', 'excursionista'), 'excursionista')
})

test('las compras de la tienda descuentan del saldo canjeable', () => {
  const movs = [{ perfil_id: 2, tarea_id: 1, puntos: 80, instante: new Date('2026-12-01T00:00:00Z'), tipo: 'completada' as const, periodo: 'x' }]
  assert.equal(gastoTienda(compras, 2), 50)
  assert.equal(saldo(movs, [], 2, compras), 30)
  assert.equal(saldo(movs, [], 2), 80)
})

test('canjes: entrega quien ofrece; si es de la casa, el otro perfil. Cancelado o rechazado no descuenta', async () => {
  const { canjesPendientes, entregaDe } = await import('./tienda.ts')
  const rec = [
    { id: 1, nombre: 'Masaje', puntos: 40, activa: true, ofrece_id: 1 },
    { id: 2, nombre: 'Día libre', puntos: 100, activa: true, ofrece_id: null },
  ]
  const c = (id: number, recompensa_id: number, perfil_id: number, estado: 'pendiente' | 'entregado' | 'cancelado' | 'rechazado') =>
    ({ id, recompensa_id, perfil_id, puntos: 40, creado_en: '2026-12-01T00:00:00Z', estado })
  assert.equal(entregaDe(c(1, 1, 2, 'pendiente'), rec, [1, 2]), 1)
  assert.equal(entregaDe(c(2, 2, 1, 'pendiente'), rec, [1, 2]), 2)
  assert.equal(entregaDe(c(3, 2, 2, 'pendiente'), rec, [1, 2]), 1)
  const canjes = [c(1, 1, 2, 'pendiente'), c(2, 2, 1, 'pendiente'), c(3, 2, 2, 'entregado')]
  const p1 = canjesPendientes(canjes, rec, [1, 2], 1)
  assert.deepEqual(p1.porEntregar.map(x => x.id), [1])
  assert.deepEqual(p1.porRecibir.map(x => x.id), [2])
  const movs = [{ perfil_id: 2, tarea_id: 1, puntos: 100, instante: new Date('2026-12-01T00:00:00Z'), tipo: 'completada' as const, periodo: 'x' }]
  assert.equal(saldo(movs, [c(1, 1, 2, 'pendiente'), c(4, 1, 2, 'cancelado'), c(5, 1, 2, 'rechazado')], 2), 60)
  assert.equal(saldo(movs, [{ id: 9, recompensa_id: 1, perfil_id: 2, puntos: 10, creado_en: '2026-01-01T00:00:00Z' }], 2), 90) // sin estado = entregado
})

test('rareza por precio: hasta 15 común, 30 infrecuente, 80 raro, 150 épico; más, legendario', async () => {
  const { rarezaDe } = await import('./tienda.ts')
  assert.deepEqual([0, 15, 16, 30, 31, 80, 81, 150, 151].map(p => rarezaDe(p)), ['comun', 'comun', 'infrecuente', 'infrecuente', 'raro', 'raro', 'epico', 'epico', 'legendario'])
  assert.equal(rarezaDe(0, 'infrecuente'), 'infrecuente')
  assert.equal(rarezaDe(200, 'comun'), 'comun')
  assert.equal(rarezaDe(40, 'otra'), 'raro')
})
