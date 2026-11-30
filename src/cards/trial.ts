import { HERO_POOL } from "./roster"
import type { HeroSpec, TrialAim } from "../engine/types"

export type Role = HeroSpec["bondId"]
export type TrialCard = {
  id: string
  name: string
  cost: number
  family: "move" | "tactic"
  aim: TrialAim
  type: string
  text: string
  owner?: Role
  exhaust?: true
}

const entries: TrialCard[] = [
  {"id":"C01","name":"直击","cost":1,"family":"move","aim":"enemy","type":"攻击","text":"造成 A 点伤害。"},
  {"id":"C02","name":"双斩","cost":2,"family":"move","aim":"enemy","type":"攻击","text":"打两次，每次 max(1，A－1) 点伤害。"},
  {"id":"C03","name":"破盾斩","cost":1,"family":"move","aim":"enemy","type":"破盾","text":"移除至多 3 盾，再造成 max(1，A－1) 点伤害。"},
  {"id":"C04","name":"压制","cost":1,"family":"move","aim":"enemy","type":"打断","text":"打 2，额外削 2 架势。"},
  {"id":"C05","name":"追击","cost":1,"family":"move","aim":"enemy","type":"攻击","text":"打 2。若出牌时目标生命不高于上限的一半，改为打 4。"},
  {"id":"C06","name":"重劈","cost":2,"family":"move","aim":"enemy","type":"攻击","text":"造成 A＋4 点伤害。"},
  {"id":"C07","name":"格挡","cost":1,"family":"tactic","aim":"self","type":"护盾","text":"自身得 5 盾。"},
  {"id":"C08","name":"掩护","cost":1,"family":"tactic","aim":"ally","type":"护盾","text":"指定队员得 4 盾。"},
  {"id":"C09","name":"铁壁","cost":2,"family":"tactic","aim":"ally","type":"护盾","text":"目标得 9 盾。"},
  {"id":"C10","name":"急救","cost":1,"family":"tactic","aim":"ally","type":"治疗","text":"目标回 3 生命。"},
  {"id":"C11","name":"回春","cost":2,"family":"tactic","aim":"self","type":"治疗","text":"每人回 2 生命。本场战斗消耗。","exhaust":true},
  {"id":"C12","name":"筹划","cost":1,"family":"tactic","aim":"self","type":"调度","text":"看牌库顶至多 3 张，取 1 张，其余任意顺序放回牌库顶。"},
  {"id":"C13","name":"集气","cost":0,"family":"tactic","aim":"self","type":"资源","text":"回复 1 行动点。全队每轮限出 1 张。本场战斗消耗。","exhaust":true},
  {"id":"C14","name":"换阵","cost":1,"family":"tactic","aim":"other","type":"换位","text":"目标出战并得 4 盾。此牌换人免额外费用。"},
  {"id":"C15","name":"卸力","cost":1,"family":"tactic","aim":"self","type":"减伤","text":"对当前预告中的敌招施加减伤 3。"},
  {"id":"C16","name":"留手","cost":1,"family":"tactic","aim":"self","type":"调度","text":"抽至多 2 张，然后将任意 1 张手牌置于牌堆顶。"},
  {"id":"S01","name":"炽拳","cost":2,"family":"move","aim":"enemy","type":"攻击","text":"造成 A＋5 点伤害。若此牌击倒目标并且出牌时目标有架势，自己得 3 盾。","owner":"senos"},
  {"id":"S02","name":"折锋","cost":1,"family":"move","aim":"enemy","type":"打断","text":"打两次，每次 1 点，额外削 2 架势。","owner":"novelle"},
  {"id":"S03","name":"藏码","cost":1,"family":"move","aim":"enemy","type":"调度","text":"出牌时先看牌库顶至多 2 张，可调换顺序，然后打 3。","owner":"andrei"},
  {"id":"S04","name":"血线追袭","cost":1,"family":"move","aim":"enemy","type":"攻击","text":"造成 A 点伤害。若出牌时目标生命不高于上限的一半，则加 2 伤。","owner":"cahir"},
  {"id":"S05","name":"花信","cost":1,"family":"move","aim":"ally","type":"治疗","text":"目标得 2 盾，然后回 2 生命。","owner":"seranya"},
  {"id":"S06","name":"凿甲","cost":1,"family":"move","aim":"enemy","type":"破盾","text":"移除至多 5 盾，再打 2。本牌连同接印实际移除至少 3 盾时，自己得 2 盾。","owner":"kaz"},
  {"id":"S07","name":"盾击","cost":1,"family":"move","aim":"enemy","type":"护盾","text":"打 2，自身得 3 盾。","owner":"joseph"},
  {"id":"S08","name":"王令","cost":1,"family":"move","aim":"enemy","type":"减伤","text":"打 2。若此击未击倒目标，对当前预告中的敌招施加减伤 2。","owner":"king"},
]
export const TRIAL_CARDS: Readonly<Record<string, TrialCard>> = Object.fromEntries(entries.map(card => [card.id, card]))
export const TRIAL_SPECIALTIES = Object.fromEntries(entries.flatMap(card => card.owner ? [[card.owner, card]] : [])) as Record<Role, TrialCard>

export type TrialLineup = readonly [Role, Role, Role]

export function isTrialLineup(roles: readonly Role[]): roles is TrialLineup {
  return roles.length === 3 && new Set(roles).size === 3 && roles.every(role => Object.hasOwn(TRIAL_SPECIALTIES, role))
}

type TrialRole = HeroSpec & { relayText: string; skillName: string }
const roles = [
  ["senos","塞诺斯",12,4,"打出伤害招式时，第一段伤害＋2。","崩拳","对敌方前排造成 6 伤害。"],
  ["novelle","诺薇尔",10,3,"目标亮着架势时，此牌额外削 2 架势。否则自身得 2 盾。","截锋","对当前预告中的敌招施加减伤 4。"],
  ["andrei","安塞尔",10,3,"可稳拿 2 盾，或猜牌库顶是招式还是战术。猜中此牌首段＋3 伤，猜错自己失去 2 生命。","亮底","手牌未满且弃牌堆有牌时，从弃牌堆选 1 张回手，再可调换牌顶两张。"],
  ["cahir","卡希尔",11,3,"若敌方前排在出牌时已处于半血线或以下，自己回 3 生命。","回涌","对敌方前排打 4，自己回复等同该击实际扣除的生命，最多 4。"],
  ["seranya","塞雷娅",9,2,"本牌结算后，使我方生命比例最低的存活队员回 3 生命。","春潮","我方所有存活队员各回 2 生命，当前前排额外得 2 盾。"],
  ["kaz","卡兹",11,3,"敌方前排有盾时，先去除至多 4 盾。无盾时，此牌对架势额外削 1。","崩甲","移除敌方前排全部护盾，再造成 3 伤害并额外削 1 架势。"],
  ["joseph","约瑟夫",14,2,"自身得 3 盾。","壁垒","指定一名存活队员得 7 盾并成为前排，这次换人免额外费用。"],
  ["king","金",10,2,"本牌结算后抽 1 张。抽到后将任意 1 张手牌置于牌堆底。","谋定","看牌库顶至多 3 张，选 1 张入手，其余任意顺序放回牌堆顶。"],
] as const

export const TRIAL_HEROES = Object.fromEntries(roles.map(([id, name, maxHp, atk, relayText, skillName, bondText]) => [
  id, { ...HERO_POOL.find(hero => hero.bondId === id), name, maxHp, atk, relayText, skillName, bondText },
])) as Record<Role, TrialRole>

export const PRESETS = [
  {"id":"counter","name":"截招队","heroes":["senos","novelle","seranya"],"deck":["C01","C01","C04","C04","C06","C07","C07","C08","C10","C12","C13","C15","S01","S01","S02","S02","S05","S05"],"description":"诺薇尔或压制负责打断。塞雷娅护住被锁定的队员，塞诺斯留炽拳终结。"},
  {"id":"gamble","name":"押注队","heroes":["andrei","kaz","king"],"deck":["C01","C01","C04","C04","C05","C07","C09","C10","C12","C12","C16","C16","S03","S03","S06","S06","S08","S08"],"description":"藏码安排可控赌局。卡兹拆盾，金调整手牌。用压制与铁壁应付蓄力重招。"},
  {"id":"guard","name":"反击队","heroes":["cahir","seranya","joseph"],"deck":["C01","C02","C03","C04","C05","C05","C07","C11","C14","C14","C15","C16","S04","S04","S05","S05","S07","S07"],"description":"约瑟夫先挡，塞雷娅稳住全队血线。卡希尔接印收掉半血目标。"},
] as const satisfies readonly { id: string; name: string; heroes: TrialLineup; deck: readonly string[]; description: string }[]

export type PresetId = typeof PRESETS[number]["id"]
