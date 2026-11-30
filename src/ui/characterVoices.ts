import type { Role } from "../cards/trial"
import senos from "../assets/voice-senos.ogg"
import novelle from "../assets/voice-novelle.ogg"
import andrei from "../assets/voice-andrei.ogg"
import cahir from "../assets/voice-cahir.ogg"
import seranya from "../assets/voice-seranya.ogg"
import kaz from "../assets/voice-kaz.ogg"
import joseph from "../assets/voice-joseph.ogg"
import king from "../assets/voice-king.ogg"
import { loadAudioBuffer } from "./strikeAudio"

const lines: Record<Role, { url: string; text: string }> = {
  senos: { url: senos, text: "接我这一拳！" },
  novelle: { url: novelle, text: "止步。" },
  andrei: { url: andrei, text: "轮到我亮牌了。" },
  cahir: { url: cahir, text: "你的力量，归我。" },
  seranya: { url: seranya, text: "别怕，我在。" },
  kaz: { url: kaz, text: "给我碎开！" },
  joseph: { url: joseph, text: "到我身后！" },
  king: { url: king, text: "此局，已定。" },
}
const specialtyFiles = import.meta.glob<string>("../assets/voice-attack-*.ogg", { eager: true, query: "?url", import: "default" })

export type VoiceKind = "bond" | "specialty"
type VoiceKey = `${VoiceKind}-${Role}`
const cache = new WeakMap<AudioContext, Map<VoiceKey, AudioBuffer | "loading">>()

export function preloadCharacterVoices(audio: AudioContext) {
  const buffers = cache.get(audio) ?? new Map<VoiceKey, AudioBuffer | "loading">()
  cache.set(audio, buffers)
  for (const role of Object.keys(lines) as Role[]) {
    for (const kind of ["bond", "specialty"] as const) {
      const key = `${kind}-${role}` as const
      const url = kind === "bond" ? lines[role].url : specialtyFiles[`../assets/voice-attack-${role}.ogg`]
      if (!url || buffers.has(key)) continue
      buffers.set(key, "loading")
      void loadAudioBuffer(audio, url).then(buffer => buffers.set(key, buffer))
        .catch(() => buffers.delete(key))
    }
  }
}

export function characterVoiceBuffer(audio: AudioContext | null, role: Role, kind: VoiceKind) {
  const buffer = audio?.state === "running" ? cache.get(audio)?.get(`${kind}-${role}`) : undefined
  return buffer === "loading" ? undefined : buffer
}

export function bondVoiceLine(role: Role) {
  return lines[role].text
}
