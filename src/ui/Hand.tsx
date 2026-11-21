import { CARDS } from "../cards/catalog"
import { HAND_LIMIT } from "../engine/deck"
import { handStatus } from "../engine/game"
import type { GameState } from "../engine/types"
import { cardText, reasonText } from "./presentation"

export function Hand({ state, armed, play }: { state: GameState; armed: string | null; play: (cardId: string) => void }) {
  const player = state.player
  const status = handStatus(state)
  return <section className="handarea" aria-label="手牌">
    <div className="hand-meta">
      <span>手牌 <b>{player.hand.length}</b>/{HAND_LIMIT}</span>
      <span>牌库 <b>{player.deck.length}</b></span>
      <span>弃牌 <b>{player.discard.length}</b></span>
    </div>
    <div className="cards">
      {player.hand.map((id, index) => {
        const card = CARDS[id]
        const info = status[index]
        const why = reasonText(info?.reason ?? null)
        return <button key={id + index}
          className={"card" + (info?.playable ? "" : " off") + (armed === id ? " armed" : "")}
          disabled={!info?.playable}
          title={why || cardText(card)}
          aria-label={card.name + "，" + card.cost + "费，" + (why || cardText(card))}
          onClick={() => play(id)}>
          <span className="cost">{card.cost}</span>
          <span className="cname">{card.name}</span>
          <span className="ctext">{cardText(card)}</span>
          <span className="owner">{card.owner ? card.owner + "专属" : "通用"}</span>
          {why && <span className="why">{why}</span>}
        </button>
      })}
      {player.hand.length === 0 && <p className="empty">手牌已用完，下回合抽牌。</p>}
    </div>
  </section>
}
