import type { CardFace } from "../engine/types"

export const NORMAL_ATTACK = "普通攻击"
export const GUARD = "防御"
export const FOCUS = "集气"
export const INSIGHT = "抽卡"

// 手牌只有四种。其余效果全部由「角色变体」改写「普通攻击」来实现。
export const CARDS = {
  [NORMAL_ATTACK]: { name: NORMAL_ATTACK, cost: 1, aim: "enemy", effect: { verb: "attack" } },
  [GUARD]: { name: GUARD, cost: 1, aim: "self", effect: { verb: "block", amount: 4 } },
  [FOCUS]: { name: FOCUS, cost: 0, aim: "none", effect: { verb: "ap", amount: 1 } },
  [INSIGHT]: { name: INSIGHT, cost: 1, aim: "none", effect: { verb: "draw", amount: 2 } },
} as const satisfies Record<string, CardFace>

// 24 张：攻击 12 / 防御 6 / 集气 3 / 抽卡 3
export const DECK: readonly string[] = [
  ...Array<string>(12).fill(NORMAL_ATTACK),
  ...Array<string>(6).fill(GUARD),
  ...Array<string>(3).fill(FOCUS),
  ...Array<string>(3).fill(INSIGHT),
]
