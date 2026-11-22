import { pieces } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import type { Combatant, Enemy, GameState, Hero } from "../engine/types"

const FOE_EMOJI: Record<string, string> = { quan: "👊", nian: "🫧", yao: "💊" }

function intentOf(enemy: Enemy) {
  if (enemy.stunned) return { text: "眩晕", tone: "breach" }
  const intent = enemy.intents[enemy.cursor % enemy.intents.length]
  switch (intent.kind) {
    case "attack": return { text: "攻击", tone: "atk" }
    case "breach": return { text: "施加破绽", tone: "breach" }
    case "heal": return { text: "回复 " + intent.value, tone: "heal" }
    case "buff": return { text: "攻击 +" + intent.value, tone: "buff" }
  }
}

function CornerStats({ unit }: { unit: Combatant }) {
  return <>
    <span className="corner-stat attack-stat"><small>攻击</small><b>{unit.atk}</b></span>
    <span className="corner-stat health-stat"><small>生命</small><b key={unit.hp}>{unit.hp}</b></span>
  </>
}

function Status({ breach, block = 0 }: { breach: number; block?: number }) {
  if (breach === 0 && block === 0) return null
  return <span className="chips">
    {breach > 0 && <span className="chip breach">破绽 {breach}</span>}
    {block > 0 && <span className="chip block">护盾 {block}</span>}
  </span>
}

function HeroCard({ state, hero, onSwitch }: { state: GameState; hero: Hero; onSwitch: (h: Hero) => void }) {
  const unit = state.player.units[hero]
  const active = hero === state.player.active
  const down = unit.hp <= 0
  const canSwitch = !active && !down && state.phase.kind !== "finished"
  const status = down ? "已倒下" : active ? "出战" : canSwitch ? "换人" : ""
  return <button className={"char hero" + (active ? " active" : "") + (down ? " down" : "") +
    (!down && unit.bond === 3 ? " bond-ready" : "")}
    disabled={!canSwitch} onClick={() => onSwitch(hero)}
    title={status + "\n" + unit.spec.normalAttack.name + " · " + unit.spec.bondText}>
    <CornerStats unit={unit} />
    <div className="art"><img src={pieces[hero].art} alt="" /></div>
    <Status breach={unit.breach} block={unit.block} />
    <div className="foot">
      <div className="name-line"><b>{unit.spec.name}</b><span>{status}</span></div>
      <span className="hero-bond" aria-label={"羁绊 " + unit.bond + " / 3"}>
        <span className="bond-pips" aria-hidden="true">{[1, 2, 3].map(n =>
          <i key={n} className={n <= unit.bond ? "on" : ""} />)}</span>
        <b>{unit.bond}/3</b>
      </span>
    </div>
  </button>
}

function FoeCard({ enemy, armed, onClick }: { enemy: Enemy; armed: boolean; onClick: () => void }) {
  const down = enemy.hp <= 0
  const intent = intentOf(enemy)
  return <button className={"char foe" + (down ? " down" : "") + (armed && !down ? " targetable" : "")}
    disabled={down || !armed} title={down ? "已倒下" : armed ? "选择此目标" : enemy.name} onClick={onClick}>
    <CornerStats unit={enemy} />
    <div className="art"><span aria-hidden="true">{FOE_EMOJI[enemy.id] ?? "◆"}</span></div>
    {!down && <Status breach={enemy.breach} />}
    <div className="foot"><div className="name-line"><b>{enemy.name}</b></div>
      {!down && <span className={"intent tone-" + intent.tone}>{intent.text}</span>}
    </div>
  </button>
}

export function Battlefield({ state, armed, onEnemyClick, onSwitch, latest }: {
  state: GameState
  armed: boolean
  onEnemyClick: (index: number) => void
  onSwitch: (hero: Hero) => void
  latest: string
}) {
  return <>
    <section className="lane enemy" aria-label="敌方">
      {state.enemies.map((enemy, index) => <FoeCard key={enemy.id} enemy={enemy} armed={armed}
        onClick={() => onEnemyClick(index)} />)}
    </section>
    <div className="divider">
      <span className="round">第 {String(state.round).padStart(2, "0")} 回合</span>
      <span className="latest" aria-live="polite">{latest}</span>
    </div>
    <section className="lane player" aria-label="我方小队">
      {HERO_ORDER.map(hero => <HeroCard key={hero} state={state} hero={hero} onSwitch={onSwitch} />)}
    </section>
  </>
}
