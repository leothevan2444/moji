package batch

import (
	"strings"
	"sync"
)

type keyedLockEntry struct {
	mu   sync.Mutex
	refs int
}

// KeyedLocker serializes concurrent operations per trimmed string key while
// reclaiming unused lock entries. Its zero value is ready for use.
type KeyedLocker struct {
	mu    sync.Mutex
	locks map[string]*keyedLockEntry
}

func NewKeyedLocker() *KeyedLocker {
	return &KeyedLocker{locks: make(map[string]*keyedLockEntry)}
}

func (l *KeyedLocker) Lock(key string) func() {
	key = strings.TrimSpace(key)
	l.mu.Lock()
	if l.locks == nil {
		l.locks = make(map[string]*keyedLockEntry)
	}
	entry := l.locks[key]
	if entry == nil {
		entry = &keyedLockEntry{}
		l.locks[key] = entry
	}
	entry.refs++
	l.mu.Unlock()

	entry.mu.Lock()
	return func() {
		entry.mu.Unlock()
		l.mu.Lock()
		entry.refs--
		if entry.refs == 0 && l.locks[key] == entry {
			delete(l.locks, key)
		}
		l.mu.Unlock()
	}
}
