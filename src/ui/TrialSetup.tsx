import { useState } from "react"
import type { CSSProperties, FormEvent } from "react"
import { isTrialLineup, PRESETS, TRIAL_CARDS, TRIAL_HEROES, TRIAL_SPECIALTIES } from "../cards/trial"
import type { PresetId, Role } from "../cards/trial"
import { HERO_ORDER } from "../cards/roster"
import { pieces, portraits, trialHandArt } from "../assets/visuals"
import { TRIAL_BOSS } from "../engine/trial"
import type { TrialOptions } from "../engine/trial"
import type { GameState, TrialAction, TrialChoice } from "../engine/types"
import { CardFace } from "./Hand"
import { CardDefinitions, HeroCardFace, moveFoil, resetFoil } from "./HeroCardFace"
import { TrialPortrait } from "./TrialPortrait"
import "./trialLobby.css"

const roleBriefs = {
  senos: ["爆发", "接印强化首段伤害，适合在首领露出破绽时抢伤。", "#f0bb80"],
  novelle: ["打断", "接印额外削减架势，擅长拦下首领的蓄力招。", "#bbc5f4"],
  seranya: ["治疗", "用花信保护队友，接印时还能救治血量比例最低的队员。", "#f7bac0"],
  andrei: ["押注", "调换牌库顶，为接印押注和后续抽牌做准备。", "#bed8ba"],
  cahir: ["收割", "对半血目标追击，接印时还能为自己回血。", "#f6a3a0"],
  kaz: ["破盾", "优先拆掉敌方护盾，接印也能帮助削减架势。", "#f0c79b"],
  joseph: ["防护", "接印给自己护盾，羁绊技可以护住队友并让其出战。", "#acccf0"],
  king: ["调度", "接印换出更合用的牌，羁绊技还能查看并调整牌顶。", "#ebcf9b"],
} as const satisfies Record<Role, readonly [string, string, string]>

export function TrialLobby({ start, initialTeam }: { start: (options: TrialOptions) => void; initialTeam?: TrialOptions }) {
  const [presetId, setPresetId] = useState<PresetId>(initialTeam?.preset ?? "counter")
  const preset = PRESETS.find(entry => entry.id === presetId)!
  const [lineup, setLineup] = useState<Role[]>(() => [...(initialTeam?.lineup ?? preset.heroes)])
  const [leader, setLeader] = useState<Role | null>(() => lineup[initialTeam ? HERO_ORDER.indexOf(initialTeam.active) : 0])
  const [focus, setFocus] = useState<Role>(() => leader ?? "senos")
  const [harder, setHarder] = useState(initialTeam?.harder ?? false)
  const [replacing, setReplacing] = useState(false)
  const role = TRIAL_HEROES[focus]
  const [position, brief, accent] = roleBriefs[focus]
  const onTeam = lineup.includes(focus)
  const ready = isTrialLineup(lineup)

  function applyPreset(id: PresetId) {
    const team = PRESETS.find(entry => entry.id === id)!.heroes
    setPresetId(id)
    setLineup([...team])
    setLeader(team[0])
    setFocus(team[0])
    setReplacing(false)
  }

  function editTeam() {
    if (onTeam) {
      const remaining = lineup.filter(id => id !== focus)
      setLineup(remaining)
      if (leader === focus) setLeader(remaining[0] ?? null)
    } else if (ready) {
      setReplacing(!replacing)
    } else {
      setLineup([...lineup, focus])
      if (!leader) setLeader(focus)
    }
  }

  function pickSeat(id: Role) {
    if (replacing) {
      setLineup(lineup.map(entry => entry === id ? focus : entry))
      if (leader === id) setLeader(focus)
      setReplacing(false)
    } else {
      setLeader(id)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || replacing) return
    const index = leader ? lineup.indexOf(leader) : 0
    start({ preset: presetId, lineup, active: HERO_ORDER[Math.max(0, index)], harder, lesson: false })
  }

  return <main className="trial-lobby draft-screen">
    <CardDefinitions />
    <div className="draft-shell">
      <header className="draft-mast">
        <div className="wordmark"><i className="seal" aria-hidden="true" /><strong>合印</strong><span>烬鳞讨伐</span></div>
        <span className="draft-boss">首领 <b>{TRIAL_BOSS.name}</b></span>
      </header>
      <form className="draft-layout" onSubmit={submit}>
        <section className="draft-feature" aria-label="角色预览" data-role={focus} style={{ "--draft-accent": accent } as CSSProperties}>
          <TrialPortrait key={focus} role={focus} name={role.name} position={position} brief={brief} />
          <div className="draft-feature-info">
            <div className="draft-stats"><span>生命 <b>{role.maxHp}</b></span><span>攻击 <b>{role.atk}</b></span></div>
            <div className="draft-special"><span>专属牌</span><b>{TRIAL_SPECIALTIES[focus].name} × 2</b></div>
            <details className="draft-skills"><summary>接印与羁绊技</summary>
              <p><b>接印</b> {role.relayText}</p><p><b>{role.skillName}</b> {role.bondText}</p>
            </details>
          </div>
        </section>
        <section className="draft-controls" aria-label="编队">
          <div className="draft-heading"><h1>编成小队</h1><p>从 8 名角色中选择 3 人，再指定首发。</p></div>
          <div className="draft-roster" role="group" aria-label="可选角色">
            {(Object.keys(roleBriefs) as Role[]).map(id => {
              const picked = lineup.includes(id)
              const { name, maxHp, atk } = TRIAL_HEROES[id]
              return <button key={id} type="button" className="draft-tile" data-role={id} data-picked={picked} aria-pressed={id === focus}
                aria-label={`${name}，${roleBriefs[id][0]}${id === leader ? "，首发" : picked ? "，已入队" : ""}`}
                onPointerMove={moveFoil} onPointerLeave={event => resetFoil(event.currentTarget)}
                onPointerCancel={event => resetFoil(event.currentTarget)}
                onClick={() => { setFocus(id); setReplacing(false) }}>
                <HeroCardFace name={name} art={portraits[id] ?? pieces.甲.art} fallback={!portraits[id]}
                  hp={maxHp} maxHp={maxHp} atk={atk} block={0} bond={0} />
                {picked && <span className="draft-tile-mark" aria-hidden="true">{id === leader ? "首发" : "✓"}</span>}
              </button>
            })}
          </div>
          <div className="draft-edit"><span><b>{role.name}</b> <small>{position}</small></span>
            <button className="draft-button" type="button" onClick={editTeam}>
              {onTeam ? "移出队伍" : replacing ? "取消替换" : ready ? "替换队员" : "加入队伍"}
            </button>
          </div>
          <div className="draft-team">
            <div className="draft-team-heading"><h2>出战小队 <small aria-live="polite">{lineup.length} / 3</small></h2>
              <button className="draft-link" type="button" disabled={!lineup.length} onClick={() => {
                setLineup([]); setLeader(null); setReplacing(false)
              }}>清空</button></div>
            <div className="draft-slots" role="group" aria-label={replacing ? "选择要替换的队员" : "选择首发"}>
              {HERO_ORDER.map((seat, index) => {
                const id = lineup[index]
                if (!id) return <div key={seat} className="draft-slot draft-slot-empty">空席</div>
                const name = TRIAL_HEROES[id].name
                return <button key={seat} type="button" className="draft-slot" data-replace={replacing}
                  aria-pressed={!replacing && leader === id} aria-label={replacing ? `替换${name}` : `设${name}为首发`}
                  onClick={() => pickSeat(id)}>
                  <img src={portraits[id] ?? pieces.甲.art} alt="" />
                  <span><b>{name}</b><small>{replacing ? "替换此位" : id === leader ? "首发" : "待命"}</small></span>
                </button>
              })}
            </div>
            <p className="draft-lineup-hint" role="status">{replacing ? `点一名队员，将其替换为${role.name}。`
              : ready ? `点队员设为首发 · ${preset.name}公共牌 12 张 · 专属牌 6 张` : "选满 3 人后自动配牌，每人 2 张专属牌。"}</p>
          </div>
          <div className="draft-presets" role="group" aria-label="推荐预设">
            <span>预设</span>{PRESETS.map(entry => <button key={entry.id} type="button" className="draft-button"
              title={entry.description} aria-pressed={lineup.length === 3 && entry.id === presetId && entry.heroes.every((id, i) => id === lineup[i])}
              onClick={() => applyPreset(entry.id)}>{entry.name}</button>)}
          </div>
          <footer className="draft-footer">
            <label className="draft-difficulty">难度<select value={harder ? "hard" : "normal"} onChange={event => setHarder(event.target.value === "hard")}>
              <option value="normal">原版</option><option value="hard">加强</option>
            </select></label>
            <button className="draft-link draft-tutorial" type="button"
              onClick={() => start({ preset: "counter", active: "丙", harder: false, lesson: true })}>固定牌序教学</button>
            <button className="trial-primary draft-launch" type="submit" disabled={!ready || replacing}>开始讨伐</button>
          </footer>
        </section>
      </form>
    </div>
  </main>
}

export function TrialChoices({ state, choice, dispatch }: {
  state: GameState; choice: Exclude<TrialChoice, { kind: "mulligan" }>; dispatch: (action: TrialAction) => void
}) {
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
  const cards = isTop ? deck.slice(0, choice.count) : choice.kind === "retrieve" ? discard : hand
  const complete = isTop ? selected.length === cards.length : selected.length === 1
  return <div className="trial-choice">
    <p>{isTop ? choice.take ? "按顺序点牌。第一张入手，其余按所选顺序放回牌顶。" : "按顺序点牌，第一张放在牌顶。"
      : choice.kind === "retrieve" ? "选择一张弃牌取回手中。"
      : "选择一张手牌放到牌堆" + (choice.to === "top" ? "顶。" : "底。")}</p>
    <div className="trial-card-list">{cards.map((id, index) => {
      const card = TRIAL_CARDS[id]
      const order = selected.indexOf(index)
      const owner = card.owner ? TRIAL_HEROES[card.owner].name : undefined
      return <button key={index} type="button" className="hand-card" aria-pressed={order >= 0}
        aria-label={`${card.name}，${card.cost} 费${owner ? `，${owner}专属` : ""}${isTop && order >= 0 ? `，第 ${order + 1} 张` : ""}`}
        title={card.text}
        onClick={() => setSelected(order >= 0 ? selected.filter(i => i !== index)
          : isTop ? [...selected, index] : [index])}>
        <CardFace info={{ display: card, art: trialHandArt[id], owner }} />
        {isTop && order >= 0 && <span className="choice-order" aria-hidden="true">{order + 1}</span>}
      </button>
    })}</div>
    <div className="trial-launch">
      <button className="trial-primary" disabled={!complete} onClick={() => dispatch({ type: "choose", indexes: selected })}>
        确认
      </button>
      {isTop && <button className="tool" onClick={() => dispatch({ type: "choose", indexes: cards.map((_, i) => i) })}>按当前顺序</button>}
    </div>
  </div>
}
