export type Side = "player" | "enemy"
export type Hero = "甲" | "乙" | "丙"
export type Mark = "A" | "B" | "C"
export type Pair = "AB" | "AC" | "BC"

export type Effect =
  // marks 在伤害结算之后依次挂上，用来做「伤害 + 铺标」的角色专属牌。
  | { verb: "damage"; amount: number; ifMarked?: number; marks?: readonly Mark[] }
  | { verb: "mark"; marks: readonly Mark[] }
  | { verb: "heal"; amount: number }
  | { verb: "draw"; amount: number }
  | { verb: "ap"; amount: number }

export type Aim = "enemy" | "self" | "none"

export type Card = {
  id: string
  name: string
  cost: number
  owner: Hero | null
  aim: Aim
  effect: Effect
}

// 单位与怪物共用的战斗字段。
export type Combatant = {
  hp: number
  maxHp: number
  mark: Mark | null
  markTurns: number
  weak: number
}

export type Unit = Combatant

export type HeroSpec = { name: string; role: string; maxHp: number }

export type PlayerState = {
  active: Hero
  units: Record<Hero, Unit>
  ap: number
  hand: string[]
  deck: string[]
  discard: string[]
}

export type Intent =
  | { kind: "attack"; value: number }
  | { kind: "mark"; mark: Mark }
  | { kind: "heal"; value: number }
  | { kind: "buff"; value: number }

export type Enemy = Combatant & {
  id: string
  name: string
  atk: number
  intents: readonly Intent[]
  cursor: number
}

export type GameState = {
  round: number
  phase: { kind: "turn" } | { kind: "finished"; winner: Side }
  player: PlayerState
  enemies: Enemy[]
}

export type Action =
  | { type: "play"; card: string; target?: number }
  | { type: "switch"; to: Hero }
  | { type: "end" }

export type Reason =
  | "finished" | "noAP" | "wrongHero" | "notInHand" | "invalidTarget" | "noTarget"

export type TargetRef =
  | { side: "player"; hero: Hero }
  | { side: "enemy"; id: string }

export type GameEvent =
  | { type: "turnStarted"; round: number }
  | { type: "played"; card: string; name: string }
  | { type: "rejected"; reason: Reason }
  | { type: "apChanged"; before: number; after: number }
  | { type: "drawn"; card: string }
  | { type: "drawSkipped"; why: "full" | "empty" }
  | { type: "damaged"; target: TargetRef; value: number }
  | { type: "healed"; target: TargetRef; value: number }
  | { type: "markChanged"; target: TargetRef; mark: Mark | null; why: "apply" | "expire" | "pair" }
  | { type: "paired"; target: TargetRef; pair: Pair }
  | { type: "weakened"; target: TargetRef; value: number }
  | { type: "defeated"; target: TargetRef }
  | { type: "activeChanged"; to: Hero }
  | { type: "switched"; to: Hero }
  | { type: "enemyActed"; name: string; text: string }
  | { type: "gameOver"; winner: Side }

export type Result = { state: GameState; events: readonly GameEvent[] }
