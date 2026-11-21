import type { Card, GameEvent, GameState, Reason, TargetRef } from "../engine/types"

export const pairNames = { AB: "削弱", AC: "直伤", BC: "恢复" } as const

export function reasonText(why: Reason | null): string {
  switch (why) {
    case "finished": return "对战已结束"
    case "noAP": return "费用不足"
    case "wrongHero": return "需要该角色出战"
    case "notInHand": return "手中无此牌"
    case "invalidTarget": return "目标无效"
    case "noTarget": return "需要选择目标"
    default: return ""
  }
}

export function cardText(card: Card): string {
  const effect = card.effect
  switch (effect.verb) {
    case "damage": {
      const base = "造成 " + effect.amount + " 点伤害"
      const cond = effect.ifMarked !== undefined ? "，目标带状态时改为 " + effect.ifMarked + " 点" : ""
      const marks = effect.marks?.length ? "，并挂 " + effect.marks.join(" → ") : ""
      return base + cond + marks
    }
    case "mark": return "给目标挂 " + effect.marks.join(" → ")
    case "heal": return "回复 " + effect.amount + " 点生命"
    case "draw": return "抽 " + effect.amount + " 张牌"
    case "ap": return "本回合 +" + effect.amount + " 费"
  }
}

function nameOf(state: GameState, ref: TargetRef): string {
  if (ref.side === "player") return "我方 " + ref.hero
  const enemy = state.enemies.find(e => e.id === ref.id)
  return enemy ? enemy.name : "敌人"
}

export function eventText(event: GameEvent, state: GameState): string | null {
  switch (event.type) {
    case "turnStarted": return "第 " + event.round + " 回合开始"
    case "played": return "打出「" + event.name + "」"
    case "damaged": return nameOf(state, event.target) + " 受到 " + event.value + " 点伤害"
    case "healed": return nameOf(state, event.target) + " 回复 " + event.value + " 点生命"
    case "markChanged": return event.mark ? nameOf(state, event.target) + " 获得状态 " + event.mark : null
    case "paired": return nameOf(state, event.target) + " 触发 " + event.pair.split("").join(" + ") + " · " + pairNames[event.pair]
    case "weakened": return event.value > 0 ? nameOf(state, event.target) + " 输出 −" + event.value : null
    case "defeated": return nameOf(state, event.target) + " 倒下"
    case "activeChanged": return "换上 " + event.to
    case "switched": return event.to + " 出战"
    case "enemyActed": return event.name + "：" + event.text
    case "drawSkipped": return event.why === "full" ? "手牌已满，跳过抽牌" : "牌库已空"
    case "rejected": return reasonText(event.reason)
    case "gameOver": return event.winner === "player" ? "我方胜利" : "我方全灭"
    default: return null
  }
}

export type LogLine = { round: number; text: string; tone: "plain" | "combo" | "turn" }

export function logBatch(events: readonly GameEvent[], state: GameState, round: number): LogLine[] {
  const lines: LogLine[] = []
  let current = round
  for (const event of events) {
    if (event.type === "turnStarted") current = event.round
    const text = eventText(event, state)
    if (text) lines.push({ round: current, text, tone: event.type === "paired" ? "combo" : event.type === "turnStarted" ? "turn" : "plain" })
  }
  return lines
}
