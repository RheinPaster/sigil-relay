import { useEffect, useId, useRef, useState } from "react"
import type { PointerEvent } from "react"
import heart from "../assets/card-heart.png"
import { bossPortraits, pieces, portraits } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { TRIAL_CARDS, TRIAL_HEROES } from "../cards/trial"
import { attackPower } from "../engine/effects"
import { bossMove, trialBondReason } from "../engine/trial"
import type { Enemy, GameEvent, GameState, Hero } from "../engine/types"
import { cardText } from "./presentation"

export function CardDefinitions() {
  return <svg width="0" height="0" className="card-definitions" aria-hidden="true">
    <defs>
      <clipPath id="foil-window" clipPathUnits="objectBoundingBox">
        <path clipRule="evenodd" d="M0 0H1V1H0Z M.247 .0345H.845 V.216Q.845 .229 .862 .240 L.932 .276Q.944 .282 .9585 .282 V.859H.839Q.814 .859 .799 .877 L.716 .949Q.699 .9655 .680 .9655 H.320Q.301 .9655 .284 .949 L.201 .877Q.186 .859 .161 .859 H.0415V.141A.182 .121333 0 0 0 .247 .0345Z" />
      </clipPath>
      <linearGradient id="attack-steel"><stop offset="50%" stopColor="#b5e4fa" /><stop offset="50%" stopColor="#85b8ec" /></linearGradient>
      <linearGradient id="attack-gold"><stop offset="50%" stopColor="#ffd363" /><stop offset="50%" stopColor="#f7aa60" /></linearGradient>
    </defs>
  </svg>
}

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

function useImpact<T extends HTMLElement>(events: readonly GameEvent[], side: "player" | "enemy", id: string) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const hit = events.some(event => {
      if (event.type !== "damaged" && event.type !== "blocked") return false
      const target = event.target
      return target.side === side && (target.side === "player" ? target.hero === id : target.id === id)
    })
    if (!hit || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const animation = ref.current?.animate([
      { translate: "0 0", filter: "brightness(1)" },
      { translate: "-5px 4px", filter: "brightness(1.32)", offset: .22 },
      { translate: "4px 1px", filter: "brightness(1.08)", offset: .55 },
      { translate: "0 0", filter: "brightness(1)" },
    ], { duration: 310, easing: "ease-out" })
    return () => animation?.cancel()
  }, [events, side, id])
  return ref
}

function moveFoil(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse" || !matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return
  const card = event.currentTarget
  const box = card.getBoundingClientRect()
  const x = Math.min(100, Math.max(0, (event.clientX - box.left) * 100 / box.width))
  const y = Math.min(100, Math.max(0, (event.clientY - box.top) * 100 / box.height))
  card.style.setProperty("--pointer-x", `${x}%`)
  card.style.setProperty("--pointer-y", `${y}%`)
  card.style.setProperty("--tilt-x", `${(y - 50) / 3.5}deg`)
  card.style.setProperty("--tilt-y", `${(50 - x) / 3.5}deg`)
  card.style.setProperty("--background-x", `${37 + x * .26}%`)
  card.style.setProperty("--background-y", `${33 + y * .34}%`)
  card.style.setProperty("--foil-strength", "1")
}

function resetFoil(card: HTMLDivElement) {
  for (const prop of ["--pointer-x", "--pointer-y", "--tilt-x", "--tilt-y", "--background-x", "--background-y", "--foil-strength"]) {
    card.style.removeProperty(prop)
  }
}

const gems = ["mint", "violet", "blue", "rose"]

function HeroCard({ state, hero, busy, events, onAction, selectingAlly, targetable, detailsId, onHover, onHoverEnd, onFocusDetails }: {
  state: GameState; hero: Hero; busy: boolean; events: readonly GameEvent[];
  onAction: (hero: Hero) => void; selectingAlly: boolean; targetable: boolean; detailsId?: string;
  onHover: (hero: Hero) => void; onHoverEnd: () => void; onFocusDetails: (hero: Hero | null) => void
}) {
  const unit = state.player.units[hero]
  const active = hero === state.player.active
  const down = unit.hp <= 0
  const disabled = down || state.phase.kind === "finished"
  const ready = active && unit.bond === 4 && !down && (!state.trial || !trialBondReason(state))
  const switchCost = state.trial ? (state.trial.freeSwitchUsed ? 1 : 0) : null
  const action = disabled ? null : selectingAlly ? targetable ? "选为目标" : null
    : active ? ready ? "释放羁绊" : null : switchCost === null ? "换人" : switchCost ? "换人 1费" : "免费换人"
  const art = portraits[unit.spec.bondId]
  const cardRef = useImpact<HTMLDivElement>(events, "player", hero)
  const label = `${unit.spec.name}${down ? "，已倒下" : active ? "，出战中" : ""}，生命 ${unit.hp}，攻击力 ${unit.atk}，护盾 ${unit.block}，羁绊 ${unit.bond}/4${unit.breach ? "，破绽 " + unit.breach : ""}`

  function leaveCard(event: PointerEvent<HTMLDivElement>) {
    resetFoil(event.currentTarget)
    if (event.pointerType === "mouse") onHoverEnd()
  }

  return <div className={"unit char hero" + (active ? " active" : "") + (down ? " down" : "") +
    (ready ? " bond-ready" : "") + (targetable ? " ally-target" : "")}
    onPointerEnter={event => { if (event.pointerType === "mouse") onHover(hero) }}
    onPointerMove={moveFoil} onPointerLeave={leaveCard} onPointerCancel={leaveCard}>
    <div className="card-frame hero-tilt show-values" ref={cardRef} aria-hidden="true">
      <div className={"portrait" + (art ? "" : " portrait-fallback")}>
        <img src={art ?? pieces[hero].art} alt="" draggable={false} />
        <span className="hero-shine" aria-hidden="true" />
        <span className="hero-ridges" aria-hidden="true" />
      </div>
      <div className="rim" aria-hidden="true" />
      <div className="corner life" aria-hidden="true"><img className="icon" src={heart} alt="" /><span className="sample-value">{unit.hp}</span></div>
      <div className="corner bond" aria-hidden="true">
        <ul className="diamonds">{gems.map((gem, index) => {
          const lit = index < unit.bond
          return <li key={gem + (lit ? ":lit" : ":dim")} className={`gem ${gem}${lit ? " on" : ""}`} />
        })}</ul>
      </div>
      {unit.breach > 0 && <span className="hero-breach">破绽 {unit.breach}</span>}
      <div className="corner attack" aria-hidden="true"><span className="symbol sword">
        <svg viewBox="0 0 64 84" aria-hidden="true">
          <g stroke="var(--icon-outline)" strokeWidth="5.8" strokeLinejoin="round">
            <path d="M11 29H53V52Q53 58 49 63L35 79Q32 82 29 79L15 63Q11 58 11 52Z" fill="url(#attack-steel)" />
            <rect x="24" y="4" width="16" height="23" rx="6" fill="#ef936e" />
            <rect x="5" y="22" width="54" height="12" rx="5" fill="url(#attack-gold)" />
          </g>
        </svg>
        <span className="sample-value">{unit.atk}</span>
      </span></div>
      <div className="corner defense" aria-hidden="true"><span className="symbol shield" /><span className="sample-value">{unit.block}</span></div>
      <span className="unit-name">{unit.spec.name}</span>
    </div>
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

function FoeCard({ enemy, armed, preparing, events, onClick, state }: {
  enemy: Enemy; armed: boolean; preparing: boolean; events: readonly GameEvent[]; onClick: () => void; state: GameState
}) {
  const down = enemy.hp <= 0
  const trial = state.trial
  const move = trial ? bossMove(state) : null
  const hits = move?.hits.map((hit, index) => Math.max(0, hit - (index === 0 ? trial!.reduction : 0)))
  const intent = !trial || down ? intentOf(enemy) : trial.interrupted ? { text: move!.name + "已打断", tone: "breach" }
    : { text: move!.name + " · " + (move!.block ? move!.block + " 盾" : hits!.join("＋") + (move!.sweep ? " 全队" : "")),
      tone: move!.block ? "buff" : "atk" }
  const targetable = armed && !down
  const portrait = bossPortraits[enemy.id]
  const face = useImpact<HTMLButtonElement>(events, "enemy", enemy.id)
  return <div className="boss-zone">
    <button type="button" ref={face} className={"boss-card foe" + (down ? " down" : "") + (targetable ? " targetable" : "") +
      (preparing && !down && !enemy.stunned && !trial?.interrupted ? " preparing" + (intent.tone === "atk" ? " attack-motion" : "") : "")}
      disabled={!targetable} onClick={onClick}
      title={targetable ? "选择此目标" : enemy.name}
      aria-label={`${enemy.name}，生命 ${enemy.hp}/${enemy.maxHp}，${intent.text}，${trial ? "架势 " + trial.stance : "破绽 " + enemy.breach + " 层"}`}>
      {portrait ? <span className="boss-art" aria-hidden="true"><img src={portrait} alt="" draggable={false} /></span>
        : <span className="boss-emblem" aria-hidden="true"><BossEmblem id={enemy.id} /></span>}
      <span className="boss-caption">
        <strong>{enemy.name}</strong>
        <span className="boss-health">生命 <b>{enemy.hp}</b> / {enemy.maxHp}</span>
        <span className="boss-health-bar" aria-hidden="true"><i style={{ width: `${Math.max(0, enemy.hp / enemy.maxHp) * 100}%` }} /></span>
      </span>
    </button>
    <dl className="boss-status">
      <div><dt>行动预告</dt><dd className={"tone-" + intent.tone}>{intent.text}</dd></div>
      {trial ? <>
        <div><dt>第 {trial.phase} 阶段{trial.phase === 1 && enemy.hp <= 18 && !down ? " · 下轮转阶段" : ""}</dt>
          <dd>{trial.stance ? "架势 " + trial.stance : "护盾 " + (enemy.block ?? 0)}</dd></div>
      </> : <div><dt>破绽</dt><dd>{enemy.breach} 层</dd></div>}
    </dl>
  </div>
}

export function Battlefield({ state, events, armed, busy, preparing, onEnemyClick, onHeroAction, selectingAlly, allyTargets, latest }: {
  state: GameState; events: readonly GameEvent[]; armed: boolean; busy: boolean; preparing: boolean;
  onEnemyClick: (index: number) => void; onHeroAction: (hero: Hero) => void; latest: string
  selectingAlly: boolean; allyTargets: Hero[]
}) {
  const [hoveredHero, setHoveredHero] = useState<Hero | null>(null)
  const [focusedHero, setFocusedHero] = useState<Hero | null>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  const detailsId = useId()
  const inspectedHero = hoveredHero ?? focusedHero
  const action = preparing && state.enemies.find(enemy => enemy.hp > 0 && !enemy.stunned)

  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  function startInspection(hero: Hero) {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setHoveredHero(hero), 380)
  }

  function endInspection() {
    window.clearTimeout(hoverTimer.current)
    setHoveredHero(null)
  }

  return <div className="arena">
    <section className={"lane enemy" + (state.enemies.length === 1 ? "" : " enemy-multiple")} aria-label="敌方">
      {state.enemies.map((enemy, index) => <FoeCard key={enemy.id} enemy={enemy} state={state}
        armed={armed && !busy} preparing={preparing} events={events} onClick={() => onEnemyClick(index)} />)}
    </section>
    <div className="centerline">
      <span className="turn-action" role="status">{action ? action.name + (intentOf(action).tone === "atk" ? "出手" : "行动") : ""}</span>
      <span className="sr-only" aria-live="polite">{latest}</span>
      {state.trial && <span className="trial-mark" aria-live="polite">{state.trial.relayed ? "本回合已接印"
        : state.trial.mark ? state.player.units[state.trial.mark].spec.name + "留印" : "印槽空"}
        <small>{state.trial.freeSwitchUsed ? "再换位 1 费" : "首次换位免费"}</small></span>}
    </div>
    <section className="lane player" aria-label="我方小队" onKeyDown={event => {
      if (event.key !== "Escape") return
      endInspection()
      setFocusedHero(null)
    }}>
      {HERO_ORDER.map(hero => <HeroCard key={hero + state.player.units[hero].spec.bondId} state={state} hero={hero} busy={busy} events={events}
        onAction={onHeroAction} selectingAlly={selectingAlly} targetable={allyTargets.includes(hero)}
        detailsId={inspectedHero === hero ? detailsId : undefined} onHover={startInspection}
        onHoverEnd={endInspection} onFocusDetails={setFocusedHero} />)}
    </section>
    {inspectedHero && <HeroDetails key={inspectedHero} id={detailsId} state={state} hero={inspectedHero} />}
  </div>
}
