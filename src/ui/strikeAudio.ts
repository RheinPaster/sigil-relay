import fistSound from "../assets/strike-fist.ogg"
import slashSound from "../assets/strike-slash.ogg"
import chipsSound from "../assets/strike-chips.ogg"
import reapSound from "../assets/strike-reap.ogg"
import bloomSound from "../assets/strike-bloom.ogg"
import shatterSound from "../assets/strike-shatter.ogg"
import shieldSound from "../assets/strike-shield.ogg"
import decreeSound from "../assets/strike-decree.ogg"
import clawSound from "../assets/dragon-claw.ogg"
import chargeSound from "../assets/dragon-charge.ogg"
import breathSound from "../assets/dragon-breath.ogg"
import sweepSound from "../assets/dragon-sweep.ogg"
import jabSound from "../assets/card-jab.ogg"
import crosscutSound from "../assets/card-crosscut.ogg"
import breakerSound from "../assets/card-breaker.ogg"
import suppressSound from "../assets/card-suppress.ogg"
import pursuitSound from "../assets/card-pursuit.ogg"
import cleaveSound from "../assets/card-cleave.ogg"
import braceSound from "../assets/card-brace.ogg"
import coverSound from "../assets/card-cover.ogg"
import bulwarkSound from "../assets/card-bulwark.ogg"
import mendSound from "../assets/card-mend.ogg"
import renewSound from "../assets/card-renew.ogg"
import planSound from "../assets/card-plan.ogg"
import focusSound from "../assets/card-focus.ogg"
import formationSound from "../assets/card-formation.ogg"
import dampenSound from "../assets/card-dampen.ogg"
import stashSound from "../assets/card-stash.ogg"
import bondSenos from "../assets/bond-senos.ogg"
import bondNovelle from "../assets/bond-novelle.ogg"
import bondAndrei from "../assets/bond-andrei.ogg"
import bondCahir from "../assets/bond-cahir.ogg"
import bondSeranya from "../assets/bond-seranya.ogg"
import bondKaz from "../assets/bond-kaz.ogg"
import bondJoseph from "../assets/bond-joseph.ogg"
import bondKing from "../assets/bond-king.ogg"
import { SECOND_SLASH_MS } from "./strikeEffects"
import type { Strike } from "./strikeEffects"
import type { Role } from "../cards/trial"

export type CombatSound = Strike | `bond-${Role}` | "dragon-claw" | "dragon-charge" | "dragon-breath" | "dragon-sweep"
const sounds: Record<CombatSound, { url: string; level: number }> = {
  fist: { url: fistSound, level: .84 }, slash: { url: slashSound, level: .78 },
  chips: { url: chipsSound, level: .68 }, reap: { url: reapSound, level: .78 },
  bloom: { url: bloomSound, level: .66 }, shatter: { url: shatterSound, level: .77 },
  shield: { url: shieldSound, level: .77 }, decree: { url: decreeSound, level: .74 },
  jab: { url: jabSound, level: .74 }, crosscut: { url: crosscutSound, level: .69 },
  breaker: { url: breakerSound, level: .70 }, suppress: { url: suppressSound, level: .70 },
  pursuit: { url: pursuitSound, level: .73 }, cleave: { url: cleaveSound, level: .85 },
  brace: { url: braceSound, level: .68 }, cover: { url: coverSound, level: .64 },
  bulwark: { url: bulwarkSound, level: .75 }, mend: { url: mendSound, level: .63 },
  renew: { url: renewSound, level: .65 }, plan: { url: planSound, level: .63 },
  focus: { url: focusSound, level: .61 }, formation: { url: formationSound, level: .68 },
  dampen: { url: dampenSound, level: .70 }, stash: { url: stashSound, level: .62 },
  "bond-senos": { url: bondSenos, level: .91 },
  "bond-novelle": { url: bondNovelle, level: .78 },
  "bond-andrei": { url: bondAndrei, level: .72 },
  "bond-cahir": { url: bondCahir, level: .83 },
  "bond-seranya": { url: bondSeranya, level: .72 },
  "bond-kaz": { url: bondKaz, level: .87 },
  "bond-joseph": { url: bondJoseph, level: .83 },
  "bond-king": { url: bondKing, level: .72 },
  "dragon-claw": { url: clawSound, level: .70 }, "dragon-charge": { url: chargeSound, level: .76 },
  "dragon-breath": { url: breathSound, level: .86 }, "dragon-sweep": { url: sweepSound, level: .88 },
}
const cache = new WeakMap<AudioContext, Partial<Record<CombatSound, AudioBuffer | "loading">>>()

export async function loadAudioBuffer(audio: AudioContext, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Audio load failed (${response.status})`)
  return audio.decodeAudioData(await response.arrayBuffer())
}

export function preloadStrikeSounds(audio: AudioContext) {
  const buffers = cache.get(audio) ?? {}
  cache.set(audio, buffers)
  for (const sound of Object.keys(sounds) as CombatSound[]) {
    if (buffers[sound]) continue
    buffers[sound] = "loading"
    void loadAudioBuffer(audio, sounds[sound].url).then(buffer => {
      buffers[sound] = buffer
    }).catch(() => { delete buffers[sound] })
  }
}

export function playStrikeSound(audio: AudioContext | null | undefined, strike: CombatSound, delayMs = 0) {
  if (!audio || audio.state !== "running") return
  const buffer = cache.get(audio)?.[strike]
  if (!buffer) { preloadStrikeSounds(audio); return }
  if (buffer === "loading") return
  const now = audio.currentTime + .008 + delayMs / 1000
  const play = (time: number, rate: number, pan: number, level: number) => {
    const voice = audio.createBufferSource()
    const volume = audio.createGain()
    const position = audio.createStereoPanner()
    voice.buffer = buffer
    voice.playbackRate.value = rate
    volume.gain.value = level
    position.pan.value = pan
    voice.connect(volume).connect(position).connect(audio.destination)
    voice.onended = () => {
      voice.disconnect()
      volume.disconnect()
      position.disconnect()
    }
    voice.start(time)
  }
  const level = sounds[strike].level
  if (strike !== "slash" && strike !== "crosscut") play(now, 1, 0, level)
  else {
    play(now, .97, -.15, level)
    play(now + SECOND_SLASH_MS / 1000, 1.035, .15, level - .04)
  }
  return now
}
