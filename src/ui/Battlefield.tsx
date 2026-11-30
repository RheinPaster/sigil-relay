import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import type { PointerEvent, ReactNode } from "react"
import { HeroCardFace, moveFoil, resetFoil } from "./HeroCardFace"
import { bossPhaseTwoPortraits, bossPortraits, pieces, portraits } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { TRIAL_CARDS, TRIAL_HEROES } from "../cards/trial"
import { attackPower } from "../engine/effects"
import { bossMove, bossMovePatterns, TRIAL_PHASE_TWO_HP, trialBondReason } from "../engine/trial"
import type { BossMove } from "../engine/trial"
import type { Enemy, GameEvent, GameState, Hero } from "../engine/types"
import { cardText } from "./presentation"
import { BOND_IMPACT_MS } from "./BondStrike"
import { isDoubleStrike, playedStrike, resolvedCard, SECOND_SLASH_MS, showStrike } from "./strikeEffects"

function intentOf(enemy: Enemy) {
  if (enemy.hp <= 0) return { text: "已倒下", tone: "muted" }
  if (enemy.stunned) return { text: "眩晕 · 跳过行动", tone: "breach" }
  const intent = enemy.intents[enemy.cursor % enemy.intents.length]
  switch (intent.kind) {
    case "attack": return { text: "攻击 · " + enemy.atk, tone: "atk" }
    case "breach": return { text: "施加破绽", tone: "breach" }
    case "heal": return { text: "回复 " + intent.value, tone: "heal" }
    case "buff": return { text: "攻击 +" + intent.value, tone: "buff" }
  }
}

function useImpact<T extends HTMLElement>(events: readonly GameEvent[], side: "player" | "enemy", id: string, bondImpactDelay: number) {
  const ref = useRef<T>(null)
  const clearImpact = useRef<(() => void) | undefined>(undefined)
  useLayoutEffect(() => () => clearImpact.current?.(), [])
  useLayoutEffect(() => {
    const card = ref.current
    if (!card) return
    const resolved = resolvedCard(events)
    const matches = (target: Extract<GameEvent, { type: "cardResolved" }>["targets"][number]) =>
      target.side === side && (target.side === "player" ? target.hero === id : target.id === id)
    const strike = resolved?.targets.some(matches) ? playedStrike(events) : undefined
    const double = isDoubleStrike(strike)
    const guard = side === "player" && resolved?.shield === id
    const hits = events.filter((event): event is Extract<GameEvent, { type: "damaged" | "blocked" | "healed" }> => {
      if (event.type !== "damaged" && event.type !== "blocked" && event.type !== "healed") return false
      return matches(event.target)
    })
    if (!strike && !guard && !hits.some(hit => hit.value > 0)) return
    clearImpact.current?.()

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    const box = card.getBoundingClientRect()
    const visual = strike ?? (guard ? "barrier" : undefined)
    const finishStrike = visual && !reduced ? showStrike(box, visual, resolved?.enhanced) : undefined
    let blow = 0
    const numbers = hits.flatMap((hit, index) => {
      const hitIndex = blow
      if (hit.type === "damaged") blow++
      if (hit.value <= 0) return []
      const number = document.createElement("span")
      number.className = "combat-float " + hit.type
      number.setAttribute("aria-hidden", "true")
      number.textContent = hit.type === "blocked" ? `格挡 ${hit.value}` : (hit.type === "healed" ? "+" : "−") + hit.value
      const x = strike === "fist" ? .69 : double ? (hitIndex === 0 ? .42 : .65) : .56
      number.style.left = (box.left + box.width * x + (index - (hits.length - 1) / 2) * 22) + "px"
      number.style.top = (box.top + box.height * .32 + index * 13) + "px"
      document.body.append(number)
      const delay = bondImpactDelay + (strike === "fist" ? 42 : double ? 22 + hitIndex * SECOND_SLASH_MS : index * 65)
      const animated = number.animate([
        { opacity: 0, transform: `translate(-50%, 0) scale(${reduced ? 1 : .7})` },
        { opacity: 1, transform: `translate(-50%, 0) scale(${reduced ? 1 : 1.1})`, offset: .17 },
        { opacity: 1, transform: `translate(-50%, ${reduced ? 0 : -26}px)`, offset: .62 },
        { opacity: 0, transform: `translate(-50%, ${reduced ? 0 : -46}px)` },
      ], { duration: 680, delay: reduced ? 0 : delay, fill: "both", easing: "ease-out" })
      void animated.finished.then(() => number.remove(), () => number.remove())
      return animated
    })
    const damage = hits.some(hit => hit.value > 0 && hit.type !== "healed")
    const recoil = double ? [
      { translate: "0 0", filter: "brightness(1)" },
      { translate: "-4px -3px", filter: "brightness(1.54)", offset: .14 },
      { translate: "0 0", filter: "brightness(1.03)", offset: .42 },
      { translate: "4px -3px", filter: "brightness(1.48)", offset: .57 },
      { translate: "0 0", filter: "brightness(1)" },
    ] : strike === "fist" ? [
      { translate: "0 0", filter: "brightness(1)" },
      { translate: "4px -20px", filter: "brightness(1.64) saturate(.78)", offset: .13 },
      { translate: "4px -20px", filter: "brightness(1.22)", offset: .24 },
      { translate: "-3px -5px", filter: "brightness(.98)", offset: .56 },
      { translate: "0 0", filter: "brightness(1)" },
    ] : [
      { translate: "0 0", filter: "brightness(1)" },
      { translate: side === "enemy" ? "1px -6px" : "-2px 7px", filter: "brightness(1.56)", offset: .14 },
      { translate: side === "enemy" ? "-2px -4px" : "2px 3px", filter: "brightness(1.18)", offset: .43 },
      { translate: "0 0", filter: "brightness(1)" },
    ]
    const animation = !reduced && damage ? card.animate(recoil,
      { duration: strike === "fist" ? 340 : double ? 260 : 290, delay: bondImpactDelay, easing: "ease-out" }) : null
    clearImpact.current = () => {
      finishStrike?.()
      animation?.cancel()
      for (const number of numbers) number.cancel()
    }
  }, [events, side, id, bondImpactDelay])
  return ref
}

function HeroCard({ state, hero, busy, events, bondImpactDelay, onAction, selectingAlly, targetable, dropState, detailsId, onHover, onHoverEnd, onFocusDetails }: {
  state: GameState; hero: Hero; busy: boolean; events: readonly GameEvent[]; bondImpactDelay: number;
  onAction: (hero: Hero) => void; selectingAlly: boolean; targetable: boolean; detailsId?: string;
  dropState: string;
  onHover: (hero: Hero) => void; onHoverEnd: () => void; onFocusDetails: (hero: Hero | null) => void
}) {
  const unit = state.player.units[hero]
  const active = hero === state.player.active
  const down = unit.hp <= 0
  const disabled = down || state.phase.kind === "finished"
  const fullBond = unit.bond === 4 && !disabled
  const ready = active && fullBond && (!state.trial || !trialBondReason(state))
  const switchCost = state.trial ? (state.trial.freeSwitchUsed ? 1 : 0) : null
  const action = disabled ? null : selectingAlly ? targetable ? "选为目标" : null
    : active ? ready ? "释放羁绊" : null : switchCost === null ? "换人" : switchCost ? "换人 1费" : "免费换人"
  const art = portraits[unit.spec.bondId]
  const cardRef = useImpact<HTMLSpanElement>(events, "player", hero, bondImpactDelay)
  const label = `${unit.spec.name}${down ? "，已倒下" : active ? "，出战中" : ""}，生命 ${unit.hp}，攻击力 ${unit.atk}，护盾 ${unit.block}，羁绊 ${unit.bond}/4${unit.breach ? "，破绽 " + unit.breach : ""}`

  function leaveCard(event: PointerEvent<HTMLDivElement>) {
    resetFoil(event.currentTarget)
    if (event.pointerType === "mouse") onHoverEnd()
  }

  return <div className={"unit char hero" + (active ? " active" : "") + (down ? " down" : "") +
    (fullBond ? " bond-full" : "") + (ready && !busy && !selectingAlly ? " bond-ready" : "") +
    (targetable ? " ally-target" : "") + dropState}
    data-unit-target={`player:${hero}`}
    onPointerEnter={event => { if (event.pointerType === "mouse") onHover(hero) }}
    onPointerMove={moveFoil} onPointerLeave={leaveCard} onPointerCancel={leaveCard}>
    <HeroCardFace name={unit.spec.name} art={art ?? pieces[hero].art} fallback={!art} frameRef={cardRef}
      hp={unit.hp} maxHp={unit.maxHp} atk={unit.atk} block={unit.block} bond={unit.bond} breach={unit.breach} />
    <button type="button" className="hero-input" disabled={disabled} aria-disabled={busy || !action}
      aria-label={action ? `${label}，${action}` : label} aria-describedby={detailsId}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) onFocusDetails(hero) }}
      onBlur={() => onFocusDetails(null)}
      onClick={() => { if (!busy && action) onAction(hero) }} />
  </div>
}

function HeroDetails({ id, state, hero }: { id: string; state: GameState; hero: Hero }) {
  const unit = state.player.units[hero]
  const role = state.trial ? TRIAL_HEROES[unit.spec.bondId] : null
  const specialty = role && Object.values(TRIAL_CARDS).find(card => card.owner === role.bondId)
  const normal = unit.spec.normalAttack
  const normalDamage = normal.effect.verb === "attack" ? attackPower(unit.atk, normal.effect) : undefined
  return <aside className="hero-details" id={id} role="tooltip">
    <h3>{unit.spec.name}</h3>
    <dl>
      {role ? <>
        {specialty && <><dt>专属牌 · {specialty.name} <small>{specialty.cost} 费</small></dt><dd>{specialty.text.replace(/\bA\b/g, String(unit.atk))}</dd></>}
        <dt>接印</dt><dd>{role.relayText}</dd>
        <dt>羁绊技 · {role.skillName}</dt><dd>{role.bondText}</dd>
      </> : <>
        <dt>普攻 · {normal.name} <small>{normal.cost} 费</small></dt><dd>{cardText(normal, normalDamage)}。</dd>
        <dt>羁绊技</dt><dd>{unit.spec.bondText}</dd>
      </>}
    </dl>
  </aside>
}

function BossEmblem({ id }: { id: string }) {
  return <span className="boss-mark">{id === "nian" ? "念" : id === "yao" ? "药" : "印"}</span>
}

function previewBossHits(move: BossMove, reduction: number) {
  return move.hits.map((hit, index) => Math.max(0, hit - (index === 0 ? reduction : 0)))
}

function moveEffect(move: BossMove, hits: readonly number[] = move.hits) {
  if (move.block) return `获得 ${move.block} 护盾`
  const damage = hits.join("＋") + " 伤害"
  return move.sweep ? "全队各受 " + damage : damage
}

function BossDetails({ id, state }: { id: string; state: GameState }) {
  const trial = state.trial!
  const boss = state.enemies[0]
  const move = bossMove(state)
  const target = state.player.units[state.player.active].spec.name
  const targetNote = move.block || move.sweep ? "" : `${move.hits.length > 1 ? "首击瞄准" : "瞄准"}${target}，造成 `
  const currentEffect = boss.hp <= 0 ? "首领已倒下。" : trial.interrupted ? "已打断，本回合跳过这招。"
    : targetNote + moveEffect(move, previewBossHits(move, trial.reduction)) + "。"

  return <aside className="hero-details boss-details" id={id} role="tooltip">
    <h3>{boss.name}<small>第 {trial.phase} 阶段</small></h3>
    {trial.phase === 1 && boss.hp > 0 && <p className="boss-transition">
      {boss.hp <= TRIAL_PHASE_TWO_HP ? "下回合进入第 2 阶段。" : `生命降到 ${TRIAL_PHASE_TWO_HP} 或以下，下回合进入第 2 阶段。`}
    </p>}
    <dl className="boss-current">
      <dt>{move.name}<small>当前招式</small></dt>
      <dd>{currentEffect}{trial.stance > 0 && `剩余架势 ${trial.stance}，削到 0 可打断。`}</dd>
    </dl>
    {bossMovePatterns(trial.harder).map((pattern, index) =>
      <section className="boss-pattern" key={index} data-current={trial.phase === index + 1}>
        <h4>第 {index + 1} 阶段招式</h4>
        <dl>{pattern.map(entry => <div key={entry.name}>
          <dt>{entry.name}</dt><dd>{moveEffect(entry)}{entry.stance > 0 && " · 可打断"}</dd>
        </div>)}</dl>
      </section>)}
  </aside>
}

function FoeCard({ enemy, armed, preparing, events, bondImpactDelay, onClick, state, targetId, dropState, detailsId, onHover, onHoverEnd, onFocusDetails }: {
  enemy: Enemy; armed: boolean; preparing: boolean; events: readonly GameEvent[]; onClick: () => void; state: GameState
  targetId: string; dropState: string; detailsId?: string; bondImpactDelay: number
  onHover: () => void; onHoverEnd: () => void; onFocusDetails: (focused: boolean) => void
}) {
  const down = enemy.hp <= 0
  const trial = state.trial
  const move = trial ? bossMove(state) : null
  const hits = move && trial ? previewBossHits(move, trial.reduction) : null
  const intent = !trial || down ? intentOf(enemy) : trial.interrupted ? { text: move!.name + "已打断", tone: "breach" }
    : { text: move!.name + " · " + (move!.block ? move!.block + " 盾" : hits!.join("＋") + (move!.sweep ? " 全队" : "")),
      tone: move!.block ? "buff" : "atk" }
  const targetable = armed && !down
  const portrait = bossPortraits[enemy.id]
  const phaseTwoPortrait = trial && bossPhaseTwoPortraits[enemy.id]
  const face = useImpact<HTMLButtonElement>(events, "enemy", enemy.id, bondImpactDelay)
  const forecast = move && !down && !trial?.interrupted ? move : null
  const target = forecast?.hits.length
    ? forecast.sweep ? "全队" : state.player.units[state.player.active].spec.name
    : null
  const defenseLabel = trial?.stance ? "架势" : trial ? "护盾" : "破绽"
  const defenseValue = trial ? trial.stance || (enemy.block ?? 0) : enemy.breach
  const phasePending = trial?.phase === 1 && enemy.hp <= TRIAL_PHASE_TWO_HP && !down
  const canInspect = Boolean(trial)
  const enter = (event: PointerEvent) => { if (canInspect && event.pointerType === "mouse") onHover() }
  const leave = (event: PointerEvent) => { if (canInspect && event.pointerType === "mouse") onHoverEnd() }

  return <div className={"boss-zone" + (trial ? " raid-boss" : "")} data-phase={trial?.phase}>
    <button type="button" ref={face} data-unit-target={targetId} className={"boss-card foe" + (down ? " down" : "") + (targetable ? " targetable" : "") + dropState +
      (preparing && !down && !enemy.stunned && !trial?.interrupted
        ? " preparing" + (intent.tone === "atk" ? trial ? " dragon-lunge" : " attack-motion" : "") : "")}
      disabled={!canInspect && !targetable} aria-disabled={!targetable}
      aria-describedby={detailsId} onClick={() => { if (targetable) onClick() }}
      onPointerEnter={enter} onPointerLeave={leave} onPointerCancel={leave}
      onFocus={event => { if (canInspect && event.currentTarget.matches(":focus-visible")) onFocusDetails(true) }}
      onBlur={() => { if (canInspect) onFocusDetails(false) }}
      title={targetable ? "选择此目标" : enemy.name}
      aria-label={`${enemy.name}${trial ? `，第 ${trial.phase} 阶段` : ""}，生命 ${enemy.hp}/${enemy.maxHp}，${intent.text}${target ? "，目标 " + target : ""}，${defenseLabel} ${defenseValue}`}>
      {portrait ? <span className="boss-art" aria-hidden="true">
        <img src={portrait} alt="" draggable={false} />
        {phaseTwoPortrait && <img className="boss-art-phase-two" src={phaseTwoPortrait} alt="" draggable={false} />}
      </span>
        : <span className="boss-emblem" aria-hidden="true"><BossEmblem id={enemy.id} /></span>}
      {trial && <span className="boss-phase">第 {trial.phase} 阶段{phasePending && <small>下轮转阶段</small>}</span>}
      <span className="boss-caption">
        <strong>{enemy.name}</strong>
        <span className="boss-health">生命 <b>{enemy.hp}</b> / {enemy.maxHp}</span>
        <span className="boss-health-bar" aria-hidden="true"><i style={{ width: `${Math.max(0, enemy.hp / enemy.maxHp) * 100}%` }} /></span>
      </span>
    </button>
    <dl className="boss-status" onPointerEnter={enter} onPointerLeave={leave} onPointerCancel={leave}>
      <div className="boss-intent" data-tone={intent.tone}>
        <dt>行动预告</dt>
        {forecast ? <dd className="boss-forecast">
          <strong>{forecast.name}</strong>
          <span className="boss-threat"><b>{forecast.block ?? hits?.join("＋")}</b><small>{forecast.block ? "护盾" : "伤害"}</small></span>
          {target && <small className="boss-target">{hits && hits.length > 1 ? "首击" : "目标"} · {target}</small>}
        </dd> : <dd className={"tone-" + intent.tone}>{intent.text}</dd>}
      </div>
      <div className="boss-defense" data-stance={Boolean(trial?.stance)}>
        <dt>{defenseLabel}</dt>
        <dd>{defenseValue}{!trial && " 层"}
          {!!trial?.stance && move && <span className="boss-stance-pips" aria-hidden="true">
            {Array.from({ length: move.stance }, (_, index) => <i key={index} data-filled={index < trial.stance} />)}
          </span>}
        </dd>
      </div>
    </dl>
  </div>
}

export function Battlefield({ state, events, bondVoiceDelay, armed, busy, preparing, onEnemyClick, onHeroAction, selectingAlly, allyTargets, latest, dropIds, dropOver, handDetails }: {
  state: GameState; events: readonly GameEvent[]; armed: boolean; busy: boolean; preparing: boolean;
  bondVoiceDelay: number;
  onEnemyClick: (index: number) => void; onHeroAction: (hero: Hero) => void; latest: string
  selectingAlly: boolean; allyTargets: Hero[]; dropIds: string[]; dropOver?: string | null; handDetails?: ReactNode
}) {
  const [hoveredUnit, setHoveredUnit] = useState<Hero | "boss" | null>(null)
  const [focusedUnit, setFocusedUnit] = useState<Hero | "boss" | null>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  const detailsId = useId()
  const inspectedUnit = hoveredUnit ?? focusedUnit
  const action = preparing && state.enemies.find(enemy => enemy.hp > 0 && !enemy.stunned)
  const dragonMove = action && state.trial && !state.trial.interrupted ? bossMove(state) : null
  const bondImpactDelay = state.trial && events.some(event => event.type === "bondUsed") ? BOND_IMPACT_MS + bondVoiceDelay : 0

  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  function startInspection(unit: Hero | "boss") {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setHoveredUnit(unit), 380)
  }

  function endInspection() {
    window.clearTimeout(hoverTimer.current)
    setHoveredUnit(null)
  }

  function dropState(id: string) {
    return dropIds.includes(id) ? (dropOver === id ? " drop-target drop-hover" : " drop-target") : ""
  }

  return <div className="arena" onKeyDown={event => {
    if (event.key !== "Escape") return
    endInspection()
    setFocusedUnit(null)
  }}>
    <section className={"lane enemy" + (state.enemies.length === 1 ? "" : " enemy-multiple")} aria-label="敌方">
      {state.enemies.map((enemy, index) => <FoeCard key={enemy.id} enemy={enemy} state={state}
        armed={armed && !busy} preparing={preparing} events={events} bondImpactDelay={bondImpactDelay} onClick={() => onEnemyClick(index)}
        targetId={`enemy:${index}`} dropState={dropState(`enemy:${index}`)}
        detailsId={inspectedUnit === "boss" ? detailsId : undefined} onHover={() => startInspection("boss")}
        onHoverEnd={endInspection} onFocusDetails={focused => setFocusedUnit(focused ? "boss" : null)} />)}
    </section>
    <div className="centerline">
      <span className="turn-action" role="status">{action
        ? action.name + (dragonMove ? " · " + dragonMove.name : intentOf(action).tone === "atk" ? "出手" : "行动") : ""}</span>
      <span className="sr-only" aria-live="polite">{latest}</span>
      {state.trial && <span className="trial-mark" aria-live="polite">{state.trial.relayed ? "本回合已接印"
        : state.trial.mark ? state.player.units[state.trial.mark].spec.name + "留印" : "印槽空"}
        <small>{state.trial.freeSwitchUsed ? "再换位 1 费" : "首次换位免费"}</small></span>}
    </div>
    <section className="lane player" aria-label="我方小队">
      {HERO_ORDER.map(hero => <HeroCard key={hero + state.player.units[hero].spec.bondId} state={state} hero={hero} busy={busy} events={events}
        bondImpactDelay={bondImpactDelay} onAction={onHeroAction} selectingAlly={selectingAlly} targetable={allyTargets.includes(hero)}
        dropState={dropState(`player:${hero}`)} detailsId={inspectedUnit === hero ? detailsId : undefined} onHover={startInspection}
        onHoverEnd={endInspection} onFocusDetails={setFocusedUnit} />)}
    </section>
    {inspectedUnit === "boss" ? state.trial && <BossDetails id={detailsId} state={state} />
      : inspectedUnit ? <HeroDetails key={inspectedUnit} id={detailsId} state={state} hero={inspectedUnit} /> : handDetails}
  </div>
}
