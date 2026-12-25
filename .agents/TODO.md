# 未完成工作

清单核对：2026-12-11，源码基线 `32bec7d`；最近校准见[2026-12-11 基线复核](reviews/2026-12-11-baseline-alignment.md)。这是唯一活动清单，完成项退出，证据在复核或 Git；ID 不复用。历史测试与部署状态不作为当前事实。

剩余 6 项：用户需求 R-003；维护 S-001/A-001/A-002；未落地设计 F-001/F-002。另有一批中/高风险去重与遗留接口下线事项集中记录在[第三批技术债清单](plans/tech-debt-and-dedup.md)，待分批确认后处理。维护建议不覆盖用户需求顺序。

## 用户提出的产品工作

<a id="r-003"></a>
### R-003 · 记录手动排除的选种项，形成记忆系统

状态：待深入讨论；来源：用户明确需求，尚未确定具体产品语义。

目标：保留用户在手动选种时明确排除的选项，使后续选择能够使用这份记忆。

待讨论：排除项以 hash、站点资源 ID、URL 或其他身份表示；作用范围是当前任务、影片、站点还是全局；未来是隐藏、降权还是硬排除；有效期、撤销/清空入口、跨来源重复、与自动选种/逐站回退的交互，以及持久化和备份范围。

验收：先确认可解释、可查看和可撤销的领域设计，再确定数据契约与实现；刷新/重启后保持确认过的排除决定。不能将“没有选择某项”自动解释成用户排除，也不能先猜一套全局学习规则上线。

下一步：结合已完成的资源规则审核结果，以几组真实手动选种场景深入讨论排除与再次出现的预期，形成独立设计后再开发。

## 已确认的维护缺口

<a id="s-001"></a>
### S-001 · 使演员与场景浏览的上游读取有界

状态：待设计；建议优先级：P1。

证据：2026-12-11 源码核对，[performer.List](../internal/performer/service.go) 已改用精简 `PerformerList` 查询，但底层仍调用全量 `allPerformers`；[本地场景](../internal/performer/performer_detail.go) 仍 `per_page=-1` 后合并，订阅列表也依赖全演员读取。[待发行查询](../internal/subscription/upcoming.go) 的 activeUpcomingPerformers 同样全量读取 Stash 演员后判断订阅关系。批量选片定向查询已经实现，不属于本项未完工作。

验收：明确可见列表所需的分页、准确计数、搜索和跨源排序契约；用大 fixture 证明读取数量、内存和调用次数有界，不能只把全量集合藏进缓存。保留订阅真值、选片资格和跨页选择语义。

下一步：从调用方测量演员/profile/场景/待发行查询的耗时与请求数，确定可由 Stash 端过滤和分页的部分，再设计跨源合并契约；未测量不先增加并发。若优化需要延迟订阅真值或改变完整结果承诺，先向用户复核。

<a id="a-001"></a>
### A-001 · 缩小跨业务设置编辑器与样式的修改影响面

状态：已随新版设置工作区拆分完成；来源：2026-11-01 静态架构复核。

证据：旧 `PolicySettingsEditor` 已随 v1 下线移除，各业务设置区已拆分至 [TasksSettingsTab](../web/src/components/settings/TasksSettingsTab.tsx)、[StashSettingsTab](../web/src/components/settings/StashSettingsTab.tsx)、[IndexersSettingsTab](../web/src/components/settings/IndexersSettingsTab.tsx)、[DownloaderSettingsTab](../web/src/components/settings/DownloaderSettingsTab.tsx) 与 [SystemSettingsTab](../web/src/components/settings/SystemSettingsTab.tsx) 并由 [SettingsPrimitives](../web/src/components/settings/SettingsPrimitives.tsx) 共享基础控件。

验收：沿实际需求按业务职责分离编辑/编码与样式所有权，复用现有公共字段控件；分区 patch、自动保存、失败重试、路由/草稿、当前规则语义与视觉保持既有契约；不引入第二套表单引擎或仅把原文件机械分段。

下一步：选择下一次真实涉及的设置区域，先明确它使用的字段、查询和保存边界，再单区域提取并验证相邻区域不受影响；不要以规范任务为由启动全部设置页重写。

<a id="a-002"></a>
### A-002 · 按消费能力收窄任务运行时接口

状态：待处理；建议优先级：P2；来源：2026-11-01 静态架构复核。

证据：[graphqlapi.TaskRuntimeService](../internal/graphqlapi/resolver.go) 同时暴露创建、读取、生命周期、批量与同步/扫描，类型层仍允许创建调用绕过 taskflow；当前 [生产 resolver](../internal/graphqlapi/task.resolvers.go) 已正确走 TaskFlow，没有据此确认正在绕过的缺陷。

验收：按真实调用方使用的读、操作或 worker 能力收窄依赖，创建入口仍受 taskflow 边界约束；mock 更聚焦，共享状态机、持久意图、后台生命周期和 API 行为不变。不因拆接口引入重复状态机或无实际消费者的新层。

下一步：盘点 main、GraphQL 与领域消费者各自的方法使用，选择一个调用方先收窄；保留仍有真实消费者的兼容能力。

## 未落地的产品设计

<a id="f-001"></a>
### F-001 · 演员历史全量检查

状态：待设计，已有历史产品要求；不表示本轮授权实施；建议优先级由用户目标决定。

证据：[校准后的提案](plans/performer-full-scan.md)。当前没有 job/API/source，全量扫描与手动增量检查不同。

验收：按提案覆盖完整分页、策略快照、Stash/Moji/作业内去重、持久恢复、取消与 UI；新增来源必须演进核心库 CHECK；claim 与任务创建间的崩溃不能导致漏处理。

下一步：先具体化核心迁移和场景 claim 恢复协议，再选择实施切片。

<a id="f-002"></a>
### F-002 · 明确持久审计的用户查询需求

状态：待设计；建议优先级：P2。

证据：核心库已有 audit_events 和历史归档，[TaskInspector](../web/src/components/tasks/TaskInspector.tsx) 展示的是阶段路径；当前 GraphQL 未提供通用的持久审计分页读取。不能再把“缺一切任务历史”作为事实，也不能把实时事件当作历史回放。

验收：先定义用户要回答的故障问题、可展示字段和脱敏范围，再决定是否增加有界审计查询；复用现有持久事实，不另建重复事件库。

下一步：用实际排障场景确定最小只读模型；在此之前不承诺持久 replay 或完整时间线。

## 暂缓的技术债与去重规划

- [第三批技术债与中/高风险去重清单](plans/tech-debt-and-dedup.md)：收录事件总线/批处理并发收敛、设置 CSS 冲突治理、GraphQL Fragment 抽取及遗留兼容下线项（`F7`/`F9`–`F11`、`C1`/`C4`/`C7`/`C8`/`C10`/`C11`/`C13`/`C14`、`D7`/`D8`），与产品未完需求分开，按后续单独批次回顾和执行。
