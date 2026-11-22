import type { Enemy, Intent } from "../engine/types"

type EnemySpec = Pick<Enemy, "id" | "name" | "atk" | "maxHp"> & { intents: readonly Intent[] }

// 目前只上场一只怪。数组结构保留，以后加怪只需在这里追加。
export const ENEMY_SPECS: readonly EnemySpec[] = [
  {
    id: "quan", name: "乱拳", maxHp: 40, atk: 3,
    intents: [{ kind: "attack" }, { kind: "attack" }, { kind: "breach" }, { kind: "attack" }],
  },
]

export function createEnemies(): Enemy[] {
  return ENEMY_SPECS.map(spec => ({ ...spec, hp: spec.maxHp, breach: 0, stunned: false, cursor: 0 }))
}
