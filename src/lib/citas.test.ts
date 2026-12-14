import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumenMensaje } from './citas.ts'

test('cita el texto en una sola línea', () => {
  assert.equal(resumenMensaje({ texto: '  Hola\n  ¿cómo  estás? ' }), 'Hola ¿cómo estás?')
})

test('foto con y sin comentario, también vencida', () => {
  assert.equal(resumenMensaje({ texto: '', foto: 'chat/x.jpg' }), '📷 Foto')
  assert.equal(resumenMensaje({ texto: 'El living', foto: 'chat/x.jpg' }), '📷 El living')
  assert.equal(resumenMensaje({ texto: '', foto: null, foto_vencida: true }), '📷 Foto')
})

test('invitación por su título', () => {
  assert.equal(resumenMensaje({ texto: '💌 Te invité: Cena', invitacion: { formato: 'elegante', titulo: 'Cena', inicio: '2026-12-28T23:00:00Z', duracion_min: 120, lugar: null, mensaje: null, estado: 'pendiente' } }), '📅 Cena')
})
