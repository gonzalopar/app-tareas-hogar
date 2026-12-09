/** Sonidos de la ruleta, sintetizados con Web Audio (sin archivos). */

let ctx: AudioContext | null = null
let ultimoClic = 0

export const sonidoActivo = () => localStorage.getItem('sonido-ruleta') !== 'no'
export const guardarSonido = (si: boolean) => localStorage.setItem('sonido-ruleta', si ? 'si' : 'no')

/** Crea o reanuda el audio. Los navegadores solo lo permiten tras un toque: llamarla en el clic de "Girar". */
export function prepararAudio(): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  } catch { return null }
}

function listo(): AudioContext | null {
  if (!sonidoActivo()) return null
  const c = prepararAudio()
  return c && c.state === 'running' ? c : null
}

/** "Tac" corto, como la lengüeta de una ruleta al pasar por un clavo. */
export function clic() {
  const c = listo()
  if (!c) return
  const t = c.currentTime
  if (t - ultimoClic < 0.025) return // a toda velocidad los clics se juntan en un zumbido
  ultimoClic = t
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(1900, t)
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.03)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
  osc.connect(g).connect(c.destination)
  osc.start(t); osc.stop(t + 0.05)
}

/** Campanita al detenerse. */
export function campana() {
  const c = listo()
  if (!c) return
  const t = c.currentTime + 0.05
  for (const [f, i] of [[784, 0], [1047, 0.12], [1568, 0.24]] as const) {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = f
    g.gain.setValueAtTime(0.0001, t + i)
    g.gain.exponentialRampToValueAtTime(0.25, t + i + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + i + 0.9)
    osc.connect(g).connect(c.destination)
    osc.start(t + i); osc.stop(t + i + 1)
  }
}
