import assert from 'node:assert/strict'
import { test } from 'node:test'
import { semanaDe, semanaAnterior } from './semana.ts'

const iso = (d: Date) => d.toISOString()

test('domingo 21:59 hora Chile pertenece a la semana que cierra ese día', () => {
  // 2026-12-06 es domingo; en diciembre Chile está en UTC-3 (horario de verano).
  const s = semanaDe(new Date('2026-12-07T00:59:00Z')) // 21:59 local
  assert.equal(iso(s.fin), '2026-12-07T01:00:00.000Z')
  assert.equal(iso(s.inicio), '2026-11-30T01:00:00.000Z')
})

test('domingo 22:00 hora Chile abre semana nueva', () => {
  const s = semanaDe(new Date('2026-12-07T01:00:00Z'))
  assert.equal(iso(s.inicio), '2026-12-07T01:00:00.000Z')
  assert.equal(iso(s.fin), '2026-12-14T01:00:00.000Z')
})

test('invierno (UTC-4): cierre domingo 22:00 = lunes 02:00 UTC', () => {
  const s = semanaDe(new Date('2026-07-15T12:00:00Z')) // miércoles
  assert.equal(iso(s.inicio), '2026-07-13T02:00:00.000Z')
  assert.equal(iso(s.fin), '2026-07-20T02:00:00.000Z')
})

test('semana que cruza un cambio de horario dura 7 días ± 1 hora y cierra a las 22:00 local', () => {
  for (const t of ['2026-04-06T12:00:00Z', '2026-09-08T12:00:00Z']) {
    const s = semanaDe(new Date(t))
    const horas = (s.fin.getTime() - s.inicio.getTime()) / 3.6e6
    assert.ok(horas === 167 || horas === 168 || horas === 169, `horas=${horas}`)
    const local = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false })
    assert.match(local.format(s.inicio), /domingo.*22:00/)
    assert.match(local.format(s.fin), /domingo.*22:00/)
  }
})

test('semanaAnterior encadena sin huecos', () => {
  const s = semanaDe(new Date('2026-12-10T12:00:00Z'))
  const a = semanaAnterior(s)
  assert.equal(iso(a.fin), iso(s.inicio))
})
