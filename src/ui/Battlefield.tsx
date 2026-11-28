import { useEffect, useRef } from "react"
import type { PointerEvent } from "react"
import heart from "../assets/card-heart.png"
import { pieces, portraits } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { TRIAL_HEROES } from "../cards/trial"
import { bossMove, trialBondReason } from "../engine/trial"
import type { Enemy, GameEvent, GameState, Hero } from "../engine/types"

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
  card.style.setProperty("--pointer-x", (event.clientX - box.left) * 100 / box.width + "%")
  card.style.setProperty("--pointer-y", (event.clientY - box.top) * 100 / box.height + "%")
}

function resetFoil(event: PointerEvent<HTMLDivElement>) {
  event.currentTarget.style.removeProperty("--pointer-x")
  event.currentTarget.style.removeProperty("--pointer-y")
}

const gems = ["mint", "violet", "blue", "rose"]

function HeroCard({ state, hero, busy, events, onSwitch, onBond, onPick, targetable }: {
  state: GameState; hero: Hero; busy: boolean; events: readonly GameEvent[];
  onSwitch: (h: Hero) => void; onBond: () => void; onPick?: (h: Hero) => void; targetable: boolean
}) {
  const unit = state.player.units[hero]
  const active = hero === state.player.active
  const down = unit.hp <= 0
  const disabled = down || state.phase.kind === "finished"
  const ready = active && unit.bond === 4 && !down && (!state.trial || !trialBondReason(state))
  const switchCost = state.trial ? (state.trial.freeSwitchUsed ? 1 : 0) : null
  const status = down ? "已倒下" : targetable ? "可选队员" : active ? "出战" : switchCost === null ? "换人" : switchCost ? "换人 1 费" : "免费换人"
  const art = portraits[unit.spec.bondId]
  const role = state.trial ? TRIAL_HEROES[unit.spec.bondId] : null
  const face = useImpact<HTMLDivElement>(events, "player", hero)
  const label = `${unit.spec.name}，${status}，生命 ${unit.hp}，攻击力 ${unit.atk}，护盾 ${unit.block}，羁绊 ${unit.bond}/4${unit.breach ? "，破绽 " + unit.breach : ""}`
  return <button type="button" className={"unit char hero" + (active ? " active" : "") + (down ? " down" : "") +
    (ready ? " bond-ready" : "") + (targetable ? " ally-target" : "")}
    disabled={disabled}
    aria-disabled={!disabled && (busy || (active && !ready && !targetable)) ? true : undefined}
    aria-pressed={active} aria-label={label + (ready ? "，羁绊技就绪，点击释放" : "")}
    title={label + "\n" + (role ? role.skillName + " · " + role.bondText + "\n接印 · " + role.relayText
      : unit.spec.normalAttack.name + " · " + unit.spec.bondText) + (ready ? "\n点击释放羁绊技" : "")}
    onClick={() => {
      if (busy) return
      if (onPick) { onPick(hero); return }
      if (!active) onSwitch(hero)
      else if (ready) onBond()
    }}>
    <div className="card-frame show-values" ref={face} onPointerMove={moveFoil} onPointerLeave={resetFoil} onPointerCancel={resetFoil}>
      <div className={"portrait" + (art ? "" : " portrait-fallback")}><img src={art ?? pieces[hero].art} alt="" /></div>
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
  </button>
}

function BossEmblem({ id }: { id: string }) {
  if (id !== "quan") return <span className="boss-mark">{id === "nian" ? "念" : id === "yao" ? "药" : "印"}</span>
  return <svg viewBox="0 0 192 148" width="192" height="148">
    <path d="M63 130V111L48 95Q43 89 43 82V57Q43 49 51 46L57 44V31Q57 22 66 21L84 20Q89 20 93 23L97 17Q100 12 106 13L122 16Q128 17 130 23L135 23Q142 23 146 30L151 43L155 46Q161 52 159 61L150 94Q147 101 139 110V130Z" fill="#bd8357" stroke="#33201c" strokeWidth="6" strokeLinejoin="round" />
    <path d="M66 26L82 25Q87 25 89 28L88 57L74 61L61 55V33Q61 28 66 26ZM104 18L120 21Q126 22 127 28L123 55L94 58L97 25Q99 20 104 18ZM134 29Q140 29 143 35L151 54L143 68L127 57Z" fill="#edd09e" />
    <path d="M46 58Q53 48 63 49L100 55Q110 58 109 65Q107 73 96 74L76 73L66 83L50 87M75 74L90 88L89 98M121 72L112 87M62 108Q100 118 140 109M64 126H139" fill="none" stroke="#654035" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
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
  const face = useImpact<HTMLButtonElement>(events, "enemy", enemy.id)
  return <div className="boss-zone">
    <button type="button" ref={face} className={"boss-card foe" + (down ? " down" : "") + (targetable ? " targetable" : "") +
      (preparing && !down && !enemy.stunned && !trial?.interrupted ? " preparing" + (intent.tone === "atk" ? " attack-motion" : "") : "")}
      disabled={!targetable} onClick={onClick}
      title={targetable ? "选择此目标" : enemy.name}
      aria-label={`${enemy.name}，生命 ${enemy.hp}/${enemy.maxHp}，${intent.text}，${trial ? "架势 " + trial.stance : "破绽 " + enemy.breach + " 层"}`}>
      <span className="boss-emblem" aria-hidden="true"><BossEmblem id={enemy.id} /></span>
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

export function Battlefield({ state, events, armed, busy, preparing, onEnemyClick, onSwitch, onBond, onHeroClick, allyTargets, latest }: {
  state: GameState; events: readonly GameEvent[]; armed: boolean; busy: boolean; preparing: boolean;
  onEnemyClick: (index: number) => void; onSwitch: (hero: Hero) => void; onBond: () => void; latest: string
  onHeroClick?: (hero: Hero) => void; allyTargets: Hero[]
}) {
  const action = preparing && state.enemies.find(enemy => enemy.hp > 0 && !enemy.stunned)
  return <div className="arena">
    <section className={"lane enemy" + (state.enemies.length === 1 ? "" : " enemy-multiple")} aria-label="敌方">
      {state.enemies.map((enemy, index) => <FoeCard key={enemy.id} enemy={enemy} state={state}
        armed={armed && !busy} preparing={preparing} events={events} onClick={() => onEnemyClick(index)} />)}
    </section>
    <div className="centerline">
      <div key={state.round} className="round-stamp" aria-live="polite"><span>回合</span><b>{String(state.round).padStart(2, "0")}</b></div>
      <span className="turn-action" role="status">{action ? action.name + (intentOf(action).tone === "atk" ? "出手" : "行动") : ""}</span>
      <span className="sr-only" aria-live="polite">{latest}</span>
      {state.trial && <span className="trial-mark" aria-live="polite">{state.trial.relayed ? "本回合已接印"
        : state.trial.mark ? state.player.units[state.trial.mark].spec.name + "留印" : "印槽空"}
        <small>{state.trial.freeSwitchUsed ? "再换位 1 费" : "首次换位免费"}</small></span>}
    </div>
    <section className="lane player" aria-label="我方小队">
      {HERO_ORDER.map(hero => <HeroCard key={hero} state={state} hero={hero} busy={busy} events={events}
        onSwitch={onSwitch} onBond={onBond} onPick={onHeroClick} targetable={allyTargets.includes(hero)} />)}
    </section>
  </div>
}
