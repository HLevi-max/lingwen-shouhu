# 虎鸟和鸣 · 单页沉浸式 AR 交接包（r9）

> 历史归档。以下七卡项目的地址、发布状态、脚本和说明仅供溯源。当前八卡版请阅读同目录的 [HANDOFF-README.md](HANDOFF-README.md)。

> **English summary**: a finished, published single-page mobile AR experience for the "Tiger & Bird" museum cultural-creative line (7 products). Live at https://2vj3hfwdhe7pk.ok.kimi.link (version `1a298ced-f3d2-8aed-8000-0000a5c9b0c5`, published 2026-12-21), covered by 7 Playwright acceptance suites that pass locally (source + dist/) and against the public URL. Plain JavaScript + A-Frame + MindAR, fully static. Read `01-项目现状与文档/虎鸟和鸣_AI接续开发交接.md` first, then the section map below, then the code. Extend the existing implementation; do not rewrite from scratch; keep the constraints in section 3.

本包把"虎鸟和鸣"AR 文创作业的**全部可交接内容**整理成一份可以直接发给其他 AI 的结构化压缩包：文档、可运行源码、印刷与素材、源模型、交付演示物、验收证据，并附一份机器可读清单（`MANIFEST.json`，含每个文件的字节数与 SHA256）。

---

## 0. 给接手的 AI：先做这三件事

1. **先读** `01-项目现状与文档/虎鸟和鸣_AI接续开发交接.md`（项目基线、目录、数据、发布流程），再读 `01-项目现状与文档/单页沉浸式AR说明.md`（交互与视觉全貌），最后以磁盘里的实际代码为准。**如果文档与代码冲突，先指出差异，不要猜测。**
2. **红线不可破**：见第 3 节。单页同 URL、场景不重建、声音不自动播放、触控区 ≥44px、未核实信息保留占位、`index.html` 与 `ar.html` 必须完全一致、未经明确要求不得发布。
3. **改完必须验**：见第 4 节。源码、`dist/`、公开地址三处跑同一套验收脚本，结论一致才算完成。

另外，`01-项目现状与文档/虎鸟和鸣_AI接续提示词.txt` 是一份可直接贴给大模型的"接续开发提示词"，已包含基线、约束、执行方式与交付要求，可直接复用。

---

## 1. 本包分区导航

| 目录 | 内容 | 谁该看 |
| --- | --- | --- |
| `01-项目现状与文档/` | 说明文档、交接文档、接续提示词、`site.json`、7 份验收报告 JSON | **所有人先读这里** |
| `02-网站源码/` | 可直接运行的站点源码：`index.html` / `ar.html` / `lab.html` / `share-ar.html` / `compile.html`、`src/`、`assets/`、`vendor/`、`target-src/`、`scripts/`、`package.json` | 要改功能的人 |
| `03-印刷与素材/` | 七张实体小卡正反面、A4 打印稿与总览图、七款二维码、品牌与产品图版、参考图，以及生成这些物料的脚本 | 要改卡片/二维码/打印稿的人 |
| `04-三维源模型/` | 七个产品的源模型（`.blend` / `.glb`）与青铜虎原始资产 | 要改模型的人 |
| `05-交付与演示/` | 作业交付包（PPT、打印稿、页面快照）、演示用 PPT 与最终预览图 | 要交作业、做汇报的人 |
| `06-验收截图/` | 69 张各功能验收截图（权限、唤醒各阶段、热点、转译、语音、图鉴、合影、共鸣、证书、回归照片、公开地址截图） | 要看效果的人 |
| `README.md` | 本文件：入口说明、现状、红线、跑验命令、配方、已知问题 | **所有人第一份读这个** |
| `MANIFEST.json` | 机器可读清单：分区说明、每个文件的路径/字节/SHA256、被排除内容及理由 | 需要核对完整性或写自动化的人 |

---

## 2. 现在是什么状态

- **线上地址**：https://2vj3hfwdhe7pk.ok.kimi.link/ （公开，visibility: public）
- **网站 ID**：`1a28d49e-c942-86ba-8000-0000ad783edf`　**当前版本**：`1a298ced-f3d2-8aed-8000-0000a5c9b0c5`（r9，2026-12-21 发布）
- **线上发布包**：`artifacts/tiger-bird-immersive-site-20261221-r9.zip`（68 个文件，16,279,339 字节，根目录直接含 `index.html` 与 `ar.html`）
- **技术栈**：原生 JavaScript（ES Module）+ A-Frame 1.5.0 + MindAR 1.2.5 + THREE + Canvas + localStorage；纯静态网站，无后端、无账号、无数据库；识别、图鉴、合影、证书全部在本机浏览器完成。
- **体验主线**：扫描识别 → 文物唤醒（可跳过／可重播）→ 细节探索 → 设计转译 → 点亮图鉴 → AR 合影 → 七款共鸣与完成证书。

### 七款产品

| 编号 | 名称 | 类型 | 说明 |
| --- | --- | --- | --- |
| 01 | 伏鸟双尾青铜虎 | 展品本体 | 江西省博物馆藏商代青铜器（造型为项目自建三维模型，非扫描数据） |
| 02 | 双尾守护 | 金属徽章 | |
| 03 | 虎鸟同行 | 亚克力钥匙扣 | |
| 04 | 云雷留痕 | 冰箱贴 | |
| 05 | 踏卷阅千年 | 金属书签 | |
| 06 | 青铜能量 | 马克杯 | 杯口是产品部件，**不是文物原有结构** |
| 07 | 青花釉里红楼阁谷仓 | 展品本体 | 元代瓷器；模型 7.2 MB，**懒加载**（识别到该款才下载） |

### 已修复的缺陷（1～7 号，r8／r9 两轮）

| 编号 | 现象 | 修法要点 |
| --- | --- | --- |
| 1（高） | 谷仓模型下载失败后永久卡死，重扫也被挡住，错误面板一关就找不到重试 | `src/ar.js` 模型状态机 + 扫描界面常驻「重试模型」按钮 |
| 2（中） | 关闭细节说明连带隐藏「返回整体视角」 | 该行为是**有意设计**，改的是过期的验收断言 |
| 3（中） | 细节面板非栈顶关闭留下幽灵条目，手势被锁死 | `src/panel-manager.js` 按层摘除条目 + 历史深度修正 |
| 4（中） | 唤醒播完后小卡离场，收尾界面被静默关闭，2D 展品介绍入口不再出现 | `src/ar-awakening.js` 状态为 ready 时保留收尾界面 |
| 5（中） | AR 纪念卡把总数印成 6 | `src/photo.js` 统一取 COLLECTION_TOTAL（7） |
| 6（中） | 集齐后刷新拿不到证书 | `src/collection.js` 回填证书编号 + 图鉴内「查看本机证书」入口 |
| 7（中） | 三个验收脚本依赖已删除的旧产品页、只覆盖 01～06 | 按沉浸式单页口径重写并覆盖七款 |

---

## 3. 不可违反的约束（红线）

1. 从识别、唤醒、热点、语音、转译、图鉴、合影到证书，**全程同一个 URL、同一个 AR 场景**。
2. **禁止**用页面路由、`location.href`、`window.open`、新标签页、刷新或独立网页推进功能。
3. 开关面板**不得销毁或重建**相机、场景、模型；不得重新请求相机权限或要求重新识别。
4. 多层面板按打开顺序**逐层返回**；手机返回键、Esc、遮罩、关闭按钮优先关闭最上层。
5. 保留模型角度、语音进度、图鉴数据、转译前状态与当前流程文字。
6. 手机按钮触控区 **≥ 44×44 px**；背景不滚动，面板内部独立滚动。
7. 所有按钮必须有真实功能；动画可跳过并支持 prefers-reduced-motion。
8. **声音只能由用户主动开启**，进入页面不得自动播放。
9. 文物资料不足时用**可编辑占位**，不编造；艺术化演绎不得宣称为文物原状复原。
10. 未核实文物信息清单见 `01-项目现状与文档/单页沉浸式AR说明.md` 的"谷仓展签待核实项"，替换必须对照馆方展签或图录。
11. `index.html` 与 `ar.html` **必须完全一致**（改一个就同步另一个）。
12. **除非用户明确要求，否则不得发布**；发布后必须回读版本号并对公开地址重新验收。
13. 不伪造真机结果、公开访问结果、版本号或文件路径；模拟相机、事件注入、分享接口桩必须明确标注。
14. 不遗留后台服务器或 Node 进程。

---

## 4. 怎么跑、怎么验

### 环境

- Node.js 18+（本项目在 Node 24 上跑通）；Python 3.11 + Pillow（仅重出印刷物料时需要）；Blender CLI（仅重出渲染图时需要）。
- `npm install`（装 A-Frame / MindAR / Playwright / qrcode / jsqr）。

### 命令

```bash
npm run dev -- --port 7100        # 本地预览
npm run build                      # 生成 dist/（68 个静态文件）
npm test                           # 源码全流程验收
npm run test:dist                  # 构建产物验收
node scripts/compile-targets.mjs   # 改了实体小卡后必须重编译识别目标
```

### 验收脚本一览（都在 `02-网站源码/scripts/`）

| 脚本 | 覆盖什么 | 公开地址可用 | 大致耗时 |
| --- | --- | --- | --- |
| `test-immersive.mjs` | 主线全流程：权限、识别、唤醒、热点、转译、图鉴、合影、共鸣、证书、手势、无跳转无弹窗 | --base=<公开地址> | 4 min |
| `test-regressions.mjs` | 缺陷回归：#1 模型失败重试、#3 面板栈、#4 唤醒收尾、#5 纪念卡计数、#6 刷新取证书 | --base= / --root=dist | 5 min |
| `test-awakening.mjs` | 唤醒仪式：时长、锚点稳定、各阶段视觉、降级、重播、跳过 | --base= | 2 min |
| `test-hotspots.mjs` | 细节热点：文案长度、AR 高亮与坐标同步、关闭后回整体视角 | --base= | 3 min |
| `test-browser.mjs` | 浏览器冒烟：七款小卡逐一识别、四档视口、触控区、加载后不跳转、不弹新窗口 | --base= | 5 min |
| `verify-qrcodes.mjs` | 二维码与实体卡背回读比对（按链接清单遍历） | 否（读本地素材） | 10 s |
| `verify-public.mjs` | 公开站：页面就绪、模型与识别目标、二维码、公开地址 AR 识别 | --base= --qr --ar | 2 min |

**通过标准**：源码、`dist/`、公开地址三处结论一致，控制台错误 0，HTTP 4xx/5xx 为 0。

### 交接包自身：重新打包与自检

本交接包有两种形态，同一脚本生成，文件名固定在 `web-ar/artifacts/`：

| 包 | 命令 | 内容 | 体积 |
| --- | --- | --- | --- |
| 全量包 | `node scripts/package-handoff.mjs --profile=full` | 01～06 全部六个分区（文档 / 源码 / 印刷素材 / 源模型 / 交付演示 / 验收截图） | 约 207 MB |
| core 包 | `node scripts/package-handoff.mjs --profile=core` | 只含 01、02、06（文档 / 源码 / 验收截图），体积小，适合直接贴给 AI | 约 31 MB |

自检（**每次重新打包后都必须跑**，会逐条核对条目名、字节数与 SHA256）：

```bash
node scripts/verify-handoff.mjs ../artifacts/tiger-bird-ar-handoff-20261221-r9.zip
node scripts/verify-handoff.mjs ../artifacts/tiger-bird-ar-handoff-core-20261221-r9.zip
```

输出 `PASS` 才算包是好的。**踩坑提醒**：用 PowerShell 拼 zip 时，路径若经 `JSON.stringify` 传递，反斜杠会被翻倍，导致每个条目名被截掉前几个字符（文件内容完好、名字坏掉，且 `.NET`/解压工具都可能不报错）。本项目的打包脚本已改为 `-File` 传参、路径只走 `-LiteralPath`；若你要自己重写打包命令，务必用 `verify-handoff.mjs` 验一遍。

---

## 5. 代码结构速查

### 运行时代码（`02-网站源码/src/`）

| 文件 | 职责 |
| --- | --- |
| `immersive.js` | 入口：装配各模块、面板按钮、流程文字、展品入口、证书入口 |
| `ar.js` | AR 运行时：A-Frame 场景、7 个识别目标、确认／丢失／重扫、模型懒加载与失败重试 |
| `ar-awakening.js` | 唤醒仪式状态机（idle/playing/ready）、线稿／碎片／扁平层、降级与重播 |
| `ar-hotspots.js` | 3D 模型表面热点投影、高亮光圈、细节选择 |
| `detail-guide.js` | 细节说明层与「返回整体视角」的显隐规则 |
| `panel-manager.js` | 同 URL 面板栈、历史深度、逐层返回（**动它之前先读第 3 节第 4 条**） |
| `translation.js` | 设计转译时间轴、材质／线稿／扁平层插值、姿态与材质快照恢复 |
| `narration.js` | 本地音频播放、进度、逐句字幕 |
| `collection.js` | 图鉴双展品主位 + 五款文创、本机存储、证书编号、七款共鸣 Sprite |
| `exhibit.js` | 2D 展品介绍：底图编号标注与说明联动 |
| `photo.js` | 视频帧 + WebGL 合成纪念卡、JPG 下载、系统文件分享 |
| `ar-gestures.js` | 单指拖动旋转、双指缩放、角度提示、复位 |
| `style.css` / `immersive.css` | 基础样式 / 沉浸式单页覆盖样式 |
| `lab.css`、`pattern-lab.js`、`pattern-renderer.js` | 纹样实验室（`lab.html`，独立页面） |
| `share-ar.js` | 分享卡页面（`share-ar.html`，独立页面） |
| `main.js`、`product-hotspots.js` | **历史死代码**：旧产品页残留，构建时已排除，不要基于它改功能 |

### 数据

- `assets/products.json`：七款产品的名称、类型、模型路径、渲染图、卡片、包围盒、懒加载标记、介绍文案。
- `assets/hotspots.json`：仅 01 / 06 / 07 有细节热点（版本号 2，热点坐标对应模型表面）。
- `assets/narration.json`：语音稿与分段。
- `assets/targets.mind`：7 个识别目标（3,095,981 字节），由 `target-src/*.png` 编译而来。

### 关键 DOM 与调试钩子

- 调试钩子：`window.__webAR`（AR 运行时）、`window.__immersiveDebug()`（整体状态）、`window.__awakeningDebug()`、`window.__arHotspotDebug()`、`window.__canvasText`（纪念卡写下的文字）。
- 面板：`.immersive-panel` + `#collection-panel`、`#exhibit-panel`、`#certificate-panel`、`#photo-panel`、`#translation-panel`、`#narration-panel`、`#detail-panel`（AR 内非模态）。
- 持久入口：`#collection-progress`（图鉴）、`#exhibit-intro`（2D 介绍）、`#retry-model`（模型失败重试）、`#error-retry`、`#awakening-replay`。

---

## 6. 常见改动的完整配方

### 改实体小卡 / 识别图案（影响识别，必须重编译）

1. 改图：`03-印刷与素材/素材脚本/` 下的 make-cards.py 等（07 款的识别图案生成逻辑在 `02-网站源码/scripts/make-card-07.mjs`）。
2. 生成后必须：`node scripts/compile-targets.mjs` → 产出 `assets/targets.mind`。
3. 重出二维码：`node scripts/generate-qrcodes.mjs`（同步 `media/qr/二维码链接.json`）。
4. 重出打印稿：`node scripts/export-print-assets.mjs`（7 页 A4 + 1400×986 总览图）。
5. 重编译识别目标后**必须**跑 `test-browser.mjs`：七款都要真的识别成功，不能串卡。

### 改文案

- 产品介绍 → `assets/products.json` 的 description / tip。
- 热点文案 → `assets/hotspots.json` 的 knowledge（文物知识）/ design（设计依据）/ sourceStatus（basic / partial / placeholder / design-note）。
- 叙事与字幕 → `assets/narration.json` + `assets/narration-script.txt`。
- **未核实的文物信息一律留可编辑占位**，不要自行定论。

### 改视觉

- 沉浸式单页样式在 `src/immersive.css`；基础色板与图鉴样式在 `src/style.css`。
- 渲染图（图鉴主位、2D 介绍底图）由 `scripts/render-exhibit.mjs` / `scripts/render-granary.mjs` 从模型离线生成。

### 发布（仅在明确要求时）

1. `npm run build` → 跑 `npm run test:dist` 与 `node scripts/test-regressions.mjs --root=dist`。
2. 打包（**条目名必须正斜杠，根目录直接含 index.html**）：

   ```powershell
   Add-Type -AssemblyName System.IO.Compression
   Add-Type -AssemblyName System.IO.Compression.FileSystem
   $src='<web-ar>\dist'
   $zip='<web-ar>\artifacts\tiger-bird-immersive-site-<日期>-r<N>.zip'
   $fs=[System.IO.File]::Open($zip,[System.IO.FileMode]::Create)
   $archive=New-Object System.IO.Compression.ZipArchive($fs,[System.IO.Compression.ZipArchiveMode]::Create)
   Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
     $rel=$_.FullName.Substring($src.Length+1).Replace('\','/')
     [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$_.FullName,$rel,[System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
   }
   $archive.Dispose(); $fs.Dispose()
   ```

3. `kimix website validate static <zip>` → `kimix website publish 1a28d49e-c942-86ba-8000-0000ad783edf static <zip> --wait --json`。
4. 回读版本号 → 更新 `site.json` → 对公开地址重跑 `test-immersive.mjs --base=<公开地址>` 与 `verify-public.mjs --base=<公开地址> --qr --ar`。
5. 网址恒为 `https://2vj3hfwdhe7pk.ok.kimi.link/`，发布的是同一站点的新版本，不换地址。

---

## 7. 已知问题与未完成项

### 仍未修复的缺陷（已定位，有复现证据）

| 编号 | 现象 | 位置 | 建议方向 |
| --- | --- | --- | --- |
| 4 号残留 | 唤醒播完后小卡离场超 0.9 秒，收尾界面保留但流程文字仍停在"保持小卡在画面中" | `src/immersive.js` 的 product-target-lost | 目标清空后把流程文字回落为"自由探索" |
| 6 号残留 | 已集齐用户刷新后不会提示"可查看证书"，需自己打开图鉴 | `src/immersive.js` setup() | 初始化时若已认证，给一次轻提示 |
| 8（低） | 音频加载失败后"请重试"永远失败 | `src/narration.js` setSource / error 分支 | 失败时清 dataset.segmentId 以允许重试 |
| 9（低） | `src/ar.js` 残留"切换六款通用"文案，界面已是"七款通用" | `src/ar.js` scanPrompt / scheduleNotFound | 删除不可达的 locked 分支文案 |
| 10（低） | `src/main.js` 仍断言 6 款；ar-awakening 重复 dispose 共享贴图；ar-hotspots 材质 clone 后未释放原件；share-ar 重试叠加分享卡 | 对应文件 | 清理死代码与资源释放 |
| 11（低） | 转译面板已在栈中时先转译后开面板，场景被转译却无控件 | `src/immersive.js` openFeature | 先确认面板可开再 translation.begin() |
| M1（中） | 07 款实体卡底条出现米色色块（01～06 为深底） | `scripts/make-card-07.mjs` | 取底图条色填充，重出卡并重编译识别目标 |
| M4（中） | `scripts/optimize-glb.mjs` 固定写 3 个贴图槽位，对非 3 贴图模型产出越界 glTF | 同文件 | 按输入贴图数动态生成槽位，或直接报错 |

### 真机尚未验证

模拟相机帧覆盖了七款识别，但**未在真实 iOS/Android 上验证**：摄像头授权弹窗、不同浏览器的识别稳定性、真实系统分享面板、性能温升。课堂展示前应在目标手机上逐张扫描七张实体小卡做人工验收（07 款模型 7.2 MB，首次识别需等下载完成）。

### 文案待核实

07 款谷仓的馆藏单位、出土信息、通高通宽与重量仍为可编辑占位，清单与替换流程见 `01-项目现状与文档/单页沉浸式AR说明.md`。

---

## 8. 术语

| 词 | 含义 |
| --- | --- |
| 展品本体 | 直接对应文物的产品（01 青铜虎、07 谷仓），在图鉴里作主位并有 2D 介绍 |
| 文创 | 围绕文物衍生的日用品（02～06），图鉴里作小卡 |
| 小卡 | 实体印刷卡片，正面印识别图案，背面印二维码 |
| 识别目标 | 由小卡正面图案编译出的 targets.mind 数据，供 MindAR 识别 |
| 唤醒 | 识别成功后的约 13 秒仪式动画，可跳过、可重播 |
| 转译 | 把 3D 模型"翻译"成线稿／扁平图形的设计演绎 |
| 共鸣 | 集齐七款后的七 Sprite 环绕动画，随后出证书 |
| 懒加载 | 07 款大模型首屏不下载，识别到该款才请求 |
| rN | 发布版本序号（当前 r9） |

---

## 9. 本包排除的内容与理由

| 排除项 | 理由 |
| --- | --- |
| web-ar/node_modules/ | npm install 可重建（数百 MB） |
| web-ar/dist/ | npm run build 可重建 |
| web-ar/artifacts/*.zip（历史发布包，以及本交接包自身） | 线上已有；交接包可由脚本重复生成，没必要把自己塞进自己 |
| web-ar/site-bundle.zip | 旧打包副本，与 dist/ 重复 |
| 根目录 tools/（1.36 GB） | 工具与缓存目录，不属于交付内容 |
| 根目录 虎鸟和鸣_AR文创作业素材包.zip（64 MB） | 与 media/ + models/ 内容重复，已按分区收录 |
| deck_preview/、deck_web_preview/、pptx_preview/、pptx_preview_hotspots/ | 中间预览稿，仅保留最终版 pptx_preview_final/ |

完整性校验：`MANIFEST.json` 记录了本包内每个文件的字节数与 SHA256。解包后可用 sha256sum 或 PowerShell `Get-FileHash` 逐一比对；更省事的办法是直接跑 `node scripts/verify-handoff.mjs <zip>`，它会把 zip 条目名与清单逐条对上并重算哈希。

---

*本包由 `02-网站源码/scripts/package-handoff.mjs` 生成（`--profile=full` / `--profile=core`），可重复执行以刷新清单与压缩包；生成后用 `02-网站源码/scripts/verify-handoff.mjs` 自检条目名与 SHA256。*
