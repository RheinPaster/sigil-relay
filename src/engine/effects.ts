import { HERO_ORDER } from "../cards/roster"
import type { Action, BattleState, Charge, GameEvent, GameState, Mark, MoveId, Pair, Side, Team, UnitRef } from "./types"

export const otherSide = (side: Side): Side => side === "player" ? "opponent" : "player"

export function activeRef(state: GameState, side: Side): UnitRef {
  const hero = state.teams[side].active
  if (!hero) throw new Error("此队已全灭")
  return { side, hero }
}

export function draftOf(state: GameState): BattleState {
  // 只复制会被结算修改的队伍，静态配置共享，菜单在行动完成后重建。
  return { ...state, teams: structuredClone(state.teams) as Record<Side, Team>, menu: { player: [], opponent: [] } }
}

function clearMark(state: BattleState, ref: UnitRef, why: "pair" | "expiry" | "ko", events: GameEvent[]) {
  const unit = state.teams[ref.side].units[ref.hero]
  if (!unit.mark) return
  events.push({ type: "markChanged", unit: ref, before: unit.mark, after: null, why })
  unit.mark = null
}

export function clearTimers(state: BattleState, ref: UnitRef, why: "expiry" | "ko", events: GameEvent[]) {
  const team = state.teams[ref.side]
  const unit = team.units[ref.hero]
  if (why === "ko" || (unit.mark && unit.mark.expiresOnOwnTurn <= team.turnsStarted)) {
    clearMark(state, ref, why, events)
  }
  unit.weak = unit.weak.filter(budget => {
    if (why !== "ko" && budget.ownTurn > team.turnsStarted) return true
    events.push({ type: "weakChanged", unit: ref, ownTurn: budget.ownTurn, left: null })
    return false
  })
}

function replaceDefeated(state: BattleState, target: UnitRef, events: GameEvent[]) {
  const team = state.teams[target.side]
  clearTimers(state, target, "ko", events)
  events.push({ type: "defeated", unit: target })
  const index = HERO_ORDER.indexOf(target.hero)
  const order = [...HERO_ORDER.slice(index + 1), ...HERO_ORDER.slice(0, index)]
  const next = order.find(hero => team.units[hero].hp > 0) ?? null
  team.active = next
  events.push({ type: "activeChanged", side: target.side, from: target.hero, to: next, why: "ko" })
  if (!next) state.phase = { kind: "finished", winner: otherSide(target.side) }
}

function hit(state: BattleState, source: UnitRef, target: UnitRef, base: number,
  via: MoveId | "card" | "AC", events: GameEvent[]) {
  const team = state.teams[source.side]
  const victim = state.teams[target.side].units[target.hero]
  const budget = team.units[source.hero].weak.find(b => b.ownTurn === team.turnsStarted)
  let amount = base
  if (via !== "AC" && budget && budget.left > 0) {
    const reduction = Math.min(amount, budget.left)
    budget.left = (budget.left - reduction) as typeof budget.left
    amount -= reduction
    events.push({ type: "weakChanged", unit: source, ownTurn: budget.ownTurn, left: budget.left })
  }
  const actual = Math.min(victim.hp, amount)
  victim.hp -= actual
  events.push({ type: "damaged", source, target, via, base, actual, hpAfter: victim.hp })
  if (!victim.hp) replaceDefeated(state, target, events)
}

function heal(state: BattleState, source: UnitRef, target: UnitRef, base: number, via: "card" | "BC", events: GameEvent[]) {
  const unit = state.teams[target.side].units[target.hero]
  const actual = Math.min(base, state.heroes[target.hero].maxHp - unit.hp)
  unit.hp += actual
  events.push({ type: "healed", source, target, via, base, actual, hpAfter: unit.hp })
}

function charge(state: BattleState, ref: UnitRef, value: number, events: GameEvent[]) {
  const unit = state.teams[ref.side].units[ref.hero]
  const after = Math.min(3, value) as Charge
  if (unit.charge !== after) events.push({ type: "chargeChanged", unit: ref, before: unit.charge, after })
  unit.charge = after
}

function applyMark(state: BattleState, source: UnitRef, target: UnitRef, mark: Mark, events: GameEvent[]) {
  const team = state.teams[target.side]
  const unit = team.units[target.hero]
  const ownTurn = team.turnsStarted + 1
  const before = unit.mark
  if (!before || before.kind === mark) {
    unit.mark = { kind: mark, expiresOnOwnTurn: ownTurn }
    events.push({ type: "markChanged", unit: target, before, after: unit.mark, why: before ? "refresh" : "apply" })
    return
  }
  const pair = [before.kind, mark].sort().join("") as Pair
  clearMark(state, target, "pair", events)
  events.push({ type: "paired", target, pair })
  if (pair === "AC") hit(state, source, target, 3, "AC", events)
  if (pair === "BC") heal(state, source, target, 3, "BC", events)
  if (pair === "AB" && !unit.weak.some(budget => budget.ownTurn === ownTurn)) {
    unit.weak.push({ ownTurn, left: 2 })
    events.push({ type: "weakChanged", unit: target, ownTurn, left: 2 })
  }
}

function markSequence(state: BattleState, source: UnitRef, target: UnitRef, marks: readonly Mark[], events: GameEvent[]) {
  for (const mark of marks) {
    // 同一动作一直绑定原目标，倒下后不把后续标记打在替补上。
    if (state.teams[target.side].units[target.hero].hp === 0) break
    applyMark(state, source, target, mark, events)
  }
}

// 单位数值结算的共享入口。抽牌、换位、交接由 game.ts 编排。
export function resolveUnitEffect(state: BattleState, action: Action, events: GameEvent[]) {
  const source = activeRef(state, action.side)
  const actor = state.teams[source.side].units[source.hero]
  if (action.type === "play") {
    const effect = state.cards[action.card].effect
    const target = action.target
    if (effect.verb === "draw" || !target) return
    const unit = state.teams[target.side].units[target.hero]
    switch (effect.verb) {
      case "mark": return markSequence(state, source, target, effect.marks, events)
      case "damage": {
        const amount = "ifMarked" in effect && unit.mark ? effect.ifMarked : effect.amount
        return hit(state, source, target, amount, "card", events)
      }
      case "heal": return heal(state, source, target, effect.amount, "card", events)
      case "charge": return charge(state, target, unit.charge + effect.amount, events)
    }
  }
  if (action.type === "switch" || action.type === "end") return
  const target = activeRef(state, otherSide(action.side))
  const move = state.heroes[source.hero].moves[action.type]
  charge(state, source, action.type === "ultimate" ? 0 : actor.charge + 1, events)
  hit(state, source, target, move.damage, action.type, events)
  markSequence(state, source, target, move.marks, events)
}

export function forecast(state: GameState, action: Action): GameEvent[] {
  const events: GameEvent[] = []
  resolveUnitEffect(draftOf(state), action, events)
  return events
}
