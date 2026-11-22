import { expect, it } from "vitest"
import { CARDS } from "../src/cards/catalog"
import { createGame, handStatus } from "../src/engine/game"
import type { GameEvent } from "../src/engine/types"
import { cardText, eventText, logBatch } from "../src/ui/presentation"

it("卡面文字展示变体伤害与四种基础牌", () => {
  const { state } = createGame(8)
  const normal = handStatus(state).find(entry => entry.card === "普通攻击")!
  expect(normal.display.name).toBe("重击")
  expect(cardText(normal.display, normal.damage)).toBe("造成 8 点伤害")
  expect(cardText(CARDS.防御)).toBe("获得 4 点本回合护盾")
  expect(cardText(CARDS.集气)).toBe("行动点 +1")
  expect(cardText(CARDS.抽卡)).toBe("抽 2 张牌")
})

it("战报跳过未来事件类型，并继续记录同一批的后续事件", () => {
  const { state } = createGame(1)
  const futureEvent = { type: "futureEvent" } as unknown as GameEvent
  expect(eventText(futureEvent, state)).toBeNull()
  expect(logBatch([futureEvent, { type: "gameOver", winner: "enemy" }], state, 7))
    .toEqual([{ round: 7, text: "我方全灭", tone: "plain" }])
})

it("敌人行动按名字记入战报", () => {
  const { state } = createGame(1)
  expect(eventText({ type: "enemyActed", name: "乱拳", text: "攻击（攻击力 3）" }, state))
    .toBe("乱拳：攻击（攻击力 3）")
})
