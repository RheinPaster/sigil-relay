import { useRef } from "react"
import type { PointerEvent } from "react"
import type { Role } from "../cards/trial"

const foilLayers = {
  senos: [
    new URL("../assets/hero-senos-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-senos-foil-subject.webp", import.meta.url).href,
  ],
  novelle: [
    new URL("../assets/hero-novelle-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-novelle-foil-subject.webp", import.meta.url).href,
  ],
  seranya: [
    new URL("../assets/hero-seranya-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-seranya-foil-subject.webp", import.meta.url).href,
  ],
  andrei: [
    new URL("../assets/hero-andrei-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-andrei-foil-subject.webp", import.meta.url).href,
  ],
  cahir: [
    new URL("../assets/hero-cahir-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-cahir-foil-subject.webp", import.meta.url).href,
  ],
  kaz: [
    new URL("../assets/hero-kaz-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-kaz-foil-subject.webp", import.meta.url).href,
  ],
  joseph: [
    new URL("../assets/hero-joseph-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-joseph-foil-subject.webp", import.meta.url).href,
  ],
  king: [
    new URL("../assets/hero-king-foil-background.webp", import.meta.url).href,
    new URL("../assets/hero-king-foil-subject.webp", import.meta.url).href,
  ],
} satisfies Record<Role, [background: string, subject: string]>

type Drag = { id: number; x: number; y: number; startX: number; startY: number }

function clampView(value: number) {
  return Math.min(1, Math.max(-1, value))
}

export function TrialPortrait({ role, name, position, brief }: {
  role: Role; name: string; position: string; brief: string;
}) {
  const drag = useRef<Drag | null>(null)
  const [background, subject] = foilLayers[role]

  function move(event: PointerEvent<HTMLDivElement>) {
    const target = event.currentTarget
    const current = drag.current
    if (current ? current.id !== event.pointerId : event.pointerType !== "mouse") return
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const box = target.getBoundingClientRect()
    const x = clampView(current
      ? current.startX + (event.clientX - current.x) * 2.8 / box.width
      : ((event.clientX - box.left) * 2 / box.width - 1) * .36)
    const y = clampView(current
      ? current.startY + (event.clientY - current.y) * 2.8 / box.height
      : ((event.clientY - box.top) * 2 / box.height - 1) * .36)
    target.style.setProperty("--view-x", String(x))
    target.style.setProperty("--view-y", String(y))
    target.style.setProperty("--pointer-x", `${50 + 49 * x}%`)
    target.style.setProperty("--pointer-y", `${50 + 49 * y}%`)
    target.style.setProperty("--glint", String(.14 + .24 * Math.max(Math.abs(x), Math.abs(y))))
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const target = event.currentTarget
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      startX: Number(target.style.getPropertyValue("--view-x")),
      startY: Number(target.style.getPropertyValue("--view-y")),
    }
    target.setPointerCapture(event.pointerId)
    target.dataset.dragging = "true"
  }

  function reset(target: HTMLDivElement) {
    for (const prop of ["--view-x", "--view-y", "--pointer-x", "--pointer-y", "--glint"]) target.style.removeProperty(prop)
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    delete event.currentTarget.dataset.dragging
    reset(event.currentTarget)
  }

  return <div className="draft-holo-stage">
    <div className="draft-holo" onPointerMove={move} onPointerDown={startDrag}
      onPointerLeave={event => { if (!drag.current) reset(event.currentTarget) }}
      onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
      <div className="draft-holo-card">
        <div className="draft-holo-art">
          <img className="draft-holo-background" src={background} alt="" draggable={false} />
          <img className="draft-holo-subject" src={subject} alt="" draggable={false} />
          <span className="draft-holo-glint" aria-hidden="true" />
          <div className="draft-holo-caption">
            <div className="draft-holo-title"><h2>{name}</h2><span>{position}</span></div>
            <p>{brief}</p>
          </div>
        </div>
      </div>
    </div>
    <span className="draft-holo-hint">拖动转卡</span>
  </div>
}
