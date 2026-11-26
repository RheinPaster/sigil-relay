import { StrictMode, useReducer } from "react"
import { createRoot } from "react-dom/client"
import { applyAction, createGame } from "./engine/game"
import type { Action, GameEvent, GameState } from "./engine/types"
import { App } from "./ui/App"
import { logBatch } from "./ui/presentation"
import type { LogLine } from "./ui/presentation"

type Session = { state: GameState; lines: LogLine[]; events: readonly GameEvent[] }
type Message = { kind: "act"; action: Action } | { kind: "restart"; seed: number }

function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

function start(seed: number): Session {
  const result = createGame(seed)
  return { state: result.state, lines: logBatch(result.events, result.state, 1), events: result.events }
}

function reduce(session: Session, message: Message): Session {
  if (message.kind === "restart") return start(message.seed)
  const result = applyAction(session.state, message.action)
  return { state: result.state, lines: [...session.lines, ...logBatch(result.events, result.state, session.state.round)], events: result.events }
}

const seedParam = new URLSearchParams(location.search).get("seed")
const fixedSeed = seedParam !== null && /^\d+$/.test(seedParam) && Number(seedParam) <= 0xffffffff
  ? Number(seedParam) : null
const initialSeed = fixedSeed ?? newSeed()

function Game() {
  const [session, send] = useReducer(reduce, initialSeed, start)
  return <App state={session.state} lines={session.lines} events={session.events}
    dispatch={action => send({ kind: "act", action })}
    restart={() => send({ kind: "restart", seed: fixedSeed ?? newSeed() })} />
}

createRoot(document.getElementById("root")!).render(<StrictMode><Game /></StrictMode>)
