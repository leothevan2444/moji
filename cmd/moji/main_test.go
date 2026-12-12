package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/config"
	"github.com/leothevan2444/moji/internal/graphqlapi"
	"github.com/leothevan2444/moji/internal/stashsync"
	"github.com/leothevan2444/moji/internal/storage"
	"github.com/leothevan2444/moji/internal/taskruntime"
)

func TestHTTPHandlerServesConfiguredWebDist(t *testing.T) {
	dir := t.TempDir()
	const page = "<!doctype html><html>container web assets</html>"
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte(page), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("MOJI_WEB_DIST", dir)
	handler := newHTTPHandler(testConfig(), "test-version")
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusOK || rec.Body.String() != page {
		t.Fatalf("configured web assets not served: status=%d body=%q", rec.Code, rec.Body.String())
	}
}

func TestDockerExampleConfig(t *testing.T) {
	data, err := os.ReadFile("../../docker/config.example.yaml")
	if err != nil {
		t.Fatal(err)
	}
	dataRoot := t.TempDir()
	configPath := filepath.Join(dataRoot, "config.yaml")
	if err := os.WriteFile(configPath, data, 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := config.LoadFromPath(configPath)
	if err != nil {
		t.Fatal(err)
	}
	if cfg.Ingest.Downloads.MojiRoot != "/downloads" || cfg.Ingest.Library.MojiRoot != "/library" || cfg.Ingest.Transfer.Action != "COPY" {
		t.Fatalf("unexpected container ingest paths: %+v", cfg.Ingest)
	}
	if cfg.EffectiveLogFilePath() != filepath.Join(dataRoot, "logs", "moji.log") {
		t.Fatalf("logs must stay in the persistent data mount: %q", cfg.EffectiveLogFilePath())
	}
}

func TestHTTPHandlerServesRootAndGraphQLPlayground(t *testing.T) {
	handler := newHTTPHandler(testConfig(), "test-version")

	rootReq := httptest.NewRequest(http.MethodGet, "/", nil)
	rootRec := httptest.NewRecorder()
	handler.ServeHTTP(rootRec, rootReq)
	if rootRec.Code != http.StatusOK {
		t.Fatalf("expected root status %d, got %d", http.StatusOK, rootRec.Code)
	}
	if body := rootRec.Body.String(); body != "moji web ui is not built; run `make web-build` or `make web-dev`\n" && !strings.Contains(body, "<!doctype html>") && !strings.Contains(strings.ToLower(body), "<html") {
		t.Fatalf("unexpected root body: %q", body)
	}

	playgroundReq := httptest.NewRequest(http.MethodGet, "/playground", nil)
	playgroundRec := httptest.NewRecorder()
	handler.ServeHTTP(playgroundRec, playgroundReq)
	if playgroundRec.Code != http.StatusOK {
		t.Fatalf("expected playground status %d, got %d", http.StatusOK, playgroundRec.Code)
	}
	if body := playgroundRec.Body.String(); !strings.Contains(body, "Moji GraphQL Playground") {
		t.Fatalf("expected playground body to include title, got %q", body)
	}

	graphqlGetReq := httptest.NewRequest(http.MethodGet, "/graphql", nil)
	graphqlGetRec := httptest.NewRecorder()
	handler.ServeHTTP(graphqlGetRec, graphqlGetReq)
	if graphqlGetRec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected graphql GET status %d, got %d", http.StatusMethodNotAllowed, graphqlGetRec.Code)
	}
}

func TestHTTPHandlerServesGraphQLHealth(t *testing.T) {
	handler := newHTTPHandler(testConfig(), "test-version")

	resp := postGraphQL(t, handler, `{ health { ok message } version }`)
	if len(resp.Errors) > 0 {
		t.Fatalf("expected no GraphQL errors, got %+v", resp.Errors)
	}
	if !resp.Data.Health.OK || resp.Data.Health.Message != "ok" {
		t.Fatalf("unexpected health response: %+v", resp.Data.Health)
	}
	if resp.Data.Version != "test-version" {
		t.Fatalf("expected version %q, got %q", "test-version", resp.Data.Version)
	}
}

func TestHTTPHandlerServesCurrentLogFile(t *testing.T) {
	configPath := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(configPath, []byte("{}\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := config.LoadFromPath(configPath)
	if err != nil {
		t.Fatal(err)
	}
	path := cfg.EffectiveLogFilePath()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("test log\n"), 0o644); err != nil {
		t.Fatalf("write log file: %v", err)
	}
	t.Cleanup(func() { _ = os.Remove(path) })

	handler := newHTTPHandler(cfg, "test-version")

	req := httptest.NewRequest(http.MethodGet, "/api/logs/current", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, rec.Code, rec.Body.String())
	}
	if body := rec.Body.String(); body != "test log\n" {
		t.Fatalf("unexpected log body: %q", body)
	}
}

func TestHTTPHandlerServesSettingsSnapshot(t *testing.T) {
	handler := newHTTPHandler(testConfig(), "test-version")

	resp := postGraphQL(t, handler, `{
		version
		settings {
			jackett { configured url apiKeyConfigured }
			qbittorrent { configured url usernameConfigured passwordConfigured defaultSavePath }
			stash { configured url apiKeyConfigured }
			ingest { downloads { qbRoot mojiRoot } library { mojiRoot stashRoot } transfer { action } }
			automation { taskProcessingFrequency stashBoxEndpoints }
			system { taskDeletePolicy }
		}
		settingsStatus {
			stash { configured ready }
			jackett { configured ready }
			qbittorrent { configured ready }
			automation { subscriptionPollEnabled }
				stashBox { stashBoxes { name endpoint apiKeyConfigured } stashBoxesLoaded }
		}
	}`)
	if len(resp.Errors) > 0 {
		t.Fatalf("expected no GraphQL errors, got %+v", resp.Errors)
	}
	if !resp.Data.Settings.Jackett.Configured {
		t.Fatalf("expected jackett settings to be configured, got %+v", resp.Data.Settings.Jackett)
	}
	if resp.Data.SettingsStatus.Stash.Configured || resp.Data.SettingsStatus.Stash.Ready {
		t.Fatalf("expected stash status to be disabled in handler test config, got %+v", resp.Data.SettingsStatus.Stash)
	}
	if resp.Data.Settings.Automation.TaskProcessingFrequency != "MEDIUM" {
		t.Fatalf("unexpected automation settings: %+v", resp.Data.Settings.Automation)
	}
	if resp.Data.Settings.System.TaskDeletePolicy != "KEEP_ONLY" {
		t.Fatalf("unexpected system settings: %+v", resp.Data.Settings.System)
	}
	if resp.Data.SettingsStatus.Automation.SubscriptionPollEnabled {
		t.Fatalf("expected automation workers to be disabled in bare handler test config, got %+v", resp.Data.SettingsStatus.Automation)
	}
	if len(resp.Data.SettingsStatus.StashBox.StashBoxes) != 0 || len(resp.Data.Settings.Automation.StashBoxEndpoints) != 0 {
		t.Fatalf("expected empty stash box selection in snapshot, got %+v", resp.Data.Settings.Automation)
	}
	if resp.Data.Version != "test-version" {
		t.Fatalf("expected app version %q, got %q", "test-version", resp.Data.Version)
	}
}

func TestIncompleteQBittorrentConfigDisablesResolver(t *testing.T) {
	cfg := testConfig()
	cfg.Connection.QBittorrent.URL = "http://qbittorrent.invalid"

	handler := newHTTPHandler(cfg, "test-version")

	resp := postGraphQL(t, handler, `mutation { refreshDownloader }`)
	if len(resp.Errors) == 0 {
		t.Fatalf("expected GraphQL error when qBittorrent is disabled")
	}
	if got := resp.Errors[0].Extensions.Code; got != graphqlapi.ErrorDownloaderDisabled {
		t.Fatalf("unexpected GraphQL error code: %q", got)
	}
}

func TestMissingStashConfigDisablesStashResolvers(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	configPath := filepath.Join(t.TempDir(), "config.yaml")
	if err := os.WriteFile(configPath, []byte(`
connection:
  qbittorrent:
    url: http://qbittorrent.invalid
    username: admin
    password: secret
ingest:
  downloads:
    qb_root: /downloads
  library:
    stash_root: /library
`), 0o600); err != nil {
		t.Fatal(err)
	}
	store, err := config.OpenStore(configPath)
	if err != nil {
		t.Fatal(err)
	}
	manager, err := storage.OpenManager(ctx, storage.DefaultManagerOptions(t.TempDir()))
	if err != nil {
		t.Fatal(err)
	}
	defer manager.Close()

	runtime := newHTTPRuntimeWithContext(ctx, store.Config(), "test-version", store, manager)
	defer runtime.indexers.Close()
	defer runtime.stashBoxCacheService.Close()
	handler := runtime.handler

	scansResp := postGraphQL(t, handler, `mutation { triggerStashScans { id } }`)
	if len(scansResp.Errors) == 0 {
		t.Fatalf("expected GraphQL error when Stash is disabled")
	}
	if got := scansResp.Errors[0].Extensions.Code; got != graphqlapi.ErrorStashNotConfigured {
		t.Fatalf("unexpected triggerStashScans GraphQL error code: %q", got)
	}

	taskScanResp := postGraphQL(t, handler, `mutation { triggerTaskStashScan(id: "task-1") { id } }`)
	if len(taskScanResp.Errors) == 0 {
		t.Fatalf("expected GraphQL error when Stash is disabled")
	}
	if got := taskScanResp.Errors[0].Extensions.Code; got != graphqlapi.ErrorStashNotConfigured {
		t.Fatalf("unexpected triggerTaskStashScan GraphQL error code: %q", got)
	}
}

func TestStashConfigured(t *testing.T) {
	cases := []struct {
		name string
		url  string
		key  string
		want bool
	}{
		{"empty url", "", "key", false},
		{"empty key", "http://stash", "", true},
		{"both empty", "", "", false},
		{"both set", "http://stash", "key", true},
		{"whitespace url", "   ", "key", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cfg := testConfig()
			cfg.Connection.Stash.URL = tc.url
			cfg.Connection.Stash.APIKey = tc.key
			if got := isStashConfigured(cfg); got != tc.want {
				t.Fatalf("isStashConfigured(%q,%q) = %v, want %v", tc.url, tc.key, got, tc.want)
			}
		})
	}
}

func TestIngestConfigured(t *testing.T) {
	t.Run("nil config", func(t *testing.T) {
		if isIngestConfigured(nil) {
			t.Fatal("isIngestConfigured(nil) = true, want false")
		}
	})

	t.Run("TRANSFER mode", func(t *testing.T) {
		cases := []struct {
			name             string
			action           string
			qbRoot           string
			mojiDownloadRoot string
			mojiLibraryRoot  string
			stashRoot        string
			want             bool
		}{
			{"empty action", "", "/downloads", "/srv/downloads", "/mnt/library", "/library", false},
			{"empty qb root", "COPY", "", "/srv/downloads", "/mnt/library", "/library", false},
			{"empty moji download root", "COPY", "/downloads", "", "/mnt/library", "/library", false},
			{"empty moji library root", "COPY", "/downloads", "/srv/downloads", "", "/library", false},
			{"empty stash root", "COPY", "/downloads", "/srv/downloads", "/mnt/library", "", false},
			{"copy complete", "COPY", "/downloads", "/srv/downloads", "/mnt/library", "/library", true},
			{"move complete", "MOVE", "/downloads", "/srv/downloads", "/mnt/library", "/library", true},
			{"symlink complete", "SYMLINK", "/downloads", "/srv/downloads", "/mnt/library", "/library", false},
			{"unsupported action", "GARBAGE", "/downloads", "/srv/downloads", "/mnt/library", "/library", false},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				cfg := testConfig()
				cfg.Ingest.Transfer.Action = tc.action
				cfg.Ingest.Downloads.QBRoot = tc.qbRoot
				cfg.Ingest.Downloads.MojiRoot = tc.mojiDownloadRoot
				cfg.Ingest.Library.MojiRoot = tc.mojiLibraryRoot
				cfg.Ingest.Library.StashRoot = tc.stashRoot
				if got := isIngestConfigured(cfg); got != tc.want {
					t.Fatalf("isIngestConfigured(TRANSFER) = %v, want %v", got, tc.want)
				}
			})
		}
	})

}

func TestServiceReadiness(t *testing.T) {
	now := time.Date(2026, 6, 22, 12, 0, 0, 0, time.UTC)
	within := now.Add(-30 * time.Second) // 30s before now — inside 240s window
	stale := now.Add(-5 * time.Minute)   // 5min before now — outside 240s window
	fresh := now                         // exactly now
	cases := []struct {
		name       string
		configured bool
		okAt       time.Time
		lastError  string
		now        time.Time
		want       bool
	}{
		{"unconfigured, recent probe", false, within, "", now, false},
		{"unconfigured, never probed", false, time.Time{}, "", now, false},
		{"configured, never probed", true, time.Time{}, "", now, false},
		{"configured, fresh probe, no error", true, within, "", now, true},
		{"configured, exact-now probe", true, fresh, "", now, true},
		{"configured, stale probe", true, stale, "", now, false},
		{"configured, fresh probe, last error set", true, within, "connection refused", now, false},
		{"configured, fresh probe, whitespace error", true, within, "   ", now, true},
		{"configured, zero okAt with lastError", true, time.Time{}, "boom", now, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := graphqlapi.EvaluateServiceReadiness(tc.configured, tc.okAt, tc.lastError, tc.now); got != tc.want {
				t.Fatalf("EvaluateServiceReadiness(%v, %v, %q, %v) = %v, want %v",
					tc.configured, tc.okAt, tc.lastError, tc.now, got, tc.want)
			}
		})
	}
}

func TestConfigureProgressSyncInterval(t *testing.T) {
	cfg := testConfig()
	if got := configureProgressSyncInterval(cfg); got != time.Minute {
		t.Fatalf("expected default interval %s, got %s", time.Minute, got)
	}

	cfg.Automation.TaskProcessingFrequency = "HIGH"
	if got := configureProgressSyncInterval(cfg); got != 30*time.Second {
		t.Fatalf("expected configured interval %s, got %s", 30*time.Second, got)
	}

	cfg.Automation.TaskProcessingFrequency = ""
	if got := configureProgressSyncInterval(cfg); got != time.Minute {
		t.Fatalf("expected default interval for a nonpositive value, got %s", got)
	}
}

func TestBuildSettingsSnapshotNormalizesDefaults(t *testing.T) {
	cfg := testConfig()
	snapshot := buildSettingsSnapshot(cfg, "test-version")
	if snapshot.Jackett.URL != "http://jackett.invalid" || !snapshot.Jackett.APIKeyConfigured {
		t.Fatalf("unexpected jackett snapshot: %+v", snapshot.Jackett)
	}
	if snapshot.Automation.TaskProcessingFrequency != "MEDIUM" {
		t.Fatalf("unexpected automation snapshot: %+v", snapshot.Automation)
	}
	if snapshot.System.TaskDeletePolicy != "KEEP_ONLY" {
		t.Fatalf("unexpected system snapshot: %+v", snapshot.System)
	}
	if len(snapshot.Automation.StashBoxEndpoints) != 0 {
		t.Fatalf("expected empty stash box selection in default snapshot, got %+v", snapshot.Automation)
	}
}

func TestIngestTranscodeSettingReachesSnapshotAndRuntime(t *testing.T) {
	cfg := testConfig()
	for _, enabled := range []bool{false, true, false} {
		cfg.Ingest.GenerateTranscodes = enabled
		if buildSettingsSnapshot(cfg, "test").Ingest.GenerateTranscodes != enabled || stashIntegrationConfig(cfg).GenerateTranscodes != enabled {
			t.Fatalf("transcode setting %t was lost", enabled)
		}
	}
}

func TestTaskProcessingStartsImmediatelyAndCannotBeDisabledByInterval(t *testing.T) {
	for _, value := range []time.Duration{0, -time.Second, time.Hour} {
		t.Run(value.String(), func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			service := &fakeProgressSyncService{called: make(chan struct{}, 1)}
			done := startTaskSyncWorker(ctx, service, nil, func() time.Duration { return value })
			select {
			case <-service.called:
			case <-time.After(time.Second):
				cancel()
				t.Fatal("task worker did not run on startup")
			}
			cancel()
			select {
			case <-done:
			case <-time.After(time.Second):
				t.Fatal("worker did not stop with application")
			}
		})
	}
}

func TestTaskProcessingFrequencyTiers(t *testing.T) {
	cfg := testConfig()
	for _, tc := range []struct {
		frequency string
		want      time.Duration
	}{{"", time.Minute}, {"MEDIUM", time.Minute}, {"HIGH", 30 * time.Second}, {"LOW", 5 * time.Minute}} {
		cfg.Automation.TaskProcessingFrequency = tc.frequency
		if configureProgressSyncInterval(cfg) != tc.want {
			t.Fatal("incorrect task processing frequency", tc.frequency)
		}
	}
}

func TestStartProgressSyncWorker(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	service := &fakeProgressSyncService{called: make(chan struct{}, 1)}
	startTaskSyncWorker(ctx, service, nil, func() time.Duration { return time.Millisecond })

	select {
	case <-service.called:
	case <-time.After(time.Second):
		t.Fatal("expected progress sync worker to call SyncProgress")
	}
}

func TestStartTaskSyncWorkerTriggersStashScans(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	service := &fakeProgressSyncService{
		called:      make(chan struct{}, 1),
		stashCalled: make(chan struct{}, 1),
	}
	startTaskSyncWorker(ctx, service, &fakeConfiguredStashService{}, func() time.Duration { return time.Millisecond })

	select {
	case <-service.stashCalled:
	case <-time.After(time.Second):
		t.Fatal("expected task sync worker to call TriggerStashScans")
	}
}

type graphQLResponse struct {
	Data struct {
		Health struct {
			OK      bool   `json:"ok"`
			Message string `json:"message"`
		} `json:"health"`
		Version  string `json:"version"`
		Settings struct {
			Stash struct {
				Configured       bool   `json:"configured"`
				URL              string `json:"url"`
				APIKeyConfigured bool   `json:"apiKeyConfigured"`
			} `json:"stash"`
			Ingest struct {
			} `json:"ingest"`
			Jackett struct {
				Configured       bool   `json:"configured"`
				URL              string `json:"url"`
				APIKeyConfigured bool   `json:"apiKeyConfigured"`
			} `json:"jackett"`
			Qbittorrent struct {
				Configured         bool   `json:"configured"`
				URL                string `json:"url"`
				UsernameConfigured bool   `json:"usernameConfigured"`
				PasswordConfigured bool   `json:"passwordConfigured"`
				DefaultSavePath    string `json:"defaultSavePath"`
			} `json:"qbittorrent"`
			Automation struct {
				TaskProcessingFrequency string   `json:"taskProcessingFrequency"`
				StashBoxEndpoints       []string `json:"stashBoxEndpoints"`
			} `json:"automation"`
			System struct {
				TaskDeletePolicy string `json:"taskDeletePolicy"`
			} `json:"system"`
		} `json:"settings"`
		SettingsStatus struct {
			Stash struct {
				Configured bool `json:"configured"`
				Ready      bool `json:"ready"`
			} `json:"stash"`
			Jackett struct {
				Configured bool `json:"configured"`
				Ready      bool `json:"ready"`
			} `json:"jackett"`
			Qbittorrent struct {
				Configured bool `json:"configured"`
				Ready      bool `json:"ready"`
			} `json:"qbittorrent"`
			Automation struct {
				SubscriptionPollEnabled bool `json:"subscriptionPollEnabled"`
			} `json:"automation"`
			StashBox struct {
				StashBoxes []struct {
					Name             string `json:"name"`
					Endpoint         string `json:"endpoint"`
					APIKeyConfigured bool   `json:"apiKeyConfigured"`
				} `json:"stashBoxes"`
				StashBoxesLoaded bool `json:"stashBoxesLoaded"`
			} `json:"stashBox"`
		} `json:"settingsStatus"`
	} `json:"data"`
	Errors []struct {
		Message    string `json:"message"`
		Extensions struct {
			Code          string `json:"code"`
			CorrelationID string `json:"correlationId"`
		} `json:"extensions"`
	} `json:"errors"`
}

func postGraphQL(t *testing.T, handler http.Handler, query string) graphQLResponse {
	t.Helper()

	body := bytes.NewBufferString(`{"query":` + strconvQuote(query) + `}`)
	req := httptest.NewRequest(http.MethodPost, "/graphql", body)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected GraphQL status %d, got %d: %s", http.StatusOK, rec.Code, rec.Body.String())
	}

	var resp graphQLResponse
	if err := json.NewDecoder(rec.Body).Decode(&resp); err != nil {
		t.Fatalf("decode GraphQL response: %v", err)
	}
	return resp
}

func testConfig() *config.Config {
	var cfg config.Config
	cfg.Connection.Jackett.URL = "http://jackett.invalid"
	cfg.Connection.Jackett.APIKey = "test-api-key"
	cfg.Ingest.Downloads.QBRoot = "/downloads"
	cfg.Ingest.Library.StashRoot = "/library"

	return &cfg
}

func strconvQuote(s string) string {
	b, err := json.Marshal(s)
	if err != nil {
		panic(err)
	}
	return string(b)
}

type fakeProgressSyncService struct {
	called      chan struct{}
	stashCalled chan struct{}
}

func (f *fakeProgressSyncService) AddTorrentContext(context.Context, taskruntime.AddTorrentRequest) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) QueueDownloadContext(ctx context.Context, req taskruntime.DownloadRequest) (*taskruntime.Task, error) {
	return f.DownloadMediaContext(ctx, req)
}

func (f *fakeProgressSyncService) DownloadMediaContext(context.Context, taskruntime.DownloadRequest) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) PreviewTorrentSelectionContext(context.Context, taskruntime.PreviewTorrentSelectionRequest) (*taskruntime.CandidateSelectionPreview, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) FindTask(context.Context, string) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) ListTasks(context.Context) ([]*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) DeleteTask(context.Context, string) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) RetryTask(context.Context, string, taskruntime.StashScanner) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) ResolveBlockedSourcingTask(context.Context, string, taskruntime.ResolveBlockedSourcingRequest) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) SyncProgress(context.Context) ([]*taskruntime.Task, error) {
	select {
	case f.called <- struct{}{}:
	default:
	}
	return nil, nil
}

func (f *fakeProgressSyncService) TriggerTaskStashScan(context.Context, string, taskruntime.StashScanner) (*taskruntime.Task, error) {
	return nil, nil
}

func (f *fakeProgressSyncService) TriggerStashScans(context.Context, taskruntime.StashScanner) ([]*taskruntime.Task, error) {
	select {
	case f.stashCalled <- struct{}{}:
	default:
	}
	return nil, nil
}

func (f *fakeProgressSyncService) RetryTasks(context.Context, []string, taskruntime.StashScanner) (taskruntime.TaskBatchPayload, error) {
	return taskruntime.TaskBatchPayload{}, nil
}

func (f *fakeProgressSyncService) ProcessTaskIngest(context.Context, []string, taskruntime.StashScanner) (taskruntime.TaskBatchPayload, error) {
	return taskruntime.TaskBatchPayload{}, nil
}

func (f *fakeProgressSyncService) DeleteTasks(context.Context, []string) (taskruntime.TaskBatchPayload, error) {
	return taskruntime.TaskBatchPayload{}, nil
}

type fakeConfiguredStashService struct{}

func (fakeConfiguredStashService) MetadataScan(context.Context, stashsync.ScanRequest) (string, error) {
	return "job-test", nil
}

func (fakeConfiguredStashService) FindJob(context.Context, string) (*stashsync.Job, error) {
	return nil, nil
}

func (fakeConfiguredStashService) CurrentConfig() stashsync.IntegrationConfig {
	return stashsync.IntegrationConfig{}
}
