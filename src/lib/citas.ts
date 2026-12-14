import type { Invitacion } from './invitacion.ts'

/** Lo mínimo de un mensaje para citarlo al responder (migración 017). */
export interface Citable { texto: string; foto?: string | null; foto_vencida?: boolean; invitacion?: Invitacion | null }

/** Texto corto para citar un mensaje: su texto, o qué lleva si no tiene. */
export function resumenMensaje(m: Citable): string {
  if (m.invitacion) return '📅 ' + m.invitacion.titulo
  const t = m.texto.trim().replace(/\s+/g, ' ')
  if (m.foto || m.foto_vencida) return t ? '📷 ' + t : '📷 Foto'
  return t
}
