import { useState } from "react"
import type { FormEvent } from "react"
import { PRESETS, TRIAL_CARDS, TRIAL_HEROES } from "../cards/trial"
import type { PresetId } from "../cards/trial"
import { HERO_ORDER } from "../cards/roster"
import { pieces, portraits } from "../assets/visuals"
import type { TrialOptions } from "../engine/trial"
import type { GameState, TrialAction, TrialChoice } from "../engine/types"

export function TrialLobby({ start }: { start: (options: TrialOptions) => void }) {
  const [presetId, setPresetId] = useState<PresetId>("counter")
  const [active, setActive] = useState<TrialOptions["active"]>("甲")
  const [harder, setHarder] = useState(false)
  const preset = PRESETS.find(entry => entry.id === presetId)!
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    start({ preset: presetId, active, harder, lesson: false })
  }
  return <div className="app layout">
    <header className="masthead"><div className="wordmark"><i className="seal" aria-hidden="true" /><strong>合印</strong><span>首领讨伐</span></div></header>
    <main className="trial-lobby">
      <form className="trial-setup" onSubmit={submit}>
        <div className="trial-heading"><p>三人讨伐</p><h1>乱拳</h1><span>36 生命 · 两阶段 · 10 回合上限</span></div>
        <fieldset><legend>选择队伍</legend>
          <div className="trial-preset-list">
            {PRESETS.map(entry => <button key={entry.id} type="button" className="trial-tile" aria-pressed={presetId === entry.id}
              onClick={() => { setPresetId(entry.id); setActive("甲") }}>
              <b>{entry.name}</b><span>{entry.heroes.map(id => TRIAL_HEROES[id].name).join(" · ")}</span>
            </button>)}
          </div>
          <p className="trial-detail">{preset.description}</p>
        </fieldset>
        <fieldset><legend>选择开局出战角色</legend>
          <div className="lobby-roster">
            {preset.heroes.map((id, i) => {
              const role = TRIAL_HEROES[id]
              const seat = HERO_ORDER[i]
              const art = portraits[id]
              return <button key={id} type="button" className="trial-tile lobby-hero" data-role={id} aria-pressed={active === seat} onClick={() => setActive(seat)}>
                <img src={art ?? pieces[seat].art} alt="" className={art ? "" : "fallback"} />
                <span><b>{role.name}</b><small>{role.maxHp} 生命 · {role.atk} 攻击</small></span>
              </button>
            })}
          </div>
        </fieldset>
        <fieldset><legend>首领招式</legend>
          <div className="trial-preset-list">
            <button type="button" className="trial-tile" aria-pressed={!harder} onClick={() => setHarder(false)}>原版敌招</button>
            <button type="button" className="trial-tile" aria-pressed={harder} onClick={() => setHarder(true)}>加强敌招</button>
          </div>
        </fieldset>
        <div className="trial-launch"><button className="trial-primary" type="submit">开始讨伐</button>
          <button className="tool" type="button" onClick={() => start({ preset: "counter", active: "丙", harder: false, lesson: true })}>固定牌序教学</button></div>
      </form>
    </main>
  </div>
}

export function TrialChoices({ state, choice, dispatch }: { state: GameState; choice: TrialChoice; dispatch: (action: TrialAction) => void }) {
  const [selected, setSelected] = useState<number[]>([])
  const { hand, deck, discard } = state.player
  if (choice.kind === "bet") {
    const moves = deck.filter(id => TRIAL_CARDS[id].family === "move").length
    return <div className="trial-choice">
      <p>翻开牌顶并放到牌堆底。猜中加 3 伤害，猜错失去 2 生命。</p>
      <p>牌堆剩 {moves} 张招式、{deck.length - moves} 张战术。</p>
      {choice.revealed > 0 && <p>已看到的顶牌是「{TRIAL_CARDS[deck[0]].name}」</p>}
      <div className="trial-launch">
        <button className="tool" onClick={() => dispatch({ type: "wager", guess: null })}>稳拿 2 盾</button>
        <button className="tool" onClick={() => dispatch({ type: "wager", guess: "move" })}>押招式</button>
        <button className="tool" onClick={() => dispatch({ type: "wager", guess: "tactic" })}>押战术</button>
      </div>
    </div>
  }
  const isTop = choice.kind === "top"
  const multi = isTop || choice.kind === "mulligan"
  const cards = isTop ? deck.slice(0, choice.count) : choice.kind === "retrieve" ? discard : hand
  const complete = choice.kind === "mulligan" || (isTop ? selected.length === cards.length : selected.length === 1)
  const max = isTop ? cards.length : choice.kind === "mulligan" ? 2 : 1
  return <div className="trial-choice">
    <p>{choice.kind === "mulligan" ? "最多选择两张起手牌，选好后更换。"
      : isTop ? choice.take ? "按顺序点牌。第一张入手，其余按所选顺序放回牌顶。" : "按顺序点牌，第一张放在牌顶。"
      : choice.kind === "retrieve" ? "选择一张弃牌取回手中。"
      : "选择一张手牌放到牌堆" + (choice.to === "top" ? "顶。" : "底。")}</p>
    <div className="trial-option-list">{cards.map((id, index) => {
      const card = TRIAL_CARDS[id]
      const order = selected.indexOf(index)
      return <button key={index} className="trial-tile" aria-pressed={order >= 0}
        disabled={multi && order < 0 && selected.length === max}
        onClick={() => setSelected(order >= 0 ? selected.filter(i => i !== index)
          : multi ? [...selected, index] : [index])}>
        <b>{card.name}</b><span>{card.cost} 费 · {card.family === "move" ? "招式" : "战术"}{isTop && order >= 0 ? " · 第 " + (order + 1) + " 张" : ""}</span>
      </button>
    })}</div>
    <div className="trial-launch">
      <button className="trial-primary" disabled={!complete} onClick={() => dispatch({ type: "choose", indexes: selected })}>
        {choice.kind === "mulligan" ? selected.length ? "更换所选手牌" : "保留起手牌" : "确认"}
      </button>
      {isTop && <button className="tool" onClick={() => dispatch({ type: "choose", indexes: cards.map((_, i) => i) })}>按当前顺序</button>}
    </div>
  </div>
}
