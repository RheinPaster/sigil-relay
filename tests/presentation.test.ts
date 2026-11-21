import { expect, it } from "vitest"
import type { GameEvent } from "../src/engine/types"
import { eventText, logBatch } from "../src/ui/presentation"

it("战报跳过未来事件类型，并继续记录同一批的后续事件", () => {
  const futureEvent = { type: "futureEvent" } as unknown as GameEvent
  expect(eventText(futureEvent)).toBeNull()
  expect(logBatch([futureEvent, { type: "gameOver", winner: "opponent" }], 7))
    .toEqual([{ round: 7, text: "对手获胜", tone: "plain" }])
})
