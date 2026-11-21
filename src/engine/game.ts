import { CARDS, DECK } from "../cards/catalog"
import { HEROES, HERO_ORDER } from "../cards/roster"
import { draw, loadDeck, seededShuffle } from "./deck"
import type { Shuffle } from "./deck"
import { clearTimers, draftOf, otherSide, resolveUnitEffect } from "./effects"
import { makeMenus, validate } from "./menu"
import type { Action, AP, BattleState, GameEvent, GameState, Hero, Result, Side, Team, Unit } from "./types"

const sides = ["player", "opponent"] as const

function newTeam(): Team {
  const unit = (hero: Hero): Unit => ({ hp: HEROES[hero].maxHp, charge: 0, mark: null, weak: [] })
  return { active: "甲", units: { 甲: unit("甲"), 乙: unit("乙"), 丙: unit("丙") },
    turnsStarted: 0, basicCount: 0, ap: 0, deck: [], discard: [], hand: [] }
}

function setAP(state: BattleState, side: Side, after: AP, events: GameEvent[]) {
  const before = state.teams[side].ap
  state.teams[side].ap = after
  if (before !== after) events.push({ type: "apChanged", side, before, after })
}

function startTurn(state: BattleState, side: Side, shuffle: Shuffle, events: GameEvent[]) {
  const team = state.teams[side]
  state.phase = { kind: "turn", side }
  team.turnsStarted++
  team.basicCount = 0
  events.push({ type: "turnStarted", side, round: state.round, ownTurn: team.turnsStarted })
  setAP(state, side, 4, events)
  draw(state, side, 2, shuffle, events)
}

// 可注入确定的洗牌结果，在同一套真实接口上复现设计文档的固定牌序。
export function createEngine(shuffle: Shuffle = seededShuffle) {
  function createGame(seed: number): Result {
    const state: BattleState = { revision: 0, round: 1, rng: seed >>> 0,
      phase: { kind: "turn", side: "player" }, heroes: HEROES, cards: CARDS,
      teams: { player: newTeam(), opponent: newTeam() }, menu: { player: [], opponent: [] } }
    const events: GameEvent[] = [{ type: "started", seed: state.rng }]
    for (const side of sides) {
      events.push({ type: "activeChanged", side, from: null, to: "甲", why: "setup" })
      loadDeck(state, side, DECK, "setup", shuffle, events)
      draw(state, side, 3, shuffle, events)
    }
    startTurn(state, "player", shuffle, events)
    state.menu = makeMenus(state)
    return { state, events }
  }

  function applyAction(previous: GameState, action: Action): Result {
    const cost = validate(previous, action)
    if (typeof cost !== "number") return { state: previous, events: [{ type: "rejected", action, reason: cost }] }
    const state = draftOf(previous)
    const events: GameEvent[] = [{ type: "acted", action, cost }]
    const side = action.side
    const team = state.teams[side]
    setAP(state, side, (team.ap - cost) as AP, events)

    switch (action.type) {
      case "end":
        for (const hero of HERO_ORDER) clearTimers(state, { side, hero }, "expiry", events)
        setAP(state, side, 0, events)
        events.push({ type: "turnEnded", side, round: state.round })
        if (side === "opponent") state.round++
        startTurn(state, otherSide(side), shuffle, events)
        break
      case "switch":
        events.push({ type: "activeChanged", side, from: team.active, to: action.to, why: "switch" })
        team.active = action.to
        break
      case "play": {
        team.hand.splice(team.hand.indexOf(action.card), 1)
        const effect = state.cards[action.card].effect
        if (effect.verb === "draw") draw(state, side, effect.amount, shuffle, events)
        else resolveUnitEffect(state, action, events)
        team.discard.push(action.card)
        events.push({ type: "discarded", side, card: action.card })
        break
      }
      default:
        if (action.type === "basic") team.basicCount++
        resolveUnitEffect(state, action, events)
    }
    state.revision++
    if (state.phase.kind === "finished") events.push({ type: "gameOver", winner: state.phase.winner })
    state.menu = makeMenus(state)
    return { state, events }
  }
  return { createGame, applyAction }
}

export const { createGame, applyAction } = createEngine()
