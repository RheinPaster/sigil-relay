import { describe, expect, it } from "vitest"
import { CARDS, NORMAL_ATTACK } from "../src/cards/catalog"
import { applyAction, createGame, handStatus } from "../src/engine/game"

function base(seed = 1000) {
  const { state } = createGame(seed)
  state.player.hand = []
  state.player.deck = []
  return state
}

describe("开局", () => {
  it("起手 5 张、3 点行动点、场上一只怪，牌库 24 张只有四种牌", () => {
    const { state } = createGame(7)
    expect(state.player.hand).toHaveLength(5)
    expect(state.player.ap).toBe(3)
    expect(state.enemies).toHaveLength(1)
    expect(state.round).toBe(1)

    const cards = [...state.player.hand, ...state.player.deck]
    expect(cards).toHaveLength(24)
    expect(new Set(cards).size).toBe(4)
    expect(cards.filter(card => card === NORMAL_ATTACK)).toHaveLength(12)
    expect(cards.filter(card => card === "防御")).toHaveLength(6)
    expect(cards.filter(card => card === "集气")).toHaveLength(3)
    expect(cards.filter(card => card === "抽卡")).toHaveLength(3)
  })

  it("同一个种子得到同一副牌序", () => {
    expect(createGame(42)).toEqual(createGame(42))
  })
})

describe("出牌", () => {
  it("塞诺斯用 2 点行动点将普通攻击打成 8 点重击，弃牌保留原牌名", () => {
    const s = base()
    s.player.hand = [NORMAL_ATTACK, NORMAL_ATTACK]
    const { state, events } = applyAction(s, { type: "play", card: NORMAL_ATTACK, target: 0 })
    expect(state.player.ap).toBe(1)
    expect(state.enemies[0].hp).toBe(state.enemies[0].maxHp - 8)
    expect(events).toContainEqual({ type: "played", card: NORMAL_ATTACK, name: "重击" })
    expect(state.player.hand).toEqual([NORMAL_ATTACK])
    expect(state.player.discard).toEqual([NORMAL_ATTACK])
  })

  it("行动点不足时按变体费用禁用手牌并拒绝修改状态", () => {
    const s = base()
    s.player.hand = [NORMAL_ATTACK]
    s.player.ap = 1
    expect(handStatus(s)[0]).toMatchObject({ playable: false, reason: "noAP", display: { cost: 2 } })
    const result = applyAction(s, { type: "play", card: NORMAL_ATTACK, target: 0 })
    expect(result.state).toBe(s)
    expect(result.events).toEqual([{ type: "rejected", reason: "noAP" }])
  })

  it("防御对任意角色都可打出，并转化为护盾", () => {
    let s = base()
    for (const active of ["甲", "乙", "丙"] as const) {
      s.player.active = active
      s.player.hand = ["防御", "防御"]
      s.player.ap = 3
      expect(handStatus(s)[0].playable).toBe(true)
      s = applyAction(s, { type: "play", card: "防御" }).state
      expect(s.player.units[active].block).toBe(4)
    }
    expect(applyAction(s, { type: "play", card: NORMAL_ATTACK, target: 0 }).events)
      .toEqual([{ type: "rejected", reason: "notInHand" }])
  })

  it("集气也受 5 点行动点上限约束", () => {
    const s = base()
    s.player.ap = 4
    s.player.hand = ["集气", "集气"]
    const gained = applyAction(s, { type: "play", card: "集气" })
    expect(gained.events).toContainEqual({ type: "apChanged", before: 4, after: 5 })
    const capped = applyAction(gained.state, { type: "play", card: "集气" })
    expect(capped.state.player.ap).toBe(5)
    expect(capped.events.some(event => event.type === "apChanged")).toBe(false)
  })

  it("行动点为 0 时可以免费切换出战位", () => {
    const s = base()
    s.player.ap = 0
    const { state, events } = applyAction(s, { type: "switch", to: "丙" })
    expect(state.player.active).toBe("丙")
    expect(state.player.ap).toBe(0)
    expect(events).toEqual([{ type: "switched", to: "丙" }])
  })
})

describe("破绽与护盾", () => {
  it("破绽每层让受到的伤害 +2，最多 3 层", () => {
    const s = base()
    s.enemies[0].hp = 50
    s.enemies[0].breach = 3
    s.player.hand = [NORMAL_ATTACK]
    const { state } = applyAction(s, { type: "play", card: NORMAL_ATTACK, target: 0 })
    expect(state.enemies[0].hp).toBe(50 - 8 - 6)
    expect(state.enemies[0].breach).toBe(3)
  })

  it("护盾吸收敌方伤害，敌方行动后余量清零", () => {
    const s = base()
    s.player.hand = ["防御", "防御"]
    s.enemies[0].atk = 7
    let next = applyAction(s, { type: "play", card: "防御" }).state
    next = applyAction(next, { type: "play", card: "防御" }).state
    expect(next.player.units.甲.block).toBe(8)
    const end = applyAction(next, { type: "end" })
    expect(end.state.player.units.甲).toMatchObject({ hp: 10, block: 0, breach: 0 })
  })
})

describe("回合流转", () => {
  it("可提前结束回合，怪行动后补点抽牌", () => {
    const s = base()
    s.player.deck = ["普通攻击", "集气", "防御"]
    const { state, events } = applyAction(s, { type: "end" })
    expect([state.round, state.player.ap, state.player.hand.length]).toEqual([2, 5, 2])
    expect(events.filter(e => e.type === "enemyActed").map(e => e.name)).toEqual(["乱拳"])
  })

  it("行动点跨回合累积且不超过 5", () => {
    const s = base()
    s.player.hand = [NORMAL_ATTACK]
    const spent = applyAction(s, { type: "play", card: NORMAL_ATTACK, target: 0 }).state
    expect(spent.player.ap).toBe(1)
    const next = applyAction(spent, { type: "end" })
    expect(next.events).toContainEqual({ type: "apChanged", before: 1, after: 4 })
    const capped = applyAction(next.state, { type: "end" })
    expect(capped.events).toContainEqual({ type: "apChanged", before: 4, after: 5 })
    expect(applyAction(capped.state, { type: "end" }).state.player.ap).toBe(5)
  })

  it("牌库和弃牌堆都空时，每次抽牌均跳过", () => {
    const { state, events } = applyAction(base(), { type: "end" })
    expect(state.player.hand).toEqual([])
    expect(events.filter(e => e.type === "drawSkipped")).toEqual([
      { type: "drawSkipped", why: "empty" }, { type: "drawSkipped", why: "empty" },
    ])
  })

  it("牌库空且弃牌堆有牌时，回合抽牌会先洗回所有弃牌", () => {
    const s = base()
    s.player.discard = ["普通攻击", "防御", "防御"]
    const { state, events } = applyAction(s, { type: "end" })
    expect(state.player.hand).toHaveLength(2)
    expect(state.player.deck).toHaveLength(1)
    expect([...state.player.hand, ...state.player.deck].sort()).toEqual([...s.player.discard].sort())
    expect(state.player.discard).toEqual([])
    expect(events).toContainEqual({ type: "deckRecycled", count: 3 })
  })

  it("手牌达到上限后跳过剩余抽牌，不提前洗弃牌或推进随机数", () => {
    const s = base()
    s.player.hand = ["普通攻击", "普通攻击", "普通攻击", "防御", "防御", "集气", "抽卡"]
    s.player.deck = ["集气"]
    s.player.discard = ["抽卡", "防御"]
    const first = applyAction(s, { type: "end" })
    expect(first.state.player.hand).toHaveLength(8)
    expect(first.state.player.deck).toEqual([])
    const second = applyAction(first.state, { type: "end" })
    expect(second.state.deckRng).toBe(s.deckRng)
    expect(second.state.player.discard).toEqual(["抽卡", "防御"])
    expect(second.events.filter(event => event.type === "drawSkipped")).toEqual([
      { type: "drawSkipped", why: "full" }, { type: "drawSkipped", why: "full" },
    ])
  })

  it("抽卡牌在效果结束后才进入弃牌堆，并使出战角色羁绊加 1", () => {
    const s = base()
    s.player.hand = ["抽卡"]
    s.player.discard = ["集气"]
    const { state, events } = applyAction(s, { type: "play", card: "抽卡" })
    expect(state.player.hand).toEqual(["集气"])
    expect(state.player.discard).toEqual(["抽卡"])
    expect(state.player.units.甲.bond).toBe(1)
    expect(events.slice(-3)).toEqual([
      { type: "deckRecycled", count: 1 }, { type: "drawn", card: "集气" }, { type: "drawSkipped", why: "empty" },
    ])
  })

  it("连续洗回从上一次牌库随机状态接续，同 seed 重放得到相同序列", () => {
    function replay() {
      let { state } = createGame(42)
      const observations = [state.deckRng]
      const hands: string[][] = []
      for (let i = 0; i < 2; i++) {
        state.player.hand = []
        state.player.deck = []
        state.player.discard = ["普通攻击", "防御", "集气", "抽卡", "普通攻击"]
        state = applyAction(state, { type: "end" }).state
        observations.push(state.deckRng)
        hands.push([...state.player.hand])
      }
      return { observations, hands }
    }
    expect(replay()).toEqual(replay())
  })

  it("敌方攻击等于攻击力，打到出战角色并记录事件", () => {
    const s = base()
    s.enemies[0].atk = 5
    const { state, events } = applyAction(s, { type: "end" })
    expect(state.player.units.甲.hp).toBe(5)
    expect(events).toContainEqual({ type: "damaged", target: { side: "player", hero: "甲" }, value: 5 })
  })
})

describe("胜负", () => {
  it("打倒怪判胜", () => {
    let s = base()
    s.enemies.forEach(enemy => { enemy.hp = 1 })
    for (let target = 0; target < s.enemies.length; target++) {
      s.player.hand = [NORMAL_ATTACK]
      s.player.ap = 3
      s = applyAction(s, { type: "play", card: NORMAL_ATTACK, target }).state
    }
    expect(s.phase).toEqual({ kind: "finished", winner: "player" })
  })

  it("我方全灭判负，并停止加点抽牌", () => {
    const s = base()
    s.player.units.甲.hp = 1
    s.player.units.乙.hp = 0
    s.player.units.丙.hp = 0
    s.enemies[0].atk = 99
    const { state, events } = applyAction(s, { type: "end" })
    expect(state.phase).toEqual({ kind: "finished", winner: "enemy" })
    expect([state.round, state.player.ap]).toEqual([1, s.player.ap])
    expect(events.some(event => event.type === "apChanged" || event.type === "drawn" || event.type === "turnStarted")).toBe(false)
  })
})

describe("牌库构成", () => {
  it("牌池只有四种牌", () => {
    expect(Object.keys(CARDS)).toEqual(["普通攻击", "防御", "集气", "抽卡"])
  })
})
