export type CardPose = { x: number; y: number; slot: number; yaw?: number; pitch?: number; roll?: number }
type Point = { x: number; y: number }

function center(box: DOMRect): Point {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

export function handCards(board: HTMLElement) {
  return [...board.querySelectorAll<HTMLButtonElement>("#battle-hand > .hand-card")]
}

export function rememberHand(board: HTMLElement, removed: number) {
  const positions = new Map<string, DOMRect[]>()
  handCards(board).forEach((card, index) => {
    if (index === removed || !card.dataset.cardId) return
    const id = card.dataset.cardId
    const copies = positions.get(id) ?? []
    copies.push(card.getBoundingClientRect())
    positions.set(id, copies)
  })
  return positions
}

export function settleHand(cards: HTMLButtonElement[], positions: ReturnType<typeof rememberHand>) {
  // Get the whole layout before starting animations on any of its members.
  const destinations = cards.map(card => center(card.getBoundingClientRect()))
  cards.forEach((card, index) => {
    const before = positions.get(card.dataset.cardId ?? "")?.shift()
    if (!before) return
    const origin = center(before)
    const dx = origin.x - destinations[index].x
    const dy = origin.y - destinations[index].y
    if (Math.hypot(dx, dy) < 2) return
    card.animate([
      { translate: `${dx}px ${dy}px` },
      { translate: `${-dx * .08}px ${-dy * .08}px`, offset: .77 },
      { translate: "0 0" },
    ], { duration: 245, delay: index * 19, fill: "backwards", easing: "cubic-bezier(.19,.72,.26,1)" })
  })
}

function token(card: HTMLElement, className: string) {
  const copy = document.createElement("div")
  copy.className = "hand-card motion-card " + className
  copy.setAttribute("aria-hidden", "true")
  copy.style.width = card.offsetWidth + "px"
  copy.append(...[...card.childNodes].map(child => child.cloneNode(true)))
  document.body.append(copy)
  return copy
}

export function flyPlayedCard(card: HTMLElement, target: Point, pose: CardPose | undefined, burn: boolean, arrive: () => void) {
  const box = card.getBoundingClientRect()
  const origin = pose ?? center(box)
  const distance = Math.hypot(target.x - origin.x, target.y - origin.y)
  const arc = Math.min(112, 48 + distance * .13)
  const duration = Math.min(460, 290 + distance * .22)
  const angle = Math.max(-14, Math.min(14, (target.x - origin.x) * .09))
  const startScale = pose ? 1 : box.width / card.offsetWidth
  const roll = pose?.roll ?? 0
  const frames = Array.from({ length: 9 }, (_, step) => {
    const t = step / 8
    const x = origin.x + (target.x - origin.x) * t
    const y = origin.y + (target.y - origin.y) * t - arc * 4 * t * (1 - t)
    const scale = startScale + (.43 - startScale) * t
    return {
      transform: `translate(${x}px, ${y}px) translate(-50%, -50%) perspective(var(--drag-perspective)) rotateX(${(pose?.pitch ?? 0) * (1 - t)}deg) rotateY(${(pose?.yaw ?? 0) * (1 - t)}deg) rotate(${roll * (1 - t) + angle * Math.sin(Math.PI * t)}deg) scale(${scale})`,
      opacity: t >= .875 ? 1 - (t - .875) * 8 : 1,
    }
  })
  const cardFace = token(card, "play-flight")
  const trails = [token(card, "play-trail"), token(card, "play-trail")]
  const nodes = [...trails, cardFace]
  let completed = false
  const finish = () => {
    if (completed) return
    completed = true
    stop()
    if (burn) {
      cardFace.className = "hand-card motion-card burn-preview"
      cardFace.style.cssText += `;left:${target.x}px;top:${target.y}px;--burn-scale:.56`
      document.body.append(cardFace)
      window.setTimeout(() => cardFace.remove(), 220)
    }
    arrive()
  }
  const deadline = window.setTimeout(finish, duration + 100)
  const stop = () => {
    window.clearTimeout(deadline)
    for (const node of nodes) {
      for (const animation of node.getAnimations()) animation.cancel()
      node.remove()
    }
  }
  const timing = { duration, fill: "both" as const, easing: "cubic-bezier(.28,.01,.28,1)" }
  for (const [index, trail] of trails.entries()) {
    const opacity = index === 0 ? .14 : .24
    trail.animate(frames.map(frame => ({ ...frame, opacity: frame.opacity * opacity })),
      { ...timing, duration: duration - 52 + index * 12, delay: 38 - index * 17, fill: "forwards" })
  }
  void cardFace.animate(frames, timing).finished.then(finish, () => {})
  return () => { completed = true; stop() }
}

export function refillHand(board: HTMLElement, cards: readonly HTMLElement[], done: () => void) {
  const bounds = board.getBoundingClientRect()
  const handEdge = board.querySelector(".handarea")?.getBoundingClientRect().bottom ?? bounds.bottom
  const layer = document.createElement("div")
  layer.className = "refill-layer"
  layer.style.clipPath = `inset(0 0 ${Math.max(0, innerHeight - handEdge)}px)`
  document.body.append(layer)

  const flights = cards.map((card, index) => {
    const destination = center(card.getBoundingClientRect())
    const tilt = new DOMMatrixReadOnly(getComputedStyle(card).transform)
    const rotation = Math.atan2(tilt.b, tilt.a) * 180 / Math.PI
    const copy = token(card, "refill-card")
    layer.append(copy)
    const transform = (x: number, y: number, angle: number, scale: number) =>
      `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
    return copy.animate([
      { transform: transform(bounds.right - 38, handEdge + 64, 17, .55), opacity: 0 },
      { transform: transform((bounds.right + destination.x) / 2, Math.min(handEdge - 120, destination.y - 48), 6, .89), opacity: 1, offset: .48 },
      { transform: transform(destination.x, destination.y - 13, rotation, 1.03), opacity: 1, offset: .9 },
      { transform: transform(destination.x, destination.y, rotation, 1), opacity: 1 },
    ], { delay: 105 + index * 85, duration: 460, easing: "cubic-bezier(.29,.05,.22,1)", fill: "both" })
  })

  let disposed = false
  const finish = () => {
    if (disposed) return
    dispose()
    done()
  }
  const deadline = window.setTimeout(finish, 700 + cards.length * 85)
  const dispose = () => {
    disposed = true
    window.clearTimeout(deadline)
    window.removeEventListener("resize", finish)
    layer.remove()
    for (const flight of flights) flight.cancel()
  }
  window.addEventListener("resize", finish)
  void Promise.allSettled(flights.map(flight => flight.finished)).then(finish)
  return dispose
}
