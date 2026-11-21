import type { Card, GameEvent, Reason, Side, Snap, UnitRef } from "../engine/types"

export const names = { basic: "普通攻击", skill: "技能", ultimate: "必杀", switch: "换位", end: "结束回合" } as const
export const sideName = (side: Side) => side === "player" ? "我方" : "对手"
const unitName = (u: UnitRef) => sideName(u.side) + u.hero
export const pairNames = { AB: "削弱", AC: "直伤", BC: "恢复" } as const

export function reasonText(why: Reason | null, card?: Snap<Card>) {
  switch (why) {
    case "finished": return "对战已结束"
    case "stale": return "局面已更新"
    case "wrongTurn": return "对手行动中"
    case "noAP": return "费用不足"
    case "notCharged": return "需要满充能"
    case "wrongHero": return card?.owner ? "需要" + card.owner + "出战" : "角色未出战"
    case "notInHand": return "手中无此牌"
    case "invalidTarget": return "没有可选目标"
    case "condition": return card?.effect.verb === "heal" ? "需缺血 ≥" + card.effect.minMissingHp : "条件未满足"
    default: return ""
  }
}

export function cardText(card: Snap<Card>): string {
  const effect = card.effect
  switch (effect.verb) {
    case "mark": return (card.aim === "eitherActive" ? "任一出战单位" : "敌方出战单位") + "挂 " + effect.marks.join(" → ")
    case "damage": return "造成 " + effect.amount + " 点伤害" + ("ifMarked" in effect ? "，有标记时为 " + effect.ifMarked + " 点" : "")
    case "heal": return (effect.minMissingHp ? "缺血 ≥" + effect.minMissingHp + " 时" : "己方出战单位") + "回复 " + effect.amount + " 点"
    case "draw": return "从牌库抽 " + effect.amount + " 张牌"
    case "charge": return "己方出战单位充能 +" + effect.amount
  }
}

export type LogLine = { round: number; text: string; tone: "plain" | "combo" | "turn" }

export function eventText(event: GameEvent): string | null {
  switch (event.type) {
    case "turnStarted": return sideName(event.side) + "回合开始"
    case "acted": {
      const action = event.action
      if (action.type === "end" || action.type === "switch") return null
      return sideName(action.side) + "使用「" + (action.type === "play" ? action.card : names[action.type]) + "」"
    }
    case "activeChanged": return event.to && event.why !== "setup" ? sideName(event.side) + event.to + (event.why === "ko" ? "自动补位" : "换入出战") : null
    case "damaged": return unitName(event.target) + "受到 " + event.actual + " 点伤害"
    case "healed": return unitName(event.target) + "回复 " + event.actual + " 点生命"
    case "markChanged": return event.after ? unitName(event.unit) + (event.why === "refresh" ? "刷新 " : "获得 ") + event.after.kind : null
    case "weakChanged": return event.left === 2 ? unitName(event.unit) + "下回合输出 −2" : null
    case "paired": return unitName(event.target) + "触发 " + event.pair.split("").join(" + ") + " · " + pairNames[event.pair]
    case "defeated": return unitName(event.unit) + "倒下"
    case "shuffled": return event.from === "discard" ? sideName(event.side) + "将弃牌洗回牌库" : null
    case "rejected": return reasonText(event.reason)
    case "gameOver": return sideName(event.winner) + "获胜"
    default: return null
  }
}

export function logBatch(events: readonly GameEvent[], round: number): LogLine[] {
  const lines: LogLine[] = []
  for (const event of events) {
    if (event.type === "turnStarted") round = event.round
    const text = eventText(event)
    if (text) lines.push({ round, text, tone: event.type === "paired" ? "combo" : event.type === "turnStarted" ? "turn" : "plain" })
  }
  return lines
}
