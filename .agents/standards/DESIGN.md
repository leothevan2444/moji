# Moji 设计系统宪法（DESIGN.md — 阶段 3 锁定终版）

**Project ID:** `15955772812675608979`（`projects/15955772812675608979`，Canvas V2）  
**锁定方向：** **变体 2（精致编辑风与媒体视觉平衡）+ 有机信息增量（Organic Density Enrichment）**  
**适用范围：** Moji 前端界面（`web/`）及后续 Stitch 原型设计
**遵循标准：** `design-md` / `taste-design` / `enhance-prompt` 语义规范与 Moji [产品体验规范](product.md)

---

## 1. 视觉基调与氛围（Visual Theme & Atmosphere）

Moji 终版视觉方向锁定为 **精致编辑风与媒体视觉平衡的桌面媒体运维操作台（Refined Editorial Media Console）**：

- **视觉和谐优先（Editorial Harmony First）**：以温润克制的档案纸面中性底（Warm Archival Paper）搭配清晰 1px 暖石分割线，保留从容的呼吸感与影视封面视觉平衡。列表内嵌 `72×40px` 16:9 清晰描边缩略图，右侧 `480px` 贴边检查器顶部呈现完整的 16:9 影片主封面配规整双列元数据。
- **有机信息增量原则（Organic Density Enrichment）**：
  - 在**绝不破坏编辑留白、不压缩行高与控件尺寸、不额外堆叠徽标（单行严格 `<= 2` 个状态徽标）**的前提下，充分利用户内已有水平/副行自然空间，融入真实运维关键指标（如官方 qB 子状态、精确百分比与速率/ETA、卡滞时长与死种评分、片商/演员/发行日期、下次自动寻源安排、14 天索引器指标）。
  - 严禁为了塞入更多信息而变形、缩小或挤压相邻控件。
- **结构秩序（Predictable Functional Alignment）**：全站（含设置区）共享统一三段式操作台骨架——固定可折叠左侧导航栏（`224px` 展开 / `56px` 折叠）+ `48px` 顶部轻量上下文栏 + 主从分栏与 `480px` 贴边右侧检查器。
- **平面深度（Flat Architectural Elevation）**：彻底弃用毛玻璃（`backdrop-filter`）、漂浮光斑、全页背景渐变与弥散大阴影；完全依靠中性纸面色差 + 1px 实线分割线建立层次。

---

## 2. 色彩系统与语义角色（Locked Variant 2 Editorial Palette）

全站采用统一温润档案中性色阶（Warm Archival Neutral），浅色与深色色温严格一致，禁止冷暖灰混用、禁止纯黑 `#000000`、禁止旧版 `#2563eb` 蓝 + `#0f766e` 青组合与所有渐变控件。主操作按钮使用高对比度中性墨色（Charcoal Ink / Alabaster Ink），仅配置 **1 个低饱和度主强调色（Prussian Steel / Milled Steel Blue，饱和度约 45%）**，与语义红、琥珀、绿完全隔离。

### 2.1 浅色主题（Light Mode — Default / Warm Archival Paper）

| 语义角色 | 视觉描述名 | 精确色值 | 用途说明与对比度基准 |
| --- | --- | --- | --- |
| 应用画布背景 | **Warm Alabaster Paper** | `#F7F6F3` | 全局应用外壳、主区底色、分组留白底色 |
| 主内容表面 | **Crisp Pure Surface** | `#FFFFFF` | 左侧导航栏、数据清单/表格表面、右侧检查器、设置面板 |
| 凹陷与表头表面 | **Warm Stone Wash** | `#F2F0EB` | 表头底色、工具栏控件底色、次要按钮底色、信息说明框底色 |
| 悬停与中性激活底 | **Linen Mist** | `#EAE7DF` | 表格行悬停底色、次要按钮悬停/按压态 |
| 结构细边框（1px） | **Warm Stone Hairline** | `#E6E3DC` | 表格行分割线、侧栏/检查器分界线、面板外框 |
| 强化边框（1px） | **Clay Steel Rule** | `#CBC6BC` | 输入框默认边框、悬停控件描边、分栏拖拽手柄 |
| 主正文文字 | **Deep Archival Ink** | `#1A1918` | 标题、番号、核心正文（与 `#FFFFFF` 对比度 17.6:1，非纯黑） |
| 次级说明文字 | **Warm Graphite** | `#5C5954` | 副元数据、表头文字、片商/演员、时间戳（对比度 6.9:1） |
| 弱化与占位文字 | **Warm Ash** | `#78746C` | 占位符、空值 `—`、弱辅助信息（对比度 4.6:1，满足 AA） |
| 主操作按钮填充 | **Archival Charcoal Ink** | `#1A1918` | 主要提交/确认按钮填充（文字 `#FFFFFF`；悬停 `#2E2C2A`） |
| **单一主强调色** | **Prussian Steel** | `#2D5278` | 导航激活竖条、键盘焦点环、复选框、页签激活线、确定性进度条、链接（对比度 8.2:1） |
| 主强调柔底 | **Steel Wash** | `#EDF2F7` | 跨页已选行底色、激活筛选底色（配合 1px `#C5D5E6` 边框） |
| 语义成功（已入库/健康） | **Moss Pine** | `#1E6F43` | 已入库、批准、健康状态（柔底 `#ECFDF3` / 框 `#B8E6CB`） |
| 语义警告（卡滞/待复核） | **Ochre Amber** | `#9A5B0C` | 待复核、下载卡滞、数据过期/断连（柔底 `#FEF8EC` / 框 `#F0D5A3`） |
| 语义危险（阻塞/死种/删除） | **Crimson Rust** | `#B4232C` | 阻塞错误、高死种评分、拒绝、危险删除（柔底 `#FDF2F2` / 框 `#F3C4C7`） |
| 语义信息（下载/进行中） | **Slate Cerulean** | `#355C7D` | 下载进行中、待发行、后台检查（柔底 `#F0F4F8` / 框 `#CAD7E4`） |
| 遮罩层 | **Archival Scrim** | `rgba(26, 25, 24, 0.36)` | 仅用于不可逆确认弹窗与 `Cmd/Ctrl+K` 命令面板底层 |

### 2.2 深色主题（Dark Mode — Warm Obsidian Editorial）

| 语义角色 | 视觉描述名 | 精确色值 | 用途说明与对比度基准 |
| --- | --- | --- | --- |
| 应用画布背景 | **Deep Obsidian Stone** | `#111110` | 全局应用外壳底色（严禁使用纯黑 `#000000`） |
| 主内容表面 | **Carbon Stone** | `#181817` | 左侧导航栏、数据表格、右侧检查器、设置面板 |
| 凹陷与表头表面 | **Warm Iron Surface** | `#22211F` | 表头底色、输入框底色、次要按钮底色、工具栏控件 |
| 行悬停与中性激活底 | **Basalt Lift** | `#2B2A27` | 表格行悬停底色、次要按钮悬停态 |
| 结构细边框（1px） | **Smoked Stone Rule** | `#2E2D2A` | 表格行分割线、面板与侧栏 1px 分界线 |
| 强化边框（1px） | **Umber Steel Border** | `#42403C` | 输入框边框、悬停控件描边 |
| 主正文文字 | **Warm Chalk Paper** | `#EFECE6` | 标题、番号、核心正文（与 `#181817` 对比度 15.3:1） |
| 次级说明文字 | **Warm Silver** | `#A6A29A` | 副元数据、表头文字、时间戳（对比度 7.1:1） |
| 弱化与占位文字 | **Muted Stone** | `#87837B` | 占位符、空值 `—`（对比度 4.8:1，满足 AA） |
| 主操作按钮填充 | **Alabaster Paper Ink** | `#EFECE6` | 主要提交/确认按钮填充（文字 `#111110`；悬停 `#DFDCD5`） |
| **单一主强调色** | **Milled Steel Blue** | `#74A2CC` | 导航激活、焦点环、勾选框、页签激活线、进度条、链接（对比度 6.5:1） |
| 主强调柔底 | **Deep Steel Wash** | `#1B2632` | 已选行底色、激活筛选底色（配合 1px `#2E4257` 边框） |
| 语义成功 | **Sage Mint** | `#52C48A` | 已入库、健康、批准（柔底 `#152920` / 框 `#244B38`） |
| 语义警告 | **Muted Gold** | `#E5B24A` | 待复核、卡滞、数据过期（柔底 `#2A2213` / 框 `#4D3D1E`） |
| 语义危险 | **Coral Crimson** | `#EC7077` | 阻塞、高死种评分、错误、危险删除（柔底 `#2D1719` / 框 `#54282C`） |
| 语义信息 | **Sky Slate** | `#7CAAD2` | 进行中、待发行、检查中（柔底 `#192430` / 框 `#2D4156`） |
| 遮罩层 | **Obsidian Scrim** | `rgba(8, 8, 7, 0.66)` | 仅用于模态确认弹窗与命令面板底层 |

### 2.3 NSFW 局部打码视觉参数

- `[data-nsfw-mask="true"]` 仅作用于标记 `data-nsfw="true"` 的影片封面与演员头像：
  - 浅色：`filter: blur(18px) saturate(0.75) brightness(1.05); transform: scale(1.12);`
  - 深色：`filter: blur(18px) saturate(0.75) brightness(0.68); transform: scale(1.12);`
- 严禁对索引器登录验证码、分片进度图、统计图表、图标或状态标识施加模糊。

---

## 3. 字体配对、字阶表与数据排版规范（Typography & Data Rules）

- **界面无衬线字体（UI Sans）**：`"Geist", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif`（严禁 `Inter` 与所有衬线体）。
- **数据等宽字体（Data Mono）**：`"Geist Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace`，强制 `font-variant-numeric: tabular-nums`。
- **字阶规范**：
  - `Page Title`: `20px / 600` (`-0.02em`, `1.3`)
  - `Inspector / Dialog Title`: `16px / 600` (`-0.015em`, `1.35`)
  - `Section Heading`: `14px / 600` (`-0.01em`, `1.4`)
  - `Body Regular`: `14px / 400` (`1.5`, 最大行宽 `<= 65ch`，移动端正文下限 `14px`)
  - `Editorial Table Cell / Control`: `13px / 400–500` (`1.4`)
  - `Data Mono`: `12px / 500` (`1.35`) — 用于完整番号、速率、容量、百分比（未完成不进位为 `100%`）、卡滞时长、死种评分、日期时间、相对天数（`D+3`）、哈希、错误码与 `correlationId`；未知统一显示 `—`。
  - `Micro Meta / Table Header`: `11px / 600` (`0.02em`, `1.2`)

---

## 4. 间距、编辑平衡密度与圆角规范（Spacing, Editorial Rhythm & Geometry）

- **4px 基准阶梯**：`4 / 8 / 12 / 16 / 20 / 24 / 32`。
- **双布局范式划分（Ops Table vs Editorial Media Grid）**：
  - **运维数据流视图（控制台收件箱 `/`、任务管理 `/tasks`、种子管理 `/ops/torrents`、索引器搜种候选、统计与设置表）**：固定采用高密度结构化列表/表格，严禁退回任务三列卡片网格。
  - **媒体目录视图（演员库 `/performers`、演员详情选片 `/performers/:id`、待发行 `/upcoming`、发现页 StashBox/Trending）**：采用扁平编辑风响应式卡片网格——演员库为 **3:5 竖版肖像卡**（桌面 5–6 列 / 展开右侧检查器时 3–4 列 / 移动 2 列），影片选片与待发行为 **16:9 封面卡**（桌面 3–4 列 / 移动 1–2 列，待发行按时间段分组）。所有媒体卡片均采用 `#FFFFFF`（深色 `#181817`）纯底 + `1px solid #E6E3DC`（深色 `#2E2D2A`）细框、`6px–8px` 圆角、零阴影、零彩色左竖条、每卡最多 2 个状态标识、统一 `CardSelectionControl` 与 `data-nsfw="true"`。
  - **发行复核工作台（`/reviews`）**：默认保持左侧结构化复核清单 + 右侧 `480px` 大封面审阅检查器，并在工具栏提供 **列表 / 网格视图切换开关**。
- **编辑平衡列表密度（Variant 2 Locked）**：
  - 主列表行高：`56px–60px`（双行自然信息结构：上行完整番号 + 标题，下行自然容纳客观阻塞原因/qB 种子名/演员与片商/发行日期，不额外扩行、不压缩按钮）。
  - 列表内嵌封面：`72×40px`（16:9 清晰 6px 圆角描边缩略图）；演员列表头像：`40×52px` 竖版派生缩略图（受 NSFW 打码控制）。
  - 右侧贴边检查器：宽 `480px`，顶部配完整 16:9 主封面与双列规整元数据，内部以平级页签切换详情/文件分片/选种报告。
  - 页面级区块间距：`20px–24px`；表单字段间距：`16px`；输入框高 `36px`；移动端所有交互热区 `>= 44px × 44px`。
- **统一克制圆角**：`4px`（微徽标、复选框、进度条、分片块）、`6px`（按钮、输入框、缩略图）、`8px`（面板、表格容器、命令面板、确认框）。
- **零重阴影原则**：常规面板、导航、表格、检查器 `box-shadow: none`；仅浮动层（`Cmd/Ctrl+K`、菜单、确认框）使用紧致阴影。

---

## 5. 反“AI 味（Anti-Slop）”硬性禁令（12 条）

1. 零装饰背景（无光斑、无网格纹、无全页渐变）。
2. 零毛玻璃（`backdrop-filter`）与弥散大阴影。
3. 零模板 `#2563eb` 蓝 + `#0f766e` 青、零 AI 霓虹紫、零渐变控件/头像。
4. 零纯黑 `#000000`、零 `Inter` 与衬线字体。
5. 零首页等权 4–6 个大号 KPI 方块阵。
6. 零三列任务卡片与 4px 彩色左竖条，每行最多 2 个状态徽标。
7. 零多层居中模态弹窗叠加。
8. 零 `hover: translateY`、hover 展开文字、Toast 模糊飞出与装饰性循环动画。
9. 零 Emoji、零宣传标语、零重复性卡片副标题、零 AI 营销套话。
10. 零虚构 SLA/百分比指标与 `LABEL // YEAR` 伪工业排版。
11. 零内部工程术语泄漏（GraphQL/SQLite/snapshot/debounce/checkpoint）。
12. 零真实状态遮蔽（保留断连旧值与新鲜度、未知显示 `—`、未完成不显示 `100%`）。

---

## 6. Stitch Prompt 锁定注入块（VARIANT 2 EDITORIAL + ORGANIC DENSITY）

```markdown
**DESIGN SYSTEM (REQUIRED — MOJI REFINED EDITORIAL MEDIA CONSOLE — VARIANT 2 LOCKED):**
- Platform: Web Application, Desktop (1440px) & Mobile (390px) responsive.
- Aesthetic & Atmosphere: Refined editorial media balance combined with organic operational density. Warm archival paper neutrality with generous 20px-24px section rhythm, 56px-60px comfortable list rows featuring crisp 72x40px 16:9 scene thumbnails, and a 480px Docked Right Inspector with a full-bleed 16:9 framed hero cover and calm 2-column metadata grid. Populate existing secondary row lines and aligned tabular columns naturally with rich real operational telemetry (qB official substate, exact progress/speed/ETA, stall duration, dead score, release date, studio/performers, next auto-check) WITHOUT ever shrinking controls, crowding spacing, or exceeding 2 status badges per row.
- Strictly Flat Architectural Layers: Solid neutral surface stepping + 1px warm stone hairline borders ONLY. ZERO glassmorphism, ZERO backdrop-filter, ZERO diffused large drop shadows, ZERO ambient blobs or gradients, ZERO emojis, ZERO Inter/serif fonts, ZERO pure black (#000000).
- Light Mode (Default — Warm Archival Paper):
  - Canvas: Warm Alabaster Paper (#F7F6F3)
  - Primary Surface (Nav Rail, Tables, Inspector, Panels): Crisp Pure Surface (#FFFFFF)
  - Recessed Surface (Table Headers, Toolbar, Info Boxes): Warm Stone Wash (#F2F0EB)
  - Hover Neutral: Linen Mist (#EAE7DF)
  - Hairline Border: 1px Warm Stone (#E6E3DC); Strong Rule: Clay Steel (#CBC6BC)
  - Text: Deep Archival Ink (#1A1918) primary, Warm Graphite (#5C5954) secondary, Warm Ash (#78746C) tertiary
  - Primary Button: Archival Charcoal Ink (#1A1918) fill with #FFFFFF text, flat, no gradient
  - Single Accent: Prussian Steel (#2D5278, soft wash #EDF2F7, border #C5D5E6)
  - Semantic Status (functional only): Success Moss Pine (#1E6F43 / #ECFDF3), Warning Ochre Amber (#9A5B0C / #FEF8EC), Danger Crimson Rust (#B4232C / #FDF2F2), Info Slate Cerulean (#355C7D / #F0F4F8)
- Dark Mode (Warm Obsidian Editorial):
  - Canvas: Deep Obsidian Stone (#111110 — never #000000)
  - Primary Surface: Carbon Stone (#181817); Recessed Surface: Warm Iron (#22211F); Hover: Basalt Lift (#2B2A27)
  - Borders: 1px Smoked Stone (#2E2D2A), Strong Umber Steel (#42403C)
  - Text: Warm Chalk Paper (#EFECE6) primary, Warm Silver (#A6A29A) secondary, Muted Stone (#87837B) tertiary
  - Primary Button: Alabaster Paper Ink (#EFECE6) fill with #111110 text
  - Single Accent: Milled Steel Blue (#74A2CC, soft wash #1B2632, border #2E4257)
  - Semantic Status: Success Sage Mint (#52C48A / #152920), Warning Muted Gold (#E5B24A / #2A2213), Danger Coral Crimson (#EC7077 / #2D1719), Info Sky Slate (#7CAAD2 / #192430)
- Typography: Geist + Noto Sans SC sans-serif; JetBrains Mono tabular-nums for all scene codes (SSIS-842, VRKM-109), speeds, sizes, exact percentages, stall durations, dead scores, dates, relative days, hashes, error codes. Unknown values render as `—`.
- Global Shell: Fixed collapsible Left App Rail (224px / 56px; Mobile bottom 5-tab bar) + 48px Top Context Bar (breadcrumb, Cmd/Ctrl+K search trigger, live activity pill, NSFW blur toggle, theme switcher, help) + Main workspace + 480px Docked Right Inspector.
- Strict Anti-Slop: NO 4-6 equal big KPI stat cards, NO 3-col task cards, NO 4px colored left stripes, max 2 badges/row, NO stacked centered modals, NO marketing slogans or card subtitles.
```
