import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { Perfil } from './lib/datos.ts'
import type { usePeliculas } from './lib/peliculas.ts'
import { anguloPara, azar, elegidaActual, enRuleta, type Pelicula } from './lib/ruleta.ts'
import { ZONA } from './lib/semana.ts'
import { Avatar } from './Avatar.tsx'
import { Icono } from './Icono.tsx'
import { campana, clic, guardarSonido, prepararAudio, sonidoActivo } from './lib/sonido.ts'

const fmtFecha = new Intl.DateTimeFormat('es-CL', { timeZone: ZONA, day: 'numeric', month: 'short' })
const GIRO_MS = 5200

/** Punto del borde a `grados` (0 = arriba, sentido horario) y radio `r`. */
const punto = (grados: number, r: number) => {
  const a = (grados * Math.PI) / 180
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`
}
const recortar = (t: string, max: number) => t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t

export function Peliculas({ pelis, perfil, perfiles }: { pelis: ReturnType<typeof usePeliculas>; perfil: Perfil; perfiles: Perfil[] }) {
  const { peliculas, disponible, error, agregar, elegir, marcarVista, quitar } = pelis
  const lista = enRuleta(peliculas)
  const vistas = peliculas.filter(p => p.vista_en).sort((a, b) => b.vista_en!.localeCompare(a.vista_en!))
  const elegida = elegidaActual(peliculas)
  const indice = elegida ? lista.findIndex(p => p.id === elegida.id) : -1
  const nombre = (id: number) => perfiles.find(p => p.id === id)?.nombre ?? '?'

  // Giro: siempre hacia adelante. Cada elección nueva (de este teléfono o del otro) suma vueltas y anima.
  const clave = elegida ? `${elegida.id}:${Date.parse(elegida.elegida_en!)}` : ''
  const claveAnterior = useRef<string | null>(null)
  const vueltas = useRef(0)
  const desvio = useRef(0)
  const [giro, setGiro] = useState({ grados: 0, animar: false })
  const girando = giro.animar
  const [errorLocal, setErrorLocal] = useState<string | null>(null)
  const n = lista.length
  useLayoutEffect(() => {
    const antes = claveAnterior.current
    claveAnterior.current = clave
    if (antes !== null && clave && clave !== antes) {
      vueltas.current += 5
      desvio.current = Math.random() - 0.5
      setGiro({ grados: vueltas.current * 360 + anguloPara(indice, n, desvio.current), animar: true })
      return
    }
    // Sin elección nueva (se agregó o quitó una película): se acomoda sin animar; sin elegida se queda donde está.
    if (indice >= 0) setGiro(g => g.animar ? g : { grados: vueltas.current * 360 + anguloPara(indice, n, desvio.current), animar: false })
  }, [clave, indice, n])
  useEffect(() => {
    if (!giro.animar) return
    const t = setTimeout(() => { setGiro(g => ({ ...g, animar: false })); campana(); navigator.vibrate?.([30, 60, 30]) }, GIRO_MS)
    return () => clearTimeout(t)
  }, [giro])
  // Mientras gira, un clic cada vez que un borde entre porciones pasa bajo el puntero.
  const disco = useRef<SVGGElement>(null)
  useEffect(() => {
    if (!giro.animar || n < 2) return
    const porcion = 360 / n
    let previo: number | null = null
    let acumulado = 0
    let cuadro = 0
    const mirar = () => {
      const el = disco.current
      const m = el ? getComputedStyle(el).transform : 'none'
      const v = m.startsWith('matrix(') ? m.slice(7, -1).split(',').map(Number) : null
      if (v) {
        const ang = (Math.atan2(v[1], v[0]) * 180) / Math.PI
        if (previo !== null) {
          let d = ang - previo
          if (d < -180) d += 360
          if (d > 180) d -= 360
          const antes = Math.floor(acumulado / porcion)
          acumulado += d
          if (Math.floor(acumulado / porcion) !== antes) clic()
        } else acumulado = ang
        previo = ang
      }
      cuadro = requestAnimationFrame(mirar)
    }
    cuadro = requestAnimationFrame(mirar)
    return () => cancelAnimationFrame(cuadro)
  }, [giro, n])
  const [conSonido, setConSonido] = useState(sonidoActivo)

  const girar = async () => {
    if (lista.length < 2 || girando) return
    prepararAudio()
    // Si se vuelve a girar, la que estaba elegida también participa.
    setErrorLocal(await elegir(lista[azar(lista.length)].id))
  }

  if (!disponible) return <div className="vacio"><Icono n="pelicula" /><p>Las películas estarán disponibles cuando se actualice la base de datos.</p></div>

  const fuente = n <= 6 ? 11 : n <= 10 ? 9.5 : n <= 16 ? 8 : 6.5
  const maxLetras = Math.max(6, Math.floor(70 / (fuente * 0.58)))
  const color = (p: Pelicula, i: number) => {
    const misma = lista.slice(0, i).filter(x => x.propuesta_por === p.propuesta_por).length
    return `porcion p${p.propuesta_por}${misma % 2 ? ' oscura' : ''}`
  }
  const revelada = elegida && !girando

  return (
    <>
      <section className="ruleta-tarjeta">
        <button className="icono-boton chico sonido" aria-label={conSonido ? 'Silenciar ruleta' : 'Activar sonido de la ruleta'}
          onClick={() => { guardarSonido(!conSonido); setConSonido(!conSonido); if (!conSonido) prepararAudio() }}>
          <Icono n={conSonido ? 'volumen' : 'silencio'} />
        </button>
        <div className="ruleta">
          <svg viewBox="-100 -100 200 200" role="img" aria-label="Ruleta de películas">
            <circle r="99" className="ruleta-borde" />
            <g ref={disco} className={`ruleta-disco${girando ? ' girando' : ''}`} style={{ transform: `rotate(${giro.grados}deg)`, transitionDuration: girando ? GIRO_MS + 'ms' : '0ms' }}>
              {n === 0 && <circle r="94" className="porcion vacia" />}
              {n === 1 && <circle r="94" className={color(lista[0], 0)} />}
              {n > 1 && lista.map((p, i) => {
                const a = 360 / n
                return <path key={p.id} className={`${color(p, i)}${revelada && i === indice ? ' ganadora' : ''}`}
                  d={`M0 0 L${punto(i * a, 94)} A94 94 0 ${a > 180 ? 1 : 0} 1 ${punto((i + 1) * a, 94)} Z`} />
              })}
              {lista.map((p, i) => (
                <text key={p.id} className="porcion-texto" fontSize={fuente} transform={`rotate(${(i + 0.5) * (360 / n) - 90})`} x="89" y={fuente * 0.35} textAnchor="end">
                  {recortar(p.titulo, maxLetras)}
                </text>
              ))}
            </g>
            <circle r="17" className="ruleta-centro" />
          </svg>
          <span className="ruleta-centro-icono"><Icono n="pelicula" /></span>
          <span className="ruleta-puntero" aria-hidden="true" />
        </div>

        {n < 2
          ? <p className="nota">{n === 0 ? 'Agreguen películas abajo para armar la ruleta.' : 'Falta al menos una película más para girar.'}</p>
          : !elegida || girando
            ? <button className="boton lleno ancho" disabled={girando} onClick={() => void girar()}><Icono n="azar" /> {girando ? 'Girando…' : 'Girar la ruleta'}</button>
            : (
              <div className="resultado">
                <span className="resultado-etiqueta">Hoy toca</span>
                <strong className="resultado-titulo">{elegida.titulo}</strong>
                <span className="resultado-meta">Propuesta por {nombre(elegida.propuesta_por)}</span>
                <div className="resultado-acciones">
                  <button className="boton tonal" onClick={() => void girar()}><Icono n="azar" /> Otra vez</button>
                  <button className="boton lleno" onClick={() => void marcarVista(elegida.id, true)}><Icono n="check" /> Ya la vimos</button>
                </div>
              </div>
            )}
        {(errorLocal || error) && <p className="error">{errorLocal ?? error}</p>}
      </section>

      <Agregar agregar={t => agregar(t, perfil.id)} />

      <section className="grupo">
        <h2>En la ruleta <span>{perfiles.map(p => `${p.nombre} ${lista.filter(x => x.propuesta_por === p.id).length}`).join(' · ')}</span></h2>
        {n === 0
          ? <p className="nota">Todavía no hay películas.</p>
          : <ul className="pelis">{lista.map(p => <FilaPelicula key={p.id} p={p} perfiles={perfiles} quitar={() => void quitar(p.id)} />)}</ul>}
      </section>

      {vistas.length > 0 && <Vistas vistas={vistas} perfiles={perfiles} devolver={id => void marcarVista(id, false)} />}
    </>
  )
}

function Agregar({ agregar }: { agregar: (titulo: string) => Promise<string | null> }) {
  const [titulo, setTitulo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || guardando) return
    setGuardando(true)
    const err = await agregar(titulo)
    setGuardando(false); setError(err)
    if (!err) setTitulo('')
  }
  return (
    <form className="agregar-peli" onSubmit={enviar}>
      <input value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Proponer una película" aria-label="Título de la película" maxLength={200} enterKeyHint="done" />
      <button type="submit" className="enviar" aria-label="Agregar" disabled={!titulo.trim() || guardando}><Icono n="mas" /></button>
      {error && <p className="error">{error}</p>}
    </form>
  )
}

function FilaPelicula({ p, perfiles, quitar }: { p: Pelicula; perfiles: Perfil[]; quitar: () => void }) {
  const [confirmar, setConfirmar] = useState(false)
  const quien = perfiles.find(x => x.id === p.propuesta_por)
  return (
    <li className="peli">
      {quien && <Avatar perfil={quien} />}
      <span className="peli-titulo">{p.titulo}</span>
      {confirmar
        ? <span className="peli-confirmar">
            <button className="boton texto chico" onClick={() => setConfirmar(false)}>No</button>
            <button className="boton peligro chico" onClick={quitar}>Quitar</button>
          </span>
        : <button className="icono-boton chico" aria-label={`Quitar ${p.titulo}`} onClick={() => setConfirmar(true)}><Icono n="borrar" /></button>}
    </li>
  )
}

function Vistas({ vistas, perfiles, devolver }: { vistas: Pelicula[]; perfiles: Perfil[]; devolver: (id: number) => void }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <section className="semana">
      <button className="semana-cabeza" onClick={() => setAbierta(!abierta)}>
        <span className="tarea-texto"><span className="tarea-nombre">Ya vistas</span><span className="tarea-meta">{vistas.length} {vistas.length === 1 ? 'película' : 'películas'}</span></span>
        <span className={`flecha${abierta ? ' abierta' : ''}`}><Icono n="abajo" /></span>
      </button>
      {abierta && (
        <ul className="detalle">
          {vistas.map(p => {
            const quien = perfiles.find(x => x.id === p.propuesta_por)
            return (
              <li key={p.id}>
                {quien && <Avatar perfil={quien} />}
                <span className="peli-titulo">{p.titulo}<small>{fmtFecha.format(new Date(p.vista_en!))}</small></span>
                <button className="icono-boton chico" aria-label={`Devolver ${p.titulo} a la ruleta`} title="Devolver a la ruleta" onClick={() => devolver(p.id)}><Icono n="deshacer" /></button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
