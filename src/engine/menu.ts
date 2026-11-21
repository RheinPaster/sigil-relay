import { HERO_ORDER } from "../cards/roster"
import { activeRef, forecast, otherSide } from "./effects"
import type { Action, CardId, Cost, GameState, MenuItem, Reason, Side, UnitRef } from "./types"

const prices = { basic: 1, skill: 2, ultimate: 3, switch: 1, end: 0 } as const
const actionKeys = ["basic", "skill", "ultimate", "switch", "end"] as const

function preview(state: GameState, action: Action): string {
  if (action.type === "switch") return "换上" + action.to + "，保留各自充能"
  if (action.type === "end") return "清空余费，交给另一方行动"
  if (action.type === "play" && state.cards[action.card].effect.verb === "draw") return "抽 1 张牌"
  const parts: string[] = []
  for (const event of forecast(state, action)) {
    if (event.type === "damaged") parts.push("伤害 " + event.actual)
    if (event.type === "healed") parts.push("回复 " + event.actual)
    if (event.type === "chargeChanged") parts.push("充能 " + event.before + "→" + event.after)
    if (event.type === "paired") parts.push({ AB: "A+B 削弱", AC: "A+C 直伤", BC: "B+C 恢复" }[event.pair])
    if (event.type === "markChanged" && event.after) parts.push((event.why === "refresh" ? "刷新 " : "挂 ") + event.after.kind)
    if (event.type === "defeated") parts.push(event.unit.hero + "倒下")
  }
  return parts.join(" · ") || "数值已满"
}

function item(state: GameState, side: Side, key: MenuItem["key"]): MenuItem {
  const team = state.teams[side]
  const card = Object.hasOwn(state.cards, key) ? state.cards[key as CardId] : undefined
  const cost: Cost = card ? card.cost : prices[key as keyof typeof prices]
  const result: MenuItem = { key, cost, choices: [], playable: false, reason: null }
  const stop = (reason: Reason): MenuItem => ({ ...result, reason })
  if (state.phase.kind !== "turn" || !team.active) return stop("finished")
  if (state.phase.side !== side) return stop("wrongTurn")
  const active = team.units[team.active]
  if (card?.owner && card.owner !== team.active) return stop("wrongHero")
  if (key === "ultimate" && active.charge !== 3) return stop("notCharged")
  if (team.ap < cost) return stop("noAP")
  if (card?.effect.verb === "heal" && state.heroes[team.active].maxHp - active.hp < (card.effect.minMissingHp ?? 0)) {
    return stop("condition")
  }
  const base = { side, revision: state.revision }
  function add(label: string, action: Action) {
    result.choices.push({ label, action, preview: preview(state, action) })
  }
  if (card) {
    const own = activeRef(state, side)
    const enemy = activeRef(state, otherSide(side))
    const targets: (UnitRef | null)[] = card.aim === "none" ? [null]
      : card.aim === "ownActive" ? [own] : card.aim === "enemyActive" ? [enemy] : [enemy, own]
    for (const target of targets) {
      const label = target ? (target.side === side ? "己方" : "敌方") + " · " + target.hero : "抽牌"
      add(label, { ...base, type: "play", card: card.id, target })
    }
  } else if (key === "switch") {
    for (const hero of HERO_ORDER) {
      if (hero !== team.active && team.units[hero].hp > 0) add("换上" + hero, { ...base, type: "switch", to: hero })
    }
  } else if (key === "basic" || key === "skill" || key === "ultimate" || key === "end") {
    add(key === "end" ? "结束回合" : "敌方 · " + state.teams[otherSide(side)].active, { ...base, type: key })
  }
  result.playable = result.choices.length > 0
  if (!result.playable) result.reason = "invalidTarget"
  return result
}

export function makeMenus(state: GameState): Record<Side, MenuItem[]> {
  const forSide = (side: Side) => state.phase.kind === "finished" ? [] :
    [...actionKeys, ...state.teams[side].hand].map(key => item(state, side, key))
  return { player: forSide("player"), opponent: forSide("opponent") }
}

function matches(a: Action, b: Action): boolean {
  if (a.type !== b.type) return false
  if (a.type === "switch" && b.type === "switch") return a.to === b.to
  if (a.type === "play" && b.type === "play") {
    if (a.card !== b.card) return false
    if (!a.target || !b.target) return a.target === b.target
    return a.target.side === b.target.side && a.target.hero === b.target.hero
  }
  return true
}

export function validate(state: GameState, action: Action): Reason | Cost {
  if (state.phase.kind === "finished") return "finished"
  if (action.revision !== state.revision) return "stale"
  if (state.phase.side !== action.side) return "wrongTurn"
  const key = action.type === "play" ? action.card : action.type
  const entry = state.menu[action.side].find(option => option.key === key)
  if (!entry) return action.type === "play" ? "notInHand" : "invalidTarget"
  if (entry.reason) return entry.reason
  return entry.choices.some(choice => matches(action, choice.action)) ? entry.cost : "invalidTarget"
}
