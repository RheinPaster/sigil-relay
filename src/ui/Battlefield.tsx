import { pieces } from "../assets/visuals"
import { HEROES, HERO_ORDER } from "../cards/roster"
import type { Enemy, GameState, Hero } from "../engine/types"

const FOE_EMOJI: Record<string, string> = { quan: "👊", nian: "🫧", yao: "💊" }

function intentText(enemy: Enemy): string {
  const intent = enemy.intents[enemy.cursor % enemy.intents.length]
  if (intent.kind === "attack") return "攻击 " + (enemy.atk + intent.value)
  if (intent.kind === "mark") return "施加 " + intent.mark
  if (intent.kind === "heal") return "治疗 " + intent.value
  return "强化 +" + intent.value
}

function Marks({ mark, weak }: { mark: string | null; weak: number }) {
  if (!mark && weak <= 0) return null
  return <span className="marks-inline">
    {mark && <span className={"mark-chip mark-" + mark}>{mark}</span>}
    {weak > 0 && <span className="weak-chip">削弱</span>}
  </span>
}

function PlayerSquad({ state }: { state: GameState }) {
  const player = state.player
  const hero = player.active
  const unit = player.units[hero]
  return <section className="squad mine" aria-label="我方小队">
    <div className="squad-label"><span className="side-dot" />我方小队</div>
    <div className="piece-stage">
      <div className="stage-rings" />
      <img className="piece-art" src={pieces[hero].art} alt="" />
      <div className="unit-marks"><Marks mark={unit.mark} weak={unit.weak} /></div>
    </div>
    <div className="unit-detail">
      <div className="unit-heading"><strong>{hero}<span> · </span>{HEROES[hero].role}</strong><small>出战</small></div>
      <div className="unit-meters">
        <div className="hp-line">
          <span className="hp-track"><i style={{ width: (unit.hp / unit.maxHp) * 100 + "%" }} /></span>
          <span className="hp-number" aria-label="当前生命">{unit.hp}<span> / {unit.maxHp}</span></span>
        </div>
      </div>
    </div>
    <div className="reserves" aria-label="替补队列">
      {HERO_ORDER.filter(h => h !== hero).map((h: Hero) => {
        const other = player.units[h]
        return <div className={"reserve" + (other.hp === 0 ? " down" : "")} key={h}
          title={h + " · " + HEROES[h].role}>
          <img src={pieces[h].art} alt="" /><span><b>{h} · {HEROES[h].role}</b>
            <small>{other.hp === 0 ? "已倒下" : other.hp + " / " + other.maxHp}</small></span>
          {other.mark && <i className={"reserve-mark mark-" + other.mark}>{other.mark}</i>}
        </div>
      })}
    </div>
  </section>
}

function Foes({ state }: { state: GameState }) {
  return <section className="squad rival" aria-label="敌方">
    <div className="squad-label"><span className="side-dot" />敌方场上的怪</div>
    <div className="foe-list">
      {state.enemies.map((enemy, index) => {
        const down = enemy.hp <= 0
        return <div className={"foe" + (down ? " down" : "")} key={enemy.id}>
          <div className="foe-head">
            <span className="foe-emoji" aria-hidden="true">{FOE_EMOJI[enemy.id] ?? "◆"}</span>
            <div>
              <b className="foe-name">{enemy.name}</b>
              <small className="foe-index">#{index + 1}{down ? " · 已倒下" : ""}</small>
            </div>
            <Marks mark={enemy.mark} weak={enemy.weak} />
          </div>
          <div className="hp-line">
            <span className="hp-track"><i style={{ width: (enemy.hp / enemy.maxHp) * 100 + "%" }} /></span>
            <span className="hp-number">{enemy.hp}<span> / {enemy.maxHp}</span></span>
          </div>
          {!down && <div className="intent">下回合：{intentText(enemy)}</div>}
        </div>
      })}
    </div>
  </section>
}

export function Battlefield({ state, latest, openLog }: { state: GameState; latest: string; openLog: () => void }) {
  return <div className="arena">
    <div className="arena-surface">
      <div className="arena-cross" aria-hidden="true">×</div>
      <PlayerSquad state={state} />
      <div className="versus" aria-hidden="true"><span>VS</span></div>
      <Foes state={state} />
    </div>
    <div className="arena-foot"><span className="feed-icon" aria-hidden="true">≋</span>
      <span className="latest-event" aria-live="polite">{latest}</span>
      <button className="text-button" onClick={openLog}>完整战报 <span aria-hidden="true">↗</span></button>
    </div>
  </div>
}
