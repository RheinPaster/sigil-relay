import { portraits } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { TRIAL_HEROES } from "../cards/trial"
import type { Role } from "../cards/trial"
import type { GameEvent, GameState, Hero } from "../engine/types"
import { bondVoiceLine } from "./characterVoices"
import { drawSparks, expand, fadeOut, glow, sparks, TAU } from "./strikeEffects"
import "./bondStrike.css"

export const BOND_IMPACT_MS = 150
export const BOND_CHOICE_MS = 480
type Point = { x: number; y: number }
type Ink = [light: string, color: string]
const palette: Record<Role, Ink> = {
  senos: ["#fff0b9", "#e5662f"], novelle: ["#eaffff", "#569ee5"],
  andrei: ["#fff1b4", "#d49739"], cahir: ["#ffd8dc", "#bf2953"],
  seranya: ["#fff0e1", "#f581bd"], kaz: ["#f3ddff", "#ad6cdf"],
  joseph: ["#dcf8ff", "#568bbc"], king: ["#fff5c5", "#ba8946"],
}

function wave(ctx: CanvasRenderingContext2D, at: Point, radius: number, ratio: number, tilt: number,
  ink: Ink, strength: number, angle = 0, length = TAU) {
  ctx.beginPath()
  ctx.ellipse(at.x, at.y, radius, radius * ratio, tilt, angle, angle + length)
  ctx.strokeStyle = ink[1]
  ctx.globalAlpha = strength * .45
  ctx.lineWidth = 10
  ctx.stroke()
  ctx.strokeStyle = ink[0]
  ctx.globalAlpha = strength
  ctx.lineWidth = 2.3
  ctx.stroke()
}

function trail(ctx: CanvasRenderingContext2D, from: Point, to: Point, age: number, curl: number, ink: Ink, width: number) {
  if (age < 0 || age >= 460) return
  const head = Math.min(1, .15 + age / 135)
  const tail = Math.max(0, head - .76 + Math.max(0, age - 150) / 480)
  const at = (t: number) => ({
    x: from.x + (to.x - from.x) * t + Math.sin(t * Math.PI) * curl,
    y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * Math.abs(curl) * .35,
  })
  const a = at(tail)
  const b = at(head)
  const gradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
  gradient.addColorStop(0, "transparent")
  gradient.addColorStop(.55, ink[1])
  gradient.addColorStop(.88, ink[0])
  gradient.addColorStop(1, ink[1])
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  for (let i = 1; i <= 28; i++) {
    const p = at(tail + (head - tail) * i / 28)
    ctx.lineTo(p.x, p.y)
  }
  const alpha = fadeOut(Math.max(0, age - 100), 355)
  ctx.globalAlpha = .49 * alpha
  ctx.lineCap = "round"
  ctx.lineWidth = width * 1.65
  ctx.strokeStyle = ink[1]
  ctx.stroke()
  ctx.globalAlpha = .91 * alpha
  ctx.lineWidth = width * .53
  ctx.strokeStyle = gradient
  ctx.stroke()
}

function shield(ctx: CanvasRenderingContext2D, at: Point, radius: number, ink: Ink, alpha: number) {
  ctx.beginPath()
  ctx.moveTo(at.x, at.y - radius)
  ctx.lineTo(at.x + radius * .72, at.y - radius * .63)
  ctx.lineTo(at.x + radius * .62, at.y + radius * .09)
  ctx.quadraticCurveTo(at.x + radius * .49, at.y + radius * .55, at.x, at.y + radius * .84)
  ctx.quadraticCurveTo(at.x - radius * .49, at.y + radius * .55, at.x - radius * .62, at.y + radius * .09)
  ctx.lineTo(at.x - radius * .72, at.y - radius * .63)
  ctx.closePath()
  ctx.globalAlpha = alpha * .17
  ctx.fillStyle = ink[1]
  ctx.fill()
  ctx.globalAlpha = alpha * .48
  ctx.lineWidth = 9
  ctx.strokeStyle = ink[1]
  ctx.stroke()
  ctx.globalAlpha = alpha
  ctx.lineWidth = 2.5
  ctx.strokeStyle = ink[0]
  ctx.stroke()
}

function drawBond(ctx: CanvasRenderingContext2D, role: Role, ink: Ink, origin: Point, focus: Point, allies: Point[],
  width: number, height: number, ms: number, particles: ReturnType<typeof sparks>, bonus: boolean) {
  const age = ms - BOND_IMPACT_MS
  const life = age < 0 ? 0 : fadeOut(age, 720)
  const grow = age < 0 ? 0 : expand(age, 530)
  const unit = Math.min(width / 1280, height / 770, 1.3)
  ctx.globalCompositeOperation = "source-over"
  const vignette = ctx.createRadialGradient(focus.x, focus.y, 45, width * .5, height * .48, width * .73)
  vignette.addColorStop(0, "#0d0b2212")
  vignette.addColorStop(1, "#080818cc")
  ctx.globalAlpha = Math.min(1, ms / 100) * fadeOut(Math.max(0, ms - 220), 690) * .67
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = "lighter"
  glow(ctx, origin.x, origin.y, unit * 118, .8 * fadeOut(ms, 240), ink, .80)
  if (role === "senos" || role === "kaz" || role === "cahir") {
    trail(ctx, origin, focus, ms, unit * (role === "cahir" ? -152 : -37), ink, unit * (role === "cahir" ? 16 : 30))
  } else if (role === "novelle") {
    const left = { x: width * .12, y: focus.y + height * .16 }
    const right = { x: width * .88, y: focus.y - height * .08 }
    trail(ctx, left, right, ms, unit * -106, ink, unit * 14)
    trail(ctx, right, { x: focus.x, y: focus.y }, ms - 62, unit * 80, ink, unit * 9)
  } else if (role !== "seranya") {
    trail(ctx, origin, focus, ms, unit * (role === "joseph" ? 58 : 112), ink, unit * 9)
  }
  if (age < 0) return

  switch (role) {
    case "senos":
    case "kaz":
    case "cahir": {
      const heavy = role !== "cahir"
      glow(ctx, focus.x, focus.y, unit * (heavy ? 214 : 150), fadeOut(age, 235) ** 2 * .95, ink, .68)
      wave(ctx, focus, 36 + grow * width * (heavy ? .49 : .32), heavy ? .29 : .27, -.18, ink, life * .89, -.62, 4.9)
      if (heavy) wave(ctx, focus, 20 + grow * width * .32, .42, .14, ink, life * .61, .22, 3.9)
      if (role === "senos") {
        ctx.save()
        ctx.translate(focus.x, focus.y)
        ctx.rotate(-.34)
        glow(ctx, 0, 0, unit * (225 + 156 * grow), .84 * fadeOut(age, 250), ink, .095)
        glow(ctx, 28, 13, unit * (138 + 97 * grow), .54 * fadeOut(age, 320), ink, .065)
        ctx.restore()
      }
      if (role === "cahir") {
        const radius = unit * (89 + 118 * grow)
        wave(ctx, { x: focus.x - radius * .21, y: focus.y - radius * .09 }, radius, .37,
          -.49, ink, fadeOut(age, 390) * .92, -.66, 2.8)
      }
      if (role === "kaz" && bonus) {
        ctx.fillStyle = ink[0]
        for (let i = 0; i < 22; i++) {
          const a = i * 2.399
          const r = (40 + grow * (86 + (i % 5) * 46)) * unit
          ctx.save()
          ctx.translate(focus.x + Math.cos(a) * r, focus.y + Math.sin(a) * r * .66)
          ctx.rotate(a + grow * 2)
          ctx.globalAlpha = life * (.47 + i % 3 * .21)
          ctx.beginPath()
          ctx.moveTo(-13 * unit, -7 * unit)
          ctx.lineTo(16 * unit, -2 * unit)
          ctx.lineTo(2 * unit, 11 * unit)
          ctx.fill()
          ctx.restore()
        }
      }
      if (role === "cahir" && bonus) {
        trail(ctx, focus, origin, age - 86, unit * 162, ink, unit * 13)
        glow(ctx, origin.x, origin.y, unit * 138, .57 * life * Math.min(1, age / 180), ink, .83)
      }
      ctx.save()
      ctx.translate(focus.x, focus.y)
      ctx.scale(unit * 1.40, unit * 1.40)
      drawSparks(ctx, particles, age, role === "kaz")
      ctx.restore()
      break
    }
    case "novelle":
      glow(ctx, focus.x, focus.y, unit * 141, .71 * fadeOut(age, 320), ink, .57)
      wave(ctx, focus, unit * (192 - grow * 134), .54, -.28, ink, life * .69)
      wave(ctx, focus, unit * (147 - grow * 104), .68, .26, ink, life * .83)
      break
    case "seranya": {
      const tide = { x: width * .50, y: origin.y + height * .06 }
      wave(ctx, tide, 80 + width * .44 * grow, .25, -.04, ink, .86 * life, -Math.PI, Math.PI)
      wave(ctx, tide, 60 + width * .38 * grow, .25, .04, ink, .54 * life, -Math.PI, Math.PI)
      for (const p of allies) {
        glow(ctx, p.x, p.y, unit * 104, .77 * life, ink, .83)
        wave(ctx, p, unit * (21 + 92 * grow), .46, -.20, ink, life * .72)
      }
      shield(ctx, origin, unit * (79 + 26 * grow), ink, life * .65)
      ctx.fillStyle = ink[0]
      for (let i = 0; i < 27; i++) {
        const x = tide.x + Math.cos(i * 2.399) * width * grow * (.18 + (i % 6) * .06)
        const y = tide.y + Math.sin(i * 2.399) * height * .11 - i % 5 * grow * 16
        ctx.beginPath()
        ctx.globalAlpha = life * (.36 + i % 4 * .17)
        ctx.ellipse(x, y, unit * (6 + i % 4 * 2), unit * 4, i + grow * 3, 0, TAU)
        ctx.fill()
      }
      break
    }
    case "joseph":
      wave(ctx, { x: width * .5, y: focus.y + height * .08 }, 32 + width * .47 * grow, .26, -.09, ink, life * .68)
      glow(ctx, focus.x, focus.y, unit * 164, .72 * life, ink, .83)
      shield(ctx, focus, unit * (87 + 77 * grow), ink, life * .91)
      shield(ctx, focus, unit * (120 + 112 * grow), ink, life * .54)
      break
    case "andrei":
    case "king": {
      const gold = role === "andrei"
      const center = { x: focus.x + width * .12, y: focus.y - height * .037 }
      glow(ctx, center.x, center.y, unit * 173, .63 * life, ink, .72)
      wave(ctx, center, 24 + grow * width * .28, .38, -.23, ink, life * .68, -1.57, 4.7)
      for (let i = -2; i <= 2; i++) {
        const x = center.x + i * width * (.028 + grow * .031)
        const y = center.y - (48 - i ** 2 * 11) * unit * grow
        if (gold) {
          const radius = unit * (19 + Math.abs(i) * 4)
          const ratio = .21 + Math.abs(Math.cos(i * .94 + age / 75)) * .71
          wave(ctx, { x, y }, radius, ratio, i * .36, ink, life * .83)
        } else {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(i * .20 * grow)
          ctx.strokeStyle = ink[0]
          ctx.lineWidth = 2.4
          ctx.globalAlpha = life * .89
          ctx.strokeRect(-24 * unit, -43 * unit, 48 * unit, 86 * unit)
          ctx.rotate(Math.PI / 4)
          ctx.strokeRect(-9 * unit, -9 * unit, 18 * unit, 18 * unit)
          ctx.restore()
        }
      }
      break
    }
  }
}

export function showBondStrike(board: HTMLElement, state: GameState, cast: Extract<GameEvent, { type: "bondUsed" }>,
  events: readonly GameEvent[], voiceDelay: number) {
  const role = state.player.units[cast.hero].spec.bondId
  const ink = palette[role]
  const bounds = board.getBoundingClientRect()
  const center = (selector: string): Point | undefined => {
    const box = board.querySelector(selector)?.getBoundingClientRect()
    return box && { x: box.left - bounds.left + box.width * .5, y: box.top - bounds.top + box.height * .48 }
  }
  const heroPoint = (hero: Hero) => center(`[data-unit-target="player:${hero}"]`)
  const origin = heroPoint(cast.hero)
  if (!origin || !bounds.width || !bounds.height) return
  const target = role === "joseph" ? heroPoint(state.player.active)
    : role === "andrei" || role === "king" ? center(".deck")
    : role === "novelle" ? center(".boss-intent") : center(".boss-card")
  const focus = target ?? origin
  const allies = role === "seranya" ? HERO_ORDER.flatMap(hero => {
    const point = state.player.units[hero].hp > 0 && heroPoint(hero)
    return point ? [point] : []
  }) : []
  const bonus = role === "kaz" ? Boolean(cast.shieldBroken)
    : role === "cahir" && events.some(event => event.type === "healed" && event.value > 0)
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const dpr = Math.min(devicePixelRatio || 1, 1.65)
  canvas.width = Math.ceil(bounds.width * dpr)
  canvas.height = Math.ceil(bounds.height * dpr)
  canvas.className = "bond-strike"
  canvas.dataset.bond = role
  canvas.setAttribute("aria-hidden", "true")
  Object.assign(canvas.style, { left: bounds.x + "px", top: bounds.y + "px",
    width: bounds.width + "px", height: bounds.height + "px" })
  const banner = document.createElement("div")
  banner.className = "bond-banner"
  banner.dataset.bond = role
  banner.setAttribute("aria-hidden", "true")
  banner.style.left = bounds.x + bounds.width * .5 + "px"
  banner.style.top = bounds.y + bounds.height * .43 + "px"
  banner.style.setProperty("--bond-accent", ink[1])
  banner.style.setProperty("--bond-voice-delay", voiceDelay + "ms")
  const art = document.createElement("img")
  art.src = portraits[role]
  art.alt = ""
  const label = document.createElement("span")
  const name = document.createElement("small")
  const skill = document.createElement("strong")
  name.textContent = TRIAL_HEROES[role].name
  skill.textContent = TRIAL_HEROES[role].skillName
  label.append(name, skill)
  if (voiceDelay > 0) {
    const caption = document.createElement("small")
    caption.className = "bond-caption"
    caption.textContent = bondVoiceLine(role)
    label.append(caption)
  }
  banner.append(art, label)
  document.body.append(canvas, banner)
  const particles = sparks(34, -1, TAU)
  const start = performance.now()
  let frame = 0
  let shake: Animation | undefined
  const timer = role === "senos" || role === "kaz" ? window.setTimeout(() => {
    shake = board.animate([{ translate: "0 0" }, { translate: "6px -9px", offset: .17 },
      { translate: "-5px 2px", offset: .42 }, { translate: "0 0" }], { duration: 220, easing: "ease-out" })
  }, voiceDelay + BOND_IMPACT_MS) : undefined
  function dispose() {
    cancelAnimationFrame(frame)
    if (timer !== undefined) window.clearTimeout(timer)
    shake?.cancel()
    canvas.remove()
    banner.remove()
    window.removeEventListener("resize", dispose)
  }
  window.addEventListener("resize", dispose)
  function draw(now: number) {
    const elapsed = now - start
    if (!ctx || elapsed > voiceDelay + 930 || !board.isConnected) { dispose(); return }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, bounds.width, bounds.height)
    if (elapsed < voiceDelay) {
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = Math.min(1, elapsed / 160) * .32
      ctx.fillStyle = "#100d24"
      ctx.fillRect(0, 0, bounds.width, bounds.height)
      ctx.globalCompositeOperation = "lighter"
      const pulse = .40 + Math.sin(elapsed / 124) * .14
      glow(ctx, origin!.x, origin!.y, Math.min(151, bounds.width * .14), pulse, ink, .81)
    } else drawBond(ctx, role, ink, origin!, focus, allies, bounds.width, bounds.height, Math.max(1, elapsed - voiceDelay), particles, bonus)
    frame = requestAnimationFrame(draw)
  }
  draw(start + 1)
  return dispose
}
