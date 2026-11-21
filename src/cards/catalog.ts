import type { Card, CardId } from "../engine/types"

// 此顺序也是对手择牌与固定牌序验收的顺序。
export const CARDS = {
  A签: { id: "A签", owner: null, cost: 1, aim: "enemyActive", effect: { verb: "mark", marks: ["A"] } },
  B签: { id: "B签", owner: null, cost: 1, aim: "eitherActive", effect: { verb: "mark", marks: ["B"] } },
  C签: { id: "C签", owner: null, cost: 1, aim: "eitherActive", effect: { verb: "mark", marks: ["C"] } },
  急救: { id: "急救", owner: null, cost: 2, aim: "ownActive", effect: { verb: "heal", amount: 6 } },
  点刺: { id: "点刺", owner: null, cost: 1, aim: "enemyActive", effect: { verb: "damage", amount: 3 } },
  重击: { id: "重击", owner: null, cost: 2, aim: "enemyActive", effect: { verb: "damage", amount: 4 } },
  包扎: { id: "包扎", owner: null, cost: 1, aim: "ownActive", effect: { verb: "heal", amount: 6, minMissingHp: 6 } },
  换手: { id: "换手", owner: null, cost: 0, aim: "none", effect: { verb: "draw", amount: 1 } },
  蓄势: { id: "蓄势", owner: null, cost: 1, aim: "ownActive", effect: { verb: "charge", amount: 1 } },
  落印: { id: "落印", owner: "甲", cost: 0, aim: "enemyActive", effect: { verb: "mark", marks: ["A"] } },
  点火: { id: "点火", owner: "乙", cost: 1, aim: "enemyActive", effect: { verb: "mark", marks: ["A", "C"] } },
  兑现: { id: "兑现", owner: "丙", cost: 1, aim: "enemyActive", effect: { verb: "damage", amount: 2, ifMarked: 4 } },
} as const satisfies { [K in CardId]: Card & { id: K } }

export const DECK = Object.values(CARDS).map(card => card.id)
