import { CARDS, DECK, NORMAL_ATTACK } from "../cards/catalog"
import { createEnemies } from "../cards/enemies"
import { HEROES, HERO_ORDER } from "../cards/roster"
import { draw, shuffleDeck } from "./deck"
import { attackPower, combatantOf, consumeBreach, dealDamage, enemyRef, healCombatant, playerRef, setBlock, setBreach } from "./effects"
import { bondSkills } from "./passives"
import type { Action, Card, GameEvent, GameState, Hero, HeroSpec, Reason, Result, TargetRef, Unit } from "./types"

export const AP_PER_TURN = 3
export const AP_LIMIT = 5
const START_HAND = 5
const DRAW_PER_TURN = 2

function newUnit(spec: HeroSpec): Unit {
  return { spec: { ...spec }, hp: spec.maxHp, maxHp: spec.maxHp, atk: spec.atk, bond: 0, breach: 0, block: 0 }
}

function setAP(state: GameState, value: number, events: GameEvent[]) {
  const before = state.player.ap
  const after = Math.min(AP_LIMIT, value)
  state.player.ap = after
  if (before !== after) events.push({ type: "apChanged", before, after })
}

export function createGameState(seed: number, lineup: Readonly<Record<Hero, HeroSpec>>, enemies = createEnemies()): GameState {
  return {
    round: 1, rng: seed >>> 0, deckRng: seed >>> 0, phase: { kind: "turn" },
    player: {
      active: "甲", units: { 甲: newUnit(lineup.甲), 乙: newUnit(lineup.乙), 丙: newUnit(lineup.丙) },
      ap: AP_PER_TURN, hand: [], deck: [], discard: [],
    },
    enemies,
  }
}

export function createGame(seed: number, lineup: Readonly<Record<Hero, HeroSpec>> = HEROES): Result {
  const state = createGameState(seed, lineup)
  const events: GameEvent[] = [{ type: "turnStarted", round: 1 }]
  shuffleDeck(state, DECK)
  draw(state, START_HAND, events)
  return { state, events }
}

function activeUnit(state: GameState) {
  return state.player.units[state.player.active]
}

function effectiveCard(state: GameState, id: string): Card | undefined {
  if (!Object.hasOwn(CARDS, id)) return undefined
  const face = id === NORMAL_ATTACK ? activeUnit(state).spec.normalAttack : CARDS[id as keyof typeof CARDS]
  return { id, ...face }
}

function setBond(state: GameState, hero: Hero, value: Unit["bond"], events: GameEvent[]) {
  const unit = state.player.units[hero]
  if (unit.bond === value) return
  unit.bond = value
  events.push({ type: "bondChanged", hero, value })
}

function roll(state: GameState) {
  state.rng = (Math.imul(state.rng, 1664525) + 1013904223) >>> 0
  return state.rng / 4294967296
}

function resolveCard(state: GameState, card: Card, target: TargetRef | undefined, events: GameEvent[]) {
  const hero = state.player.active
  const unit = activeUnit(state)
  const effect = card.effect
  switch (effect.verb) {
    case "attack": {
      if (!target) return
      const double = effect.doubleChance !== undefined && roll(state) < effect.doubleChance
      const amount = attackPower(unit.atk, effect) * (double ? 2 : 1)
      for (let i = 0; i < (effect.hits ?? 1) && combatantOf(state, target).hp > 0; i++) {
        dealDamage(state, target, amount, events)
      }
      if (effect.breach) setBreach(state, target, combatantOf(state, target).breach + effect.breach, events)
      if (effect.block) setBlock(state, hero, unit.block + effect.block, events)
      return
    }
    case "breach": {
      const targets = target ? [target] : state.enemies.map(enemyRef)
      for (const ref of targets) setBreach(state, ref, combatantOf(state, ref).breach + effect.amount, events)
      return
    }
    case "detonate":
      if (target) dealDamage(state, target, consumeBreach(state, target, events) * effect.perStack, events)
      return
    case "block": return setBlock(state, hero, unit.block + effect.amount, events)
    case "heal": return healCombatant(state, playerRef(state), effect.amount, events)
    case "draw": return draw(state, effect.amount, events)
    case "ap": return setAP(state, state.player.ap + effect.amount, events)
  }
}

function playCard(state: GameState, card: Card, index: number | undefined, events: GameEvent[]) {
  const player = state.player
  const { bond } = activeUnit(state)
  const target = card.aim === "enemy" && index !== undefined ? enemyRef(state.enemies[index]) : undefined
  player.hand.splice(player.hand.indexOf(card.id), 1)
  setAP(state, player.ap - card.cost, events)
  events.push({ type: "played", card: card.id, name: card.name })
  if (bond < 4) setBond(state, player.active, (bond + 1) as Unit["bond"], events)
  resolveCard(state, card, target, events)
  player.discard.push(card.id)
}

function enemyTurn(state: GameState, events: GameEvent[]) {
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue
    const intent = enemy.intents[enemy.cursor % enemy.intents.length]
    enemy.cursor++
    if (enemy.stunned) {
      enemy.stunned = false
      events.push({ type: "enemyActed", name: enemy.name, text: "眩晕，跳过本次行动" })
      continue
    }
    const acted = (text: string) => events.push({ type: "enemyActed", name: enemy.name, text })
    const target = playerRef(state)
    switch (intent.kind) {
      case "attack":
        acted(`攻击（攻击力 ${enemy.atk}）`)
        dealDamage(state, target, enemy.atk, events)
        break
      case "breach":
        acted("施加 1 层破绽")
        setBreach(state, target, combatantOf(state, target).breach + 1, events)
        break
      case "heal": {
        const allies = state.enemies.filter(ally => ally.hp > 0)
        const ally = allies.reduce((a, b) => a.hp <= b.hp ? a : b)
        acted(`为 ${ally.name} 回复 ${intent.value} 点生命`)
        healCombatant(state, enemyRef(ally), intent.value, events)
        break
      }
      case "buff":
        enemy.atk += intent.value
        acted(`攻击力 +${intent.value}`)
        break
    }
    if (state.phase.kind === "finished") return
  }
}

function endTurn(state: GameState, events: GameEvent[]) {
  enemyTurn(state, events)
  for (const hero of HERO_ORDER) setBlock(state, hero, 0, events)
  if (state.phase.kind === "finished") return
  state.round++
  setAP(state, state.player.ap + AP_PER_TURN, events)
  draw(state, DRAW_PER_TURN, events)
  events.push({ type: "turnStarted", round: state.round })
}

function targetReason(state: GameState, index: number | undefined): Reason | null {
  if (index === undefined) return "noTarget"
  if (!Number.isInteger(index) || !(state.enemies[index]?.hp > 0)) return "invalidTarget"
  return null
}

export function bondStatus(state: GameState): { reason: Reason | null; targets: number[] } {
  const unit = activeUnit(state)
  const targets = unit.spec.bondAim === "enemy" ? state.enemies.flatMap((enemy, i) => enemy.hp > 0 ? [i] : []) : []
  const reason = state.phase.kind === "finished" ? "finished" : unit.bond !== 4 ? "bondNotReady"
    : unit.spec.bondAim && !targets.length ? "invalidTarget" : null
  return { reason, targets }
}

function cardReason(state: GameState, card: Card): Reason | null {
  if (state.phase.kind === "finished") return "finished"
  if (state.player.ap < card.cost) return "noAP"
  return null
}

function validate(state: GameState, action: Action, card: Card | undefined): Reason | null {
  if (state.phase.kind === "finished") return "finished"
  switch (action.type) {
    case "end": return null
    case "switch":
      return action.to !== state.player.active && state.player.units[action.to]?.hp > 0 ? null : "invalidTarget"
    case "bond": {
      const status = bondStatus(state)
      if (status.reason) return status.reason
      if (activeUnit(state).spec.bondAim === "enemy") return targetReason(state, action.target)
      return action.target === undefined ? null : "invalidTarget"
    }
    case "play":
      if (!card || !state.player.hand.includes(action.card)) return "notInHand"
      return cardReason(state, card) ?? (card.aim === "enemy" ? targetReason(state, action.target) : null)
  }
}

export function applyAction(previous: GameState, action: Action): Result {
  const card = action.type === "play" ? effectiveCard(previous, action.card) : undefined
  const reason = validate(previous, action, card)
  if (reason) return { state: previous, events: [{ type: "rejected", reason }] }
  const state = structuredClone(previous)
  const events: GameEvent[] = []
  switch (action.type) {
    case "switch":
      state.player.active = action.to
      events.push({ type: "switched", to: action.to })
      break
    case "play":
      if (card) playCard(state, card, action.target, events)
      break
    case "bond": {
      const hero = state.player.active
      setBond(state, hero, 0, events)
      events.push({ type: "bondUsed", hero })
      bondSkills[activeUnit(state).spec.bondId](state, events,
        action.target === undefined ? undefined : state.enemies[action.target])
      break
    }
    case "end": endTurn(state, events)
  }
  if (state.phase.kind === "finished") events.push({ type: "gameOver", winner: state.phase.winner })
  return { state, events }
}

export function handStatus(state: GameState) {
  return state.player.hand.flatMap(id => {
    const card = effectiveCard(state, id)
    if (!card) return []
    const reason = cardReason(state, card)
    const damage = card.effect.verb === "attack" ? attackPower(activeUnit(state).atk, card.effect) : undefined
    return [{ card: id, display: card, damage, playable: reason === null, reason }]
  })
}

export { HERO_ORDER }
