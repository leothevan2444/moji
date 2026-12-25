# 开发与验证

核对：2026-12-11，基线 `32bec7d` 的 package scripts、CI 和构建/生成入口。命令均从仓库根目录运行。代码变更遵守 [工程规范](../standards/engineering.md)，界面和用户流程另遵守 [产品体验规范](../standards/product.md)。

## 从用户结果到验证

1. 先说明用户目标、当前事实与期望行为，核对已有产品决定；涉及默认策略、名称、主流程或精度/耗时取舍时先向用户复核，常规技术选择自主推进。
2. 找到受影响领域、状态所有者、契约和最接近的既有界面/组件；涉及新功能或流程变化时写一段内部用户路径及成功、失败、返回/刷新场景，局部修复核对已有路径，不自动把设计文字放进 UI。
3. 在已有架构和设计语言上实现；需要调整 API、配置、数据或恢复协议时同步闭合，不能只让页面先假定后端支持。
4. 按下表选择验证，并逐句检查新增用户文案的依据、必要性和表达；界面变化对照邻近区域及相关状态人工走查，不能只看测试数量或孤立截图。
5. 检查 diff，更新当前契约/未完成清单与必要交接；记录用户确认、验证结果、局限和剩余项。文档任务按文档范围验证，不无故重跑业务 suite。

## 环境与起步

Go 最低版本看 [go.mod](../../go.mod)（当前 1.25）；前端 CI 显式使用 Node 22，依赖按 `web/package-lock.json` 安装；真实多部件媒体测试需要 FFmpeg/ffprobe。Docker 构建镜像目前也对齐为 Go 1.25。

```sh
git status --short
git log -5 --oneline
npm --prefix web ci
```

已具备依赖时无需反复安装。原生开发使用 `make web-dev`，Vite 默认 5173、代理后端 10000，可通过 `VITE_MOJI_API_TARGET` 改代理。后端启动参数、示例配置和完整部署步骤见 [README](../../README.md)。

此工作区可能已有真实实例和本地数据；检查代码不需要启动第二个实例。集成演练用单独配置、端口、临时 data root 和假服务，不能只换数据库目录却仍连真实 qB/Stash 执行操作。

## 按范围选择检查

| 变更 | 必要检查 |
| --- | --- |
| 指引、README、docs、Web help | `python3 .agents/scripts/check_docs.py`、`git diff --check`、人工语义核对；检查器变更另跑 `python3 .agents/scripts/check_docs_test.py` |
| Go 业务局部 | `GOCACHE=/tmp/moji-go-cache go test ./internal/<package>`；有跨模块影响再全量 |
| 后端公共契约、持久化或生命周期 | `GOCACHE=/tmp/moji-go-cache go test ./...`；并发风险加受影响包 `-race` |
| React 数据或交互 | `npm --prefix web test -- <相关文件>`、`npm --prefix web run build` |
| 文案、错误映射、locale | `npm --prefix web run i18n:export`（资源改动时），再 `npm --prefix web run i18n:check` |
| 可见布局、焦点或移动交互 | 相关 Playwright spec；固定环境检查实际截图及浏览器错误 |
| 媒体合并、字幕、FFmpeg 调用 | `make test-media`，确认工具集成没有跳过 |
| 版本/发布脚本 | `python3 scripts/version_test.py`、`python3 scripts/docker_publish_test.py` |
| Docker/路径挂载/镜像运行 | `make docker-build`、`make docker-test`，按平台分别记录 |

测试应证明行为或关键不变量；不为文档或低影响格式调整补镜像实现的测试。新增与重构测试禁用 Mock，统一采用集成测试模式（允许启动隔离辅助服务，配合临时目录与独立测试数据），并对文档声明的用户主路径与边界执行完整的端到端（E2E）测试。每项检查记录通过、失败、skip 或环境受阻情况。

## 索引器真实验收（显式 opt-in）

[真实验收入口](../../cmd/moji/indexers_live_acceptance_test.go) 默认跳过。仅在已获得站点搜索和获取资源授权后设置参数；使用配置中的 Jackett 站点范围与固定 v11 归档，每站分别执行内置和 Jackett 诊断。原配置只读，所有设置与数据库写入私有临时副本，不组装下载器或创建任务。最多两站并行，沿用正式诊断三分钟总预算及配置中的请求超时，每次最多获取一个资源。

```sh
report_dir=$(mktemp -d /tmp/moji-live.XXXXXX)
MOJI_INDEXER_LIVE_CONFIG=/path/to/authorized/config.yaml \
MOJI_INDEXER_LIVE_RULES_ARCHIVE=/path/to/pinned-indexers.tar.gz \
MOJI_INDEXER_LIVE_QUERY=authorized-keywords \
MOJI_INDEXER_LIVE_REPORT="$report_dir/report.json" \
GOCACHE=/tmp/moji-go-cache go test ./cmd/moji \
  -run TestOptInLiveIndexerSearchAndFetch -count=1 -timeout=27m -v
```

归档由当前 corpus.lock.json 的摘要校验；报告必须是新文件，不能覆盖已有配置或记录。报告只包含阶段、数量、稳定错误码和 origin 是否一致，不输出凭据、Cookie 或下载定位 URL。程序 exit 0 仅表示安全完成观测，FAILED、EMPTY、NO_CANDIDATE 仍按各站实际状态解释，获取验证通过可能是 torrent 或 magnet，不等于已向下载器提交。

可用 `MOJI_INDEXER_LIVE_SITE_IDS=site-a,site-b` 限定配置范围内的子集；`MOJI_INDEXER_LIVE_KIND=BUILTIN` 或 `JACKETT` 只复测某路径，避免重复消耗。`MOJI_INDEXER_LIVE_SOLVER=http://127.0.0.1:8191` 及可选 `MOJI_INDEXER_LIVE_PROXY` 仅在临时网络配置中为内置实例启用已授权使用的 solver/代理；不会改变外部 Jackett 的网络设置。需要代理认证时将凭据保留在受保护的本地环境注入中，报告仅记录是否配置，不输出 URL。原配置和外部服务设置均不改写。实际 Jackett 站点定义、Cookie、网络与结果时刻未被冻结，实时结果不能替代脚本响应一致的解释器差分。

独立验证官方规则更新时，额外设置 `MOJI_INDEXER_LIVE_RULE_UPDATES=1`，使用新的私有报告路径，运行 `-run TestOptInLiveOfficialRuleUpdate -count=1 -timeout=13m -v`。该入口先以固定归档引导，再切换实际官方客户端，验证只检查不激活、全库下载/校验/激活和本地回滚；不更换程序。仅提供查询词且原配置包含 52bt 时才检查更新后的该站，solver 参数仍只作用于隔离配置。规则生命周期通过不代表站点搜索/获取通过，分别阅读报告。

## GraphQL 与生成文件

Moji schema 源在 `graphql/moji/schema.graphql` 和 `graphql/moji/types/`，gqlgen 配置在 [gqlgen.yml](../../graphql/moji/gqlgen.yml)。Web 操作源在 `web/src/**/*.graphql`。

```sh
make generate-moji-graphql
```

该 target 同时更新后端 executable/model 和 Web bindings。仅修改 Web 操作也可 `npm --prefix web run codegen`。Stash/StashBox 查询源和 schema 在各自 `graphql/` 目录，使用 `make generate-stash-client` 或 `make generate-stashbox-client`。不要为改 Moji API 无差别刷新全部外部 schema。

生成代码放在 `internal/graphqlapi/generated`、`internal/graphqlapi/model`、`pkg/*/graphql`、`web/src/graphql/generated`；修改生成源并运行工具，检查 resolver 实现是否被保留。schema 改完先生成再运行依赖生成类型的全量测试。

## 前端环境限制与视觉验证

视觉基线要求 `@playwright/test`、CI 和 wrapper 中的 `mcr.microsoft.com/playwright:v1.61.1-noble` 一致。

```sh
npm --prefix web run test:visual:docker -- task-workspace.spec.ts
# 只有确认是有意 UI 改动，才更新并逐张复核：
npm --prefix web run test:visual:docker -- --update-snapshots=all
```

本机 Vite 若报 `spawnSync sh EPERM`，先核对错误发生在 `scripts/version.sh` 调用及执行权限/沙箱，不修改业务代码掩盖环境错误。可在固定 Playwright 容器运行检查；同时核对 Node 版本，容器内置 Node 不一定等于 CI 的 setup-node 22。2026-10-27 复核中的容器实际为 Node 24.17，不能据那次成功声称当前或 Node 22 的完整 CI 复现。

若只需容器隔离检查，可复用下面的命令；它不会自动切换 Node 版本：

```sh
docker run --rm --ipc=host \
  --user "$(id -u):$(id -g)" --env HOME=/tmp --env CI=1 \
  --mount "type=bind,source=$PWD,target=/work" --workdir /work/web \
  mcr.microsoft.com/playwright:v1.61.1-noble /bin/sh -c \
  'git config --global --add safe.directory /work && node --version && npm test && npm run i18n:check && npm run build'
```

权限受限时按工具权限机制执行。`httptest` socket/IPv6 被拒绝、浏览器系统库缺失、镜像拉取 429 都要区分环境问题与产品回归；未完成的检查仍应明确记录。

## 实际 CI 范围

[ci.yml](../../.github/workflows/ci.yml) 当前配置（`push` 仅触发 `main` 分支与 `v*` 标签，`pull_request` 覆盖特性分支并通过 `concurrency` 取消同一 PR 的过期运行，顶层声明 `permissions: contents: read`）：

- Changes：调用 `scripts/ci_changes.py` 分类变更路径；`main`、`v*` 与 `workflow_dispatch` 始终执行全量门禁，PR 按变更范围跳过纯文档改动的重型任务，并仅在索引器或 CI/依赖文件变动时触发兼容差分。
- Web：固定 Playwright 容器，setup-node 22，npm ci、i18n 严格审计与导出校验、Vitest、build、Chromium 视觉（失败上传 `web/test-results/` 与 `web/playwright-report/`）。
- Web E2E：固定 Playwright 容器，同时装配 Node 22 与 Go，编译后端二进制并运行 Vite 代理认证测试（`TestDevelopmentProxyAccountAndWebSocketAuthentication`）与真实前后端 v2 端到端测试 `npm run test:e2e:v2`（失败上传诊断与 HTML 报告）。
- Go：空格/冲突标记检查（`git diff --check`）、文档结构/链接及检查器回归、版本/发布/路径分类脚本的 Python 测试；非纯文档改动时确保 `ffmpeg`/`ffprobe` 可用并执行 `go vet ./...`、`go test ./...`、`make test-media` 与核心并发包（`downloader`、`storage`、`access`、`subscription`、`stats`、`eventbus`、`torrentsearch`）的 `-race` 竞态检测。真实服务测试仍显式 opt-in。
- Docker：PR 阶段运行原生 `amd64` 构建与 smoke，`main`、`v*` 与 `workflow_dispatch` 运行原生 `amd64`/`arm64` 双架构构建与 smoke，适用事件导出已测镜像。
- Indexer compatibility：调用[兼容工作流](../../.github/workflows/indexer-compatibility.yml)（亦配置每周一定时巡检），按 `upstream.lock.json` 动态拉取 SDK 镜像、按锁文件缓存并校验 Jackett 参考构建与固定 v11 语料归档，执行合成 HTTP 场景差分、v11 语料编译与完整语料 Go 单测（`MOJI_INDEXER_CORPUS_ARCHIVE`），上传报告制品；仅开发 CI 需要 .NET。
- Publish：依赖 `web`、`web-e2e`、`go`、`docker` 与 `indexer-compatibility` 五个 jobs，通过 [发布工作流](../../.github/workflows/docker-publish.yml) 校验变量并合并已测制品发布。

全包离线 Go 测试与固定上游 Cardigann 语料/差分检查均直接在 [ci.yml](../../.github/workflows/ci.yml) 与 [indexer-compatibility.yml](../../.github/workflows/indexer-compatibility.yml) 中配置和演进；本地通过并不自动表示远端 Actions 已运行。

## 交付

检查 diff、未跟踪文件和敏感数据；在改变行为的同一变更更新对应模块。用户要求提交时再创建提交并报告 hash。阶段复核按 [复核流程](review.md) 记录证据，活动 TODO 只留未完事项。
