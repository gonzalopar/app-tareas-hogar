// Invitaciones con formato que se envían por el chat (migración 016: mensajes.invitacion).
import { ZONA } from './semana.ts'
import { diaLocal, diasEntre } from './pololeo.ts'
import type { EstiloFormato } from './tienda.ts'

export type Formato = 'romantica' | 'elegante' | 'gala' | 'fiesta' | 'ruta' | 'cordillera'

export interface InfoFormato {
  /** Formato incluido, o 'plantilla' para los diseños de la tienda. */
  id: Formato | 'plantilla'; nombre: string; emoji: string
  /** Línea pequeña sobre el título; es parte del diseño, no del contenido. */
  encabezado: string
  aceptar: string
  /** Para qué tipo de actividad sirve (se muestra al elegir). */
  para: string
}

export const FORMATOS: InfoFormato[] = [
  { id: 'romantica', nombre: 'Romántica', emoji: '🍷', encabezado: 'Te invito a', aceptar: '¡Acepto! 💛', para: 'Cita, cena, panorama de a dos' },
  { id: 'elegante', nombre: 'Elegante', emoji: '💍', encabezado: 'Tengo el honor de invitarte a', aceptar: 'Acepto', para: 'Aniversario, matrimonio, ocasión especial' },
  { id: 'gala', nombre: 'Gala', emoji: '🥂', encabezado: 'Te invito a', aceptar: 'Confirmo 🥂', para: 'Fiesta elegante, cumpleaños, año nuevo' },
  { id: 'fiesta', nombre: 'Fiesta', emoji: '🪩', encabezado: 'Fiesta', aceptar: '¡Voy! 🪩', para: 'Carrete, fiesta con amigos, concierto' },
  { id: 'ruta', nombre: 'Ruta', emoji: '🥾', encabezado: 'Salida a terreno', aceptar: '¡Vamos! 🥾', para: 'Trekking, cerro, bicicleta' },
  { id: 'cordillera', nombre: 'Cordillera', emoji: '⛺', encabezado: 'Nos vamos', aceptar: '¡Me apunto! ⛺', para: 'Camping, viaje, escapada' },
]
export const formato = (id: string): InfoFormato => FORMATOS.find(f => f.id === id) ?? FORMATOS[0]

/** Diseño de plantilla tal como se envió (copia del artículo de la tienda, así no cambia si después se edita). */
export interface PlantillaInvitacion { nombre: string; estilo: EstiloFormato; /** URL pública de la imagen de fondo. */ imagen: string | null }

/** Formato de una invitación: el incluido o el de su plantilla. */
export function infoDe(inv: Pick<Invitacion, 'formato' | 'plantilla'>): InfoFormato {
  const p = inv.plantilla
  if (!p) return formato(inv.formato)
  return { id: 'plantilla', nombre: p.nombre, emoji: p.estilo.emoji, encabezado: p.estilo.encabezado, aceptar: p.estilo.aceptar, para: '' }
}

export type EstadoInvitacion = 'pendiente' | 'aceptada' | 'rechazada' | 'propuesta' | 'cancelada'

export interface Invitacion {
  /** Formato incluido o id del diseño de la tienda (con `plantilla`). */
  formato: string
  plantilla?: PlantillaInvitacion | null
  titulo: string
  /** Instante de inicio (ISO). */
  inicio: string
  duracion_min: number
  lugar: string | null
  /** Lo que escribe quien invita. */
  mensaje: string | null
  estado: EstadoInvitacion
  /** Nueva fecha que propone quien recibe (estado 'propuesta'). */
  propuesta?: { inicio: string; nota: string | null } | null
  /** Nota de quien recibe al no poder ir. */
  nota?: string | null
  /** Plan de Pololeo y evento de Google creados con la invitación (solo desde el perfil con el script). */
  plan_id?: number | null
  /** true si a quien recibe también le llegó una invitación de Google Calendar. */
  google?: boolean
  /** Personaje asomado (tienda, migración 018): sin definir = el del diseño; null = ninguno. */
  personaje?: string | null
}

const fmtCuando = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const cuando = (iso: string) => fmtCuando.format(new Date(iso))

/** Días de calendario (en Chile) que faltan para la invitación. Negativo si ya pasó. */
export const diasPara = (inicio: string, ahora: Date) => diasEntre(diaLocal(ahora), diaLocal(new Date(inicio)))

export function textoCuenta(inicio: string, ahora: Date): string {
  const d = diasPara(inicio, ahora)
  return d < 0 ? 'Ya pasó' : d === 0 ? 'Es hoy' : d === 1 ? 'Es mañana' : `Faltan ${d} días`
}

/** Texto del mensaje que acompaña a la invitación: es el que se ve en la notificación. */
export const textoInvitacion = (i: Pick<Invitacion, 'titulo' | 'inicio'>) => `💌 Te invité: ${i.titulo} · ${cuando(i.inicio)}`

export type Respuesta =
  | { tipo: 'aceptar' }
  | { tipo: 'rechazar'; nota: string | null }
  | { tipo: 'proponer'; inicio: string; nota: string | null }
  | { tipo: 'aceptar_cambio' }
  | { tipo: 'mantener' }
  | { tipo: 'cancelar' }

/** Nueva invitación después de la respuesta, y el mensaje de chat que la anuncia. */
export function responder(i: Invitacion, r: Respuesta): { invitacion: Invitacion; texto: string } {
  const t = i.titulo
  switch (r.tipo) {
    case 'aceptar': return { invitacion: { ...i, estado: 'aceptada', propuesta: null }, texto: `✅ Acepto tu invitación: ${t}` }
    case 'rechazar': return { invitacion: { ...i, estado: 'rechazada', nota: r.nota, propuesta: null }, texto: [`❌ No puedo ir a: ${t}`, r.nota].filter(Boolean).join('\n') }
    case 'proponer': return {
      invitacion: { ...i, estado: 'propuesta', propuesta: { inicio: r.inicio, nota: r.nota } },
      texto: [`🔁 Para ${t}, ¿qué tal ${cuando(r.inicio)}?`, r.nota].filter(Boolean).join('\n'),
    }
    case 'aceptar_cambio': {
      const inicio = i.propuesta?.inicio ?? i.inicio
      return { invitacion: { ...i, inicio, estado: 'aceptada', propuesta: null }, texto: `✅ Listo, cambiamos ${t} a ${cuando(inicio)}` }
    }
    case 'mantener': return { invitacion: { ...i, estado: 'pendiente', propuesta: null }, texto: `📌 Prefiero mantener ${t} el ${cuando(i.inicio)}` }
    case 'cancelar': return { invitacion: { ...i, estado: 'cancelada', propuesta: null }, texto: `🚫 Cancelé la invitación: ${t}` }
  }
}

export const ETIQUETA_ESTADO: Record<EstadoInvitacion, string> = {
  pendiente: 'Esperando respuesta', aceptada: 'Aceptada', rechazada: 'No puede', propuesta: 'Propone otra fecha', cancelada: 'Cancelada',
}
