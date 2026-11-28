import type { CardFace, GameEvent, GameState, Reason, TargetRef } from "../engine/types"

export function reasonText(why: Reason | null): string {
  switch (why) {
    case "finished": return "对战已结束"
    case "noAP": return "行动点不足"
    case "notInHand": return "手中无此牌"
    case "invalidTarget": return "目标无效"
    case "noTarget": return "需要选择目标"
    case "bondNotReady": return "需要 4 点羁绊"
    case "wrongOwner": return "需由该专属角色出战"
    case "oncePerRound": return "本回合已用过"
    case "pendingChoice": return "请先完成当前选择"
    case "noCards": return "当前手牌或牌堆无法发动"
    default: return ""
  }
}

export function cardText(card: CardFace, damage?: number): string {
  const effect = card.effect
  switch (effect.verb) {
    case "attack": {
      const hits = effect.hits ?? 1
      const base = damage ?? "攻击力"
      const attack = hits > 1 ? `攻击 ${hits} 次，每次 ${base} 点伤害` : `造成 ${base} 点伤害`
      const critical = effect.doubleChance === undefined ? "" : `，${effect.doubleChance * 100}% 概率伤害翻倍`
      const breach = effect.breach ? `，再施加 ${effect.breach} 层破绽` : ""
      const block = effect.block ? `，获得 ${effect.block} 点本回合护盾` : ""
      return attack + critical + breach + block
    }
    case "breach": return (card.aim === "allEnemies" ? "全体敌人各获得 " : "给目标施加 ") + effect.amount + " 层破绽"
    case "detonate": return "移除目标全部破绽，每层造成 " + effect.perStack + " 点伤害"
    case "block": return "获得 " + effect.amount + " 点本回合护盾"
    case "heal": return "回复 " + effect.amount + " 点生命"
    case "draw": return "抽 " + effect.amount + " 张牌"
    case "ap": return "行动点 +" + effect.amount
  }
}

function nameOf(state: GameState, ref: TargetRef): string {
  if (ref.side === "player") return "我方 " + state.player.units[ref.hero].spec.name
  return state.enemies.find(enemy => enemy.id === ref.id)?.name ?? "敌人"
}

export function eventText(event: GameEvent, state: GameState): string | null {
  switch (event.type) {
    case "turnStarted": return "第 " + event.round + " 回合开始"
    case "played": return "打出「" + event.name + "」"
    case "bondUsed": return state.player.units[event.hero].spec.name + " 释放羁绊技"
    case "stunned": return nameOf(state, event.target) + " 陷入眩晕"
    case "breachChanged": return nameOf(state, event.target) + (event.value ? " 的破绽变为 " + event.value + " 层" : " 的破绽已清除")
    case "blockChanged": return event.value > 0 ? state.player.units[event.hero].spec.name + " 的护盾剩余 " + event.value + " 点" : null
    case "blocked": return nameOf(state, event.target) + " 抵挡了 " + event.value + " 点伤害"
    case "damaged": return event.value > 0 ? nameOf(state, event.target) + " 受到 " + event.value + " 点伤害" : null
    case "healed": return nameOf(state, event.target) + " 回复 " + event.value + " 点生命"
    case "defeated": return nameOf(state, event.target) + " 倒下"
    case "activeChanged": return "换上 " + state.player.units[event.to].spec.name
    case "switched": return state.player.units[event.to].spec.name + " 出战"
    case "enemyActed": return event.name + "：" + event.text
    case "combatNote": return event.text
    case "deckRecycled": return "将 " + event.count + " 张弃牌洗回牌库"
    case "drawSkipped": return event.why === "full" ? "手牌已满，跳过抽牌" : "牌库和弃牌堆均为空"
    case "rejected": return reasonText(event.reason)
    case "gameOver": return event.winner === "player" ? "我方胜利" : state.trial && state.round === 10 ? "讨伐失败" : "我方全灭"
    default: return null
  }
}

export type LogLine = { round: number; text: string; tone: "plain" | "breach" | "turn" }

export function logBatch(events: readonly GameEvent[], state: GameState, round: number): LogLine[] {
  const lines: LogLine[] = []
  let current = round
  for (const event of events) {
    if (event.type === "turnStarted") current = event.round
    const text = eventText(event, state)
    if (text) lines.push({ round: current, text, tone: event.type === "breachChanged" ? "breach" : event.type === "turnStarted" ? "turn" : "plain" })
  }
  return lines
}
