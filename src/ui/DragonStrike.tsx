import { applyTrialAction } from "../engine/trial"
import type { BossMove } from "../engine/trial"
import type { GameState, Hero } from "../engine/types"
import { drawSparks, expand, fadeOut, glow, sparks, TAU } from "./strikeEffects"
import type { CombatSound } from "./strikeAudio"

export const DRAGON_STRIKE_MS = 680
const FIRST_CLAW_MS = DRAGON_STRIKE_MS - 122

type Point = { x: number; y: number }
type Target = Point & { blocked: boolean }
type BossAttack = "claw" | "double" | "breath" | "sweep"

function attackKind(move: BossMove): BossAttack {
  return move.sweep ? "sweep" : move.stance > 0 ? "breath" : move.hits.length > 1 ? "double" : "claw"
}

export function dragonSound(move: BossMove): CombatSound {
  const kind = attackKind(move)
  return kind === "sweep" ? "dragon-sweep" : kind === "breath" ? "dragon-breath" : "dragon-claw"
}

function targetPoints(board: HTMLElement, bounds: DOMRect, state: GameState, move: BossMove): Target[] {
  const resolved = applyTrialAction(state, { type: "end" }).events
  const hits = resolved.flatMap(event => event.type === "damaged" && event.target.side === "player"
    ? [{ hero: event.target.hero, blocked: event.value === 0 }] : [])
  const pointFor = (hero: Hero, blocked: boolean) => {
    const box = board.querySelector(`[data-unit-target="player:${hero}"]`)?.getBoundingClientRect()
    return box ? [{ x: box.left - bounds.left + box.width * .5, y: box.top - bounds.top + box.height * .47, blocked }] : []
  }
  // A reduced first strike can skip the damage event, while the second claw still lands.
  if (!move.sweep && hits.length < move.hits.length && (state.trial?.reduction ?? 0) >= move.hits[0]) {
    hits.unshift({ hero: state.player.active, blocked: true })
  }
  return hits.flatMap(hit => pointFor(hit.hero, hit.blocked))
}

function atmosphere(ctx: CanvasRenderingContext2D, width: number, height: number, origin: Point, ms: number, wide: boolean) {
  const charge = Math.min(1, ms / 420)
  const release = fadeOut(Math.max(0, ms - DRAGON_STRIKE_MS), 360)
  ctx.globalCompositeOperation = "source-over"
  ctx.globalAlpha = charge * release * (wide ? .72 : .46)
  const shadow = ctx.createRadialGradient(origin.x, origin.y, 25, width * .49, height * .48, width * .68)
  shadow.addColorStop(0, "#1f10181c")
  shadow.addColorStop(.48, "#21102264")
  shadow.addColorStop(1, "#09070bd6")
  ctx.fillStyle = shadow
  ctx.fillRect(0, 0, width, height)
  ctx.globalAlpha = 1
}

function claws(ctx: CanvasRenderingContext2D, target: Point, elapsed: number, reverse: boolean, scale: number) {
  const life = fadeOut(elapsed, 270)
  if (!life || elapsed < 0) return
  const progress = expand(elapsed, 103)
  ctx.save()
  ctx.translate(target.x + (reverse ? -49 : 52) * scale * (1 - progress), target.y - (1 - progress) * 40 * scale)
  ctx.rotate(reverse ? .47 : -.48)
  ctx.scale(scale, scale)
  const edge = ctx.createLinearGradient(-177, 0, 190, 0)
  edge.addColorStop(0, "transparent")
  edge.addColorStop(.29, "#a13532")
  edge.addColorStop(.57, "#ffc487")
  edge.addColorStop(.72, "#fff1c8")
  edge.addColorStop(1, "transparent")
  for (let index = 0; index < 3; index++) {
    const y = (index - 1) * 23
    const nose = -155 + (progress * .77 + .23) * (284 - Math.abs(y) * .9)
    ctx.beginPath()
    ctx.moveTo(-159, y + (reverse ? -35 : 38))
    ctx.quadraticCurveTo(-33, y - 35, nose, y - 10)
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = life * .63
    ctx.lineWidth = 21 - index * 3
    ctx.strokeStyle = "#321122"
    ctx.stroke()
    ctx.globalCompositeOperation = "lighter"
    ctx.globalAlpha = life ** 1.4
    ctx.lineWidth = 7 - index * 1.4
    ctx.strokeStyle = edge
    ctx.stroke()
  }
  ctx.restore()
}

function flame(ctx: CanvasRenderingContext2D, origin: Point, target: Point, elapsed: number, rage: boolean, width: number) {
  if (elapsed < 0 || elapsed > 430) return
  const dx = target.x - origin.x
  const dy = target.y - origin.y
  const distance = Math.hypot(dx, dy)
  const progress = Math.min(1, .08 + elapsed / 150)
  const length = Math.max(2, distance * progress)
  const power = fadeOut(Math.max(0, elapsed - 125), 294)
  const breadth = width * (rage ? .135 : .089)
  ctx.save()
  ctx.translate(origin.x, origin.y)
  ctx.rotate(Math.atan2(dy, dx))
  ctx.globalCompositeOperation = "lighter"
  const heat = ctx.createLinearGradient(0, 0, length, 0)
  heat.addColorStop(0, "#ffe3a5")
  heat.addColorStop(.33, rage ? "#eb5938" : "#ef833e")
  heat.addColorStop(.81, rage ? "#9d242e" : "#d8452e")
  heat.addColorStop(1, "#db6b42")
  const core = ctx.createLinearGradient(0, 0, length, 0)
  core.addColorStop(0, "#fff6d3")
  core.addColorStop(.68, "#ffbf75")
  core.addColorStop(1, "#ffd1a0")
  for (let layer = 0; layer < 3; layer++) {
    const swell = breadth * [1, .70, .27][layer]
    ctx.globalAlpha = power * [.29, .56, .86][layer]
    ctx.fillStyle = layer === 2 ? core : heat
    ctx.beginPath()
    ctx.moveTo(0, 0)
    for (let i = 1; i <= 18; i++) {
      const pos = i / 18
      const wave = Math.sin(pos * 30 - elapsed / 26 + layer) * .23 + .69
      ctx.lineTo(length * pos, -swell * pos ** .65 * wave)
    }
    for (let i = 18; i > 0; i--) {
      const pos = i / 18
      const wave = Math.sin(pos * 37 - elapsed / 29 + layer) * .16 + .58
      ctx.lineTo(length * pos, swell * pos ** .65 * wave)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.lineCap = "round"
  for (let i = 0; i < 22; i++) {
    const p = ((elapsed * (.0018 + i % 4 * .00055) + i * .143) % 1)
    const y = Math.sin(i * 2.39 + p * 2.5) * breadth * p * (.3 + i % 5 * .17)
    ctx.globalAlpha = power * (.34 + i % 3 * .19) * Math.sin(Math.PI * p)
    ctx.strokeStyle = i % 4 === 0 ? "#fff3cb" : "#f47d42"
    ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.4
    ctx.beginPath()
    ctx.moveTo(length * p - 9 - i % 4 * 6, y * .83)
    ctx.lineTo(length * p, y)
    ctx.stroke()
  }
  ctx.restore()
}

function sweepWave(ctx: CanvasRenderingContext2D, width: number, y: number, elapsed: number) {
  if (elapsed < 0 || elapsed > 420) return
  const progress = Math.min(1, elapsed / 147)
  const tail = Math.max(0, progress - .47)
  const energy = fadeOut(Math.max(0, elapsed - 130), 275)
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  const gradient = ctx.createLinearGradient(width * (tail - .07), y, width * (progress + .04), y)
  gradient.addColorStop(0, "transparent")
  gradient.addColorStop(.58, "#e0573b")
  gradient.addColorStop(1, "#ffdb9d")
  for (const [offset, thickness, alpha] of [[-17, 32, .2], [3, 21, .4], [0, 6, 1], [29, 3, .56]]) {
    ctx.globalAlpha = energy * alpha
    ctx.strokeStyle = gradient
    ctx.lineWidth = thickness
    ctx.beginPath()
    const wave = (position: number) => y + offset + Math.sin(position * Math.PI) * 42 - position * 90
    ctx.moveTo(width * tail, wave(tail))
    for (let i = 1; i <= 25; i++) {
      const p = tail + (progress - tail) * i / 25
      ctx.lineTo(p * width, wave(p))
    }
    ctx.stroke()
  }
  ctx.restore()
}

function impact(ctx: CanvasRenderingContext2D, target: Target, elapsed: number, scale: number,
  particles: ReturnType<typeof sparks>, wide: boolean) {
  if (elapsed < 0 || elapsed > 440) return
  ctx.save()
  ctx.translate(target.x, target.y)
  ctx.scale(scale, scale)
  ctx.globalCompositeOperation = "lighter"
  const amount = fadeOut(elapsed, 390)
  const radius = 17 + expand(elapsed, 335) * (wide ? 214 : 127)
  const palette: [string, string] = target.blocked ? ["#c7f5ff", "#3975bb"] : ["#fff0b9", "#d75535"]
  glow(ctx, 0, 0, 62 + radius * .39, fadeOut(elapsed, 168) ** 1.5, palette, .69)
  ctx.strokeStyle = palette[1]
  ctx.lineWidth = wide ? 3.2 : 2.2
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = amount * (.41 + i % 2 * .31)
    ctx.beginPath()
    ctx.ellipse(0, 22, radius * (1 + (i % 2) * .09), radius * .38, -.11, i * 1.28, i * 1.28 + 1.03)
    ctx.stroke()
  }
  drawSparks(ctx, particles, elapsed, target.blocked)
  ctx.restore()
}

function fissures(ctx: CanvasRenderingContext2D, at: Point, width: number, height: number, elapsed: number) {
  const alpha = fadeOut(elapsed, 465)
  if (elapsed < 0 || !alpha) return
  const grow = expand(elapsed, 192)
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (let index = 0; index < 7; index++) {
    const dir = index < 3 ? -1 : 1
    const edge = dir < 0 ? at.x : width - at.x
    const end = edge * (.70 + (index % 3) * .20) * dir * grow
    const drop = height * (.14 + (index % 4) * .042) * grow
    const ink = ctx.createLinearGradient(at.x, at.y, at.x + end, at.y + drop)
    ink.addColorStop(0, "#ffe3aa")
    ink.addColorStop(.33, "#fb6c42")
    ink.addColorStop(1, "transparent")
    ctx.beginPath()
    ctx.moveTo(at.x, at.y)
    for (let step = 1; step <= 6; step++) {
      const p = step / 6
      ctx.lineTo(at.x + end * p + Math.sin(index * 2 + step * 2.4) * 19 * p,
        at.y + drop * p + Math.cos(index * 1.3 + step * 3.7) * 25 * p)
    }
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = alpha * .66
    ctx.strokeStyle = "#260c18"
    ctx.lineWidth = index % 3 === 0 ? 10 : 5
    ctx.stroke()
    ctx.globalCompositeOperation = "lighter"
    ctx.globalAlpha = alpha * (index % 2 ? .69 : .9)
    ctx.strokeStyle = ink
    ctx.lineWidth = index % 3 === 0 ? 4.6 : 2.4
    ctx.stroke()
  }
  ctx.restore()
}

export function showDragonStrike(board: HTMLElement, state: GameState, move: BossMove, onSound?: (sound: CombatSound) => void) {
  const source = board.querySelector(".boss-card[data-unit-target='enemy:0'] .boss-art")?.getBoundingClientRect()
  if (!source) return
  const bounds = board.getBoundingClientRect()
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const kind = attackKind(move)
  const rage = state.trial?.phase === 2
  const wide = kind === "sweep" || kind === "breath"
  const origin = { x: source.left - bounds.left + source.width * .53, y: source.top - bounds.top + source.height * .58 }
  const targets = targetPoints(board, bounds, state, move)
  const primary = targets.at(-1) ?? { x: bounds.width * .5, y: bounds.height * .64, blocked: false }
  const scale = Math.max(.58, Math.min(1.26, bounds.width / 1320))
  const dpr = Math.min(devicePixelRatio || 1, 1.65)
  const particles = sparks(wide ? 39 : 25, -.5, TAU)
  canvas.className = "dragon-strike"
  canvas.dataset.attack = kind
  canvas.dataset.phase = String(state.trial?.phase)
  canvas.setAttribute("aria-hidden", "true")
  canvas.width = Math.ceil(bounds.width * dpr)
  canvas.height = Math.ceil(bounds.height * dpr)
  Object.assign(canvas.style, { left: bounds.left + "px", top: bounds.top + "px",
    width: bounds.width + "px", height: bounds.height + "px" })
  document.body.append(canvas)

  const timers: number[] = []
  let shake: Animation | undefined
  const cue = (delay: number, sound: CombatSound) => timers.push(window.setTimeout(() => onSound?.(sound), delay))
  if (kind === "breath") { cue(55, "dragon-charge"); cue(DRAGON_STRIKE_MS - 132, "dragon-breath") }
  else if (kind === "sweep") cue(DRAGON_STRIKE_MS - 108, "dragon-sweep")
  else {
    if (kind === "double") cue(FIRST_CLAW_MS, "dragon-claw")
    cue(DRAGON_STRIKE_MS, "dragon-claw")
  }
  timers.push(window.setTimeout(() => {
    const distance = wide ? rage ? 13 : 10 : 6
    shake = board.animate([
      { translate: "0 0" }, { translate: `${distance}px ${-distance * .68}px`, offset: .16 },
      { translate: `${-distance * .65}px ${distance * .4}px`, offset: .42 },
      { translate: `${distance * .24}px -2px`, offset: .67 }, { translate: "0 0" },
    ], { duration: wide ? 310 : 205, easing: "ease-out" })
  }, DRAGON_STRIKE_MS))
  const started = performance.now()
  let frame = 0
  function dispose() {
    cancelAnimationFrame(frame)
    for (const timer of timers) window.clearTimeout(timer)
    shake?.cancel()
    canvas.remove()
    window.removeEventListener("resize", dispose)
  }
  window.addEventListener("resize", dispose)
  function draw(now: number) {
    const ms = Math.max(0, now - started)
    if (!ctx || ms > DRAGON_STRIKE_MS + 480) { dispose(); return }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, bounds.width, bounds.height)
    atmosphere(ctx, bounds.width, bounds.height, origin, ms, wide)
    ctx.globalCompositeOperation = "lighter"
    const charge = Math.min(1, ms / 400) * fadeOut(Math.max(0, ms - 494), 190)
    glow(ctx, origin.x, origin.y, scale * (62 + charge * (wide ? 112 : 51)), charge * (wide ? .87 : .53),
      ["#fff1b8", rage ? "#e04844" : "#ed6e3d"], .58)
    const elapsed = ms - DRAGON_STRIKE_MS
    if (kind === "breath") {
      flame(ctx, origin, primary, ms - (DRAGON_STRIKE_MS - 149), rage, bounds.width)
      if (rage) fissures(ctx, primary, bounds.width, bounds.height, elapsed)
    } else if (kind === "sweep") {
      sweepWave(ctx, bounds.width, primary.y, ms - (DRAGON_STRIKE_MS - 143))
      fissures(ctx, { x: bounds.width * .51, y: primary.y }, bounds.width, bounds.height, elapsed)
    } else {
      if (kind === "double") claws(ctx, targets[0] ?? primary, ms - FIRST_CLAW_MS, true, scale)
      claws(ctx, primary, elapsed, false, scale)
    }
    for (const [index, target] of targets.entries()) {
      const age = kind === "double" && index === 0 ? ms - FIRST_CLAW_MS : elapsed
      impact(ctx, target, age, wide && rage ? scale * 1.14 : scale, particles, wide)
    }
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  return dispose
}
