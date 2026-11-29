# 演员、发现与元数据目录

核对日期：2026-11-19；代码基线：`ec7b093`；状态：当前源码契约，不表示运行实例状态。

主要源码：[performer](../../internal/performer/service.go)、[演员详情](../../internal/performer/performer_detail.go)、[所选场景解析](../../internal/performer/performer_batch_queue.go)、[discovery](../../internal/discovery/service.go)、[metadata](../../internal/metadata/service.go)、[registry](../../internal/metadata/stashbox_registry.go)。

## 所有权与读取

演员身份来自 Stash。metadata 从 Stash 已配置的 StashBox endpoint 构建 registry，并依据演员 stash IDs 解析远程演员；不能相信浏览器传来的任意 endpoint、演员名或场景元数据。

演员 profile 与场景列表独立读取，打开 profile 不应先加载远程目录。场景视图合并本地 Stash 和 StashBox，暴露 `loaded/remote count`、`complete/stale` 等状态。StashBox 按需增量加载；本地演员场景目前仍用 `per_page=-1` 读取，再合并筛选。

演员列表使用精简的 Stash `allPerformers` 查询，只读取姓名、别名、收藏、头像、作品数、创建时间及订阅标记；演员详细资料仍单独读取。列表在服务/GraphQL 侧过滤排序分页，因此“页面分页”不等于上游读取已经有界。这是当前 TODO 中的规模问题，不要重新把已修复的批量选片当作同一个问题。

`performerWorkspace.filterCounts` 与列表复用一次演员/订阅快照及一次发行复核摘要，在姓名或别名搜索范围内、分类筛选和分页之前统计演员数。已订阅、Stash 收藏、待复核、检查失败允许重叠；检查失败只包含当前已订阅且保留最近检查错误的演员。复核摘要读取失败时，其他分类仍返回列表，review 数量为 null；选择待复核时保留原查询错误，不伪造空列表。

演员工作台按一次 SQL 分组查询汇总各演员的待复核数，检查状态使用批量读取；不能在演员循环中读取整张复核表或逐个加载发行快照。摘要数量从本轮查询结果取得，不增加浏览器或服务端计数缓存。复核状态核对先合并影片身份查询，底层以最多 1024 个身份的 JSON 批次匹配任务，再按原批次保存改变的复核，避免反复扫描任务表。

演员排序支持 NAME/CREATED/SCENE_COUNT/LAST_CHECKED 与独立 ASC/DESC，默认 NAME/ASC。创建时间来自 Stash Performer.created_at，作品数为 Stash scene_count；最近检查时间使用本地批量状态及最近终态检查结果，取消订阅后仍可排序。缺失创建/检查时间在两个方向下都后置，按完整匹配集合排序后分页；默认排序不再隐含订阅优先。

发现页通过 registry 查询 StashBox 目录，并提供统一内置/Jackett 资源搜索；服务器保存 run 及候选身份，选中的远程引用在服务端解析后进入 taskflow。发现服务不负责实现第二套下载逻辑。

演员详情提供出演类型筛选“全部／单人作品／多人作品”，按合并后作品的有效演员人数判断，1 人为单人、2 人及以上为多人，未知人数只出现在全部；不区分共演与总集。API 的 ALL/SOLO/GROUP 和 URL 的 cast=solo/group 仅表达此人数筛选。后端分页和按需加载共用筛选谓词；筛选后的不完整目录不使用未筛选的远端总数冒充精确计数。切换回第一页且不清除跨页选片，缓存刷新沿用同一筛选。

## 演员所选场景下载

输入仅含 performer ID 和稳定 scene keys，最多 100 项，空/重复/超限先拒绝。客户端不提交 `code/inLibrary/title` 作为业务依据。

服务只解析选中的 key，验证 endpoint 属于当前映射、场景确实属于目标演员；不枚举整个演员目录，不生成图片，不为了创建任务再二次拉同一个场景。Stash 本地选择作为已入库跳过；远程影片快照经 `QueueResolvedScene` 再确认来源、影片 ID 和完整番号后进入 taskflow。

每个输入按原顺序返回 `QUEUED/SKIPPED/FAILED` 及稳定 reason code。未知、陈旧或伪造 key 必须产生可解释结果，不能因为 UI 曾经展示过就信任它。

Web 跨页保存稳定 key 的集合，变更演员时清空；提交全部选中 key，不能只提交当前页。仅 `QUEUED` 成功项从选择中移除，失败、跳过及缺失响应项保留供查看或重试。

相关回归：[选中项定向查询](../../internal/performer/performer_batch_queue_test.go)、[跨页选择](../../web/src/app/routes/performerSceneSelection.ts)、[路由测试](../../web/src/app/routes/PerformersRoute.test.tsx)。

## StashBox 可重建缓存

[stashboxcache](../../internal/stashboxcache/service.go) 保存演员实体与分页场景快照。缓存有 generation、完整性和新鲜度含义，旧的完整 generation 可以为刷新失败提供回退，但不完整集合不能冒充完整历史。

生产使用 storage Manager 的 cache owner。默认 TTL 24 小时、stale window 30 天、容量预算 512 MiB；保留 active 与最近 inactive generation，清理有界且包含索引/关联页。容量是 live-page 预算，删记录后文件长度不必马上缩小。

读取 generation 和关联数据要在同一 SQLite 快照完成，避免刷新/淘汰时拼接出不存在的组合；保存采用差量写而非整库刷新。使用现有 freshness policy，不为绕过上游压力另建缓存。

## 图片代理与头像

[imagecache](../../internal/imagecache/service.go) 管理带鉴权的服务端图片代理和文件缓存，真实凭据不暴露给浏览器。图片缓存不是 SQL 业务状态，不受 core 恢复覆盖。

演员列表使用 `/api/images/{key}?variant=avatar`；详情仍用原图。头像限于 192×320、不放大小图；透明 PNG，其余通常 JPEG；AVIF 保持原图回退。派生版本共享缓存预算、清理和原图获取，同一派生请求合并，最多两个源图同时解码，过大像素图在解码前拒绝。

具体格式及回归见 [头像说明](../../docs/performer-thumbnails.md)。不要通过把列表换回原图来回避派生失败，也不要改变所有图片消费者的默认 URL。

## 待发行展示

发现页提供与搜索、推荐平级的待发行区块，默认最近 8 条，/discover?section=upcoming 展开服务端分页。数据归订阅领域核心库，只展示仍有关联订阅演员的记录。演员所选场景与发现页远程场景创建均校验未来日期，返回 RELEASE_NOT_AVAILABLE；指定资源也必须先确认 StashBox 影片，并校验其发行日期。见[待发行复核](../reviews/2026-10-31-upcoming.md)。

演员影片待发行状态：演员列表分页在任务关联前，通过注入的 UpcomingStateReader 按当前可见 StashBox 场景 key 批量读取持久状态（至多本页 100 项），不遍历待发行列表或额外请求上游。仅非 HANDED_OFF 记录投影为 upcomingState；已入库与已有任务优先显示。WAITING/UNCONFIRMED/HANDOFF_PENDING 分别显示待发行/待确认/发行处理中，不提供创建和选择；订阅事件合并后刷新当前分页，重连校准。

## 修改时验证

- 目录与创建分别测：局部 profile 不应触发场景枚举，选 N 项只允许与 N 成比例的解析。
- 场景归属、endpoint 碰撞、陈旧 key、请求顺序与部分成功。
- 缓存新旧 generation、stale 回退、清理并发与完整性，变更持久化时测 managed 路径。
- 头像的透明度、并发与超大图拒绝；浏览器测试验证列表/详情的不同请求。
