import type { GameEvent, GameState } from "./types"

export const HAND_LIMIT = 8

// 线性同余洗牌：同一个 seed 必定得到同一副牌序，方便复现与验收。
export function seededShuffle(input: readonly string[], seed: number): string[] {
  const cards = [...input]
  let rng = seed >>> 0
  for (let end = cards.length - 1; end > 0; end--) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    const index = Math.floor((rng / 4294967296) * (end + 1))
    ;[cards[end], cards[index]] = [cards[index], cards[end]]
  }
  return cards
}

// 牌库不洗回：抽空就是抽空，这决定了「每张牌一局只能打一次」。
export function draw(state: GameState, count: number, events: GameEvent[]) {
  const player = state.player
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= HAND_LIMIT) {
      events.push({ type: "drawSkipped", why: "full" })
      continue
    }
    const card = player.deck.shift()
    if (card === undefined) {
      events.push({ type: "drawSkipped", why: "empty" })
      continue
    }
    player.hand.push(card)
    events.push({ type: "drawn", card })
  }
}
