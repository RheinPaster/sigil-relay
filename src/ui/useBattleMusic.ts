import { useCallback, useEffect, useRef, useState } from "react"
import battleTrack from "../assets/boss-jinlin-music.ogg"
import phaseTwoTrack from "../assets/boss-jinlin-music-phase-two.ogg"
import type { TrialState } from "../engine/types"
import type { Role } from "../cards/trial"
import { loadAudioBuffer, playStrikeSound, preloadStrikeSounds } from "./strikeAudio"
import type { CombatSound } from "./strikeAudio"
import { characterVoiceBuffer, preloadCharacterVoices } from "./characterVoices"
import type { VoiceKind } from "./characterVoices"

const voiceSetting = "heyin-bond-voice"

function fade(gain: AudioParam, target: number, time: number, speed: number) {
  gain.cancelScheduledValues(time)
  gain.setTargetAtTime(target, time, speed)
}

export function useBattleMusic(phase: TrialState["phase"] | null) {
  const [audio, setAudio] = useState<AudioContext | null>(null)
  const [enabled, setEnabled] = useState(true)
  const [voiceEnabled, setVoiceEnabled] = useState(() => {
    try { return localStorage.getItem(voiceSetting) !== "off" } catch { return true }
  })
  const voiceSource = useRef<AudioBufferSourceNode | null>(null)
  const voiceEndsAt = useRef(0)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const tracks = useRef<Promise<AudioBuffer[]> | null>(null)
  const output = useRef<{ master: GainNode; surge: GainNode; duck: GainNode } | null>(null)
  const inBattle = phase !== null

  function unlock() {
    try {
      const context = audio ?? new AudioContext()
      if (!audio) setAudio(context)
      preloadStrikeSounds(context)
      preloadCharacterVoices(context)
      setUnavailable(false)
      void context.resume().catch(() => setUnavailable(true))
    } catch {
      setUnavailable(true)
    }
  }

  function toggle() {
    if (unavailable) {
      setEnabled(true)
      unlock()
      setAttempt(count => count + 1)
    } else {
      setEnabled(!enabled)
      if (!enabled) unlock()
    }
  }

  const stopVoice = useCallback(() => {
    voiceSource.current?.stop()
    voiceSource.current = null
    voiceEndsAt.current = 0
  }, [])

  function toggleVoice() {
    const next = !voiceEnabled
    setVoiceEnabled(next)
    try { localStorage.setItem(voiceSetting, next ? "on" : "off") } catch { /* Settings still apply this session. */ }
    if (!next) stopVoice()
    else unlock()
  }

  function voiceLead(role: Role) {
    const buffer = voiceEnabled ? characterVoiceBuffer(audio, role, "bond") : undefined
    return buffer ? Math.max(120, Math.min(1500, Math.round(buffer.duration * 860 - 125))) : 0
  }

  function playVoice(role: Role, kind: VoiceKind = "bond") {
    if (!audio || !voiceEnabled || (kind === "specialty" && voiceSource.current)) return false
    const buffer = characterVoiceBuffer(audio, role, kind)
    if (!buffer) {
      preloadCharacterVoices(audio)
      return false
    }
    stopVoice()
    const voice = audio.createBufferSource()
    const start = audio.currentTime + .008
    voice.buffer = buffer
    voice.connect(audio.destination)
    voiceSource.current = voice
    voiceEndsAt.current = start + buffer.duration
    voice.onended = () => {
      voice.disconnect()
      if (voiceSource.current === voice) {
        voiceSource.current = null
        voiceEndsAt.current = 0
      }
    }
    voice.start(start)
    const gain = output.current?.duck.gain
    if (gain) {
      fade(gain, kind === "bond" ? .27 : .47, start, .025)
      gain.setTargetAtTime(1, voiceEndsAt.current, .075)
    }
    return true
  }

  const playImpact = useCallback((strike: CombatSound, delayMs = 0) => {
    const when = playStrikeSound(audio, strike, delayMs)
    const gain = output.current?.duck.gain
    if (when === undefined || !gain) return
    const wide = strike === "dragon-breath" || strike === "dragon-sweep" || strike.startsWith("bond-")
    const heavy = strike === "fist" || strike === "cleave"
    const gainAtHit = wide ? .23 : heavy ? .34 : .53
    const release = wide ? .34 : strike === "fist" ? .095 : .178
    fade(gain, gainAtHit, when, .008)
    gain.setTargetAtTime(1, Math.max(when + release, voiceEndsAt.current), .075)
  }, [audio])

  useEffect(() => {
    if (!inBattle || !audio) return
    const master = audio.createGain()
    const surge = audio.createGain()
    const duck = audio.createGain()
    master.gain.value = 0
    surge.gain.value = 0
    surge.connect(master)
    master.connect(duck).connect(audio.destination)
    const mixer = { master, surge, duck }
    output.current = mixer
    const sources: AudioBufferSourceNode[] = []

    tracks.current ??= Promise.all([loadAudioBuffer(audio, battleTrack), loadAudioBuffer(audio, phaseTwoTrack)]).catch(error => {
      tracks.current = null
      throw error
    })
    void tracks.current.then(buffers => {
      if (output.current !== mixer) return
      const start = audio.currentTime + .04
      buffers.forEach((buffer, index) => {
        const source = audio.createBufferSource()
        source.buffer = buffer
        source.loop = true
        source.connect(index === 0 ? master : surge)
        source.start(start)
        sources.push(source)
      })
    }).catch(() => { if (output.current === mixer) setUnavailable(true) })

    return () => {
      output.current = null
      for (const source of sources) source.stop()
      surge.disconnect()
      master.disconnect()
      duck.disconnect()
    }
  }, [audio, inBattle, attempt])

  useEffect(() => {
    if (!audio || !output.current) return
    fade(output.current.master.gain, enabled ? .42 : 0, audio.currentTime, .08)
    fade(output.current.surge.gain, phase === 2 ? 1 : 0, audio.currentTime, .28)
  }, [audio, enabled, phase, attempt])

  useEffect(() => () => { if (audio) void audio.close() }, [audio])

  return { enabled, unavailable, unlock, toggle, playImpact, voiceEnabled, toggleVoice, voiceLead, playVoice, stopVoice }
}
