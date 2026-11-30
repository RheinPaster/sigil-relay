import type { PointerEvent, Ref } from "react"
import heart from "../assets/card-heart.png"

export function CardDefinitions() {
  return <svg width="0" height="0" className="card-definitions" aria-hidden="true">
    <defs>
    <clipPath id="foil-window" clipPathUnits="objectBoundingBox">
      <path clipRule="evenodd" d="M0 0H1V1H0Z M.247 .0345H.845 V.216Q.845 .229 .862 .240 L.932 .276Q.944 .282 .9585 .282 V.859H.839Q.814 .859 .799 .877 L.716 .949Q.699 .9655 .680 .9655 H.320Q.301 .9655 .284 .949 L.201 .877Q.186 .859 .161 .859 H.0415V.141A.182 .121333 0 0 0 .247 .0345Z" />
    </clipPath>
    <linearGradient id="attack-steel"><stop offset="50%" stopColor="#b5e4fa" /><stop offset="50%" stopColor="#85b8ec" /></linearGradient>
    <linearGradient id="attack-gold"><stop offset="50%" stopColor="#ffd363" /><stop offset="50%" stopColor="#f7aa60" /></linearGradient>
    </defs>
  </svg>
}

export function moveFoil(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || !matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return
  const card = event.currentTarget
  const box = card.getBoundingClientRect()
  const x = Math.min(100, Math.max(0, (event.clientX - box.left) * 100 / box.width))
  const y = Math.min(100, Math.max(0, (event.clientY - box.top) * 100 / box.height))
  card.style.setProperty("--pointer-x", `${x}%`)
  card.style.setProperty("--pointer-y", `${y}%`)
  card.style.setProperty("--tilt-x", `${(y - 50) / 3.5}deg`)
  card.style.setProperty("--tilt-y", `${(50 - x) / 3.5}deg`)
  card.style.setProperty("--background-x", `${37 + x * .26}%`)
  card.style.setProperty("--background-y", `${33 + y * .34}%`)
  card.style.setProperty("--foil-strength", "1")
}

export function resetFoil(card: HTMLElement) {
  for (const prop of ["--pointer-x", "--pointer-y", "--tilt-x", "--tilt-y", "--background-x", "--background-y", "--foil-strength"]) {
    card.style.removeProperty(prop)
  }
}

const gems = ["mint", "violet", "blue", "rose"]

export function HeroCardFace({ name, art, fallback, hp, maxHp, atk, block, bond, breach = 0, frameRef }: {
  name: string; art: string; fallback?: boolean; hp: number; maxHp: number;
  atk: number; block: number; bond: number; breach?: number; frameRef?: Ref<HTMLSpanElement>;
}) {
  // The red interior of the 64px icon runs between rows 13 and 49.
  const heartInset = ((49 - 36 * hp / maxHp) / 64) * 100

  return <span className="card-frame hero-tilt show-values" ref={frameRef} aria-hidden="true">
    <span className={"portrait" + (fallback ? " portrait-fallback" : "")}>
      <img src={art} alt="" draggable={false} />
      <span className="hero-shine" />
      <span className="hero-ridges" />
    </span>
    <span className="rim" />
    <span className="corner life">
      <img className="icon life-empty" src={heart} alt="" />
      <img className="icon life-fill" src={heart} alt="" style={{ clipPath: `inset(${heartInset}% 0 0)` }} />
      <span className="sample-value">{hp}</span>
    </span>
    <span className="corner bond">
      <span className="diamonds">{gems.map((gem, index) => {
        const lit = index < bond
        return <span key={gem + (lit ? ":lit" : ":dim")} className={`gem ${gem}${lit ? " on" : ""}`} />
      })}</span>
    </span>
    {breach > 0 && <span className="hero-breach">破绽 {breach}</span>}
    <span className="corner attack">
      <span className="symbol sword">
        <svg viewBox="0 0 64 84">
          <g stroke="var(--icon-outline)" strokeWidth="5.8" strokeLinejoin="round">
            <path d="M11 29H53V52Q53 58 49 63L35 79Q32 82 29 79L15 63Q11 58 11 52Z" fill="url(#attack-steel)" />
            <rect x="24" y="4" width="16" height="23" rx="6" fill="#ef936e" />
            <rect x="5" y="22" width="54" height="12" rx="5" fill="url(#attack-gold)" />
          </g>
        </svg>
        <span className="sample-value">{atk}</span>
      </span>
    </span>
    <span className="corner defense"><span className="symbol shield" /><span className="sample-value">{block}</span></span>
    <span className="unit-name">{name}</span>
  </span>
}
