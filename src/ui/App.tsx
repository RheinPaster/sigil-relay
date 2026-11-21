import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import type { Action, GameState, MenuItem, MoveId, Snap } from "../engine/types"
import { Battlefield } from "./Battlefield"
import { Hand } from "./Hand"
import { names, reasonText } from "./presentation"
import type { LogLine } from "./presentation"
import "./style.css"

type Overlay = "guide" | "log" | { key: MenuItem["key"]; revision: number } | null
type Props = { state: GameState; lines: readonly LogLine[]; dispatch: (action: Action) => void; restart: () => void }
const moveKeys = ["basic", "skill", "ultimate", "switch"] as const
const glyphs = { basic: "↗", skill: "✦", ultimate: "✴", switch: "⇄" } as const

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

function PairGuide() {
  return <section className="pair-guide" aria-label="状态组合速查"><h3>组合速查</h3>
    <div className="pair-list">{([
      ["A", "B", "削弱", "下回合输出 −2"], ["A", "C", "直伤", "立即伤害 3"], ["B", "C", "恢复", "目标回复 3"],
    ] as const).map(([a, b, title, effect]) => <div className="pair" key={a + b} title={effect}>
      <span className={"mark-chip mark-" + a}>{a}</span><i>+</i><span className={"mark-chip mark-" + b}>{b}</span><strong>{title}</strong><small>{effect}</small>
    </div>)}</div>
  </section>
}

function moveText(state: GameState, key: MoveId | "switch") {
  const hero = state.teams.player.active
  if (key === "switch" || !hero) return "选择替补"
  const move = state.heroes[hero].moves[key]
  return move.damage + " 伤" + (move.marks.length ? " · " + move.marks.join("→") : "")
}

export function App({ state, lines, dispatch, restart }: Props) {
  const [overlay, setOverlay] = useState<Overlay>(null)
  const close = () => setOverlay(null)
  const player = state.teams.player
  const menu = state.menu.player
  const finished = state.phase.kind === "finished"
  const turnLabel = state.phase.kind === "finished" ? "对战结束" : state.phase.side === "player" ? "你的回合" : "对手回合"
  const choiceItem = overlay && typeof overlay === "object" && overlay.revision === state.revision
    ? menu.find(i => i.key === overlay.key) : undefined
  function useItem(item: Snap<MenuItem>) {
    if (!item.playable) return
    if (item.choices.length > 1) setOverlay({ key: item.key, revision: state.revision })
    else dispatch(item.choices[0].action)
  }
  const end = menu.find(item => item.key === "end")
  const latest = lines.at(-1)?.text ?? "对战开始"
  return <>
    <header className="masthead"><div className="mast-inner">
      <div className="wordmark"><span className="brand-mark" aria-hidden="true"><i /><i /></span><b>合印</b><span className="brand-mode">小队对战</span></div>
      <nav aria-label="对战工具"><button onClick={() => setOverlay("guide")}><span className="help-icon" aria-hidden="true">?</span>玩法</button>
        <button onClick={() => setOverlay("log")}><span aria-hidden="true">≡</span> 战报</button></nav>
    </div></header>
    <main>
      <div className="page-heading"><div className="heading-left"><h1>对战台</h1>
        <span className={"turn-indicator" + (state.phase.kind === "turn" && state.phase.side === "opponent" ? " enemy-turn" : "")}><i />{turnLabel}</span></div>
        <div className="round-counter"><span>回合</span><b>{String(state.round).padStart(2, "0")}</b></div>
      </div>
      <div className="play-grid">
        <Battlefield state={state} latest={latest} openLog={() => setOverlay("log")} />
        <aside className="command">
          {state.phase.kind === "finished" ? <div className="result"><span className="result-emblem" aria-hidden="true">◇</span>
            <h2>{state.phase.winner === "player" ? "我方胜利" : "对手胜利"}</h2><p>对战结束于第 {state.round} 回合。</p>
            <button className="end-button" onClick={() => { close(); restart() }}>再来一局 <span>↻</span></button>
            <button className="text-button" onClick={() => setOverlay("log")}>查看本局战报 ↗</button></div> :
          <>
            <div className="command-heading"><h2>行动区</h2><span className="ap-label">剩余费用</span>
              <div className="ap-pips" aria-hidden="true">{[1, 2, 3, 4].map(n => <i key={n} className={n <= player.ap ? "on" : ""} />)}</div>
              <b className="ap-value">{player.ap}<small> / 4</small></b></div>
            <div className="action-grid">{moveKeys.map(key => {
              const item = menu.find(entry => entry.key === key)!
              return <button className={"move-button action-" + key} key={key} disabled={!item.playable}
                title={reasonText(item.reason) || item.choices.map(c => c.preview).join("\n")} onClick={() => useItem(item)}>
                <span className="move-top"><b className="move-glyph" aria-hidden="true">{glyphs[key]}</b><small>{item.cost} 费</small></span>
                <strong>{names[key]}</strong><span className="move-desc">{reasonText(item.reason) || moveText(state, key)}</span>
              </button>
            })}</div>
            {end && <button className="end-button" disabled={!end.playable} onClick={() => useItem(end)}><strong>{turnLabel === "对手回合" ? "对手行动中" : "结束回合"}</strong><small>{end.cost} 费</small><span aria-hidden="true">→</span></button>}
          </>}
        </aside>
      </div>
      <PairGuide />
      <Hand state={state} use={useItem} />
    </main>

    {choiceItem && <Dialog title={choiceItem.key === "switch" ? "选择换入单位" : "选择「" + choiceItem.key + "」的目标"} close={close}>
      <div className="choice-list">{choiceItem.choices.map(c => <button key={c.label} onClick={() => { close(); dispatch(c.action) }}>
        <strong>{c.label}</strong><small>{c.preview}</small><span aria-hidden="true">→</span></button>)}</div>
    </Dialog>}
    {overlay === "guide" && <Dialog title="对战玩法" close={close}><div className="guide-copy">
      <p>让对手的三个单位全部倒下即可取胜。只有带「出战」标识的单位能行动、能被攻击。主动换位花 1 费，倒下后自动补位。</p>
      <p>每回合获得 4 费，结束后余费清零。普攻、技能为当前角色充能 +1，充满 3 点后可花 3 费发动必杀。</p>
      <PairGuide /><p>同一目标的两个不同标记立即配对并消耗。单个标记保留到目标下个回合结束，同名刷新。B+C 会回复携带标记的目标。</p>
      <p>起手 3 张，每回合抽 2 张，手牌上限 6。角色专属牌需本人出战，灰色牌面会说明原因。</p></div></Dialog>}
    {overlay === "log" && <Dialog title="本局战报" close={close}><ol className="log-list">
      {[...lines].reverse().map((line, index) => <li key={lines.length - index} className={"log-" + line.tone}>
        <span>回合 {String(line.round).padStart(2, "0")}</span><b>{line.text}</b></li>)}
    </ol></Dialog>}
    {finished && <div className="sr-only" role="status">{turnLabel}</div>}
  </>
}
