import { useEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"
import { handLimit } from "../engine/deck"
import type { GameState, Reason } from "../engine/types"
import { reasonText } from "./presentation"

export type HandEntry = {
  card: string
  display: { name: string; cost: number; aim: string }
  reason: Reason | null
  playable: boolean
  text: string
  owner?: string
  art?: string
}

export function Hand({ state, status, drawing, opening, busy, armed, play, preparing, guidance }: {
  state: GameState; status: HandEntry[]; drawing: number; preparing?: boolean;
  opening: boolean; busy: boolean; armed: string | null; play: (cardId: string) => void; guidance?: string
}) {
  const player = state.player
  const [inspecting, setInspecting] = useState<string | null>(null)
  const [touchOpen, setTouchOpen] = useState(false)
  const handArea = useRef<HTMLElement>(null)
  useEffect(() => {
    if (opening) setTouchOpen(false)
  }, [opening])
  useEffect(() => {
    if (!touchOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !handArea.current?.contains(event.target)) setTouchOpen(false)
    }
    document.addEventListener("pointerdown", closeOutside)
    return () => document.removeEventListener("pointerdown", closeOutside)
  }, [touchOpen])
  const inspected = status.find(entry => entry.card === (armed ?? inspecting))
  return <section className="handarea" ref={handArea} aria-label="手牌" aria-busy={opening}
    data-touch-open={touchOpen} data-empty={status.length === 0}
    style={{ "--hand-count": Math.max(status.length, 1) } as CSSProperties}>
    <div className="hand-meta">
      <span>手牌 <b>{player.hand.length}</b>/{handLimit(state)}</span>
      <span className="compact-deck">牌库 {player.deck.length} · 弃牌 {player.discard.length}</span>
      {inspected ? <span className="hand-description">{inspected.display.name} · {inspected.text}</span>
        : guidance && <span className="hand-description">{guidance}</span>}
    </div>
    <div className="hand" id="battle-hand">
      {status.map((info, index) => {
        const { card: id, display: card } = info
        const why = reasonText(info.reason)
        const description = info.text
        const awaiting = drawing > 0 && index >= status.length - drawing
        const art = info.art
        return <button key={id + ":" + index}
          className={"hand-card card" + (info.playable || preparing ? "" : " off") + (awaiting ? " awaiting" : "")}
          style={{ "--fan": (index - (status.length - 1) / 2) * 2.6 + "deg" } as CSSProperties}
          disabled={!info.playable && !preparing || busy}
          aria-pressed={armed === id}
          title={why || description}
          aria-label={card.name + "，行动点 " + card.cost + "，" + (info.owner ? info.owner + "专属，" : "") + (why || description)}
          onFocus={() => setInspecting(id)} onBlur={() => setInspecting(null)}
          onMouseEnter={() => setInspecting(id)} onMouseLeave={() => setInspecting(null)}
          onClick={() => play(id)}>
          {art && <img className="hand-art" src={art} alt="" draggable={false} />}
          <span className="cost" title={"行动点 " + card.cost}>{card.cost}</span>
          {info.owner && <span className="card-owner">{info.owner}</span>}
          <b>{card.name}</b>
        </button>
      })}
      {player.hand.length === 0 && <p className="empty">手牌已用完，下回合抽牌。</p>}
    </div>
    {!touchOpen && !busy && status.length > 0 && <button type="button" className="hand-peek-toggle"
      aria-label="展开手牌" aria-controls="battle-hand" aria-expanded={false}
      onClick={() => setTouchOpen(true)} />}
  </section>
}
