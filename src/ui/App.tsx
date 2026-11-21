import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { CARDS } from "../cards/catalog"
import { HEROES, HERO_ORDER } from "../cards/roster"
import { AP_PER_TURN } from "../engine/game"
import type { Action, GameState, Hero } from "../engine/types"
import { Battlefield } from "./Battlefield"
import { Hand } from "./Hand"
import "./style.css"

type Overlay = "guide" | "log" | { card: string } | null
type Props = { state: GameState; lines: readonly LogLineLike[]; dispatch: (action: Action) => void; restart: () => void }
type LogLineLike = { round: number; text: string; tone: string }

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === ref.current) close() }}>
    <div className="dialog-inner"><header><h2 id="dialog-title">{title}</h2>
      <button className="close-btn" aria-label="关闭" onClick={close}>×</button></header>{children}</div>
  </dialog>
}

export function PairGuide() {
  return <section className="pair-guide" aria-label="组合速查"><h3>组合速查</h3>
    <div className="pair-list">{([
      ["A", "B", "削弱", "目标下回合输出 −3"], ["A", "C", "直伤", "立即伤害 4"], ["B", "C", "恢复", "目标回复 4"],
    ] as const).map(([a, b, title, effect]) => <div className="pair" key={a + b} title={effect}>
      <span className={"mark-chip mark-" + a}>{a}</span><i>+</i><span className={"mark-chip mark-" + b}>{b}</span>
      <strong>{title}</strong><small>{effect}</small>
    </div>)}</div>
  </section>
}

export function App({ state, lines, dispatch, restart }: Props) {
  const [overlay, setOverlay] = useState<Overlay>(null)
  const close = () => setOverlay(null)
  const player = state.player
  const finished = state.phase.kind === "finished"
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)

  function playCard(cardId: string) {
    if (CARDS[cardId].aim !== "enemy") { dispatch({ type: "play", card: cardId }); return }
    if (alive.length === 1) { dispatch({ type: "play", card: cardId, target: alive[0].index }); return }
    setOverlay({ card: cardId })
  }

  const targetCard = overlay && typeof overlay === "object" ? CARDS[overlay.card] : null
  const latest = lines.at(-1)?.text ?? "对战开始"

  return <>
    <header className="masthead"><div className="mast-inner">
      <div className="wordmark"><span className="brand-mark" aria-hidden="true"><i /><i /></span><b>合印</b><span className="brand-mode">小队对战</span></div>
      <nav aria-label="对战工具"><button onClick={() => setOverlay("guide")}><span className="help-icon" aria-hidden="true">?</span>玩法</button>
        <button onClick={() => setOverlay("log")}><span aria-hidden="true">≡</span> 战报</button></nav>
    </div></header>
    <main>
      <div className="page-heading"><div className="heading-left"><h1>对战台</h1>
        <span className="turn-indicator"><i />{finished ? "对战结束" : "你的回合"}</span></div>
        <div className="round-counter"><span>回合</span><b>{String(state.round).padStart(2, "0")}</b></div>
      </div>

      <div className="play-grid">
        <Battlefield state={state} latest={latest} openLog={() => setOverlay("log")} />
        <aside className="command">
          {finished ? <div className="result"><span className="result-emblem" aria-hidden="true">◇</span>
            <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : "我方全灭"}</h2>
            <p>对战结束于第 {state.round} 回合。</p>
            <button className="end-button" onClick={() => { close(); restart() }}>再来一局 <span>↻</span></button>
            <button className="text-button" onClick={() => setOverlay("log")}>查看本局战报 ↗</button></div> :
          <>
            <div className="command-heading"><h2>行动区</h2><span className="ap-label">剩余费用</span>
              <div className="ap-pips" aria-hidden="true">{[1, 2, 3, 4].map(n => <i key={n} className={n <= player.ap ? "on" : ""} />)}</div>
              <b className="ap-value">{player.ap}<small> / {AP_PER_TURN}</small></b></div>
            <div className="action-grid">{HERO_ORDER.map((hero: Hero) => {
              const unit = player.units[hero]
              const down = unit.hp <= 0
              const active = hero === player.active
              const disabled = down || active || player.ap < 1
              return <button className="move-button" key={hero} disabled={disabled}
                title={active ? "正在出战" : down ? "已倒下" : "花 1 费换入"}
                onClick={() => dispatch({ type: "switch", to: hero })}>
                <span className="move-top"><b className="move-glyph" aria-hidden="true">⇄</b><small>1 费</small></span>
                <strong>{hero} · {HEROES[hero].role}</strong>
                <span className="move-desc">{down ? "已倒下" : active ? "出战中" : unit.hp + " / " + unit.maxHp}</span>
              </button>
            })}</div>
            <button className="end-button" onClick={() => dispatch({ type: "end" })}>
              <strong>结束回合</strong><small>0 费</small><span aria-hidden="true">→</span>
            </button>
          </>}
        </aside>
      </div>

      <PairGuide />
      <Hand state={state} play={playCard} />
    </main>

    {targetCard && <Dialog title={"选择「" + targetCard.name + "」的目标"} close={close}>
      <div className="choice-list">{alive.map(({ enemy, index }) => <button key={enemy.id}
        onClick={() => { close(); dispatch({ type: "play", card: targetCard.id, target: index }) }}>
        <strong>{enemy.name}</strong>
        <small>{enemy.hp} / {enemy.maxHp} 生命{enemy.mark ? " · 状态 " + enemy.mark : ""}</small>
        <span aria-hidden="true">→</span></button>)}</div>
    </Dialog>}

    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>打倒场上三只怪即可获胜。每回合 4 点费用，出牌花费用，换人花 1 费。</p>
      <p>所有伤害和状态都来自手牌。<b>角色专属牌只有该角色出战时才能打</b>。</p>
      <PairGuide /><p>同一目标身上两个不同状态立即配对并消耗。单个状态保留到目标下个回合结束，同名刷新。</p>
      <p>起手 5 张，每回合抽 2 张，手牌上限 8，牌库不洗回——每张牌一局只能打一次。</p></div></Dialog>}

    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
  </>
}
