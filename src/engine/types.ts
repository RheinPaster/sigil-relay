export type Side = "player" | "opponent"
export type Hero = "甲" | "乙" | "丙"
export type Mark = "A" | "B" | "C"
export type Pair = "AB" | "AC" | "BC"
export type MoveId = "basic" | "skill" | "ultimate"
export type CardCost = 0 | 1 | 2
export type Charge = 0 | 1 | 2 | 3
export type Cost = CardCost | 3
export type AP = Cost | 4
export type Aim = "enemyActive" | "ownActive" | "eitherActive" | "none"
export type UnitRef = { side: Side; hero: Hero }
export type Snap<T> = T extends object ? { readonly [K in keyof T]: Snap<T[K]> } : T

export type CommonId = "A签" | "B签" | "C签" | "急救" | "点刺" | "重击" | "包扎" | "换手" | "蓄势"
export type CardId = CommonId | "落印" | "点火" | "兑现"
export type CommonEffect =
  | { verb: "mark"; marks: readonly [Mark] }
  | { verb: "damage"; amount: number }
  | { verb: "heal"; amount: number; minMissingHp?: number }
  | { verb: "draw"; amount: 1 }
  | { verb: "charge"; amount: 1 }

export type Card =
  | { id: CommonId; owner: null; cost: CardCost; aim: Aim; effect: CommonEffect }
  | { id: "落印"; owner: "甲"; cost: 0; aim: "enemyActive";
      effect: { verb: "mark"; marks: readonly ["A"] } }
  | { id: "点火"; owner: "乙"; cost: 1; aim: "enemyActive";
      effect: { verb: "mark"; marks: readonly ["A", "C"] } }
  | { id: "兑现"; owner: "丙"; cost: 1; aim: "enemyActive";
      effect: { verb: "damage"; amount: 2; ifMarked: 4 } }

export type Move = { damage: number; marks: readonly Mark[] }
export type HeroSpec = { maxHp: number; moves: Record<MoveId, Move> }
export type TimedMark = { kind: Mark; expiresOnOwnTurn: number }
export type WeakBudget = { ownTurn: number; left: 0 | 1 | 2 }
export type Unit = { hp: number; charge: Charge; mark: TimedMark | null; weak: WeakBudget[] }
export type Team = {
  active: Hero | null
  units: Record<Hero, Unit>
  turnsStarted: number
  basicCount: number
  ap: AP
  hand: CardId[]
  deck: CardId[]
  discard: CardId[]
}

export type Action = { side: Side; revision: number } & (
  | { type: "basic" } | { type: "skill" } | { type: "ultimate" }
  | { type: "switch"; to: Hero }
  | { type: "play"; card: CardId; target: UnitRef | null } | { type: "end" }
)
export type Reason = "finished" | "stale" | "wrongTurn" | "noAP" | "notCharged"
                   | "wrongHero" | "notInHand" | "invalidTarget" | "condition"
export type MenuItem = {
  key: MoveId | "switch" | "end" | CardId
  cost: Cost
  playable: boolean
  reason: Reason | null
  choices: { label: string; preview: string; action: Action }[]
}

// 只在引擎内修改草稿。对外发布的 GameState 递归只读。
export type BattleState = {
  revision: number
  round: number
  rng: number
  phase: { kind: "turn"; side: Side } | { kind: "finished"; winner: Side }
  heroes: Snap<Record<Hero, HeroSpec>>
  cards: Snap<Record<CardId, Card>>
  teams: Record<Side, Team>
  menu: Record<Side, MenuItem[]>
}
export type GameState = Snap<BattleState>

export type GameEvent =
  | { type: "started"; seed: number }
  | { type: "turnStarted"; side: Side; round: number; ownTurn: number }
  | { type: "turnEnded"; side: Side; round: number }
  | { type: "acted"; action: Action; cost: Cost }
  | { type: "rejected"; action: Action; reason: Reason }
  | { type: "apChanged"; side: Side; before: AP; after: AP }
  | { type: "shuffled"; side: Side; from: "setup" | "discard"; count: number }
  | { type: "drawn"; side: Side; card: CardId }
  | { type: "drawSkipped"; side: Side; why: "full" | "empty" }
  | { type: "discarded"; side: Side; card: CardId }
  | { type: "chargeChanged"; unit: UnitRef; before: Charge; after: Charge }
  | { type: "damaged"; source: UnitRef; target: UnitRef; via: MoveId | "card" | "AC";
      base: number; actual: number; hpAfter: number }
  | { type: "healed"; source: UnitRef; target: UnitRef; via: "card" | "BC";
      base: number; actual: number; hpAfter: number }
  | { type: "markChanged"; unit: UnitRef; before: TimedMark | null; after: TimedMark | null;
      why: "apply" | "refresh" | "pair" | "expiry" | "ko" }
  | { type: "paired"; target: UnitRef; pair: Pair }
  | { type: "weakChanged"; unit: UnitRef; ownTurn: number; left: WeakBudget["left"] | null }
  | { type: "defeated"; unit: UnitRef }
  | { type: "activeChanged"; side: Side; from: Hero | null; to: Hero | null;
      why: "setup" | "switch" | "ko" }
  | { type: "gameOver"; winner: Side }

export type Result = { state: GameState; events: readonly GameEvent[] }
