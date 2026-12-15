import { test } from 'node:test'
import assert from 'node:assert/strict'
import { argumentosClaude, buscarApp, comandoPc, ipDeMac, leerSalidaClaude, motivoRechazo } from './acciones.mjs'

test('rechaza acciones y parámetros fuera de la lista', () => {
  assert.equal(motivoRechazo({ dispositivo: 'tv', accion: 'apagar' }), null)
  assert.match(motivoRechazo({ dispositivo: 'pc', accion: 'ejecutar', params: { cmd: 'del' } }), /no permitida/)
  assert.match(motivoRechazo({ dispositivo: 'pc', accion: 'abrir_url', params: { url: 'file:///C:/' } }), /url/)
  assert.match(motivoRechazo({ dispositivo: 'tv', accion: 'youtube', params: { video_id: '"&calc' } }), /video_id/)
  assert.match(motivoRechazo({ dispositivo: 'tv', accion: 'volumen', params: { nivel: 3.5 } }), /nivel/)
  assert.equal(motivoRechazo({ dispositivo: 'tv', accion: 'tecla', params: { boton: 'ENTER' } }), null)
  assert.equal(motivoRechazo({ dispositivo: 'tv2', accion: 'tecla', params: { boton: 'HOME' } }), null)
  assert.match(motivoRechazo({ dispositivo: 'tv3', accion: 'apagar' }), /desconocido/)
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

test('lee la salida de claude -p y separa lo que pide confirmar', () => {
  const salida = JSON.stringify({ type: 'result', is_error: false, structured_output: { respuesta: 'Listo', ordenes: [
    { dispositivo: 'tv', accion: 'youtube', params: { consulta: 'Mon Laferte karaoke', app: null, url: null, boton: null, tecla: null, nivel: null, activo: null, texto: null } },
    { dispositivo: 'tv', accion: 'volumen_bajar', params: { consulta: null } },
    { dispositivo: 'tv2', accion: 'apagar', params: {} },
    { dispositivo: 'pc', accion: 'apagar', params: {} },
    { dispositivo: 'pc', accion: 'abrir_url', params: { url: 'file:///C:/' } },
    { dispositivo: 'pc', accion: 'interpretar', params: { texto: 'bucle' } },
  ] } })
  const r = leerSalidaClaude(salida)
  assert.equal(r.respuesta, 'Listo')
  assert.deepEqual(r.ordenes, [
    { dispositivo: 'tv', accion: 'youtube', params: { consulta: 'Mon Laferte karaoke' } },
    { dispositivo: 'tv', accion: 'volumen_bajar', params: {} },
    { dispositivo: 'tv2', accion: 'apagar', params: {} },
  ])
  assert.deepEqual(r.por_confirmar, [{ dispositivo: 'pc', accion: 'apagar', params: {} }])
})

test('un error de Claude Code se informa', () => {
  assert.throws(() => leerSalidaClaude(JSON.stringify({ is_error: true, result: 'Not logged in' })), /Not logged in/)
})

test('claude -p usa la sesión iniciada (sin --bare) y no pide permisos', () => {
  const a = argumentosClaude([{ id: 'tv', nombre: 'living', apps: ['YouTube'] }, { id: 'tv2', nombre: 'dormitorio', apps: ['Netflix'] }], undefined)
  assert.ok(a.includes('-p') && !a.includes('--bare'))
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'dontAsk')
  const prompt = a[a.indexOf('--append-system-prompt') + 1]
  assert.match(prompt, /"tv": televisor LG webOS del living.*YouTube/)
  assert.match(prompt, /"tv2": televisor LG webOS del dormitorio.*Netflix/)
  assert.ok(JSON.parse(a[a.indexOf('--json-schema') + 1]).properties.ordenes)
})

test('encuentra la IP de una TV por su MAC en la tabla ARP de Windows', () => {
  const arp = `
Interfaz: 192.168.0.3 --- 0x7
  Dirección de Internet          Dirección física      Tipo
  192.168.0.1           50-a5-dc-dc-12-f3     dinámico
  192.168.0.4           d8-74-ef-98-4d-96     dinámico
  192.168.0.12          b0-37-95-4c-1f-30     dinámico
  192.168.0.255         ff-ff-ff-ff-ff-ff     estático`
  assert.equal(ipDeMac(arp, 'B0:37:95:4C:1F:30'), '192.168.0.12')
  assert.equal(ipDeMac(arp, 'd8-74-ef-98-4d-96'), '192.168.0.4')
  assert.equal(ipDeMac(arp, '00:11:22:33:44:55'), null)
  assert.equal(ipDeMac(arp, undefined), null)
})
