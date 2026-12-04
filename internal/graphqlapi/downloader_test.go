package graphqlapi

import (
	"context"
	"github.com/leothevan2444/moji/internal/config"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/leothevan2444/moji/internal/downloader"
	"github.com/leothevan2444/moji/internal/graphqlapi/generated"
	"github.com/leothevan2444/moji/internal/graphqlapi/model"
	"github.com/leothevan2444/moji/internal/taskruntime"
	"github.com/leothevan2444/moji/pkg/qbittorrent"
)

type apiDownloadClient struct {
	*qbittorrent.Client
	torrents []qbittorrent.Torrent
	paused   string
}

func (c *apiDownloadClient) GetTorrentList(context.Context, *qbittorrent.TorrentListOptions) ([]qbittorrent.Torrent, error) {
	return c.torrents, nil
}
func (c *apiDownloadClient) GetDownloadServerState(context.Context) (*qbittorrent.DownloadServerState, error) {
	space := int64(5000)
	return &qbittorrent.DownloadServerState{FreeSpace: &space}, nil
}
func (c *apiDownloadClient) PauseTorrents(_ context.Context, hashes []string) error {
	c.paused = hashes[0]
	return nil
}
func TestDownloaderGraphQLFilteringPolicyAndCommands(t *testing.T) {
	ctx := context.Background()
	hash := strings.Repeat("a", 40)
	q := &apiDownloadClient{torrents: []qbittorrent.Torrent{{Tags: "moji", Hash: hash, Name: "ABCD-123", Progress: 1, State: qbittorrent.TorrentStateUploading, Ratio: 2.5, SeedingTime: 7200}}}
	tasks := &fakeTaskRuntime{listTasks: []*taskruntime.Task{{ID: "linked", Code: "ABCD-123", TorrentHash: hash, Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone}, {ID: "missing", Code: "EFGH-456", TorrentHash: strings.Repeat("b", 40), Stage: taskruntime.TaskStageDownloading}}}
	service, err := downloader.New(q, tasks, filepath.Join(t.TempDir(), "test.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, tasks, nil, "test")
	resolver.Downloader = service
	var response struct {
		Data struct {
			Downloader             model.DownloaderOverview
			ControlTorrent         bool
			UpdateDownloaderPolicy model.DownloaderPolicy
		}
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, resolver, `query {downloader(taskId:"linked") {total attentionCount stale freeSpace torrents {hash taskId ratio seedingSeconds present} policy {enabled}}}`, &response)
	v := response.Data.Downloader
	if len(response.Errors) > 0 || v.Total != 1 || v.AttentionCount != 0 || v.Stale || v.FreeSpace == nil || len(v.Torrents) != 1 || v.Torrents[0].Ratio != 2.5 || v.Torrents[0].SeedingSeconds != 7200 {
		t.Fatalf("wrong contract: %+v", response)
	}
	executeGraphQLInto(t, resolver, `query {downloader(attentionOnly:true) {total torrents {state taskId}}}`, &response)
	if response.Data.Downloader.Total != 0 || response.Data.Downloader.AttentionCount != 0 {
		t.Fatalf("wrong issue filtering: %+v", response)
	}
	executeGraphQLInto(t, resolver, `mutation {updateDownloaderPolicy(input:{enabled:true,afterIngest:true,deleteFiles:false}) {enabled afterIngest deleteFiles minFreeGb capacityOrder}}`, &response)
	if len(response.Errors) > 0 || !response.Data.UpdateDownloaderPolicy.AfterIngest || response.Data.UpdateDownloaderPolicy.MinFreeGb != 50 {
		t.Fatalf("policy failed: %+v", response)
	}
	executeGraphQLInto(t, resolver, `mutation {controlTorrent(hash:"`+hash+`",action:PAUSE)}`, &response)
	if len(response.Errors) > 0 || !response.Data.ControlTorrent || q.paused != hash {
		t.Fatalf("command failed: %+v", response)
	}
	if classifyError(downloader.ErrUnsafeFiles) != "TORRENT_FILES_PROTECTED" {
		t.Fatal("unsafe removal should be actionable")
	}
}

func TestDownloaderCompletedMissingSourcesAreExcludedFromAttention(t *testing.T) {
	ctx := context.Background()
	done, active := strings.Repeat("c", 40), strings.Repeat("d", 40)
	q := &apiDownloadClient{torrents: []qbittorrent.Torrent{{Tags: "moji", Hash: done, Name: "ABCD-123", State: qbittorrent.TorrentStateMissingFiles}}}
	tasks := &fakeTaskRuntime{listTasks: []*taskruntime.Task{{ID: "done", TorrentHash: done, Stage: taskruntime.TaskStageCompleted, StageStatus: taskruntime.TaskStageStatusDone}, {ID: "active", TorrentHash: active, Stage: taskruntime.TaskStageDownloading}}}
	service, err := downloader.New(q, tasks, filepath.Join(t.TempDir(), "test.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	r := NewResolver(nil, tasks, nil, "test")
	r.Downloader = service
	var result struct {
		Data   struct{ Downloader model.DownloaderOverview }
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, r, `{downloader(taskId:"done"){attentionCount total torrents {state needsAttention taskCompleted} policy {deleteFiles}}}`, &result)
	v := result.Data.Downloader
	if len(result.Errors) > 0 || v.AttentionCount != 0 || v.Total != 1 || v.Torrents[0].NeedsAttention || !v.Policy.DeleteFiles {
		t.Fatalf("completed source classified incorrectly: %+v", result)
	}
	q.torrents = nil
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	executeGraphQLInto(t, r, `{downloader(attentionOnly:true){attentionCount total torrents {taskId state needsAttention}}}`, &result)
	v = result.Data.Downloader
	if v.AttentionCount != 0 || v.Total != 0 {
		t.Fatalf("missing task observations leaked into torrent list: %+v", result)
	}
	executeGraphQLInto(t, r, `{downloader(taskId:"active"){attentionCount total torrents {taskId state needsAttention}}}`, &result)
	v = result.Data.Downloader
	if v.AttentionCount != 1 || v.Total != 1 || v.Torrents[0].State != "missing" {
		t.Fatalf("task detail lost its missing source: %+v", result)
	}
}

func TestDownloaderListUsesCurrentQBTorrentsBeforeFilteringAndPagination(t *testing.T) {
	ctx := context.Background()
	matched, orphan, unlinked := strings.Repeat("a", 40), strings.Repeat("b", 40), strings.Repeat("c", 40)
	q := &apiDownloadClient{torrents: []qbittorrent.Torrent{{Tags: "moji", Hash: matched, Name: "Matched seed", State: qbittorrent.TorrentStateDownloading}, {Tags: "moji", Hash: unlinked, Name: "Independent seed", State: qbittorrent.TorrentStateError}}}
	tasks := &fakeTaskRuntime{listTasks: []*taskruntime.Task{{ID: "match", Code: "ABCD-123", TorrentHash: matched, Stage: taskruntime.TaskStageDownloading}, {ID: "orphan", Code: "EFGH-456", TorrentHash: orphan, Stage: taskruntime.TaskStageDownloading}}}
	service, err := downloader.New(q, tasks, filepath.Join(t.TempDir(), "test.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, tasks, nil, "test")
	resolver.Downloader = service
	var result struct {
		Data   struct{ Downloader model.DownloaderOverview }
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, resolver, `{downloader {total attentionCount torrents {hash taskId taskCode present}}}`, &result)
	v := result.Data.Downloader
	if len(result.Errors) > 0 || v.Total != 2 || v.AttentionCount != 1 || len(v.Torrents) != 2 || v.Torrents[0].TaskID != "match" || v.Torrents[1].TaskID != "" {
		t.Fatalf("qB list and task association diverged: %+v", result)
	}
	executeGraphQLInto(t, resolver, `{downloader(offset:1,limit:1){total torrents {hash taskId}}}`, &result)
	if result.Data.Downloader.Total != 2 || result.Data.Downloader.Torrents[0].Hash != unlinked {
		t.Fatalf("pagination included missing task: %+v", result)
	}
	executeGraphQLInto(t, resolver, `{downloader(search:"EFGH-456"){total torrents {hash}}}`, &result)
	if result.Data.Downloader.Total != 0 {
		t.Fatal("orphan task was searchable in qB list")
	}
	q.torrents = q.torrents[1:]
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	executeGraphQLInto(t, resolver, `{downloader{total torrents{hash}}}`, &result)
	if result.Data.Downloader.Total != 1 || result.Data.Downloader.Torrents[0].Hash != unlinked {
		t.Fatal("removed seed remained in the list")
	}
	executeGraphQLInto(t, resolver, `{downloader(taskId:"match"){total torrents{state present}}}`, &result)
	if result.Data.Downloader.Total != 1 || result.Data.Downloader.Torrents[0].Present {
		t.Fatal("task monitoring stopped after qB removal")
	}
}

type preferencesAPIClient struct {
	*apiDownloadClient
	preferences qbittorrent.TorrentPreferences
	patch       qbittorrent.TransferPreferences
}

func (c *preferencesAPIClient) GetTorrentPreferences(context.Context) (*qbittorrent.TorrentPreferences, error) {
	return &c.preferences, nil
}
func (c *preferencesAPIClient) PatchTransferPreferences(_ context.Context, p qbittorrent.TransferPreferences) error {
	c.patch = p
	if p.MaxRatio != nil {
		c.preferences.MaxRatio = p.MaxRatio
	}
	return nil
}
func TestQBTorrentPreferencesGraphQLUsesSparseRemotePatch(t *testing.T) {
	ratio := 1.0
	enabled := false
	action := 0
	queue := true
	q := &preferencesAPIClient{apiDownloadClient: &apiDownloadClient{}, preferences: qbittorrent.TorrentPreferences{TransferPreferences: qbittorrent.TransferPreferences{MaxRatio: &ratio, MaxRatioEnabled: &enabled, MaxRatioAction: &action, QueueingEnabled: &queue}}}
	service, err := downloader.New(q, &fakeTaskRuntime{}, filepath.Join(t.TempDir(), "test.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	resolver := NewResolver(nil, nil, nil, "test")
	resolver.Downloader = service
	var response struct {
		Data struct {
			UpdateDownloaderTransferPreferences model.DownloaderTransferPreferences
			DownloaderTransferPreferences       model.DownloaderTransferPreferences
		}
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, resolver, `{downloaderTransferPreferences{maxRatio queueingEnabled shareLimitMode}}`, &response)
	if len(response.Errors) != 0 || response.Data.DownloaderTransferPreferences.MaxRatio == nil || response.Data.DownloaderTransferPreferences.ShareLimitMode != nil {
		t.Fatal(response)
	}
	executeGraphQLInto(t, resolver, `mutation{updateDownloaderTransferPreferences(input:{maxRatio:2.5}){maxRatio queueingEnabled}}`, &response)
	if len(response.Errors) != 0 || *response.Data.UpdateDownloaderTransferPreferences.MaxRatio != 2.5 || q.patch.QueueingEnabled != nil {
		t.Fatal(response)
	}
	schema := generated.NewExecutableSchema(generated.Config{Resolvers: resolver}).Schema()
	if schema.Types["DownloaderPolicyInput"].Fields.ForName("ratio") != nil {
		t.Fatal("removed Moji ratio accepted")
	}
}

func newDownloaderSettings(t *testing.T) *config.Store {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(path, []byte("config_version: 4\n"), 0600); err != nil {
		t.Fatal(err)
	}
	store, err := config.OpenStore(path)
	if err != nil {
		t.Fatal(err)
	}
	return store
}

func (c *apiDownloadClient) GetTorrentPiecesStates(context.Context, string) ([]int, error) {
	return []int{0, 1, 2, 2}, nil
}
func TestTorrentPiecesGraphQLUsesRealStatesAndFreshPresence(t *testing.T) {
	ctx := context.Background()
	hash := strings.Repeat("a", 40)
	client := &apiDownloadClient{torrents: []qbittorrent.Torrent{{Tags: "moji", Hash: hash, NumComplete: 17, NumIncomplete: -1, TimeActive: 3600, SeenComplete: 1700000000}}}
	tasks := &fakeTaskRuntime{listTasks: []*taskruntime.Task{{ID: "pieces-task", TorrentHash: hash}}}
	service, err := downloader.New(client, tasks, filepath.Join(t.TempDir(), "test.db"), newDownloaderSettings(t))
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	if err := service.Refresh(ctx); err != nil {
		t.Fatal(err)
	}
	resolver := NewResolver(nil, tasks, nil, "test")
	resolver.Downloader = service
	var response struct {
		Data struct {
			TorrentPieces model.TorrentPieceMap
			Downloader    model.DownloaderOverview
		}
		Errors []struct{ Message string }
	}
	executeGraphQLInto(t, resolver, `{torrentPieces(hash:"`+hash+`"){hash total observedAt buckets{start count missing downloading downloaded}} downloader{torrents{seedsTotal peersTotal activeSeconds lastSeenCompleteAt}}}`, &response)
	if len(response.Errors) > 0 || response.Data.TorrentPieces.Total != 4 || len(response.Data.TorrentPieces.Buckets) != 4 {
		t.Fatalf("piece query failed: %+v", response)
	}
	tor := response.Data.Downloader.Torrents[0]
	if tor.SeedsTotal == nil || *tor.SeedsTotal != 17 || tor.PeersTotal != nil || tor.ActiveSeconds == nil || *tor.ActiveSeconds != 3600 || tor.LastSeenCompleteAt == nil {
		t.Fatalf("upstream fields lost: %+v", tor)
	}
	executeGraphQLInto(t, resolver, `{torrentPieces(hash:"`+strings.Repeat("b", 40)+`"){total}}`, &response)
	if len(response.Errors) == 0 {
		t.Fatal("unobserved hash accepted")
	}
	if classifyError(downloader.ErrPiecesUnavailable) != "TORRENT_PIECES_UNAVAILABLE" {
		t.Fatal("unstable public error")
	}
}

func (c *apiDownloadClient) AddTorrentTags(context.Context, []string, []string) error { return nil }
