package auth

import (
	"testing"
	"time"
)

func TestLimiterBlocksAtTheLimitUntilTheWindowEnds(t *testing.T) {
	clock := newFakeClock()
	l := NewLimiter(3, 15*time.Minute)

	for i := 0; i < 3; i++ {
		if wait := l.Attempt("k", clock.Now()); wait != 0 {
			t.Fatalf("attempt %d blocked early (wait %s)", i+1, wait)
		}
	}
	if wait := l.Attempt("k", clock.Now()); wait != 15*time.Minute {
		t.Fatalf("4th attempt wait = %s, want 15m", wait)
	}

	clock.Advance(10 * time.Minute)
	if wait := l.Attempt("k", clock.Now()); wait != 5*time.Minute {
		t.Fatalf("wait after 10m = %s, want 5m", wait)
	}

	clock.Advance(5 * time.Minute)
	if wait := l.Attempt("k", clock.Now()); wait != 0 {
		t.Fatalf("still blocked after the window (wait %s)", wait)
	}
}

func TestLimiterKeysAreIndependent(t *testing.T) {
	now := newFakeClock().Now()
	l := NewLimiter(1, time.Minute)
	l.Attempt("a", now)
	if wait := l.Attempt("a", now); wait == 0 {
		t.Fatal("key a should be blocked")
	}
	if wait := l.Attempt("b", now); wait != 0 {
		t.Fatal("key b was blocked by key a")
	}
}

func TestLimiterRefundAndReset(t *testing.T) {
	now := newFakeClock().Now()
	l := NewLimiter(2, time.Minute)

	l.Attempt("k", now)
	l.Attempt("k", now)
	l.Refund("k")
	if wait := l.Attempt("k", now); wait != 0 {
		t.Fatal("refunded attempt still counted")
	}
	if wait := l.Attempt("k", now); wait == 0 {
		t.Fatal("limit not reached after 2 counted attempts")
	}
	l.Reset("k")
	if wait := l.Attempt("k", now); wait != 0 {
		t.Fatal("Reset did not clear the key")
	}
}
