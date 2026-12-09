package db

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func openTestStore(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { s.Close() }) // runs before TempDir removal (needed on Windows)
	if err := s.Migrate(context.Background()); err != nil {
		t.Fatalf("Migrate: %v", err)
	}
	return s
}

func countUsers(t *testing.T, s *Store) int {
	t.Helper()
	var n int
	if err := s.db.QueryRow(`SELECT count(*) FROM users`).Scan(&n); err != nil {
		t.Fatalf("count users: %v", err)
	}
	return n
}

func TestMigrateAndSeedAreIdempotent(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)

	for i := 0; i < 2; i++ {
		if err := s.Migrate(ctx); err != nil {
			t.Fatalf("Migrate #%d: %v", i, err)
		}
		if err := s.SeedDemoUser(ctx); err != nil {
			t.Fatalf("SeedDemoUser #%d: %v", i, err)
		}
	}
	if n := countUsers(t, s); n != 1 {
		t.Fatalf("users = %d, want exactly 1 (the demo user)", n)
	}
}

func TestDemoUserPasswordIsStoredAsBcrypt(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	if err := s.SeedDemoUser(ctx); err != nil {
		t.Fatal(err)
	}

	hash, err := s.PasswordHash(ctx, DemoUsername)
	if err != nil {
		t.Fatalf("PasswordHash: %v", err)
	}
	cost, err := bcrypt.Cost([]byte(hash))
	if err != nil {
		t.Fatalf("stored password is not a bcrypt hash: %v", err)
	}
	if cost < 12 {
		t.Fatalf("bcrypt cost = %d, want >= 12", cost)
	}
}

func TestPasswordHashUnknownUser(t *testing.T) {
	s := openTestStore(t)
	if _, err := s.PasswordHash(context.Background(), "nobody"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

// Injection payloads must be compared as plain text: they match no row and
// change nothing.
func TestPasswordHashTreatsInjectionAsData(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	if err := s.AddUser(ctx, "alice", "$2a$04$placeholderplaceholderplaceholderplaceholderplace"); err != nil {
		t.Fatal(err)
	}

	payloads := []string{
		`' OR '1'='1`,
		`' OR 1=1 --`,
		`alice' --`,
		`alice'; DROP TABLE users; --`,
		`" OR ""="`,
		`%`,
		`alice%`,
	}
	for _, p := range payloads {
		if _, err := s.PasswordHash(ctx, p); !errors.Is(err, ErrNotFound) {
			t.Errorf("PasswordHash(%q) err = %v, want ErrNotFound", p, err)
		}
	}
	if n := countUsers(t, s); n != 1 {
		t.Fatalf("users = %d after injection attempts, want 1", n)
	}
}

func TestUsernameLengthIsEnforcedByTheTable(t *testing.T) {
	ctx := context.Background()
	s := openTestStore(t)
	if err := s.AddUser(ctx, "ab", "hash"); err == nil {
		t.Fatal("2-character username was accepted, want CHECK constraint error")
	}
}
