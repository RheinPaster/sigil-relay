type Point = { x: number; y: number }

function center(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

// 发牌与抽牌是核心战斗反馈，即使系统开启“减少动态效果”也照常播放。
export function playOpeningDeal(board: HTMLElement, done: () => void) {
  const deck = board.querySelector<HTMLElement>(".deck")
  const back = deck?.querySelector(".deck-face")
  const cards = [...board.querySelectorAll<HTMLButtonElement>(".hand-card")]
  if (!deck || !back || !cards.length || !deck.offsetWidth) {
    done()
    return
  }

  const deckBounds = deck.getBoundingClientRect()
  const start = center(deckBounds)
  const boardBounds = board.getBoundingClientRect()
  const compact = boardBounds.width < 650
  const gap = compact ? 7 : 15
  const gutter = compact ? 14 : 44
  const displayWidth = Math.min(compact ? 65 : 140,
    (boardBounds.width - gutter * 2 - gap * (cards.length - 1)) / cards.length)
  const stageX = boardBounds.left + boardBounds.width / 2
  const stageY = Math.min(boardBounds.top + boardBounds.height * .45, innerHeight * .53)
  const hold = 780
  const glideDuration = 430
  const overlay = document.createElement("div")
  overlay.className = "opening-deal"
  overlay.setAttribute("aria-hidden", "true")
  overlay.inert = true
  const shade = document.createElement("div")
  shade.className = "opening-deal-shade"
  Object.assign(shade.style, {
    left: boardBounds.left + "px", top: boardBounds.top + "px",
    width: boardBounds.width + "px", height: boardBounds.height + "px",
  })
  const label = document.createElement("div")
  label.className = "opening-deal-label"
  label.textContent = "初始手牌"
  label.style.left = stageX + "px"
  label.style.top = Math.max(boardBounds.top + 15, stageY - displayWidth * .7 - 41) + "px"
  const flightLayer = document.createElement("div")
  flightLayer.className = "opening-deal-flights"
  const handEdge = board.querySelector(".handarea")?.getBoundingClientRect().bottom ?? boardBounds.bottom
  flightLayer.style.clipPath = `inset(0 0 ${Math.max(0, innerHeight - handEdge)}px)`
  overlay.append(shade, label, flightLayer)
  document.body.append(overlay)

  const animations: Animation[] = []
  let disposed = false
  const deadline = window.setTimeout(finish, (cards.length - 1) * 112 + 365 + hold + glideDuration + 250)
  const dispose = () => {
    if (disposed) return
    disposed = true
    window.clearTimeout(deadline)
    window.removeEventListener("resize", finish)
    window.removeEventListener("scroll", finish)
    overlay.remove()
    for (const animation of animations) animation.cancel()
  }
  function finish() {
    if (disposed) return
    dispose()
    done()
  }
  window.addEventListener("resize", finish)
  window.addEventListener("scroll", finish, { passive: true })

  const flights = cards.map((card, index) => {
    const width = card.offsetWidth
    const height = card.offsetHeight
    const order = index - (cards.length - 1) / 2
    const stage = { x: stageX + order * (displayWidth + gap), y: stageY }
    const lift = { x: start.x + (stage.x - start.x) * .48, y: start.y + (stage.y - start.y) * .52 - 20 }
    const destination = center(card.getBoundingClientRect())
    const tilt = Number.parseFloat(card.style.getPropertyValue("--fan")) || 0
    const deckScale = Math.min(deckBounds.width / width, deckBounds.height / height)
    const stageScale = displayWidth / width
    const pose = (point: Point, angle: number, scale = 1) =>
      `translate(${point.x - width / 2}px, ${point.y - height / 2}px) rotate(${angle}deg) scale(${scale})`

    const flight = document.createElement("div")
    flight.className = "opening-deal-card"
    flight.style.width = width + "px"
    flight.style.height = height + "px"
    const reverse = back.cloneNode(true) as HTMLElement
    reverse.classList.add("opening-reverse")
    const face = card.cloneNode(true) as HTMLButtonElement
    face.className = "hand-card opening-face"
    face.removeAttribute("style")
    face.disabled = true
    const flip = document.createElement("div")
    flip.className = "opening-deal-flip"
    flip.append(reverse, face)
    flight.append(flip)
    flightLayer.append(flight)

    const launchTiming: KeyframeAnimationOptions = {
      delay: index * 112, duration: 365, easing: "cubic-bezier(.22,.64,.31,1)", fill: "both",
    }
    const stagingPose = pose(stage, 0, stageScale)
    const launched = flight.animate([
      { transform: pose(start, -6, deckScale), opacity: 0 },
      { transform: pose(lift, -12, (deckScale + stageScale) / 2), opacity: 1, offset: .52 },
      { transform: stagingPose, opacity: 1 },
    ], launchTiming)
    const turned = flip.animate([
      { transform: "rotateY(180deg)" },
      { transform: "rotateY(164deg)", offset: .28 },
      { transform: "rotateY(0deg)", offset: .9 },
      { transform: "rotateY(0deg)" },
    ], launchTiming)
    animations.push(launched, turned)
    return { flight, launched, stagingPose, finalPose: pose(destination, tilt) }
  })

  void Promise.allSettled(flights.map(card => card.launched.finished)).then(async () => {
    if (disposed) return
    const headingMotion = label.animate([
      { opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .89 }, { opacity: 0 },
    ], { duration: hold + 100, fill: "both" })
    const fadeShade = shade.animate([
      { opacity: 0 }, { opacity: 1, offset: .14 },
      { opacity: 1, offset: hold / (hold + glideDuration) }, { opacity: 0 },
    ], { duration: hold + glideDuration, fill: "both" })
    animations.push(headingMotion, fadeShade)
    const arriving = flights.map(({ flight, stagingPose, finalPose }) => {
      const glide = flight.animate([{ transform: stagingPose }, { transform: finalPose }],
        { delay: hold, duration: glideDuration, easing: "cubic-bezier(.38,.02,.25,1)", fill: "both" })
      animations.push(glide)
      return glide.finished
    })
    await Promise.allSettled(arriving)
    if (!disposed) finish()
  })
  return dispose
}

// 后续回合与抽卡牌：牌从牌堆飞出，在中间展示片刻后再滑入收起的牌列。
export function playDrawFlights(board: HTMLElement, targets: readonly HTMLElement[], done: () => void) {
  const deck = board.querySelector<HTMLElement>(".deck")
  const back = deck?.querySelector(".deck-face")
  if (!deck || !back || targets.length === 0 || !deck.offsetWidth) {
    done()
    return () => {}
  }

  const boardBounds = board.getBoundingClientRect()
  const deckBounds = deck.getBoundingClientRect()
  const start = center(deckBounds)
  const compact = boardBounds.width < 650
  const gap = compact ? 7 : 15
  const gutter = compact ? 14 : 44
  const displayWidth = Math.min(compact ? 68 : 140,
    (boardBounds.width - gutter * 2 - gap * (targets.length - 1)) / targets.length)
  const stageX = boardBounds.left + boardBounds.width / 2
  const stageY = Math.min(boardBounds.top + boardBounds.height * .45, innerHeight * .53)
  const hold = 950
  const glideDuration = 400

  const overlay = document.createElement("div")
  overlay.className = "opening-deal"
  overlay.setAttribute("aria-hidden", "true")
  overlay.inert = true
  const shade = document.createElement("div")
  shade.className = "opening-deal-shade"
  Object.assign(shade.style, {
    left: boardBounds.left + "px", top: boardBounds.top + "px",
    width: boardBounds.width + "px", height: boardBounds.height + "px",
  })
  const label = document.createElement("div")
  label.className = "opening-deal-label"
  label.textContent = "抽牌 ×" + targets.length
  label.style.left = stageX + "px"
  label.style.top = Math.max(boardBounds.top + 15, stageY - displayWidth * .7 - 41) + "px"
  const flightLayer = document.createElement("div")
  flightLayer.className = "opening-deal-flights"
  const handEdge = board.querySelector(".handarea")?.getBoundingClientRect().bottom ?? deckBounds.bottom
  flightLayer.style.clipPath = `inset(0 0 ${Math.max(0, innerHeight - handEdge)}px)`
  overlay.append(shade, label, flightLayer)
  document.body.append(overlay)

  const animations: Animation[] = []
  let disposed = false
  const deadline = window.setTimeout(finish, (targets.length - 1) * 150 + 800 + hold + glideDuration + 250)
  const dispose = () => {
    if (disposed) return
    disposed = true
    window.clearTimeout(deadline)
    window.removeEventListener("resize", finish)
    window.removeEventListener("scroll", finish)
    overlay.remove()
    for (const animation of animations) animation.cancel()
  }
  function finish() {
    if (disposed) return
    dispose()
    done()
  }
  window.addEventListener("resize", finish)
  window.addEventListener("scroll", finish, { passive: true })

  const flights = targets.flatMap((card, index) => {
    const width = card.offsetWidth
    const height = card.offsetHeight
    if (!width || !height) return []
    const order = index - (targets.length - 1) / 2
    const stage = { x: stageX + order * (displayWidth + gap), y: stageY }
    const lift = { x: start.x + (stage.x - start.x) * .48, y: start.y + (stage.y - start.y) * .52 - 20 }
    const deckScale = Math.min(deckBounds.width / width, deckBounds.height / height)
    const stageScale = displayWidth / width
    const pose = (point: Point, angle: number, scale = 1) =>
      `translate(${point.x - width / 2}px, ${point.y - height / 2}px) rotate(${angle}deg) scale(${scale})`

    const flight = document.createElement("div")
    flight.className = "opening-deal-card"
    flight.style.width = width + "px"
    flight.style.height = height + "px"
    const reverse = back.cloneNode(true) as HTMLElement
    reverse.classList.add("opening-reverse")
    const face = card.cloneNode(true) as HTMLButtonElement
    face.className = "hand-card opening-face"
    face.removeAttribute("style")
    face.disabled = true
    const flip = document.createElement("div")
    flip.className = "opening-deal-flip"
    flip.append(reverse, face)
    flight.append(flip)
    flightLayer.append(flight)

    const timing: KeyframeAnimationOptions = {
      delay: index * 150, duration: 800, easing: "cubic-bezier(.22,.64,.31,1)", fill: "both",
    }
    const staged = pose(stage, 0, stageScale)
    const launched = flight.animate([
      { transform: pose(start, -6, deckScale), opacity: 0 },
      { transform: pose(lift, -12, (deckScale + stageScale) / 2), opacity: 1, offset: .34 },
      { transform: staged, opacity: 1 },
    ], timing)
    const turned = flip.animate([
      { transform: "rotateY(180deg)" },
      { transform: "rotateY(180deg)", offset: .65 },
      { transform: "rotateY(0deg)", offset: .98 },
      { transform: "rotateY(0deg)" },
    ], timing)
    animations.push(launched, turned)
    return [{ card, flight, launched, staged, width, height }]
  })
  if (!flights.length) {
    finish()
    return dispose
  }

  void Promise.allSettled(flights.map(({ launched }) => launched.finished)).then(async () => {
    if (disposed) return
    const heading = label.animate([
      { opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .89 }, { opacity: 0 },
    ], { duration: hold + 120, fill: "both" })
    const dim = shade.animate([
      { opacity: 0 }, { opacity: 1, offset: .14 },
      { opacity: 1, offset: hold / (hold + glideDuration) }, { opacity: 0 },
    ], { duration: hold + glideDuration, fill: "both" })
    animations.push(heading, dim)
    const arriving = flights.map(({ card, flight, staged, width, height }) => {
      const destination = center(card.getBoundingClientRect())
      const transform = new DOMMatrixReadOnly(getComputedStyle(card).transform)
      const tilt = Math.atan2(transform.b, transform.a) * 180 / Math.PI
      const scale = card.offsetWidth / width
      const finalPose = `translate(${destination.x - width / 2}px, ${destination.y - height / 2}px) rotate(${tilt}deg) scale(${scale})`
      const glide = flight.animate([{ transform: staged }, { transform: finalPose }],
        { delay: hold, duration: glideDuration, easing: "cubic-bezier(.38,.02,.25,1)", fill: "both" })
      animations.push(glide)
      return glide.finished
    })
    await Promise.allSettled(arriving)
    if (!disposed) finish()
  })
  return dispose
}
