import type { Card, GameState, MenuItem, Snap } from "../engine/types"
import { cardText, reasonText } from "./presentation"

function face(card: Snap<Card>) {
  const effect = card.effect
  switch (effect.verb) {
    case "mark": return { kind: "seal-" + effect.marks[0], glyph: effect.marks.join("·"), label: "标记" }
    case "damage": return { kind: "strike", glyph: "↗", label: "伤害" }
    case "heal": return { kind: "restore", glyph: "+", label: "回复" }
    case "draw": return { kind: "draw", glyph: "≋", label: "抽牌" }
    case "charge": return { kind: "energy", glyph: "ϟ", label: "充能" }
  }
}

export function Hand({ state, use }: { state: GameState; use: (item: Snap<MenuItem>) => void }) {
  const team = state.teams.player
  return <section className="hand-area" aria-label="手牌">
    <div className="hand-heading"><div className="section-title"><i className="card-stack" aria-hidden="true" /><h2>我的手牌</h2><span className="count">{team.hand.length} / 6</span></div>
      <div className="piles"><span>牌库 <b>{team.deck.length}</b></span><span>弃牌 <b>{team.discard.length}</b></span></div>
    </div>
    <div className="hand-list">{team.hand.map(id => {
      const card = state.cards[id], style = face(card)
      const item = state.menu.player.find(entry => entry.key === id)
      const why = reasonText(item?.reason ?? null, card)
      const disabled = !item?.playable
      return <button key={id} className={"playing-card " + style.kind} disabled={disabled}
        aria-label={id + "，" + card.cost + "费，" + (why || cardText(card))}
        title={why || item?.choices.map(c => c.label + " · " + c.preview).join("\n")}
        onClick={() => item && use(item)}>
        <span className="card-top"><span className="cost-medal">{item?.cost ?? card.cost}</span>
          <span>{card.owner ? card.owner + "专属" : "通用牌"}</span></span>
        <span className="seal-art" aria-hidden="true"><i /><b>{style.glyph}</b></span>
        <span className="card-info"><strong>{id}</strong><small>{style.label}</small></span>
        <span className="card-copy">{cardText(card)}</span>
        {why && <span className="card-reason">{why}</span>}
      </button>
    })}</div>
    {team.hand.length === 0 && <p className="empty-hand">手牌已用完，下回合开始抽牌。</p>}
  </section>
}
