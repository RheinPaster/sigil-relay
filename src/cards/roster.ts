import type { Hero, HeroSpec } from "../engine/types"

export const HERO_ORDER: readonly Hero[] = ["甲", "乙", "丙"]

export const HERO_POOL = [
  { name: "塞诺斯", maxHp: 10, atk: 4, bondId: "senos", normalAttack: { name: "重击", cost: 2, aim: "enemy", effect: { verb: "attack", multiplier: 2 } },
    bondText: "对全体敌人各造成 12 点伤害。" },
  { name: "诺薇尔", maxHp: 10, atk: 3, bondId: "novelle", bondAim: "enemy",
    normalAttack: { name: "二连击", cost: 2, aim: "enemy", effect: { verb: "attack", hits: 2, offset: -1 } },
    bondText: "指定一名敌人眩晕，跳过下次行动。" },
  { name: "安德雷", maxHp: 10, atk: 4, bondId: "andrei", bondAim: "enemy",
    normalAttack: { name: "赌一把", cost: 1, aim: "enemy", effect: { verb: "attack", doubleChance: 0.5 } },
    bondText: "对指定敌人造成攻击力 ×2 的伤害。" },
  { name: "卡希尔", maxHp: 10, atk: 3, bondId: "cahir",
    normalAttack: { name: "破绽斩", cost: 1, aim: "enemy", effect: { verb: "attack", breach: 1 } },
    bondText: "清空敌方破绽，按最高层数 ×3 回复自身生命。" },
  { name: "瑟兰娅", maxHp: 10, atk: 2, bondId: "seranya",
    normalAttack: { name: "治愈", cost: 1, aim: "self", effect: { verb: "heal", amount: 4 } },
    bondText: "为存活的我方全体各回复 6 点生命。" },
  { name: "卡兹", maxHp: 10, atk: 3, bondId: "kaz",
    normalAttack: { name: "破绽击", cost: 1, aim: "enemy", effect: { verb: "attack", breach: 1 } },
    bondText: "给全体敌人各施加 3 层破绽。" },
  { name: "约瑟夫", maxHp: 10, atk: 1, bondId: "joseph",
    normalAttack: { name: "固守", cost: 1, aim: "enemy", effect: { verb: "attack", offset: -1, block: 2 } },
    bondText: "从牌库或弃牌堆取一张格挡类牌到手中。" },
  { name: "king", maxHp: 10, atk: 0, bondId: "king", bondAim: "enemy",
    normalAttack: { name: "无法攻击", cost: 1, aim: "allEnemies", effect: { verb: "breach", amount: 1 } },
    bondText: "清空指定敌人的全部破绽，造成等同层数的伤害。" },
] as const satisfies readonly HeroSpec[]

export const HEROES: Readonly<Record<Hero, HeroSpec>> = {
  甲: HERO_POOL[0], 乙: HERO_POOL[1], 丙: HERO_POOL[2],
}
