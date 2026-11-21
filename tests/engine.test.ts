import { describe, expect, it } from "vitest"
import { DECK } from "../src/cards/catalog"
import { chooseAIAction, chooseTurnAction } from "../src/engine/ai"
import { draftOf } from "../src/engine/effects"
import { applyAction, createEngine, createGame } from "../src/engine/game"
import { makeMenus } from "../src/engine/menu"
import type { BattleState, CardId, GameState, MenuItem, Side } from "../src/engine/types"

function fixture(edit: (draft: BattleState) => void = () => {}) {
  const draft = draftOf(createGame(1).state)
  edit(draft)
  draft.menu = makeMenus(draft)
  return draft
}
function choice(s: GameState, key: MenuItem["key"], side: Side = "player") {
  const action = s.menu[side].find(item => item.key === key)?.choices[0]?.action
  if (!action) throw new Error("行动不可用 " + key)
  return action
}
function give(s: BattleState, cards: CardId[]) {
  s.teams.player.hand = cards
  s.teams.player.deck = DECK.filter(c => !cards.includes(c))
  s.teams.player.discard = []
}

describe("公共接口", () => {
  it("起手与先手抽牌分开，菜单由引擎给出，固定种子可重放", () => {
    const start = createGame(42)
    expect(start).toEqual(createGame(42))
    expect(start.state.teams.player.hand).toHaveLength(5)
    expect(start.state.teams.opponent.hand).toHaveLength(3)
    expect(start.state.teams.player.ap).toBe(4)
    expect(start.state.menu.opponent.every(item => !item.playable && item.reason === "wrongTurn")).toBe(true)
    expect(chooseAIAction(start.state)).toBeNull()
  })
  it("扣费和充能只改新快照，旧版本、伪造目标和错误行动方会被拒绝", () => {
    const s = fixture(d => give(d, ["A签"]))
    const old = structuredClone(s)
    const action = choice(s, "basic")
    const next = applyAction(s, action).state
    expect(s).toEqual(old)
    expect(next.teams.player.units.甲.charge).toBe(1)
    expect(next.teams.player.ap).toBe(3)
    expect(applyAction(next, action)).toEqual({ state: next, events: [{ type: "rejected", action, reason: "stale" }] })
    const bad = applyAction(s, { side: "player", revision: 0, type: "play", card: "A签", target: { side: "opponent", hero: "乙" } })
    expect(bad.state).toBe(s)
    expect(bad.events[0]).toMatchObject({ type: "rejected", reason: "invalidTarget" })
    expect(applyAction(s, { ...action, side: "opponent" }).events[0]).toMatchObject({ reason: "wrongTurn" })
  })
  it("角色锁、费用、满充与包扎条件都出现在菜单", () => {
    const s = fixture(d => { give(d, ["点火", "包扎", "落印", "点刺"]); d.teams.player.ap = 0 })
    expect(s.menu.player.find(o => o.key === "点火")?.reason).toBe("wrongHero")
    expect(s.menu.player.find(o => o.key === "ultimate")?.reason).toBe("notCharged")
    expect(s.menu.player.find(o => o.key === "点刺")?.reason).toBe("noAP")
    expect(s.menu.player.find(o => o.key === "落印")?.playable).toBe(true)
    const h = fixture(d => give(d, ["包扎"]))
    expect(h.menu.player.find(o => o.key === "包扎")?.reason).toBe("condition")
  })
})

describe("配对、目标与回合", () => {
  it("乙对带 B 的目标依次挂 A、C，只配对一次，原料供丙兑现", () => {
    const s = fixture(d => {
      give(d, ["点火", "兑现"])
      d.teams.player.active = "乙"
      d.teams.opponent.units.甲.mark = { kind: "B", expiresOnOwnTurn: 1 }
    })
    const fired = applyAction(s, choice(s, "点火"))
    expect(fired.events.filter(e => e.type === "paired")).toEqual([{ type: "paired", target: { side: "opponent", hero: "甲" }, pair: "AB" }])
    expect(fired.state.teams.opponent.units.甲).toMatchObject({ mark: { kind: "C" }, weak: [{ ownTurn: 1, left: 2 }] })
    const sw = fired.state.menu.player.find(o => o.key === "switch")!.choices.find(c => c.action.type === "switch" && c.action.to === "丙")!
    const next = applyAction(fired.state, sw.action).state
    const paid = applyAction(next, choice(next, "兑现"))
    expect(paid.events).toContainEqual(expect.objectContaining({ type: "damaged", actual: 4 }))
    expect(paid.state.teams.opponent.units.甲.mark?.kind).toBe("C")
  })
  it("AB 总扣减只花一次，同名刷新，替补标记按目标回合到期", () => {
    const s = fixture(d => {
      give(d, ["落印"])
      d.teams.opponent.units.甲.mark = { kind: "A", expiresOnOwnTurn: 1 }
      d.teams.opponent.units.甲.weak = [{ ownTurn: 1, left: 2 }]
      d.teams.opponent.units.乙.mark = { kind: "C", expiresOnOwnTurn: 1 }
    })
    const refreshed = applyAction(s, choice(s, "落印"))
    expect(refreshed.events).toContainEqual(expect.objectContaining({ type: "markChanged", why: "refresh" }))
    let n = applyAction(refreshed.state, choice(refreshed.state, "end")).state
    for (const amount of [0, 2]) {
      const hit = applyAction(n, choice(n, "basic", "opponent"))
      expect(hit.events).toContainEqual(expect.objectContaining({ type: "damaged", actual: amount }))
      n = hit.state
    }
    n = applyAction(n, choice(n, "end", "opponent")).state
    expect(n.teams.opponent.units.乙.mark).toBeNull()
    expect(n.teams.opponent.units.甲.weak).toEqual([])
    expect([n.round, n.teams.player.ap, n.teams.opponent.ap]).toEqual([2, 4, 0])
  })
  it("BC 回复携带者，自己挂标的有效期跨过当前回合，回复受上限约束", () => {
    const s = fixture(d => { give(d, ["B签", "C签"]); d.teams.player.units.甲.hp = 12 })
    const own = (n: GameState, key: CardId) => n.menu.player.find(i => i.key === key)!.choices.find(
      c => c.action.type === "play" && c.action.target?.side === "player")!.action
    const marked = applyAction(s, own(s, "B签")).state
    expect(marked.teams.player.units.甲.mark?.expiresOnOwnTurn).toBe(2)
    const healed = applyAction(marked, own(marked, "C签"))
    expect(healed.events).toContainEqual(expect.objectContaining({ type: "healed", via: "BC", actual: 1 }))
    expect(healed.state.teams.player.units.甲).toMatchObject({ hp: 13, mark: null })
  })
  it("组合击倒后不会把后续挂标给替补，最后一次出牌弃置后判胜", () => {
    const s = fixture(d => {
      give(d, ["点火"]); d.teams.player.active = "乙"
      d.teams.opponent.units.甲.hp = 2
      d.teams.opponent.units.甲.mark = { kind: "C", expiresOnOwnTurn: 1 }
    })
    const first = applyAction(s, choice(s, "点火"))
    expect(first.state.teams.opponent.active).toBe("乙")
    expect(first.state.teams.opponent.units.乙.mark).toBeNull()
    const terminal = fixture(d => {
      give(d, ["点刺"]); d.teams.opponent.units.甲.hp = 1
      d.teams.opponent.units.乙.hp = 0; d.teams.opponent.units.丙.hp = 0
    })
    const win = applyAction(terminal, choice(terminal, "点刺"))
    expect(win.events.slice(-2).map(e => e.type)).toEqual(["discarded", "gameOver"])
    expect(win.state.menu).toEqual({ player: [], opponent: [] })
    expect(win.state.phase).toEqual({ kind: "finished", winner: "player" })
  })
  it("必杀清充能，换位保留替补充能", () => {
    const s = fixture(d => { d.teams.player.units.甲.charge = 3; d.teams.player.units.乙.charge = 2 })
    const cast = applyAction(s, choice(s, "ultimate")).state
    expect([cast.teams.player.ap, cast.teams.player.units.甲.charge]).toEqual([1, 0])
    const next = applyAction(cast, choice(cast, "switch")).state
    expect(next.teams.player.active).toBe("乙")
    expect(next.teams.player.units.乙.charge).toBe(2)
  })
})

describe("牌堆与节奏", () => {
  it("满手跳过抽牌保留牌顶，换手不会在本次洗回抽到自己", () => {
    const s = fixture(d => {
      d.teams.opponent.hand = DECK.slice(0, 6)
      d.teams.opponent.deck = DECK.slice(6)
      give(d, ["换手"]); d.teams.player.deck = []; d.teams.player.discard = DECK.filter(c => c !== "换手")
    })
    const r = applyAction(s, choice(s, "换手"))
    expect(r.events.map(e => e.type)).toEqual(["acted", "shuffled", "drawn", "discarded"])
    expect(r.state.teams.player.hand).not.toContain("换手")
    const pass = applyAction(r.state, choice(r.state, "end"))
    expect(pass.events.filter(e => e.type === "drawSkipped")).toHaveLength(2)
    expect(pass.state.teams.opponent.deck).toEqual(s.teams.opponent.deck)
  })
  it.each([
    { kind: "常规", distribution: [3, 3, 6], damage: 311, turns: 75 },
    { kind: "速攻", distribution: [6, 6, 0], damage: 251, turns: 66 },
  ])("复现设计文档的十二组 $kind 固定牌序", spec => {
    const distribution = [0, 0, 0]
    let damage = 0, turns = 0
    for (let offset = 0; offset < DECK.length; offset++) {
      const engine = createEngine((cards, seed, from) => ({
        seed, cards: from === "setup" ? [...cards.slice(offset), ...cards.slice(0, offset)] : [...cards],
      }))
      let state = engine.createGame(1).state
      while (state.phase.kind === "turn") {
        if (state.round > 12 || state.revision > 240) throw new Error("对局未收束")
        const side = state.phase.side
        let action = side === "player" ? chooseTurnAction(state)! : chooseAIAction(state)!
        if (side === "player" && (spec.kind === "速攻" || action.type === "end")) {
          action = choice(state, state.teams.player.ap ? "basic" : "end")
        }
        const next = engine.applyAction(state, action)
        for (const e of next.events) {
          if (e.type === "turnStarted" && e.side === "opponent") turns++
          if (e.type === "damaged" && e.source.side === "opponent" && e.target.side === "player") damage += e.actual
        }
        for (const team of Object.values(next.state.teams)) {
          expect(new Set([...team.deck, ...team.hand, ...team.discard]).size).toBe(12)
          expect(team.deck.length + team.hand.length + team.discard.length).toBe(12)
        }
        state = next.state
      }
      expect(state.round).toBeGreaterThanOrEqual(6)
      expect(state.round).toBeLessThanOrEqual(8)
      distribution[state.round - 6]++
    }
    expect({ distribution, damage, turns }).toEqual({ distribution: spec.distribution, damage: spec.damage, turns: spec.turns })
  })
})
