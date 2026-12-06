import { useState } from 'react'
import type { Perfil } from './lib/datos.ts'

export interface GrupoGrafico { etiqueta: string; detalle: string; valores: Map<number, number>; parcial: boolean }

const W = 340, H = 190, IZQ = 30, DER = 6, ARR = 10, ABA = 28

/** Barras agrupadas por período, una por perfil. Tocar un grupo muestra sus valores. */
export function Grafico({ perfiles, grupos }: { perfiles: Perfil[]; grupos: GrupoGrafico[] }) {
  const [sel, setSel] = useState<number | null>(null)
  const i = sel ?? grupos.length - 1
  const vals = grupos.flatMap(g => perfiles.map(p => g.valores.get(p.id) ?? 0))
  const max = Math.max(5, ...vals), min = Math.min(0, ...vals)
  const paso = escala(max - min)
  const top = Math.ceil(max / paso) * paso, bot = Math.floor(min / paso) * paso
  const y = (v: number) => ARR + (top - v) / (top - bot) * (H - ARR - ABA)
  const ancho = (W - IZQ - DER) / grupos.length
  const barra = Math.min(16, (ancho - 10) / perfiles.length - 2)
  const ticks: number[] = []
  for (let v = bot; v <= top + 1e-9; v += paso) ticks.push(v)
  const g = grupos[i]

  return (
    <div className="grafico">
      <div className="grafico-lectura" aria-live="polite">
        <span className="tarea-meta">{g.detalle}{g.parcial ? ' (en curso)' : ''}</span>
        <span className="grafico-valores">
          {perfiles.map(p => <span key={p.id}><i className={`muestra p${p.id}`} />{p.nombre} <strong>{g.valores.get(p.id) ?? 0}</strong></span>)}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Puntos por período y perfil">
        {ticks.map(v => (
          <g key={v}>
            <line x1={IZQ} x2={W - DER} y1={y(v)} y2={y(v)} className={v === 0 ? 'eje-cero' : 'rejilla'} />
            <text x={IZQ - 6} y={y(v) + 3.5} className="eje-texto" textAnchor="end">{v}</text>
          </g>
        ))}
        {grupos.map((gr, k) => {
          const x0 = IZQ + k * ancho
          const total = perfiles.length * barra + (perfiles.length - 1) * 2
          return (
            <g key={k} className={`grupo-barras${k === i ? ' sel' : ''}${gr.parcial ? ' parcial' : ''}`} onClick={() => setSel(k)}>
              <rect x={x0} y={0} width={ancho} height={H} className="zona-toque" />
              {perfiles.map((p, j) => {
                const v = gr.valores.get(p.id) ?? 0
                const x = x0 + (ancho - total) / 2 + j * (barra + 2)
                return <path key={p.id} d={barraRedondeada(x, y(0), barra, y(v) - y(0))} className={`serie p${p.id}`} />
              })}
              <text x={x0 + ancho / 2} y={H - 10} className={`eje-texto${k === i ? ' fuerte' : ''}`} textAnchor="middle">{gr.etiqueta}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function escala(rango: number) {
  const bruto = rango / 4
  const p = 10 ** Math.floor(Math.log10(bruto))
  return [1, 2, 5, 10].map(m => m * p).find(s => s >= bruto) ?? 10 * p
}

/** Barra anclada a la línea base con el extremo de datos redondeado (4px). */
function barraRedondeada(x: number, base: number, w: number, alto: number) {
  if (Math.abs(alto) < 0.5) return `M${x},${base}h${w}`
  const r = Math.min(4, Math.abs(alto), w / 2)
  const s = alto < 0 ? -1 : 1 // alto<0: barra hacia arriba (valor positivo)
  const fin = base + alto
  return `M${x},${base}V${fin - s * r}Q${x},${fin} ${x + r},${fin}H${x + w - r}Q${x + w},${fin} ${x + w},${fin - s * r}V${base}Z`
}
