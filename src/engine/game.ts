import { CARDS, DECK } from "../cards/catalog"
import { createEnemies } from "../cards/enemies"
import { HEROES, HERO_ORDER } from "../cards/roster"
import { draw, seededShuffle } from "./deck"
import { applyMark, combatantOf, dealDamage, healCombatant, playerRef, tickMarks } from "./effects"
import type { Action, GameEvent, GameState, Hero, Reason, Result, TargetRef } from "./types"

export const AP_PER_TURN = 4
const START_HAND = 5
const DRAW_PER_TURN = 2

function newUnit(hero: Hero) {
  const maxHp = HEROES[hero].maxHp
  return { hp: maxHp, maxHp, mark: null, markTurns: 0, weak: 0 }
}

function setAP(state: GameState, after: number, events: GameEvent[]) {
  const before = state.player.ap
  state.player.ap = after
  if (before !== after) events.push({ type: "apChanged", before, after })
}

export function createGame(seed: number): Result {
  const state: GameState = {
    round: 1,
    phase: { kind: "turn" },
    player: {
      active: "甲",
      units: { 甲: newUnit("甲"), 乙: newUnit("乙"), 丙: newUnit("丙") },
      ap: AP_PER_TURN,
      hand: [],
      deck: seededShuffle(DECK, seed),
      discard: [],
    },
    enemies: createEnemies(),
  }
  const events: GameEvent[] = [{ type: "turnStarted", round: 1 }]
  draw(state, START_HAND, events)
  return { state, events }
}

function targetOf(state: GameState, index: number | undefined): TargetRef {
  const idx = index ?? -1
  return { side: "enemy", id: state.enemies[idx].id }
}

function playCard(state: GameState, action: Extract<Action, { type: "play" }>, events: GameEvent[]) {
  const card = CARDS[action.card]
  const player = state.player
  player.hand.splice(player.hand.indexOf(action.card), 1)
  setAP(state, player.ap - card.cost, events)
  events.push({ type: "played", card: card.id, name: card.name })

  const effect = card.effect
  if (effect.verb === "draw") {
    draw(state, effect.amount, events)
  } else if (effect.verb === "ap") {
    setAP(state, player.ap + effect.amount, events)
  } else if (effect.verb === "heal") {
    healCombatant(state, playerRef(state), effect.amount, events)
  } else {
    const target = targetOf(state, action.target)
    if (effect.verb === "mark") {
      for (const mark of effect.marks) {
        if (combatantOf(state, target).hp <= 0) break
        applyMark(state, target, mark, events)
      }
    } else {
      const marked = state.enemies[action.target ?? -1].mark !== null
      const amount = effect.ifMarked !== undefined && marked ? effect.ifMarked : effect.amount
      dealDamage(state, playerRef(state), target, amount, events)
      for (const mark of effect.marks ?? []) {
        if (combatantOf(state, target).hp <= 0) break
        applyMark(state, target, mark, events)
      }
    }
  }
  player.discard.push(card.id)
}

function enemyTurn(state: GameState, events: GameEvent[]) {
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue
    const intent = enemy.intents[enemy.cursor % enemy.intents.length]
    enemy.cursor += 1
    const self: TargetRef = { side: "enemy", id: enemy.id }

    if (intent.kind === "attack") {
      const value = enemy.atk + intent.value
      events.push({ type: "enemyActed", name: enemy.name, text: `攻击，造成 ${value} 点伤害` })
      dealDamage(state, self, playerRef(state), value, events)
    } else if (intent.kind === "mark") {
      events.push({ type: "enemyActed", name: enemy.name, text: `施加状态 ${intent.mark}` })
      applyMark(state, playerRef(state), intent.mark, events)
    } else if (intent.kind === "heal") {
      const allies = state.enemies.filter(e => e.hp > 0)
      const target = allies.reduce((a, b) => (a.hp <= b.hp ? a : b))
      events.push({ type: "enemyActed", name: enemy.name, text: `为 ${target.name} 回复 ${intent.value} 点` })
      healCombatant(state, { side: "enemy", id: target.id }, intent.value, events)
    } else {
      enemy.atk += intent.value
      events.push({ type: "enemyActed", name: enemy.name, text: `攻击力 +${intent.value}` })
    }
    if (state.phase.kind === "finished") return
  }
}

function endTurn(state: GameState, events: GameEvent[]) {
  tickMarks(state, "player", events)
  setAP(state, 0, events)
  enemyTurn(state, events)
  if (state.phase.kind === "finished") return
  tickMarks(state, "enemy", events)
  state.round += 1
  setAP(state, AP_PER_TURN, events)
  draw(state, DRAW_PER_TURN, events)
  events.push({ type: "turnStarted", round: state.round })
}

function validate(state: GameState, action: Action): Reason | null {
  if (state.phase.kind === "finished") return "finished"
  if (action.type === "end") return null

  if (action.type === "switch") {
    if (action.to === state.player.active) return "invalidTarget"
    if (state.player.units[action.to].hp <= 0) return "invalidTarget"
    if (state.player.ap < 1) return "noAP"
    return null
  }

  const card = CARDS[action.card]
  if (!card || !state.player.hand.includes(action.card)) return "notInHand"
  if (state.player.ap < card.cost) return "noAP"
  if (card.owner && card.owner !== state.player.active) return "wrongHero"
  if (card.aim === "enemy") {
    if (action.target === undefined) return "noTarget"
    const enemy = state.enemies[action.target]
    if (!enemy || enemy.hp <= 0) return "invalidTarget"
  }
  return null
}

export function applyAction(previous: GameState, action: Action): Result {
  const reason = validate(previous, action)
  if (reason) return { state: previous, events: [{ type: "rejected", reason }] }

  const state = structuredClone(previous)
  const events: GameEvent[] = []

  if (action.type === "switch") {
    state.player.active = action.to
    setAP(state, state.player.ap - 1, events)
    events.push({ type: "switched", to: action.to })
  } else if (action.type === "play") {
    playCard(state, action, events)
  } else {
    endTurn(state, events)
  }

  if (state.phase.kind === "finished") events.push({ type: "gameOver", winner: state.phase.winner })
  return { state, events }
}

// 界面用：把当前能打的手牌和不可打的原因算好，UI 不重复判断规则。
export function handStatus(state: GameState): { card: string; playable: boolean; reason: Reason | null }[] {
  return state.player.hand.map(card => {
    const card0 = CARDS[card]
    if (state.phase.kind === "finished") return { card, playable: false, reason: "finished" as Reason }
    if (state.player.ap < card0.cost) return { card, playable: false, reason: "noAP" as Reason }
    if (card0.owner && card0.owner !== state.player.active) {
      return { card, playable: false, reason: "wrongHero" as Reason }
    }
    return { card, playable: true, reason: null }
  })
}

export { HERO_ORDER }
