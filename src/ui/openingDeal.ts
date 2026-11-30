type Point = { x: number; y: number }

function center(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

function sidewaysScale(box: DOMRect, width: number, height: number) {
  return Math.min(box.width / height, box.height / width)
}

// 发牌与抽牌是核心战斗反馈，即使系统开启“减少动态效果”也照常播放。
export function playOpeningDeal(board: HTMLElement, done: () => void, choose?: (indexes: number[]) => void) {
  const deck = board.querySelector<HTMLElement>(".deck")
  const back = deck?.querySelector(".deck-face")
  const handCards = () => [...board.querySelectorAll<HTMLButtonElement>("#battle-hand .hand-card")]
  const cards = handCards()
  if (!deck || !back || !cards.length || !deck.offsetWidth) {
    choose?.([])
    done()
    return
  }

  const overlay = document.createElement("div")
  overlay.className = "opening-deal"
  overlay.setAttribute("aria-hidden", "true")
  overlay.inert = true
  const shade = document.createElement("div")
  shade.className = "opening-deal-shade"
  const label = document.createElement("div")
  label.className = "opening-deal-label"
  label.textContent = "初始手牌"
  label.hidden = Boolean(choose)
  const flightLayer = document.createElement("div")
  flightLayer.className = "opening-deal-flights"
  const confirm = document.createElement("button")
  confirm.type = "button"
  confirm.className = "trial-primary opening-confirm"
  confirm.textContent = "保留起手牌"
  overlay.append(shade, label, flightLayer)
  document.body.append(overlay)

  function layout() {
    const bounds = board.getBoundingClientRect()
    const compact = bounds.width < 650
    const gap = compact ? 7 : 15
    const width = Math.min(compact ? 65 : 140, bounds.height * .32,
      (bounds.width - (compact ? 28 : 88) - gap * (cards.length - 1)) / cards.length)
    const x = bounds.left + bounds.width / 2
    const y = Math.min(bounds.top + bounds.height * .45, innerHeight * .53)
    Object.assign(shade.style, {
      left: bounds.left + "px", top: bounds.top + "px", width: bounds.width + "px", height: bounds.height + "px",
    })
    label.style.left = confirm.style.left = x + "px"
    label.style.top = Math.max(bounds.top + 12, y - width * .7 - 41) + "px"
    confirm.style.top = y + width * .7 + 13 + "px"
    const handEdge = board.querySelector(".handarea")?.getBoundingClientRect().bottom ?? bounds.bottom
    flightLayer.style.clipPath = `inset(0 0 ${Math.max(0, innerHeight - handEdge)}px)`
    return { width, gap, x, y }
  }

  type Flight = { element: HTMLElement; face: HTMLButtonElement; width: number; height: number }
  const animations: Animation[] = []
  const selected = new Set<number>()
  let disposed = false
  let selecting = false
  let submitted = false
  const previousFocus = choose && document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (choose) board.inert = true

  function dispose() {
    if (disposed) return
    disposed = true
    window.removeEventListener("resize", reposition)
    overlay.remove()
    if (choose) board.inert = false
    animations.forEach(animation => animation.cancel())
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
  }

  function finish() {
    if (disposed) return
    dispose()
    done()
  }

  function pose(flight: Flight, point: Point, angle: number, scale = 1) {
    return `translate(${point.x - flight.width / 2}px, ${point.y - flight.height / 2}px) rotate(${angle}deg) scale(${scale})`
  }

  function stagingPose(flight: Flight, index: number, stage: ReturnType<typeof layout>) {
    const order = index - (cards.length - 1) / 2
    return pose(flight, { x: stage.x + order * (stage.width + stage.gap), y: stage.y }, 0, stage.width / flight.width)
  }

  function createFlight(card: HTMLButtonElement): Flight {
    const element = document.createElement("div")
    const width = card.offsetWidth
    const height = card.offsetHeight
    element.className = "opening-deal-card"
    element.style.width = width + "px"
    element.style.height = height + "px"
    const reverse = back!.cloneNode(true) as HTMLElement
    reverse.classList.add("opening-reverse")
    const face = card.cloneNode(true) as HTMLButtonElement
    face.className = "hand-card opening-face"
    face.removeAttribute("style")
    face.removeAttribute("aria-pressed")
    face.removeAttribute("title")
    face.disabled = true
    const flip = document.createElement("div")
    flip.className = "opening-deal-flip"
    flip.append(reverse, face)
    element.append(flip)
    flightLayer.append(element)
    return { element, face, width, height }
  }

  async function launch(flight: Flight, index: number, stage: ReturnType<typeof layout>, delay: number) {
    const box = deck!.getBoundingClientRect()
    const start = center(box)
    const slotX = stage.x + (index - (cards.length - 1) / 2) * (stage.width + stage.gap)
    const lift = { x: start.x + (slotX - start.x) * .48, y: start.y + (stage.y - start.y) * .52 - 20 }
    const deckScale = sidewaysScale(box, flight.width, flight.height)
    const end = stagingPose(flight, index, stage)
    const timing: KeyframeAnimationOptions = { delay, duration: 365, easing: "cubic-bezier(.22,.64,.31,1)", fill: "both" }
    const motion = flight.element.animate([
      { transform: pose(flight, start, -90, deckScale), opacity: 0 },
      { transform: pose(flight, lift, -12, (deckScale + stage.width / flight.width) / 2), opacity: 1, offset: .52 },
      { transform: end, opacity: 1 },
    ], timing)
    const turn = flight.element.firstElementChild!.animate([
      { transform: "rotateY(180deg)" }, { transform: "rotateY(164deg)", offset: .28 },
      { transform: "rotateY(0deg)", offset: .9 }, { transform: "rotateY(0deg)" },
    ], timing)
    animations.push(motion, turn)
    await Promise.allSettled([motion.finished, turn.finished])
    if (disposed) return
    flight.element.style.transform = end
    motion.cancel()
    turn.cancel()
  }

  async function gather(flights: Flight[], hold: number) {
    if (disposed) return
    const destinations = handCards()
    const duration = 430
    const fade = shade.animate([{ opacity: 1 }, { opacity: 0 }], { delay: hold, duration, fill: "forwards" })
    const hideLabel = label.animate([{ opacity: 1 }, { opacity: 0 }], { delay: hold, duration: 140, fill: "forwards" })
    animations.push(fade, hideLabel)
    const arrivals = flights.map((flight, index) => {
      const target = destinations[index]
      if (!target) return
      const matrix = new DOMMatrixReadOnly(getComputedStyle(target).transform)
      const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
      const end = pose(flight, center(target.getBoundingClientRect()), angle, target.offsetWidth / flight.width)
      const glide = flight.element.animate([{ transform: flight.element.style.transform }, { transform: end }],
        { delay: hold, duration, easing: "cubic-bezier(.38,.02,.25,1)", fill: "forwards" })
      animations.push(glide)
      return glide.finished
    })
    await Promise.allSettled(arrivals)
    finish()
  }

  const stage = layout()
  const flights = cards.map(createFlight)

  function reposition() {
    if (!selecting) return
    const current = layout()
    flights.forEach((flight, index) => { flight.element.style.transform = stagingPose(flight, index, current) })
  }

  function showChoices() {
    selecting = true
    overlay.inert = false
    overlay.removeAttribute("aria-hidden")
    overlay.classList.add("opening-select")
    overlay.setAttribute("role", "group")
    overlay.setAttribute("aria-label", "初始手牌")
    overlay.append(confirm)
    flights.forEach((flight, index) => {
      flight.face.disabled = false
      flight.face.setAttribute("aria-pressed", "false")
      flight.face.onclick = () => {
        if (selected.has(index)) selected.delete(index)
        else if (selected.size < 2) selected.add(index)
        flights.forEach((entry, i) => entry.face.setAttribute("aria-pressed", String(selected.has(i))))
        confirm.textContent = selected.size ? `更换 ${selected.size} 张` : "保留起手牌"
      }
    })
    confirm.onclick = () => {
      if (submitted) return
      submitted = true
      selecting = false
      confirm.disabled = true
      flights.forEach(flight => { flight.face.disabled = true })
      choose?.([...selected])
    }
    reposition()
    flights[0].face.focus({ preventScroll: true })
  }

  async function resume() {
    if (disposed || !submitted) return
    submitted = false
    confirm.remove()
    overlay.inert = true
    overlay.setAttribute("aria-hidden", "true")
    overlay.classList.remove("opening-select")
    const kept = flights.filter((_, index) => !selected.has(index))
    if (!selected.size) {
      await gather(kept, 0)
      return
    }
    const destination = handCards()
    const nextStage = layout()
    const box = deck!.getBoundingClientRect()
    const returning = flights.flatMap((flight, index) => {
      if (!selected.has(index)) return []
      const motion = flight.element.animate([
        { transform: flight.element.style.transform, opacity: 1 },
        { transform: pose(flight, center(box), -8, box.width / flight.width), opacity: 0 },
      ], { duration: 235, easing: "ease-in", fill: "forwards" })
      animations.push(motion)
      return [motion.finished.then(() => flight.element.remove())]
    })
    kept.forEach((flight, index) => {
      const end = stagingPose(flight, index, nextStage)
      const shift = flight.element.animate([{ transform: flight.element.style.transform }, { transform: end }],
        { duration: 235, easing: "ease-out" })
      animations.push(shift)
      flight.element.style.transform = end
    })
    await Promise.allSettled(returning)
    if (disposed) return
    const replacements = destination.slice(kept.length).map(createFlight)
    await Promise.allSettled(replacements.map((flight, index) => launch(flight, kept.length + index, nextStage, index * 112)))
    await gather([...kept, ...replacements], 330)
  }

  window.addEventListener("resize", reposition)
  void Promise.allSettled(flights.map((flight, index) => launch(flight, index, stage, index * 112))).then(() => {
    if (disposed) return
    label.style.opacity = shade.style.opacity = "1"
    if (choose) showChoices()
    else void gather(flights, 780)
  })
  return { dispose, resume }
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
  const displayWidth = Math.min(232, boardBounds.height * .44,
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
    const deckScale = sidewaysScale(deckBounds, width, height)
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
      { transform: pose(start, -90, deckScale), opacity: 0 },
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
