import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react"
import { createPortal } from "react-dom"
import type { Aim, GameState, Reason, TrialAim } from "../engine/types"
import { reasonText } from "./presentation"
import type { CardPose } from "./handMotion"

export type HandEntry = {
  card: string
  display: { name: string; cost: number; aim: Aim | TrialAim }
  reason: Reason | null
  playable: boolean
  text: string
  owner?: string
  art?: string
}

export type CardDrag = { card: string; over: string | null }
type FloatingCard = CardPose & { width: number; info: HandEntry }
type Grip = { pointer: number; info: HandEntry; index: number; x: number; y: number; width: number; pose: CardPose | null }

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

function targetAt(x: number, y: number) {
  const hit = document.elementFromPoint(x, y)
  if (!hit?.closest(".table") || hit.closest(".handarea, .rail, .command, .round-stamp, .battle-masthead, .hint, .result")) return null
  return hit.closest<HTMLElement>("[data-unit-target]")?.dataset.unitTarget ?? "board"
}

export function CardFace({ info }: { info: Pick<HandEntry, "display" | "owner" | "art"> }) {
  return <>
    {info.art && <img className="hand-art" src={info.art} alt="" draggable={false} />}
    <span className="cost" title={"行动点 " + info.display.cost}>{info.display.cost}</span>
    {info.owner && <span className="card-owner">{info.owner}</span>}
    <b>{info.display.name}</b>
  </>
}

const targetLabels: Record<HandEntry["display"]["aim"], string> = {
  enemy: "一名敌人",
  allEnemies: "全体敌人",
  ally: "一名我方队员",
  other: "一名其他我方队员",
  self: "无需指定单位",
  none: "无需指定单位",
}

export function HandDetails({ id, info }: { id: string; info: HandEntry }) {
  const reason = reasonText(info.reason)
  return <aside className="hero-details hand-details" id={id} role="tooltip">
    <h3>{info.display.name}<small>{info.display.cost} 行动点</small></h3>
    <dl>
      <dt>目标</dt><dd>{targetLabels[info.display.aim]}</dd>
      <dt>效果{info.owner && <small>{info.owner}专属</small>}</dt><dd>{info.text}</dd>
      {reason && <><dt>出牌条件</dt><dd>{reason}</dd></>}
    </dl>
  </aside>
}

export function Hand({ state, status, drawing, opening, busy, armed, play, preparing, guidance, inspection, onInspect, onDrag, onDrop, playingSlot }: {
  state: GameState; status: HandEntry[]; drawing: number; preparing?: boolean;
  opening: boolean; busy: boolean; armed: string | null; play: (cardId: string) => void; guidance?: string;
  inspection: { index: number; id: string } | null; onInspect: (index: number | null) => void;
  onDrag: (drag: CardDrag | null) => void; onDrop: (card: string, target: string, pose: CardPose) => void;
  playingSlot: number | null
}) {
  const player = state.player
  const [touchOpen, setTouchOpen] = useState(false)
  const [floating, setFloating] = useState<FloatingCard | null>(null)
  const grip = useRef<Grip | null>(null)
  const latestDrop = useRef(onDrop)
  const handArea = useRef<HTMLElement>(null)

  useLayoutEffect(() => { latestDrop.current = onDrop }, [onDrop])
  useEffect(() => {
    if (opening) setTouchOpen(false)
  }, [opening])
  useEffect(() => {
    if (!touchOpen) return
    const closeOutside = (event: MouseEvent) => {
      if (event.target instanceof Node && !handArea.current?.contains(event.target)) setTouchOpen(false)
    }
    document.addEventListener("click", closeOutside, true)
    return () => document.removeEventListener("click", closeOutside, true)
  }, [touchOpen])

  useEffect(() => {
    function cancel() {
      const held = grip.current
      grip.current = null
      if (!held?.pose) return
      setFloating(null)
      onDrag(null)
    }
    function move(event: PointerEvent) {
      const held = grip.current
      if (!held || held.pointer !== event.pointerId) return
      const dx = event.clientX - held.x
      const dy = event.clientY - held.y
      if (!held.pose && (Math.hypot(dx, dy) < 8 || (event.pointerType === "touch" && Math.abs(dx) > Math.abs(dy)))) return
      const x = event.clientX
      const y = event.clientY - 18
      const travelX = x - (held.pose?.x ?? held.x)
      const travelY = y - (held.pose?.y ?? held.y - 18)
      // Keep a visible bend from the pull itself, then add a smaller response to each move.
      const pullX = clamp(dx / (held.width * .78), 1)
      const lift = clamp(-dy / (held.width * .82), 1)
      const pose: CardPose = {
        x, y, slot: held.index,
        yaw: clamp(pullX * 32 + lift * 8 + clamp(travelX, 15) * .64, 42),
        pitch: clamp(lift * 35 - clamp(travelY, 14) * .58, 40),
        roll: clamp(pullX * 14 + lift * 9 + clamp(travelX, 14) * .53, 22),
      }
      held.pose = pose
      setFloating({ ...pose, info: held.info, width: held.width })
      onDrag({ card: held.info.card, over: targetAt(event.clientX, event.clientY) })
    }
    function end(event: PointerEvent) {
      const held = grip.current
      if (!held || held.pointer !== event.pointerId) return
      cancel()
      if (!held.pose || event.type !== "pointerup") return
      const target = targetAt(event.clientX, event.clientY)
      if (target) latestDrop.current(held.info.card, target, { ...held.pose, x: event.clientX, y: event.clientY - 18 })
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      cancel()
      onInspect(null)
    }
    window.addEventListener("pointermove", move, true)
    window.addEventListener("pointerup", end, true)
    window.addEventListener("pointercancel", end, true)
    window.addEventListener("keydown", escape)
    window.addEventListener("blur", cancel)
    return () => {
      window.removeEventListener("pointermove", move, true)
      window.removeEventListener("pointerup", end, true)
      window.removeEventListener("pointercancel", end, true)
      window.removeEventListener("keydown", escape)
      window.removeEventListener("blur", cancel)
    }
  }, [onDrag, onInspect])

  function grabCard(event: ReactPointerEvent<HTMLButtonElement>, index: number, info: HandEntry) {
    if (!event.isPrimary || event.button !== 0 || busy || preparing || !info.playable || grip.current) return
    const button = event.currentTarget
    button.setPointerCapture(event.pointerId)
    grip.current = { pointer: event.pointerId, info, index, x: event.clientX, y: event.clientY, width: button.offsetWidth, pose: null }
  }

  return <section className="handarea" ref={handArea} aria-label="手牌" aria-busy={opening}
    data-touch-open={touchOpen} data-empty={status.length === 0} data-dragging={Boolean(floating)}
    style={{ "--hand-count": Math.max(1, status.length) } as CSSProperties}>
    {guidance && <div className="hand-meta"><span className="hand-description">{guidance}</span></div>}
    <div className="hand" id="battle-hand">
      {status.map((info, index) => {
        const { card: id, display: card } = info
        const why = reasonText(info.reason)
        const awaiting = drawing > 0 && index >= status.length - drawing
        return <button key={id + ":" + index} data-card-id={id}
          className={"hand-card card" + (info.playable || preparing ? "" : " off") + (awaiting || playingSlot === index ? " awaiting" : "") +
            (floating?.slot === index ? " dragging" : "")}
          style={{ "--fan": (index - (status.length - 1) / 2) * 2.6 + "deg" } as CSSProperties}
          disabled={busy}
          aria-disabled={busy || (!info.playable && !preparing)}
          aria-pressed={armed === id}
          aria-describedby={inspection?.index === index ? inspection.id : undefined}
          aria-label={card.name + "，行动点 " + card.cost + (info.owner ? "，" + info.owner + "专属" : "") + (why ? "，" + why : "")}
          onFocus={event => { if (event.currentTarget.matches(":focus-visible")) onInspect(index) }}
          onBlur={() => onInspect(null)}
          onMouseEnter={() => onInspect(index)} onMouseLeave={() => onInspect(null)}
          onPointerDown={event => grabCard(event, index, info)}
          onClick={event => { if (preparing || (info.playable && event.detail === 0)) play(id) }}>
          <CardFace info={info} />
        </button>
      })}
      {player.hand.length === 0 && <p className="empty">手牌已用完，下回合抽牌。</p>}
    </div>
    {!touchOpen && !busy && status.length > 0 && <button type="button" className="hand-peek-toggle"
      aria-label="展开手牌" aria-controls="battle-hand" aria-expanded={false}
      onPointerDown={event => { if (event.pointerType === "touch") setTouchOpen(true) }}
      onClick={() => setTouchOpen(true)} />}
    {floating && createPortal(<div className="hand-card drag-preview" aria-hidden="true"
      style={{ left: floating.x, top: floating.y, width: floating.width, "--drag-pitch": `${floating.pitch}deg`,
        "--drag-yaw": `${floating.yaw}deg`, "--drag-roll": `${floating.roll}deg`,
        "--drag-light": `${50 + (floating.yaw ?? 0) * .92 - (floating.pitch ?? 0) * .25}%`,
        "--drag-light-angle": `${123 + (floating.roll ?? 0) * 1.6}deg` } as CSSProperties}>
      <CardFace info={floating.info} />
    </div>, document.body)}
  </section>
}
