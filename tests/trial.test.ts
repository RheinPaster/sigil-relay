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
  it("藏码的赌局结算导致换人时仍记得哪名角色打出了专属牌", () => {
    const { state } = createTrial(10, { ...options, preset: "gamble", lesson: false })
    state.trial!.choice = null
    state.trial!.mark = "乙"
    state.player.units.甲.hp = 2
    state.player.hand = ["S03"]
    state.player.deck = ["C07"]
    const choosing = act(state, { type: "play", card: "S03" })
    expect(choosing.trial!.choice?.kind).toBe("top")
    const pending = applyTrialAction(choosing, { type: "choose", indexes: [0] })
    expect(pending.state.trial!.choice?.kind).toBe("bet")
    expect(pending.events.some(event => event.type === "cardResolved")).toBe(false)
    const result = applyTrialAction(pending.state, { type: "wager", guess: "move" })
    expect(result.state.player.active).not.toBe("甲")
    expect(result.events.find(event => event.type === "cardResolved")).toMatchObject({ card: "S03", specialtyCaster: "甲" })
  })

  it("崩甲仅在实际破盾时把破盾量交给羁绊演出", () => {
    const { state } = createTrial(10, { ...options, preset: "gamble", lesson: false, active: "乙" })
    state.trial!.choice = null
    state.player.units.乙.bond = 4
    expect(applyTrialAction(state, { type: "bond" }).events.find(event => event.type === "bondUsed"))
      .toEqual({ type: "bondUsed", hero: "乙" })
    state.enemies[0].block = 5
    expect(applyTrialAction(state, { type: "bond" }).events.find(event => event.type === "bondUsed"))
      .toEqual({ type: "bondUsed", hero: "乙", shieldBroken: 5 })
  })

  it.each([
    { card: "C12", kind: "top", selection: [0, 1, 2] },
    { card: "C16", kind: "store", selection: [0] },
  ])("$card 只在完成选牌后发出结算事件", ({ card, kind, selection }) => {
    const { state } = createTrial(10, options)
    state.player.hand = [card]
    state.player.deck = ["C01", "C04", "C07"]
    const pending = applyTrialAction(state, { type: "play", card })
    expect(pending.state.trial!.choice?.kind).toBe(kind)
    expect(pending.events.some(event => event.type === "cardResolved")).toBe(false)
    expect(applyTrialAction(pending.state, { type: "choose", indexes: [] }).state).toBe(pending.state)
    const complete = applyTrialAction(pending.state, { type: "choose", indexes: selection })
    expect(complete.events.filter(event => event.type === "cardResolved")).toEqual([
      { type: "cardResolved", card, targets: [] },
    ])
  })

  it("回春覆盖所有存活角色，只有损血角色产生治疗数值", () => {
    const { state } = createTrial(10, options)
    state.player.hand = ["C11"]
    state.player.units.乙.hp = 0
    state.player.units.丙.hp -= 2
    const { events } = applyTrialAction(state, { type: "play", card: "C11" })
    expect(events.find(event => event.type === "cardResolved")).toMatchObject({
      card: "C11", targets: [{ side: "player", hero: "甲" }, { side: "player", hero: "丙" }],
    })
    expect(events.filter(event => event.type === "healed")).toEqual([
      { type: "healed", target: { side: "player", hero: "丙" }, value: 2 },
    ])
  })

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

  it("自由编队保留所选座次和首发，仅为入队角色加入专属牌", () => {
    const { state } = createTrial(10, {
      ...options, preset: "guard", lesson: false, lineup: ["king", "novelle", "senos"], active: "乙",
    })
    expect(Object.values(state.player.units).map(unit => unit.spec.bondId)).toEqual(["king", "novelle", "senos"])
    expect(state.player.active).toBe("乙")
    const all = [...state.player.hand, ...state.player.deck]
    const publicDeck = PRESETS.find(preset => preset.id === "guard")!.deck.filter(id => !TRIAL_CARDS[id].owner)
    expect(all.filter(id => !TRIAL_CARDS[id].owner).sort()).toEqual(publicDeck.sort())
    expect(all.filter(id => TRIAL_CARDS[id].owner).sort()).toEqual(["S01", "S01", "S02", "S02", "S08", "S08"])
  })

  it("在同一牌序下预览并打断蓄炎吐息，架势不会为每一段伤害重复扣除", () => {
    let state = lessonRound2()
    expect(state.player.units.丙.hp).toBe(7)
    expect(state.trial!.stance).toBe(4)
    state = act(state, { type: "switch", to: "乙" })
    expect(previewTrialAttack(state, "S02")).toContain("打断蓄炎吐息")
    state = act(state, { type: "play", card: "S02" })
    expect(state.trial).toMatchObject({ interrupted: true, mark: null, relayed: true })
    expect(state.player.units.乙.bond).toBe(2)
    state = act(state, { type: "play", card: "C06" })
    expect(state.enemies[0].hp).toBe(25)
    expect(act(state, { type: "end" }).player.units.乙.hp).toBe(10)
  })

  it("可走抢伤路线胜利，并在转阶段前结算已公开的鳞甲护身", () => {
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
    expect(bossMove(state).name).toBe("鳞甲护身")
    state = act(state, { type: "end" })
    expect(state.enemies[0].block).toBe(5)
    expect(bossMove(state).name).toBe("双爪连击")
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

  it("到达第十回合仍未击败烬鳞时判负", () => {
    const state = createTrial(10, options).state
    state.round = 10
    const next = act(state, { type: "end" })
    expect(next.phase).toEqual({ kind: "finished", winner: "enemy" })
    expect(next.round).toBe(10)
  })
})
