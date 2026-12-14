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

/**
 * Aviso de mensaje nuevo con la app abierta: dos tonos fuertes y claros, repetidos dos veces.
 * No depende del interruptor de la ruleta. Pasa por un compresor para sonar alto sin distorsionar.
 */
export function avisoMensaje() {
  const c = prepararAudio()
  if (!c || c.state !== 'running') return
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -18; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.1
  const salida = c.createGain()
  salida.gain.value = 1.6
  comp.connect(salida).connect(c.destination)
  const t0 = c.currentTime + 0.03
  // Frecuencias en la zona donde el oído y los parlantes de teléfono son más sensibles (~1–2 kHz).
  for (const [f, i] of [[1175, 0], [1568, 0.16], [1175, 0.5], [1568, 0.66]] as const) {
    for (const [tipo, vol] of [['triangle', 0.9], ['square', 0.12]] as const) {
      const osc = c.createOscillator()
      const g = c.createGain()
      osc.type = tipo
      osc.frequency.value = f
      g.gain.setValueAtTime(0.0001, t0 + i)
      g.gain.exponentialRampToValueAtTime(vol, t0 + i + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i + 0.3)
      osc.connect(g).connect(comp)
      osc.start(t0 + i); osc.stop(t0 + i + 0.32)
    }
  }
}

/** El navegador solo deja sonar audio tras un toque: lo habilita con el primero que haya en la app. */
export function habilitarAudioAlTocar() {
  const alTocar = () => { if (prepararAudio()?.state === 'running') quitar() }
  const quitar = () => { removeEventListener('pointerdown', alTocar); removeEventListener('keydown', alTocar) }
  addEventListener('pointerdown', alTocar); addEventListener('keydown', alTocar)
  return quitar
}
