# 项目定位与架构地图

核对日期：2026-12-11；代码基线：`32bec7d`；状态：当前源码架构与边界。工程变更遵守 [工程规范](standards/engineering.md)，最近基线与文档校准见 [2026-12-11 基线复核](reviews/2026-12-11-baseline-alignment.md)。

## 产品目标

Moji 把“演员或影片意图”转为可恢复的下载与入库工作流。成功标准是后台能够持续完成自动化，失败时状态可信、原因可解释、用户有下一步可做。Stash 继续承担媒体库、元数据与播放资源管理；qBittorrent 负责 BT 传输。统一 indexer 服务组装内置 Cardigann 与可选 Jackett，当前契约见[索引器](modules/indexers.md)。本页不记录运行实例或部署状态。

长期需要适应较大的演员库与任务历史，但“存在分页和限流”不等于已验证任意规模。当前未完成工作见 [TODO](TODO.md)，暂缓的中/高风险技术债与去重项见 [第三批清单](plans/tech-debt-and-dedup.md)。

## 运行链

```mermaid
flowchart TD
  UI[React Web / GraphQL / HTTP] --> Access[access：可选会话 / API Key / Origin]
  Access --> Domains[演员 / 发现 / 订阅及发行复核]
  Access --> Flow[taskflow：创建意图]
  Domains --> Flow
  Flow --> Tasks[taskruntime：持久任务与状态机]
  Tasks --> Selection[resourceselection：纯规则引擎]
  Tasks --> Indexers[统一索引与种子验证]
  Indexers --> Builtin[内置 Cardigann]
  Indexers --> Jackett[可选 Jackett]
  Tasks --> QB[qBittorrent 下载与文件选择]
  Tasks --> Media[mediafiles：整理与交付]
  Tasks --> StashSync[stashsync：扫描 / 生成 / 识别 / 验证]
  StashSync --> Stash[Stash 媒体库]
  Download[downloader：独立观测与清理] --> QB
  UI --> Download
  Domains --> Metadata[metadata / stashboxcache]
  Metadata --> StashBox[StashBox 元数据]
```

代码入口：[main.go](../cmd/moji/main.go)。启动先加载配置与日志，取得存储目录所有权并校验 generation，再组装客户端、领域服务、事件总线、GraphQL 和 HTTP 路由。随后启动寻源、下载器观测、任务推进、订阅调度、缓存清理、统计、备份维护和数据库性能采样。

关闭时取消应用 context，关闭订阅、停止 HTTP 接单并等待请求和 worker，最后关闭数据库。新的后台执行必须接入生命周期和等待机制；不要把请求 context 当作已接收后台作业的生命周期。

## 代码所有权

| 区域 | 负责什么 | 进一步阅读 |
| --- | --- | --- |
| `cmd/moji` | 依赖组装、工作循环、HTTP、运行设置 | [运维](modules/operations.md) |
| `cmd/moji-storage`、`internal/datamigration` | 离线准备、校验、激活与恢复；不初始化外部客户端 | [存储](modules/storage.md) |
| `cmd/moji-config`、`cmd/moji-indexer-{check,replay}` | 离线配置校验/迁移与索引器语料/差分 CI 工具 | [开发](workflows/development.md) |
| `internal/config`、`internal/access` | 分区 YAML 原子配置保存、可选账户会话、API Key 与共享 Origin 控制 | [运维](modules/operations.md) |
| `internal/graphqlapi`、`graphql/moji` | 传输契约、错误、映射；业务规则在领域层 | [开发](workflows/development.md) |
| `internal/film`、`internal/taskflow` | 影片身份、完整番号、VR 判定、确认与创建意图 | [任务](modules/tasks.md) |
| `internal/taskruntime`、`internal/resourceselection` | 任务身份、持久化、寻源、无 I/O 资源选择引擎 v7、下载、阶段推进、工作台与事件 | [任务](modules/tasks.md) |
| `internal/indexer`、`internal/cardigann`、`internal/tracker`、`internal/indexerdefs`、`internal/indexeradmin`、`internal/indexercheck`、`internal/indexerlogin` | 统一搜索与取种、声明式解释器、顺序检索适配器、运行时规则库、配置站点与脱敏目录、隔离诊断及登录挑战管理 | [索引器](modules/indexers.md) |
| `internal/indexercategory` | 标准 Torznab 数字 ID/名称的只读映射，由索引适配器和 Cardigann 共用 | [索引器](modules/indexers.md) |
| `internal/indexerquery` | 内置与统一搜索入口共享的命名参数资格、大小写规范化和重复别名拒绝；不拥有网络或任务状态 | [索引器](modules/indexers.md) |
| `internal/torrentsearch`、`internal/indexerdownloads` | 交互搜索持久接收、逐站进度、候选分页/归属、取消与重启中断；应用 worker 复用统一索引服务 | [索引器](modules/indexers.md) |
| `internal/torrentmeta` | 有界纯 torrent 元数据与 magnet 解析；原始字节、文件路径与哈希，供索引获取缓存和任务验证共用 | [索引器](modules/indexers.md) |
| `internal/subscription` | 订阅动作、检查 reservation、待发行生命周期、发行策略和持久复核 | [订阅](modules/subscriptions.md) |
| `internal/search` | 聚合搜索所需的既有任务+种子合并（`WORK`）、影片、待发行、复核只读投影，不保存统一影片状态 | [Web](modules/web.md) |
| `internal/performer`、`internal/discovery` | 演员读取、选片资格、发现与创建入口 | [目录](modules/catalog.md) |
| `internal/metadata`、`internal/stashboxcache` | 已配置 endpoint、演员映射和可重建目录缓存 | [目录](modules/catalog.md) |
| `internal/mediafiles`、`internal/stashsync` | 媒体产物、路径映射与 Stash 操作 | [媒体](modules/media.md) |
| `internal/storage`、`internal/durablefile` | 连接、迁移、恢复、原子文件持久化与共享 SQLite 辅助 | [存储](modules/storage.md) |
| `internal/downloader` | 独立 qB 观测、控制、保留策略与删除核对 | [运维](modules/operations.md) |
| `internal/imagecache` | 鉴权图片代理、磁盘缓存、头像派生图 | [目录](modules/catalog.md) |
| `internal/apptime`、`internal/releasedate`、`internal/ordering` | 共享应用时区、发行日期资格、业务日历与数字自然排序 | [订阅](modules/subscriptions.md) |
| `internal/eventbus`、`internal/batch` | 通用内存扇出事件总线、按键引用计数锁与有界并发批处理原语 | [工程规范](standards/engineering.md) |
| `internal/stats`、`internal/logging` | 依赖状态、运行统计、日志与事件 | [运维](modules/operations.md) |
| `internal/controller/api`、`internal/webui` | 辅助 HTTP API、健康检查与 SPA 静态文件 | [运维](modules/operations.md) |
| `pkg/{stash,stashbox,jackett,qbittorrent,flaresolverr}` | 可复用的外部服务客户端 | [运维](modules/operations.md) |
| `web/src` | 路由、实体缓存、领域 hooks、操作界面、帮助和 i18n | [Web](modules/web.md) |

## 状态真值

| 数据 | 真值 |
| --- | --- |
| 演员订阅标记、媒体库实体、识别元数据 | Stash；StashBox 提供外部目录 |
| 任务身份、选择、检查点、发行决定和外部意图 | generation 内核心库 `moji.db` |
| qB 实际存在、传输、做种情况 | 最近一次完整成功的 qB 观测，标注新鲜度 |
| 可重建进度、下载器观测、资源选择报告与 API Key 使用观测 | 内存及 `runtime.db`（含 `resource-selection-report` 诊断及 `api_key_usage`） |
| StashBox 目录缓存 | `cache/stashbox/cache.db`；不能替代上游身份校验 |
| 运行设置与访问凭据 | 指定的 YAML（含 `system.access` 密码/Key 哈希），由 config store 原子写入 |
| 交付产物与所有权回执 | 媒体目录与 `.moji-receipts` |
| 浏览器实体缓存与事件 | 展示和同步机制；刷新后从领域快照重建 |

核心决定与诊断分离，SQL 事务不跨网络、媒体处理或多个数据库文件。任务完成、下载完成和做种结束是不同事实。

## 可维护性结论

现有领域模块、任务创建入口、统一存储 owner 和前端共享组件是继续发展的基础。当前不需要以全仓重写或引入新框架解决组织问题。

Go CI 已在 [ci.yml](../.github/workflows/ci.yml) 配置为全包默认离线测试。高优先级风险仍有 [S-001](TODO.md#s-001) 的全量上游读取；中等维护问题是 [A-001](TODO.md#a-001) 的跨业务设置编辑热点与 [A-002](TODO.md#a-002) 的过宽消费接口，另有待分批处理的 [第三批技术债清单](plans/tech-debt-and-dedup.md)。后几项按实际改动增量收敛，不为了文件行数拆散同一状态机。

## 有意保留的实现差异

- 生产使用 Manager 注入的 managed repositories；内存和独立 SQLite 构造器仍用于测试或兼容路径。不能根据旧构造器推断生产布局。
- 实时总线不持久化，也没有通用 replay；任务使用 stream/sequence 快照恢复，订阅检查与下载器使用各自的受控轮询，性能数据采用推送。
- 历史全量检查只有 [提案](plans/performer-full-scan.md)，不能从现有手动检查推断已经扫描全部历史。
- 部署和用户操作的细节位于根 [README](../README.md) 和 [docs](../docs)，模块文档只记录开发需要保持的契约。
