import type { BattleState, CardId, GameEvent, Side } from "./types"

export type Shuffle = (cards: readonly CardId[], seed: number, from: "setup" | "discard") =>
  { cards: CardId[]; seed: number }

export const seededShuffle: Shuffle = (input, seed) => {
  const cards = [...input]
  let rng = seed >>> 0
  for (let end = cards.length - 1; end > 0; end--) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    const index = Math.floor((rng / 4294967296) * (end + 1))
    ;[cards[end], cards[index]] = [cards[index], cards[end]]
  }
  return { cards, seed: rng }
}

export function loadDeck(state: BattleState, side: Side, cards: readonly CardId[],
  from: "setup" | "discard", shuffle: Shuffle, events: GameEvent[]) {
  const result = shuffle(cards, state.rng, from)
  state.teams[side].deck = result.cards
  state.rng = result.seed
  events.push({ type: "shuffled", side, from, count: result.cards.length })
}

export function draw(state: BattleState, side: Side, count: number, shuffle: Shuffle, events: GameEvent[]) {
  const team = state.teams[side]
  for (let i = 0; i < count; i++) {
    if (team.hand.length >= 6) {
      events.push({ type: "drawSkipped", side, why: "full" })
      continue
    }
    if (!team.deck.length && team.discard.length) {
      loadDeck(state, side, team.discard, "discard", shuffle, events)
      team.discard = []
    }
    const card = team.deck.shift()
    if (card === undefined) events.push({ type: "drawSkipped", side, why: "empty" })
    else {
      team.hand.push(card)
      events.push({ type: "drawn", side, card })
    }
  }
}
