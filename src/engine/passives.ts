import { HERO_ORDER } from "../cards/roster"
import { drawMatching } from "./deck"
import { consumeBreach, dealDamage, enemyRef, healCombatant, playerRef, setBreach } from "./effects"
import type { Enemy, GameEvent, GameState, HeroSpec } from "./types"

type BondSkill = (state: GameState, events: GameEvent[], target?: Enemy) => void

export const bondSkills: Record<HeroSpec["bondId"], BondSkill> = {
  senos: (state, events) => {
    for (const enemy of state.enemies) dealDamage(state, enemyRef(enemy), 12, events)
  },
  novelle: (_state, events, target) => {
    if (!target) return
    target.stunned = true
    events.push({ type: "stunned", target: enemyRef(target) })
  },
  andrei: (state, events, target) => {
    if (target) dealDamage(state, enemyRef(target), state.player.units[state.player.active].atk * 2, events)
  },
  cahir: (state, events) => {
    let highest = 0
    for (const enemy of state.enemies) {
      highest = Math.max(highest, consumeBreach(state, enemyRef(enemy), events))
    }
    healCombatant(state, playerRef(state), highest * 3, events)
  },
  seranya: (state, events) => {
    for (const hero of HERO_ORDER) healCombatant(state, { side: "player", hero }, 6, events)
  },
  kaz: (state, events) => {
    for (const enemy of state.enemies) setBreach(state, enemyRef(enemy), enemy.breach + 3, events)
  },
  joseph: (state, events) => drawMatching(state, id => id === "防御", events),
  king: (state, events, target) => {
    if (!target) return
    const ref = enemyRef(target)
    const count = consumeBreach(state, ref, events)
    dealDamage(state, ref, count, events)
  },
}
