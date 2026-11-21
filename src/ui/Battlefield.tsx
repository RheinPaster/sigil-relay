import { pieces } from "../assets/visuals"
import { HEROES, HERO_ORDER } from "../cards/roster"
import type { Enemy, GameState, Hero } from "../engine/types"

const FOE_EMOJI: Record<string, string> = { quan: "👊", nian: "🫧", yao: "💊" }

function intentOf(enemy: Enemy) {
  const intent = enemy.intents[enemy.cursor % enemy.intents.length]
  if (intent.kind === "attack") return { icon: "⚔", value: String(enemy.atk + intent.value), tone: "atk" }
  if (intent.kind === "mark") return { icon: "◈", value: intent.mark, tone: "mark" }
  if (intent.kind === "heal") return { icon: "✚", value: String(intent.value), tone: "heal" }
  return { icon: "↑", value: "+" + intent.value, tone: "buff" }
}

function Chips({ mark, weak }: { mark: string | null; weak: number }) {
  if (!mark && weak <= 0) return null
  return <div className="chips">
    {mark && <span className={"chip mark-" + mark}>{mark}</span>}
    {weak > 0 && <span className="chip weak">削弱</span>}
  </div>
}

function Foot({ name, hp, max }: { name: string; hp: number; max: number }) {
  return <div className="foot">
    <div className="row"><b>{name}</b><span>{hp}</span></div>
    <div className="hpbar"><i style={{ width: (hp / max) * 100 + "%" }} /></div>
  </div>
}

function HeroCard({ state, hero, onSwitch }: { state: GameState; hero: Hero; onSwitch: (h: Hero) => void }) {
  const unit = state.player.units[hero]
  const active = hero === state.player.active
  const down = unit.hp <= 0
  const canSwitch = !active && !down && state.player.ap >= 1
  return <button className={"char hero" + (active ? " active" : "") + (down ? " down" : "")}
    disabled={active || down}
    title={active ? "正在出战" : down ? "已倒下" : "花 1 费换入"}
    onClick={() => { if (canSwitch) onSwitch(hero) }}>
    <div className="art"><img src={pieces[hero].art} alt="" /></div>
    <Chips mark={unit.mark} weak={unit.weak} />
    <Foot name={hero + " · " + HEROES[hero].role} hp={unit.hp} max={unit.maxHp} />
  </button>
}

function FoeCard({ enemy, armed, onClick }: { enemy: Enemy; armed: string | null; onClick: () => void }) {
  const down = enemy.hp <= 0
  const intent = intentOf(enemy)
  return <button className={"char foe" + (down ? " down" : "") + (armed && !down ? " targetable" : "")}
    disabled={down}
    title={down ? "已倒下" : "对此目标出牌"}
    onClick={onClick}>
    <div className="art"><span aria-hidden="true">{FOE_EMOJI[enemy.id] ?? "◆"}</span></div>
    {!down && <span className={"intent tone-" + intent.tone}>{intent.icon} {intent.value}</span>}
    <Chips mark={enemy.mark} weak={enemy.weak} />
    <Foot name={enemy.name} hp={enemy.hp} max={enemy.maxHp} />
  </button>
}

export function Battlefield({ state, armed, onEnemyClick, onSwitch, latest }: {
  state: GameState
  armed: string | null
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
      {HERO_ORDER.map((hero: Hero) => <HeroCard key={hero} state={state} hero={hero} onSwitch={onSwitch} />)}
    </section>
  </>
}
