import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { AP_LIMIT, AP_PER_TURN, bondStatus, handStatus } from "../engine/game"
import type { Action, GameEvent, GameState } from "../engine/types"
import { Battlefield, CardDefinitions } from "./Battlefield"
import { Hand } from "./Hand"
import { playDrawFlights, playOpeningDeal } from "./openingDeal"
import "./style.css"

type Overlay = "guide" | "log" | null
type LogLine = { round: number; text: string; tone: string }
type Props = { state: GameState; lines: readonly LogLine[]; events: readonly GameEvent[]; dispatch: (action: Action) => void; restart: () => void }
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

export function App({ state, lines, events, dispatch, restart }: Props) {
  const [armed, setArmed] = useState<TargetPick | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [preparing, setPreparing] = useState(false)
  const [dealtOpening, setDealtOpening] = useState<readonly GameEvent[] | null>(null)
  const [drawing, setDrawing] = useState(0)
  const initialDraw = events[0]?.type === "turnStarted" && events[0].round === 1
  const opening = initialDraw && dealtOpening !== events
  const busy = opening || preparing
  const board = useRef<HTMLElement>(null)
  const turnTimer = useRef<number | null>(null)
  const drawFlight = useRef<(() => void) | null>(null)
  const drawToken = useRef(0)
  useLayoutEffect(() => {
    if (!opening || !board.current) return
    return playOpeningDeal(board.current, () => setDealtOpening(events))
  }, [events, opening])
  useLayoutEffect(() => {
    if (!board.current) return
    if (opening || initialDraw) {
      drawFlight.current?.()
      drawFlight.current = null
      setDrawing(0)
      return
    }
    const count = events.reduce((total, event) => event.type === "drawn" ? total + 1 : total, 0)
    if (count === 0) return
    const cards = [...board.current.querySelectorAll<HTMLElement>(".hand-card")].slice(-count)
    if (cards.length === 0) return
    const token = ++drawToken.current
    drawFlight.current?.()
    for (const card of cards) card.style.visibility = "hidden"
    setDrawing(count)
    let settled = false
    const settle = () => {
      if (settled) return
      settled = true
      for (const card of cards) card.style.visibility = ""
      if (drawToken.current !== token) return
      drawFlight.current = null
      setDrawing(0)
    }
    const dispose = playDrawFlights(board.current, cards, settle)
    if (!settled) drawFlight.current = dispose
  }, [events, initialDraw, opening])
  useEffect(() => () => {
    if (turnTimer.current !== null) window.clearTimeout(turnTimer.current)
  }, [])
  const close = () => setOverlay(null)
  const player = state.player
  const bond = bondStatus(state)
  const hand = handStatus(state)
  const finished = state.phase.kind === "finished"
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)
  const selected = armed?.type === "play" ? hand.find(info => info.card === armed.card)?.display.name : null

  function pickCard(id: string) {
    if (finished || busy) return
    const info = hand.find(entry => entry.card === id && entry.playable)
    if (!info) return
    const card = info.display
    if (card.aim !== "enemy") { setArmed(null); dispatch({ type: "play", card: id }); return }
    if (alive.length === 1) { setArmed(null); dispatch({ type: "play", card: id, target: alive[0].index }); return }
    setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
  }

  function pickBond() {
    if (bond.reason || busy) return
    if (bond.targets.length > 1) {
      setArmed(armed?.type === "bond" ? null : { type: "bond" })
      return
    }
    setArmed(null)
    dispatch({ type: "bond", target: bond.targets[0] })
  }

  function pickEnemy(index: number) {
    if (!armed || finished || busy) return
    dispatch({ ...armed, target: index })
    setArmed(null)
  }

  function endTurn() {
    if (finished || opening || turnTimer.current !== null) return
    setArmed(null)
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !alive.some(({ enemy }) => !enemy.stunned)) {
      dispatch({ type: "end" })
      return
    }
    setPreparing(true)
    turnTimer.current = window.setTimeout(() => {
      turnTimer.current = null
      dispatch({ type: "end" })
      setPreparing(false)
    }, 390)
  }

  const latest = lines.at(-1)?.text ?? "对战开始"

  return <div className="app layout">
    <CardDefinitions />
    <header className="masthead">
      <div className="wordmark"><i className="seal" aria-hidden="true" /><strong>合印</strong><span>首领战</span></div>
      <nav className="tools" aria-label="对战帮助">
        <button className="tool" onClick={() => setOverlay("guide")}>玩法</button>
        <button className="tool" onClick={() => setOverlay("log")}>战报</button>
      </nav>
    </header>

    <main className="board table" ref={board} aria-label="合印首领战">
      <div className="felt" aria-hidden="true" />
      <div className="engraving" aria-hidden="true" />
      <aside className={"rail player-rail" + (drawing ? " drawing" : "")}>
        <b className="rail-heading">牌库</b>
        <div className="deck" aria-hidden="true"><span className="deck-face"><i className="seal" /></span></div>
        <small aria-live="polite">剩余 <b>{player.deck.length}</b> · 弃牌 <b>{player.discard.length}</b></small>
      </aside>
      <Battlefield state={state} events={events} armed={armed !== null && !finished} busy={busy} preparing={preparing} onEnemyClick={pickEnemy}
        onSwitch={hero => { setArmed(null); dispatch({ type: "switch", to: hero }) }} onBond={pickBond} latest={latest} />

      {finished ? <div className="result">
        <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : "我方全灭"}</h2>
        <p>对战结束于第 {state.round} 回合</p>
        <div className="result-actions">
          <button className="end" onClick={() => { setArmed(null); restart() }}>再来一局</button>
          <button className="ghost" onClick={() => setOverlay("log")}>查看战报</button>
        </div>
      </div> : <aside className="command hud" aria-label="回合操作">
        <div className="ap" role="meter" aria-label="行动点" aria-valuemin={0} aria-valuemax={AP_LIMIT} aria-valuenow={player.ap}>
          <h2>行动点</h2>
          <p className="budget"><b>{player.ap}</b><small> / {AP_LIMIT}</small></p>
          <div className="pips" aria-hidden="true">{Array.from({ length: AP_LIMIT }, (_, index) =>
            <i key={index} className={index < player.ap ? "filled" : ""} />)}</div>
        </div>
        <button className="end-turn end" disabled={busy} onClick={endTurn}>结束回合</button>
      </aside>}

      {armed && !finished && <div className="hint" role="status">
        {armed.type === "bond" ? "选择一名敌人释放羁绊技" : "已选中「" + selected + "」，点击一名敌人出牌"}
        <button onClick={() => setArmed(null)}>取消</button></div>}

      <Hand state={state} status={hand} drawing={drawing} opening={opening}
        busy={busy} armed={armed?.type === "play" ? armed.card : null} play={pickCard} />
    </main>

    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>打倒场上的敌人即可获胜。开局行动点 {AP_PER_TURN}/{AP_LIMIT}，之后每回合开始加 {AP_PER_TURN} 点，最多 {AP_LIMIT} 点。出牌消耗牌面标明的行动点，换人免费，可随时结束回合并保留剩余行动点。</p>
      <p>普通攻击会随出战角色变化。每打出一张牌，出战角色获得 1 点羁绊，卡面右侧的 4 颗宝石会逐一亮起。集满 4 点后点击出战角色即可释放羁绊技（需要选择目标的再点一次敌人），释放后清零。</p>
      <p>手牌只有四种：普通攻击（伤害等于攻击力）、防御（本回合减伤 4）、集气（行动点 +1）、抽卡（抽 2 张）。每层破绽使目标受到的伤害 +2，最多 3 层。</p>
      <p>护盾先抵挡伤害，未用完的部分在敌方行动后清除。</p>
      <p>起手 5 张，之后每回合抽 2 张。手牌上限 8，满手时跳过抽牌。牌库空时洗回弃牌再抽，两堆都空时跳过。</p>
      <small><a href="https://icons8.com/">爱心图标 · Icons8</a></small></div></Dialog>}

    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
  </div>
}
