// Tienda de skins: vitrina por ranura, compra validada en la base, luchador equipado y
// el editor para agregar o cambiar skins desde la app (sin tocar código).
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from './lib/supabase.ts'
import { avisarCambio, type Datos, type Perfil } from './lib/datos.ts'
import {
  ESTILO_INICIAL, FORMATOS_INCLUIDOS, NOMBRE_RAREZA, NOMBRE_RAREZA_LARGO, RANURAS, RAREZAS, TIPOGRAFIAS, idNuevo, luchadorDe, normalizarEstilo, rarezaDe, tiene, vitrina,
  type Articulo, type EstiloFormato, type Ranura, type Rareza,
} from './lib/tienda.ts'
import type { Invitacion } from './lib/invitacion.ts'
import { imagenDe, spriteLuchador, urlTienda, varsPlantilla } from './tiendaArte.ts'
import { DisenoInvitacion, PersonajeAsomado } from './Invitacion.tsx'
import { Campo, HojaInferior } from './Hoja.tsx'
import { Icono } from './Icono.tsx'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource/silkscreen/latin-400.css'
import '@fontsource/silkscreen/latin-700.css'
import './Tienda.css'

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

/** Moneda en pixel art (precio y saldo). */
export function Moneda() { return <span className="tp-moneda" aria-hidden="true" /> }

/** Casilla de un estante: marco según rareza, arte, nombre y pie (precio o estado). */
export function ItemPixel({ rareza, arte, nombre, pie, abrir }: { rareza: Rareza; arte: ReactNode; nombre: string; pie: ReactNode; abrir: () => void }) {
  return (
    <button className={`tp-item r-${rareza}`} onClick={abrir}>
      <span className="tp-rareza">{NOMBRE_RAREZA[rareza]}</span>
      <span className="tp-arte">{arte}</span>
      <span className="tp-nombre">{nombre}</span>
      <span className="tp-pie">{pie}</span>
    </button>
  )
}

/** Un estante con título, casillas en filas de tres y la tabla de madera abajo. */
export function Repisa({ titulo, children, accion }: { titulo: string; children: ReactNode; accion?: ReactNode }) {
  return (
    <section className="tp-repisa">
      <h3 className="tp-titulo">▸ {titulo}</h3>
      <div className="tp-fila">{children}</div>
      {accion}
      <div className="tp-tabla" />
    </section>
  )
}

export function Precio({ puntos }: { puntos: number }) { return <><Moneda />{puntos}</> }

/** Estantes de skins (diseños, personajes y luchadores) con su ficha de compra. */
export function Cosmeticos({ datos, perfil, saldo }: { datos: Datos; perfil: Perfil; saldo: number }) {
  const [ficha, setFicha] = useState<Articulo | null>(null)
  const [editar, setEditar] = useState<Articulo | 'nuevo' | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!datos.tienda) return <p className="tp-vacio">Falta activar las skins en la base de datos (migración 018).</p>
  const luchador = luchadorDe(perfil.id, datos.equipados, datos.articulos, datos.compras)
  const posee = (id: string) => tiene(perfil.id, id, datos.articulos, datos.compras)

  const comprar = async (a: Articulo) => {
    setOcupado(true)
    const { error } = await supabase.rpc('comprar_articulo', { p_perfil: perfil.id, p_articulo: a.id })
    setOcupado(false)
    setError(error?.message ?? null)
    if (!error) setFicha(null)
    avisarCambio()
  }
  const equipar = async (id: string) => {
    const { error } = await supabase.from('equipados').upsert({ perfil_id: perfil.id, ranura: 'luchador', articulo: id })
    setError(error?.message ?? null)
    avisarCambio()
  }
  // Los retirados de la venta se ven aparte para poder volver a ponerlos.
  const retirados = datos.articulos.filter(a => !a.activo && !posee(a.id))
  const pie = (a: Articulo) => {
    if (a.ranura === 'luchador' && luchador === a.id) return <span className="tp-ok">En uso</span>
    if (posee(a.id)) return <span className="tp-ok">Tienes</span>
    return <Precio puntos={a.precio} />
  }

  return (
    <>
      {RANURAS.map(r => {
        const items = vitrina(r.id, datos.articulos, perfil.id, datos.compras)
        if (items.length === 0) return null
        return (
          <Repisa key={r.id} titulo={r.nombre}>
            {items.map(a => <ItemPixel key={a.id} rareza={rarezaDe(a.precio, a.rareza)} arte={<Vista a={a} articulos={datos.articulos} />} nombre={a.nombre} pie={pie(a)} abrir={() => setFicha(a)} />)}
          </Repisa>
        )
      })}
      <div className="tp-acciones">
        <button className="tp-boton" onClick={() => setEditar('nuevo')}>＋ Agregar skin</button>
      </div>
      {retirados.length > 0 && (
        <div className="tp-retirados">
          <span>Retirados de la venta:</span>
          {retirados.map(a => <button key={a.id} className="tp-chip" onClick={() => setEditar(a)}>{a.nombre}</button>)}
        </div>
      )}

      {ficha && (() => {
        const propio = posee(ficha.id)
        const puesto = ficha.ranura === 'luchador' && luchador === ficha.id
        const ranura = RANURAS.find(r => r.id === ficha.ranura)!
        return (
          <HojaInferior titulo={ficha.nombre} cerrar={() => setFicha(null)}>
            <div className={`tp-ficha r-${rarezaDe(ficha.precio, ficha.rareza)}`}>
              <span className="tp-rareza">{NOMBRE_RAREZA_LARGO[rarezaDe(ficha.precio, ficha.rareza)]}</span>
              <Vista a={ficha} articulos={datos.articulos} />
            </div>
            <p className="secundario">{ranura.corto}{ficha.detalle ? ` · ${ficha.detalle}` : ''}. {ranura.detalle}</p>
            {!propio && (
              <>
                <p className="secundario">{saldo >= ficha.precio ? <>Cuesta <b>{ficha.precio} pts</b>; te quedarán {saldo - ficha.precio}. Queda para siempre y no se devuelve.</> : <>Cuesta <b>{ficha.precio} pts</b>: te faltan {ficha.precio - Math.max(0, saldo)}.</>}</p>
                <button className="boton lleno ancho" disabled={ocupado || saldo < ficha.precio} onClick={() => void comprar(ficha)}>Comprar por {ficha.precio} pts</button>
              </>
            )}
            {propio && ficha.ranura === 'luchador' && <button className="boton lleno ancho" disabled={puesto} onClick={() => void equipar(ficha.id)}>{puesto ? 'En uso en el duelo' : 'Usar en el duelo'}</button>}
            {propio && ficha.ranura !== 'luchador' && <p className="secundario">Ya lo tienes: se elige al invitar desde el chat.</p>}
            {error && <p className="error">{error}</p>}
            <button className="boton texto ancho" onClick={() => { setEditar(ficha); setFicha(null) }}>Editar</button>
          </HojaInferior>
        )
      })()}
      {editar && <EditorSkin a={editar === 'nuevo' ? null : editar} datos={datos} perfil={perfil} cerrar={() => setEditar(null)} />}
      {error && !ficha && <p className="error flotante" onClick={() => setError(null)}>{error}</p>}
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
  const [rareza, setRareza] = useState<Rareza | null>(a?.rareza ?? null)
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
      ? { nombre: n, detalle: detalle.trim() || null, precio: p, activo, rareza }
      : { nombre: n, detalle: detalle.trim() || null, precio: p, activo, rareza, imagen: ruta, estilo: ranura === 'formato' ? estiloFinal : null }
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
        <div className="campo">
          <span>Rareza</span>
          <div className="chips envolver">
            <button type="button" className={`chip${rareza === null ? ' sel' : ''}`} onClick={() => setRareza(null)}>Según precio ({NOMBRE_RAREZA_LARGO[rarezaDe(Number(precio) || 0)]})</button>
            {RAREZAS.map(r => <button type="button" key={r} className={`chip${rareza === r ? ' sel' : ''}`} onClick={() => setRareza(r)}>{NOMBRE_RAREZA_LARGO[r]}</button>)}
          </div>
        </div>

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
                {personajePrevia && estiloFinal.personaje && <PersonajeAsomado id={estiloFinal.personaje} src={personajePrevia} encabezado={estiloFinal.encabezado} titulo={EJEMPLO.titulo} />}
                <DisenoInvitacion inv={{ ...EJEMPLO, personaje: estiloFinal.personaje ?? null, plantilla: { nombre: nombre || 'Diseño', estilo: estiloFinal, imagen } }} de={perfil.nombre} />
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
