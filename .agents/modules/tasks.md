# 任务、寻源与实时工作台

核对日期：2026-12-11；代码基线：`32bec7d`；状态：当前源码契约，不表示运行实例已更新。

主要源码：[taskflow](../../internal/taskflow/service.go)、[影片确认](../../internal/taskflow/films.go)、[影片身份](../../internal/film/film.go)、[runtime](../../internal/taskruntime/service.go)、[寻源队列](../../internal/taskruntime/sourcing_queue.go)、[工作台](../../internal/taskruntime/task_workspace.go)、[事件](../../internal/taskruntime/task_events.go)。

## 创建与身份

所有生产任务先通过 taskflow 确认 StashBox 来源、影片 ID 和影片快照，以完整番号额外防重。`film.Code` 只统一大小写和首尾空白；不截断前缀、来源后缀或前导零。文件匹配使用已知目标的完整番号，不从名称猜测任务身份。只有 taskflow 的资源推荐可以从公开资源名提取番号；私有 URL 和 tracker 凭据不能成为外发搜索关键词。

| 入口 | 契约 |
| --- | --- |
| Web `createFilmTask` | `ResolveFilm` 读取当前影片，`ConfirmFilm` 重验来源、ID、摘要和发行日期；浏览器不提交影片真值 |
| 发现页影片、演员所选影片 | `QueueDiscoveredScene` / `QueueResolvedScene`，服务器解析并确认归属 |
| 订阅、发行复核、待发行移交 | `QueueSubscriptionRelease`，保留订阅领域的决定与授权边界 |

自动任务以 `AUTO` 进入 `SOURCING/PENDING`，先持久化意图，由两个寻源 worker 执行。指定资源以 `USER_SELECTED` 保留来源或原始附件，进入下载待处理；失败不自动换源。原 `addTorrent`、`qbittorrentAdd`、`downloadMedia`、`queueTorrentCandidate` API 不存在。磁力和种子链接仍可作为确认影片后的指定资源；已有任务也可人工补充资源。用户流程见[创建下载任务](../../docs/task-creation.md)。

新增种子附加 moji 标签；已有种子缺标签时保留关联并暂停管理，用户在 qB 中手动补回后恢复，不自动补标签。种子相关操作须同时核对标签、精确 hash 与数据库唯一关联。

一个种子只允许关联一个任务；创建与换源校验精确种子身份并由核心库唯一索引兜底，下载器读到历史重复绑定时报告冲突并禁止删除，不按名称或标签接管。

新任务不能改变已有任务的影片身份。番号、影片关联和种子身份最终校验归 runtime 与核心库；调用方预检不能代替提交校验。GraphQL 可以直接读取和操作已有任务，但不能绕过 taskflow 创建。

常规任务详情统一使用全局 `TaskInspector`（非任务页通过 `InspectorOverlay` 原位弹出），在任意入口原地查看和执行相同操作；窗口、URL 及交互契约见 [Web 模块](web.md#路由与共享入口)。任务处理队列（`TaskTriageModal`）仍保留专用顺序处理流程，不替换为普通详情。

## 执行与恢复

阶段为 `SOURCING → DOWNLOADING → PENDING_INGEST → TRANSFERRING → SCANNING → COMPLETED`，配合 `PENDING/RUNNING/BLOCKED/DONE`；SCANNING 包含生成、识别与验证。下载 100% 不表示入库完成。

下载进度与入库推进使用独立调度，各轮分别具有 30 秒预算，互不等待；两者沿用同一任务处理频率，各自内部串行执行，关闭时取消并等待两者退出。

任务推进随应用启动并持续运行，频率为 HIGH/MEDIUM/LOW（30 秒/1 分钟/5 分钟），默认 MEDIUM；订阅检查按演员活跃度独立自动安排，无独立启用开关。重要选择、附件、路径和外部意图先提交核心库，再执行副作用；revision/CAS 和 generation fence 拒绝旧 worker 写入。应用关闭取消并等待 worker。文件计划及完成判据见[媒体](media.md)。

暂时没有资源、搜索不完整、站点请求/冷却和自动取种失败进入等待资源，默认六小时重查（配置 1–168 小时），可立即检查或人工提供资源。人工已选资源获取失败保留冻结来源与规则 pin，重试同一资源。身份不符、重复、库核验失败、无效请求和诊断存储不可用等阻塞不能盲目循环。删除任务停止其追踪。

寻源请求由[版本化 codec](../../internal/taskruntime/sourcing_request.go)统一读写，上限 64 KiB。version 1 使用明确实例 ID；无版本旧请求的 Trackers 都是 Jackett ID，包括 UUID 形状。未知版本或非法身份在搜索前拒绝，保留原请求。

## 资源选择

自动寻源按站点顺序搜索并跨站保留候选，候选依据索引器信息满足身份和规则约束且命中首个优先层级时可早停；否则本轮结束采用最佳可接受资源。选定后仅该资源进入既有获取与提交校验。手动搜索使用同一顺序但收集全部站点。新引用准入、缓存与交互搜索的生命周期归[索引器](indexers.md)。

`resolveTaskSourcingCandidate` 只接受任务/run/candidate ID 和 expectedRevision，要求 run 属于该任务。来源快照、任务更新、审计和规则 pin 在同一核心事务保存；不确定的 TASK_ADD 不能被新选择覆盖。失败保留旧来源，成功仅表示已接收，原 worker 继续获取和提交。默认复用未过期的同范围 run，明确 refresh 才新建。

选择纯逻辑归 `internal/resourceselection`（无 I/O），`runtime` 聚合索引器结果并按站点顺序匹配，首层命中可早停，否则取最高合格层或显式允许的兜底。配置 v7 只允许 `TITLE`/`SIZE`/`SEEDERS`，规则内固定 OR、组前置准入/排除固定 ANY（排除优先）、真实层级 0–16 层且固定 ALL、rules 为正向 ID 字符串列表（限总 JSON 192 KiB、规则 64、组 16、单层引用 32），并设独立 `fallback` 开关；没有元数据获取、检查预算或文件事实。同步预览只读搜索快照（复用 `Evaluate`），不运行检查作业或 verified。自动及人工选种报告统一调用 `EvaluateSummary`，仅在选定后走既有单个资源的获取与提交校验；核心沿用已选来源和恢复记录，不保存选择摘要或报告引用。v4 紧凑报告及任务关联均在运行库 diagnostics，按 14 天 / 最新 100000 条保留，缺失时详情不显示说明且不阻断执行/恢复；runtime v9 已删除检查作业表。当前规则语义见[资源选择说明](../../docs/resource-selection.md)。

种子元数据仅匹配 StashBox 已确认的完整目标番号，不提取或推断其他番号。种子名称或视频路径中必须至少有一处目标番号证据，且至少包含一个视频；其余未匹配的名称和视频路径不使整个资源被拒绝。候选标题和磁力显示名仍沿用完整目标番号校验，文件交付另由媒体文件计划筛选。在 `resolveBlockedSourcingTask` 中支持对 `SOURCING`（等待资源/受阻）与未完成 `DOWNLOADING`（`progress < 1` 且 `downloadCompletedAt` 为空，非清理检查点期间）手动替换磁力链接或 `.torrent` 种子文件；若磁力链接不含 `dn=` 或其 `dn=` 未包含目标番号，须前端显式提示并传 `confirmCodeMismatch: true` 跳过 `dn=` 校验（持久化于 `sourcingRequestJSON` 以支持重试）；替换已有 qB 种子的任务通过 `restartWithOptions` + `torrentguard` 清理检查点删除旧下载后重提新源，并清空停滞时长与死种指数。

对未进入终态及不可中断阶段的未完成任务（`SOURCING`、`DOWNLOADING`、`PENDING_INGEST`、`TRANSFERRING/BLOCKED`），可通过 HTTP 分片接口 `/api/tasks/{id}/media-uploads` 直接上传单视频、多段视频（按用户指定顺序）与可选外挂字幕并跳过下载；`commit` 校验文件完整后先通过 `restartWithOptions` 清理旧 qB 种子与残留下载（清理受阻时保留已上传文件及检查点），再持久化 `sourcingMode = USER_SELECTED`、在文件计划条目记录 `reason = USER_UPLOADED`、置 `progress = 1` 并直接入队 `TRANSFERRING/PENDING`。

## 分页、Home 与实时一致性

TaskSummary 默认每页 24、可选 12/24/48/96，API 上限 100；完整文件、候选和检查点按需读，摘要与详情是不同缓存实体。默认创建时间走 SQL 分页；名称/搜索、进度和更新时间排序仍可能扫描轻量 headers，这不是常量成本。后台按 128 项 keyset 工作。

`taskPage.filterCounts` 在搜索、ID 范围及额外完成时间条件内统计全部与四个互斥状态，先统计再应用当前状态和分页；`stats` 保留全局口径，不能用于关键词范围的筛选数字。普通列表沿用全局聚合，带范围条件时增加 SQL 聚合；搜索仍扫描轻量 headers 并叠加最新观测，列表与统计共用搜索谓词。

排序字段与 ASC/DESC 方向独立，默认 CREATED/DESC；对外支持 TITLE/CREATED/RELEASE_DATE/PROGRESS/STALLED_DURATION/DEAD_SCORE。标题依据卡片显示的 code、torrent name 和 ID 回退并按数字自然顺序比较；发行日期从持久 film_json 提取到轻量摘要，不读取完整检查点。缺失或空白发行日期、无停滞时长及死种指数为 0 的任务始终后置；标题/搜索/进度/停滞时长/死种指数可能扫描轻量 headers，发行日期和创建时间沿用 SQL 分页。前端分组默认关闭，仅重排当前页展示，不参与后端查询。下载阶段种子停滞时长由 `taskruntime` 在观测周期内以分段锚点累加有效停滞时间（`stalledDL`/`metaDL`/`forcedMetaDL` 及无 256 KiB 实质进展的 `downloading`/`forcedDL` 计入；暂停、排队、校验、阻塞与断连豁免；低频落盘 `runtime.db` 并在退出时结算），并结合做种数、可用度与历史完整可见时间计算 0–100 死种指数及客观原因码（暂停/排队冻结进入豁免态前的指数与环境快照），仅记录与展示，不自动切换任务阶段或换源。

Home 使用聚合及有限样本；[HomeStats](../../internal/taskruntime/home_stats.go)由首页与 Widget 共用，Widget 只执行聚合，不加载详情或联网，不支持统计的 store 不回退全量 List。四项口径与界面见[主页](../../docs/home-workspace.md)。

跨页选择独立保存最多 100 个 ID，不按当前页裁剪。处理台开始时取得注意任务会话，按最早等待顺序逐项处理；新增任务留给下轮，会话 ID 集合随待处理数增长。

快照携带 streamId/sequence，READY 与注册边界绑定，进程重启更换 stream；总线不提供持久 replay。前端按任务合并 100ms 更新，以有界 512 任务传输日志保护迟到 HTTP 响应；revision 变化刷新当前详情，纯进度不重载冷数据。缺口/溢出由挂载消费者各自恢复有界快照，全局 bridge 不拉整个历史。普通进度不让卡片跳位，成员变化或实时排序在用户操作期间提供刷新入口。完整协议见[工作台](../../docs/task-workspace.md)。

## 删除与重新选种

删除确认的一次性 `deleteStashScene` 默认 false，不保存为偏好。无持久 scene ID 时禁用并用原生 title 说明；资格不依赖任务阶段或识别成功。Stash 删除先记录 external_commands，再按精确 ID 和任务交付目录核对文件归属，经原生 sceneDestroy 删除影片、funscript 和生成资源。逐个确认消失，超时/部分失败保留任务，重试先核对已消失 ID。Stash 步骤先于 qB 策略与任务删除，不承诺跨服务回滚。保护细节见[媒体交付](../../docs/media-delivery.md#optional-stash-deletion-when-deleting-a-task)。

重新选种保留任务与影片身份，先清理旧种子、交付与 Stash 产物；全部成功后清空执行检查点并回到 `SOURCING/PENDING`，唤醒自动寻源。清理失败保持受阻；不排除旧资源，仍可能再次选中。没有旧状态自动迁移。

## 详情信息与数据来源

详情摘要保留影片封面、标题、发行日期、片商和演员，不重复详情页标题的番号，任务状态统一在流程区显示：当前节点展示真实状态和进度，阻塞原因及处理入口归对应节点，等待资源的检查安排放在寻源节点，完成终点显示“已入库”；影片资料区不再重复状态标签或错误横幅。无持久 Stash 影片关联时使用任务影片快照；有关联时读取实际 Stash 影片资料，并在摘要提供各影片的 Stash 跳转入口，不再显示独立的 Stash 影片信息卡。读取失败保留最近确认的 Stash 资料并提示重试；成功空结果提示关联影片未找到，不以原始资料冒充 Stash 内容。详细信息默认收起原始资料来源地址、媒体库位置、选源方式、分类和创建/更新时间。演员较多时摘要限制两行，展开后可查看完整名单。待资源检查安排直接可见，不隐藏需要操作的文件确认或失败原因。

种子信息中的“内容位置”来自任务最后保存的 qB content_path，表示下载器环境中的内容根目录或单文件路径；缺少该值时仅显示“保存目录”（savePath）。savePath 在提交时可来自用户/默认设置，下载进度同步后可由 qB save_path 覆盖，不能统一当作已确认的文件位置。TorrentName 来自 qB name 的已保存观测，不回退为索引候选标题；它与独立下载器观测的更新节奏不同，可能是上次同步结果。显示与复制沿用各自原值，不拼接或推算内容路径。

种子信息的哈希、链接、路径、分类和标签归默认折叠的详细信息，保留原值复制；下载/做种/停止分别显示相关指标；任务详情的启停、汇报、校验及两种移除操作平铺，全局列表继续使用菜单，共用删除资格与确认保护。当前 qB 名称优先，读取失败保留最近确认观测，不回退为搜索标题。文件摘要为选中数量/全部数量及选中大小。

跳过文件默认折叠，标题保留文件数与大小；展开后可检查原路径和跳过原因。可选视频、已选下载文件和字幕保持直接展示，不改变文件选择、合并顺序或提交契约。

种子指标补充：下载中默认并列展示上下行速度、Seeder/Peer 的已连接数（Tracker 总数）与预计剩余时间；速度不在详情重复。数值详情按屏宽每行 2–3 项，长路径可跨列，日期时间按列换行。`lastSeenAt` 是 Moji 最近观测到种子的时间，不是 qB `seen_complete`；负可用副本数/连接数显示未知。内部 `indexer-resource:` 仅供后端解析，不显示为可复制的种子链接；保留真实磁力和 HTTP(S) 地址。移除按钮沿用后端入库完成、独立副本和文件占用保护，菜单显示禁用原因，不放宽删除资格。

分片进度取当前可见详情种子的真实 qB `pieceStates`，随最近观测变化更新，不新增独立轮询器。后端仅接受新鲜且存在的种子，读取限时 3 秒、并发 2，最多聚合为 512 个连续分片区间并保留三种状态计数；失败保留已确认图像并提示，不从总体百分比推算。活动时间来自 `time_active`，最后完整可见来自 `seen_complete`，与 Moji 观测时间分开；未知 Tracker 总数、时间及旧缓存缺失字段保持未知。详情不再显示选中文件总大小，种子名称加大加粗，区块标题沿用共享卡片字级。

自动报告 v4 在等待资源、寻源阻塞和下载未完成时支持 selectTaskReportCandidate，旧 v3 和手动单项报告只读。按任务、报告、候选 ID 与 revision 核验，允许覆盖自动偏好，先验证目标、来源和种子身份再清理。已有磁力直接用，其他候选按需取种。换源意图及已验证附件写入核心清理检查点，重启或重试继续原目标，切换后进入 USER_SELECTED 下载队列。原始候选随诊断过期，私有定位不进入公开报告或审计。

任务详情的“查看选种报告”纯文字按钮置于选种节点动作区最左侧，存在运行报告才显示；无论处于选种、下载或完成阶段都可点击打开独立说明窗口。窗口标题带番号，顶层只显示一次冻结规则组与结果，不再单独重复选中资源标题；自动推荐按 `selectedIndex` 映射，当前选中按任务的资源 ID 映射（淡绿色底与居中“已选中”水印），不按标题推断；状态图标在标题左侧并保留可访问名称及 `title` 提示，体积与做种靠左、简短原因（命中优先级名、兜底、命中排除规则名或真实拒绝原因，多条中点分隔）同行靠右。报告只展示候选摘要，不再展示或持久化逐规则/逐条件依据（预览仍保留自身 `Evidence`）；缺失、空结果与不完整覆盖保持真实，关闭回到原任务和入口焦点。

## 修改时验证

创建与去重覆盖 taskflow/runtime/GraphQL 和持久化；选源覆盖 run 归属、来源准入、提交不确定及重启。媒体与外部删除覆盖持久意图、部分成功和响应丢失。工作台覆盖[后端](../../internal/taskruntime/task_workspace_test.go)、[序列恢复](../../web/src/graphql/taskEventTransport.test.ts)和[端到端集成](../../web/tests/e2e/integration.spec.ts)。选种报告需验证冻结来源匹配、v3 扁平摘要渲染与聚焦恢复；历史过程复核留存于 Git 历史，不作为再次迁移的授权。
