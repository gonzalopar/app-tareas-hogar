import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anguloPara, azar, elegidaActual, enRuleta, porcionEn, type Pelicula } from './ruleta.ts'

const p = (id: number, de: number, extra: Partial<Pelicula> = {}): Pelicula =>
  ({ id, titulo: 'P' + id, propuesta_por: de, creada_en: '2026-12-01T00:00:00Z', elegida_en: null, vista_en: null, ...extra })

test('intercala por quien propuso y deja fuera las vistas', () => {
  const ps = [p(1, 1), p(2, 1), p(3, 1), p(4, 2), p(5, 2, { vista_en: '2026-12-02T00:00:00Z' }), p(6, 2)]
  assert.deepEqual(enRuleta(ps).map(x => x.id), [1, 4, 2, 6, 3])
})

test('el orden no depende del orden de llegada', () => {
  const ps = [p(4, 2), p(1, 1), p(2, 1)]
  assert.deepEqual(enRuleta(ps).map(x => x.id), enRuleta([...ps].reverse()).map(x => x.id))
})

test('la elegida es la más reciente que aún no se ve', () => {
  const ps = [
    p(1, 1, { elegida_en: '2026-12-01T20:00:00Z' }),
    p(2, 2, { elegida_en: '2026-12-03T20:00:00Z', vista_en: '2026-12-03T23:00:00Z' }),
    p(3, 2, { elegida_en: '2026-12-02T20:00:00Z' }),
    p(4, 1),
  ]
  assert.equal(elegidaActual(ps)?.id, 3)
  assert.equal(elegidaActual([p(1, 1)]), null)
})

test('el ángulo deja la porción elegida bajo el puntero', () => {
  for (const n of [1, 2, 3, 7, 12]) {
    for (let i = 0; i < n; i++) {
      for (const d of [-0.5, 0, 0.5]) {
        assert.equal(porcionEn(anguloPara(i, n, d) + 360 * 6, n), i, `n=${n} i=${i} d=${d}`)
      }
    }
  }
})

test('azar queda en rango y reparte entre todas', () => {
  const vistos = new Set<number>()
  for (let k = 0; k < 2000; k++) { const v = azar(5); assert.ok(v >= 0 && v < 5); vistos.add(v) }
  assert.equal(vistos.size, 5)
})
