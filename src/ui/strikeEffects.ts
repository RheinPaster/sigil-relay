import type { GameEvent } from "../engine/types"
import "./strikeEffects.css"

const specialtyStrikes = {
  S01: "fist", S02: "slash", S03: "chips", S04: "reap", S05: "bloom", S06: "shatter", S07: "shield", S08: "decree",
} as const
const commonStrikes = {
  C01: "jab", C02: "crosscut", C03: "breaker", C04: "suppress", C05: "pursuit", C06: "cleave",
  C07: "brace", C08: "cover", C09: "bulwark", C10: "mend", C11: "renew", C12: "plan", C13: "focus",
  C14: "formation", C15: "dampen", C16: "stash",
} as const
type SpecialtyStrike = typeof specialtyStrikes[keyof typeof specialtyStrikes]
type CommonStrike = typeof commonStrikes[keyof typeof commonStrikes]
export type Strike = SpecialtyStrike | CommonStrike
type StrikeVisual = Strike | "barrier"
export const SECOND_SLASH_MS = 112
const cardStrikes: Readonly<Partial<Record<string, Strike>>> = { ...specialtyStrikes, ...commonStrikes }
const commonVisuals: ReadonlySet<StrikeVisual> = new Set(Object.values(commonStrikes))
const isCommonVisual = (strike: StrikeVisual): strike is CommonStrike => commonVisuals.has(strike)

export function resolvedCard(events: readonly GameEvent[]) {
  return events.find(event => event.type === "cardResolved")
}

export function playedStrike(events: readonly GameEvent[]): Strike | undefined {
  const play = resolvedCard(events)
  return play ? cardStrikes[play.card] : undefined
}

export const TAU = Math.PI * 2
export const fadeOut = (ms: number, duration: number) => Math.max(0, 1 - ms / duration)
export const expand = (ms: number, duration: number) => 1 - fadeOut(ms, duration) ** 3

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number, colors: [string, string], flatten = 1) {
  if (alpha <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, flatten)
  ctx.globalAlpha = alpha
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
  fill.addColorStop(0, colors[0])
  fill.addColorStop(.34, colors[1])
  fill.addColorStop(1, "transparent")
  ctx.fillStyle = fill
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2)
  ctx.restore()
}

export function sparks(count: number, angle: number, spread: number) {
  return Array.from({ length: count }, (_, index) => ({
    angle: angle + (index / count - .5) * spread + (Math.random() - .5) * .38,
    distance: 49 + Math.random() ** 1.4 * 224,
    length: 7 + Math.random() ** 1.6 * 57,
    width: .7 + Math.random() ** 2 * 2.7,
    life: 160 + Math.random() * 315,
    delay: Math.random() * 35,
  }))
}

export function drawSparks(ctx: CanvasRenderingContext2D, particles: ReturnType<typeof sparks>, ms: number, cold: boolean) {
  for (const particle of particles) {
    const age = ms - particle.delay
    if (age <= 0 || age >= particle.life) continue
    const distance = expand(age, particle.life) * particle.distance
    const tail = Math.max(0, distance - particle.length * fadeOut(age, particle.life))
    const x = Math.cos(particle.angle)
    const y = Math.sin(particle.angle)
    const fall = cold ? age * .018 : (age / 120) ** 2 * 1.9
    const fill = ctx.createLinearGradient(x * tail, y * tail + fall, x * distance, y * distance + fall)
    fill.addColorStop(0, "transparent")
    fill.addColorStop(.56, cold ? "#678ff5" : "#dc582c")
    fill.addColorStop(1, cold ? "#d4f5ff" : "#fff0b4")
    ctx.globalAlpha = Math.min(1, age / 18) * fadeOut(age, particle.life) ** .72
    ctx.strokeStyle = fill
    ctx.lineWidth = particle.width
    ctx.beginPath()
    ctx.moveTo(x * tail, y * tail + fall)
    ctx.lineTo(x * distance, y * distance + fall)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function drawPunch(ctx: CanvasRenderingContext2D, embers: ReturnType<typeof sparks>, ms: number) {
  const pressure = expand(ms, 390)
  const flash = fadeOut(Math.max(0, ms - 29), 139)
  ctx.globalCompositeOperation = "source-over"
  for (let index = 0; index < 9; index++) {
    const angle = index / 9 * TAU - .32
    const radius = pressure * (74 + index % 3 * 30) + 12
    glow(ctx, Math.cos(angle) * radius, Math.sin(angle) * radius * .62 - 14, 33 + 46 * pressure,
      .46 * Math.min(1, ms / 57) * fadeOut(ms, 570), ["#1d1028", "#57302e"], .74)
  }
  ctx.globalCompositeOperation = "lighter"
  glow(ctx, 0, -9, 91 + pressure * 90, .69 * fadeOut(ms, 246) ** 1.7, ["#ffd3a0", "#8f2b1e"], .73)
  glow(ctx, -1, -8, 50 + pressure * 20, flash ** 1.45, ["#fffaf0", "#ffad5e"], .78)
  ctx.save()
  ctx.rotate(-.69)
  glow(ctx, -22, 0, 152 + pressure * 32, .92 * flash ** 2, ["#fff2bf", "#d96335"], .072)
  glow(ctx, -47, -15, 114, .53 * fadeOut(ms, 204), ["#ffaf72", "#7b271e"], .18)
  ctx.restore()

  const distance = 18 + pressure * 198
  for (let index = 0; index < 7; index++) {
    const angle = index * .91 - .36
    ctx.globalAlpha = fadeOut(ms, 350) ** 1.35 * (.52 + index % 3 * .145)
    ctx.strokeStyle = index % 3 === 0 ? "#ffe0ab" : "#df6034"
    ctx.lineWidth = 1.5 + (index % 3) * .52
    ctx.beginPath()
    ctx.ellipse(-3, -8, distance * (.93 + index % 3 * .047), distance * .51, -.28, angle, angle + .40 + index % 3 * .18)
    ctx.stroke()
  }
  drawSparks(ctx, embers, ms, false)
}

function drawSlash(ctx: CanvasRenderingContext2D, particles: ReturnType<typeof sparks>, ms: number, second: boolean,
  palette: "frost" | "scarlet" | "steel" = "frost") {
  if (ms < 0 || ms >= 330) return
  const head = .11 + expand(ms, 104) * .89
  const tail = Math.max(0, head - .86)
  const alpha = Math.min(1, ms / 18) * fadeOut(ms, 285) ** 1.44
  const bank = second ? -1 : 1
  ctx.save()
  ctx.translate(second ? 18 : -13, second ? -12 : -8)
  ctx.rotate(second ? .55 : -.60)
  const trace = (seam: number) => {
    ctx.beginPath()
    for (let index = 0; index <= 24; index++) {
      const t = tail + (head - tail) * index / 24
      const x = (t - .5) * 425
      const y = bank * (93 * (t - .49) ** 2 - 27) + seam
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  ctx.globalCompositeOperation = "source-over"
  ctx.globalAlpha = alpha * .66
  ctx.lineWidth = 21
  ctx.strokeStyle = "#12132a"
  trace(5)
  ctx.stroke()
  const fill = ctx.createLinearGradient(-211, -10, 212, -10)
  const [shadow, light, edge] = {
    frost: ["#344a97", "#a5d9fc", "#e8fbff"], scarlet: ["#8d1939", "#ff596c", "#ffc8ce"],
    steel: ["#645743", "#e2b889", "#fff5d6"],
  }[palette]
  fill.addColorStop(0, "transparent")
  fill.addColorStop(.22, shadow)
  fill.addColorStop(.53, light)
  fill.addColorStop(.77, edge)
  fill.addColorStop(1, "transparent")
  ctx.globalCompositeOperation = "lighter"
  ctx.strokeStyle = fill
  ctx.lineCap = "round"
  for (const [width, opacity, seam] of [[14, .37, 2.8], [4.6, .98, 0], [1.1, .69, -8]]) {
    ctx.globalAlpha = alpha * opacity
    ctx.lineWidth = width
    trace(seam)
    ctx.stroke()
  }
  const bladeX = (head - .5) * 425
  const bladeY = bank * (93 * (head - .49) ** 2 - 27)
  glow(ctx, bladeX, bladeY, 46, .8 * fadeOut(ms, 124), [edge, shadow], .29)
  ctx.restore()
  ctx.globalCompositeOperation = "lighter"
  drawSparks(ctx, particles, ms, palette === "frost")
}

function orbit(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, aspect: number,
  tilt: number, color: string, width: number, start = 0, extent = TAU) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.ellipse(x, y, radius, radius * aspect, tilt, start, start + extent)
  ctx.stroke()
}

function drawSpecialty(ctx: CanvasRenderingContext2D, strike: Exclude<SpecialtyStrike, "fist" | "slash"> | "barrier",
  particles: ReturnType<typeof sparks>, ms: number, enhanced: boolean) {
  const rise = expand(ms, 375)
  const alpha = fadeOut(ms, 530)
  ctx.globalCompositeOperation = "lighter"
  switch (strike) {
    case "chips":
      glow(ctx, 4, 0, 114, .58 * alpha, ["#ffeaa5", "#bd7f2b"], .63)
      ctx.globalAlpha = alpha
      for (let index = 0; index < 3; index++) {
        const x = (index - 1) * (78 + rise * 48)
        const y = 27 - rise * (51 + index * 19) + index % 2 * 23
        const radius = 19 + (index % 2) * 9
        const angle = -.65 + index * .59 + ms * .005
        const aspect = .23 + .66 * Math.abs(Math.cos(ms * .012 + index))
        orbit(ctx, x, y, radius, aspect, angle, "#ffe3a1", 3.1)
        orbit(ctx, x, y, radius * .74, aspect, angle, "#ce9845", 1.6)
      }
      orbit(ctx, 0, 9, 34 + rise * 113, .47, -.24, "#eca651", 2, -.46 + rise, 2.8)
      break
    case "reap":
      ctx.save()
      if (enhanced) ctx.scale(1.16, 1.15)
      glow(ctx, -17, -9, 147, (enhanced ? .66 : .39) * fadeOut(ms, 330), ["#ff6e85", "#701330"], .59)
      drawSlash(ctx, particles, ms, false, "scarlet")
      ctx.restore()
      return
    case "bloom":
      glow(ctx, 0, 4, 108 + rise * 51, .68 * alpha, ["#fff4f6", "#c45a99"], .73)
      ctx.globalAlpha = alpha * .94
      orbit(ctx, 0, 67, 37 + rise * 123, .24, 0, "#ffa8d1", 2.5)
      for (let index = 0; index < 11; index++) {
        const angle = index * TAU / 11 + ms * .002
        const x = Math.cos(angle) * (36 + rise * (65 + index % 3 * 17))
        const y = Math.sin(angle) * (29 + rise * 61) - 60 * rise
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle - .8)
        ctx.fillStyle = index % 3 === 0 ? "#fff2f6" : "#ee94c5"
        ctx.beginPath()
        ctx.moveTo(-9, 0)
        ctx.quadraticCurveTo(1, -10, 13, -1)
        ctx.quadraticCurveTo(1, 8, -9, 0)
        ctx.fill()
        ctx.restore()
      }
      break
    case "shatter":
      glow(ctx, 0, -4, 116, .77 * fadeOut(ms, 272), ["#fff1cc", "#843e8d"], .67)
      for (let index = 0; index < (enhanced ? 12 : 7); index++) {
        const angle = index * 2.39
        const distance = 27 + rise * (61 + index % 4 * 29)
        const shard = 8 + index % 3 * 5
        ctx.save()
        ctx.translate(Math.cos(angle) * distance, Math.sin(angle) * distance * .77)
        ctx.rotate(angle + rise)
        ctx.globalAlpha = alpha * .87
        ctx.fillStyle = index % 3 === 0 ? "#f8e1c1" : "#8c7eb2"
        ctx.beginPath()
        ctx.moveTo(-shard, shard * .24)
        ctx.lineTo(shard * .66, -shard * .48)
        ctx.lineTo(shard * .3, shard * .7)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      break
    case "shield":
    case "barrier": {
      const protecting = strike === "barrier"
      const height = protecting ? -17 : 1
      glow(ctx, 0, height, 125, .63 * alpha, ["#e1faff", "#3f7b9d"], .74)
      ctx.globalAlpha = alpha
      orbit(ctx, 0, height, 41 + 108 * rise, protecting ? .90 : .42, protecting ? .03 : -.5, "#a5efff", 3)
      orbit(ctx, 0, height, 27 + 119 * rise, protecting ? .90 : .42, protecting ? .03 : -.5, "#536cad", 1.6,
        -.26 + rise, 4.8)
      if (protecting) {
        ctx.beginPath()
        ctx.moveTo(0, -93)
        ctx.lineTo(56, -65)
        ctx.quadraticCurveTo(54, 9, 0, 48)
        ctx.quadraticCurveTo(-54, 9, -56, -65)
        ctx.closePath()
        ctx.lineWidth = 2.5
        ctx.strokeStyle = "#cbf2ff"
        ctx.stroke()
      }
      break
    }
    case "decree":
      glow(ctx, 0, -8, 138, .68 * alpha, ["#fff3be", "#aa662c"], .68)
      ctx.globalAlpha = alpha
      orbit(ctx, 0, 5, 48 + rise * 105, .53, -.04, "#ffce6c", 2.7)
      ctx.save()
      ctx.rotate(.72 - rise * .72)
      ctx.lineWidth = 2.5
      ctx.strokeStyle = "#fff1ae"
      const size = 58 + rise * 32
      ctx.strokeRect(-size, -size * .62, size * 2, size * 1.24)
      ctx.lineWidth = 1.1
      ctx.strokeRect(-size + 9, -size * .62 + 9, size * 2 - 18, size * 1.24 - 18)
      ctx.restore()
      break
  }
  ctx.globalAlpha = 1
  drawSparks(ctx, particles, ms, strike === "bloom" || strike === "shield" || strike === "barrier")
}

function drawCommon(ctx: CanvasRenderingContext2D, strike: CommonStrike, particles: ReturnType<typeof sparks>,
  ms: number, enhanced: boolean) {
  const alpha = fadeOut(ms, 475)
  const spread = expand(ms, 250)
  const flash = fadeOut(ms, 174)
  ctx.globalCompositeOperation = "lighter"
  ctx.lineCap = "round"
  switch (strike) {
    case "jab":
    case "pursuit":
    case "cleave": {
      const heavy = strike === "cleave"
      const fast = strike === "pursuit"
      const scale = heavy ? 1.32 : enhanced ? 1.17 : .84
      ctx.save()
      ctx.rotate(heavy ? .80 : fast ? -.29 : -.55)
      ctx.scale(scale, scale)
      glow(ctx, 0, -8, 132, flash * .81, ["#fff4ce", "#a04b29"], heavy ? .54 : .25)
      ctx.globalAlpha = alpha
      if (heavy) {
        orbit(ctx, -22, -35, 127 + 49 * spread, .49, -.12, "#bd6030", 25 * flash + 1, -.85, 2.76 * spread)
        orbit(ctx, -22, -35, 127 + 49 * spread, .49, -.12, "#ffde9a", 7 * flash + 1, -.85, 2.76 * spread)
      } else {
        for (let index = 0; index < (fast ? 5 : 2); index++) {
          const y = (index - 1) * 17
          const travel = spread * (110 + index % 2 * 35)
          edgeLine(ctx, -126 + travel, y, -25 + travel, y - 3, index === 1 ? "#fff1cd" : "#d19350",
            index === 1 ? 4.5 : 1.8)
        }
      }
      ctx.restore()
      break
    }
    case "breaker":
    case "suppress": {
      const fracture = strike === "breaker"
      if (fracture && !enhanced) {
        drawSlash(ctx, particles, ms, false, "steel")
        return
      }
      ctx.save()
      ctx.rotate(fracture ? -.41 : 0)
      glow(ctx, 0, 0, 132, .76 * flash, fracture ? ["#efe6cf", "#a4673d"] : ["#fff0bb", "#a56a36"], .69)
      ctx.globalAlpha = alpha
      const count = enhanced ? 8 : 4
      for (let index = 0; index < count; index++) {
        const angle = index * TAU / count + .3
        ctx.save()
        ctx.rotate(angle)
        ctx.translate(27 + spread * (84 + index % 3 * 19), 0)
        ctx.strokeStyle = index % 3 === 0 ? "#fff2c3" : "#ca9366"
        ctx.lineWidth = enhanced ? 2.6 : 1.4
        ctx.beginPath()
        ctx.moveTo(fracture ? -14 : -2, -8)
        ctx.lineTo(8, fracture ? -2 : -8)
        ctx.lineTo(13, 8)
        if (fracture) ctx.closePath()
        ctx.stroke()
        ctx.restore()
      }
      if (!fracture) edgeLine(ctx, -111 * spread, -9, 124 * spread, -9, "#ffe2a4", 6 * flash + 1)
      ctx.restore()
      break
    }
    case "brace":
    case "cover":
    case "bulwark":
    case "formation": {
      const heavy = strike === "bulwark"
      const shifting = strike === "formation"
      const [light, shadow] = heavy ? ["#fff4ce", "#a38445"] : shifting ? ["#d7fff2", "#258b80"] : ["#d3f2ff", "#356d9a"]
      glow(ctx, 0, -5, heavy ? 155 : 132, alpha * .66, [light, shadow], .86)
      ctx.save()
      ctx.translate(strike === "cover" ? -74 * (1 - spread) : 0, 0)
      ctx.scale(.65 + spread * (heavy ? .63 : .39), .72 + spread * .35)
      ctx.globalAlpha = alpha
      for (let layer = 0; layer < (heavy ? 3 : 2); layer++) {
        const x = 58 + layer * 19
        ctx.strokeStyle = layer === 0 ? light : shadow
        ctx.lineWidth = layer === 0 ? 3.9 : 2.2
        ctx.beginPath()
        ctx.moveTo(0, -96 - 14 * layer)
        ctx.lineTo(x, -68 - layer * 10)
        ctx.lineTo(x - 5, -5)
        ctx.quadraticCurveTo(x * .7, 40, 0, 62 + layer * 16)
        ctx.quadraticCurveTo(-x * .7, 40, -x + 5, -5)
        ctx.lineTo(-x, -68 - layer * 10)
        ctx.closePath()
        ctx.stroke()
      }
      if (shifting) {
        edgeLine(ctx, -175, 48, -85, 48, light, 3)
        edgeLine(ctx, -135, 70, -78, 70, light, 1.8)
      }
      ctx.restore()
      return
    }
    case "mend":
    case "renew": {
      const group = strike === "renew"
      const light = group ? "#d5fff0" : "#e5ffd3"
      glow(ctx, 0, 14, 113, .75 * alpha, [light, group ? "#399383" : "#528e56"], .81)
      ctx.globalAlpha = alpha
      orbit(ctx, 0, 60, 30 + spread * 99, .34, -.04, light, 2.3)
      for (let index = 0; index < (group ? 10 : 6); index++) {
        const x = Math.sin(index * 2.4 + spread) * (39 + spread * 59)
        const y = 64 - (66 + index % 5 * 19) * spread
        const size = index % 3 === 0 ? 10 : 4
        edgeLine(ctx, x - size, y, x + size, y, light, 1.9)
        edgeLine(ctx, x, y - size, x, y + size, light, 1.9)
      }
      return
    }
    case "focus":
    case "dampen": {
      const drain = strike === "dampen"
      const light = drain ? "#bac0ff" : "#ccfff5"
      const distance = drain ? 123 - spread * 85 : 35 + spread * (enhanced ? 115 : 55)
      glow(ctx, 0, 0, 128, .84 * alpha, [light, drain ? "#4c3f87" : "#32765f"], .83)
      ctx.globalAlpha = alpha
      for (let index = 0; index < 3; index++) {
        const y = (index - 1) * 40
        edgeLine(ctx, -distance, y - 24, 0, y + (drain ? 27 : -49), light, 3)
        edgeLine(ctx, 0, y + (drain ? 27 : -49), distance, y - 24, light, 3)
      }
      return
    }
    case "plan":
    case "stash": {
      const arranging = strike === "plan"
      const light = arranging ? "#ffe3a4" : "#bbf7e7"
      glow(ctx, 0, 0, 149, .54 * alpha, [light, arranging ? "#9e6836" : "#347f77"], .72)
      ctx.globalAlpha = alpha
      const shift = arranging ? spread : 1 - spread
      for (let index = -1; index <= 1; index++) {
        ctx.save()
        ctx.translate(index * (21 + shift * 43), -shift * (52 - Math.abs(index) * 22))
        ctx.rotate(index * (.12 + shift * .26))
        ctx.strokeStyle = light
        ctx.lineWidth = 3
        ctx.strokeRect(-33, -50, 66, 100)
        edgeLine(ctx, -18, -26, 18, -26, light, 1.7)
        ctx.restore()
      }
      return
    }
    case "crosscut": return
  }
  drawSparks(ctx, particles, ms, false)
}

function edgeLine(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(endX, endY)
  ctx.stroke()
}

export function isDoubleStrike(strike: Strike | undefined) {
  return strike === "slash" || strike === "crosscut"
}

export function showStrike(box: DOMRect, strike: StrikeVisual, enhanced = false) {
  const effect = document.createElement("canvas")
  const context = effect.getContext("2d")
  if (!context) return
  effect.className = "strike-effect strike-" + strike
  if (enhanced) effect.dataset.enhanced = "true"
  effect.setAttribute("aria-hidden", "true")
  const width = Math.min(Math.max(box.width * 1.47, 130), 660)
  const height = width * .76
  const scale = Math.min(devicePixelRatio || 1, 2)
  const x = box.left + box.width * .5
  const y = box.top + box.height * .48
  effect.width = Math.ceil(width * scale)
  effect.height = Math.ceil(height * scale)
  Object.assign(effect.style, { width: width + "px", height: height + "px", left: x + "px", top: y + "px" })
  document.body.append(effect)

  const shade = strike === "fist" ? document.createElement("div") : null
  if (shade) {
    shade.className = "strike-vignette"
    shade.setAttribute("aria-hidden", "true")
    shade.style.setProperty("--strike-x", x + "px")
    shade.style.setProperty("--strike-y", y + "px")
    document.body.append(shade)
  }
  const embers = strike === "fist" ? sparks(42, -.82, TAU) : sparks(19, -.66, 2.1)
  const double = strike !== "barrier" && isDoubleStrike(strike)
  const followUp = double ? sparks(19, .7, 2.2) : []
  const start = performance.now()
  const normalized = effect.width / 600
  let frame = 0
  function dispose() {
    cancelAnimationFrame(frame)
    effect.remove()
    shade?.remove()
  }
  function draw(now: number) {
    const ms = Math.max(0, now - start)
    if (!context || ms >= (double ? 465 : 590)) { dispose(); return }
    context.resetTransform()
    context.clearRect(0, 0, effect.width, effect.height)
    context.setTransform(normalized, 0, 0, normalized, effect.width / 2, effect.height / 2)
    if (strike === "fist") drawPunch(context, embers, ms)
    else if (strike === "slash" || strike === "crosscut") {
      const palette = strike === "crosscut" ? "steel" : "frost"
      drawSlash(context, embers, ms, false, palette)
      drawSlash(context, followUp, ms - SECOND_SLASH_MS, true, palette)
    } else if (isCommonVisual(strike)) drawCommon(context, strike, embers, ms, enhanced)
    else drawSpecialty(context, strike, embers, ms, enhanced)
    frame = requestAnimationFrame(draw)
  }
  draw(start + 5)
  return dispose
}

