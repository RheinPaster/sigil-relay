import jade from "./jade.png"
import amber from "./amber.png"
import amethyst from "./amethyst.png"
import type { Hero } from "../engine/types"

// D 可以直接替换同名透明图片，映射不包含战斗数值。
export const pieces: Record<Hero, { art: string; role: string }> = {
  甲: { art: jade, role: "铺场" },
  乙: { art: amber, role: "点火" },
  丙: { art: amethyst, role: "兑现" },
}
