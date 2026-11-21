import type { Hero, HeroSpec } from "../engine/types"

export const HERO_ORDER: readonly Hero[] = ["甲", "乙", "丙"]

export const HEROES: Record<Hero, HeroSpec> = {
  甲: { name: "甲", role: "铺场", maxHp: 13 },
  乙: { name: "乙", role: "点火", maxHp: 11 },
  丙: { name: "丙", role: "兑现", maxHp: 11 },
}
