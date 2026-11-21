import { StrictMode, useEffect, useReducer } from "react"
import { createRoot } from "react-dom/client"
import { chooseAIAction } from "./engine/ai"
import { applyAction, createGame } from "./engine/game"
import type { Action, GameState } from "./engine/types"
import { App } from "./ui/App"
import { logBatch } from "./ui/presentation"
import type { LogLine } from "./ui/presentation"

type Session = { state: GameState; lines: LogLine[] }
type Message = { kind: "act"; action: Action } | { kind: "restart"; seed: number }

function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

function start(seed: number): Session {
  const result = createGame(seed)
  return { state: result.state, lines: logBatch(result.events, result.state.round) }
}

function reduce(session: Session, message: Message): Session {
  if (message.kind === "restart") return start(message.seed)
  const result = applyAction(session.state, message.action)
  return { state: result.state, lines: [...session.lines, ...logBatch(result.events, session.state.round)] }
}

const seedParam = new URLSearchParams(location.search).get("seed")
const fixedSeed = seedParam !== null && /^\d+$/.test(seedParam) && Number(seedParam) <= 0xffffffff ? Number(seedParam) : null
const initialSeed = fixedSeed ?? newSeed()

function Game() {
  const [session, send] = useReducer(reduce, initialSeed, start)
  const { state } = session
  useEffect(() => {
    if (state.phase.kind !== "turn" || state.phase.side !== "opponent") return
    const timer = window.setTimeout(() => {
      const action = chooseAIAction(state)
      if (action) send({ kind: "act", action })
    }, 420)
    return () => window.clearTimeout(timer)
  }, [state])
  return <App state={state} lines={session.lines} dispatch={action => send({ kind: "act", action })}
    restart={() => send({ kind: "restart", seed: fixedSeed ?? newSeed() })} />
}

createRoot(document.getElementById("root")!).render(<StrictMode><Game /></StrictMode>)
