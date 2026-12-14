// Conexión con Google Calendar mediante un Google Apps Script propio (google-apps-script/pololeo.gs),
// implementado como aplicación web. Se llama con text/plain para evitar la consulta CORS previa,
// que Apps Script no responde.
import script from '../../google-apps-script/pololeo.gs?raw'
import { finDe, type Plan } from './pololeo.ts'

export interface Conexion { url: string; clave: string }

/** Clave aleatoria para el script (solo quien la tenga puede escribir en el calendario). */
export function nuevaClave(): string {
  const b = crypto.getRandomValues(new Uint8Array(18))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_')
}

/** Texto del script listo para pegar, con la clave puesta. */
export const scriptConClave = (clave: string) => script.replace('__CLAVE__', clave)

async function llamar(c: Conexion, cuerpo: Record<string, unknown>): Promise<{ ok?: boolean; id?: string; calendario?: string; error?: string }> {
  let r: Response
  try {
    r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...cuerpo, clave: c.clave }), redirect: 'follow' })
  } catch {
    return { error: 'No se pudo conectar con el script de Google. Revisa la URL y que esté implementado con acceso para "Cualquier usuario".' }
  }
  if (!r.ok) return { error: `Google respondió ${r.status}.` }
  try { return await r.json() } catch { return { error: 'El script no respondió como se esperaba. ¿Pegaste la URL de la aplicación web (termina en /exec)?' } }
}

export async function probar(c: Conexion): Promise<string | null> {
  const r = await llamar(c, { accion: 'probar' })
  return r.error ?? null
}

/** Crea o actualiza el evento del plan (con invitados, Google les envía la invitación). Devuelve el id del evento. */
export async function guardarEvento(c: Conexion, p: Plan, invitados: string[] = []): Promise<{ id?: string; error?: string }> {
  const descripcion = [p.notas, invitados.length ? '' : 'Agendado desde Pololeo.'].filter(Boolean).join('\n\n')
  const r = await llamar(c, { accion: 'guardar', id: p.evento_id, titulo: p.titulo, inicio: p.inicio, fin: finDe(p).toISOString(), lugar: p.lugar, descripcion, invitados })
  return r.error ? { error: r.error } : { id: r.id }
}

export async function borrarEvento(c: Conexion, eventoId: string): Promise<string | null> {
  const r = await llamar(c, { accion: 'borrar', id: eventoId })
  return r.error ?? null
}
