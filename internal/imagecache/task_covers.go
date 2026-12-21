package imagecache

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/leothevan2444/moji/internal/batch"
)

// TaskCovers owns original files independently of the evictable image cache.
// resolve verifies the task and returns a registered proxy URL on a miss.
type TaskCovers struct {
	dir     string
	images  *Service
	resolve func(context.Context, string, string) (string, error)
	locks   batch.KeyedLocker
	cooling sync.Map
}

func (s *Service) TaskCovers(dir string, resolve func(context.Context, string, string) (string, error)) *TaskCovers {
	return &TaskCovers{dir: dir, images: s, resolve: resolve}
}

func validTaskID(id string) bool {
	return id != "" && len(id) <= 128 && !strings.ContainsFunc(id, func(r rune) bool {
		return !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_')
	})
}

func (c *TaskCovers) Save(ctx context.Context, id, preview string) error {
	_, err := c.ensure(ctx, id, preview)
	return err
}

func (c *TaskCovers) ensure(ctx context.Context, id, preview string) (imageResponse, error) {
	if !validTaskID(id) {
		return imageResponse{}, os.ErrNotExist
	}
	unlock := c.locks.Lock(id)
	defer unlock()
	if path, kind, ok := findImage(c.dir, id); ok {
		return imageResponse{Path: path, ContentType: kind}, nil
	}
	if _, ok := c.cooling.Load(id); ok {
		return imageResponse{}, os.ErrNotExist
	}
	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	proxy, err := c.resolve(ctx, id, preview)
	if err == nil {
		var result imageResponse
		result, err = c.copyOriginal(ctx, id, proxy)
		if err == nil {
			return result, nil
		}
	}
	if !errors.Is(err, os.ErrNotExist) && !errors.Is(err, context.Canceled) {
		c.cooling.Store(id, true)
		time.AfterFunc(time.Minute, func() { c.cooling.Delete(id) })
	}
	return imageResponse{}, err
}

func (c *TaskCovers) copyOriginal(ctx context.Context, id, proxy string) (imageResponse, error) {
	key, ok := strings.CutPrefix(proxy, "/api/images/")
	if !ok || !validKey(key) {
		return imageResponse{}, errors.New("task cover unavailable")
	}
	v, err, _ := c.images.group.Do(key, func() (any, error) { return c.images.load(ctx, key) })
	if err != nil {
		return imageResponse{}, err
	}
	original := v.(imageResponse)
	data := original.Data
	if original.Path != "" {
		data, err = os.ReadFile(original.Path)
		if err != nil {
			return imageResponse{}, err
		}
	}
	if len(data) == 0 || len(data) > maxImageBytes {
		return imageResponse{}, errors.New("invalid cover size")
	}
	if err = os.MkdirAll(c.dir, 0700); err != nil {
		return imageResponse{}, err
	}
	path := filepath.Join(c.dir, id+extensionFor(original.ContentType))
	if err = writeAtomic(path, data, 0600); err != nil {
		return imageResponse{}, err
	}
	return imageResponse{Path: path, ContentType: original.ContentType}, nil
}

func (c *TaskCovers) Remove(id string) error {
	if !validTaskID(id) {
		return os.ErrInvalid
	}
	unlock := c.locks.Lock(id)
	defer unlock()
	c.cooling.Delete(id)
	for _, ext := range contentTypeExtensions {
		if err := os.Remove(filepath.Join(c.dir, id+ext)); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	return nil
}

func (c *TaskCovers) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	result, err := c.ensure(r.Context(), id, "")
	if err != nil {
		w.Header().Set("Cache-Control", "no-store")
		if errors.Is(err, os.ErrNotExist) {
			http.NotFound(w, r)
		} else {
			http.Error(w, "cover unavailable", http.StatusBadGateway)
		}
		return
	}
	if err := serveImage(w, r, id, result); err != nil {
		http.NotFound(w, r)
	}
}
