package storage

import _ "embed"

//go:embed schema/runtime_v13.sql
var runtimeV13 string

//go:embed schema/runtime_v12.sql
var runtimeV12 string

//go:embed schema/runtime_v11.sql
var runtimeV11 string

//go:embed schema/runtime_v10.sql
var runtimeV10 string

//go:embed schema/core.sql
var coreSchema string

//go:embed schema/core_v2.sql
var coreV2 string

//go:embed schema/core_v3.sql
var coreV3 string

//go:embed schema/core_v4.sql
var coreV4 string

//go:embed schema/core_v5.sql
var coreV5 string

//go:embed schema/core_v6.sql
var coreV6 string

//go:embed schema/core_v7.sql
var coreV7 string

//go:embed schema/core_v8.sql
var coreV8 string

//go:embed schema/core_v9.sql
var coreV9 string

//go:embed schema/core_v10.sql
var coreV10 string

//go:embed schema/core_v11.sql
var coreV11 string

//go:embed schema/runtime_v9.sql
var runtimeV9 string

//go:embed schema/runtime_v8.sql
var runtimeV8 string

//go:embed schema/runtime.sql
var runtimeSchema string

//go:embed schema/runtime_v2.sql
var runtimeV2 string

//go:embed schema/runtime_v3.sql
var runtimeV3 string

//go:embed schema/runtime_v4.sql
var runtimeV4 string

//go:embed schema/runtime_v5.sql
var runtimeV5 string

//go:embed schema/runtime_v6.sql
var runtimeV6 string

//go:embed schema/runtime_v7.sql
var runtimeV7 string

//go:embed schema/cache.sql
var cacheSchema string

func CoreMigrations() []Migration {
	return []Migration{{1, "normalized durable workflow", coreSchema}, {2, "durable resolved download location", coreV2}, {3, "upcoming subscription releases", coreV3}, {4, "runtime indexer definition bundles", coreV4}, {5, "durable selected indexer provenance", coreV5}, {6, "accepted indexer resource snapshots", coreV6}, {7, "download capacity cleanup policy", coreV7}, {8, "durable cleanup execution state", coreV8}, {9, "cleanup policy belongs to configuration", coreV9}, {10, "resource selection decisions", coreV10}, {11, "stash library growth samples", coreV11}}
}
func RuntimeMigrations() []Migration {
	return []Migration{{1, "replaceable observations", runtimeSchema}, {2, "isolated indexer sessions", runtimeV2}, {3, "server-owned indexer resources", runtimeV3}, {4, "scoped indexer observations", runtimeV4}, {5, "persistent interactive torrent searches", runtimeV5}, {6, "persistent origin egress cooldowns", runtimeV6}, {7, "unified indexer executions", runtimeV7}, {8, "resource selection previews", runtimeV8}, {9, "remove resource metadata preview jobs", runtimeV9}, {10, "API key usage observations", runtimeV10}, {11, "selection report candidates", runtimeV11}, {12, "torrent stall duration observations", runtimeV12}, {13, "torrent dead score observations", runtimeV13}}
}
func CacheMigrations() []Migration { return []Migration{{1, "external catalog cache", cacheSchema}} }
func DefaultManagerOptions(directory string) ManagerOptions {
	return ManagerOptions{Directory: directory, CoreMigrations: CoreMigrations(), RuntimeMigrations: RuntimeMigrations(), CacheMigrations: CacheMigrations()}
}
