# 合印 · 小队对战

Vite + React + TypeScript 的单机卡牌游戏。试玩入口提供三套三人预组，每队带 18 张牌，挑战两阶段首领乱拳。

## 启动

使用 Node.js 22.12 或更高的 LTS 版本。在仓库目录运行：

```sh
npm ci
npm run dev
```

打开终端打印的本地地址，选择预组、开局出战者和首领招式。固定牌序教学可以复现折锋截招和炽拳抢伤。地址后加 `?seed=10` 可以复现随机开局。

三人讨伐的卡池和队伍在 [试玩卡表](src/cards/trial.ts)，结算和预览在 [试玩引擎](src/engine/trial.ts)。原有四类手牌原型可通过 `?mode=classic&seed=8` 打开。

## 按角色接手

| 成员 | 起点 | 第一个可独立验证的改动 |
|---|---|---|
| A 引擎 | [公共类型](src/engine/types.ts)、[游戏入口](src/engine/game.ts)、[回归用例](tests/engine.test.ts) | 从已有局面增加一个边界用例，运行 `npm test`，固定牌序可重放。 |
| B 界面 | [对战页](src/ui/App.tsx)、[战场](src/ui/Battlefield.tsx)、[手牌](src/ui/Hand.tsx)、[样式](src/ui/style.css) | 用固定种子检查可打和禁用牌，界面从引擎读出实际牌面、行动点及禁用原因。 |
| C 内容 | [角色表](src/cards/roster.ts)、[牌表](src/cards/catalog.ts) | 在分支里修改卡面参数，运行类型检查与回归测试。 |
| D 视觉与交付 | [棋子素材映射](src/assets/visuals.ts)、[设计与验收安排](docs/设计文档.md) | 替换一张透明棋子图，在桌面与窄屏核对出战位和替补位，然后检查静态预览。 |

## 原型引擎接口

- `createGame(seed)` 返回初始快照和开局事件。玩家起手 5 张，行动点为 3/5。之后每回合加 3 点并抽 2 张，余点保留，超出 5 点的部分舍弃。敌人按意图行动。
- `handStatus(state)` 计算每张牌的实际牌面、行动点、基础伤害和可用性。普通攻击换人时即时转换，弃牌保留原始牌名。
- `applyAction(state, action)` 返回新快照与有序事件。无效目标、行动点不足或手中无牌时返回原快照和拒绝事件。
- [应用入口](src/main.tsx) 持有当前快照，结束回合后引擎依次结算敌方行动。UI 从事件生成战报，从快照渲染数值。
- `createGame(seed, lineup)` 可复现牌序和概率判定，`lineup` 可为甲、乙、丙分别分配角色。

## 验证与交付

```sh
npm test
npm run build
npm run preview
```

测试覆盖固定教学牌序、接印打断、转阶段、专属牌归属、押注调序、倒下补位与回合上限，以及原型引擎的规则回归。

`npm run build` 先作严格类型检查，再输出 `dist/`。用预览地址试玩后，D 可以将该目录作为 Qoder Sites 的静态交付物。图片和代码均随产物打包。

[设计文档](docs/设计文档.md) · [核心机制清单](核心机制清单.md)
