# 第三批技术债与中/高风险去重清单

状态：已完成确认范围内全部分批执行（批次 3-A 至 3-E，其中 `C14b` 正式暂缓、`D8` 确认保留）；基线：`32bec7d`（2026-12-11）。本清单收录 2026-12-11 全仓审计中属于中/高风险或需要产品与兼容性确认的精简、接口下线和去重项；实施前均按具体条目评估影响并经用户确认。

## 1. 遗留存储与接口下线

### F7 · 移除前端旧同步刷新订阅 mutation
- **状态**：已完成（批次 3-B）
- **风险**：低–中
- **现状**：[subscription.graphql](../../web/src/graphql/subscription.graphql) 中 `RefreshSubscribedPerformer`、`RefreshSubscriptionsNow`、`RefreshSubscribedPerformers` 已被异步 `startSubscriptionCheck` 替代，前端业务代码无调用。
- **结果**：已删除上述 3 个前端 GraphQL 操作、对应 [cache.ts](../../web/src/graphql/cache.ts) 更新器、[cache.test.ts](../../web/src/graphql/cache.test.ts) 与 [PerformersRoute.test.tsx](../../web/src/app/routes/PerformersRoute.test.tsx) 中的旧测试引用，并重新生成 `web/src/graphql/generated/`。

### F9 · 下线仅测试使用的旧独立 SQLite 建表与 CRUD
- **状态**：已完成（批次 3-D）
- **风险**：中–高
- **现状**：生产环境曾通过 `storage.Manager` 使用 `NewManagedStore` / `NewRelationalTaskStore`，但 `internal/subscription/sqlite_db.go`、`internal/subscription/sqlite_schema.sql`、`internal/taskruntime/sqlite_db.go`、`internal/taskruntime/sqlite_schema.sql` 与 `internal/taskruntime/sqlite_store.go` 中的独立 `NewSQLite*` CRUD 仍被约 16 个测试文件调用。
- **结果**：已将生产复用的 `sqliteTaskRow`、`taskSelectSQL`、`sqliteTaskParams`、`taskToSQLiteParams`、`translateTaskConstraintError` 与时间/可空字符串辅助函数拆出至 [task_row.go](../../internal/taskruntime/task_row.go)；移除 `SQLiteTaskStore` 及其独立建表与测试专属升级/轮询测试（保留 `ReadLegacyTasks`、`subscription.NewLegacyReader` 与 `LoadCheckRuns` 只读兼容路径供 `datamigration` 使用）；将 `internal/subscription`、`internal/taskruntime` 与 `internal/graphqlapi/home_test.go` 的测试统一迁至 `storage.Manager` 夹具（保留业务不变量测试并清理 `internal/storage/sqlite_helpers.go` 未再使用的 `ColumnExists`）。

### F10 · 评估并清理服务端 GraphQL 遗留端点
- **状态**：已完成（批次 3-E）
- **风险**：中–高
- **结果**：按确认的兼容性策略保留 [settings.graphql](../../graphql/moji/types/settings.graphql) 中 8 个设置 mutation（`updateAutomationSettings`、`updateIngestSettings`、`updateJackettSettings`、`updateQBittorrentSettings`、`updateSettingsSection`、`updateStashBoxCacheSettings`、`updateStashSettings`、`updateSystemSettings`）、Companion 接口 `Query.performerSubscriptionStates` 以及显式刷新入口 `Mutation.refreshTrendingScenes`；已下线 5 个无契约且无前端引用的端点（`Mutation.queueDiscoveredScene`、`Mutation.stashMetadataScan`、`Query.stashJob`、`Query.qbittorrentTorrents`、`Query.taskSummaries`）及其 Schema 类型（`graphql/moji/types/stash.graphql`、`QueueDiscoveredSceneInput`、`QBTorrent`）、Resolver 映射、视觉测试夹具占用与对应测试，并重新生成服务端 `internal/graphqlapi/` 与前端 `web/src/graphql/generated/`。

### F11 · 退役离线 v1→v2 数据库迁移链路
- **状态**：已完成（批次 3-E）
- **风险**：高
- **结果**：已确认无需 v1→v2 离线迁移链路后整体退役：移除 [moji-storage](../../cmd/moji-storage/main.go) 的 `prepare` 子命令、整个 `internal/datamigration/` 包、`internal/taskruntime/legacy_import.go`、`task_row.go` 中的 `taskSelectSQL`、`subscription.NewLegacyReader`、`check_store.go`/`release_review_store.go` 中的旧只读分支以及 `downloader.ImportLegacyState` 与对应测试，同步更新 [database-operations.md](../../docs/database-operations.md) 与存储架构文档。

## 2. 后端 Go 并发与领域去重

### C1 · 统一 4 套内存事件总线（含 1 处现行计数缺陷）
- **状态**：已完成（批次 3-A）
- **风险**：中
- **现状**：[internal/stats/events.go](../../internal/stats/events.go)、[internal/subscription/events.go](../../internal/subscription/events.go)、[internal/taskruntime/task_events.go](../../internal/taskruntime/task_events.go)、[internal/logging/events.go](../../internal/logging/events.go) 曾存在约 450 行近乎一致的 fan-out 订阅/退订/计数/关闭样板；且 [logging/events.go](../../internal/logging/events.go) 原在 `Subscribe` 中误增了 `publishedEvents`。
- **结果**：已抽取泛型 [internal/eventbus/bus.go](../../internal/eventbus/bus.go)（`Bus[T]`），通过配置保留 `logging` 不写 `slog`、保留 `taskruntime` 的 `SubscribeWithReady` 与溢出重同步钩子，并修复 `logging` 发布计数缺陷及补充测试。

### C4 · 收敛批处理 Worker 池与按 ID 引用计数锁
- **状态**：已完成（批次 3-A）
- **风险**：低–中
- **现状**：[internal/taskruntime/task_batch.go](../../internal/taskruntime/task_batch.go) 与 [internal/subscription/performer_batch.go](../../internal/subscription/performer_batch.go) 曾重复实现 `normalize*BatchIDs`、`lockTask` / `lockPerformerOperation` 及有界并发 worker 汇总。
- **结果**：已抽取共享 [internal/batch](../../internal/batch/batch.go)（`KeyedLocker`、`NormalizeIDs`、`Run`），保留并发锁引用计数清理不变量与原单元测试。

### C7 · 收敛受管种子权限校验与配置 YAML 修改管线
- **状态**：已完成（批次 3-A）
- **风险**：中
- **现状**：[internal/downloader/management.go](../../internal/downloader/management.go) 与 [internal/taskruntime/torrent_management.go](../../internal/taskruntime/torrent_management.go) 曾各自实现 `managedTorrent` 权限核对；[internal/config/indexer_commands.go](../../internal/config/indexer_commands.go) 与 [internal/config/patch.go](../../internal/config/patch.go) 曾重复 YAML AST 变更管线并在 `ErrInvalidSettings` 包装与 `normalizeIndexerNode` 时机上有差异。
- **结果**：已导出 `taskruntime.VerifyManagedTorrent` 供 `downloader` 映射哨兵错误；在 [internal/config/patch.go](../../internal/config/patch.go) 抽取共享 `mutateDocumentLocked`，保持既有错误包装与规范化语义。

## 3. 前端 Web 样式、Hook、组件与 GraphQL 去重

### C8 · 治理设置样式三份重复与现行 CSS 冲突（关联 [A-001](../TODO.md#a-001)）
- **状态**：已完成（批次 3-C）
- **风险**：高
- **结果**：已确立三份设置样式表的唯一所有权边界：[settings-shell.scss](../../web/src/styles/settings-shell.scss) 唯一承载壳层、`.secret-input`（去除 `&__field` 上的 `!important` 冲突）、`.settings-feedback`、`.image-cache-management` 与独立危险视觉 `.image-cache-confirm`；[settings-system.scss](../../web/src/styles/settings-system.scss) 唯一承载 `.switch`（CSS 变量统一实现及 `--sm`/暗色变体）、`.switch-row`、`.image-cache-switch` 与 `.image-cache-config`；[settings.scss](../../web/src/styles/settings.scss) 仅保留策略与 StashBox 来源区独有样式并删除无引用死规则。同时移除 `DownloaderSettingsTab.tsx` 多余的 `settings.scss` 导入，并在 `DownloaderSwitch.tsx` 显式导入 `settings-system.scss`。

### C10 · 合并两族共 5 个 GraphQL 订阅 Hook
- **状态**：已完成（批次 3-B）
- **风险**：中
- **结果**：已抽取 [useSequencedSubscription.ts](../../web/src/hooks/useSequencedSubscription.ts) 与 [useInvalidationSubscription.ts](../../web/src/hooks/useInvalidationSubscription.ts)，合并 `usePerformerSubscriptionEvents`、`useServiceStatusEvents`（补齐错误恢复刷新逻辑与单测）、`useLogEvents`、`useIndexerEvents` 与 `useTorrentSearchEvents`，保留全部原有导出类型与测试行为。

### C11 · 统一浮动弹出层定位组件（修复现行漂移）
- **状态**：已完成（批次 3-B）
- **风险**：中
- **结果**：已抽取共享 [AnchoredPopover.tsx](../../web/src/components/common/AnchoredPopover.tsx)（采用 `ToolbarOverflow` 的缩放精度计算与 `.drawer` Portal 挂载逻辑并补充单测），收敛 [PaginationOptions.tsx](../../web/src/components/common/pagination/PaginationOptions.tsx) 与 [ToolbarOverflow.tsx](../../web/src/components/common/workspace-toolbar/ToolbarOverflow.tsx)。

### C13 · 抽取 StashBox 影片候选检索与确认共享模块
- **状态**：已完成（批次 3-B）
- **风险**：中
- **结果**：已抽取 [useFilmCandidateSearch.ts](../../web/src/components/discovery/useFilmCandidateSearch.ts)（含并发防竞态单测）与 [FilmSourceControls.tsx](../../web/src/components/discovery/FilmSourceControls.tsx)（`StashBoxSourceSelect`、`FilmSourceError`），收敛 [SelectionTargetPicker.tsx](../../web/src/components/discovery/SelectionTargetPicker.tsx) 与 [FilmTaskConfirmation.tsx](../../web/src/components/discovery/FilmTaskConfirmation.tsx)。

### C14 · 抽取高频 GraphQL Fragment（`C14b`）并迁出 `tasks.scss` 残留演员样式（`C14a`）
- **状态**：`C14a` 已完成（批次 3-C）；`C14b` 已正式暂缓（用户确认暂缓）
- **风险**：中
- **现状**：`web/src/graphql/` 中 `StashPerformer` 重复 12 次、`SubscribedPerformer` 重复 7 次、`Task.files` 重复 5 次、`DiscoveredScene` 与 `torrentSelection` 各重复 2 次；[tasks.scss](../../web/src/styles/tasks.scss) 原残留 `.performer-*` / `.profile-*` 规则并被 [performers.scss](../../web/src/styles/performers.scss) 覆盖。
- **结果**：`C14a` 已将 `.profile-card`、`.avatar`、`.performer-detail-card`、`.profile-icon`、`.profile-check-meta`、`.performer-scene-card`、`.profile-actions`、`.profile-action-icon` 与 `.performer-detail-hero` 完整迁入 [performers.scss](../../web/src/styles/performers.scss)，保留任务详情与卡片的两处子选择器引用，清理 `tasks.scss` 与 `responsive.scss` 中 4 处无引用死规则；`C14b` 因 `fragment-masking` 全量改造成本高于收益已正式暂缓，仅在局部页面重写时按需引入 Fragment。

## 4. 可选依赖与打包碎片优化

- **D7 · 统一 `@fortawesome/free-solid-svg-icons` 导入风格**（状态：已完成，批次 3-B）：已将 23 个深路径 CommonJS 子导入文件全部统一为主入口 ESM 具名导入（`from "@fortawesome/free-solid-svg-icons"`），消除 28 个重复图标与 `fa*.js` 碎片 chunk。
- **D8 · 评估是否移除 `github.com/andybalholm/brotli`**（状态：已确认保留）：[go.mod](../../go.mod) 中 [internal/webui/handler.go](../../internal/webui/handler.go) 用于静态资源直接 Brotli 压缩；用户确认保留服务内置 Brotli 能力，不移除该依赖。
