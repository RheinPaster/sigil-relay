import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { AP_LIMIT, AP_PER_TURN, bondStatus, handStatus } from "../engine/game"
import { bossMove, previewTrialAttack, ROUND_LIMIT, TRIAL_AP_LIMIT, TRIAL_PHASE_TWO_HP, trialBondReason, trialCardReason } from "../engine/trial"
import type { GameEvent, GameState, Hero, TrialAction } from "../engine/types"
import { TRIAL_CARDS, TRIAL_HEROES } from "../cards/trial"
import { handArt, trialHandArt } from "../assets/visuals"
import { HERO_ORDER } from "../cards/roster"
import { Battlefield } from "./Battlefield"
import { BOND_CHOICE_MS, BOND_IMPACT_MS, showBondStrike } from "./BondStrike"
import { DRAGON_STRIKE_MS, dragonSound, showDragonStrike } from "./DragonStrike"
import { CardDefinitions } from "./HeroCardFace"
import { Hand, HandDetails } from "./Hand"
import type { CardDrag, HandEntry } from "./Hand"
import { flyPlayedCard, handCards, refillHand, rememberHand, settleHand } from "./handMotion"
import type { CardPose } from "./handMotion"
import { cardText } from "./presentation"
import { TrialChoices } from "./TrialSetup"
import { playDrawFlights, playOpeningDeal } from "./openingDeal"
import { playedStrike, resolvedCard, showStrike } from "./strikeEffects"
import type { Strike } from "./strikeEffects"
import type { useBattleMusic } from "./useBattleMusic"
import "./style.css"

type Overlay = "guide" | "log" | null
type LogLine = { round: number; text: string; tone: string }
type Props = { state: GameState; lines: readonly LogLine[]; events: readonly GameEvent[]; dispatch: (action: TrialAction) => void;
  restart: (reroll?: boolean) => void; seed: number; lobby?: () => void; lesson?: boolean;
  music?: Omit<ReturnType<typeof useBattleMusic>, "unlock"> }
type TargetPick = { type: "play"; card: string } | { type: "bond" }
type DropOption = { id: string; target?: number; ally?: Hero }

function needsUnit(aim: HandEntry["display"]["aim"]) {
  return aim === "enemy" || aim === "ally" || aim === "other"
}

function dropOptions(state: GameState, aim: HandEntry["display"]["aim"]): DropOption[] {
  if (aim === "enemy") {
    return state.enemies.flatMap((enemy, index) => enemy.hp > 0 ? [{ id: `enemy:${index}`, target: index }] : [])
  }
  const { active, units } = state.player
  return HERO_ORDER.flatMap(hero => {
    if (units[hero].hp <= 0 || (aim === "other" && hero === active)) return []
    return [{ id: `player:${hero}`, ally: hero }]
  })
}

function Dialog({ title, close, children, cards, deckChoice }: {
  title: string; close?: () => void; children: ReactNode; cards?: boolean; deckChoice?: "C12" | "C16"
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={cards ? "card-choice-dialog" : undefined} data-deck-choice={deckChoice}
    aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close?.() }}
    onClick={event => { if (event.target === ref.current) close?.() }}>
    <div className="dialog-inner"><header><h2 id={titleId}>{title}</h2>
      {close && <button className="close-btn" aria-label="关闭" onClick={close}>×</button>}</header>{children}</div>
  </dialog>
}

export function App({ state, lines, events, dispatch, restart, seed, lobby, lesson, music }: Props) {
  const [armed, setArmed] = useState<TargetPick | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [preparing, setPreparing] = useState(false)
  const [dealtOpening, setDealtOpening] = useState<readonly GameEvent[] | null>(null)
  const [finishingMulligan, setFinishingMulligan] = useState(false)
  const [drawing, setDrawing] = useState(0)
  const [discarding, setDiscarding] = useState(false)
  const [inspectedCard, setInspectedCard] = useState<number | null>(null)
  const handDetailsId = useId()
  const [dragged, setDragged] = useState<CardDrag | null>(null)
  const [playingSlot, setPlayingSlot] = useState<number | null>(null)
  const [presentedBond, setPresentedBond] = useState<readonly GameEvent[] | null>(null)
  const [bondVoiceDelay, setBondVoiceDelay] = useState(0)
  const updateDrag = useCallback((drag: CardDrag | null) => {
    if (drag) setArmed(null)
    setDragged(current => current?.card === drag?.card && current?.over === drag?.over ? current : drag)
  }, [])
  const initialDraw = events[0]?.type === "turnStarted" && events[0].round === 1
  const opening = (initialDraw && dealtOpening !== events) || finishingMulligan
  const board = useRef<HTMLElement>(null)
  const openingDeal = useRef<ReturnType<typeof playOpeningDeal>>(undefined)
  const openingEvents = useRef<readonly GameEvent[] | null>(null)
  const turnTimer = useRef<number | null>(null)
  const dragonEffect = useRef<(() => void) | undefined>(undefined)
  const drawFlight = useRef<(() => void) | null>(null)
  const playFlight = useRef<(() => void) | null>(null)
  const handPositions = useRef<ReturnType<typeof rememberHand> | null>(null)
  const drawToken = useRef(0)
  const startOpening = useEffectEvent((table: HTMLElement) => {
    const choose = state.trial?.choice?.kind === "mulligan" ? (indexes: number[]) => {
      setFinishingMulligan(true)
      dispatch({ type: "choose", indexes })
    } : undefined
    return playOpeningDeal(table, () => {
      setDealtOpening(events)
      setFinishingMulligan(false)
    }, choose)
  })
  useLayoutEffect(() => {
    if (!opening || !board.current) return
    const deal = startOpening(board.current)
    openingDeal.current = deal
    return () => { deal?.dispose(); openingDeal.current = undefined }
  }, [opening])
  const choice = state.trial?.choice
  const playCardSound = useEffectEvent((strike: Strike, caster?: Hero) => {
    const voiced = caster !== undefined && music?.playVoice(state.player.units[caster].spec.bondId, "specialty")
    music?.playImpact(strike, voiced && strike !== "bloom" ? 55 : 0)
  })
  const stopVoice = useEffectEvent(() => music?.stopVoice())
  const bondCast = state.trial && events.find(event => event.type === "bondUsed")
  const bondInProgress = Boolean(bondCast && (choice || bondVoiceDelay) && presentedBond !== events
    && !matchMedia("(prefers-reduced-motion: reduce)").matches)
  const waitingBondChoice = Boolean(choice && bondInProgress)
  const busy = opening || preparing || drawing > 0 || playingSlot !== null || bondInProgress
  const presentBond = useEffectEvent((cast: Extract<GameEvent, { type: "bondUsed" }>) => {
    const role = state.player.units[cast.hero].spec.bondId
    if (bondVoiceDelay) music?.playVoice(role)
    music?.playImpact(`bond-${role}`, bondVoiceDelay)
    if (!board.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    return showBondStrike(board.current, state, cast, events, bondVoiceDelay)
  })
  useLayoutEffect(() => {
    if (bondCast) return presentBond(bondCast)
  }, [bondCast])
  useEffect(() => {
    if (!bondInProgress) return
    const timer = window.setTimeout(() => setPresentedBond(events), bondVoiceDelay + (choice ? BOND_CHOICE_MS : BOND_IMPACT_MS))
    return () => window.clearTimeout(timer)
  }, [events, bondInProgress, bondVoiceDelay, choice])
  useLayoutEffect(() => {
    if (finishingMulligan && !choice) void openingDeal.current?.resume()
  }, [finishingMulligan, choice])
  useLayoutEffect(() => {
    if (!board.current) return
    if (opening || initialDraw) {
      openingEvents.current = events
      drawFlight.current?.()
      drawFlight.current = null
      setDrawing(0)
      return
    }
    if (openingEvents.current === events) return
    const count = events.reduce((total, event) => event.type === "drawn" ? total + 1 : total, 0)
    const cards = handCards(board.current)
    const positions = handPositions.current
    handPositions.current = null
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
    if (positions && !reduced) settleHand(cards.slice(0, Math.max(0, cards.length - count)), positions)
    if (count === 0) return
    const incoming = cards.slice(-count)
    const roundDraw = events.some(event => event.type === "turnStarted")
    if (incoming.length === 0 || (reduced && !roundDraw)) return
    const token = ++drawToken.current
    drawFlight.current?.()
    for (const card of incoming) card.style.visibility = "hidden"
    setDrawing(incoming.length)
    let settled = false
    const settle = () => {
      if (settled) return
      settled = true
      for (const card of incoming) card.style.visibility = ""
      if (drawToken.current !== token) return
      drawFlight.current = null
      setDrawing(0)
    }
    const dispose = (roundDraw ? playDrawFlights : refillHand)(board.current, incoming, settle)
    if (!settled) drawFlight.current = dispose
  }, [events, initialDraw, opening])
  useLayoutEffect(() => {
    const strike = playedStrike(events)
    if (!strike) return
    const resolved = resolvedCard(events)
    const caster = resolved?.specialtyCaster
    const target = resolved?.targets[0]
    const healedAlly = target?.side === "player" && target.hero !== caster && events.some(event =>
      event.type === "healed" && event.value > 0 && event.target.side === "player" && event.target.hero === target.hero)
    playCardSound(strike, strike !== "bloom" || healedAlly ? caster : undefined)
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const selector = strike === "plan" || strike === "stash" ? ".deck" : strike === "focus" ? ".ap"
      : strike === "dampen" ? ".boss-intent" : null
    const anchor = selector ? board.current?.querySelector(selector) : null
    if (anchor) {
      const enhanced = resolved?.enhanced
      const clear = showStrike(anchor.getBoundingClientRect(), strike, enhanced)
      const highlight = anchor.animate([{ filter: "brightness(1)" },
        { filter: "brightness(1.48)", offset: .20 }, { filter: "brightness(1)" }],
      { duration: 420, easing: "ease-out" })
      return () => { clear?.(); highlight.cancel() }
    }
    const fist = strike === "fist"
    const heavy = fist || strike === "cleave"
    const hit = events.some(event => (event.type === "damaged" || event.type === "blocked") && event.target.side === "enemy")
    if (!heavy || !hit) return
    const shake = board.current?.animate([
      { translate: "0 0" }, { translate: fist ? "7px -8px" : "4px -3px", offset: .16 },
      { translate: fist ? "-5px 4px" : "-3px 2px", offset: .40 },
      { translate: "2px -1px", offset: .67 }, { translate: "0 0" },
    ], { duration: fist ? 210 : 170, easing: "ease-out" })
    return () => shake?.cancel()
  }, [events])
  useEffect(() => () => {
    if (turnTimer.current !== null) window.clearTimeout(turnTimer.current)
    dragonEffect.current?.()
    drawFlight.current?.()
    playFlight.current?.()
    stopVoice()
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
  const trialBossName = trial ? state.enemies[0].name : ""
  const alive = state.enemies.map((enemy, index) => ({ enemy, index })).filter(e => e.enemy.hp > 0)
  const selected = armed?.type === "play" ? hand.find(info => info.card === armed.card) : null
  const friendly = trial && armed && (armed.type === "bond" || selected?.display.aim === "ally" || selected?.display.aim === "other")
  const allyTargets = friendly ? HERO_ORDER.filter(hero => player.units[hero].hp > 0
    && (selected?.display.aim !== "other" || hero !== player.active)) : []
  const preview = trial && selected?.display.aim === "enemy" ? previewTrialAttack(state, selected.card) : ""
  const lifted = dragged && hand.find(info => info.card === dragged.card && info.playable)
  const inspectedHand = busy || choice || overlay || inspectedCard === null ? null : hand[inspectedCard]
  const handDetails = lifted ?? inspectedHand ?? (!busy && !choice && !overlay ? selected : null)
  const tableDrop = lifted && !needsUnit(lifted.display.aim)
  const validDrops = lifted && !tableDrop ? dropOptions(state, lifted.display.aim) : []
  const canPrepare = trial && !trial.prepared && !choice && !busy && player.hand.length > 0
  const guidance = !lesson || finished || opening || !trial ? "" : state.round === 1 && state.enemies[0].hp === 36
    ? trial.mark === null ? "先用花信给塞雷娅加盾，再打直击。" : `用直击攻击${trialBossName}。`
    : state.round === 1 ? `结束回合，查看${trialBossName}的下一招。`
      : state.round === 2 && !trial.relayed ? `诺薇尔可用折锋打断${bossMove(state).name}，塞诺斯可用炽拳抢伤。` : ""

  function updateHand(action: TrialAction, removed = -1) {
    if (board.current) handPositions.current = rememberHand(board.current, removed)
    dispatch(action)
  }

  function playCard(action: Extract<TrialAction, { type: "play" }>, pose?: CardPose) {
    if (busy || finished || choice || overlay || playFlight.current) return
    const slot = pose?.slot ?? player.hand.indexOf(action.card)
    const table = board.current
    const source = table && handCards(table)[slot]
    const target = action.ally !== undefined ? `player:${action.ally}`
      : action.target !== undefined ? `enemy:${action.target}` : null
    const destination = table?.querySelector(target ? `[data-unit-target="${target}"]` : ".centerline")?.getBoundingClientRect()
    setArmed(null)
    setInspectedCard(null)
    if (!source || !destination || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      updateHand(action, slot)
      return
    }
    const aim = { x: destination.left + destination.width * .5, y: destination.top + destination.height * .48 }
    setPlayingSlot(slot)
    playFlight.current = flyPlayedCard(source, aim, pose, !target, () => {
      playFlight.current = null
      setPlayingSlot(null)
      updateHand(action, slot)
    })
  }

  function pickCard(id: string) {
    if (finished || busy || choice) return
    setInspectedCard(null)
    if (discarding) {
      setDiscarding(false)
      updateHand({ type: "prepare", card: id }, player.hand.indexOf(id))
      return
    }
    const info = hand.find(entry => entry.card === id && entry.playable)
    if (!info) return
    const card = info.display
    if (trial && card.aim !== "self") {
      setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
      return
    }
    if (card.aim !== "enemy") { playCard({ type: "play", card: id }); return }
    if (alive.length === 1) { playCard({ type: "play", card: id, target: alive[0].index }); return }
    setArmed(armed?.type === "play" && armed.card === id ? null : { type: "play", card: id })
  }

  function dropCard(card: string, targetId: string, pose: CardPose) {
    if (finished || busy || choice || discarding || overlay) return
    const info = hand.find(entry => entry.card === card && entry.playable)
    if (!info) return
    const targeted = needsUnit(info.display.aim)
    const option = targeted ? dropOptions(state, info.display.aim).find(target => target.id === targetId) : undefined
    if (targeted && !option) return
    playCard({ type: "play", card, target: option?.target, ally: option?.ally }, pose)
  }

  function releaseBond(action: Extract<TrialAction, { type: "bond" }>) {
    const role = player.units[player.active].spec.bondId
    setBondVoiceDelay(trial ? music?.voiceLead(role) ?? 0 : 0)
    dispatch(action)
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
    releaseBond({ type: "bond", target: bond.targets[0] })
  }

  function pickEnemy(index: number) {
    if (!armed || finished || busy) return
    if (armed.type === "play") { playCard({ ...armed, target: index }); return }
    releaseBond({ ...armed, target: index })
    setArmed(null)
  }

  function pickHero(hero: Hero) {
    if (busy || choice || finished) return
    if (armed && friendly) {
      if (!allyTargets.includes(hero)) return
      if (armed.type === "play") playCard({ ...armed, ally: hero })
      else { releaseBond({ ...armed, ally: hero }); setArmed(null) }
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
    setInspectedCard(null)
    setDiscarding(false)
    const canAttack = !trial?.interrupted && alive.some(({ enemy }) => !enemy.stunned)
    const bossAction = trial && canAttack ? bossMove(state) : null
    const dragonAttack = bossAction?.hits.length ? bossAction : null
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !canAttack) {
      if (dragonAttack) music?.playImpact(dragonSound(dragonAttack))
      dispatch({ type: "end" })
      return
    }
    setPreparing(true)
    if (dragonAttack && board.current) {
      dragonEffect.current?.()
      dragonEffect.current = showDragonStrike(board.current, state, dragonAttack, music?.playImpact)
    }
    turnTimer.current = window.setTimeout(() => {
      turnTimer.current = null
      dispatch({ type: "end" })
      setPreparing(false)
    }, dragonAttack ? DRAGON_STRIKE_MS : 390)
  }

  const latest = lines.at(-1)?.text ?? "对战开始"

  return <div className="app battle-screen">
    <CardDefinitions />
    <main className={"board table" + (tableDrop ? " table-drop" : "") + (tableDrop && dragged?.over ? " table-drop-over" : "")}
      ref={board} aria-label="合印：烬鳞讨伐">
      <div className="felt" aria-hidden="true" />
      <div className="engraving" aria-hidden="true" />
      <header className="masthead battle-masthead">
        <div className="wordmark"><i className="seal" aria-hidden="true" /><strong>合印</strong><span>{trial ? "烬鳞讨伐" : "首领战"}</span></div>
        <nav className="tools" aria-label="对战设置与帮助">
          {lobby && <button className="tool" onClick={lobby} disabled={busy || Boolean(choice)}>选队</button>}
          <button className="tool" onClick={() => setOverlay("guide")}>玩法</button>
          <button className="tool" onClick={() => setOverlay("log")}>战报</button>
          {music && <button className="tool music-toggle" type="button" aria-label={music.unavailable ? "重试播放背景音乐" : "背景音乐"}
            aria-pressed={music.unavailable ? undefined : music.enabled} onClick={music.toggle}>
            {music.unavailable ? "重试音乐" : music.enabled ? "音乐开" : "音乐关"}
          </button>}
          {music && <button className="tool voice-toggle" type="button" aria-label="角色语音"
            aria-pressed={music.voiceEnabled} onClick={music.toggleVoice}>{music.voiceEnabled ? "语音开" : "语音关"}</button>}
        </nav>
      </header>
      <button type="button" className="round-stamp end-turn"
        disabled={finished || busy || Boolean(choice)} onClick={endTurn}
        title={`第 ${state.round} 回合 · 点击结束回合`}
        aria-label={`第 ${state.round} 回合，结束回合`}>
        <span>回合</span><b key={state.round}>{String(state.round).padStart(2, "0")}</b>
        <small>{finished ? "已结束" : preparing ? "结算中" : "结束回合"}</small>
      </button>
      <aside className={"rail player-rail" + (drawing ? " drawing" : "")} aria-label="牌库">
        <div className="deck" aria-hidden="true"><span className="deck-face"><i className="seal" /></span></div>
        <small className="hand-count" aria-live="polite">手牌 <b>{player.hand.length}</b></small>
        {trial && trial.knownTop > 0 && <small className="trial-known">已知牌顶 · {TRIAL_CARDS[player.deck[0]].name}</small>}
      </aside>
      <Battlefield state={state} events={events} bondVoiceDelay={bondVoiceDelay} armed={armed !== null && !friendly && !finished} busy={busy || Boolean(choice)} preparing={preparing} onEnemyClick={pickEnemy}
        onHeroAction={pickHero} selectingAlly={Boolean(friendly)} allyTargets={allyTargets} latest={latest}
        dropIds={validDrops.map(target => target.id)} dropOver={dragged?.over}
        handDetails={handDetails && <HandDetails id={handDetailsId} info={handDetails} />} />

      {finished ? <div className="result">
        <h2>{state.phase.kind === "finished" && state.phase.winner === "player" ? "我方胜利" : trial ? "讨伐失败" : "我方全灭"}</h2>
        <p>对战结束于第 {state.round} 回合</p>
        <div className="result-actions">
          <button className="end" disabled={bondInProgress} onClick={() => { setArmed(null); restart() }}>{trial ? "同种子再战" : "再来一局"}</button>
          {trial && !lesson && <button className="ghost" disabled={bondInProgress} onClick={() => { setArmed(null); restart(true) }}>换牌序</button>}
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
            : (selected?.display.name ?? "") + " · " + (preview || (trial ? `点击${trialBossName}确认出牌` : "选择一名敌人"))}
        {trial && armed && !friendly && <button onClick={() => pickEnemy(0)}>确认出牌</button>}
        <button onClick={() => { setArmed(null); setDiscarding(false) }}>取消</button></div>}
      {lifted && <div className="hint drag-hint" role="status">
        {lifted.display.name} · {tableDrop ? "拖到牌桌上松手" : "拖到亮起的单位上松手"}</div>}

      <Hand state={state} status={hand} drawing={drawing} opening={opening}
        busy={busy || Boolean(choice)} armed={armed?.type === "play" ? armed.card : null} preparing={discarding}
        guidance={handDetails ? "" : guidance} play={pickCard} onDrag={updateDrag} onDrop={dropCard} playingSlot={playingSlot}
        inspection={inspectedHand && inspectedCard !== null ? { index: inspectedCard, id: handDetailsId } : null} onInspect={setInspectedCard} />
    </main>

    {choice && choice.kind !== "mulligan" && !waitingBondChoice && !opening && !drawing && playingSlot === null && <Dialog
      title={{ top: "调整牌顶", bet: "安塞尔接印", store: "放回手牌", retrieve: "亮底" }[choice.kind]}
      cards={choice.kind !== "bet"} deckChoice={"source" in choice ? choice.source : undefined}>
      <TrialChoices key={choice.kind} state={state} choice={choice}
        dispatch={action => updateHand(action, choice.kind === "store" && action.type === "choose" ? action.indexes[0] : -1)} />
    </Dialog>}
    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>需要选目标的手牌拖到亮起的单位上。无需指定单位的手牌拖到牌桌上即可发动。用键盘时可聚焦手牌后按回车。</p>
      <p>鼠标停在手牌、角色卡或首领上时可查看左侧详情。点击角色卡可换人，选目标时点击对应队员。</p>
      {trial ? <>
        <p>三名角色共享 18 张牌。每回合 3 行动点（上限 {TRIAL_AP_LIMIT}），第一次主动换人免费，之后换人 1 费。每回合可整备一次，弃 1 抽 1。专属牌只能由对应角色打出。</p>
        <p>打出一张招式牌会留印，同一回合换另一名队员打出招式牌即可接印，一回合至多一次。每名角色每回合打出第一张 1 费以上的牌得 1 点羁绊，接印额外得 1 点；满 4 点后点击出战角色释放羁绊技，每回合限一次。</p>
        <p>{trialBossName}会提前预告下一招，当前为「{bossMove(state).name}」。带架势的蓄力招可用攻击削减架势，清零即可打断；生命降到 {TRIAL_PHASE_TWO_HP} 以下进入第二阶段。第 {ROUND_LIMIT} 回合结束前击败它。</p>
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
