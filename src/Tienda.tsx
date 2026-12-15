// Tienda de skins: vitrina por ranura, compra validada en la base, luchador equipado y
// el editor para agregar o cambiar skins desde la app (sin tocar código).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase.ts'
import { avisarCambio, type Datos, type Perfil } from './lib/datos.ts'
import {
  ESTILO_INICIAL, FORMATOS_INCLUIDOS, RANURAS, TIPOGRAFIAS, idNuevo, luchadorDe, normalizarEstilo, tiene, vitrina,
  type Articulo, type EstiloFormato, type Ranura,
} from './lib/tienda.ts'
import type { Invitacion } from './lib/invitacion.ts'
import { imagenDe, spriteLuchador, urlTienda, varsPlantilla } from './tiendaArte.ts'
import { DisenoInvitacion } from './Invitacion.tsx'
import { Campo, HojaInferior } from './Hoja.tsx'
import { Icono } from './Icono.tsx'

function Vista({ a, articulos }: { a: Articulo; articulos: Articulo[] }) {
  if (a.ranura === 'formato') {
    const e = a.estilo
    if (!e) return <span className={`iv-mini iv-${a.id} vista-articulo`}><span className="iv-mini-nombre">{a.nombre}</span></span>
    return (
      <span className={`iv-mini iv-plantilla tipo-${e.tipografia} vista-articulo`} style={varsPlantilla(e, a.imagen ? urlTienda(a.imagen) : null)}>
        <span className="iv-mini-nombre">{e.emoji} {a.nombre}</span>
      </span>
    )
  }
  const src = a.ranura === 'luchador' ? spriteLuchador(a.id, articulos) : imagenDe(a.id, articulos)
  return <span className={`vista-articulo${a.ranura === 'luchador' ? ' pixel' : ''}`}>{src && <img src={src} alt="" />}</span>
}

export function Cosmeticos({ datos, perfil, saldo }: { datos: Datos; perfil: Perfil; saldo: number }) {
  const [comprar, setComprar] = useState<Articulo | null>(null)
  const [editar, setEditar] = useState<Articulo | 'nuevo' | null>(null)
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
  // Los retirados de la venta se ven aparte para poder volver a ponerlos.
  const retirados = datos.articulos.filter(a => !a.activo && !tiene(perfil.id, a.id, datos.articulos, datos.compras))

  return (
    <>
      <button className="boton tonal ancho" onClick={() => setEditar('nuevo')}><Icono n="mas" /> Agregar skin</button>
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
                    <button className="articulo-editar" aria-label={`Editar ${a.nombre}`} onClick={() => setEditar(a)}><Icono n="editar" /></button>
                    <Vista a={a} articulos={datos.articulos} />
                    <span className="articulo-nombre">{a.nombre}</span>
                    <span className="tarea-meta">{a.precio === 0 ? 'Incluido' : propio ? 'Comprado' : `${a.precio} pts`}{a.activo ? '' : ' · retirado'}</span>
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
      {retirados.length > 0 && (
        <section className="grupo">
          <h2>Retirados de la venta</h2>
          <div className="chips envolver">
            {retirados.map(a => <button key={a.id} className="chip" onClick={() => setEditar(a)}>{a.nombre}</button>)}
          </div>
        </section>
      )}

      {comprar && (
        <HojaInferior titulo="Comprar" cerrar={() => setComprar(null)}>
          <div className="compra-vista"><Vista a={comprar} articulos={datos.articulos} /></div>
          <p className="secundario">¿Comprar <b>{comprar.nombre}</b> por <b>{comprar.precio} pts</b>? Te quedarán {saldo - comprar.precio} pts. Queda para siempre; no se devuelve.</p>
          <button className="boton lleno ancho" disabled={ocupado} onClick={() => void confirmar()}>Comprar</button>
          <button className="boton texto ancho" onClick={() => setComprar(null)}>Cancelar</button>
        </HojaInferior>
      )}
      {editar && <EditorSkin a={editar === 'nuevo' ? null : editar} datos={datos} perfil={perfil} cerrar={() => setEditar(null)} />}
      {error && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
    </>
  )
}

const MAX_IMAGEN = 2 * 1024 * 1024
const TIPOS_IMAGEN = ['image/png', 'image/webp', 'image/jpeg', 'image/gif']

/** Invitación de ejemplo para la vista previa del editor. */
const EJEMPLO: Invitacion = {
  formato: 'ejemplo', titulo: 'Cena para dos', inicio: '2026-12-19T23:30:00Z', duracion_min: 120,
  lugar: 'Restaurante del cerro', mensaje: 'Te paso a buscar a las 8 😊', estado: 'pendiente',
}

/** Agregar un skin nuevo o editar uno existente. Los incluidos con la app solo cambian nombre, detalle, precio y venta. */
function EditorSkin({ a, datos, perfil, cerrar }: { a: Articulo | null; datos: Datos; perfil: Perfil; cerrar: () => void }) {
  const incluido = Boolean(a && !a.imagen && !a.estilo)
  const [ranura, setRanura] = useState<Ranura>(a?.ranura ?? 'formato')
  const [nombre, setNombre] = useState(a?.nombre ?? '')
  const [detalle, setDetalle] = useState(a?.detalle ?? '')
  const [precio, setPrecio] = useState(String(a?.precio ?? 30))
  const [activo, setActivo] = useState(a?.activo ?? true)
  const [estilo, setEstilo] = useState<EstiloFormato>(normalizarEstilo(a?.estilo ?? ESTILO_INICIAL))
  const [degradado, setDegradado] = useState(Boolean((a?.estilo ?? ESTILO_INICIAL).fondo2))
  const [archivo, setArchivo] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const local = useMemo(() => archivo ? URL.createObjectURL(archivo) : null, [archivo])
  useEffect(() => () => { if (local) URL.revokeObjectURL(local) }, [local])
  const imagen = local ?? (a?.imagen ? urlTienda(a.imagen) : null)
  const cambiar = (c: Partial<EstiloFormato>) => setEstilo(e => ({ ...e, ...c }))
  const estiloFinal = normalizarEstilo({ ...estilo, fondo2: degradado ? (estilo.fondo2 ?? '#000000') : null })
  const personajes = datos.articulos.filter(x => x.ranura === 'personaje' && x.activo)
  const personajePrevia = estiloFinal.personaje ? imagenDe(estiloFinal.personaje, datos.articulos) : undefined

  const elegirArchivo = (f: File | undefined) => {
    if (!f) return
    if (!TIPOS_IMAGEN.includes(f.type)) return setError('La imagen debe ser PNG, WebP, JPG o GIF.')
    if (f.size > MAX_IMAGEN) return setError('La imagen pesa más de 2 MB.')
    setError(null); setArchivo(f)
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const n = nombre.trim()
    const p = Number(precio)
    if (!n) return setError('Falta el nombre.')
    if (!Number.isInteger(p) || p < 0) return setError('El precio debe ser 0 o más puntos.')
    if (!incluido && ranura !== 'formato' && !archivo && !a?.imagen) return setError('Falta la imagen.')
    if (!incluido && ranura === 'formato' && estiloFinal.imagenFondo && !archivo && !a?.imagen) return setError('Falta la imagen de fondo.')
    setGuardando(true); setError(null)
    const id = a?.id ?? idNuevo(n)
    let ruta = a?.imagen ?? null
    if (archivo && !incluido) {
      // Ruta nueva en cada cambio de imagen: así ningún teléfono se queda con la anterior en caché.
      const ext = archivo.type.split('/')[1].replace('jpeg', 'jpg')
      ruta = `${ranura}/${id}-${Date.now().toString(36)}.${ext}`
      const sub = await supabase.storage.from('tienda').upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000' })
      if (sub.error) { setGuardando(false); return setError(`No se pudo subir la imagen: ${sub.error.message}`) }
    }
    const fila = incluido
      ? { nombre: n, detalle: detalle.trim() || null, precio: p, activo }
      : { nombre: n, detalle: detalle.trim() || null, precio: p, activo, imagen: ruta, estilo: ranura === 'formato' ? estiloFinal : null }
    const { error } = a
      ? await supabase.from('articulos').update(fila).eq('id', a.id)
      : await supabase.from('articulos').insert({ ...fila, id, ranura, creado_por: perfil.id })
    setGuardando(false)
    if (error) return setError(error.message)
    avisarCambio(); cerrar()
  }

  return (
    <HojaInferior titulo={a ? `Editar ${a.nombre}` : 'Agregar skin'} cerrar={cerrar}>
      <form className="formulario" onSubmit={guardar}>
        {!a && (
          <div className="segmentado">
            {RANURAS.map(r => <button type="button" key={r.id} className={ranura === r.id ? 'sel' : ''} onClick={() => setRanura(r.id)}>{r.corto}</button>)}
          </div>
        )}
        <Campo etiqueta="Nombre"><input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={40} required placeholder={ranura === 'luchador' ? 'Ej.: Mago' : ranura === 'personaje' ? 'Ej.: Astronauta' : 'Ej.: Noche estrellada'} /></Campo>
        <div className="fila-campos">
          <Campo etiqueta="Precio (pts)"><input type="number" min={0} step={1} inputMode="numeric" value={precio} onChange={e => setPrecio(e.target.value)} required /></Campo>
          <Campo etiqueta="Detalle (opcional)"><input value={detalle} onChange={e => setDetalle(e.target.value)} maxLength={60} /></Campo>
        </div>
        {Number(precio) === 0 && <p className="nota izquierda">Con precio 0 queda incluido gratis para ambos.</p>}

        {!incluido && (
          <div className="campo">
            <span>{ranura === 'formato' ? 'Imagen de fondo (opcional)' : 'Imagen'}</span>
            <label className="boton contorno ancho archivo">
              <Icono n="subir" /> {archivo ? archivo.name : a?.imagen ? 'Cambiar imagen' : 'Subir imagen'}
              <input type="file" accept={TIPOS_IMAGEN.join(',')} onChange={e => elegirArchivo(e.target.files?.[0])} />
            </label>
            <span className="iv-para">
              {ranura === 'luchador' && 'PNG en pixel art con fondo transparente, unos 60×80 px. Se dibuja grande y sin suavizar.'}
              {ranura === 'personaje' && 'PNG o WebP con fondo transparente, unos 740 px de ancho y el borde de abajo recto: se apoya sobre la invitación.'}
              {ranura === 'formato' && 'Foto o ilustración vertical (por ejemplo 800×1000). Máximo 2 MB.'}
            </span>
          </div>
        )}

        {!incluido && ranura === 'formato' && (
          <>
            <div className="fila-colores">
              <label className="color"><input type="color" value={estilo.fondo} onChange={e => cambiar({ fondo: e.target.value })} /><span>Fondo</span></label>
              {degradado && <label className="color"><input type="color" value={estilo.fondo2 ?? '#000000'} onChange={e => cambiar({ fondo2: e.target.value })} /><span>Abajo</span></label>}
              <label className="color"><input type="color" value={estilo.texto} onChange={e => cambiar({ texto: e.target.value })} /><span>Texto</span></label>
              <label className="color"><input type="color" value={estilo.acento} onChange={e => cambiar({ acento: e.target.value })} /><span>Acento</span></label>
            </div>
            <label className="check-linea"><input type="checkbox" checked={degradado} onChange={e => { setDegradado(e.target.checked); if (e.target.checked && !estilo.fondo2) cambiar({ fondo2: '#000000' }) }} /> Fondo en degradado</label>
            {imagen && (
              <>
                <label className="check-linea"><input type="checkbox" checked={Boolean(estilo.imagenFondo)} onChange={e => cambiar({ imagenFondo: e.target.checked })} /> Usar la imagen como fondo</label>
                {estilo.imagenFondo && (
                  <Campo etiqueta={`Oscurecer la imagen (${Math.round((estilo.velo ?? 0) * 100)} %)`}>
                    <input type="range" min={0} max={0.8} step={0.05} value={estilo.velo ?? 0} onChange={e => cambiar({ velo: Number(e.target.value) })} />
                  </Campo>
                )}
              </>
            )}
            <div className="campo">
              <span>Tipografía</span>
              <div className="chips envolver">
                {TIPOGRAFIAS.map(t => (
                  <button type="button" key={t.id} className={`chip${estilo.tipografia === t.id ? ' sel' : ''}`} onClick={() => cambiar({ tipografia: t.id })}>{t.nombre}</button>
                ))}
              </div>
            </div>
            <div className="fila-campos con-emoji">
              <Campo etiqueta="Emoji"><input value={estilo.emoji} onChange={e => cambiar({ emoji: e.target.value })} maxLength={4} /></Campo>
              <Campo etiqueta="Encabezado"><input value={estilo.encabezado} onChange={e => cambiar({ encabezado: e.target.value })} maxLength={40} /></Campo>
            </div>
            <Campo etiqueta="Botón aceptar"><input value={estilo.aceptar} onChange={e => cambiar({ aceptar: e.target.value })} maxLength={24} /></Campo>
            <div className="campo">
              <span>Personaje por defecto</span>
              <div className="chips envolver">
                <button type="button" className={`chip${!estilo.personaje ? ' sel' : ''}`} onClick={() => cambiar({ personaje: null })}>Ninguno</button>
                {personajes.map(p => (
                  <button type="button" key={p.id} className={`chip${estilo.personaje === p.id ? ' sel' : ''}`} onClick={() => cambiar({ personaje: p.id })}>{p.nombre}</button>
                ))}
              </div>
            </div>
            <div className="campo">
              <span>Vista previa</span>
              <div className="vista-previa-iv">
                {personajePrevia && <img className="iv-personaje" src={personajePrevia} alt="" />}
                <DisenoInvitacion inv={{ ...EJEMPLO, personaje: null, plantilla: { nombre: nombre || 'Diseño', estilo: estiloFinal, imagen } }} de={perfil.nombre} />
              </div>
            </div>
          </>
        )}

        {!incluido && ranura !== 'formato' && imagen && (
          <div className={`vista-skin${ranura === 'luchador' ? ' pixel' : ''}`}><img src={imagen} alt="" /></div>
        )}

        {a && (
          <label className="check-linea"><input type="checkbox" checked={activo} onChange={e => setActivo(e.target.checked)} /> A la venta{activo ? '' : ' (quien ya lo tiene lo conserva)'}</label>
        )}
        {error && <p className="error">{error}</p>}
        <button type="submit" className="boton lleno ancho" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        {FORMATOS_INCLUIDOS.includes(a?.id ?? '') && <p className="nota">Este diseño viene con la app: su arte no se cambia desde aquí.</p>}
      </form>
    </HojaInferior>
  )
}
