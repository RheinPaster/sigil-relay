import { describe, expect, it } from "vitest"
import { PRESETS, TRIAL_CARDS } from "../src/cards/trial"
import { applyTrialAction, bossMove, createTrial, previewTrialAttack } from "../src/engine/trial"
import type { GameState, TrialAction } from "../src/engine/types"

const options = { preset: "counter", active: "甲", harder: false, lesson: true } as const

function act(state: GameState, action: TrialAction) {
  const result = applyTrialAction(state, action)
  expect(result.events.find(event => event.type === "rejected")).toBeUndefined()
  return result.state
}

function lessonRound2() {
  let state = createTrial(10, options).state
  state = act(state, { type: "play", card: "S05", ally: "丙" })
  state = act(state, { type: "play", card: "C01" })
  expect(state.trial!.mark).toBe("丙")
  return act(state, { type: "end" })
}

describe("三人讨伐", () => {
  it.each(PRESETS)("为 $name 发 18 张牌并保留同种子牌序", preset => {
    const settings = { ...options, preset: preset.id, lesson: false }
    const { state } = createTrial(10, settings)
    const all = [...state.player.hand, ...state.player.deck]
    expect(all).toHaveLength(18)
    expect(all.filter(id => !TRIAL_CARDS[id].owner)).toHaveLength(12)
    expect(all.filter(id => TRIAL_CARDS[id].owner)).toHaveLength(6)
    expect(createTrial(10, settings).state).toEqual(state)
    expect(applyTrialAction(state, { type: "end" }).state).toBe(state)
    const after = act(state, { type: "choose", indexes: [0, 3] })
    expect(after.player.hand.slice(-2)).toEqual(state.player.deck.slice(0, 2))
    expect(after.player.deck).toContain(state.player.hand[0])
    expect(after.trial!.choice).toBeNull()
  })

  it("在同一牌序下预览并打断重锤，架势不会为每一段伤害重复扣除", () => {
    let state = lessonRound2()
    expect(state.player.units.丙.hp).toBe(7)
    expect(state.trial!.stance).toBe(4)
    state = act(state, { type: "switch", to: "乙" })
    expect(previewTrialAttack(state, "S02")).toContain("打断重锤")
    state = act(state, { type: "play", card: "S02" })
    expect(state.trial).toMatchObject({ interrupted: true, mark: null, relayed: true })
    expect(state.player.units.乙.bond).toBe(2)
    state = act(state, { type: "play", card: "C06" })
    expect(state.enemies[0].hp).toBe(25)
    expect(act(state, { type: "end" }).player.units.乙.hp).toBe(10)
  })

  it("可走抢伤路线胜利，并在转阶段前结算已公开的抱架", () => {
    let state = lessonRound2()
    state = act(state, { type: "switch", to: "甲" })
    state = act(state, { type: "play", card: "S01" })
    state = act(state, { type: "play", card: "C07" })
    state = act(state, { type: "end" })
    expect(state.enemies[0].hp).toBe(23)
    expect(state.player.units.甲.hp).toBe(8)
    state = act(state, { type: "play", card: "S01" })
    state = act(state, { type: "play", card: "C01" })
    expect(state.trial!.phase).toBe(1)
    expect(bossMove(state).name).toBe("抱架")
    state = act(state, { type: "end" })
    expect(state.enemies[0].block).toBe(5)
    expect(bossMove(state).name).toBe("连打")
    state = act(state, { type: "play", card: "C06" })
    state = act(state, { type: "play", card: "C04" })
    expect(act(state, { type: "bond" }).phase).toEqual({ kind: "finished", winner: "player" })
  })

  it("拒绝错人使用专属牌，整备可处理错位专属，第二次换人收费", () => {
    let state = createTrial(10, options).state
    expect(applyTrialAction(state, { type: "play", card: "S01" }).events).toEqual([{ type: "rejected", reason: "wrongOwner" }])
    state = act(state, { type: "prepare", card: "S01" })
    expect(state.player.hand).toHaveLength(5)
    expect(state.player.discard).toEqual(["S01"])
    expect(applyTrialAction(state, { type: "prepare", card: "C01" }).state).toBe(state)
    state = act(state, { type: "switch", to: "甲" })
    expect(state.player.ap).toBe(3)
    expect(act(state, { type: "switch", to: "乙" }).player.ap).toBe(2)
  })

  it("卡兹接印和凿甲移除的护盾合计触发自保", () => {
    const state = createTrial(10, { ...options, preset: "gamble", lesson: false, active: "乙" }).state
    state.trial!.choice = null
    state.trial!.mark = "甲"
    state.player.hand = ["S06"]
    state.enemies[0].block = 5
    const next = act(state, { type: "play", card: "S06" })
    expect(next.player.units.乙.block).toBe(2)
    expect(next.enemies[0]).toMatchObject({ block: 0, hp: 34 })
  })

  it("藏码先让玩家调换牌顶，然后才揭晓接印押注", () => {
    let state = createTrial(10, { ...options, preset: "gamble", lesson: false }).state
    state.trial!.choice = null
    state.trial!.mark = "乙"
    state.player.hand = ["S03"]
    state.player.deck = ["C07", "C01", "S08"]
    const preview = act(state, { type: "play", card: "S03" })
    expect(preview.enemies[0].hp).toBe(36)
    expect(preview.trial!.choice?.kind).toBe("top")
    state = act(preview, { type: "choose", indexes: [1, 0] })
    expect(state.trial!.choice).toMatchObject({ kind: "bet", revealed: 2 })
    state = act(state, { type: "wager", guess: "move" })
    expect(state.enemies[0].hp).toBe(30)
    expect(state.player.deck).toEqual(["C07", "S08", "C01"])
    expect(state.trial!.knownTop).toBe(1)
  })

  it("多段攻击会打到补位者并移出倒下角色的专属牌", () => {
    const state = createTrial(10, options).state
    state.trial!.phase = 2
    state.player.active = "甲"
    state.player.units.甲.hp = 2
    const next = act(state, { type: "end" })
    expect(next.player.active).toBe("乙")
    expect(next.player.units.乙.hp).toBe(7)
    expect([...next.player.hand, ...next.player.deck, ...next.player.discard]).not.toContain("S01")
  })

  it("到达第十回合仍未击败乱拳时判负", () => {
    const state = createTrial(10, options).state
    state.round = 10
    const next = act(state, { type: "end" })
    expect(next.phase).toEqual({ kind: "finished", winner: "enemy" })
    expect(next.round).toBe(10)
  })
})
