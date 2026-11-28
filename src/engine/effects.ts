import { HERO_ORDER } from "../cards/roster"
import { TRIAL_CARDS } from "../cards/trial"
import type { Attack, Combatant, Enemy, GameEvent, GameState, Hero, TargetRef } from "./types"

export function combatantOf(state: GameState, ref: TargetRef): Combatant {
  if (ref.side === "player") return state.player.units[ref.hero]
  const enemy = state.enemies.find(e => e.id === ref.id)
  if (!enemy) throw new Error("敌人不存在：" + ref.id)
  return enemy
}

export function playerRef(state: GameState): TargetRef {
  return { side: "player", hero: state.player.active }
}

export function enemyRef(enemy: Enemy): TargetRef {
  return { side: "enemy", id: enemy.id }
}

export function attackPower(atk: number, effect: Attack) {
  return Math.max(0, atk * (effect.multiplier ?? 1) + (effect.offset ?? 0))
}

function checkDefeat(state: GameState, ref: TargetRef, events: GameEvent[]) {
  if (ref.side === "enemy") {
    if (state.enemies.every(enemy => enemy.hp === 0)) state.phase = { kind: "finished", winner: "player" }
    return
  }
  if (HERO_ORDER.every(hero => state.player.units[hero].hp === 0)) {
    state.phase = { kind: "finished", winner: "enemy" }
    return
  }
  if (ref.hero !== state.player.active) return
  const from = HERO_ORDER.indexOf(state.player.active)
  for (let step = 1; step < HERO_ORDER.length; step++) {
    const next = HERO_ORDER[(from + step) % HERO_ORDER.length]
    if (state.player.units[next].hp > 0) {
      state.player.active = next
      events.push({ type: "activeChanged", to: next })
      break
    }
  }
}

export function setBlock(state: GameState, hero: Hero, value: number, events: GameEvent[]) {
  const unit = state.player.units[hero]
  if (unit.block === value) return
  unit.block = value
  events.push({ type: "blockChanged", hero, value })
}

export function dealDamage(state: GameState, target: TargetRef, amount: number, events: GameEvent[]) {
  const victim = combatantOf(state, target)
  if (victim.hp <= 0 || amount <= 0) return 0

  let damage = amount + victim.breach * 2
  if (target.side === "player") {
    const unit = state.player.units[target.hero]
    const blocked = Math.min(unit.block, damage)
    if (blocked > 0) {
      setBlock(state, target.hero, unit.block - blocked, events)
      events.push({ type: "blocked", target, value: blocked })
      damage -= blocked
    }
  } else {
    const enemy = state.enemies.find(entry => entry.id === target.id)
    const blocked = Math.min(enemy?.block ?? 0, damage)
    if (enemy && blocked > 0) {
      enemy.block = (enemy.block ?? 0) - blocked
      damage -= blocked
      events.push({ type: "blocked", target, value: blocked })
    }
  }

  return loseLife(state, target, damage, events)
}

export function loseLife(state: GameState, target: TargetRef, damage: number, events: GameEvent[]) {
  const victim = combatantOf(state, target)
  if (victim.hp <= 0) return 0
  const actual = Math.min(victim.hp, damage)
  victim.hp -= actual
  events.push({ type: "damaged", target, value: actual })
  if (victim.hp === 0) {
    events.push({ type: "defeated", target })
    checkDefeat(state, target, events)
    if (state.trial && target.side === "player") {
      const owner = state.player.units[target.hero].spec.bondId
      state.trial.knownTop = state.player.deck.slice(0, state.trial.knownTop).filter(id => TRIAL_CARDS[id]?.owner !== owner).length
      for (const pile of ["hand", "deck", "discard"] as const) {
        state.player[pile] = state.player[pile].filter(id => TRIAL_CARDS[id]?.owner !== owner)
      }
    }
  }
  return actual
}

export function healCombatant(state: GameState, target: TargetRef, amount: number, events: GameEvent[]) {
  const unit = combatantOf(state, target)
  if (unit.hp <= 0) return
  const actual = Math.min(amount, unit.maxHp - unit.hp)
  if (actual <= 0) return
  unit.hp += actual
  events.push({ type: "healed", target, value: actual })
}

export function setBreach(state: GameState, target: TargetRef, count: number, events: GameEvent[]) {
  const unit = combatantOf(state, target)
  const next = Math.max(0, Math.min(3, count))
  if (unit.breach === next || (unit.hp === 0 && next > 0)) return
  unit.breach = next
  events.push({ type: "breachChanged", target, value: next })
}

export function consumeBreach(state: GameState, target: TargetRef, events: GameEvent[]) {
  const count = combatantOf(state, target).breach
  setBreach(state, target, 0, events)
  return count
}
