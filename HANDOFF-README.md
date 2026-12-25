# 赣博寻珍 · AR 数字特展｜灵纹守护战

本机交付版 ｜ 单人体验 ｜ 8 张卡、5 只灵纹精灵、20 个技能、4 类虚构对手、10 枚奖牌

[八张验收截图总览](artifacts/验收总览.png)　·　[源码验收数据](artifacts/spirits/report.json)　·　[构建版验收数据](artifacts/spirits-dist/report.json)

## 从这里开始

1. 把完整压缩包解压到本机。Windows 双击顶层的 **启动灵纹守护战.cmd**。保留服务窗口，游玩后按 Ctrl+C 停止。启动器优先用 Node，找不到时改用 Python 3。游玩使用随包的静态资源，无需 npm 安装。浏览器地址为 [AR 识卡](http://127.0.0.1:4173/ar.html)，原有的 [数字展厅](http://127.0.0.1:4173/gallery.html) 和 [五器雅集](http://127.0.0.1:4173/yaji.html) 也在同一服务。
2. **没有卡也能练习。** 识卡首页直接点「灵纹守护战」→「战斗」→「练习」。可试用 1 至 3 只 4 级精灵，任选四类对手和难度。第一回合选「灵纹守护」，下一回合即可试 60 灵力的第四招。
3. **正式游玩。** 用另一块屏幕打开 [02 伏虎闻香](target-src/02.png) 或打印。允许相机，将整张正面卡放入画面，稍等模型出现。提示「灵纹精灵已苏醒 · 琥烟」后，可跳过唤醒仪式，点顶部「精灵队伍」→「战斗」→「新手教学 · 迎战潜影」。卡片次序自由，一只精灵就能开战。扫描另外四张卡时先把前一张移出画面。图鉴中点击「查看精灵」直达对应养成页。
4. 点「陪伴精灵」增加亲密度，点「换装」佩戴装饰。识卡后「AR 展示」把精灵挂到当前卡上，点「收起精灵」移除。荣誉墙中「生成个人荣誉收藏卡」只收录已获得的奖牌。卡片为个人游戏纪念，不含馆方印章。
5. 端口固定为 4173，有利于下次读取同一来源的存档。若服务已在运行，直接打开其地址。服务只监听本机。手机使用另一个设备的回环地址无法访问本机服务。真机可把 `dist/` 放在手机本机回环服务或受信任的内网 HTTPS 测试环境。直接双击 HTML 会受浏览器模块与相机限制。没有部署或更新公网版本。

## 项目基线与解锁映射

旧 r9 文档记录七款，工作区现有 `assets/products.json`、`assets/targets.mind`、八份 GLB 与 `src/collection.js` 已是八项。旧资料只作历史参考。**图鉴依据两位字符串产品 ID 点亮。** 关联配置见 [spirit-data.js](src/spirit-data.js) 的 `pets[].sourceId`，与文创设计来源字段分开。识别索引为产品序号减一。

|卡图 / 图鉴 ID|实际条目|petId|精灵 / 属性|初始生命、攻击、防御|玩法|
|---|---|---|---|---|---|
|[02](target-src/02.png)|伏虎闻香 · 虎钮香炉|`huyan`|琥烟 · 烟|118 / 24 / 14|护盾、削弱|
|[03](target-src/03.png)|重檐灯影 · 楼阁夜灯|`yanguang`|檐光 · 光|108 / 21 / 13|治疗、破盾、揭示|
|[04](target-src/04.png)|衔月听风 · 桌上风铃|`xianfeng`|衔风 · 风|100 / 27 / 11|连击、净化|
|[05](target-src/05.png)|一扇江山 · 山水折扇|`shanqing`|扇青 · 山|116 / 23 / 15|护盾、守护|
|[06](target-src/06.png)|瓷楼初雪 · 楼阁飘雪球|`cixue`|瓷雪 · 雪|106 / 24 / 12|削弱、护盾|

01 伏鸟双尾青铜虎、07 青花釉里红楼阁谷仓、08 双面神人青铜头像保留展品介绍、原图鉴和共鸣流程。三张卡不发放精灵。精灵、对手与技能均为主题创作，不用于说明文物史实。

- `collection.mark()` 仅在新增条目时调用 `onFirstLight`。`immersive.js` 把产品 ID 交给 `game.unlock`，查表、去重、自动填充未满的队伍、检查五器同辉、立即写存档，刷新图鉴并提示。重复识别不会加经验或重播精灵奖励。
- 兼容已点亮的旧图鉴。首次使用新版时，根据旧图鉴补齐缺失精灵。所有权在游戏记录里去重。只有主动执行游戏重置后，需要从养成页重新领取已点亮的精灵。未点亮只能查看预览。
- `index.html` 与 `ar.html` 是同一份识卡入口。原展厅改为 `gallery.html`。旧的 `?item=` 展品深链在初次进入时保留展厅落点。游戏只使用既有面板栈，养成、编队、战斗、奖牌、战果、确认框均不跳页。设计转译进行中禁止开战和恢复战斗。
- 精灵是当前 MindAR 目标下的独立 Three.js Sprite，使用角色 SVG。主动收起、丢失目标、换卡或离页释放自有贴图和材质。模型、场景与视频共用原实例。未改变文物模型材质。图片为平面精灵，文物与文创继续使用原三维模型。

## 战斗与养成

[战斗引擎](src/spirit-combat.js) 不访问页面，技能与敌人共用配置效果器。各技能的威力、消耗、效果顺序和对手动作循环以 [配置](src/spirit-data.js) 为准。

- 等级 1 至 10，生命、攻击、防御分别为 `round(基础值 × (1 + 成长率 × (等级 − 1)))`，成长率依次为 8%、7%、6%。升级消耗依次为 50、70、90、110、130、150、170、190、210，余量顺延，满级经验记 0。第 1、2 招在 1 级可用，第 3 招在 2 级解锁，第 4 招和「灵纹显现」在 4 级解锁。显现、亲密和奖牌装饰不加属性。
- 每只精灵独立记录亲密值，每次打开页面每只最多增加 5 点，累计上限 100。5 点解锁伴月结，4 级可选灵纹光环。每枚奖牌解锁对应徽饰。
- 每战满生命、0 盾、50 灵力，上限 100。先扣技能消耗，回合结束仍在场且有生命时回复 10。主动换宠耗一回合，换上者承受原定行动并回复灵力。灵力暂退后选替补不耗回合。主动守护零消耗，当回合受击减伤 40%，回灵 20，和常规回复互斥。击败敌方立刻结算。
- 风散烟，烟遮光，光融雪，雪覆山，山挡风。正向倍率 1.30，反向 0.75，其余 1.00。攻击计算顺序如下。

```text
基础量 = 威力 + 攻击 × 0.4 − 防御 × 0.35
削弱后 = 基础量 × 相性 × 本次浮动 × 难度伤害倍率 × (1 − 削弱率)
伤害 = max(3, round(削弱后 × (1 − 守护率)))
吸收 = min(当前盾值, 伤害)
生命减少 = min(当前生命, 伤害 − 吸收)
```

- 难度伤害倍率只用于敌方攻击。护盾和治疗按配置中的基础量加属性系数、四舍五入。治疗不超过上限。削弱区分「下一次行动」和「下一次攻击」，只在对应时机消耗。相同状态刷新，护盾可累加。扇青的技能守护延续至下次受击。净化移除自身削弱。檐光的月窗照明先破盾 12、揭示遮蔽再攻击。衔风的三铃交错显示三段，伤害只算一次。
- **以巧取胜** 只统计带「高伤害」标记的敌方动作。沿用相同浮动、相性、难度和削弱，去掉盾和守护得到 `估算 = max(3, round(削弱后))`。有守护或实际吸收，且 `伤害 − 吸收 ≤ 估算 × 0.70` 时记 1 次。比较在剩余生命截断前完成，避免残血虚增。单纯削弱不计入。累计 2 次达成。
- 建局取一个无符号 32 位种子，在状态中保留 `seed` 和游标 `rng`。每次伤害推进一次 `rng = (1664525 × rng + 1013904223) mod 2^32`，浮动 `0.95 + 0.10 × rng / 2^32`。同一配置、种子和动作序列通过 `replay(config, actions)` 可复现。暂停、展开菜单、播放反馈不取随机数。
- 流程为 `idle → player_turn → resolving_player → enemy_turn → resolving_enemy → player_turn / replacement / result`。玩家先手，目标生命归零可提前进入结果。点击技能后克隆当前状态并一次完成整轮，保存后播放反馈。动画期间锁定重复输入。关掉战斗时丢弃剩余动画，保留已结算节点和种子。关闭战果再打开也不重复记奖。战果选择下一场、返回养成或返回 AR 可结束回看。

### 对手、奖励和奖牌

|虚构盗掘者|属性 / 基础生命、攻击、防御|正式开放|行动顺序|
|---|---|---|---|
|潜影|烟 · 90、20、8|默认|影袭 20 → 轻雾干扰 10 及削弱 15% → 退后重整 +16 盾|
|强取|山 · 118、24、11|默认|重击 28 高伤害 → 强攻 20 → 固守 +22 盾|
|混淆|光 · 108、23、10|1 胜|眩光 22 → 迷纹削弱 20% → 护幕 +20 盾 → 光影遮蔽 → 眩光 25 → 回到迷纹|
|灵纹头目|雪 · 165、26、13|3 胜|雪幕 24 → 寒纹 12 及削弱 20% → 凝聚 +22 盾。生命降至一半及以下先兑现已预告的行动，下回合切换到寒潮强袭 32 → 灵力压迫 14 及削弱 25% → 循环护盾 +24|

三档均显示具体意图。混淆的遮蔽只隐藏下一次意图细节，动作和威力已经确定。揭示不改伤害。正式战斗每队 1 至 3 只，练习另选试用阵容。

|难度|敌方生命倍率|敌方伤害倍率|正式胜利全队每只|未入队每只|
|---|---:|---:|---:|---:|
|见习|0.90|0.85|45|11|
|标准|1.00|1.00|65|16|
|挑战|1.15|1.12|90|22|

- 教学计入正式战绩，固定见习潜影。胜利时出战队伍全员得全额，未入队者得 25% 向下取整。失败仅队内每只得 10 点，不计胜场。满级不再积累。练习只记练习胜负，不影响正式经验、奖牌或上一场正式胜负。撤退或刷新未决对局均无本场奖励，已结算收益保留。
- 总胜场依次解锁初次守护（1）、灵纹巡守（3）、雅集护卫（5）、文物守望者（8）、千年守望勋章（12）。特殊条件为获胜对局中实际登场过 3 个不同的已拥有精灵、有效防御 2 次、克制伤害 5 次、集齐五只、正式失败后下一场正式结算取胜。正式战斗中的防御和克制在胜负结算时累计。荣誉墙为未获得的奖牌显示轮廓与条件。重复达成不再次发放。
- 使用普通 SVG 文件，角色轮廓取材自虎钮与烟带、飞檐与月窗、弯月和三铃、山色扇骨、瓷楼与雪晶。荣誉收藏卡用本地 Canvas 生成 960 × 1380 PNG。游戏不添加音效或自动播放音频，原展厅的讲解仍由原界面控制。

## 本机进度

新键 **`tiger-bird-spirits-v1`**，原图鉴键 `ganbo-collection-v2` 仍归原图鉴模块管理。精灵重置只写新键。以下是一场单精灵教学战胜利后、下一场尚未开始的结构示例。日期来自设备本地时钟。

```json
{
  "version": 1,
  "pets": {
    "huyan": {"unlocked":true, "level":1, "xp":45, "bond":0, "appearance":"default"}
  },
  "team": ["huyan"],
  "stats": {
    "wins":1, "losses":0, "practiceWins":0, "practiceLosses":0,
    "typeAdvantageHits":0, "tacticalDefenses":0,
    "winners":["huyan"], "lostLastBattle":false, "comeback":false
  },
  "medals": ["win1"],
  "dates": {"win1":"2026-12-25"},
  "cosmetics": ["win1"],
  "activeBattle": null,
  "settings": {"soundEnabled":false},
  "resetSources": []
}
```

- `pets` 只保存已拥有精灵的成长数据。平时由等级推导生命、攻击、防御。`activeBattle` 是空值或一份待操作的对局快照，含 `team, active, enemy, difficulty, practice, tutorial, seed, rng, foe, phase, move, turn, node, history, events, hits, tactics, used, outcome`，并按实际情况附加 `trace, boosted`、临时生命、灵力、盾和状态。`resetSources` 标记原图鉴已点亮但主动重置后待重新领取的卡。
- 解锁、陪伴、换装、编队、建局、整回合、重置、撤退时写入。结算在同一写入中清空战斗快照并合并经验、奖牌和战绩。动画帧不写存档。刷新时丢弃未完成对局，正式战斗提示「上一场未完成的战斗已结束」。
- 恢复时按已知 ID 白名单、队伍去重与上限、等级及经验边界、已获奖牌和装饰资格过滤。坏 JSON、版本异常、权限或配额问题会切换为内存并提示。当前会话可继续，关闭或刷新会丢失未成功写入的进度。存档由浏览器按协议、主机和端口隔离，无登录、上传或同步。多个标签页同时游玩没有跨页合并机制，建议同一浏览器只打开一局。
- 「奖牌」→「重置全部精灵游戏数据」→ 二次确认会一并清空精灵、队伍、战绩、外观和奖牌，保留原图鉴与五器雅集。遮罩、关闭键或返回可以取消。重置不会取消当前页面已经使用的陪伴次数。

## 代码与素材清单

解压后的快速指引见 [快速上手](../灵纹守护战-快速上手.txt)。当前工作区原工程以静态 `dist/` 为基线，已在 `gan-ar/` 恢复可编辑入口、脚本和资源。修改根目录源码后运行 `npm run build` 同步到 `dist/`。旧版离线单文件仍是展厅和唤醒令演示，灵纹守护战通过本地服务打开。

|类别|路径及改动|
|---|---|
|入口|`index.html`、`ar.html` 同步识卡页、顶部入口和三层游戏抽屉。`gallery.html` 保留原展厅，`yaji/play.js` 对应更新返回路径。|
|集成|`src/collection.js` 首次点亮回调与图鉴按钮。`src/immersive.js` 连接解锁、提示和原面板。`src/panel-manager.js` 支持逐层和整栈返回。`src/ar.js` 按目标加载模型和返回展厅。`src/ar-gestures.js` 打开面板时保留操作姿态。`assets/hotspots.json` 补充艺术化表达说明。|
|核心新增|`src/spirit-data.js` 配置，`src/spirit-combat.js` 战斗，`src/spirit-storage.js` 存档，`src/spirit-game.js` 成长与结算，`src/spirit-ui.js` 抽屉、战果和收藏卡，`src/spirit-ar.js` 附加图层，`src/spirit.css` 布局、动效与视频适配。|
|原创图形|`scripts/draw-spirits.mjs` 输出 `assets/spirits/`。角色为 huyan、yanguang、xianfeng、shanqing、cixue。对手为 shade、force、dazzle、chief。奖牌为 win1、win3、win5、win8、win12、trio、tactic、counter、five、return。共 19 个 SVG。|
|工程|`package.json`、`package-lock.json`、`.gitignore`、`scripts/build.mjs`、`scripts/start.mjs`、`scripts/static-server.mjs`。工作区上一级的 `启动灵纹守护战.cmd`、`打开展厅.py`、`offline.py` 分别提供启动、展厅兼容与旧单文件入口适配。|
|自动验收|`scripts/spirit-unit.test.mjs`、`scripts/test-spirits.mjs`、`scripts/spirit-browser.mjs`、`scripts/spirit-layout.mjs`、`scripts/test-start.py`、`scripts/test-balance.mjs`、`scripts/test-connections.mjs`。`scripts/acceptance-board.mjs` 汇总截图，`scripts/package-delivery.py` 打包并校验。|
|继承回归|`scripts/test-immersive.mjs`、`test-hotspots.mjs`、`test-regressions.mjs`、`test-browser.mjs`、`test-awakening.mjs`、`test-narration.mjs`。历史 `test-lab.mjs` 保留。|
|交付|`HANDOFF-README.md`、历史归档 `r9-HANDOFF-README.md`、`artifacts/` 截图和测试记录。压缩包根目录另附完整文件清单。|

## 怎么复现

运行环境为 Windows、Node.js 22.23.4、npm 10.9.9、Playwright 1.66.1 和无头 Chromium。所有浏览器测试都由脚本在本机创建临时服务并清理。在新电脑上从 `gan-ar` 目录运行以下命令即可安装验收依赖并重建。

```sh
npm ci
npx playwright install chromium
npm run build
npm run dev
```

`npm run dev` 提供 `dist/` 的本机服务，编辑根目录后要重新 build。浏览器脚本会单独启动本地随机端口，跑验收不需要保留 dev 服务。`scripts/test-start.py` 需要 4173 端口空闲。原 SVG 可用 `node scripts/draw-spirits.mjs` 再生成。

### 验收记录

下表所列项目均已执行，最终运行均通过。两份精灵浏览器报告分别记录 6 场正式胜利、1 场正式失败、1 场练习胜利、8 枚奖牌。源码和构建版各有 13 张浏览器截图及 1 张实际下载的 PNG 荣誉卡。

|实际命令|核对范围|输出|
|---|---|---|
|`npm run test:unit`|20 通过，0 失败。25 对相性、5 组 10 级数值、20 技能、效果持续时间、同种子重放、存档、胜负与奖牌正反例|[日志](artifacts/unit.log)|
|`node scripts/test-balance.mjs` 及追加 `--root=dist`|五只各 256 个固定种子的 1 级单精灵教学战。仅用第一招，均在 3 至 6 回合完成。另用衔风连续挑战潜影 13 场，核验 1、3、5、8、12 胜，13 胜时达到 10 级|[源码](artifacts/balance.log) · [构建](artifacts/balance-dist.log)|
|`npm run build`|检查顺序、识别图、模型和入口，静态资源同步成功。另逐文件比较源码与 dist|[日志](artifacts/build.log)|
|`node scripts/test-spirits.mjs` 和 `node scripts/test-spirits.mjs --root=dist`|完整浏览器操作、扫描与多局战斗。详见下节|[源码](artifacts/spirits/report.json) · [构建](artifacts/spirits-dist/report.json)|
|`npm test` 和 `npm run test:dist`|原沉浸体验各 25 组检查，含展品介绍、手势、转译、讲解、图鉴、浏览器返回、合影和共鸣|[源码](artifacts/immersive.log) · [构建](artifacts/test-dist.log)|
|`node scripts/test-regressions.mjs` 及追加 `--root=dist`|模型加载失败与手动重试、详情关闭、面板栈、合影计数、唤醒丢卡和证书，共 6 组|[源码](artifacts/reg.log) · [构建](artifacts/reg-dist.log)|
|`node scripts/test-hotspots.mjs` 及追加 `--root=dist`|23 组热点文案检查，01、06、07 三个目标的 AR 热点实测|[源码](artifacts/hotspots.log) · [构建](artifacts/hotspots-dist.log)|
|`node scripts/test-browser.mjs`|8 款卡面、8 款模拟识别与模型变换、4 档视口、底部四个按钮|[源码](artifacts/browser.log)|
|`node scripts/test-awakening.mjs`|10 组仪式与降级检查|[源码](artifacts/awakening.log)|
|`node scripts/test-narration.mjs` 及追加 `--root=dist`|无自动播放、两句顺序、暂停、继续、重播、静音、进度和布局|[源码](artifacts/narration.log) · [构建](artifacts/narration-dist.log)|
|`node scripts/test-connections.mjs` 及追加 `--root=dist`|旧 08 深链进入展厅、切换到对应识卡页、进入五器雅集、回展厅再进 02 识卡和精灵抽屉|[源码](artifacts/links.log) · [构建](artifacts/links-dist.log)|
|`python -X utf8 scripts/test-start.py`|Node 和 Python 两条启动路径，关闭自动弹窗，逐字节核对本机入口及关键资源，含 08 模型|[启动日志](artifacts/launch.log)|

### 浏览器场景与边界

- [识卡流程](scripts/test-spirits.mjs) 用 Canvas 产生视频流，替代摄像头输入。画面来自项目 `target-src` 的真实卡图，先后放入 02、03、02、04、05、06。由 MindAR 识别、原图鉴点亮、UI 发放精灵。测试不会直接写胜场、授予精灵、派发识别成功事件或绕过战斗。模拟异常存储的两个独立上下文分别放入损坏 JSON 和令新键写入抛出配额异常。
- 390 × 844 主流程通过按钮实际打出 6 胜、1 负、1 场练习胜利，另有主动撤退和刷新中止。第 5 胜时截图记录 8 枚奖牌，包括全部 5 枚特殊奖牌。最后一场正式胜利刷新后逐项比较整个存档。8 和 12 胜由纯引擎测试覆盖，浏览器主流程未打到 12 胜。
- 核对攻击、护盾、治疗、削弱、遮蔽和揭示、换宠、暂退替补、第四技能与灵力不足。中途返回后种子和全部对局状态保持一致。额外在正常动画刚开始时返回，恢复为第 2 回合、70 灵力。减少动态效果时也能完成对战。验证了转译阻止开战、语音进度、模型角度和当前图鉴。
- 在主动刷新前，整个扫描与游戏主流程只请求 1 次相机，场景、视频流和首个 GLB 对象引用相同。真实文档导航、`window.open`、新标签页、控制台错误、HTTP 4xx / 5xx 均为 0。主动刷新和跨功能入口回归另测。375 × 812、390 × 844、1440 × 1000 检查游戏面板横向溢出和控件至少 44 × 44 CSS 像素。
- [布局脚本](scripts/spirit-layout.mjs) 默认在 1440 宽完成非精简动画、暂停、恢复、意图揭示与撤退的检查，再按竖版视频切换到 390 宽识别 04 卡。调试时在 1440 宽全屏和从 1440 切到 390 后各出现过 04 卡模拟识别超时。全宽重跑通过，保留 [全宽实测记录](artifacts/desktop-camera.json)。同机同时运行两个重负载浏览器时可能需要单独复测。要将 1440 保持到识卡结束，可追加 `--desktop-camera`。该项对软件 WebGL 机器负载敏感。
- 初次测试发现相机视频层引起横向溢出，已修正裁切。换卡测试现会先移开旧卡，避免继续跟踪前一目标。动画中断测试曾命中暂停页后方的同名「撤退」按钮，点击选择器现限定在最上层可操作面板。单精灵挑战的满级边界按经验表校正为累计 1170 点，12 场挑战共 1080 点。
- 旧回归脚本按八项产品 ID、图鉴键、现有卡片文案和 06 号热点 ID 更新。老讲解测试假定 4 段、25 至 35 秒，当前 `assets/audio/narration.json` 明确为 2 段、15.458 秒。按清单逐句核对，仍检查完整播放与进度 100%。早期草图检查脚本在灵力不足时尝试高消耗技能，正式测试改为先核对禁用再回灵施放。
- 没有运行只服务旧版 `lab.html` 的 `scripts/test-lab.mjs`，当前项目没有该页。`test-awakening.mjs`、`test-browser.mjs` 额外回归只在源码运行。未进行公网发布、真机系统权限交互或现场纸卡测试。上述图像识别使用模拟相机。需在 iOS Safari、Android Chrome 和现场常用设备复核相机授权、镜头方向、印刷尺寸、暗光反光、移卡重获、同时入镜多张卡、系统返回手势、相册保存和长时间发热。浏览器自动化不能代表真机帧率。

### 截图与导出样张

[总览图](artifacts/验收总览.png) 中的八张图均为浏览器画面截取。点下方链接可打开原尺寸 PNG。

|首次识别|养成|编队|战斗|
|---|---|---|---|
|[01 苏醒提示](artifacts/spirits/01-unlock.png)|[02 琥烟状态](artifacts/spirits/02-growth.png)|[03 三只同行](artifacts/spirits/03-team.png)|[04 重击意图](artifacts/spirits/04-intent.png)|
|[05 克制与盾挡](artifacts/spirits/05-advantage.png)|[06 升级与新技能](artifacts/spirits/06-win.png)|[07 荣誉墙](artifacts/spirits/07-medals.png)|[08 小屏 375](artifacts/spirits/08-small.png)|
|[09 AR 图层](artifacts/spirits/09-ar.png)|[10 荣誉卡预览](artifacts/spirits/10-card.png)|[11 桌面 1440](artifacts/spirits/11-desktop.png)|[12 入口](artifacts/spirits/12-entry.png)|
|[13 灵纹显现与徽饰](artifacts/spirits/13-bloom.png)|[实际下载的荣誉卡](artifacts/spirits/collection-card.png)|[构建版截图目录](artifacts/spirits-dist/)|[五张唤醒卡](../灵纹守护战-五张唤醒卡.zip)|

汇总用 `node scripts/acceptance-board.mjs`，打包校验用 `python -X utf8 scripts/package-delivery.py`。后者读取当前交付目录内的验收日志与截图，核验两套浏览器报告、源码与构建一致性，以及两个 ZIP 中的文件。工程包不包含本机依赖目录、Git 历史和浏览器缓存。
