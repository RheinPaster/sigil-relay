import type { Hero, HeroSpec } from "../engine/types"

export const HERO_ORDER: readonly Hero[] = ["甲", "乙", "丙"]

export const HEROES = {
  甲: { maxHp: 13, moves: {
    basic: { damage: 2, marks: [] }, skill: { damage: 3, marks: ["A"] },
    ultimate: { damage: 3, marks: ["A", "B"] },
  } },
  乙: { maxHp: 9, moves: {
    basic: { damage: 2, marks: [] }, skill: { damage: 2, marks: ["B"] },
    ultimate: { damage: 3, marks: ["A", "C"] },
  } },
  丙: { maxHp: 9, moves: {
    basic: { damage: 2, marks: [] }, skill: { damage: 3, marks: ["C"] },
    ultimate: { damage: 6, marks: [] },
  } },
} as const satisfies Record<Hero, HeroSpec>
