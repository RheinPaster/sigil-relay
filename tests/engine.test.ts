import { describe, expect, it } from "vitest"
import { createEnemies } from "../src/cards/enemies"
import { applyAction, createGame } from "../src/engine/game"
import type { GameState } from "../src/engine/types"

function base(): GameState {
  return {
    round: 1,
    phase: { kind: "turn" },
    player: {
      active: "甲",
      units: {
        甲: { hp: 13, maxHp: 13, mark: null, markTurns: 0, weak: 0 },
        乙: { hp: 11, maxHp: 11, mark: null, markTurns: 0, weak: 0 },
        丙: { hp: 11, maxHp: 11, mark: null, markTurns: 0, weak: 0 },
      },
      ap: 4, hand: [], deck: [], discard: [],
    },
    enemies: createEnemies(),
  }
}

describe("开局", () => {
  it("起手 5 张、4 点费用、场上三只怪", () => {
    const { state } = createGame(7)
    expect(state.player.hand).toHaveLength(5)
    expect(state.player.ap).toBe(4)
    expect(state.enemies).toHaveLength(3)
    expect(state.round).toBe(1)
  })

  it("同一个种子得到同一副牌序", () => {
    expect(createGame(42).state.player.deck).toEqual(createGame(42).state.player.deck)
  })
})

describe("出牌", () => {
  it("直拳：扣 1 费，造成 3 点伤害", () => {
    const state = base()
    state.player.hand = ["直拳"]
    const { state: next } = applyAction(state, { type: "play", card: "直拳", target: 0 })
    expect(next.player.ap).toBe(3)
    expect(next.enemies[0].hp).toBe(11)
    expect(next.player.hand).toHaveLength(0)
    expect(next.player.discard).toEqual(["直拳"])
  })

  it("费用不足时拒绝，且不改动原状态", () => {
    const state = base()
    state.player.hand = ["重拳"]
    state.player.ap = 2
    const { state: next, events } = applyAction(state, { type: "play", card: "重拳", target: 0 })
    expect(next).toBe(state)
    expect(events[0]).toMatchObject({ type: "rejected", reason: "noAP" })
  })

  it("专属牌需要对应角色出战", () => {
    const state = base()
    state.player.hand = ["点火"]
    const { events } = applyAction(state, { type: "play", card: "点火", target: 0 })
    expect(events[0]).toMatchObject({ type: "rejected", reason: "wrongHero" })
  })

  it("换人花 1 费并切换出战位", () => {
    const state = base()
    const { state: next } = applyAction(state, { type: "switch", to: "丙" })
    expect(next.player.active).toBe("丙")
    expect(next.player.ap).toBe(3)
  })
})

describe("状态与组合", () => {
  it("A + C 立即造成 4 点组合伤害并清空两个状态", () => {
    const state = base()
    state.player.active = "乙"
    state.player.hand = ["点火"]
    state.enemies[0].mark = "A"
    state.enemies[0].markTurns = 2
    const { state: next } = applyAction(state, { type: "play", card: "点火", target: 0 })
    // 点火本体 2 点，A+C 组合再 4 点
    expect(next.enemies[0].hp).toBe(8)
    expect(next.enemies[0].mark).toBeNull()
  })

  it("丙的兑现对带状态的敌人打 4，对空状态打 2", () => {
    const marked = base()
    marked.player.active = "丙"
    marked.player.hand = ["兑现"]
    marked.enemies[0].mark = "B"
    marked.enemies[0].markTurns = 2
    expect(applyAction(marked, { type: "play", card: "兑现", target: 0 }).state.enemies[0].hp).toBe(10)

    const plain = base()
    plain.player.active = "丙"
    plain.player.hand = ["兑现"]
    expect(applyAction(plain, { type: "play", card: "兑现", target: 0 }).state.enemies[0].hp).toBe(12)
  })

  it("A + B 给目标记上削弱", () => {
    const state = base()
    state.player.active = "乙"
    state.player.hand = ["引线"]
    state.enemies[0].mark = "A"
    state.enemies[0].markTurns = 2
    const { state: next } = applyAction(state, { type: "play", card: "引线", target: 0 })
    expect(next.enemies[0].weak).toBe(3)
  })
})

describe("回合流转", () => {
  it("结束回合后三只怪依次行动，回合 +1 并补满费用", () => {
    const state = base()
    state.player.deck = ["快刺", "摸鱼", "直拳"]
    const { state: next, events } = applyAction(state, { type: "end" })
    expect(next.round).toBe(2)
    expect(next.player.ap).toBe(4)
    expect(next.player.hand).toHaveLength(2)
    expect(events.filter(e => e.type === "enemyActed")).toHaveLength(3)
  })

  it("牌库抽空后不再洗回，只跳过抽牌", () => {
    const state = base()
    state.player.deck = []
    state.player.discard = []
    const { state: next, events } = applyAction(state, { type: "end" })
    expect(next.player.hand).toHaveLength(0)
    expect(events.some(e => e.type === "drawSkipped")).toBe(true)
  })

  it("伤害会打到我方出战角色，并记录事件", () => {
    const state = base()
    const { state: next, events } = applyAction(state, { type: "end" })
    expect(next.player.units.甲.hp).toBeLessThan(13)
    expect(events.some(e => e.type === "damaged" && e.target.side === "player")).toBe(true)
  })
})

describe("胜负", () => {
  it("打倒全部三只怪判胜", () => {
    const state = base()
    state.enemies.forEach(enemy => { enemy.hp = 1 })
    state.player.hand = ["重拳"]
    state.player.ap = 3
    const first = applyAction(state, { type: "play", card: "重拳", target: 0 }).state
    first.player.hand = ["重拳"]
    first.player.ap = 3
    const second = applyAction(first, { type: "play", card: "重拳", target: 1 }).state
    second.player.hand = ["重拳"]
    second.player.ap = 3
    const third = applyAction(second, { type: "play", card: "重拳", target: 2 }).state
    expect(third.phase).toEqual({ kind: "finished", winner: "player" })
  })

  it("我方三人全灭判负", () => {
    const state = base()
    state.player.units.甲.hp = 1
    state.player.units.乙.hp = 0
    state.player.units.丙.hp = 0
    state.enemies[0].atk = 99
    const { state: next } = applyAction(state, { type: "end" })
    expect(next.phase).toEqual({ kind: "finished", winner: "enemy" })
  })
})
