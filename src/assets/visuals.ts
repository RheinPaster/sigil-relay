import jade from "./jade.png"
import amber from "./amber.png"
import amethyst from "./amethyst.png"
import senos from "./hero-senos.jpg"
import novelle from "./hero-novelle.jpg"
import andrei from "./hero-andrei.jpg"
import seranya from "./hero-seranya.jpg"
import cahir from "./hero-cahir.webp"
import kaz from "./hero-kaz.webp"
import joseph from "./hero-joseph.webp"
import king from "./hero-king.webp"
import quan from "./boss-quan.webp"
import jinlin from "./boss-jinlin.webp"
import jinlinPhaseTwo from "./boss-jinlin-phase-two.webp"
import attack from "./hand-attack.jpg"
import guard from "./hand-guard.jpg"
import focus from "./hand-focus.jpg"
import draw from "./hand-draw.jpg"
import artC02 from "./trial-hand/C02.webp"
import artC03 from "./trial-hand/C03.webp"
import artC04 from "./trial-hand/C04.webp"
import artC05 from "./trial-hand/C05.webp"
import artC06 from "./trial-hand/C06.webp"
import artC08 from "./trial-hand/C08.webp"
import artC09 from "./trial-hand/C09.webp"
import artC10 from "./trial-hand/C10.webp"
import artC11 from "./trial-hand/C11.webp"
import artC12 from "./trial-hand/C12.webp"
import artC14 from "./trial-hand/C14.webp"
import artC15 from "./trial-hand/C15.webp"
import artC16 from "./trial-hand/C16.webp"
import artS01 from "./trial-hand/S01.webp"
import artS02 from "./trial-hand/S02.webp"
import artS03 from "./trial-hand/S03.webp"
import artS04 from "./trial-hand/S04.webp"
import artS05 from "./trial-hand/S05.webp"
import artS06 from "./trial-hand/S06.webp"
import artS07 from "./trial-hand/S07.webp"
import artS08 from "./trial-hand/S08.webp"
import { FOCUS, GUARD, INSIGHT, NORMAL_ATTACK } from "../cards/catalog"
import type { Hero, HeroSpec } from "../engine/types"

// D 可以直接替换同名透明图片，映射不包含战斗数值。
export const pieces: Record<Hero, { art: string; role: string }> = {
  甲: { art: jade, role: "铺场" },
  乙: { art: amber, role: "点火" },
  丙: { art: amethyst, role: "兑现" },
}

export const portraits: Record<HeroSpec["bondId"], string> = {
  senos, novelle, andrei, seranya, cahir, kaz, joseph, king,
}

export const bossPortraits: Readonly<Partial<Record<string, string>>> = { quan, jinlin }
export const bossPhaseTwoPortraits: Readonly<Partial<Record<string, string>>> = { jinlin: jinlinPhaseTwo }

export const handArt: Readonly<Partial<Record<string, string>>> = {
  [NORMAL_ATTACK]: attack,
  [GUARD]: guard,
  [FOCUS]: focus,
  [INSIGHT]: draw,
}

export const trialHandArt: Readonly<Record<string, string>> = {
  C01: attack,
  C02: artC02,
  C03: artC03,
  C04: artC04,
  C05: artC05,
  C06: artC06,
  C07: guard,
  C08: artC08,
  C09: artC09,
  C10: artC10,
  C11: artC11,
  C12: artC12,
  C13: focus,
  C14: artC14,
  C15: artC15,
  C16: artC16,
  S01: artS01,
  S02: artS02,
  S03: artS03,
  S04: artS04,
  S05: artS05,
  S06: artS06,
  S07: artS07,
  S08: artS08,
}
