import type { Perfil } from './lib/datos.ts'

export function Avatar({ perfil, grande }: { perfil: Perfil; grande?: boolean }) {
  return <span className={`avatar p${perfil.id}${grande ? ' grande' : ''}`}>{perfil.nombre.trim().charAt(0).toUpperCase()}</span>
}
