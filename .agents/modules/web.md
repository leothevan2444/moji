# Web UI 与交互约定

核对日期：2026-12-25；状态：当前源码契约（已完成全量迁入统一操作台并移除旧 v1 界面与双版本切换）。跨页面体验要求统一见[产品规范](../standards/product.md)，这里定位已有能力与数据边界。

主要源码：[应用入口](../../web/src/App.tsx)、[路由](../../web/src/app/routeConfig.tsx)、[providers](../../web/src/app/AppProviders.tsx)、[客户端](../../web/src/graphql/client.ts)、[缓存](../../web/src/graphql/cache.ts)、[主布局](../../web/src/app/AppLayout.tsx)、[全局摘要上下文](../../web/src/app/ShellSummaryContext.tsx) 与主样式表 [styles.scss](../../web/src/styles.scss)。React/Router、urql、graphql-ws 与 i18next 沿现有体系使用，不引入第二套状态或界面框架。

## 路由与共享入口

应用业务界面在 [AuthGate](../../web/src/components/auth/AuthGate.tsx) 完成 `/api/auth/session` 核对后挂载；账户登录使用 HttpOnly Cookie，不把密码或 Key 存入浏览器 storage。HTTP 401 与 WS 断线后的会话核对可退回登录，保留原 URL。系统设置 access 子页只展示账户状态及配置按钮，账户在独立 Drawer 中显式保存，关闭账户用 `ConfirmationDialog`；Origin 单独沿用自动保存。Key 按名称/掩码/创建日期/最近使用日期列出（按 Moji 时区显示到天），创建/重命名使用独立 Drawer，删除逐项确认。登录复用 `SecretInput`，区分密码错误、Origin 拒绝、连接故障和限流；Vite 的 `/api`、`/graphql` 代理显式保留浏览器 `Host`，避免开发登录 403。详情见[访问说明](../../docs/settings.md#access-and-authentication)。

| URL / 入口 | 职责 |
| --- | --- |
| `/`（[ConsoleRoute.tsx](../../web/src/app/routes/ConsoleRoute.tsx)） | 四域健康概览（Stash、索引器、下载器每秒刷新、订阅调度可点击查看检查历史）、「需处理任务 / 待复核发行」双页签收件箱（默认 3 行 +5 渐进展开）、正在进行与最近 24 小时入库 |
| `/tasks`、`/tasks/:taskId`、`/tasks/:taskId/resolve`（[TasksRoute.tsx](../../web/src/app/routes/TasksRoute.tsx)） | 任务主从视图（列表/网格切换、跨页选择与批量操作、独立弹窗二次确认、任务详情三子页）；其他页面经 `?task=` 原位弹出详情不跳转 |
| `/tasks/triage`（[TriageRoute.tsx](../../web/src/app/routes/TriageRoute.tsx)）与全局 `?triage=1` / `?reviewQueue=1` | 全局流式处理队列弹窗（[TaskTriageModal.tsx](../../web/src/components/tasks/TaskTriageModal.tsx) 与 [ReviewQueueModal.tsx](../../web/src/components/reviews/ReviewQueueModal.tsx)） |
| `/reviews`（[ReviewsRoute.tsx](../../web/src/app/routes/ReviewsRoute.tsx)） | 发行复核主从工作台（待复核 / 需重试 / 历史记录，列表与网格视图、跨页批量操作）；旧 `/?review=1` 自动重定向至此 |
| `/performers`、`/performers/:performerId`（[PerformersRoute.tsx](../../web/src/app/routes/PerformersRoute.tsx)） | 演员库 3:5 紧凑人像网格（封面右上角无边框 `faBell` 订阅切换、粉色名称+心形收藏、5 火焰活跃度、检查时间融合按钮与独立运行记录窗口）与详情 3:2 选片网格（[PerformerDetailView.tsx](../../web/src/components/performers/PerformerDetailView.tsx)） |
| `/upcoming`（[UpcomingRoute.tsx](../../web/src/app/routes/UpcomingRoute.tsx)） | 待发行日历（默认，整月网格含跨月日期）与网格双视图，影片详情同步至 `?film=`；旧 `/?upcoming=1` 自动重定向至此 |
| `/discover`（[DiscoverRoute.tsx](../../web/src/app/routes/DiscoverRoute.tsx)） | StashBox/索引器独立居中搜索结果弹窗、规则预览、近期热门（StashBox 直接创建任务）与资源链接确认弹窗（[FilmConfirmInspector.tsx](../../web/src/components/discovery/FilmConfirmInspector.tsx)） |
| `/ops/stats`、`/ops/torrents`、`/ops/logs`、`/ops/performance`（[OpsRoute.tsx](../../web/src/app/routes/OpsRoute.tsx)） | 侧栏直列运行观测工作区：统计回顾（4 组 ECharts 饼图与趋势图）、种子列表（后端多列排序、停滞时长、下方详情与分片图）、实时日志（自动跟随/暂停、滚底恢复）、开发者模式数据库性能；旧 `/stats`、`/settings/logs`、 `?torrent=` 自动重定向 |
| `/settings/:section`（[SettingsRoute.tsx](../../web/src/app/routes/SettingsRoute.tsx)） | 左侧融合子导航的 18 子页系统设置（`indexers`/`downloader`/`stash`/`tasks`/`system`/`about`，默认 `indexers`，旧 `connections`/`ingest`/`automation`/`logs` 重定向），右下角浮动自动保存指示 |
| 聚合搜索与帮助 | 顶栏居中聚合搜索（[CommandSearch.tsx](../../web/src/components/search/CommandSearch.tsx)，平台适配 `⌘K` / `Ctrl+K`，支持旧 `/?search=` 重定向）与 [HelpDrawer.tsx](../../web/src/components/drawers/HelpDrawer.tsx) |

路由组合 URL 和领域 hook，组件负责交互，纯转换就近复用。GraphQL 操作按页面/设置分区；详情、文件、候选和历史按需读。任务创建必须经影片确认，见[任务模块](tasks.md)。

## 共享设计层与交互基础设施

| 能力 | 首选实现与边界 |
| --- | --- |
| 主题、静态 token 与主样式 | [styles.scss](../../web/src/styles.scss)、[_tokens.scss](../../web/src/styles/_tokens.scss)、[_mixins.scss](../../web/src/styles/_mixins.scss)；语义前景 `success`/`danger`/`warning`/`info` 浅深主题同时成立 |
| 工作区三段外壳与主从响应式 | [WorkspaceShell.tsx](../../web/src/components/layout/WorkspaceShell.tsx)（统一复核、任务、演员、待发行四页头部/操作栏/内容）、[MasterDetail.tsx](../../web/src/components/layout/MasterDetail.tsx)（`>= 1280px` 右侧并排、`1024px–1279px` 居中独立弹窗、`< 1024px` 全屏子页与焦点恢复） |
| 媒体行、网格卡与状态筛选组 | [MediaPrimitives.tsx](../../web/src/components/common/MediaPrimitives.tsx)（固定行高 `MediaListRow`、`MediaGridCard`、`InspectorHeader`、`SortDirectionButton`）、[StatusFilterGroup.tsx](../../web/src/components/common/StatusFilterGroup.tsx)（四级响应式密度按钮组与滑动切换）、[ActorList.tsx](../../web/src/components/common/ActorList.tsx)（顿号分隔并消费后端 `performerLinks`）、[LoadingState.tsx](../../web/src/components/common/LoadingState.tsx) |
| 共享列表与任务操作 | [TaskListTable.tsx](../../web/src/components/tasks/TaskListTable.tsx)、[ReviewListTable.tsx](../../web/src/components/reviews/ReviewListTable.tsx)（控制台与列表页共用，`selectable={false}` 隐藏多选列）、[TaskActions.tsx](../../web/src/components/tasks/TaskActions.tsx)（[balancedActionRows.ts](../../web/src/utils/balancedActionRows.ts) 紧凑双行换行，确认与二级操作走独立弹窗）、[TaskInspector.tsx](../../web/src/components/tasks/TaskInspector.tsx)（三阶段流程、Stash 入库核验、文件与分片、选种报告）、[TaskReplaceSource.tsx](../../web/src/components/tasks/TaskReplaceSource.tsx)（手动选种/更换来源）、[TaskMediaUploadPanel.tsx](../../web/src/components/tasks/TaskMediaUploadPanel.tsx) |
| 通知、断连警告与确认弹窗 | [ToastStack.tsx](../../web/src/components/layout/ToastStack.tsx)（纯色扁平提示条、悬停暂停与 2px 进度条）、[AppLayout.tsx](../../web/src/app/AppLayout.tsx)（宽屏侧栏底部 / 窄屏顶栏下方统一后端断连提示）、[ConfirmationDialog.tsx](../../web/src/components/common/ConfirmationDialog.tsx) |
| 抽屉、浮层与焦点管理 | [Drawer.tsx](../../web/src/components/layout/Drawer.tsx)、[useModalFocus.ts](../../web/src/hooks/useModalFocus.ts)、[Tooltip.tsx](../../web/src/components/common/Tooltip.tsx)、`SettingsInfoTooltip` |
| 分页、搜索与视图记忆 | [WorkspacePagination.tsx](../../web/src/components/common/WorkspacePagination.tsx)（包装 [Pagination.tsx](../../web/src/components/common/pagination/Pagination.tsx)）、[ToolbarSearch.tsx](../../web/src/components/common/workspace-toolbar/ToolbarSearch.tsx)（输入法组词兼容）、[viewPreference.ts](../../web/src/utils/viewPreference.ts)（多视图 `localStorage` 记忆） |
| 批量结果抽屉 | [BatchResultDrawer.tsx](../../web/src/components/drawers/BatchResultDrawer.tsx)（演员批量与任务批量共享） |
| 设置外壳、字段与自动保存 | [SettingsPrimitives.tsx](../../web/src/components/settings/SettingsPrimitives.tsx)、[SettingsPanels.tsx](../../web/src/components/settings/SettingsPanels.tsx)、[SettingsTabCommon.tsx](../../web/src/components/settings/SettingsTabCommon.tsx)、[SettingsAutosaveProvider.tsx](../../web/src/components/settings/SettingsAutosaveProvider.tsx) |
| 图片、候选链接、URL 与选择 | [SceneArtwork.tsx](../../web/src/components/common/SceneArtwork.tsx)、[SceneThumb.tsx](../../web/src/components/common/SceneThumb.tsx)、[TorrentCandidateLinks.tsx](../../web/src/components/tasks/TorrentCandidateLinks.tsx)、[url.ts](../../web/src/utils/url.ts)、[selection.ts](../../web/src/utils/selection.ts) |
| 日期、容量、qB 状态与用户错误 | [formatters.ts](../../web/src/utils/formatters.ts)、[qbittorrentState.ts](../../web/src/utils/qbittorrentState.ts)、[queryError.ts](../../web/src/services/queryError.ts)；遵循应用语言及 `system.timezone`（`useAppTimezone`），发行日保留日历语义 |

全站图标统一来自 FontAwesome；顶栏左上展示两级路由面包屑，右侧包含主题切换（`ThemeMenu`）、`NSFW` 打码开关（偏好仅存浏览器 `moji:nsfw-mask` 并同源标签页同步，通过根属性与 `data-nsfw` 覆盖 Portal）与帮助入口。

## 设置、草稿与连接测试

`?panel=` 支持深链与前进后退，`SettingsSubpanel` 使用 `hidden` 保活表单，跨分区队列由 `SettingsAutosaveProvider` 持有并在右下角无边框指示器展示保存态与重试。重新进入使用新鲜读取；`useSettingsAutosave` 经 500ms 静默合并提交 typed 稀疏 patch 并串行发送，只确认本次字段、晚响应不覆盖新输入；冲突时通过 `SettingsReloadDrawer` 确认后才丢弃草稿，凭据与未保存值不写浏览器存储。

`system.timezone` 经 `useInterfaceSettings` 保存成功后更新全局时区；`system.language` 保存成功后切换语言。下载器限速与队列保留原生 [QBTransferSettings.tsx](../../web/src/components/settings/QBTransferSettings.tsx) qBittorrent 代理交互语义。资源选择设置通过 [ResourceSelectionEditor.tsx](../../web/src/components/settings/ResourceSelectionEditor.tsx) 编辑 v7 规则。

服务连接测试与规则库检查使用当前输入、10s 超时且不保存，结果统一通过 Toast 提示；`useIndexerConnections` 按 `connectionRevision` 隔离站点测试请求，离页取消全部所属请求。站点排序（`useIndexerReorder`）与登录挑战管理完整边界见[索引器模块](indexers.md)。

## 数据同步与加载策略

| 领域 | 现有策略与恢复 |
| --- | --- |
| 任务 | `summary`/`detail` + `taskEvents`；`stream`/`sequence`、100ms 合并与 512 传输日志；缺口由挂载消费者恢复 |
| 控制台与侧栏概览 | [ShellSummaryContext.tsx](../../web/src/app/ShellSummaryContext.tsx) 共享概览查询，事件合并与前台 30s 校准，下载器每秒刷新 |
| 订阅检查 | 共享可见性轮询（活动 2s、空闲 10s，隐藏标签页暂停）；读取持久 run/reservation |
| 下载器 | 后台快照同步，详情与分片按需（[TorrentPieces.tsx](../../web/src/components/downloader/TorrentPieces.tsx)）；保留最近成功状态并标过期 |
| 索引器/规则/搜索 | `useIndexerEvents` / `useTorrentSearchEvents` 失效通知与 200ms 合并局部回读；新流/缺口/重连补读 |
| 演员场景/待发行 | 领域事件按演员过滤，200ms 合并当前分页；重连与可见性校准，无列表轮询 |
| 性能/订阅实体/服务/日志 | 各自订阅；性能隐藏暂停、15s 或错误标过期，失败保留数据；实时日志按时间顺序追加并支持滚底自动恢复跟随 |

`useFreshQuery` 将真实请求状态 `pending` 与用户可见 `fetching`/`loading` 分离：轮询、事件、重连与缓存补读使用 `silent: true`（传递 urql 前剥离），保留现有内容、选择与操作可用性；删除 mutation 更新器解除列表/详情关联但保留 mutation 回执。点击任务、复核与演员详情优先复用当前列表摘要即刻渲染首屏。

中文/英文同步维护（`qps-ploc`/`ar-XB` 供开发验证），资源真值在 [resources.ts](../../web/src/i18n/resources.ts) 并经 `i18n:export` 同步 JSON；错误按稳定 code/params/correlationId 本地化，不暴露上游原文。

## 修改时验证

- 数据/交互选择最小有效 hook、组件、路由或 graphcache 测试，覆盖迟到结果、序列缺口、跨页选择与部分成功。
- 新增与重构测试禁用 Mock，采用集成测试模式（如真实 `urql` Client 连接本地测试服务）并配合端到端（E2E）测试（[integration.spec.ts](../../web/tests/e2e/integration.spec.ts) 与 [run-e2e.mjs](../../web/scripts/run-e2e.mjs)）；维护既有含 `vi.mock("urql")` 的历史测试时，需通过 `importOriginal` 保留 `createRequest` 等实际导出。
- 常规前端变更执行 `npm --prefix web test`、`npm --prefix web run build`、`npm --prefix web run i18n:check`；涉及路由、交互或后端契约时按[开发流程](../workflows/development.md)运行 `npm --prefix web run test:e2e`。
