# 阶段复核：基线校准与指引整理（2026-12-11）

基线：`32bec7d`（第一批低风险依赖、冗余文件与重复代码精简完成提交）上的 `.agents/` 整理工作树；范围：源码基线校准、第一批清理证据、`.agents/` 架构与模块同步，以及第三批技术债建档。

## 阶段判断

截至 `32bec7d`，Moji 核心自动化工作台、资源选择 v7、统一主页聚合搜索（含 `WORK` 任务与种子合并查询）、全局 `?review=1` 复核弹窗、`internal/access` 可选账户与 API Key 认证以及低风险依赖/代码清理均已闭环；未实现或待重构项集中在 [TODO](../TODO.md) 与 [第三批技术债清单](../plans/tech-debt-and-dedup.md)。

## 旧结论校准

| 旧判断 | 当前事实 | 源码或回归证据 |
| --- | --- | --- |
| 资源选择仍需 `plans/resource-selection.md` 与 14 份迭代复核 | 引擎与简化版扁平 `TaskSelectionReport` 已落地并吸收进模块契约 | [resourceselection](../../internal/resourceselection/policy.go)、[TaskSelectionReport](../../web/src/components/tasks/TaskSelectionReport.tsx) |
| `modules/web.md` 仍写按“最近检查时间”排序与折叠选种证据 | 演员排序已改为 `ACTIVITY`，选种报告改为扁平 `<ol>` 摘要 | [subscription.graphql](../../graphql/moji/types/subscription.graphql)、[catalog](../../.agents/modules/catalog.md) |
| `architecture.md` 漏列 `access`、`resourceselection`、`WORK`、`ordering` 等 | 已按 `32bec7d` 补齐所有权、Mermaid 图与运行库状态真值 | [architecture.md](../architecture.md) |
| `S-001` 仍写 `performer.List` 调用 `AllPerformers` | `performer.List` 已改用精简 `PerformerList`，但仍读取全量基础列表 | [performer/service.go](../../internal/performer/service.go) |
| Companion P2（Stash 实例校验、Scene 集成）是否进 TODO | 用户确认大概率不实现，不纳入 TODO 并清理占位说明 | 本轮用户确认 |

## 验证

| 检查 | 实际命令及环境 | 结果 / 限制 |
| --- | --- | --- |
| Go 全包离线回归 | `GOCACHE=/tmp/moji-go-cache go test ./...`（基线 `32bec7d`） | 全部 Go 包通过；真实服务/opt-in 测试默认跳过 |
| 前端单测 / 构建 / i18n | `npm --prefix web test`、`build`、`i18n:check`（基线 `32bec7d`） | 95 个文件 / 620 个测试通过、构建通过、0 处硬编码 CJK |
| 文档链接与路由 | `python3 .agents/scripts/check_docs_test.py`、`check_docs.py`、`git diff --check` | 本轮整理后重新运行并全部通过 |

## 剩余边界

- 已确认未完产品/架构需求继续跟踪在 [TODO](../TODO.md)（`R-003`、`S-001`、`A-001`、`A-002`、`F-001`、`F-002`）。
- 2026-12-11 全仓审计识别出的中/高风险重构与兼容下线项单独保存在 [第三批技术债清单](../plans/tech-debt-and-dedup.md)，分批确认后实施。
- `2026-11-07-stash-identify-parity.md` 因记录不可替代的 Stash v0.31.1 13 组原生对照协议而保留，其余 35 份过程复核由 Git 历史保存。

## 文档变化

- 删除 `plans/resource-selection.md` 与 35 份已由模块吸收的过程复核；新增本快照与 [tech-debt-and-dedup.md](../plans/tech-debt-and-dedup.md)。
- 校准 `AGENTS.md`、`README.md`、`architecture.md`、`TODO.md`、`workflows/*`、`standards/engineering.md`、`references/agent-design.md` 及全部 8 个模块文档，并同步修复 `docs/task-workspace.md`、`docs/settings.md` 过时描述。
