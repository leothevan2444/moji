package taskruntime

import (
	"bytes"
	"context"
	"errors"
	"testing"
	"time"

	"github.com/leothevan2444/moji/internal/stashsync"
)

func createWaitingTask(t *testing.T, store TaskStore) *Task {
	t.Helper()
	now := time.Now().UTC()
	next := now.Add(6 * time.Hour)
	task := &Task{ID: "waiting", Source: TaskSourceSearch, Code: "OFJE-657", Stage: TaskStageSourcing, StageStatus: TaskStageStatusPending,
		SourcingLastCheckedAt: &now, SourcingNextCheckAt: &next, CreatedAt: now, UpdatedAt: now, SavePath: "/downloads", Category: "moji", Tags: "tracked"}
	if err := ensureSourcingRequest(task); err != nil {
		t.Fatal(err)
	}
	if err := store.Create(context.Background(), task); err != nil {
		t.Fatal(err)
	}
	return task
}

func TestWaitingTaskAcceptsManualMagnetOrUploadedTorrent(t *testing.T) {
	for _, mode := range []string{"magnet", "file"} {
		t.Run(mode, func(t *testing.T) {
			ctx := context.Background()
			store := NewMemoryTaskStore()
			task := createWaitingTask(t, store)
			qbt := &fakeTorrentAdder{}
			s, _ := NewService(fakeTracker{}, qbt, store, WithMediaPreparation(func() stashsync.IntegrationConfig { return stashsync.IntegrationConfig{} }, nil))
			body := []byte(testTorrentFile("ofje00657", []string{"OFJE-657.mp4"}))
			req := ResolveBlockedSourcingRequest{TorrentData: body}
			if mode == "magnet" {
				req = ResolveBlockedSourcingRequest{URL: "magnet:?xt=urn:btih:80CBB922CB7388C43B4C65C107D9BCE176D31988&dn=OFJE-657"}
			}
			resolved, err := s.ResolveBlockedSourcingTask(ctx, task.ID, req)
			if err != nil {
				t.Fatal(err)
			}
			stored, _ := store.Find(ctx, task.ID)
			if resolved.ID != task.ID || stored.Stage != TaskStageDownloading || stored.StageStatus != TaskStageStatusRunning || stored.SourcingNextCheckAt != nil || stored.SourcingCompletedAt == nil {
				t.Fatalf("manual resource did not advance original task: %+v", stored)
			}
			if *qbt.options.SavePath != "/downloads" || *qbt.options.Category != "moji" || *qbt.options.Tags != "tracked,moji" {
				t.Fatal("task download defaults lost")
			}
			if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, req); !errors.Is(err, ErrDuplicateTorrentTask) {
				t.Fatalf("duplicate manual submit was not rejected: %v", err)
			}
			if mode == "file" {
				if len(qbt.options.URLs) != 0 || len(qbt.options.Torrents) != 1 || !bytes.Equal(qbt.options.Torrents[0].Data, body) || !bytes.Equal(stored.TorrentFileData, body) || qbt.options.Paused == nil || !*qbt.options.Paused {
					t.Fatal("verified file bytes were not uploaded and retained while stopped")
				}
				body[0] = 'x'
				if stored.TorrentFileData[0] != 'd' {
					t.Fatal("stored upload shares the caller's mutable buffer")
				}
			} else if len(qbt.options.URLs) != 1 {
				t.Fatal("magnet was not submitted")
			}
		})
	}
}

func TestBadManualResourcePreservesWaitingScheduleAndNeverSubmits(t *testing.T) {
	for _, req := range []ResolveBlockedSourcingRequest{
		{}, {URL: "magnet:?dn=unknown"}, {TorrentData: []byte("<html>not a torrent</html>")},
		{URL: "magnet:?xt=urn:btih:FC39B18F287D8BBFACEAE020F4A4EB32AC5C1E70&dn=OFJE-657", TorrentData: []byte("both")},
		{TorrentData: []byte{}}, {TorrentData: make([]byte, MaxTorrentBytes+1)},
	} {
		store := NewMemoryTaskStore()
		task := createWaitingTask(t, store)
		qbt := &fakeTorrentAdder{}
		s, _ := NewService(fakeTracker{}, qbt, store)
		if _, err := s.ResolveBlockedSourcingTask(context.Background(), task.ID, req); err == nil {
			t.Fatal("invalid manual resource was accepted")
		}
		stored, _ := store.Find(context.Background(), task.ID)
		if !waitingForResource(stored) || !stored.SourcingNextCheckAt.Equal(*task.SourcingNextCheckAt) || stored.StageErrorCode != "" || len(qbt.options.URLs) != 0 || len(qbt.options.Torrents) != 0 {
			t.Fatalf("invalid resource changed the tracking plan: %+v", stored)
		}
	}
}

func TestUploadedTorrentSurvivesRestartAndRetriesAsAFile(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	store, _, closeStore := openRelationalStore(t, dir)
	task := createWaitingTask(t, store)
	body := []byte(testTorrentFile("release", []string{"OFJE-657.mp4"}))
	qbt := &fakeTorrentAdder{err: errors.New("downloader unavailable")}
	s, _ := NewService(fakeTracker{}, qbt, store)
	if _, err := s.ResolveBlockedSourcingTask(ctx, task.ID, ResolveBlockedSourcingRequest{TorrentData: body}); err == nil {
		t.Fatal("downloader failure was hidden")
	}
	closeStore()
	store, _, _ = openRelationalStore(t, dir)
	qbt = &fakeTorrentAdder{}
	s, _ = NewService(fakeTracker{}, qbt, store)
	resolved, err := s.RetryTask(ctx, task.ID, nil)
	if err == nil {
		err = s.processQueuedSourcing(ctx, task.ID)
		resolved, _ = store.Find(ctx, task.ID)
	}
	if err != nil {
		t.Fatal(err)
	}
	if resolved.Stage != TaskStageDownloading || resolved.StageStatus != TaskStageStatusRunning || len(qbt.options.URLs) != 0 || len(qbt.options.Torrents) != 1 || !bytes.Equal(qbt.options.Torrents[0].Data, body) {
		t.Fatal("retry lost the uploaded torrent or downgraded it to a magnet")
	}
}
