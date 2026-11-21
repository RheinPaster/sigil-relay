import { pieces } from "../assets/visuals"
import type { GameState, Hero, Side } from "../engine/types"

function ChargePips({ value }: { value: number }) {
  return <span className="charge-pips" aria-label={"充能 " + value + " / 3"}>
    {[1, 2, 3].map(i => <i key={i} className={i <= value ? "lit" : ""} />)}
  </span>
}

function Squad({ state, side }: { state: GameState; side: Side }) {
  const team = state.teams[side]
  const hero = team.active
  const own = side === "player"
  const unit = hero ? team.units[hero] : null
  const heroes = Object.keys(state.heroes) as Hero[]
  return <section className={"squad " + (own ? "mine" : "rival")} aria-label={own ? "我方小队" : "对手小队"}>
    <div className="squad-label"><span className="side-dot" />{own ? "我方小队" : "对手小队"}
      {!own && <small className="enemy-resources">手牌 {team.hand.length} · {team.ap} 费</small>}
    </div>
    {hero && unit ? <>
      <div className="piece-stage">
        <div className="stage-rings" />
        <img key={hero} className="piece-art" src={pieces[hero].art} alt="" />
        <div className="unit-marks">
          {unit.mark && <span className={"mark-chip mark-" + unit.mark.kind} title="原料标记">{unit.mark.kind}</span>}
          {unit.weak.some(b => b.left > 0) && <span className="weak-chip">削弱</span>}
        </div>
      </div>
      <div className="unit-detail">
        <div className="unit-heading"><strong>{hero}<span> · </span>{pieces[hero].role}</strong><small>出战</small></div>
        <div className="unit-meters">
          <div className="hp-line"><span className="hp-track"><i style={{ width: unit.hp / state.heroes[hero].maxHp * 100 + "%" }} /></span>
            <span className="hp-number" aria-label="当前生命">{unit.hp}<span> / {state.heroes[hero].maxHp}</span></span>
          </div>
          <ChargePips value={unit.charge} />
        </div>
      </div>
    </> : <div className="empty-piece">小队全灭</div>}
    <div className="reserves" aria-label="替补队列">
      {heroes.filter(h => h !== hero).map(h => <div className={"reserve" + (team.units[h].hp === 0 ? " down" : "")} key={h}
        title={h + " · " + pieces[h].role + "，充能 " + team.units[h].charge}>
        <img src={pieces[h].art} alt="" /><span><b>{h} · {pieces[h].role}</b>
          <small>{team.units[h].hp === 0 ? "已倒下" : team.units[h].hp + " / " + state.heroes[h].maxHp}
            {team.units[h].hp > 0 && team.units[h].charge > 0 && <em aria-label={"充能 " + team.units[h].charge}>ϟ{team.units[h].charge}</em>}
          </small></span>
        {team.units[h].mark && <i className={"reserve-mark mark-" + team.units[h].mark.kind}>{team.units[h].mark.kind}</i>}
      </div>)}
    </div>
  </section>
}

export function Battlefield({ state, latest, openLog }: { state: GameState; latest: string; openLog: () => void }) {
  return <div className="arena">
    <div className="arena-surface">
      <div className="arena-cross" aria-hidden="true">×</div>
      <Squad state={state} side="player" />
      <div className="versus" aria-hidden="true"><span>VS</span></div>
      <Squad state={state} side="opponent" />
    </div>
    <div className="arena-foot"><span className="feed-icon" aria-hidden="true">≋</span>
      <span className="latest-event" aria-live="polite">{latest}</span>
      <button className="text-button" onClick={openLog}>完整战报 <span aria-hidden="true">↗</span></button>
    </div>
  </div>
}
