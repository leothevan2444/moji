package taskruntime

import (
	"context"
	"errors"
	"strings"
	"testing"
)

type testCovers struct{ saved, preview, removed string }

func (c *testCovers) Save(_ context.Context, id, preview string) error {
	c.saved, c.preview = id, preview
	return errors.New("offline")
}
func (c *testCovers) Remove(id string) error {
	c.removed = id
	return nil
}

func TestTaskCoverFailureDoesNotBlockAdmission(t *testing.T) {
	store, m := relationalStore(t)
	service, err := NewService(fakeTracker{}, &fakeTorrentAdder{}, store)
	if err != nil {
		t.Fatal(err)
	}
	covers := &testCovers{}
	service.SetTaskCovers(covers)
	ctx := context.Background()
	target := testFilm("ABCD-123")
	target.ImageURL = "/api/images/preview"
	task, err := service.QueueDownloadContext(ctx, DownloadRequest{Film: target})
	if err != nil || covers.saved != task.ID || covers.preview != target.ImageURL {
		t.Fatalf("admission or cover missing: %v %+v", err, covers)
	}
	var raw string
	if err := m.Core.Reader.GetContext(ctx, &raw, "SELECT film_json FROM tasks WHERE id=?", task.ID); err != nil || strings.Contains(raw, "ImageURL") || strings.Contains(raw, target.ImageURL) {
		t.Fatalf("film snapshot: %s %v", raw, err)
	}
	if _, err := service.DeleteTask(ctx, task.ID); err != nil || covers.removed != task.ID {
		t.Fatalf("delete: %v %+v", err, covers)
	}
}
