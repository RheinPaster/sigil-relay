import type { Combatant, GameEvent, GameState, Mark, Pair, TargetRef } from "./types"

export const PAIR_EFFECT = { AB: "削弱", AC: "直伤", BC: "恢复" } as const
const PAIR_DAMAGE = 4
const PAIR_HEAL = 4
const PAIR_WEAKEN = 3

export function combatantOf(state: GameState, ref: TargetRef): Combatant {
  if (ref.side === "player") return state.player.units[ref.hero]
  const enemy = state.enemies.find(e => e.id === ref.id)
  if (!enemy) throw new Error("敌人不存在：" + ref.id)
  return enemy
}

export function playerRef(state: GameState): TargetRef {
  return { side: "player", hero: state.player.active }
}

export function enemyRef(state: GameState, index: number): TargetRef {
  return { side: "enemy", id: state.enemies[index].id }
}

export function aliveEnemies(state: GameState) {
  return state.enemies.filter(e => e.hp > 0)
}

function checkDefeat(state: GameState, ref: TargetRef, events: GameEvent[]) {
  if (ref.side === "player") {
    const alive = (["甲", "乙", "丙"] as const).filter(hero => state.player.units[hero].hp > 0)
    if (alive.length === 0) {
      state.phase = { kind: "finished", winner: "enemy" }
      return
    }
    // 倒下后按 甲→乙→丙 的顺序找下一个存活者补位。
    if (state.player.units[state.player.active].hp <= 0) {
      const order = ["甲", "乙", "丙"] as const
      const from = order.indexOf(state.player.active)
      for (let step = 1; step <= order.length; step++) {
        const next = order[(from + step) % order.length]
        if (state.player.units[next].hp > 0) {
          state.player.active = next
          events.push({ type: "activeChanged", to: next })
          break
        }
      }
    }
    return
  }
  if (aliveEnemies(state).length === 0) state.phase = { kind: "finished", winner: "player" }
}

export function dealDamage(state: GameState, source: TargetRef | null, target: TargetRef,
  amount: number, events: GameEvent[]) {
  let value = amount
  if (source) {
    const attacker = combatantOf(state, source)
    if (attacker.weak > 0) {
      const cut = Math.min(value, attacker.weak)
      attacker.weak -= cut
      value -= cut
      events.push({ type: "weakened", target: source, value: attacker.weak })
    }
  }
  const victim = combatantOf(state, target)
  const actual = Math.min(victim.hp, value)
  victim.hp -= actual
  events.push({ type: "damaged", target, value: actual })
  if (victim.hp <= 0) {
    events.push({ type: "defeated", target })
    checkDefeat(state, target, events)
  }
}

export function healCombatant(state: GameState, target: TargetRef, amount: number, events: GameEvent[]) {
  const unit = combatantOf(state, target)
  const actual = Math.min(amount, unit.maxHp - unit.hp)
  if (actual <= 0) return
  unit.hp += actual
  events.push({ type: "healed", target, value: actual })
}

export function applyMark(state: GameState, target: TargetRef, mark: Mark, events: GameEvent[]) {
  const unit = combatantOf(state, target)

  if (unit.mark && unit.mark !== mark) {
    const pair = [unit.mark, mark].sort().join("") as Pair
    unit.mark = null
    unit.markTurns = 0
    events.push({ type: "markChanged", target, mark: null, why: "pair" })
    events.push({ type: "paired", target, pair })
    if (pair === "AB") {
      unit.weak = PAIR_WEAKEN
      events.push({ type: "weakened", target, value: unit.weak })
    }
    if (pair === "AC") dealDamage(state, null, target, PAIR_DAMAGE, events)
    if (pair === "BC") healCombatant(state, target, PAIR_HEAL, events)
    return
  }

  unit.mark = mark
  unit.markTurns = 2
  events.push({ type: "markChanged", target, mark, why: "apply" })
}

// 标记只在「持有方自己的回合结束」时计时，所以挂上后能跨过一次对方的回合。
export function tickMarks(state: GameState, side: "player" | "enemy", events: GameEvent[]) {
  if (side === "player") {
    for (const hero of ["甲", "乙", "丙"] as const) {
      const unit = state.player.units[hero]
      if (!unit.mark) continue
      unit.markTurns -= 1
      if (unit.markTurns <= 0) {
        unit.mark = null
        events.push({ type: "markChanged", target: { side: "player", hero }, mark: null, why: "expire" })
      }
    }
    return
  }
  for (const enemy of state.enemies) {
    if (!enemy.mark) continue
    enemy.markTurns -= 1
    if (enemy.markTurns <= 0) {
      enemy.mark = null
      events.push({ type: "markChanged", target: { side: "enemy", id: enemy.id }, mark: null, why: "expire" })
    }
  }
}
