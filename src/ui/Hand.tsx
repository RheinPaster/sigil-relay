import { HAND_LIMIT } from "../engine/deck"
import type { handStatus } from "../engine/game"
import type { GameState } from "../engine/types"
import { cardText, reasonText } from "./presentation"

export function Hand({ state, status, armed, play }: {
  state: GameState; status: ReturnType<typeof handStatus>; armed: string | null; play: (cardId: string) => void
}) {
  const player = state.player
  return <section className="handarea" aria-label="手牌">
    <div className="hand-meta">
      <span>手牌 <b>{player.hand.length}</b>/{HAND_LIMIT}</span>
      <span aria-live="polite" aria-atomic="true">牌库 <b>{player.deck.length}</b> / 弃牌 <b>{player.discard.length}</b></span>
    </div>
    <div className="cards">
      {status.map((info, index) => {
        const { card: id, display: card } = info
        const why = reasonText(info.reason)
        const description = cardText(card, info.damage)
        return <button key={id + ":" + index}
          className={"card" + (info.playable ? "" : " off") + (armed === id ? " armed" : "")}
          disabled={!info.playable}
          title={why || description}
          aria-label={card.name + "，行动点 " + card.cost + "，" + (why || description)}
          onClick={() => play(id)}>
          <span className="cost" title={"行动点 " + card.cost}>{card.cost}</span>
          <span className="cname">{card.name}</span>
          <span className="ctext">{description}</span>
          {id !== card.name && <span className="variant-label">普通攻击变体</span>}
          {why && <span className="why">{why}</span>}
        </button>
      })}
      {player.hand.length === 0 && <p className="empty">手牌已用完，下回合抽牌。</p>}
    </div>
  </section>
}
