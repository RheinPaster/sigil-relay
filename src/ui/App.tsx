import { useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { AP_LIMIT, AP_PER_TURN, bondStatus, handStatus } from "../engine/game"
import { bossMove, previewTrialAttack, ROUND_LIMIT, TRIAL_AP_LIMIT, trialBondReason, trialCardReason } from "../engine/trial"
import type { GameEvent, GameState, Hero, TrialAction } from "../engine/types"
import { TRIAL_CARDS, TRIAL_HEROES } from "../cards/trial"
import { handArt, trialHandArt } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { Battlefield, CardDefinitions } from "./Battlefield"
import { Hand } from "./Hand"
import type { HandEntry } from "./Hand"
import { cardText } from "./presentation"
import { TrialChoices } from "./TrialSetup"
import { playDrawFlights, playOpeningDeal } from "./openingDeal"
import "./style.css"

type Overlay = "guide" | "log" | null
type LogLine = { round: number; text: string; tone: string }
type Props = { state: GameState; lines: readonly LogLine[]; events: readonly GameEvent[]; dispatch: (action: TrialAction) => void;
  restart: (reroll?: boolean) => void; seed: number; lobby?: () => void; lesson?: boolean }
type TargetPick = { type: "play"; card: string } | { type: "bond" }

function Dialog({ title, close, children }: { title: string; close?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close?.() }}
    onClick={event => { if (event.target === ref.current) close?.() }}>
    <div className="dialog-inner"><header><h2 id={titleId}>{title}</h2>
      {close && <button className="close-btn" aria-label="关闭" onClick={close}>×</button>}</header>{children}</div>
  </dialog>
}

export function App({ state, lines, events, dispatch, restart, seed, lobby, lesson }: Props) {
  const [armed, setArmed] = useState<TargetPick | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [preparing, setPreparing] = useState(false)
  const [dealtOpening, setDealtOpening] = useState<readonly GameEvent[] | null>(null)
  const [drawing, setDrawing] = useState(0)
  const [discarding, setDiscarding] = useState(false)
  const initialDraw = events[0]?.type === "turnStarted" && events[0].round === 1
  const opening = initialDraw && dealtOpening !== events
  const busy = opening || preparing || drawing > 0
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
    drawFlight.current?.()
  }, [])
  const close = () => setOverlay(null)
  const player = state.player
  const trial = state.trial
  const apLimit = trial ? TRIAL_AP_LIMIT : AP_LIMIT
  const bond = trial ? { reason: trialBondReason(state), targets: [] } : bondStatus(state)
  const hand: HandEntry[] = trial ? player.hand.map(id => {
    const card = TRIAL_CARDS[id]
    const reason = trialCardReason(state, card)
    const text = card.text.replace(/A/g, String(player.units[player.active].atk))
    return { card: id, display: card, reason, playable: !reason, text,
      art: trialHandArt[id], owner: card.owner ? TRIAL_HEROES[card.owner].name : undefined }
  }) : handStatus(state).map(info => ({ ...info, text: cardText(info.display, info.damage), art: handArt[info.card] }))
  const finished = state.phase.kind === "finished"
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)
  const selected = armed?.type === "play" ? hand.find(info => info.card === armed.card) : null
  const friendly = trial && armed && (armed.type === "bond" || selected?.display.aim === "ally" || selected?.display.aim === "other")
  const allyTargets = friendly ? HERO_ORDER.filter(hero => player.units[hero].hp > 0
    && (selected?.display.aim !== "other" || hero !== player.active)) : []
  const preview = trial && selected?.display.aim === "enemy" ? previewTrialAttack(state, selected.card) : ""
  const choice = trial?.choice
  const canPrepare = trial && !trial.prepared && !choice && !busy && player.hand.length > 0
  const guidance = !lesson || finished || opening || !trial ? "" : state.round === 1 && state.enemies[0].hp === 36
    ? trial.mark === null ? "先用花信给塞雷娅加盾，再打直击。" : "用直击攻击乱拳。"
    : state.round === 1 ? "结束回合，查看乱拳的下一招。"
      : state.round === 2 && !trial.relayed ? "诺薇尔可用折锋打断重锤，塞诺斯可用炽拳抢伤。" : ""

  function pickCard(id: string) {
    if (finished || busy || choice) return
    if (discarding) {
      setDiscarding(false)
      dispatch({ type: "prepare", card: id })
      return
    }
    const info = hand.find(entry => entry.card === id && entry.playable)
    if (!info) return
    const card = info.display
    if (trial && card.aim !== "self") {
      setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
      return
    }
    if (card.aim !== "enemy") { setArmed(null); dispatch({ type: "play", card: id }); return }
    if (alive.length === 1) { setArmed(null); dispatch({ type: "play", card: id, target: alive[0].index }); return }
    setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
  }

  function pickBond() {
    if (bond.reason || busy) return
    setDiscarding(false)
    if (trial && player.units[player.active].spec.bondId === "joseph") {
      setArmed(armed?.type === "bond" ? null : { type: "bond" })
      return
    }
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

  function pickHero(hero: Hero) {
    if (busy || choice || finished) return
    if (armed && friendly) {
      if (allyTargets.includes(hero)) dispatch({ ...armed, ally: hero })
      if (allyTargets.includes(hero)) setArmed(null)
      return
    }
    setDiscarding(false)
    setArmed(null)
    if (player.active === hero) pickBond()
    else dispatch({ type: "switch", to: hero })
  }

  function endTurn() {
    if (finished || busy || choice || turnTimer.current !== null) return
    setArmed(null)
    setDiscarding(false)
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || trial?.interrupted || !alive.some(({ enemy }) => !enemy.stunned)) {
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

  return <div className="app battle-screen">
    <CardDefinitions />
    <main className="board table" ref={board} aria-label="合印首领战">
      <div className="felt" aria-hidden="true" />
      <div className="engraving" aria-hidden="true" />
      <header className="masthead battle-masthead">
        <div className="wordmark"><i className="seal" aria-hidden="true" /><strong>合印</strong><span>{trial ? "三人讨伐" : "首领战"}</span></div>
        <nav className="tools" aria-label="对战帮助">
          {lobby && <button className="tool" onClick={lobby} disabled={busy || Boolean(choice)}>选队</button>}
          <button className="tool" onClick={() => setOverlay("guide")}>玩法</button>
          <button className="tool" onClick={() => setOverlay("log")}>战报</button>
        </nav>
      </header>
      <button type="button" className="round-stamp end-turn"
        disabled={finished || busy || Boolean(choice)} onClick={endTurn}
        title={`第 ${state.round} 回合 · 点击结束回合`}
        aria-label={`第 ${state.round} 回合，结束回合`}>
        <span>回合</span><b key={state.round}>{String(state.round).padStart(2, "0")}</b>
        <small>{finished ? "已结束" : preparing ? "结算中" : "结束回合"}</small>
      </button>
      <aside className={"rail player-rail" + (drawing ? " drawing" : "")}>
        <b className="rail-heading">牌库</b>
        <div className="deck" aria-hidden="true"><span className="deck-face"><i className="seal" /></span></div>
        <small className="hand-count" aria-live="polite">手牌 <b>{player.hand.length}</b></small>
        {trial && trial.knownTop > 0 && <small className="trial-known">已知牌顶 · {TRIAL_CARDS[player.deck[0]].name}</small>}
      </aside>
      <Battlefield state={state} events={events} armed={armed !== null && !friendly && !finished} busy={busy || Boolean(choice)} preparing={preparing} onEnemyClick={pickEnemy}
        onHeroAction={pickHero} selectingAlly={Boolean(friendly)} allyTargets={allyTargets} latest={latest} />

      {finished ? <div className="result">
        <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : trial ? "讨伐失败" : "我方全灭"}</h2>
        <p>对战结束于第 {state.round} 回合</p>
        <div className="result-actions">
          <button className="end" onClick={() => { setArmed(null); restart() }}>{trial ? "同种子再战" : "再来一局"}</button>
          {trial && !lesson && <button className="ghost" onClick={() => { setArmed(null); restart(true) }}>换牌序</button>}
          <button className="ghost" onClick={() => setOverlay("log")}>查看战报</button>
        </div>
      </div> : <aside className="command hud" aria-label="行动点与整备">
        <div className="ap" role="meter" aria-label="行动点" aria-valuemin={0} aria-valuemax={apLimit} aria-valuenow={player.ap}>
          <h2>行动点</h2>
          <p className="budget"><b>{player.ap}</b><small> / {apLimit}</small></p>
          <div className="pips" aria-hidden="true">{Array.from({ length: apLimit }, (_, index) =>
            <i key={index} className={index < player.ap ? "filled" : ""} />)}</div>
        </div>
        {trial && <button className="tool prepare-action" disabled={!canPrepare} aria-pressed={discarding}
          onClick={() => { setArmed(null); setDiscarding(!discarding) }}>{trial.prepared ? "整备已用" : "整备"}</button>}
      </aside>}

      {(armed || discarding) && !finished && <div className="hint" role="status">
        {discarding ? "整备 · 选择一张手牌弃掉并抽一张" : friendly
          ? (selected ? selected.display.name + " · " : "壁垒 · ") + "选择一名队员"
          : armed?.type === "bond" ? "选择一名敌人释放羁绊技"
            : (selected?.display.name ?? "") + " · " + (preview || (trial ? "点击乱拳确认出牌" : "选择一名敌人"))}
        {trial && armed && !friendly && <button onClick={() => pickEnemy(0)}>确认出牌</button>}
        <button onClick={() => { setArmed(null); setDiscarding(false) }}>取消</button></div>}

      <Hand state={state} status={hand} drawing={drawing} opening={opening}
        busy={busy || Boolean(choice)} armed={armed?.type === "play" ? armed.card : null} preparing={discarding} guidance={guidance} play={pickCard} />
    </main>

    {choice && !opening && !drawing && <Dialog title={{ mulligan: "起手调度", top: "调整牌顶", bet: "安塞尔接印", store: "放回手牌", retrieve: "亮底" }[choice.kind]}>
      <TrialChoices key={choice.kind} state={state} choice={choice} dispatch={dispatch} />
    </Dialog>}
    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>鼠标停在角色卡上可看左侧技能说明。点击角色卡可换人，选目标时点击对应队员。</p>
      {trial ? <>
        <p>三名角色共享 18 张牌。每回合 3 行动点，第一次主动换人免费。可以整备一次，弃 1 抽 1。专属牌需由对应角色出战。</p>
        <p>第一张招式留印，换另一个队员打出招式可接印，一回合最多接一次。出 1 费以上的首张牌和接印都能积累羁绊。满四格后点击出战角色释放。</p>
        <p>乱拳当前预告为「{bossMove(state).name}」。带架势的招式可用攻击削减，清零即可打断。第 {ROUND_LIMIT} 回合结束前击败乱拳。</p>
        {lesson && <p>教学开局由塞雷娅用花信给自己加盾，再打直击并结束回合。第二回合可换诺薇尔打断，也可换塞诺斯抢伤。</p>}
        <small>本局种子 {seed}</small>
      </> : <>
      <p>打倒场上的敌人即可获胜。开局行动点 {AP_PER_TURN}/{AP_LIMIT}，之后每回合开始加 {AP_PER_TURN} 点，最多 {AP_LIMIT} 点。出牌消耗牌面标明的行动点，换人免费，可随时结束回合并保留剩余行动点。</p>
      <p>普通攻击会随出战角色变化。每打出一张牌，出战角色获得 1 点羁绊，卡面右侧的 4 颗宝石会逐一亮起。集满 4 点后点击出战角色释放羁绊技，需要选择目标时再点一次敌人。释放后羁绊清零。</p>
      <p>手牌只有四种：普通攻击（伤害等于攻击力）、防御（本回合减伤 4）、集气（行动点 +1）、抽卡（抽 2 张）。每层破绽使目标受到的伤害 +2，最多 3 层。</p>
      <p>护盾先抵挡伤害，未用完的部分在敌方行动后清除。</p>
      <p>起手 5 张，之后每回合抽 2 张。手牌上限 8，满手时跳过抽牌。牌库空时洗回弃牌再抽，两堆都空时跳过。</p>
      </>}
      <small><a href="https://icons8.com/">爱心图标 · Icons8</a></small></div></Dialog>}

    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
  </div>
}
