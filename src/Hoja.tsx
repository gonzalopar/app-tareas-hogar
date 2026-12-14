import type { ReactNode } from 'react'

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return <label className="campo"><span>{etiqueta}</span>{children}</label>
}

export function HojaInferior({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  return (
    <div className="velo" onClick={cerrar}>
      <div className="hoja" onClick={e => e.stopPropagation()} role="dialog" aria-label={titulo}>
        <div className="asa" />
        <h2 className="hoja-titulo">{titulo}</h2>
        {children}
      </div>
    </div>
  )
}
