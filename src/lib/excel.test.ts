import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interpretarFilas } from './excel.ts'

test('acepta el formato real: DIFICULTAD, DESCRIPCIÓN, Quincenal y cuando sea necesario', () => {
  const r = interpretarFilas([
    ['TAREA', 'PERIODICIDAD', 'DIFICULTAD', 'DESCRIPCIÓN'],
    ['Limpiar baño', 'semanal', 4, 'Ducha, wc'],
    ['Cocinar', 'Diario', null, 'Comida completa'],
    ['Cambiar sábanas', 'Quincenal ', 2, null],
    ['Comprar gas', 'cuando sea necesario', 3, 'Pedir y conectar'],
  ])
  assert.deepEqual(r.filas.map(f => [f.nombre, f.periodicidad, f.puntos, f.descripcion]), [
    ['Limpiar baño', 'semanal', 4, 'Ducha, wc'],
    ['Cambiar sábanas', 'quincenal', 2, null],
    ['Comprar gas', 'a_pedido', 3, 'Pedir y conectar'],
  ])
  assert.equal(r.errores.length, 1)
  assert.match(r.errores[0], /Cocinar: no tiene puntos/)
})
