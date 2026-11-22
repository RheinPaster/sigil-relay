import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { AP_LIMIT, AP_PER_TURN, bondStatus, handStatus } from "../engine/game"
import type { Action, GameState } from "../engine/types"
import { Battlefield } from "./Battlefield"
import { Hand } from "./Hand"
import { reasonText } from "./presentation"
import "./style.css"

type Overlay = "guide" | "log" | null
type LogLine = { round: number; text: string; tone: string }
type Props = { state: GameState; lines: readonly LogLine[]; dispatch: (action: Action) => void; restart: () => void }
type TargetPick = { type: "play"; card: string } | { type: "bond" }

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

export function App({ state, lines, dispatch, restart }: Props) {
  const [armed, setArmed] = useState<TargetPick | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const close = () => setOverlay(null)
  const player = state.player
  const unit = player.units[player.active]
  const bond = bondStatus(state)
  const hand = handStatus(state)
  const finished = state.phase.kind === "finished"
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)
  const selected = armed?.type === "play" ? hand.find(info => info.card === armed.card)?.display.name : null

  function pickCard(id: string) {
    if (finished) return
    const info = hand.find(entry => entry.card === id && entry.playable)
    if (!info) return
    const card = info.display
    if (card.aim !== "enemy") { setArmed(null); dispatch({ type: "play", card: id }); return }
    if (alive.length === 1) { setArmed(null); dispatch({ type: "play", card: id, target: alive[0].index }); return }
    setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
  }

  function pickBond() {
    if (bond.reason) return
    if (bond.targets.length > 1) {
      setArmed(armed?.type === "bond" ? null : { type: "bond" })
      return
    }
    setArmed(null)
    dispatch({ type: "bond", target: bond.targets[0] })
  }

  function pickEnemy(index: number) {
    if (!armed || finished) return
    dispatch({ ...armed, target: index })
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
      <Battlefield state={state} armed={armed !== null && !finished} onEnemyClick={pickEnemy}
        onSwitch={hero => { setArmed(null); dispatch({ type: "switch", to: hero }) }} latest={latest} />

      {finished ? <div className="result">
        <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : "我方全灭"}</h2>
        <p>对战结束于第 {state.round} 回合</p>
        <div className="result-actions">
          <button className="end" onClick={() => { setArmed(null); restart() }}>再来一局</button>
          <button className="ghost" onClick={() => setOverlay("log")}>查看战报</button>
        </div>
      </div> : <div className="hud">
        <div className="bond-control">
          <button className="ghost bond" disabled={bond.reason !== null} onClick={pickBond}
            aria-label={unit.spec.name + "羁绊技，" + unit.bond + " / 3，" + (reasonText(bond.reason) || unit.spec.bondText)}>
            羁绊技 <b>{unit.bond}/3</b>
          </button>
          <small>{unit.spec.bondText}</small>
        </div>
        <div className="ap" role="meter" aria-label="行动点" aria-valuemin={0} aria-valuemax={AP_LIMIT} aria-valuenow={player.ap}>
          <span>行动点 <b>{player.ap}/{AP_LIMIT}</b></span>
          <i className="pips" aria-hidden="true">{Array.from({ length: AP_LIMIT }, (_, index) =>
            <em key={index} className={index < player.ap ? "on" : ""} />)}</i></div>
        <button className="end" onClick={() => { setArmed(null); dispatch({ type: "end" }) }}>结束回合</button>
      </div>}

      {armed && !finished && <div className="hint" role="status">
        {armed.type === "bond" ? "选择一名敌人释放羁绊技" : "已选中「" + selected + "」，点击一名敌人出牌"}
        <button onClick={() => setArmed(null)}>取消</button></div>}

      <Hand state={state} status={hand} armed={armed?.type === "play" ? armed.card : null} play={pickCard} />
    </main>

    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>打倒场上三只怪即可获胜。开局行动点 {AP_PER_TURN}/{AP_LIMIT}，之后每回合开始加 {AP_PER_TURN} 点，最多 {AP_LIMIT} 点。出牌消耗牌面标明的行动点，换人免费，可随时结束回合并保留剩余行动点。</p>
      <p>普通攻击会随出战角色变化。每打出一张牌，出战角色获得 1 点羁绊。满 3 点可免费释放羁绊技，释放后清零。</p>
      <p>手牌只有四种：普通攻击（伤害等于攻击力）、防御（本回合减伤 4）、集气（行动点 +1）、抽卡（抽 2 张）。每层破绽使目标受到的伤害 +2，最多 3 层。</p>
      <p>护盾先抵挡伤害，未用完的部分在敌方行动后清除。</p>
      <p>起手 5 张，之后每回合抽 2 张。手牌上限 8，满手时跳过抽牌。牌库空时洗回弃牌再抽，两堆都空时跳过。</p></div></Dialog>}

    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
  </div>
}
