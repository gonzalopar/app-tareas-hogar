import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diasPara, formato, responder, textoCuenta, type Invitacion } from './invitacion.ts'

const inv: Invitacion = { formato: 'elegante', titulo: 'Aniversario', inicio: '2026-12-28T23:00:00Z', duracion_min: 180, lugar: null, mensaje: null, estado: 'pendiente' }

test('cuenta regresiva en días de calendario de Chile', () => {
  const ahora = new Date('2026-12-14T19:00:00Z') // lunes 14, 16:00 en Chile
  assert.equal(diasPara(inv.inicio, ahora), 14)
  assert.equal(textoCuenta('2026-12-15T02:30:00Z', ahora), 'Es hoy') // 23:30 del 14 en Chile
  assert.equal(textoCuenta('2026-12-15T12:00:00Z', ahora), 'Es mañana')
  assert.equal(textoCuenta('2026-12-10T12:00:00Z', ahora), 'Ya pasó')
})

test('formato desconocido cae en el primero', () => {
  assert.equal(formato('x').id, 'romantica')
  assert.equal(formato('ruta').aceptar, '¡Vamos! 🥾')
})

test('respuestas cambian el estado y generan el mensaje', () => {
  assert.equal(responder(inv, { tipo: 'aceptar' }).invitacion.estado, 'aceptada')
  const no = responder(inv, { tipo: 'rechazar', nota: 'Tengo turno' })
  assert.equal(no.invitacion.estado, 'rechazada')
  assert.match(no.texto, /No puedo ir a: Aniversario\nTengo turno/)
  const p = responder(inv, { tipo: 'proponer', inicio: '2026-12-29T23:00:00Z', nota: null })
  assert.equal(p.invitacion.estado, 'propuesta')
  const ok = responder(p.invitacion, { tipo: 'aceptar_cambio' })
  assert.equal(ok.invitacion.inicio, '2026-12-29T23:00:00Z')
  assert.equal(ok.invitacion.estado, 'aceptada')
  assert.equal(ok.invitacion.propuesta, null)
  const m = responder(p.invitacion, { tipo: 'mantener' })
  assert.equal(m.invitacion.inicio, inv.inicio)
  assert.equal(m.invitacion.estado, 'pendiente')
})

test('infoDe: un diseño de plantilla usa sus propios textos y emoji', async () => {
  const { infoDe } = await import('./invitacion.ts')
  const { ESTILO_INICIAL } = await import('./tienda.ts')
  assert.equal(infoDe({ formato: 'gala' }).id, 'gala')
  const f = infoDe({ formato: 'noche-x1', plantilla: { nombre: 'Noche', estilo: { ...ESTILO_INICIAL, aceptar: 'Voy', emoji: '🌙' }, imagen: null } })
  assert.equal(f.id, 'plantilla'); assert.equal(f.aceptar, 'Voy'); assert.equal(f.emoji, '🌙'); assert.equal(f.nombre, 'Noche')
})
