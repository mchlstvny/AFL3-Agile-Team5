package auth

import (
	"sync"
	"time"
)

// maxTrackedKeys bounds memory: past this, expired entries are pruned.
const maxTrackedKeys = 1024

// Limiter counts login attempts per key (a username or an IP) in a fixed
// window that starts at the first attempt. Once a key reaches the limit it
// is blocked until its window ends.
//
// Attempt counts an attempt *before* the password is checked, so a burst of
// parallel requests cannot all slip past the limit; a successful login gives
// the attempt back with Refund or Reset.
type Limiter struct {
	mu      sync.Mutex
	limit   int
	window  time.Duration
	entries map[string]limiterEntry
}

type limiterEntry struct {
	attempts    int
	windowStart time.Time
}

// NewLimiter allows limit attempts per key within window.
func NewLimiter(limit int, window time.Duration) *Limiter {
	return &Limiter{limit: limit, window: window, entries: make(map[string]limiterEntry)}
}

// Attempt records an attempt for key. If key is already at the limit it
// records nothing and returns how long the caller must wait instead.
func (l *Limiter) Attempt(key string, now time.Time) (wait time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()

	e, ok := l.entries[key]
	if !ok || !now.Before(e.windowStart.Add(l.window)) {
		if len(l.entries) >= maxTrackedKeys {
			l.pruneLocked(now)
		}
		e = limiterEntry{windowStart: now}
	}
	if e.attempts >= l.limit {
		return e.windowStart.Add(l.window).Sub(now)
	}
	e.attempts++
	l.entries[key] = e
	return 0
}

// Refund takes back one attempt recorded for key.
func (l *Limiter) Refund(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()

	e, ok := l.entries[key]
	if !ok {
		return
	}
	if e.attempts <= 1 {
		delete(l.entries, key)
		return
	}
	e.attempts--
	l.entries[key] = e
}

// Reset forgets every attempt recorded for key.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.entries, key)
}

func (l *Limiter) pruneLocked(now time.Time) {
	for key, e := range l.entries {
		if !now.Before(e.windowStart.Add(l.window)) {
			delete(l.entries, key)
		}
	}
}
