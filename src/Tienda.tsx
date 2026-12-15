// Tienda de cosméticos: vitrina por ranura, compra validada en la base y luchador equipado.
import { useState } from 'react'
import { supabase } from './lib/supabase.ts'
import { avisarCambio, type Datos, type Perfil } from './lib/datos.ts'
import { RANURAS, luchadorDe, tiene, vitrina, type InfoArticulo } from './lib/tienda.ts'
import { ARTE_PERSONAJE, spriteLuchador } from './tiendaArte.ts'
import { HojaInferior } from './Hoja.tsx'
import { Icono } from './Icono.tsx'

function Vista({ a }: { a: InfoArticulo }) {
  if (a.ranura === 'formato') return <span className={`iv-mini iv-${a.id} vista-articulo`}><span className="iv-mini-nombre">{a.nombre}</span></span>
  if (a.ranura === 'personaje') {
    const arte = ARTE_PERSONAJE[a.id]
    return <span className="vista-articulo">{arte && <img src={arte.src} alt="" />}</span>
  }
  return <span className="vista-articulo pixel"><img src={spriteLuchador(a.id)} alt="" /></span>
}

export function Cosmeticos({ datos, perfil, saldo }: { datos: Datos; perfil: Perfil; saldo: number }) {
  const [comprar, setComprar] = useState<(InfoArticulo & { precio: number }) | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!datos.tienda) return <div className="vacio"><Icono n="regalo" /><p>Falta activar la tienda en la base de datos (migración 018).</p></div>
  const luchador = luchadorDe(perfil.id, datos.equipados, datos.articulos, datos.compras)

  const confirmar = async () => {
    if (!comprar) return
    setOcupado(true)
    const { error } = await supabase.rpc('comprar_articulo', { p_perfil: perfil.id, p_articulo: comprar.id })
    setOcupado(false)
    setComprar(null)
    setError(error?.message ?? null)
    avisarCambio()
  }
  const equipar = async (id: string) => {
    const { error } = await supabase.from('equipados').upsert({ perfil_id: perfil.id, ranura: 'luchador', articulo: id })
    setError(error?.message ?? null)
    avisarCambio()
  }

  return (
    <>
      {RANURAS.map(r => {
        const items = vitrina(r.id, datos.articulos, perfil.id, datos.compras)
        if (items.length === 0) return null
        return (
          <section key={r.id} className="grupo">
            <h2>{r.nombre}</h2>
            <p className="nota izquierda">{r.detalle}</p>
            <div className="vitrina">
              {items.map(a => {
                const propio = tiene(perfil.id, a.id, datos.articulos, datos.compras)
                const puesto = r.id === 'luchador' && luchador === a.id
                return (
                  <div key={a.id} className={`articulo${propio ? ' propio' : ''}`}>
                    <Vista a={a} />
                    <span className="articulo-nombre">{a.nombre}</span>
                    <span className="tarea-meta">{a.precio === 0 ? 'Incluido' : propio ? 'Comprado' : `${a.precio} pts`}</span>
                    {!propio && (
                      <button className={`boton chico ${saldo >= a.precio ? 'lleno' : 'contorno'}`} disabled={saldo < a.precio} onClick={() => setComprar(a)}>
                        {saldo >= a.precio ? 'Comprar' : `Faltan ${a.precio - Math.max(0, saldo)}`}
                      </button>
                    )}
                    {propio && r.id === 'luchador' && (
                      <button className={`boton chico ${puesto ? 'tonal' : 'contorno'}`} disabled={puesto} onClick={() => void equipar(a.id)}>{puesto ? 'En uso' : 'Usar'}</button>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      {comprar && (
        <HojaInferior titulo="Comprar" cerrar={() => setComprar(null)}>
          <div className="compra-vista"><Vista a={comprar} /></div>
          <p className="secundario">¿Comprar <b>{comprar.nombre}</b> por <b>{comprar.precio} pts</b>? Te quedarán {saldo - comprar.precio} pts. Queda para siempre; no se devuelve.</p>
          <button className="boton lleno ancho" disabled={ocupado} onClick={() => void confirmar()}>Comprar</button>
          <button className="boton texto ancho" onClick={() => setComprar(null)}>Cancelar</button>
        </HojaInferior>
      )}
      {error && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
    </>
  )
}
