import { isTrialLineup, PRESETS, TRIAL_CARDS, TRIAL_HEROES, TRIAL_SPECIALTIES } from "../cards/trial"
import type { PresetId, TrialCard, TrialLineup } from "../cards/trial"
import { HERO_ORDER } from "../cards/roster"
import { draw, handLimit, shuffleDeck } from "./deck"
import { dealDamage, enemyRef, healCombatant, loseLife, setBlock } from "./effects"
import { createGameState } from "./game"
import type { CardFamily, GameEvent, GameState, Hero, PendingPlay, Reason, Result, TrialAction, TrialChoice, TrialState, Unit } from "./types"

export const TRIAL_AP = 3
export const TRIAL_AP_LIMIT = 4
export const ROUND_LIMIT = 10
export const TRIAL_BOSS = { id: "jinlin", name: "烬鳞" } as const
export const TRIAL_PHASE_TWO_HP = 18

export type TrialOptions = { preset: PresetId; lineup?: TrialLineup; active: Hero; harder: boolean; lesson: boolean }
type TrialGame = GameState & { trial: TrialState }

const normalMoves = [
  [{ name: "龙爪", hits: [4], stance: 0 }, { name: "蓄炎吐息", hits: [9], stance: 4 }, { name: "鳞甲护身", hits: [], stance: 0, block: 5 }],
  [{ name: "双爪连击", hits: [3, 3], stance: 0 }, { name: "裂地龙息", hits: [10], stance: 4 }, { name: "焰尾横扫", hits: [3], stance: 0, sweep: true }],
] satisfies readonly BossMove[][]
const harderMoves = [
  [{ name: "龙爪", hits: [5], stance: 0 }, { name: "蓄炎吐息", hits: [10], stance: 4 }, { name: "鳞甲护身", hits: [], stance: 0, block: 5 }],
  [{ name: "双爪连击", hits: [4, 4], stance: 0 }, { name: "裂地龙息", hits: [11], stance: 4 }, { name: "焰尾横扫", hits: [3], stance: 0, sweep: true }],
] satisfies readonly BossMove[][]
export type BossMove = { name: string; hits: number[]; stance: number; block?: number; sweep?: boolean }

export function bossMovePatterns(harder: boolean): readonly (readonly BossMove[])[] {
  return harder ? harderMoves : normalMoves
}

export function bossMove(state: GameState): BossMove {
  const trial = state.trial!
  const pattern = bossMovePatterns(trial.harder)[trial.phase - 1]
  return pattern[state.enemies[0].cursor % pattern.length]
}

const lessonOrder = ["S05", "C01", "C07", "C10", "S01", "S02", "C06", "S01", "C01", "C04", "C08"]

export function createTrial(seed: number, options: TrialOptions): Result {
  const preset = PRESETS.find(entry => entry.id === (options.lesson ? "counter" : options.preset))!
  const lineup = (!options.lesson && options.lineup) || preset.heroes
  if (!isTrialLineup(lineup)) throw new Error("A trial lineup needs three different roles")
  const [a, b, c] = lineup.map(id => TRIAL_HEROES[id])
  const state: TrialGame = Object.assign(createGameState(seed, { 甲: a, 乙: b, 丙: c }, [
    { ...TRIAL_BOSS, hp: 36, maxHp: 36, atk: 4, breach: 0, block: 0, stunned: false, intents: [{ kind: "attack" }], cursor: 0 },
  ]), {
    trial: { phase: 1, stance: 0, interrupted: false, reduction: 0, mark: null, relayed: false, paid: [],
      freeSwitchUsed: false, focused: false, prepared: false, bondUsed: false, knownTop: 0,
      choice: options.lesson ? null : { kind: "mulligan" },
      harder: options.lesson ? false : options.harder } satisfies TrialState,
  })
  state.player.active = options.lesson ? "丙" : options.active
  const events: GameEvent[] = [{ type: "turnStarted", round: 1 }]
  if (options.lesson) {
    const rest: string[] = [...preset.deck]
    for (const id of lessonOrder) rest.splice(rest.indexOf(id), 1)
    state.player.deck = [...lessonOrder, ...rest]
  } else {
    const publicCards = preset.deck.filter(id => !TRIAL_CARDS[id].owner)
    const specialties = lineup.flatMap(role => {
      const { id } = TRIAL_SPECIALTIES[role]
      return [id, id]
    })
    shuffleDeck(state, [...publicCards, ...specialties])
  }
  draw(state, 5, events)
  return { state, events }
}

const note = (events: GameEvent[], text: string) => events.push({ type: "combatNote", text })
const heroRef = (hero: Hero) => ({ side: "player", hero } as const)
const stableInput = (indexes: number[], length: number) => new Set(indexes).size === indexes.length
  && indexes.every(index => Number.isInteger(index) && index >= 0 && index < length)

function setAP(state: TrialGame, after: number, events: GameEvent[]) {
  const before = state.player.ap
  state.player.ap = after
  if (before !== after) events.push({ type: "apChanged", before, after })
}

function setBond(state: TrialGame, hero: Hero, value: number, events: GameEvent[]) {
  const unit = state.player.units[hero]
  const bond = Math.min(value, 4) as Unit["bond"]
  if (unit.bond !== bond) {
    unit.bond = bond
    events.push({ type: "bondChanged", hero, value: bond })
  }
}

function addBlock(state: TrialGame, hero: Hero, amount: number, events: GameEvent[]) {
  setBlock(state, hero, state.player.units[hero].block + amount, events)
}

function removeBossShield(state: TrialGame, limit: number, events: GameEvent[]) {
  const boss = state.enemies[0]
  const removed = Math.min(limit, boss.block ?? 0)
  if (removed > 0) {
    boss.block = (boss.block ?? 0) - removed
    note(events, `拆除${boss.name} ${removed} 点护盾`)
  }
  return removed
}

function cutStance(state: TrialGame, amount: number, events: GameEvent[]) {
  const trial = state.trial
  if (!trial.stance || amount <= 0) return
  trial.stance = Math.max(0, trial.stance - amount)
  if (trial.stance === 0) {
    trial.interrupted = true
    note(events, "已打断" + bossMove(state).name)
  } else note(events, `${state.enemies[0].name}剩余 ${trial.stance} 架势`)
}

function availableTop(state: TrialGame, count: number, events: GameEvent[]) {
  const player = state.player
  if (player.deck.length < count && player.discard.length) {
    const remaining = player.deck
    const discarded = player.discard
    const known = state.trial.knownTop
    shuffleDeck(state, discarded)
    player.deck = remaining.concat(player.deck)
    state.trial.knownTop = known
    player.discard = []
    events.push({ type: "deckRecycled", count: discarded.length })
  }
  return Math.min(count, player.deck.length)
}

function viewTop(state: TrialGame, count: number, take: boolean, events: GameEvent[], play?: PendingPlay, source?: "C12") {
  const n = availableTop(state, count, events)
  if (!n) return false
  state.trial.knownTop = Math.max(state.trial.knownTop, n)
  state.trial.choice = { kind: "top", count: n, take, play, source }
  return true
}

function startPlay(state: TrialGame, card: TrialCard, target: Hero | undefined, events: GameEvent[]) {
  const player = state.player
  const trial = state.trial
  const payer = player.active
  const payerUnit = player.units[payer]
  const relay = card.family === "move" && !trial.relayed && trial.mark !== null && trial.mark !== payer
  const play = { id: card.id, payer, relay, target }
  setAP(state, player.ap - card.cost, events)
  player.hand.splice(player.hand.indexOf(card.id), 1)
  events.push({ type: "played", card: card.id, name: card.name })
  let gain = Number(relay)
  if (card.cost > 0 && !trial.paid.includes(payer)) {
    trial.paid.push(payer)
    gain++
  }
  setBond(state, payer, payerUnit.bond + gain, events)
  if (relay) {
    note(events, payerUnit.spec.name + "接下" + player.units[trial.mark!].spec.name + "的印")
    trial.mark = null
    trial.relayed = true
  } else if (card.family === "move" && !trial.relayed && trial.mark === null) {
    trial.mark = payer
    note(events, payerUnit.spec.name + "留下了印")
  }

  if (card.id === "S03" && viewTop(state, 2, false, events, play)) return
  readyPlay(state, play, events)
}

function readyPlay(state: TrialGame, play: PendingPlay, events: GameEvent[]) {
  if (play.relay && state.player.units[play.payer].spec.bondId === "andrei" && availableTop(state, 1, events)) {
    state.trial.choice = { kind: "bet", play, revealed: state.trial.knownTop }
    return
  }
  resolvePlay(state, play, events, play.relay && state.player.units[play.payer].spec.bondId === "andrei" ? "safe" : null)
}

function resolvePlay(state: TrialGame, play: PendingPlay, events: GameEvent[], bet: "safe" | "won" | "lost" | null) {
  const { id, payer, relay, target = payer } = play
  const card = TRIAL_CARDS[id]
  const unit = state.player.units[payer]
  const boss = state.enemies[0]
  const trial = state.trial
  const role = unit.spec.bondId
  const stance = trial.stance
  const ap = state.player.ap
  const half = boss.hp * 2 <= boss.maxHp
  const preShield = boss.block ?? 0
  let removed = 0
  let hits: number[] = []
  let extraCut = 0
  if (relay && role === "kaz" && preShield > 0) removed = removeBossShield(state, 4, events)

  switch (id) {
    case "C01": hits = [unit.atk]; break
    case "C02": hits = Array(2).fill(Math.max(1, unit.atk - 1)); break
    case "C03": removed += removeBossShield(state, 3, events); hits = [Math.max(1, unit.atk - 1)]; break
    case "C04": hits = [2]; extraCut = 2; break
    case "C05": hits = [half ? 4 : 2]; break
    case "C06": hits = [unit.atk + 4]; break
    case "C07": addBlock(state, payer, 5, events); break
    case "C08": addBlock(state, target, 4, events); break
    case "C09": addBlock(state, target, 9, events); break
    case "C10": healCombatant(state, heroRef(target), 3, events); break
    case "C11": for (const hero of HERO_ORDER) healCombatant(state, heroRef(hero), 2, events); break
    case "C12": viewTop(state, 3, true, events, undefined, "C12"); break
    case "C13": trial.focused = true; setAP(state, Math.min(TRIAL_AP_LIMIT, state.player.ap + 1), events); break
    case "C14": state.player.active = target; events.push({ type: "switched", to: target }); addBlock(state, target, 4, events); break
    case "C15": trial.reduction += 3; break
    case "C16":
      draw(state, 2, events)
      if (state.player.hand.length) trial.choice = { kind: "store", to: "top", source: "C16" }
      break
    case "S01": hits = [unit.atk + 5]; break
    case "S02": hits = [1, 1]; extraCut = 2; break
    case "S03": hits = [3]; break
    case "S04": hits = [unit.atk + (half ? 2 : 0)]; break
    case "S05": addBlock(state, target, 2, events); healCombatant(state, heroRef(target), 2, events); break
    case "S06":
      removed += removeBossShield(state, 5, events)
      if (removed >= 3) addBlock(state, payer, 2, events)
      hits = [2]
      break
    case "S07": hits = [2]; addBlock(state, payer, 3, events); break
    case "S08": hits = [2]; break
  }
  if (hits.length) {
    hits[0] += (relay && role === "senos" ? 2 : 0) + (bet === "won" ? 3 : 0)
    for (const hit of hits) dealDamage(state, enemyRef(boss), hit, events)
    if (state.phase.kind === "turn") {
      const relayCut = relay ? (role === "novelle" ? 2 : role === "kaz" && preShield === 0 ? 1 : 0) : 0
      cutStance(state, 1 + extraCut + relayCut, events)
      if (id === "S08") trial.reduction += 2
    } else if (id === "S01" && stance) addBlock(state, payer, 3, events)
  }

  if (state.phase.kind === "turn" && relay) {
    if (role === "joseph") addBlock(state, payer, 3, events)
    if ((role === "novelle" && !stance) || bet === "safe") addBlock(state, payer, 2, events)
    if (role === "cahir" && half) healCombatant(state, heroRef(payer), 3, events)
    if (role === "seranya") {
      const units = state.player.units
      const lowest = HERO_ORDER.filter(hero => units[hero].hp > 0)
        .reduce((a, b) => units[a].hp / units[a].maxHp <= units[b].hp / units[b].maxHp ? a : b)
      healCombatant(state, heroRef(lowest), 3, events)
    }
    if (role === "king") {
      const n = state.player.hand.length
      draw(state, 1, events)
      if (state.player.hand.length > n) trial.choice = { kind: "store", to: "bottom" }
    }
    if (bet === "lost") loseLife(state, heroRef(payer), 2, events)
  }
  if (!card.exhaust && (!card.owner || unit.hp > 0)) state.player.discard.push(id)
  if (!trial.choice || !("source" in trial.choice) || trial.choice.source !== id) {
    const enhanced = ((id === "C05" || id === "S04") && half)
      || ((id === "C03" || id === "S06") && removed > 0)
      || ((id === "C04" || id === "S02") && stance > 0 && trial.interrupted)
      || (id === "C13" && state.player.ap > ap)
    const gainedShield = id === "S07" || (id === "S06" && removed >= 3) || (id === "S01" && boss.hp === 0 && stance > 0)
    const targets = hits.length ? [enemyRef(boss)]
      : id === "C11" ? HERO_ORDER.filter(hero => state.player.units[hero].hp > 0).map(heroRef)
      : ["C12", "C13", "C15", "C16"].includes(id) ? [] : [heroRef(target)]
    events.push({ type: "cardResolved", card: id, targets, enhanced, shield: gainedShield ? payer : undefined,
      specialtyCaster: card.owner ? payer : undefined })
  }
  if (trial.phase === 1 && boss.hp > 0 && boss.hp <= TRIAL_PHASE_TWO_HP && !half) {
    note(events, boss.name + "即将进入第二阶段")
  }
}

function useBond(state: TrialGame, target: Hero | undefined, events: GameEvent[]) {
  const hero = state.player.active
  const { bondId } = state.player.units[hero].spec
  const boss = state.enemies[0]
  setBond(state, hero, 0, events)
  state.trial.bondUsed = true
  const cast: Extract<GameEvent, { type: "bondUsed" }> = { type: "bondUsed", hero }
  events.push(cast)
  switch (bondId) {
    case "senos": dealDamage(state, enemyRef(boss), 6, events); break
    case "novelle": state.trial.reduction += 4; break
    case "andrei": state.trial.choice = { kind: "retrieve" }; break
    case "cahir": healCombatant(state, heroRef(hero), dealDamage(state, enemyRef(boss), 4, events), events); break
    case "seranya":
      for (const ally of HERO_ORDER) healCombatant(state, heroRef(ally), 2, events)
      addBlock(state, hero, 2, events)
      break
    case "kaz": {
      const broken = removeBossShield(state, Infinity, events)
      if (broken > 0) cast.shieldBroken = broken
      dealDamage(state, enemyRef(boss), 3, events)
      cutStance(state, 1, events)
      break
    }
    case "joseph":
      addBlock(state, target!, 7, events)
      state.player.active = target!
      if (hero !== target) events.push({ type: "switched", to: target! })
      break
    case "king": viewTop(state, 3, true, events); break
  }
}

function endRound(state: TrialGame, events: GameEvent[]) {
  const trial = state.trial
  const boss = state.enemies[0]
  const move = bossMove(state)
  boss.block = 0
  events.push({ type: "enemyActed", name: boss.name, text: trial.interrupted ? move.name + "被打断" : move.name })
  if (!trial.interrupted) {
    boss.block = move.block ?? 0
    for (const [index, hit] of move.hits.entries()) {
      const targets = move.sweep ? HERO_ORDER : [state.player.active]
      for (const target of targets) {
        dealDamage(state, heroRef(target), Math.max(0, hit - (index === 0 ? trial.reduction : 0)), events)
        if (state.phase.kind === "finished") return
      }
    }
  }
  for (const hero of HERO_ORDER) setBlock(state, hero, 0, events)
  if (state.round === ROUND_LIMIT) {
    note(events, `未能在 ${ROUND_LIMIT} 回合内击败${boss.name}`)
    state.phase = { kind: "finished", winner: "enemy" }
    return
  }
  if (trial.phase === 1 && boss.hp <= TRIAL_PHASE_TWO_HP) {
    trial.phase = 2
    boss.cursor = 0
    note(events, boss.name + "进入第二阶段")
  } else boss.cursor++
  state.round++
  trial.stance = bossMove(state).stance
  trial.interrupted = trial.relayed = trial.freeSwitchUsed = trial.focused = trial.prepared = trial.bondUsed = false
  trial.reduction = 0
  trial.paid = []
  events.push({ type: "turnStarted", round: state.round })
  setAP(state, TRIAL_AP, events)
  draw(state, 2, events)
}

function choose(state: TrialGame, choice: TrialChoice, indexes: number[], events: GameEvent[]) {
  const { player, trial } = state
  trial.choice = null
  switch (choice.kind) {
    case "mulligan": {
      if (!indexes.length) return
      const set = new Set(indexes)
      const returned = player.hand.filter((_, index) => set.has(index))
      player.hand = player.hand.filter((_, index) => !set.has(index))
      draw(state, returned.length, events)
      shuffleDeck(state, player.deck.concat(returned))
      note(events, "更换了 " + returned.length + " 张起手牌")
      return
    }
    case "top": {
      const original = player.deck.slice(0, choice.count)
      player.deck.splice(0, choice.count, ...indexes.map(index => original[index]))
      if (choice.take) draw(state, 1, events)
      if (choice.play) readyPlay(state, choice.play, events)
      if (choice.source) events.push({ type: "cardResolved", card: choice.source, targets: [] })
      return
    }
    case "retrieve": {
      const [id] = player.discard.splice(indexes[0], 1)
      player.hand.push(id)
      events.push({ type: "drawn", card: id })
      viewTop(state, 2, false, events)
      return
    }
    case "store": {
      const [id] = player.hand.splice(indexes[0], 1)
      if (choice.to === "top") {
        player.deck.unshift(id)
        trial.knownTop++
      }
      else player.deck.push(id)
      note(events, "将「" + TRIAL_CARDS[id].name + "」放回牌堆" + (choice.to === "top" ? "顶" : "底"))
      if (choice.source) events.push({ type: "cardResolved", card: choice.source, targets: [] })
      return
    }
  }
}

function validChoice(state: TrialGame, choice: TrialChoice, indexes: number[]) {
  if (choice.kind === "top") return indexes.length === choice.count && stableInput(indexes, choice.count)
  if (choice.kind === "retrieve") return indexes.length === 1 && stableInput(indexes, state.player.discard.length)
  if (choice.kind === "store") return indexes.length === 1 && stableInput(indexes, state.player.hand.length)
  return choice.kind === "mulligan" && indexes.length <= 2 && stableInput(indexes, state.player.hand.length)
}

export function trialCardReason(state: GameState, card: TrialCard): Reason | null {
  if (state.phase.kind === "finished") return "finished"
  if (state.trial!.choice) return "pendingChoice"
  const unit = state.player.units[state.player.active]
  if (card.owner && card.owner !== unit.spec.bondId) return "wrongOwner"
  if (card.cost > state.player.ap) return "noAP"
  if (card.id === "C13" && state.trial!.focused) return "oncePerRound"
  if (card.aim === "other" && !HERO_ORDER.some(hero => hero !== state.player.active && state.player.units[hero].hp > 0)) return "invalidTarget"
  return null
}

export function trialBondReason(state: GameState): Reason | null {
  const unit = state.player.units[state.player.active]
  if (state.phase.kind === "finished") return "finished"
  if (state.trial!.choice) return "pendingChoice"
  if (state.trial!.bondUsed) return "oncePerRound"
  if (unit.bond < 4) return "bondNotReady"
  if (unit.spec.bondId === "andrei" && (!state.player.discard.length || state.player.hand.length >= handLimit(state))) return "noCards"
  if (unit.spec.bondId === "king" && (state.player.hand.length >= handLimit(state) || !state.player.deck.length && !state.player.discard.length)) return "noCards"
  return null
}

function validate(state: TrialGame, action: TrialAction): Reason | null {
  if (state.phase.kind === "finished") return "finished"
  const { player, trial } = state
  const living = (hero?: Hero) => Boolean(hero && player.units[hero]?.hp > 0)
  if (trial.choice) {
    if (action.type === "choose") return validChoice(state, trial.choice, action.indexes) ? null : "invalidTarget"
    if (action.type === "wager" && trial.choice.kind === "bet") return null
    return "pendingChoice"
  }
  switch (action.type) {
    case "choose":
    case "wager": return "invalidTarget"
    case "play": {
      const card = TRIAL_CARDS[action.card]
      if (!player.hand.includes(action.card) || !card) return "notInHand"
      const reason = trialCardReason(state, card)
      if (reason) return reason
      if (card.aim === "ally" || card.aim === "other") {
        if (!living(action.ally) || (card.aim === "other" && action.ally === player.active)) return "invalidTarget"
      }
      return null
    }
    case "bond":
      return trialBondReason(state) ?? (player.units[player.active].spec.bondId === "joseph" && !living(action.ally) ? "invalidTarget" : null)
    case "switch":
      if (!living(action.to) || action.to === player.active) return "invalidTarget"
      return trial.freeSwitchUsed && player.ap < 1 ? "noAP" : null
    case "prepare":
      if (trial.prepared) return "oncePerRound"
      return player.hand.includes(action.card) ? null : "notInHand"
    case "end": return null
  }
}

function wager(state: TrialGame, choice: Extract<TrialChoice, { kind: "bet" }>, guess: CardFamily | null, events: GameEvent[]) {
  state.trial.choice = null
  if (!guess) { resolvePlay(state, choice.play, events, "safe"); return }
  const id = state.player.deck.shift()!
  state.trial.knownTop = Math.max(0, state.trial.knownTop - 1)
  state.player.deck.push(id)
  const correct = TRIAL_CARDS[id].family === guess
  note(events, "亮出「" + TRIAL_CARDS[id].name + "」· " + (correct ? "押中" : "押错"))
  resolvePlay(state, choice.play, events, correct ? "won" : "lost")
}

export function applyTrialAction(previous: GameState, action: TrialAction): Result {
  const reason = validate(previous as TrialGame, action)
  if (reason) return { state: previous, events: [{ type: "rejected", reason }] }
  const state = structuredClone(previous) as TrialGame
  const events: GameEvent[] = []
  const { player, trial } = state
  switch (action.type) {
    case "play": startPlay(state, TRIAL_CARDS[action.card], action.ally, events); break
    case "bond": useBond(state, action.ally, events); break
    case "switch":
      if (trial.freeSwitchUsed) setAP(state, player.ap - 1, events)
      player.active = action.to
      trial.freeSwitchUsed = true
      events.push({ type: "switched", to: action.to })
      break
    case "prepare":
      trial.prepared = true
      player.hand.splice(player.hand.indexOf(action.card), 1)
      player.discard.push(action.card)
      note(events, "整备弃掉「" + TRIAL_CARDS[action.card].name + "」")
      draw(state, 1, events)
      break
    case "end": endRound(state, events); break
    case "choose": choose(state, trial.choice!, action.indexes, events); break
    case "wager": wager(state, trial.choice as Extract<TrialChoice, { kind: "bet" }>, action.guess, events); break
  }
  if (state.phase.kind === "finished") events.push({ type: "gameOver", winner: state.phase.winner })
  return { state, events }
}

export function previewTrialAttack(state: GameState, id: string) {
  const next = applyTrialAction(state, { type: "play", card: id }).state
  if (next === state || next.trial!.choice) return ""
  const boss = state.enemies[0]
  const after = next.enemies[0]
  return [
    "首领损失 " + (boss.hp - after.hp) + " 生命",
    (boss.block ?? 0) > (after.block ?? 0) ? "失去 " + ((boss.block ?? 0) - (after.block ?? 0)) + " 盾" : "",
    next.trial!.interrupted && !state.trial!.interrupted ? "打断" + bossMove(state).name
      : next.trial!.stance !== state.trial!.stance ? "架势剩 " + next.trial!.stance : "",
  ].filter(Boolean).join(" · ")
}
