import type { Enemy, Intent } from "../engine/types"

type EnemySpec = { id: string; name: string; maxHp: number; intents: readonly Intent[] }

// 三只怪同时在场。它们没有牌库、没有费用，只按意图表循环出招。
export const ENEMY_SPECS: readonly EnemySpec[] = [
  {
    id: "quan", name: "乱拳", maxHp: 14,
    intents: [{ kind: "attack", value: 3 }, { kind: "attack", value: 2 }, { kind: "attack", value: 2 }],
  },
  {
    id: "nian", name: "黏液", maxHp: 12,
    intents: [{ kind: "mark", mark: "A" }, { kind: "attack", value: 2 }, { kind: "mark", mark: "B" }],
  },
  {
    id: "yao", name: "药师", maxHp: 12,
    intents: [{ kind: "heal", value: 3 }, { kind: "attack", value: 2 }, { kind: "buff", value: 1 }],
  },
]

export function createEnemies(): Enemy[] {
  return ENEMY_SPECS.map(spec => ({
    id: spec.id,
    name: spec.name,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    atk: 0,
    mark: null,
    markTurns: 0,
    weak: 0,
    intents: spec.intents,
    cursor: 0,
  }))
}
