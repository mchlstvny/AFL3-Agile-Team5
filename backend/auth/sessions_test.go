package auth

import (
	"testing"
	"time"
)

func TestSessionTokensAreLongAndUnique(t *testing.T) {
	store := NewSessionStore(time.Hour, newFakeClock().Now)
	seen := make(map[string]bool)
	for i := 0; i < 200; i++ {
		s := store.Create("student01")
		if len(s.Token) < 26 { // 26 base32 chars = 130 bits
			t.Fatalf("token %q is too short", s.Token)
		}
		if seen[s.Token] {
			t.Fatalf("duplicate token %q", s.Token)
		}
		seen[s.Token] = true
	}
}

func TestSessionExpires(t *testing.T) {
	clock := newFakeClock()
	store := NewSessionStore(8*time.Hour, clock.Now)
	s := store.Create("student01")

	clock.Advance(8*time.Hour - time.Second)
	if _, ok := store.Get(s.Token); !ok {
		t.Fatal("session expired too early")
	}
	clock.Advance(time.Second)
	if _, ok := store.Get(s.Token); ok {
		t.Fatal("session still valid after its TTL")
	}
}

func TestSessionDeleteAndUnknownTokens(t *testing.T) {
	store := NewSessionStore(time.Hour, newFakeClock().Now)
	s := store.Create("student01")
	store.Delete(s.Token)

	for _, token := range []string{s.Token, "", "not-a-token"} {
		if _, ok := store.Get(token); ok {
			t.Fatalf("Get(%q) found a session", token)
		}
	}
}
