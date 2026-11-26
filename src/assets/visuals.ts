import jade from "./jade.png"
import amber from "./amber.png"
import amethyst from "./amethyst.png"
import senos from "./hero-senos.jpg"
import novelle from "./hero-novelle.jpg"
import andrei from "./hero-andrei.jpg"
import seranya from "./hero-seranya.jpg"
import attack from "./hand-attack.jpg"
import guard from "./hand-guard.jpg"
import focus from "./hand-focus.jpg"
import draw from "./hand-draw.jpg"
import { FOCUS, GUARD, INSIGHT, NORMAL_ATTACK } from "../cards/catalog"
import type { Hero, HeroSpec } from "../engine/types"

// D 可以直接替换同名透明图片，映射不包含战斗数值。
export const pieces: Record<Hero, { art: string; role: string }> = {
  甲: { art: jade, role: "铺场" },
  乙: { art: amber, role: "点火" },
  丙: { art: amethyst, role: "兑现" },
}

export const portraits: Partial<Record<HeroSpec["bondId"], string>> = {
  senos, novelle, andrei, seranya,
}

export const handArt: Readonly<Partial<Record<string, string>>> = {
  [NORMAL_ATTACK]: attack,
  [GUARD]: guard,
  [FOCUS]: focus,
  [INSIGHT]: draw,
}
