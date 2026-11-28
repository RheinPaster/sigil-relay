import { StrictMode, useReducer } from "react"
import { createRoot } from "react-dom/client"
import { applyAction, createGame } from "./engine/game"
import type { Action, GameEvent, GameState } from "./engine/types"
import type { TrialAction } from "./engine/types"
import { applyTrialAction, createTrial } from "./engine/trial"
import type { TrialOptions } from "./engine/trial"
import { App } from "./ui/App"
import { TrialLobby } from "./ui/TrialSetup"
import { logBatch } from "./ui/presentation"
import type { LogLine } from "./ui/presentation"

type Session = { state: GameState; lines: LogLine[]; events: readonly GameEvent[]; seed: number; options?: TrialOptions }
type Message = { kind: "act"; action: TrialAction } | { kind: "start"; seed: number; options?: TrialOptions } | { kind: "lobby" }

function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]
}

function start(seed: number, options?: TrialOptions): Session {
  const result = options ? createTrial(seed, options) : createGame(seed)
  return { state: result.state, lines: logBatch(result.events, result.state, 1), events: result.events, seed, options }
}

function reduce(session: Session | null, message: Message): Session | null {
  if (message.kind === "lobby") return null
  if (message.kind === "start") return start(message.seed, message.options)
  if (!session) return null
  const result = session.state.trial ? applyTrialAction(session.state, message.action) : applyAction(session.state, message.action as Action)
  return { ...session, state: result.state, lines: [...session.lines, ...logBatch(result.events, result.state, session.state.round)], events: result.events }
}

const seedParam = new URLSearchParams(location.search).get("seed")
const fixedSeed = seedParam !== null && /^\d+$/.test(seedParam) && Number(seedParam) <= 0xffffffff
  ? Number(seedParam) : null
const initialSeed = fixedSeed ?? newSeed()
const classic = new URLSearchParams(location.search).get("mode") === "classic"

function Game() {
  const [session, send] = useReducer(reduce, initialSeed, seed => classic ? start(seed) : null)
  const [seed, setSeed] = useReducer((_previous: number, value: number) => value, initialSeed)
  if (!session) return <TrialLobby start={options => send({ kind: "start", seed, options })} />
  return <App state={session.state} lines={session.lines} events={session.events}
    dispatch={action => send({ kind: "act", action })}
    seed={session.seed} lesson={session.options?.lesson}
    lobby={session.options ? () => send({ kind: "lobby" }) : undefined}
    restart={(reroll = false) => {
      const next = session.options ? reroll ? newSeed() : session.seed : fixedSeed ?? newSeed()
      setSeed(next)
      send({ kind: "start", seed: next, options: session.options })
    }} />
}

createRoot(document.getElementById("root")!).render(<StrictMode><Game /></StrictMode>)
