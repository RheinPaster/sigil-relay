import { expect, it } from "vitest"
import { createEnemies } from "../src/cards/enemies"
import type { GameEvent, GameState } from "../src/engine/types"
import { cardText } from "../src/ui/presentation"
import { CARDS } from "../src/cards/catalog"
import { eventText, logBatch } from "../src/ui/presentation"

function state0(): GameState {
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

it("卡面文字能读出条件伤害与附带状态", () => {
  expect(cardText(CARDS["兑现"])).toBe("造成 2 点伤害，目标带状态时改为 4 点")
  expect(cardText(CARDS["点火"])).toBe("造成 2 点伤害，并挂 C")
})

it("战报跳过未来事件类型，并继续记录同一批的后续事件", () => {
  const state = state0()
  const futureEvent = { type: "futureEvent" } as unknown as GameEvent
  expect(eventText(futureEvent, state)).toBeNull()
  expect(logBatch([futureEvent, { type: "gameOver", winner: "enemy" }], state, 7))
    .toEqual([{ round: 7, text: "我方全灭", tone: "plain" }])
})

it("敌人行动按名字记入战报", () => {
  const state = state0()
  expect(eventText({ type: "enemyActed", name: "乱拳", text: "攻击，造成 3 点伤害" }, state))
    .toBe("乱拳：攻击，造成 3 点伤害")
})
