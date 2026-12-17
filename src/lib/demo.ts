import type { Datos } from './datos.ts'
import { periodoDe } from './periodos.ts'

/** Modo demostración, solo en desarrollo (npm run dev → ?demo). Datos ficticios, sin Supabase. */
export const DEMO = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')

export function demoDatos(): Datos {
  const ahora = new Date()
  const hace = (d: number) => new Date(ahora.getTime() - d * 86400000).toISOString()
  const tareas = [
    { id: 1, nombre: 'Lavar la loza', periodicidad: 'diario' as const, puntos: 2, activa: true, descripcion: 'Lavar lo utilizado para la comida completa de 1 día' },
    { id: 2, nombre: 'Sacar la basura', periodicidad: 'diario' as const, puntos: 1, activa: true },
    { id: 3, nombre: 'Limpiar baño', periodicidad: 'semanal' as const, puntos: 4, activa: true, descripcion: 'Barrer o aspirar, ducha, lavamanos, wc, espejo, interruptores' },
    { id: 4, nombre: 'Limpiar baños', periodicidad: 'semanal' as const, puntos: 6, activa: true },
    { id: 5, nombre: 'Cambiar sábanas', periodicidad: 'semanal' as const, puntos: 3, activa: true },
    { id: 6, nombre: 'Limpiar refri profundo', periodicidad: 'mensual' as const, puntos: 3, activa: true, descripcion: 'Limpiar cada una de las repisas y paredes del refrigerador y congelador. Limpiar por fuera.' },
    { id: 7, nombre: 'Regar plantas', periodicidad: 'semanal' as const, puntos: 2, activa: true },
    { id: 8, nombre: 'Guardar la loza', periodicidad: 'a_pedido' as const, puntos: 1, activa: true, compartida: true },
  ]
  const sel = (id: number, p: number, t: number) => ({ id, perfil_id: p, tarea_id: t, desde: hace(20), hasta: null })
  const comp = (id: number, p: number, t: number, dias: number) => {
    const tarea = tareas.find(x => x.id === t)!
    const en = new Date(ahora.getTime() - dias * 86400000)
    return { id, perfil_id: p, tarea_id: t, puntos: tarea.puntos, periodo: periodoDe(tarea.periodicidad, en).clave, completada_en: en.toISOString() }
  }
  const completadas = []
  let n = 1
  for (let d = 0; d < 20; d++) {
    if (d !== 3 && d !== 9) completadas.push(comp(n++, 1, 1, d))
    if (d !== 5) completadas.push(comp(n++, 2, 2, d))
  }
  for (let w = 0; w < 3; w++) {
    completadas.push(comp(n++, 1, 3, w * 7 + 1))
    if (w !== 1) completadas.push(comp(n++, 2, 4, w * 7 + 2))
    completadas.push(comp(n++, 2, 5, w * 7 + 3))
  }
  completadas.push(comp(n++, 1, 6, 12))
  // Compartida: cada vez suma a quien la hizo; la clave es única por vez.
  for (const [p, dias] of [[1, 0.2], [2, 0.5], [2, 1], [1, 1.4]] as const) {
    const en = new Date(ahora.getTime() - dias * 86400000)
    completadas.push({ id: n++, perfil_id: p, tarea_id: 8, puntos: 1, periodo: `p:demo${n}`, completada_en: en.toISOString() })
  }
  return {
    perfiles: [{ id: 1, nombre: 'Gonzalo' }, { id: 2, nombre: 'Pacita' }],
    tareas,
    selecciones: [sel(1, 1, 1), sel(2, 2, 2), sel(3, 1, 3), sel(4, 2, 4), sel(5, 2, 5), sel(6, 1, 6)],
    completadas,
    solicitudes: [
      { id: 1, tarea_id: 6, periodo: periodoDe('mensual', ahora).clave, solicitante_id: 2, destinatario_id: 1, estado: 'pendiente' as const, creada_en: hace(0.1), resuelta_en: null },
    ],
    transferencias: true,
    recompensas: [
      { id: 1, nombre: 'Elegir la película del viernes', puntos: 30, activa: true, ofrece_id: null, emoji: '🎬' },
      { id: 2, nombre: 'Desayuno en la cama', puntos: 60, activa: true, ofrece_id: 2, emoji: '🥐', descripcion: 'Sábado o domingo' },
      { id: 3, nombre: 'Un día libre de tareas', puntos: 120, activa: true, ofrece_id: null, emoji: '🏖️' },
      { id: 4, nombre: 'Masaje de 30 minutos', puntos: 10, activa: true, ofrece_id: 1, emoji: '💆' },
    ],
    canjes: [
      { id: 3, recompensa_id: 4, perfil_id: 2, puntos: 10, creado_en: hace(0.3), estado: 'pendiente' as const },
      { id: 2, recompensa_id: 1, perfil_id: 1, puntos: 30, creado_en: hace(2), estado: 'pendiente' as const },
      { id: 1, recompensa_id: 1, perfil_id: 2, puntos: 30, creado_en: hace(4), estado: 'entregado' as const, resuelto_en: hace(3) },
    ],
    premios: true,
    descripciones: true,
    conAjustes: true,
    compartidas: true,
    tienda: true,
    articulos: [
      ...([['romantica', 'Romántica'], ['elegante', 'Elegante'], ['gala', 'Gala'], ['fiesta', 'Fiesta'], ['ruta', 'Ruta'], ['cordillera', 'Cordillera']] as const)
        .map(([id, nombre], i) => ({ id, nombre, ranura: 'formato' as const, precio: 0, activo: true, orden: i + 1 })),
      { id: 'galan', nombre: 'Galán', detalle: 'Con rosa y corbata', ranura: 'personaje' as const, precio: 0, activo: true, orden: 1 },
      { id: 'excursionista', nombre: 'Excursionista', detalle: 'Mochila y bastones', ranura: 'personaje' as const, precio: 0, activo: true, orden: 2 },
      { id: 'disco', nombre: 'Disco', detalle: 'Cóctel y bola disco', ranura: 'personaje' as const, precio: 0, activo: true, orden: 3 },
      { id: 'gloton', nombre: 'Glotón', detalle: 'Hamburguesa y bebida', ranura: 'personaje' as const, precio: 0, activo: true, orden: 4, rareza: 'infrecuente' as const },
      { id: 'aventurero', nombre: 'Aventurero', detalle: 'Anillo dorado y bastón', ranura: 'personaje' as const, precio: 0, activo: true, orden: 5, rareza: 'legendario' as const },
      { id: 'harley', nombre: 'Harley Quinn', detalle: 'Bate y confeti', ranura: 'personaje' as const, precio: 0, activo: true, orden: 6, rareza: 'raro' as const },
      { id: 'lara', nombre: 'Lara Croft', detalle: 'Brújula y ruinas en la selva', ranura: 'personaje' as const, precio: 0, activo: true, orden: 7, rareza: 'legendario' as const },
      { id: 'guerrero', nombre: 'Guerrero', detalle: 'Espada y escudo', ranura: 'luchador' as const, precio: 0, activo: true, orden: 1 },
      { id: 'druida', nombre: 'Druida', detalle: 'Báculo y corona de hojas', ranura: 'luchador' as const, precio: 0, activo: true, orden: 2 },
      {
        id: 'noche-estrellada-demo', nombre: 'Noche estrellada', detalle: 'Para una salida de noche', ranura: 'formato' as const, precio: 5, activo: true, orden: 100,
        estilo: { fondo: '#0b1a3a', fondo2: '#3b2366', texto: '#eef1ff', acento: '#9fd3ff', tipografia: 'clasica' as const, encabezado: 'Bajo las estrellas', aceptar: 'Ahí estaré ✨', emoji: '🌙', personaje: 'galan' },
      },
      {
        id: 'playa-demo', nombre: 'Playa', detalle: 'Escapada a la costa', ranura: 'formato' as const, precio: 20, activo: true, orden: 101,
        estilo: { fondo: '#ffd59e', fondo2: '#3fb7c9', texto: '#173a40', acento: '#e0603a', tipografia: 'aventura' as const, encabezado: 'Nos vamos a la playa', aceptar: '¡Al agua! 🌊', emoji: '🏖️', personaje: null },
      },
    ],
    compras: [{ perfil_id: 1, articulo: 'noche-estrellada-demo', puntos: 5, comprado_en: hace(1) }],
    equipados: [],
    ajustes: [
      { id: 3, perfil_id: 2, tipo: 'suma' as const, puntos: 5, motivo: 'Llevé el auto a la revisión técnica', estado: 'pendiente' as const, resuelto_por: null, creado_en: hace(0.05), resuelto_en: null },
      { id: 2, perfil_id: 1, tipo: 'resta' as const, puntos: 2, motivo: 'Marqué la loza sin hacerla', estado: 'aplicada' as const, resuelto_por: null, creado_en: hace(1), resuelto_en: null },
      { id: 1, perfil_id: 1, tipo: 'suma' as const, puntos: 4, motivo: 'Arreglé la llave del baño', estado: 'aprobada' as const, resuelto_por: 2, creado_en: hace(3), resuelto_en: hace(2.9) },
    ],
  }
}
