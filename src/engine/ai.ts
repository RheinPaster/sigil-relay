import { DECK } from "../cards/catalog"
import { activeRef, forecast, otherSide } from "./effects"
import type { Action, CardId, GameState, MenuItem, Pair, Side } from "./types"

// 同一策略也供固定牌序验收驱动先手。顺序对应设计文档的余费表。
export function chooseTurnAction(state: GameState): Action | null {
  if (state.phase.kind !== "turn") return null
  const side = state.phase.side
  const enemySide = otherSide(side)
  const team = state.teams[side]
  const hero = activeRef(state, side).hero
  const actor = team.units[hero]
  const missingHp = state.heroes[hero].maxHp - actor.hp
  const enemy = state.teams[enemySide]
  const target = enemy.units[activeRef(state, enemySide).hero]

  function option(key: MenuItem["key"], aim?: Side): Action | undefined {
    const entry = state.menu[side].find(item => item.key === key)
    return entry?.choices.find(({ action }) =>
      aim === undefined || (action.type === "play" && action.target?.side === aim))?.action
  }
  function pairCard(ids: readonly CardId[], aim: Side, pair: Pair) {
    for (const id of ids) {
      const card = state.cards[id]
      if (card.cost !== 1 || card.effect.verb !== "mark") continue
      const action = option(id, aim)
      if (action && forecast(state, action).some(e => e.type === "paired" && e.pair === pair)) return action
    }
  }
  const end = option("end")!
  if (team.ap >= 3) return option("ultimate") ?? (actor.hp <= 4 ? option("急救") : undefined) ?? option("skill")!
  if (team.ap > 0 && enemy.basicCount >= 3) {
    if (!target.weak.some(b => b.ownTurn === enemy.turnsStarted + 1)) {
      const weaken = pairCard(["A签", "B签"], enemySide, "AB")
      if (weaken) return weaken
    }
    const bandage = option("包扎")
    if (bandage) return bandage
  }
  if (team.ap === 2) return pairCard(DECK, enemySide, "AC") ?? option("basic")!
  if (team.ap === 1) {
    const basic = option("basic")!
    if (forecast(state, basic).some(e => e.type === "defeated")) return basic
    const recover = missingHp >= 3 ? pairCard(DECK, side, "BC") : undefined
    return recover ?? option("包扎") ?? (actor.charge < 3 ? option("蓄势") : undefined) ?? end
  }
  return option("换手") ?? end
}

export function chooseAIAction(state: GameState): Action | null {
  return state.phase.kind === "turn" && state.phase.side === "opponent" ? chooseTurnAction(state) : null
}
