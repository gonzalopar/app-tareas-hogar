import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describir, enLinea, ordenValida } from './ordenes.ts'

test('acepta solo acciones de la lista de cada dispositivo', () => {
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'apagar' }), true)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'bloquear' }), true)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'bloquear' }), false)
  assert.equal(ordenValida({ dispositivo: 'tv2', accion: 'volumen_subir' }), true)
  assert.equal(ordenValida({ dispositivo: 'tv2', accion: 'bloquear' }), false)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'ejecutar', params: { cmd: 'del' } }), false)
})

test('valida los parámetros', () => {
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'https://www.youtube.com' } }), true)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'file:///C:/Windows' } }), false)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'https://a b' } }), false)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'youtube', params: { video_id: 'dQw4w9WgXcQ' } }), true)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'youtube', params: { video_id: 'x"; rm' } }), false)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'tecla', params: { boton: 'ENTER' } }), true)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'tecla', params: { boton: 'POWER' } }), false)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'volumen', params: { nivel: 30 } }), true)
  assert.equal(ordenValida({ dispositivo: 'tv', accion: 'volumen', params: { nivel: 150 } }), false)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'multimedia', params: { tecla: 'siguiente' } }), true)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'interpretar', params: { texto: 'pon Netflix' } }), true)
  assert.equal(ordenValida({ dispositivo: 'pc', accion: 'interpretar', params: { texto: '  ' } }), false)
})

test('describe las órdenes para el historial', () => {
  assert.equal(describir({ dispositivo: 'tv', accion: 'volumen_subir' }), 'TV · Volumen +')
  assert.equal(describir({ dispositivo: 'tv2', accion: 'apagar' }), 'TV 2 · Apagar')
  assert.equal(describir({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'https://youtube.com' } }), 'PC · Abrir youtube.com')
  assert.equal(describir({ dispositivo: 'tv', accion: 'youtube', params: { video_id: 'x', titulo: 'Tú sí sabes quererme' } }), 'TV · YouTube: Tú sí sabes quererme')
  assert.equal(describir({ dispositivo: 'tv', accion: 'apagar', descripcion: 'Apagar la tele' }), 'Apagar la tele')
  assert.equal(describir({ dispositivo: 'pc', accion: 'interpretar', params: { texto: 'baja el volumen' } }), 'Voz: “baja el volumen”')
})

test('el agente está en línea si latió hace menos de 90 s', () => {
  const ahora = Date.parse('2026-12-14T12:00:00Z')
  assert.equal(enLinea({ id: 'pc', visto_en: '2026-12-14T11:59:00Z', info: {} }, ahora), true)
  assert.equal(enLinea({ id: 'pc', visto_en: '2026-12-14T11:58:00Z', info: {} }, ahora), false)
  assert.equal(enLinea(null, ahora), false)
})
