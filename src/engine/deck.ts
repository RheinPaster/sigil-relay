import type { GameEvent, GameState } from "./types"

export const HAND_LIMIT = 8

export function handLimit(state: GameState) {
  return state.trial ? 7 : HAND_LIMIT
}

export function drawMatching(state: GameState, matches: (id: string) => boolean, events: GameEvent[]) {
  const { hand, deck, discard } = state.player
  if (hand.length >= HAND_LIMIT) {
    events.push({ type: "drawSkipped", why: "full" })
    return
  }
  for (const pile of [deck, discard]) {
    const index = pile.findIndex(matches)
    if (index >= 0) {
      const [card] = pile.splice(index, 1)
      hand.push(card)
      events.push({ type: "drawn", card })
      return
    }
  }
}

// 开局与弃牌洗回共用牌库随机数状态，战斗判定有自己的序列。
export function shuffleDeck(state: GameState, input: readonly string[]) {
  const cards = [...input]
  for (let end = cards.length - 1; end > 0; end--) {
    state.deckRng = (Math.imul(state.deckRng, 1664525) + 1013904223) >>> 0
    const index = Math.floor((state.deckRng / 4294967296) * (end + 1))
    ;[cards[end], cards[index]] = [cards[index], cards[end]]
  }
  state.player.deck = cards
  if (state.trial) state.trial.knownTop = 0
}

export function draw(state: GameState, count: number, events: GameEvent[]) {
  const player = state.player
  for (let i = 0; i < count; i++) {
    if (player.hand.length >= handLimit(state)) {
      events.push({ type: "drawSkipped", why: "full" })
      continue
    }
    if (player.deck.length === 0 && player.discard.length > 0) {
      const recycledCount = player.discard.length
      shuffleDeck(state, player.discard)
      player.discard = []
      events.push({ type: "deckRecycled", count: recycledCount })
    }
    const card = player.deck.shift()
    if (card === undefined) {
      events.push({ type: "drawSkipped", why: "empty" })
      continue
    }
    if (state.trial) state.trial.knownTop = Math.max(0, state.trial.knownTop - 1)
    player.hand.push(card)
    events.push({ type: "drawn", card })
  }
}
