export type Side = "player" | "enemy"
export type Hero = "甲" | "乙" | "丙"

export type Attack = {
  verb: "attack"
  multiplier?: number
  offset?: number
  hits?: number
  doubleChance?: number
  breach?: number
  block?: number
}
export type Effect =
  | Attack
  | { verb: "breach"; amount: number }
  | { verb: "detonate"; perStack: number }
  | { verb: "block"; amount: number }
  | { verb: "heal"; amount: number }
  | { verb: "draw"; amount: number }
  | { verb: "ap"; amount: number }

export type Aim = "enemy" | "allEnemies" | "self" | "none"
export type CardFace = { name: string; cost: number; aim: Aim; effect: Effect }
export type Card = CardFace & { id: string }

export type Combatant = {
  hp: number
  maxHp: number
  atk: number
  breach: number
}

export type HeroSpec = {
  name: string
  maxHp: number
  atk: number
  normalAttack: CardFace
  bondId: "senos" | "novelle" | "andrei" | "cahir" | "seranya" | "kaz" | "joseph" | "king"
  bondText: string
  bondAim?: "enemy"
}

export type Unit = Combatant & {
  spec: HeroSpec
  bond: 0 | 1 | 2 | 3 | 4
  block: number
}

export type PlayerState = {
  active: Hero
  units: Record<Hero, Unit>
  ap: number
  hand: string[]
  deck: string[]
  discard: string[]
}

export type Intent =
  | { kind: "attack" }
  | { kind: "breach" }
  | { kind: "heal"; value: number }
  | { kind: "buff"; value: number }

export type Enemy = Combatant & {
  id: string
  name: string
  stunned: boolean
  intents: readonly Intent[]
  cursor: number
}

export type GameState = {
  round: number
  rng: number
  deckRng: number
  phase: { kind: "turn" } | { kind: "finished"; winner: Side }
  player: PlayerState
  enemies: Enemy[]
}

export type Action =
  | { type: "play"; card: string; target?: number }
  | { type: "bond"; target?: number }
  | { type: "switch"; to: Hero }
  | { type: "end" }

export type Reason = "finished" | "noAP" | "notInHand" | "invalidTarget" | "noTarget" | "bondNotReady"
export type TargetRef = { side: "player"; hero: Hero } | { side: "enemy"; id: string }

export type GameEvent =
  | { type: "turnStarted"; round: number }
  | { type: "played"; card: string; name: string }
  | { type: "bondChanged"; hero: Hero; value: Unit["bond"] }
  | { type: "bondUsed"; hero: Hero }
  | { type: "stunned"; target: TargetRef }
  | { type: "breachChanged"; target: TargetRef; value: number }
  | { type: "blockChanged"; hero: Hero; value: number }
  | { type: "blocked"; target: TargetRef; value: number }
  | { type: "rejected"; reason: Reason }
  | { type: "apChanged"; before: number; after: number }
  | { type: "drawn"; card: string }
  | { type: "deckRecycled"; count: number }
  | { type: "drawSkipped"; why: "full" | "empty" }
  | { type: "damaged"; target: TargetRef; value: number }
  | { type: "healed"; target: TargetRef; value: number }
  | { type: "defeated"; target: TargetRef }
  | { type: "activeChanged"; to: Hero }
  | { type: "switched"; to: Hero }
  | { type: "enemyActed"; name: string; text: string }
  | { type: "gameOver"; winner: Side }

export type Result = { state: GameState; events: readonly GameEvent[] }
