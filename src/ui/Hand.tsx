import { useState } from "react"
import type { CSSProperties } from "react"
import { handArt } from "../assets/visuals"
import { HAND_LIMIT } from "../engine/deck"
import type { handStatus } from "../engine/game"
import type { GameEvent, GameState } from "../engine/types"
import { cardText, reasonText } from "./presentation"

export function Hand({ state, status, events, busy, armed, play }: {
  state: GameState; status: ReturnType<typeof handStatus>; events: readonly GameEvent[];
  busy: boolean; armed: string | null; play: (cardId: string) => void
}) {
  const player = state.player
  const [inspecting, setInspecting] = useState<string | null>(null)
  const inspected = status.find(entry => entry.card === (armed ?? inspecting))
  const drawn = events.filter(event => event.type === "drawn").length
  return <section className="handarea" aria-label="手牌">
    <div className="hand-meta">
      <span>手牌 <b>{player.hand.length}</b>/{HAND_LIMIT}</span>
      <span className="compact-deck">牌库 {player.deck.length} · 弃牌 {player.discard.length}</span>
      {inspected && <span className="hand-description">{inspected.display.name} · {reasonText(inspected.reason) || cardText(inspected.display, inspected.damage)}</span>}
    </div>
    <div className="hand">
      {status.map((info, index) => {
        const { card: id, display: card } = info
        const why = reasonText(info.reason)
        const description = cardText(card, info.damage)
        const recentlyDrawn = index >= status.length - drawn
        const art = handArt[id]
        return <button key={id + ":" + index}
          className={"hand-card card" + (info.playable ? "" : " off") + (recentlyDrawn ? " dealt" : "")}
          style={{ "--fan": (index - (status.length - 1) / 2) * 2.6 + "deg",
            "--deal-delay": Math.max(0, index - (status.length - drawn)) * 40 + "ms" } as CSSProperties}
          disabled={!info.playable || busy}
          aria-pressed={armed === id}
          title={why || description}
          aria-label={card.name + "，行动点 " + card.cost + "，" + (why || description)}
          onFocus={() => setInspecting(id)} onBlur={() => setInspecting(null)}
          onMouseEnter={() => setInspecting(id)} onMouseLeave={() => setInspecting(null)}
          onClick={() => play(id)}>
          {art && <img className="hand-art" src={art} alt="" draggable={false} />}
          <span className="cost" title={"行动点 " + card.cost}>{card.cost}</span>
          <b>{card.name}</b>
        </button>
      })}
      {player.hand.length === 0 && <p className="empty">手牌已用完，下回合抽牌。</p>}
    </div>
  </section>
}
