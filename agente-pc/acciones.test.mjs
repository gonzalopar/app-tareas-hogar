import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscarApp, comandoPc, motivoRechazo } from './acciones.mjs'

test('rechaza acciones y parámetros fuera de la lista', () => {
  assert.equal(motivoRechazo({ dispositivo: 'tv', accion: 'apagar' }), null)
  assert.match(motivoRechazo({ dispositivo: 'pc', accion: 'ejecutar', params: { cmd: 'del' } }), /no permitida/)
  assert.match(motivoRechazo({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'file:///C:/' } }), /url/)
  assert.match(motivoRechazo({ dispositivo: 'tv', accion: 'youtube', params: { video_id: '"&calc' } }), /video_id/)
  assert.match(motivoRechazo({ dispositivo: 'tv', accion: 'volumen', params: { nivel: 3.5 } }), /nivel/)
  assert.equal(motivoRechazo({ dispositivo: 'tv', accion: 'tecla', params: { boton: 'ENTER' } }), null)
})

test('arma los comandos de Windows sin shell', () => {
  assert.deepEqual(comandoPc('abrir_url', { url: 'https://a.cl/?x=1&y=2' }), ['rundll32.exe', ['url.dll,FileProtocolHandler', 'https://a.cl/?x=1&y=2']])
  assert.deepEqual(comandoPc('youtube', { video_id: 'dQw4w9WgXcQ' })[1][1], 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.match(comandoPc('volumen_subir')[1][3], /\[char\]175/)
  assert.match(comandoPc('multimedia', { tecla: 'siguiente' })[1][3], /\[char\]176/)
  assert.deepEqual(comandoPc('cancelar_apagado'), ['shutdown.exe', ['/a']])
})

test('encuentra apps por id o nombre', () => {
  const apps = [{ id: 'youtube.leanback.v4', titulo: 'YouTube' }, { id: 'netflix', titulo: 'Netflix' }, { id: 'com.disney.disneyplus-prod', titulo: 'Disney+' }]
  assert.equal(buscarApp(apps, 'netflix').id, 'netflix')
  assert.equal(buscarApp(apps, 'Disney').id, 'com.disney.disneyplus-prod')
  assert.equal(buscarApp(apps, 'youtube.leanback.v4').titulo, 'YouTube')
  assert.equal(buscarApp(apps, 'Spotify'), null)
})
