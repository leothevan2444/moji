# Web UI 与交互约定

核对日期：2026-12-11；代码基线：`32bec7d`；状态：当前源码契约。跨页面体验要求统一见[产品规范](../standards/product.md)，这里定位已有能力与数据边界。

主要源码：[路由](../../web/src/app/routeConfig.tsx)、[providers](../../web/src/app/AppProviders.tsx)、[客户端](../../web/src/graphql/client.ts)、[缓存](../../web/src/graphql/cache.ts)、[布局](../../web/src/app/AppLayout.tsx)、[界面版本切换](../../web/src/uiVersion.ts) 与新版操作台入口 [V2App](../../web/src/v2/V2App.tsx)。React/Router、urql、graphql-ws 与 i18next 沿现有体系使用，不引入第二套状态或界面框架。

### 双版本并存与渐进迁移（`v1` / `v2`）

前端支持在 `v1`（经典版，默认）与 `v2`（新版操作台）之间按浏览器本地偏好切换：

- 版本解析与持久化位于 [uiVersion.ts](../../web/src/uiVersion.ts)（键 `moji:ui-version`，支持 URL 查询参数 `?ui=v1|v2` 覆盖并清理参数）；[main.tsx](../../web/src/main.tsx) 按当前版本动态懒加载 [LegacyApp](../../web/src/LegacyApp.tsx) 或 [V2App](../../web/src/v2/V2App.tsx)，两套样式 chunk（`styles.scss` 与 `v2/styles/v2.scss`）完全隔离，切换时执行整页重载以避免样式串扰。
- `v1` 切换入口位于系统设置「通用」子面板（不改动经典顶栏及既有视觉快照）；`v2` 侧栏底部与移动端「更多」菜单提供切回经典版入口，并经 [v2RouteMap.ts](../../web/src/v2/utils/v2RouteMap.ts) 将 `v2` 独立路由（`/reviews`、`/upcoming`、`/ops/*`、`/tasks/triage`）映射回对应 `v1` 地址。
- `v2` 路由定义于 [v2RouteConfig.tsx](../../web/src/v2/v2RouteConfig.tsx)，覆盖控制台（`/`，含四域依赖健康条且「订阅调度」整卡可点击查看检查历史、下载器每秒刷新、以及复用与任务/复核页一致列表的「需处理任务 / 待复核发行」双页签收件箱与默认 3 行 +5 渐进展开）、双全局流式队列独立弹窗（任务处理队列经 `?triage=1`、待复核发行队列经 `?reviewQueue=1` 在任意页面开启，含焦点媒资条/双栏审阅、快捷键与自动推进）、任务主从视图（`/tasks`、`/tasks/:taskId`、`/tasks/:taskId/resolve`，详情三子页按「选种/下载/入库三大阶段与 5 步入库子阶段」「实时 qB 传输与分片 + 文件选择 + 折叠技术详情」「决策摘要 + 筛选 + 置顶已选候选项」呈现）、发行复核（`/reviews`）、演员库 3:5 紧凑等高人像网格与详情 3:2 选片网格（`/performers`、`/performers/:performerId`，封面右上角无边框 `faBell` 订阅切换、粉色名称+心形表示收藏、5 火焰活跃度、影片数直达 Stash、「最近运行记录」独立窗口打开，详情影片卡展示演员/标签数及统一可点击状态芯片）、待发行日历/网格双视图（`/upcoming`，默认日历视图并按月区间 `dateFrom`/`dateTo` 查询整月数据、影片详情持久化在 `?film=` URL 以支持浏览器前进后退）、发现与索引器规则预览及两步影片身份确认流（`/discover`）、运行观测工作区（侧栏直列「统计回顾」`/ops/stats` 含 4 组 ECharts 饼图、「种子列表」`/ops/torrents` 支持后端多列排序/停滞时长/下方全宽详情与分片图、「实时日志」`/ops/logs`、开发者模式下「数据库性能」`/ops/performance`）以及左侧融合子导航、无冗余顶部标题条且按 Stitch 原型实现组件结构级 18 子页的系统设置工作区（`/settings/:section`，位于 `web/src/v2/settings/`，已移除日志子页并将 `/settings/logs` 重定向至 `/ops/logs`，保留「执行频率」寻源重试间隔配置与「限速与队列」原生 qBittorrent 代理交互逻辑）。
- `v2` 跨页面媒体、工作区外壳与任务设计语言由共享抽象层统一承载：[V2WorkspaceShell.tsx](../../web/src/v2/components/V2WorkspaceShell.tsx)（统一发行复核、任务管理、演员与订阅、待发行四页的「头部与视图切换 / 操作栏 / 业务内容与分页批量栏」布局）、[V2MediaPrimitives.tsx](../../web/src/v2/components/V2MediaPrimitives.tsx)（固定行高填充封面列表项 `V2MediaListRow`、窄屏右上角多选框、统一封面角标与信息排布的网格卡片 `V2MediaGridCard`、番号右侧附带业务标签且不重复日期的详情头部 `V2InspectorHeader`、纯图标排序方向按钮 `V2SortDirectionButton`）、[V2TaskListTable.tsx](../../web/src/v2/components/V2TaskListTable.tsx) 与 [V2ReviewListTable.tsx](../../web/src/v2/components/V2ReviewListTable.tsx)（任务管理、发行复核与控制台收件箱共享同一套列表表头、列宽与行样式，控制台仅通过 `selectable={false}` 隐藏左侧多选列）、[V2ActorList.tsx](../../web/src/v2/components/V2ActorList.tsx)（统一顿号分隔演员名，优先消费后端经 Stash 主名与别名全量解析的 `performerLinks`）、[V2TaskActions.tsx](../../web/src/v2/components/V2TaskActions.tsx)（任务列表/网格/详情共享操作按钮，列表列支持不撑高行高且严格不超过两行的紧凑换行，二次确认与二级操作走独立 Portal 弹窗）以及 [viewPreference.ts](../../web/src/v2/utils/viewPreference.ts)（多视图页面 `localStorage` 视图记忆）。全站图标统一来自 FontAwesome，顶栏左上展示两级详细路由面包屑、中间搜索栏居中排布并按平台适配快捷键提示（`⌘K` / `Ctrl+K`），同排操作栏控件保持统一高度并补全 tooltip。
- `v2` 主从页面统一使用 [V2MasterDetail.tsx](../../web/src/v2/components/V2MasterDetail.tsx)（`>= 1280px` 右侧并排、`1024px–1279px` 侧栏自动收窄并以低于窄屏阈值的居中放大独立弹窗呈现、`< 1024px` 全屏子页与返回焦点恢复）；在 `/tasks` 以外页面经 `?task=` 访问任务详情时，由 [V2AppLayout.tsx](../../web/src/v2/V2AppLayout.tsx) 通过共享 `V2InspectorOverlay` 原位弹出任务详情（窄屏全屏、非窄屏居中独立弹窗）而不跳转至任务管理页；聚合搜索 [V2CommandSearch.tsx](../../web/src/v2/components/V2CommandSearch.tsx) 复用共享 `SearchResults`/`SearchResult` 与 `useModalFocus`，保留完整分页、实体操作、Stash 外链及独立 StashBox/索引器扩展入口；分页统一经 [V2Pagination.tsx](../../web/src/v2/components/V2Pagination.tsx) 包装共享 `Pagination`；[V2AppLayout.tsx](../../web/src/v2/V2AppLayout.tsx) 经 [V2ShellSummaryContext.tsx](../../web/src/v2/V2ShellSummaryContext.tsx) 与控制台共享概览查询以避免重复请求，并处理旧深链重定向（`?review=1`、`?upcoming=1`、`?torrent=`、`/?search=`）及移动端底栏「更多」抽屉。
- `v2` 端到端集成测试位于 [v2-integration.spec.ts](../../web/tests/e2e/v2-integration.spec.ts)（经 [run-v2-e2e.mjs](../../web/scripts/run-v2-e2e.mjs) 启动独立临时配置、预置多状态业务数据、隔离辅助服务与真实 Go 后端运行，不使用前端 Mock）。

## 路由与共享入口

应用业务界面在 [AuthGate](../../web/src/components/auth/AuthGate.tsx) 完成 `/api/auth/session` 核对后挂载；账户登录使用 HttpOnly Cookie，不把密码或 Key 存入浏览器 storage。HTTP 401 与 WS 断线后的会话核对可退回登录，保留原 URL。系统设置 access 子页只展示账户状态及配置按钮，账户在独立 Drawer 中显式保存，关闭账户用 `ConfirmationDialog`；Origin 单独沿用自动保存。Key 按名称/掩码/创建日期/最近使用日期列出（按 Moji 时区显示到天），创建/重命名使用独立 Drawer，删除逐项确认。登录复用 `SecretInput`，区分密码错误、Origin 拒绝、连接故障和限流；Vite 的 `/api`、`/graphql` 代理显式保留浏览器 `Host`，避免开发登录 403。详情见[访问说明](../../docs/settings.md#access-and-authentication)。

| URL / 入口 | 职责 |
| --- | --- |
| `/` | 注意任务、进度、订阅与检查、索引器、下载器和 Stash |
| `/tasks`、`/tasks/:taskId`、`/tasks/:taskId/resolve` | 有界列表与处理台；直达任务 URL 仍由全局公共任务窗口读取 |
| `/performers`、`/performers/:performerId` | 演员、订阅、检查、跨页选片 |
| 当前页面 `?review=1` | 全局下载复核工作台，`review.*` 参数保存视图/筛选/排序/分页与详情，不属于演员子路由 |
| `/?search=<关键词>` | 全局聚合搜索窗口（影片 / 演员 / 任务与种子），`search.remote.*` 管理扩展远程搜索 |
| `/?upcoming=1` | 全局待发行窗口（`upcoming*` 参数保存筛选、排序与分页） |
| `/discover` | StashBox 影片／资源搜索、按来源浏览近期热门与资源链接创建 |
| `/stats` | 自动化运行回顾（`range=7\|30\|90`，四项独立查询：任务产出/耗时/阻塞/等待、订阅决策与检查、媒体库采样增长、索引器最近 14 天表现） |
| `/settings/:section` | `indexers`/`downloader`/`stash`/`tasks`/`system`/`logs`/`about`；默认 `indexers`；旧 `connections`/`ingest`/`automation` 重定向 |
| 帮助、种子列表、数据库性能 | 共享抽屉；性能入口受已保存开发者模式控制 |

路由组合 URL 和领域 hook，组件负责交互，纯转换就近复用。GraphQL 操作按页面/设置分区；详情、文件、候选和历史按需读。页面状态可返回，打开抽屉保留来源、筛选与滚动。任务创建必须经影片确认，见[任务模块](tasks.md)。

| 能力 | 首选实现与边界 |
| --- | --- |
| 主题/静态 token/共享表面 | [theme.scss](../../web/src/styles/theme.scss)、[_tokens.scss](../../web/src/styles/_tokens.scss)、[_mixins.scss](../../web/src/styles/_mixins.scss)；语义前景 `success`/`danger`/`warning`/`info` 与 Sass 通用混合宏由主题和样式基础设施统一提供 |
| 缓存与危险确认 | [ConfirmationDialog](../../web/src/components/common/ConfirmationDialog.tsx) 包装 Drawer/Portal；请求中禁用确认/取消/Escape/遮罩关闭，失败保留面板并允许重试，取消不执行操作 |
| 抽屉与模态焦点 | [Drawer](../../web/src/components/layout/Drawer.tsx)、[useModalFocus](../../web/src/hooks/useModalFocus.ts)；dialog、Escape、嵌套栈和焦点恢复，可选 `titleContent` 不改变实际 accessible name |
| 设置外壳/字段/重载 | [SettingsPanels](../../web/src/components/settings/SettingsPanels.tsx)、[SettingsTabCommon](../../web/src/components/settings/SettingsTabCommon.tsx)（含 `SettingsReloadDrawer`、`SecretInput`、`FieldLabel`）、`SettingsSwitch` |
| 说明浮层 | [Tooltip](../../web/src/components/common/Tooltip.tsx)、`SettingsInfoTooltip`；Portal、边界定位、Escape；任务删除缺少关联提示沿用原生 `title` |
| 批量结果抽屉 | [BatchResultDrawer](../../web/src/components/drawers/BatchResultDrawer.tsx)（演员批量与任务批量共享） |
| 图片、候选链接、URL 与选择 | `SceneArtwork`、[TorrentCandidateLinks](../../web/src/components/tasks/TorrentCandidateLinks.tsx)、[url.ts](../../web/src/utils/url.ts)（`safeHttpUrl`/`safeCandidateUrl`）、[selection.ts](../../web/src/utils/selection.ts)（`mergeSelection`） |
| 日期/容量/qB 状态/用户错误 | [formatters](../../web/src/utils/formatters.ts)、[qbittorrentStateLabel](../../web/src/utils/qbittorrentState.ts)、[queryError](../../web/src/services/queryError.ts)；遵循应用语言及 `system.timezone`（`useAppTimezone`），发行日保留日历语义 |

顶栏保留品牌、四个常显主导航（任务图标使用 `rectangle-list` 区分多选 `list-check`）与常驻工具，不折叠菜单；`ResizeObserver` 基于隐藏测量副本的实际布局像素决定显示文字、仅图标或工具换行（不用固定屏幕宽度阈值），保留可访问名称与 `aria-current`。`ThemeMenu` 使用 `menuitemradio` 语义与方向键/Home/End/Escape 焦点管理。

顶栏右侧 `NSFW` 打码开关默认关闭，偏好仅存浏览器 `moji:nsfw-mask` 并同源标签页同步（不提交后端）；通过根属性及图片 `data-nsfw` 覆盖抽屉 Portal，刷新在绘制前应用（验证码不受影响）。

所有 `Drawer` 的主滚动由内部 `.drawer__viewport` 统一承载（贴合边缘，RTL 不移动物理右侧滚动条），标题与 footer 固定在视口外；`.drawer-body` 只管理内容排版与内边距（`--drawer-content-padding`），不在子面板单独使用负边距搬移滚动条，拖拽滚动与回顶统一定位 `.drawer__viewport`。标题栏始终横向排列、关闭按钮固定不压缩；标题文本与按钮组依据容器可用空间自然换行，不依赖硬编码断点强制纵向堆叠。

任务页与演员列表右上角复用 [FilterCountHeading](../../web/src/components/layout/FilterCountHeading.tsx)，将单选筛选与后端 `filterCounts` 合并（受关键词与时间范围限制，不受分类/排序/分页影响；未知值显示 `—`），使用真实测量副本自适应四级密度及单行/换行，保留 `aria-pressed` 与方向键导航；减少动态效果偏好下关闭滑动指示过渡。

任务、演员列表与演员详情操作栏复用 [WorkspaceToolbar](../../web/src/components/common/workspace-toolbar/WorkspaceToolbar.tsx)（多选切换 → 搜索 → 筛选 → 功能按钮 → 更多），非活动面板与测量副本使用 `inert`。操作图标统一取自 [icons.ts](../../web/src/components/common/workspace-toolbar/icons.ts)，仅刷新图标在请求中旋转，检查沿用 `faBinoculars` 并以文案和 `aria-busy` 表达进行状态；更多浮层通过 Portal 定位并支持边界翻转、Escape、Tab、外部点击及焦点恢复。

分页统一复用 [Pagination](../../web/src/components/common/pagination/Pagination.tsx)（条数 `12`/`24`/`48`/`96`，默认 `24`，变更回第一页），基于实际测量分阶段把次要控件收入 Portal 浮层；演员详情通过 `totalCountExact`/`totalPages` 区分精确总数与已加载数量，未知总数时禁用尾页与超范围直跳。排序字段与方向独立且写入 URL，切换不保留旧页码但不清空选择与搜索：任务默认 `CREATED/DESC`（支持 `TITLE`/`CREATED`/`RELEASE_DATE`/`PROGRESS`），演员默认 `NAME/ASC`（支持 `NAME`/`CREATED`/`SCENE_COUNT`/`ACTIVITY`，未知日期/评分始终后置）；标题与名称按数字自然序排序。任务分组仅作当前页纯前端展示（偏好存 `moji:tasks-grouped`，开关使用 `object-group` 与 `aria-pressed`）。

卡片选择复用 [CardSelectionControl](../../web/src/components/common/CardSelectionControl.tsx)：多选态未选控件常显、不可选显示禁用态与业务原因，多选期间隐藏单条写操作（保留占位与 `inert`）。

## 设置、草稿与连接测试

设置工作区同时匹配 `.settings-workspace.section-band` 以覆盖通用 `section-band` 边框与内边距，不依赖 CSS chunk 加载顺序。`?panel=` 支持深链与前进后退，`SettingsSubpanel` 使用 `hidden` 保活表单，跨分区队列由 `SettingsAutosaveProvider` 持有。

重新进入使用新鲜读取；`useSettingsAutosave` 经 500ms 静默合并提交 typed 稀疏 patch 并串行发送，只确认本次字段、晚响应不覆盖新输入；冲突时通过 `SettingsReloadDrawer` 确认后才丢弃草稿，凭据与未保存值不写浏览器存储。

`system.timezone` 经 `useInterfaceSettings` 保存成功后更新全局时区；`system.language` 保存成功后切换语言。任务推进频率仅存 `HIGH`/`MEDIUM`/`LOW`；订阅检查无启用开关。`PolicySettingsEditor` 当前负责任务、资源与元数据三个分区；进一步拆解见 [A-001](../TODO.md#a-001)。

服务连接测试使用当前输入、10s 超时且不保存；`useIndexerConnections` 按 `connectionRevision` 隔离站点测试请求，离页取消全部所属请求。站点排序（`useIndexerReorder`）与登录挑战管理完整边界见[索引器模块](indexers.md)。

工作台搜索框统一由 `ToolbarSearch` 处理输入法组词：`composition` 期间不更新 URL/查询，确认 `Enter`（含 `keyCode 229`）不误提交，外部清空筛选同步清空草稿。

## 数据同步

| 领域 | 现有策略与恢复 |
| --- | --- |
| 任务 | `summary`/`detail` + `taskEvents`；`stream`/`sequence`、100ms 合并与 512 传输日志；缺口由挂载消费者恢复 |
| Home | 有界投影，事件合并与前台 30s 校准；挂载/恢复可见性补读 |
| 订阅检查 | 共享可见性轮询（活动 2s、空闲 10s，隐藏标签页暂停）；读取持久 run/reservation |
| 下载器 | 3s 读后台快照，详情与分片按需；保留最近成功状态并标过期 |
| 索引器/规则/搜索 | `useIndexerEvents` / `useTorrentSearchEvents` 失效通知与 200ms 合并局部回读；新流/缺口/重连补读 |
| 演员场景/待发行 | 领域事件按演员过滤，200ms 合并当前分页；重连与可见性校准，无列表轮询 |
| 性能/订阅实体/服务/日志 | 各自订阅；性能隐藏暂停、15s 或错误标过期，失败保留数据 |

`useFreshQuery` 将真实请求状态 `pending` 与用户可见 `fetching`/`loading` 分离：轮询、事件、重连与缓存补读使用 `silent: true`（传递 urql 前剥离），保留现有内容、选择与操作可用性；删除 mutation 更新器解除列表/详情关联但保留 mutation 回执，不被误置 `null`。任务创建/删除仅使可按任务关联或完整番号匹配的演员作品页失效。

## Home、任务与复核工作台

全局公共任务窗口 [TaskDetailWindow](../../web/src/components/tasks/TaskDetailWindow.tsx) 由 `AppLayout` 唯一挂载，所有入口通过 [taskLocation](../../web/src/components/tasks/taskLocation.ts) 经 URL 参数 `task`/`resolve`/`files` 打开并保留底层页面状态；`/tasks/:taskId` 与 `/resolve` 直达同一窗口。窗口统一持有详情读取、重试、重新选种、删除确认与文件选择，操作资格仅取决于任务状态，源提交/文件保存期间阻止关闭；`TaskProcessingQueueDrawer` 仍保留独立顺序处理台。

`TaskDetail` 由 `TaskSummary` 合并影片封面、简要资料（无 Stash 关联时用快照，有关联时读 Stash 资料与跳转入口；失败保留最近确认观测）、流程节点（阻塞处理与等待资源检查安排直接可见）与折叠详细信息；`TaskFiles` 展开下载文件/候选并折叠跳过组，同时内嵌 `DownloadManager`，分片图使用 [TorrentPieces](../../web/src/components/downloader/TorrentPieces.tsx)。任务详情“查看选种报告”置于选种节点动作区左侧，存在运行报告才显示，通过 Portal 打开独立 Drawer（`task-selection-report`）；[TaskSelectionReport](../../web/src/components/tasks/TaskSelectionReport.tsx) 在顶层展示一次冻结规则组与结果，并以扁平 `<ol>` 渲染候选（状态图标、标题、体积、做种、简短原因，选中项标注淡绿背景与居中水印），无逐条折叠或逐条件证据，沿用 `useModalFocus` 与焦点返回。

全局下载复核工作台由任意页面 `/?review=1` 挂载 [ReleaseReviewWorkbench](../../web/src/components/reviews/ReleaseReviewWorkbench.tsx)，通过 [reviewLocation](../../web/src/components/reviews/reviewLocation.ts) 的 `review.*` 参数管理 `PENDING`/`RETRY`/`HISTORY` 视图、关键词、多选演员、原因筛选、排序分页与 `ReviewFilmDetail` 抽屉；支持跨页选择及按当前视图授权的批量批准/拒绝/重新考虑操作，关闭抽屉仅清除 `review` 与 `review.*` 参数并保留来源页。

Home 桌面左栏采用“需要处理”置顶通栏（展示来源、失败原因、种子名与创建时间）及下方“正在进行”与“最近入库”两列并排（`< 1160px` 回落单列，`< 960px` 保持移动端既有顺序）；侧栏“我的订阅”保留大号订阅数、最近检查异常数（链接 `/performers?filter=error`）与管理入口，检查状态行右侧保留 `History` 抽屉入口，空闲只展示下次检查安排。Stash、索引器、下载器各自独立加载与失败隔离。

`/stats`（`StatsRoute` + `StatsPage`）通过 URL 参数 `range` 切换 7/30/90 天窗口（默认 30），以四项独立 `useFreshQuery` 分别读取 `taskReview`、`subscriptionReview`、`libraryGrowth` 与 `indexerReview`；图表由按需引入的 ECharts（`SVGRenderer`，独立懒加载 chunk）渲染并跟随主题切换，切换范围保留旧数据并隔离单区失败与重试，无数据时显示 `—` 或空状态，索引器明确标注 14 天保留上限。

资源选择设置在 `SettingsPolicySection` 下分规则库与规则组两张卡片，通过 [ResourceSelectionEditor](../../web/src/components/settings/ResourceSelectionEditor.tsx) 编辑 v7 规则（仅 `TITLE`/`SIZE`/`SEEDERS` 与正向 ID 列表）：支持 `useListReorder` 拖放/键盘排序、整卡编辑（`initialFocus=panel`）、前置与层级互斥约束、独立 `fallback` 开关，以及经过 `ConfirmationDialog` 的引用影响提示与删除清理。

## 主页聚合搜索

`HomeSearch` 管理实时预览与 `/?search=<关键词>` 完整结果窗口，共用 `SearchResults` 与操作映射。实时预览经 300ms 输入防抖展示影片、演员、任务与种子三列各至多两项（支持键盘方向键与 Escape 恢复焦点）；完整结果窗口固定三列呈现（每页影片 6、演员 8、任务与种子 12 项），底部共用分页器并附带按当前词扩展到 StashBox / 索引器的入口（经 `RemoteSearchWindow` 与 `search.remote.*` 管理）。

`localSearch` 按来源限量读取（`FILMS`、`SCENES`、`PERFORMERS`、`WORK` 合并任务与种子，限 200 字符、单页最多 50 项、超时 8s）：影片在后端只读整合任务快照、待发行、复核与 Stash 影片，前端按 Stash 本地 ID 与 StashBox `endpoint + sceneId` 合并去重（不按标题或番号合并）；`WORK` 在核心库同快照内按首选唯一 Hash 合并任务与存在且带 `moji` 标签的种子，关联冲突时不合并并显式提示。部分来源失败保留其他可用列及独立重试，存在未补全来源时不冒充精确总页数。任务与种子详情均直接覆盖复用全局 `TaskDetailWindow` 与下载器列表，关闭逐层返回搜索位置。

## 待发行、日志与文案

`/?upcoming=1` 独立窗口由主页统计卡片唯一打开，使用 `upcoming*` URL 参数保存状态；操作栏使用单列单行收纳以防懒加载样式顺序覆盖。相对天数基于服务端 `today` / `effectiveTimezone`，未来影片不可选入批量下载队列。

日志查看器显式读取显示加载，重连静默补读最近 200 条（旧到新），上滚或暂停冻结滚动，下载返回活动文件全部级别。中文/英文同步维护（`qps-ploc`/`ar-XB` 供开发验证），资源真值在 `resources.ts` 并经 `i18n:export` 同步 JSON；错误按稳定 code/params/correlationId 本地化，不暴露上游原文。

## Web UI v2 补充边界

- 双版本路由切换入口由 [uiVersion.ts](../../web/src/uiVersion.ts) 维护（默认 `v1`，通过 `localStorage` 与 `?ui=v2` 切换），跨版本切回 `v1` 经 [v2RouteMap.ts](../../web/src/v2/utils/v2RouteMap.ts) 映射路由避免 404。
- 控制台（[V2ConsoleRoute.tsx](../../web/src/v2/routes/V2ConsoleRoute.tsx)）、任务管理（[V2TasksRoute.tsx](../../web/src/v2/routes/V2TasksRoute.tsx)）与发行复核（[V2ReviewsRoute.tsx](../../web/src/v2/routes/V2ReviewsRoute.tsx)）复用共享列表表格（[V2TaskListTable.tsx](../../web/src/v2/components/V2TaskListTable.tsx)、[V2ReviewListTable.tsx](../../web/src/v2/components/V2ReviewListTable.tsx)）；任务列表操作栏按影片列剩余宽度触发平衡双行排布（[balancedActionRows.ts](../../web/src/v2/utils/balancedActionRows.ts)），列表与网格番号保持单行不换行。
- 待发行日历（[V2UpcomingRoute.tsx](../../web/src/v2/routes/V2UpcomingRoute.tsx)）查询并展示整个网格包含跨月前后日期的影片；所有视图页通过 [V2LoadingState.tsx](../../web/src/v2/components/V2LoadingState.tsx) 展示首次加载与重拉进度条。
- 系统设置 18 个子页（`web/src/v2/settings/`）通过 `SettingsAutosaveProvider` 聚合状态，统一在页面右下角浮动指示器展示保存中、保存成功与失败重试（下载器限速与队列保留原生 `QBTransferSettings` qBittorrent 代理语义）。
- 页面与详情加载优化：图片注册表（`internal/imagecache`）复用内存索引避免重复读盘，演员链接匹配（`internal/subscription`）采用 30s TTL + singleflight 索引缓存，演员详情并发拉取 Stash 与 StashBox 并延迟图片代理至分页切片；前端点击任务、复核与演员详情优先利用当前列表摘要即刻渲染首屏并消除多余的 `network-only` 阻塞请求。

## 修改时验证

- 数据/交互选择最小有效 hook、组件、路由或 graphcache 测试，覆盖迟到结果、序列缺口、跨页选择与部分成功。
- 新增与重构测试禁用 Mock，采用集成测试模式（如真实 `urql` Client 连接本地测试服务）并配合文档驱动的端到端（E2E）测试；维护既有含 `vi.mock("urql")` 的历史测试时，需通过 `importOriginal` 保留 `createRequest` 等实际导出。
- 可见布局、主题、抽屉或焦点改动按[开发流程](../workflows/development.md)在固定 Playwright 容器运行相关 spec 并人工核对截图，同时跑 `npm --prefix web run test`、`build` 与 `i18n:check`。
