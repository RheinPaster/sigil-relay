import { CARDS } from "../cards/catalog"
import { HAND_LIMIT } from "../engine/deck"
import { handStatus } from "../engine/game"
import type { Card, GameState } from "../engine/types"
import { cardText, reasonText } from "./presentation"

function face(card: Card) {
  const effect = card.effect
  switch (effect.verb) {
    case "mark": return { kind: "seal-" + effect.marks[0], glyph: effect.marks.join("·"), label: "标记" }
    case "damage": return { kind: "strike", glyph: "↗", label: effect.ifMarked !== undefined ? "兑现" : "伤害" }
    case "heal": return { kind: "restore", glyph: "+", label: "回复" }
    case "draw": return { kind: "draw", glyph: "≋", label: "抽牌" }
    case "ap": return { kind: "energy", glyph: "ϟ", label: "费用" }
  }
}

export function Hand({ state, play }: { state: GameState; play: (cardId: string) => void }) {
  const player = state.player
  const status = handStatus(state)
  return <section className="hand-area" aria-label="手牌">
    <div className="hand-heading"><div className="section-title"><i className="card-stack" aria-hidden="true" /><h2>我的手牌</h2>
      <span className="count">{player.hand.length} / {HAND_LIMIT}</span></div>
      <div className="piles"><span>牌库 <b>{player.deck.length}</b></span><span>弃牌 <b>{player.discard.length}</b></span></div>
    </div>
    <div className="hand-list">{player.hand.map((id, index) => {
      const card = CARDS[id]
      const style = face(card)
      const state0 = status[index]
      const why = reasonText(state0?.reason ?? null)
      return <button key={id + index} className={"playing-card " + style.kind} disabled={!state0?.playable}
        aria-label={card.name + "，" + card.cost + "费，" + (why || cardText(card))}
        title={why || cardText(card)}
        onClick={() => play(id)}>
        <span className="card-top"><span className="cost-medal">{card.cost}</span>
          <span>{card.owner ? card.owner + "专属" : "通用牌"}</span></span>
        <span className="seal-art" aria-hidden="true"><i /><b>{style.glyph}</b></span>
        <span className="card-info"><strong>{card.name}</strong><small>{style.label}</small></span>
        <span className="card-copy">{cardText(card)}</span>
        {why && <span className="card-reason">{why}</span>}
      </button>
    })}</div>
    {player.hand.length === 0 && <p className="empty-hand">手牌已用完，下回合开始抽牌。</p>}
  </section>
}
