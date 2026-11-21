import type { Card } from "../engine/types"

// 牌库固定 18 张：通用 9 + 每角色 3 张专属。每张只有一份，牌库不洗回。
export const CARDS: Record<string, Card> = {
  // ── 通用牌：谁出战都能打 ──
  快刺: { id: "快刺", name: "快刺", cost: 0, owner: null, aim: "enemy", effect: { verb: "damage", amount: 2 } },
  直拳: { id: "直拳", name: "直拳", cost: 1, owner: null, aim: "enemy", effect: { verb: "damage", amount: 3 } },
  猛击: { id: "猛击", name: "猛击", cost: 2, owner: null, aim: "enemy", effect: { verb: "damage", amount: 5 } },
  重拳: { id: "重拳", name: "重拳", cost: 3, owner: null, aim: "enemy", effect: { verb: "damage", amount: 8 } },
  包扎: { id: "包扎", name: "包扎", cost: 1, owner: null, aim: "self", effect: { verb: "heal", amount: 4 } },
  急救: { id: "急救", name: "急救", cost: 2, owner: null, aim: "self", effect: { verb: "heal", amount: 7 } },
  摸鱼: { id: "摸鱼", name: "摸鱼", cost: 0, owner: null, aim: "none", effect: { verb: "draw", amount: 1 } },
  拖延: { id: "拖延", name: "拖延", cost: 1, owner: null, aim: "none", effect: { verb: "draw", amount: 2 } },
  蓄力: { id: "蓄力", name: "蓄力", cost: 0, owner: null, aim: "none", effect: { verb: "ap", amount: 1 } },

  // ── 甲 · 铺场：只有她能便宜地铺 A ──
  落印: { id: "落印", name: "落印", cost: 0, owner: "甲", aim: "enemy", effect: { verb: "mark", marks: ["A"] } },
  撒粉: { id: "撒粉", name: "撒粉", cost: 1, owner: "甲", aim: "enemy", effect: { verb: "damage", amount: 2, marks: ["A"] } },
  镇压: { id: "镇压", name: "镇压", cost: 2, owner: "甲", aim: "enemy", effect: { verb: "damage", amount: 4, marks: ["A"] } },

  // ── 乙 · 点火：只有她能挂 B / C，把组合凑出来 ──
  引线: { id: "引线", name: "引线", cost: 0, owner: "乙", aim: "enemy", effect: { verb: "mark", marks: ["B"] } },
  点火: { id: "点火", name: "点火", cost: 1, owner: "乙", aim: "enemy", effect: { verb: "damage", amount: 2, marks: ["C"] } },
  连环: { id: "连环", name: "连环", cost: 2, owner: "乙", aim: "enemy", effect: { verb: "damage", amount: 4, marks: ["C"] } },

  // ── 丙 · 兑现：只有她的伤害吃状态加成 ──
  兑现: { id: "兑现", name: "兑现", cost: 1, owner: "丙", aim: "enemy", effect: { verb: "damage", amount: 2, ifMarked: 4 } },
  收割: { id: "收割", name: "收割", cost: 2, owner: "丙", aim: "enemy", effect: { verb: "damage", amount: 3, ifMarked: 7 } },
  斩: { id: "斩", name: "斩", cost: 3, owner: "丙", aim: "enemy", effect: { verb: "damage", amount: 4, ifMarked: 10 } },
}

export const DECK: readonly string[] = Object.keys(CARDS)
