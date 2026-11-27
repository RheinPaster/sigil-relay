import { describe, expect, it } from "vitest"
import { NORMAL_ATTACK } from "../src/cards/catalog"
import { HEROES, HERO_POOL } from "../src/cards/roster"
import { applyAction, bondStatus, createGame, handStatus } from "../src/engine/game"
import type { GameState } from "../src/engine/types"

function battle(index: number, seed = 1000) {
  const { state } = createGame(seed, { ...HEROES, 甲: HERO_POOL[index] })
  state.player.deck = []
  state.player.hand = []
  return state
}

function play(state: GameState, card: string, target?: number) {
  state.player.hand.push(card)
  return applyAction(state, { type: "play", card, target })
}

function bond(state: GameState, target?: number) {
  state.player.units[state.player.active].bond = 4
  return applyAction(state, { type: "bond", target })
}

describe("角色与羁绊", () => {
  it("八人牌池的数值准确，默认槽位为前三名且羁绊为 0", () => {
    expect(HERO_POOL.map(({ name, atk, maxHp, normalAttack }) => [name, atk, maxHp, normalAttack.name, normalAttack.cost])).toEqual([
      ["塞诺斯", 4, 10, "重击", 2], ["诺薇尔", 3, 10, "二连击", 2], ["安德雷", 4, 10, "赌一把", 1],
      ["卡希尔", 3, 10, "破绽斩", 1], ["瑟兰娅", 2, 10, "治愈", 1], ["卡兹", 3, 10, "破绽击", 1],
      ["约瑟夫", 1, 10, "固守", 1], ["king", 0, 10, "无法攻击", 1],
    ])
    expect(Object.values(createGame(1).state.player.units).map(u => [u.spec.name, u.bond])).toEqual([
      ["塞诺斯", 0], ["诺薇尔", 0], ["安德雷", 0],
    ])
  })

  it("只对出牌的出战角色累计羁绊，封顶 4，免费使用后清零", () => {
    let s = battle(0)
    s.player.ap = 5
    expect(applyAction(s, { type: "bond" }).state).toBe(s)
    for (const card of ["集气", "集气", "集气", "集气", "集气"]) s = play(s, card).state
    expect(Object.values(s.player.units).map(u => u.bond)).toEqual([4, 0, 0])
    s = applyAction(s, { type: "switch", to: "乙" }).state
    expect(bondStatus(s).reason).toBe("bondNotReady")
    s = play(s, "集气").state
    expect(Object.values(s.player.units).map(u => u.bond)).toEqual([4, 1, 0])
    s = applyAction(s, { type: "switch", to: "甲" }).state
    s.player.ap = 0
    const result = applyAction(s, { type: "bond" })
    expect([result.state.player.units.甲.bond, result.state.player.ap, result.state.round]).toEqual([0, 0, 1])
    expect(s.player.units.甲.bond).toBe(4)
    expect(result.events).toContainEqual({ type: "bondUsed", hero: "甲" })
  })

  it("换人后同一张普通攻击按出战者即时更新", () => {
    const s = battle(0, 1)
    s.player.hand = [NORMAL_ATTACK, NORMAL_ATTACK]
    expect(handStatus(s).map(e => [e.display.name, e.display.cost, e.damage])).toEqual([
      ["重击", 2, 8], ["重击", 2, 8],
    ])
    const swapped = applyAction(s, { type: "switch", to: "乙" }).state
    expect(handStatus(swapped).map(e => [e.display.name, e.display.cost, e.damage])).toEqual([
      ["二连击", 2, 2], ["二连击", 2, 2],
    ])
    expect(swapped.player.hand).toEqual(s.player.hand)
    const result = applyAction(swapped, { type: "play", card: NORMAL_ATTACK, target: 0 })
    expect(result.events.filter(e => e.type === "damaged").map(e => e.value)).toEqual([2, 2])
    expect(result.state.player.units.乙.bond).toBe(1)
  })

  it("塞诺斯的 12 点群攻打在当前目标身上，并计入破绽", () => {
    const s = battle(0)
    const maxHp = s.enemies[0].maxHp
    s.enemies[0].breach = 1
    expect(bond(s).state.enemies[0].hp).toBe(maxHp - 12 - 2)
  })

  it("诺薇尔的普攻是两次 2 伤，羁绊眩晕跳过一次且拒绝非法目标", () => {
    const s = battle(1)
    const hit = play(s, NORMAL_ATTACK, 0)
    expect(hit.events.filter(e => e.type === "damaged").map(e => e.value)).toEqual([2, 2])
    s.player.units.甲.bond = 4
    expect(bondStatus(s).targets).toEqual([0])
    expect(applyAction(s, { type: "bond" }).events).toEqual([{ type: "rejected", reason: "noTarget" }])
    expect(applyAction(s, { type: "bond", target: 99 }).state).toBe(s)
    const stun = applyAction(s, { type: "bond", target: 0 }).state
    const end = applyAction(stun, { type: "end" })
    expect(end.state.enemies[0]).toMatchObject({ stunned: false, cursor: 1 })
    expect(end.events).toContainEqual({ type: "enemyActed", name: "乱拳", text: "眩晕，跳过本次行动" })
    expect(end.events.some(e => e.type === "damaged" && e.target.side === "player")).toBe(false)
  })

  it("安德雷的赌一把按固定 seed 判定 50% 翻倍，羁绊直接打两倍攻击力", () => {
    const lucky = battle(2, 1)
    const maxHp = lucky.enemies[0].maxHp
    const first = play(lucky, NORMAL_ATTACK, 0)
    expect(first.state.enemies[0].hp).toBe(maxHp - 8)
    expect(play(battle(2, 1), NORMAL_ATTACK, 0)).toEqual(first)
    const plain = battle(2, 1000)
    expect(play(plain, NORMAL_ATTACK, 0).state.enemies[0].hp).toBe(maxHp - 4)
    const special = bond(plain, 0).state
    expect(special.enemies[0].hp).toBe(maxHp - 8)
    expect(special.rng).toBe(plain.rng)
  })

  it("卡希尔先造成伤害再叠破绽，羁绊按最高层数回血", () => {
    const s = battle(3)
    const maxHp = s.enemies[0].maxHp
    s.player.units.甲.hp = 1
    s.enemies[0].breach = 2
    const first = play(s, NORMAL_ATTACK, 0).state
    expect(first.enemies[0]).toMatchObject({ hp: maxHp - 7, breach: 3 })
    const result = bond(first)
    expect(result.state.enemies.map(e => e.breach)).toEqual([0])
    expect(result.state.player.units.甲.hp).toBe(10)
    expect(result.events).toContainEqual({ type: "healed", target: { side: "player", hero: "甲" }, value: 9 })
  })

  it("瑟兰娅普攻变成治愈，群体羁绊不会复活倒下单位", () => {
    const s = battle(4)
    s.player.units.甲.hp = 2
    s.player.units.乙.hp = 1
    s.player.units.丙.hp = 0
    s.player.hand = [NORMAL_ATTACK]
    expect(handStatus(s)[0].display).toMatchObject({ name: "治愈", aim: "self" })
    const healed = applyAction(s, { type: "play", card: NORMAL_ATTACK }).state
    expect(healed.player.units.甲.hp).toBe(6)
    expect(healed.player.discard).toEqual([NORMAL_ATTACK])
    expect(Object.values(bond(healed).state.player.units).map(u => u.hp)).toEqual([10, 7, 0])
  })

  it("卡兹只有普通攻击附加破绽，羁绊给目标施加 3 层", () => {
    const s = battle(5)
    const maxHp = s.enemies[0].maxHp
    s.enemies[0].breach = 2
    const hit = play(s, NORMAL_ATTACK, 0).state
    expect(hit.enemies[0]).toMatchObject({ hp: maxHp - 7, breach: 3 })
    expect(bond(hit).state.enemies.map(e => e.breach)).toEqual([3])
  })

  it("约瑟夫的固守用 1 点行动点换 2 点护盾，羁绊取用已有防御牌", () => {
    const s = battle(6)
    s.player.deck = ["防御", "抽卡"]
    s.player.discard = ["防御"]
    const guarded = play(s, NORMAL_ATTACK, 0).state
    expect(guarded.enemies[0].hp).toBe(guarded.enemies[0].maxHp)
    expect(guarded.player.ap).toBe(2)
    expect(guarded.player.units.甲.block).toBe(2)
    const stocked = bond(guarded).state
    expect(stocked.player.hand).toEqual(["防御"])
    expect(stocked.player.deck).toEqual(["抽卡"])
  })

  it("king 的普攻变体施加破绽，羁绊清除破绽并打等量伤害", () => {
    const s = battle(7)
    const maxHp = s.enemies[0].maxHp
    expect(s.enemies.map(e => e.breach)).toEqual([0])
    const hit = play(s, NORMAL_ATTACK).state
    expect(hit.player.ap).toBe(2)
    expect(hit.enemies.map(e => e.hp)).toEqual([maxHp])
    expect(hit.enemies.map(e => e.breach)).toEqual([1])
    const special = bond(hit, 0).state
    expect(special.enemies[0]).toMatchObject({ hp: maxHp - 1, breach: 0 })
  })
})
