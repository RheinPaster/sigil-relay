import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { CARDS } from "../cards/catalog"
import { AP_PER_TURN } from "../engine/game"
import type { Action, GameState } from "../engine/types"
import { Battlefield } from "./Battlefield"
import { Hand } from "./Hand"
import "./style.css"

type Overlay = "guide" | "log" | null
type LogLine = { round: number; text: string; tone: string }
type Props = { state: GameState; lines: readonly LogLine[]; dispatch: (action: Action) => void; restart: () => void }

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
  return <section className="pair-guide" aria-label="组合速查"><h3>状态组合</h3>
    <div className="pair-list">{([
      ["A", "B", "削弱", "目标下回合输出 −3"], ["A", "C", "直伤", "立即伤害 4"], ["B", "C", "恢复", "目标回复 4"],
    ] as const).map(([a, b, title, effect]) => <div className="pair" key={a + b} title={effect}>
      <span className={"chip mark-" + a}>{a}</span><i>+</i><span className={"chip mark-" + b}>{b}</span>
      <strong>{title}</strong><small>{effect}</small>
    </div>)}</div>
  </section>
}

export function App({ state, lines, dispatch, restart }: Props) {
  const [armed, setArmed] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const close = () => setOverlay(null)
  const player = state.player
  const finished = state.phase.kind === "finished"
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)

  function pickCard(id: string) {
    if (finished) return
    const card = CARDS[id]
    if (card.aim !== "enemy") { setArmed(null); dispatch({ type: "play", card: id }); return }
    if (alive.length === 1) { setArmed(null); dispatch({ type: "play", card: id, target: alive[0].index }); return }
    setArmed(armed === id ? null : id)
  }

  function pickEnemy(index: number) {
    if (!armed || finished) return
    dispatch({ type: "play", card: armed, target: index })
    setArmed(null)
  }

  const latest = lines.at(-1)?.text ?? "对战开始"

  return <div className="app">
    <header className="topbar">
      <div className="brand"><b>合印</b><span>小队对战</span></div>
      <nav className="topnav">
        <button onClick={() => setOverlay("guide")}><span aria-hidden="true">?</span> 玩法</button>
        <button onClick={() => setOverlay("log")}><span aria-hidden="true">≡</span> 战报</button>
      </nav>
    </header>

    <main className="board">
      <Battlefield state={state} armed={armed} onEnemyClick={pickEnemy}
        onSwitch={hero => dispatch({ type: "switch", to: hero })} latest={latest} />

      {finished ? <div className="result">
        <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : "我方全灭"}</h2>
        <p>对战结束于第 {state.round} 回合</p>
        <div className="result-actions">
          <button className="end" onClick={restart}>再来一局</button>
          <button className="ghost" onClick={() => setOverlay("log")}>查看战报</button>
        </div>
      </div> : <div className="hud">
        <div className="ap"><span>费用</span><b>{player.ap}</b><small>/{AP_PER_TURN}</small>
          <i className="pips" aria-hidden="true">{[1, 2, 3, 4].map(n => <em key={n} className={n <= player.ap ? "on" : ""} />)}</i></div>
        <button className="end" onClick={() => { setArmed(null); dispatch({ type: "end" }) }}>结束回合 <span aria-hidden="true">→</span></button>
      </div>}

      {armed && <div className="hint" role="status">已选中「{CARDS[armed].name}」，点一只怪出牌
        <button onClick={() => setArmed(null)}>取消</button></div>}

      <Hand state={state} armed={armed} play={pickCard} />
    </main>

    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>打倒场上三只怪即可获胜。每回合 4 点费用，出牌花费用，换人花 1 费。</p>
      <p>所有伤害和状态都来自手牌。<b>角色专属牌只有该角色出战时才能打。</b></p>
      <PairGuide />
      <p>同一目标身上两个不同状态立即配对并消耗。单个状态保留到目标下个回合结束，同名刷新。</p>
      <p>起手 5 张，每回合抽 2 张，手牌上限 8，牌库不洗回——每张牌一局只能打一次。</p></div></Dialog>}

    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
  </div>
}
